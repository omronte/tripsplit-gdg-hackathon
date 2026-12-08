import "server-only";
import { pg } from "@/db";
import { env } from "@/env";

/**
 * Live sync between everyone looking at the same trip.
 *
 * Mutations call `publishTripChange`. The event is delivered to subscribers
 * in this process immediately. With REALTIME_FANOUT=postgres it is also
 * broadcast to other server instances via Postgres NOTIFY (each instance
 * LISTENs once). The deployment runs one instance, so it stays local: no
 * permanently open listener keeps a serverless database awake. Browsers
 * receive events over Server-Sent Events and refresh their view.
 */
const FANOUT = env.REALTIME_FANOUT === "postgres";

export type TripEvent =
  | {
      kind: "change";
      tripId: string;
      actorId: string | null;
      scope: string;
      summary?: string;
      at: number;
    }
  | { kind: "presence"; tripId: string; viewers: Viewer[]; at: number };

export interface Viewer {
  userId: string;
  name: string;
  connections: number;
}

type Listener = (event: TripEvent) => void;

const CHANNEL = "trip_events";

const state = globalThis as unknown as {
  __tripRealtime?: {
    instanceId: string;
    listeners: Map<string, Set<Listener>>;
    viewers: Map<string, Map<string, Viewer>>;
    listenStarted: boolean;
  };
};

const rt = (state.__tripRealtime ??= {
  instanceId: crypto.randomUUID(),
  listeners: new Map(),
  viewers: new Map(),
  listenStarted: false,
});

function dispatchLocal(event: TripEvent) {
  const set = rt.listeners.get(event.tripId);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(event);
    } catch {
      // A broken connection must never break the others.
    }
  }
}

function ensureListening() {
  if (!FANOUT || rt.listenStarted) return;
  rt.listenStarted = true;
  pg.listen(CHANNEL, (payload) => {
    try {
      const msg = JSON.parse(payload) as { from: string; event: TripEvent };
      if (msg.from !== rt.instanceId) dispatchLocal(msg.event);
    } catch {
      /* ignore malformed */
    }
  }).catch(() => {
    // LISTEN unavailable: single-instance local delivery still works.
    rt.listenStarted = false;
  });
}

export function subscribe(tripId: string, listener: Listener) {
  ensureListening();
  let set = rt.listeners.get(tripId);
  if (!set) rt.listeners.set(tripId, (set = new Set<Listener>()));
  set.add(listener);
  return () => {
    set!.delete(listener);
    if (set!.size === 0) rt.listeners.delete(tripId);
  };
}

export async function publishTripChange(
  tripId: string,
  actorId: string | null,
  scope: string,
  summary?: string,
) {
  const event: TripEvent = { kind: "change", tripId, actorId, scope, summary, at: Date.now() };
  dispatchLocal(event);
  if (!FANOUT) return;
  try {
    await pg.notify(CHANNEL, JSON.stringify({ from: rt.instanceId, event }));
  } catch {
    /* other instances will catch up on their next refresh */
  }
}

function broadcastPresence(tripId: string) {
  const viewers = [...(rt.viewers.get(tripId)?.values() ?? [])];
  dispatchLocal({ kind: "presence", tripId, viewers, at: Date.now() });
}

export function joinPresence(tripId: string, user: { id: string; name: string }) {
  let map = rt.viewers.get(tripId);
  if (!map) rt.viewers.set(tripId, (map = new Map()));
  const v = map.get(user.id);
  if (v) v.connections += 1;
  else map.set(user.id, { userId: user.id, name: user.name, connections: 1 });
  broadcastPresence(tripId);
  return () => {
    const current = rt.viewers.get(tripId)?.get(user.id);
    if (current) {
      current.connections -= 1;
      if (current.connections <= 0) rt.viewers.get(tripId)!.delete(user.id);
    }
    broadcastPresence(tripId);
  };
}

export function currentViewers(tripId: string): Viewer[] {
  return [...(rt.viewers.get(tripId)?.values() ?? [])];
}
