import { eq } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/db";
import { companions, costs, journeys } from "@/db/schema";
import { activeOn } from "@/lib/ledger";
import { failed, readJson, unauthenticated } from "@/server/api";
import { activePerson } from "@/server/session";

const expenseSchema = z.object({
  title: z.string().trim().min(2).max(90),
  amount: z.string().regex(/^\d{1,9}(?:\.\d{1,2})?$/, "Enter an amount with up to two decimals."),
  category: z.enum(["stay", "food", "transport", "activity", "other"]),
  spentOn: z.iso.date(),
  payerId: z.string().uuid(),
  participantIds: z.array(z.string().uuid()).min(1).max(50),
  splitType: z.enum(["equal", "exact"]).default("equal"),
  splitValues: z.record(z.string(), z.string()).default({}),
});

function toMinor(amount: string) {
  const [whole, fraction = ""] = amount.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export async function POST(request: Request, context: { params: Promise<{ tripId: string }> }) {
  try {
    const person = await activePerson();
    if (!person) return unauthenticated();
    const { tripId } = await context.params;
    const db = database();
    const [journey] = await db.select().from(journeys).where(eq(journeys.id, tripId)).limit(1);
    if (!journey) return Response.json({ error: "Journey not found." }, { status: 404 });
    const roster = await db.select().from(companions).where(eq(companions.journeyId, tripId));
    const member = roster.find((entry) => entry.personId === person.id);
    if (!member)
      return Response.json({ error: "You are not a member of this journey." }, { status: 403 });
    const parsed = await readJson(request, expenseSchema);
    if (!parsed.data) return parsed.response;
    const input = parsed.data;
    if (input.spentOn < journey.startDate || input.spentOn > journey.endDate) {
      return Response.json(
        { error: "Choose an expense date within the trip dates." },
        { status: 400 },
      );
    }
    const uniqueIds = [...new Set(input.participantIds)];
    const participants = roster.filter((entry) => uniqueIds.includes(entry.id));
    if (participants.length !== uniqueIds.length) {
      return Response.json(
        { error: "Every split participant must belong to this trip." },
        { status: 400 },
      );
    }
    if (!roster.some((entry) => entry.id === input.payerId)) {
      return Response.json({ error: "Choose a payer from this trip." }, { status: 400 });
    }
    const outsideWindow = participants.find(
      (entry) =>
        !activeOn(
          {
            id: entry.id,
            name: entry.displayName,
            activeFrom: entry.activeFrom,
            activeUntil: entry.activeUntil,
          },
          input.spentOn,
        ),
    );
    if (outsideWindow && member.role !== "admin") {
      return Response.json(
        { error: "Only a trip admin can include someone outside their travel dates." },
        { status: 403 },
      );
    }
    const amountMinor = toMinor(input.amount);
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
      return Response.json({ error: "The amount must be greater than zero." }, { status: 400 });
    }
    const splitValues: Record<string, number> = {};
    if (input.splitType === "exact") {
      for (const id of uniqueIds) {
        const value = input.splitValues[id];
        if (!value || !/^\d{1,9}(?:\.\d{1,2})?$/.test(value)) {
          return Response.json(
            {
              error: `Enter a valid exact share for ${roster.find((entry) => entry.id === id)?.displayName ?? "each person"}.`,
            },
            { status: 400 },
          );
        }
        splitValues[id] = toMinor(value);
      }
      if (Object.values(splitValues).reduce((sum, value) => sum + value, 0) !== amountMinor) {
        return Response.json(
          { error: "Exact shares must add up to the expense total." },
          { status: 400 },
        );
      }
    }
    const [cost] = await db
      .insert(costs)
      .values({
        journeyId: tripId,
        title: input.title,
        amountMinor,
        category: input.category,
        spentOn: input.spentOn,
        payerId: input.payerId,
        participantIds: uniqueIds,
        splitType: input.splitType,
        splitValues,
      })
      .returning();
    return Response.json({ expense: cost }, { status: 201 });
  } catch (error) {
    return failed(error);
  }
}
