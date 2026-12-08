import { randomBytes, randomUUID } from "node:crypto";
import { database } from "@/db";
import { companions, costs, journeys, people, waypoints } from "@/db/schema";
import { failed, unauthenticated } from "@/server/api";
import { activePerson } from "@/server/session";

function addDays(date: string, days: number) {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export async function POST() {
  try {
    const person = await activePerson();
    if (!person) return unauthenticated();

    const today = new Date().toISOString().slice(0, 10);
    const journeyId = randomUUID();
    const joinCode = randomBytes(5).toString("hex").slice(0, 8).toUpperCase();
    const startDate = today;
    const endDate = addDays(today, 4);
    const guestPeople = [
      { id: randomUUID(), name: "Aarav Mehta" },
      { id: randomUUID(), name: "Mira Shah" },
      { id: randomUUID(), name: "Kabir Rao" },
    ];

    await database().transaction(async (tx) => {
      await tx.insert(people).values(guestPeople);
      await tx.insert(journeys).values({
        id: journeyId,
        name: "Konkan coastal notes",
        origin: "Pune",
        destination: "Goa",
        startDate,
        endDate,
        currency: "INR",
        budgetMinor: 5_500_000,
        ownerId: person.id,
        joinCode,
      });

      const [host, aarav, mira, kabir] = await tx
        .insert(companions)
        .values([
          {
            journeyId,
            personId: person.id,
            displayName: person.name,
            role: "admin",
            activeFrom: startDate,
          },
          {
            journeyId,
            personId: guestPeople[0].id,
            displayName: guestPeople[0].name,
            activeFrom: startDate,
          },
          {
            journeyId,
            personId: guestPeople[1].id,
            displayName: guestPeople[1].name,
            activeFrom: startDate,
          },
          {
            journeyId,
            personId: guestPeople[2].id,
            displayName: guestPeople[2].name,
            activeFrom: addDays(startDate, 2),
          },
        ])
        .returning();
      const members = [host, aarav, mira, kabir];

      await tx.insert(waypoints).values([
        { journeyId, label: "Pune", position: 0 },
        {
          journeyId,
          label: "Kolhapur",
          position: 1,
          modeFromPrevious: "car",
          note: "Breakfast stop",
        },
        {
          journeyId,
          label: "Amboli",
          position: 2,
          modeFromPrevious: "bus",
          note: "Waterfall detour",
        },
        {
          journeyId,
          label: "Panaji",
          position: 3,
          modeFromPrevious: "car",
          note: "Market and old town",
        },
        { journeyId, label: "Goa", position: 4, modeFromPrevious: "bus" },
      ]);

      await tx.insert(costs).values([
        {
          journeyId,
          title: "First-night guesthouse",
          amountMinor: 375_000,
          category: "Stay",
          spentOn: startDate,
          payerId: host.id,
          participantIds: members.slice(0, 3).map((member) => member.id),
          splitType: "equal",
          splitValues: {},
        },
        {
          journeyId,
          title: "Scooters for the coast",
          amountMinor: 135_000,
          category: "Transport",
          spentOn: addDays(startDate, 2),
          payerId: mira.id,
          participantIds: members.map((member) => member.id),
          splitType: "equal",
          splitValues: {},
        },
      ]);
    });

    return Response.json({ journeyId }, { status: 201 });
  } catch (error) {
    return failed(error);
  }
}
