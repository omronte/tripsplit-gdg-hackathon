import { asc, eq } from "drizzle-orm";
import { database } from "@/db";
import { companions, costs, journeys, waypoints } from "@/db/schema";
import { calculateAccounts, tripGuide, type CostEntry, type RosterEntry } from "@/lib/ledger";
import { failed, unauthenticated } from "@/server/api";
import { activePerson } from "@/server/session";

export async function GET(_request: Request, context: { params: Promise<{ tripId: string }> }) {
  try {
    const person = await activePerson();
    if (!person) return unauthenticated();
    const { tripId } = await context.params;
    const db = database();
    const [journey] = await db.select().from(journeys).where(eq(journeys.id, tripId)).limit(1);
    if (!journey) return Response.json({ error: "Journey not found." }, { status: 404 });

    const rosterRows = await db.select().from(companions).where(eq(companions.journeyId, tripId));
    const me = rosterRows.find((member) => member.personId === person.id);
    if (!me)
      return Response.json({ error: "You are not a member of this journey." }, { status: 403 });
    const [route, ledgerRows] = await Promise.all([
      db
        .select()
        .from(waypoints)
        .where(eq(waypoints.journeyId, tripId))
        .orderBy(asc(waypoints.position)),
      db.select().from(costs).where(eq(costs.journeyId, tripId)).orderBy(asc(costs.spentOn)),
    ]);
    const roster: RosterEntry[] = rosterRows.map((entry) => ({
      id: entry.id,
      name: entry.displayName,
      activeFrom: entry.activeFrom,
      activeUntil: entry.activeUntil,
    }));
    const ledger: CostEntry[] = ledgerRows.map((entry) => ({
      id: entry.id,
      title: entry.title,
      amountMinor: entry.amountMinor,
      spentOn: entry.spentOn,
      payerId: entry.payerId,
      participantIds: entry.participantIds,
      splitType: entry.splitType as "equal" | "exact",
      splitValues: entry.splitValues,
      category: entry.category,
    }));
    const accounts = calculateAccounts(roster, ledger);
    const totalMinor = ledger.reduce((sum, entry) => sum + entry.amountMinor, 0);
    const date = new Date().toISOString().slice(0, 10);
    return Response.json({
      journey,
      rosterRows,
      route,
      expenses: ledgerRows,
      accounts,
      totalMinor,
      guide: tripGuide({
        date,
        startDate: journey.startDate,
        endDate: journey.endDate,
        stops: route.length,
        expenses: ledger.length,
        budgetMinor: journey.budgetMinor,
        totalMinor,
        accounts,
        currentPersonId: me.id,
      }),
      member: me,
    });
  } catch (error) {
    return failed(error);
  }
}
