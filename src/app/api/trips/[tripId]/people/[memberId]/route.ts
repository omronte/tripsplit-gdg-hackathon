import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/db";
import { companions, journeys } from "@/db/schema";
import { failed, readJson, unauthenticated } from "@/server/api";
import { activePerson } from "@/server/session";

const departureSchema = z.object({ activeUntil: z.iso.date().nullable() });

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tripId: string; memberId: string }> },
) {
  try {
    const person = await activePerson();
    if (!person) return unauthenticated();
    const { tripId, memberId } = await context.params;
    const db = database();
    const [actor] = await db
      .select()
      .from(companions)
      .where(and(eq(companions.journeyId, tripId), eq(companions.personId, person.id)))
      .limit(1);
    if (!actor)
      return Response.json({ error: "You are not a member of this journey." }, { status: 403 });
    if (actor.role !== "admin")
      return Response.json(
        { error: "Only a journey admin can edit travel dates." },
        { status: 403 },
      );
    const parsed = await readJson(request, departureSchema);
    if (!parsed.data) return parsed.response;
    const [journey] = await db.select().from(journeys).where(eq(journeys.id, tripId)).limit(1);
    const [target] = await db
      .select()
      .from(companions)
      .where(and(eq(companions.id, memberId), eq(companions.journeyId, tripId)))
      .limit(1);
    if (!journey || !target)
      return Response.json({ error: "Companion not found." }, { status: 404 });
    const lastDay = parsed.data.activeUntil;
    if (lastDay && (lastDay < target.activeFrom || lastDay > journey.endDate)) {
      return Response.json(
        {
          error:
            "The last active day must fall between the companion’s first day and the journey end.",
        },
        { status: 400 },
      );
    }
    await db
      .update(companions)
      .set({ activeUntil: lastDay })
      .where(and(eq(companions.id, memberId), eq(companions.journeyId, tripId)));
    return Response.json({ ok: true });
  } catch (error) {
    return failed(error);
  }
}
