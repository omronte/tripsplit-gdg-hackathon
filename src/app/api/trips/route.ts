import { randomBytes, randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/db";
import { companions, journeys, waypoints } from "@/db/schema";
import { failed, readJson, unauthenticated } from "@/server/api";
import { activePerson } from "@/server/session";

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  origin: z.string().trim().min(2).max(90),
  destination: z.string().trim().min(2).max(90),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default("INR"),
  budgetMinor: z.number().int().positive().nullable().default(null),
});

export async function GET() {
  try {
    const person = await activePerson();
    if (!person) return unauthenticated();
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
    return Response.json({ trips });
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: Request) {
  try {
    const person = await activePerson();
    if (!person) return unauthenticated();
    const parsed = await readJson(request, createSchema);
    if (!parsed.data) return parsed.response;
    const input = parsed.data;
    if (input.endDate < input.startDate) {
      return Response.json(
        { error: "The last day must be on or after the first day." },
        { status: 400 },
      );
    }

    const journeyId = randomUUID();
    const joinCode = randomBytes(5).toString("hex").slice(0, 8).toUpperCase();
    await database().transaction(async (tx) => {
      await tx.insert(journeys).values({ ...input, id: journeyId, ownerId: person.id, joinCode });
      const [member] = await tx
        .insert(companions)
        .values({
          journeyId,
          personId: person.id,
          displayName: person.name,
          role: "admin",
          activeFrom: input.startDate,
        })
        .returning();
      await tx.insert(waypoints).values([
        { journeyId, label: input.origin, position: 0 },
        { journeyId, label: input.destination, position: 1 },
      ]);
      return member;
    });
    return Response.json({ journeyId }, { status: 201 });
  } catch (error) {
    return failed(error);
  }
}
