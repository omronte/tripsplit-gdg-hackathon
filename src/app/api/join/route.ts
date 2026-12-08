import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/db";
import { companions, journeys } from "@/db/schema";
import { failed, readJson, unauthenticated } from "@/server/api";
import { activePerson } from "@/server/session";

const joinSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-F0-9]{8}$/),
  activeFrom: z.iso.date().optional(),
});

export async function POST(request: Request) {
  try {
    const person = await activePerson();
    if (!person) return unauthenticated();
    const parsed = await readJson(request, joinSchema);
    if (!parsed.data) return parsed.response;
    const [journey] = await database()
      .select()
      .from(journeys)
      .where(eq(journeys.joinCode, parsed.data.code))
      .limit(1);
    if (!journey)
      return Response.json({ error: "No journey matches that invite code." }, { status: 404 });

    const [existing] = await database()
      .select({ id: companions.id })
      .from(companions)
      .where(and(eq(companions.journeyId, journey.id), eq(companions.personId, person.id)))
      .limit(1);
    if (existing) return Response.json({ journeyId: journey.id });

    const today = new Date().toISOString().slice(0, 10);
    const activeFrom =
      parsed.data.activeFrom ??
      (today < journey.startDate
        ? journey.startDate
        : today > journey.endDate
          ? journey.endDate
          : today);
    if (activeFrom < journey.startDate || activeFrom > journey.endDate) {
      return Response.json(
        { error: "Choose a joining day within this journey's dates." },
        { status: 400 },
      );
    }
    await database().insert(companions).values({
      journeyId: journey.id,
      personId: person.id,
      displayName: person.name,
      role: "member",
      activeFrom,
    });
    return Response.json({ journeyId: journey.id }, { status: 201 });
  } catch (error) {
    return failed(error);
  }
}
