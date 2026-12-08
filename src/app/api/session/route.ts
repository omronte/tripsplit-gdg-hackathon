import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/db";
import { journeys, companions, people } from "@/db/schema";
import { failed, readJson } from "@/server/api";
import { activePerson, setPersonCookie } from "@/server/session";

const guestSchema = z.object({ name: z.string().trim().min(1).max(48) });

export async function GET() {
  try {
    const person = await activePerson();
    if (!person) return Response.json({ person: null });
    const trips = await database()
      .select({
        id: journeys.id,
        name: journeys.name,
        origin: journeys.origin,
        destination: journeys.destination,
        startDate: journeys.startDate,
        endDate: journeys.endDate,
        currency: journeys.currency,
        joinCode: journeys.joinCode,
      })
      .from(companions)
      .innerJoin(journeys, eq(companions.journeyId, journeys.id))
      .where(eq(companions.personId, person.id))
      .orderBy(asc(journeys.startDate));
    return Response.json({ person, trips });
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: Request) {
  try {
    const parsed = await readJson(request, guestSchema);
    if (!parsed.data) return parsed.response;
    const [person] = await database()
      .insert(people)
      .values({ id: randomUUID(), name: parsed.data.name })
      .returning();
    await setPersonCookie(person.id);
    return Response.json({ person }, { status: 201 });
  } catch (error) {
    return failed(error);
  }
}
