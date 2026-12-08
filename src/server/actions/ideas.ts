"use server";

import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { stops } from "@/db/schema";
import { appendNote, noteLine } from "@/lib/ideas";
import { getPlaceIdeas } from "@/server/ideas";
import { ActionError, assertMember } from "@/server/session";
import { afterChange, run } from "./util";

const NOTES_MAX = 1000;

const getSchema = z.object({
  tripId: z.string(),
  stopId: z.string(),
  refresh: z.boolean().optional(),
});

/** AI ideas (places to visit, local food) for one stop. Works on closed trips too. */
export async function getStopIdeas(input: z.input<typeof getSchema>) {
  return run(async () => {
    const v = getSchema.parse(input);
    const { user } = await assertMember(v.tripId, { allowClosed: true });
    const route = await db
      .select({ id: stops.id, name: stops.name, lat: stops.lat, lng: stops.lng })
      .from(stops)
      .where(eq(stops.tripId, v.tripId))
      .orderBy(asc(stops.position), asc(stops.id));
    const stop = route.find((s) => s.id === v.stopId);
    if (!stop) throw new ActionError("That stop was removed by someone else", "conflict");
    const first = route[0];
    const last = route[route.length - 1];
    return getPlaceIdeas({
      userId: user.id,
      name: stop.name,
      lat: stop.lat,
      lng: stop.lng,
      routeFrom: first && first.id !== stop.id ? first.name : undefined,
      routeTo: last && last.id !== stop.id ? last.name : undefined,
      refresh: v.refresh,
    });
  });
}

const text = (max: number) => z.string().trim().max(max);
const addSchema = z.object({
  tripId: z.string(),
  stopId: z.string(),
  kind: z.enum(["places", "food"]),
  idea: z.object({ name: text(80).min(1), where: text(80), why: text(220), tip: text(220) }),
});

/** Append an idea to the stop's notes so the whole group sees it in the plan. */
export async function addIdeaToNotes(input: z.input<typeof addSchema>) {
  return run(async () => {
    const v = addSchema.parse(input);
    const { user } = await assertMember(v.tripId);
    const line = noteLine(v.idea, v.kind);
    // Read-modify-write guarded by the stop's version; retry once if someone saved in between.
    for (let attempt = 0; attempt < 2; attempt++) {
      const [stop] = await db
        .select({ name: stops.name, notes: stops.notes, version: stops.version })
        .from(stops)
        .where(and(eq(stops.id, v.stopId), eq(stops.tripId, v.tripId)));
      if (!stop) throw new ActionError("That stop was removed by someone else", "conflict");
      const notes = appendNote(stop.notes, line);
      if (notes === null) return { added: false, stopName: stop.name };
      if (notes.length > NOTES_MAX)
        throw new ActionError(`${stop.name}'s notes are full. Tidy them up to add more.`);
      const updated = await db
        .update(stops)
        .set({ notes, updatedById: user.id, version: sql`${stops.version} + 1` })
        .where(and(eq(stops.id, v.stopId), eq(stops.version, stop.version)))
        .returning({ id: stops.id });
      if (updated[0]) {
        await afterChange(
          v.tripId,
          user,
          "stop.idea",
          `${user.name} added ${v.idea.name} to ${stop.name}'s notes`,
        );
        return { added: true, stopName: stop.name };
      }
    }
    throw new ActionError("Someone else is editing this stop. Try again in a moment.", "conflict");
  });
}
