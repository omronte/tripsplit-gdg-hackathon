import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { members } from "@/db/schema";
import { getSessionUser } from "@/server/session";
import { currentViewers, joinPresence, subscribe, type TripEvent } from "@/server/realtime";

export const dynamic = "force-dynamic";

/**
 * Server-Sent Events stream for one trip. Sends "change" events when anyone
 * edits the trip and "presence" events listing who is viewing it.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/trips/[tripId]/events">) {
  const { tripId } = await ctx.params;
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const [member] = await db
    .select({ id: members.id, name: members.displayName })
    .from(members)
    .where(and(eq(members.tripId, tripId), eq(members.userId, user.id)))
    .limit(1);
  if (!member) return new Response("Forbidden", { status: 403 });

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      const send = (event: TripEvent | { kind: "hello"; viewers: unknown }) =>
        write(`event: ${event.kind}\ndata: ${JSON.stringify(event)}\n\n`);

      write("retry: 3000\n\n");
      send({ kind: "hello", viewers: currentViewers(tripId) });

      const unsubscribe = subscribe(tripId, send);
      const leave = joinPresence(tripId, { id: user.id, name: member.name });
      // Keep proxies (Azure front ends close idle connections) from timing out.
      const heartbeat = setInterval(() => write(": ping\n\n"), 20_000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        leave();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      request.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      // Prevent response compression from buffering the stream.
      "Content-Encoding": "none",
    },
  });
}
