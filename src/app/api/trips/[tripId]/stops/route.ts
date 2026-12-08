import { and, eq, max } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/db";
import { companions, waypoints } from "@/db/schema";
import { failed, readJson, unauthenticated } from "@/server/api";
import { activePerson } from "@/server/session";

const stopSchema = z.object({
  label: z.string().trim().min(2).max(90),
  note: z.string().trim().max(400).default(""),
  modeFromPrevious: z
    .enum(["car", "bus", "train", "flight", "bike", "walk", "other"])
    .default("car"),
});

export async function POST(request: Request, context: { params: Promise<{ tripId: string }> }) {
  try {
    const person = await activePerson();
    if (!person) return unauthenticated();
    const { tripId } = await context.params;
    const [member] = await database()
      .select()
      .from(companions)
      .where(and(eq(companions.journeyId, tripId), eq(companions.personId, person.id)))
      .limit(1);
    if (!member)
      return Response.json({ error: "You are not a member of this journey." }, { status: 403 });
    const parsed = await readJson(request, stopSchema);
    if (!parsed.data) return parsed.response;
    const db = database();
    const [last] = await db
      .select({ position: max(waypoints.position) })
      .from(waypoints)
      .where(eq(waypoints.journeyId, tripId));
    const position = last.position ?? 0;
    const [stop] = await db.transaction(async (tx) => {
      await tx
        .update(waypoints)
        .set({ position: position + 1 })
        .where(and(eq(waypoints.journeyId, tripId), eq(waypoints.position, position)));
      return tx
        .insert(waypoints)
        .values({
          journeyId: tripId,
          label: parsed.data.label,
          note: parsed.data.note,
          modeFromPrevious: parsed.data.modeFromPrevious,
          position,
        })
        .returning();
    });
    return Response.json({ stop }, { status: 201 });
  } catch (error) {
    return failed(error);
  }
}
