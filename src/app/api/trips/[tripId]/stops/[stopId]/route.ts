import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/db";
import { companions, waypoints } from "@/db/schema";
import { failed, readJson, unauthenticated } from "@/server/api";
import { activePerson } from "@/server/session";

const editSchema = z.object({
  label: z.string().trim().min(2).max(90).optional(),
  note: z.string().trim().max(400).optional(),
  modeFromPrevious: z
    .enum(["car", "bus", "train", "flight", "bike", "walk", "other"])
    .nullable()
    .optional(),
  position: z.number().int().min(0).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tripId: string; stopId: string }> },
) {
  try {
    const person = await activePerson();
    if (!person) return unauthenticated();
    const { tripId, stopId } = await context.params;
    const db = database();
    const [member] = await db
      .select()
      .from(companions)
      .where(and(eq(companions.journeyId, tripId), eq(companions.personId, person.id)))
      .limit(1);
    if (!member)
      return Response.json({ error: "You are not a member of this journey." }, { status: 403 });
    const parsed = await readJson(request, editSchema);
    if (!parsed.data) return parsed.response;
    const [current] = await db
      .select()
      .from(waypoints)
      .where(and(eq(waypoints.id, stopId), eq(waypoints.journeyId, tripId)))
      .limit(1);
    if (!current) return Response.json({ error: "Stop not found." }, { status: 404 });
    if (parsed.data.position !== undefined && parsed.data.position !== current.position) {
      const stops = await db
        .select()
        .from(waypoints)
        .where(eq(waypoints.journeyId, tripId))
        .orderBy(waypoints.position);
      if (current.position === 0 || current.position === stops.length - 1) {
        return Response.json(
          { error: "The journey origin and destination stay at the route ends." },
          { status: 400 },
        );
      }
      const target = Math.max(1, Math.min(parsed.data.position, stops.length - 2));
      await db.transaction(async (tx) => {
        const remaining = stops.filter((stop) => stop.id !== current.id);
        remaining.splice(target, 0, current);
        for (const [position, stop] of remaining.entries()) {
          await tx
            .update(waypoints)
            .set({ position })
            .where(and(eq(waypoints.id, stop.id), eq(waypoints.journeyId, tripId)));
        }
      });
    }
    const fields: {
      label?: string;
      note?: string;
      modeFromPrevious?: "car" | "bus" | "train" | "flight" | "bike" | "walk" | "other" | null;
    } = {};
    if (parsed.data.label !== undefined) fields.label = parsed.data.label;
    if (parsed.data.note !== undefined) fields.note = parsed.data.note;
    if (parsed.data.modeFromPrevious !== undefined)
      fields.modeFromPrevious = parsed.data.modeFromPrevious;
    if (Object.keys(fields).length) {
      await db
        .update(waypoints)
        .set(fields)
        .where(and(eq(waypoints.id, stopId), eq(waypoints.journeyId, tripId)));
    }
    return Response.json({ ok: true });
  } catch (error) {
    return failed(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ tripId: string; stopId: string }> },
) {
  try {
    const person = await activePerson();
    if (!person) return unauthenticated();
    const { tripId, stopId } = await context.params;
    const db = database();
    const [member] = await db
      .select()
      .from(companions)
      .where(and(eq(companions.journeyId, tripId), eq(companions.personId, person.id)))
      .limit(1);
    if (!member)
      return Response.json({ error: "You are not a member of this journey." }, { status: 403 });
    const stops = await db
      .select()
      .from(waypoints)
      .where(eq(waypoints.journeyId, tripId))
      .orderBy(waypoints.position);
    const stop = stops.find((entry) => entry.id === stopId);
    if (!stop) return Response.json({ error: "Stop not found." }, { status: 404 });
    if (stop.position === 0 || stop.position === stops.length - 1) {
      return Response.json(
        { error: "The journey origin and destination cannot be removed." },
        { status: 400 },
      );
    }
    await db.transaction(async (tx) => {
      await tx
        .delete(waypoints)
        .where(and(eq(waypoints.id, stopId), eq(waypoints.journeyId, tripId)));
      for (const [position, entry] of stops.filter((item) => item.id !== stopId).entries()) {
        await tx
          .update(waypoints)
          .set({ position })
          .where(and(eq(waypoints.id, entry.id), eq(waypoints.journeyId, tripId)));
      }
    });
    return Response.json({ ok: true });
  } catch (error) {
    return failed(error);
  }
}
