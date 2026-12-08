"use server";

import { and, asc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";
import { db } from "@/db";
import { stops } from "@/db/schema";
import { TRAVEL_MODE_SHORT, TRAVEL_MODES } from "@/lib/constants";
import { stopCreateSchema, stopUpdateSchema } from "@/lib/validation";
import { geocode, routeContext } from "@/server/geocode";
import { ActionError, assertMember } from "@/server/session";
import { afterChange, conflict, run } from "./util";

const toDate = (v: string | null | undefined) => (v ? new Date(v) : null);

async function orderedStops(tripId: string) {
  return db
    .select({
      id: stops.id,
      position: stops.position,
      name: stops.name,
      modeFromPrev: stops.modeFromPrev,
    })
    .from(stops)
    .where(eq(stops.tripId, tripId))
    .orderBy(asc(stops.position), asc(stops.id));
}

/** A position strictly after `prev` and before the stop that currently follows it. */
async function positionAfter(tripId: string, prevId: string | null) {
  const list = await orderedStops(tripId);
  if (prevId === null)
    return { position: generateKeyBetween(null, list[0]?.position ?? null), next: list[0] };
  const idx = list.findIndex((s) => s.id === prevId);
  if (idx === -1) throw new ActionError("That stop was removed by someone else", "conflict");
  const prev = list[idx];
  // Skip any stops that share the same key (concurrent inserts) to keep keys increasing.
  let j = idx + 1;
  while (j < list.length && list[j].position === prev.position) j++;
  const next = list[j];
  return { position: generateKeyBetween(prev.position, next?.position ?? null), next };
}

export async function addStop(input: z.input<typeof stopCreateSchema>) {
  return run(async () => {
    const v = stopCreateSchema.parse(input);
    const { user } = await assertMember(v.tripId);
    const coords =
      v.lat != null && v.lng != null
        ? { lat: v.lat, lng: v.lng }
        : v.lat === undefined
          ? await geocode(v.name, await routeContext(v.tripId))
          : null;
    const { position, next } = await positionAfter(v.tripId, v.afterStopId);
    // Inserting between A and B: by default A→new uses the same mode as A→B did.
    const mode = v.modeFromPrev !== undefined ? v.modeFromPrev : (next?.modeFromPrev ?? null);
    const [stop] = await db
      .insert(stops)
      .values({
        tripId: v.tripId,
        name: v.name,
        position,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        arriveAt: toDate(v.arriveAt),
        departAt: toDate(v.departAt),
        stayMinutes: v.stayMinutes ?? null,
        notes: v.notes ?? null,
        modeFromPrev: v.afterStopId === null ? null : mode,
        legMinutes: v.legMinutes ?? null,
        legNotes: v.legNotes ?? null,
        updatedById: user.id,
      })
      .returning();
    // The stop after the new one now has a different (shorter) journey: its old duration no longer applies.
    if (next) await db.update(stops).set({ legMinutes: null }).where(eq(stops.id, next.id));
    // A new first stop: the old first stop now needs an arriving mode.
    if (v.afterStopId === null && next && next.modeFromPrev === null && v.modeFromPrev) {
      await db.update(stops).set({ modeFromPrev: v.modeFromPrev }).where(eq(stops.id, next.id));
    }
    const prev = v.afterStopId
      ? (
          await db
            .select({ name: stops.name })
            .from(stops)
            .where(eq(stops.id, v.afterStopId))
            .limit(1)
        )[0]
      : undefined;
    const where =
      prev && next
        ? ` between ${prev.name} and ${next.name}`
        : next
          ? ` before ${next.name}`
          : prev
            ? ` after ${prev.name}`
            : "";
    await afterChange(v.tripId, user, "stop.add", `${user.name} added ${stop.name}${where}`);
    return { stopId: stop.id };
  });
}

export async function updateStop(input: z.input<typeof stopUpdateSchema>) {
  return run(async () => {
    const v = stopUpdateSchema.parse(input);
    const { user } = await assertMember(v.tripId);
    const [current] = await db
      .select({ name: stops.name, lat: stops.lat, lng: stops.lng })
      .from(stops)
      .where(and(eq(stops.id, v.stopId), eq(stops.tripId, v.tripId)));
    if (!current) throw new ActionError("That stop was removed by someone else", "conflict");
    // Coordinates: explicit values win; a renamed stop is looked up again; otherwise keep.
    let coords: { lat: number | null; lng: number | null } = { lat: current.lat, lng: current.lng };
    if (v.lat !== undefined || v.lng !== undefined)
      coords = { lat: v.lat ?? null, lng: v.lng ?? null };
    else if (v.name !== current.name)
      coords = (await geocode(v.name, await routeContext(v.tripId, v.stopId))) ?? {
        lat: null,
        lng: null,
      };
    const updated = await db
      .update(stops)
      .set({
        name: v.name,
        lat: coords.lat,
        lng: coords.lng,
        arriveAt: toDate(v.arriveAt),
        departAt: toDate(v.departAt),
        stayMinutes: v.stayMinutes ?? null,
        notes: v.notes ?? null,
        ...(v.modeFromPrev !== undefined ? { modeFromPrev: v.modeFromPrev } : {}),
        ...(v.legMinutes !== undefined ? { legMinutes: v.legMinutes } : {}),
        ...(v.legNotes !== undefined ? { legNotes: v.legNotes } : {}),
        updatedById: user.id,
        version: sql`${stops.version} + 1`,
      })
      .where(and(eq(stops.id, v.stopId), eq(stops.tripId, v.tripId), eq(stops.version, v.version)))
      .returning({ name: stops.name });
    if (!updated[0]) conflict("stop");
    await afterChange(v.tripId, user, "stop.update", `${user.name} edited ${updated[0].name}`);
    return null;
  });
}

const modeSchema = z.object({
  tripId: z.string(),
  stopId: z.string(),
  mode: z.enum(TRAVEL_MODES).nullable(),
  legMinutes: z.number().int().min(0).nullable().optional(),
});

/** Change how people travel INTO this stop (a single-field edit; last write wins). */
export async function setLegMode(input: z.input<typeof modeSchema>) {
  return run(async () => {
    const v = modeSchema.parse(input);
    const { user } = await assertMember(v.tripId);
    const list = await orderedStops(v.tripId);
    const idx = list.findIndex((s) => s.id === v.stopId);
    if (idx === -1) throw new ActionError("That stop was removed by someone else", "conflict");
    if (idx === 0) throw new ActionError("The first stop has no journey before it");
    await db
      .update(stops)
      .set({
        modeFromPrev: v.mode,
        ...(v.legMinutes !== undefined ? { legMinutes: v.legMinutes } : {}),
        updatedById: user.id,
        version: sql`${stops.version} + 1`,
      })
      .where(eq(stops.id, v.stopId));
    const from = list[idx - 1].name;
    const to = list[idx].name;
    await afterChange(
      v.tripId,
      user,
      "stop.mode",
      `${user.name} set ${from} → ${to} to ${v.mode ? TRAVEL_MODE_SHORT[v.mode] : "no mode"}`,
    );
    return null;
  });
}

const moveSchema = z.object({
  tripId: z.string(),
  stopId: z.string(),
  /** The stop it should come right after (null = first). */
  afterStopId: z.string().nullable(),
});

export async function moveStop(input: z.input<typeof moveSchema>) {
  return run(async () => {
    const v = moveSchema.parse(input);
    const { user } = await assertMember(v.tripId);
    if (v.afterStopId === v.stopId) return null;
    const before = await orderedStops(v.tripId);
    const list = before.filter((s) => s.id !== v.stopId);
    const moving = before.find((s) => s.id === v.stopId);
    if (!moving) throw new ActionError("That stop was removed by someone else", "conflict");
    let prevPos: string | null = null;
    let nextPos: string | null = list[0]?.position ?? null;
    if (v.afterStopId) {
      const idx = list.findIndex((s) => s.id === v.afterStopId);
      if (idx === -1)
        throw new ActionError("The route changed while you were moving it", "conflict");
      prevPos = list[idx].position;
      let j = idx + 1;
      while (j < list.length && list[j].position === prevPos) j++;
      nextPos = list[j]?.position ?? null;
    }
    const position = generateKeyBetween(prevPos, nextPos);
    // Journeys whose start changes: the moved stop's own, the stop after its old place, the stop after its new place.
    const oldIdx = before.findIndex((s) => s.id === v.stopId);
    const changed = [
      v.stopId,
      before[oldIdx + 1]?.id,
      list.find((s) => s.position === nextPos)?.id,
    ].filter((id): id is string => Boolean(id));
    await db
      .update(stops)
      .set({ position, version: sql`${stops.version} + 1`, updatedById: user.id })
      .where(eq(stops.id, v.stopId));
    await db.update(stops).set({ legMinutes: null }).where(inArray(stops.id, changed));
    // The new first stop has no journey before it.
    const after = await orderedStops(v.tripId);
    if (after[0] && after[0].modeFromPrev !== null) {
      await db.update(stops).set({ modeFromPrev: null }).where(eq(stops.id, after[0].id));
    }
    await afterChange(v.tripId, user, "stop.move", `${user.name} moved ${moving.name}`);
    return null;
  });
}

export async function deleteStop(input: { tripId: string; stopId: string }) {
  return run(async () => {
    const { user } = await assertMember(input.tripId);
    const list = await orderedStops(input.tripId);
    if (list.length <= 2) {
      throw new ActionError("A route needs at least a start and an end. Edit this stop instead.");
    }
    const idx = list.findIndex((s) => s.id === input.stopId);
    if (idx === -1) return null;
    const [removed] = await db
      .delete(stops)
      .where(and(eq(stops.id, input.stopId), eq(stops.tripId, input.tripId)))
      .returning({ name: stops.name });
    if (list[idx + 1])
      await db
        .update(stops)
        .set({ legMinutes: null })
        .where(eq(stops.id, list[idx + 1].id));
    if (idx === 0) {
      // The next stop becomes the start: it no longer has an arriving journey.
      const [newFirst] = await db
        .select({ id: stops.id })
        .from(stops)
        .where(and(eq(stops.tripId, input.tripId), gt(stops.position, "")))
        .orderBy(asc(stops.position), asc(stops.id))
        .limit(1);
      if (newFirst)
        await db.update(stops).set({ modeFromPrev: null }).where(eq(stops.id, newFirst.id));
    }
    await afterChange(
      input.tripId,
      user,
      "stop.delete",
      `${user.name} removed ${removed?.name ?? "a stop"}`,
    );
    return null;
  });
}

/** Fill in map coordinates for stops that have none (best effort, admin or member). */
export async function locateStops(input: { tripId: string }) {
  return run(async () => {
    const { user } = await assertMember(input.tripId);
    const missing = await db
      .select({ id: stops.id, name: stops.name })
      .from(stops)
      .where(and(eq(stops.tripId, input.tripId), isNull(stops.lat)));
    let found = 0;
    const route = await routeContext(input.tripId);
    for (const s of missing.slice(0, 12)) {
      const c = await geocode(s.name, route);
      if (!c) continue;
      found++;
      await db
        .update(stops)
        .set({ lat: c.lat, lng: c.lng })
        .where(and(eq(stops.id, s.id), isNull(stops.lat)));
    }
    if (found)
      await afterChange(
        input.tripId,
        user,
        "stop.locate",
        `${user.name} placed ${found} stop${found > 1 ? "s" : ""} on the map`,
      );
    return { found, missing: missing.length };
  });
}
