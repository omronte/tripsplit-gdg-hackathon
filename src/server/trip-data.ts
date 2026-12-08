import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import {
  activities,
  expenseSplits,
  expenses,
  members,
  settlements,
  stops,
  trips,
  users,
} from "@/db/schema";
import type { Category, ParticipantMode, SplitType, TravelMode } from "@/lib/constants";
import {
  computeLedger,
  dateInZone,
  daysBetween,
  pairwiseTransferCount,
  simplifyDebts,
  type ExclusionReason,
  type LedgerExpense,
  type LedgerMember,
  type MemberBalance,
  type Transfer,
} from "@/lib/money";

export interface MemberView {
  id: string;
  userId: string | null;
  displayName: string;
  role: "admin" | "member";
  activeFrom: string;
  activeUntil: string | null;
  joinedAt: string;
  leftAt: string | null;
  color: number;
  upiId: string | null;
  version: number;
  image: string | null;
  isPlaceholder: boolean;
}

export interface StopView {
  id: string;
  name: string;
  position: string;
  lat: number | null;
  lng: number | null;
  arriveAt: string | null;
  departAt: string | null;
  stayMinutes: number | null;
  notes: string | null;
  modeFromPrev: TravelMode | null;
  legMinutes: number | null;
  legNotes: string | null;
  version: number;
  updatedAt: string;
}

export interface ExpenseView {
  id: string;
  title: string;
  amountMinor: number;
  originalAmountMinor: number | null;
  originalCurrency: string | null;
  fxRate: string | null;
  category: Category;
  spentOn: string;
  paidById: string;
  splitType: SplitType;
  participantMode: ParticipantMode;
  isPlanned: boolean;
  stopId: string | null;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  splits: { memberId: string; value: number | null }[];
  shares: Record<string, number>;
  excluded: { memberId: string; reason: ExclusionReason }[];
  payerFallback: boolean;
}

export interface SettlementView {
  id: string;
  fromId: string;
  toId: string;
  amountMinor: number;
  paidOn: string;
  method: string | null;
  note: string | null;
  createdAt: string;
}

export interface TripView {
  trip: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    currency: string;
    timezone: string;
    joinCode: string;
    status: "active" | "closed";
    closedAt: string | null;
    isDemo: boolean;
    budgetMinor: number | null;
    version: number;
    dayCount: number;
    /** Today's date in the trip's time zone. */
    today: string;
  };
  me: { memberId: string; role: "admin" | "member"; userId: string };
  members: MemberView[];
  stops: StopView[];
  expenses: ExpenseView[];
  settlements: SettlementView[];
  balances: Record<string, MemberBalance>;
  transfers: Transfer[];
  unsimplifiedCount: number;
  totalSpend: number;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export const loadTripView = cache(
  async (tripId: string, userId: string): Promise<TripView | null> => {
    const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
    if (!trip) return null;

    const [memberRows, stopRows, expenseRows, settlementRows] = await Promise.all([
      db
        .select({ member: members, image: users.image })
        .from(members)
        .leftJoin(users, eq(users.id, members.userId))
        .where(eq(members.tripId, tripId))
        .orderBy(asc(members.joinedAt), asc(members.id)),
      db
        .select()
        .from(stops)
        .where(eq(stops.tripId, tripId))
        .orderBy(asc(stops.position), asc(stops.id)),
      db
        .select()
        .from(expenses)
        .where(and(eq(expenses.tripId, tripId), isNull(expenses.deletedAt)))
        .orderBy(desc(expenses.spentOn), desc(expenses.createdAt)),
      db
        .select()
        .from(settlements)
        .where(and(eq(settlements.tripId, tripId), isNull(settlements.deletedAt)))
        .orderBy(desc(settlements.paidOn), desc(settlements.createdAt)),
    ]);

    const me = memberRows.find((r) => r.member.userId === userId)?.member;
    if (!me) return null;

    const splitRows = expenseRows.length
      ? await db
          .select()
          .from(expenseSplits)
          .where(
            inArray(
              expenseSplits.expenseId,
              expenseRows.map((e) => e.id),
            ),
          )
      : [];
    const splitsByExpense = new Map<string, { memberId: string; value: number | null }[]>();
    for (const s of splitRows) {
      const list = splitsByExpense.get(s.expenseId) ?? [];
      list.push({ memberId: s.memberId, value: s.value });
      splitsByExpense.set(s.expenseId, list);
    }

    const ledgerMembers: LedgerMember[] = memberRows.map(({ member }, order) => ({
      id: member.id,
      name: member.displayName,
      activeFrom: member.activeFrom,
      activeUntil: member.activeUntil,
      order,
    }));
    const ledgerExpenses: LedgerExpense[] = expenseRows.map((e) => ({
      id: e.id,
      title: e.title,
      amountMinor: e.amountMinor,
      spentOn: e.spentOn,
      paidById: e.paidById,
      category: e.category,
      splitType: e.splitType,
      participantMode: e.participantMode,
      splits: splitsByExpense.get(e.id) ?? [],
    }));
    const ledger = computeLedger({
      members: ledgerMembers,
      expenses: ledgerExpenses,
      settlements: settlementRows.map((s) => ({
        fromId: s.fromId,
        toId: s.toId,
        amountMinor: s.amountMinor,
        paidOn: s.paidOn,
      })),
    });

    const balances = Object.fromEntries([...ledger.balances].map(([id, b]) => [id, b]));
    const transfers = simplifyDebts(
      [...ledger.balances.values()].map((b) => ({ id: b.memberId, net: b.net })),
    );

    return {
      trip: {
        id: trip.id,
        name: trip.name,
        startDate: trip.startDate,
        endDate: trip.endDate,
        currency: trip.currency,
        timezone: trip.timezone,
        joinCode: trip.joinCode,
        status: trip.status,
        closedAt: iso(trip.closedAt),
        isDemo: trip.isDemo,
        budgetMinor: trip.budgetMinor,
        version: trip.version,
        dayCount: daysBetween(trip.startDate, trip.endDate) + 1,
        today: dateInZone(new Date(), trip.timezone),
      },
      me: { memberId: me.id, role: me.role, userId },
      members: memberRows.map(({ member: m, image }) => ({
        id: m.id,
        userId: m.userId,
        displayName: m.displayName,
        role: m.role,
        activeFrom: m.activeFrom,
        activeUntil: m.activeUntil,
        joinedAt: m.joinedAt.toISOString(),
        leftAt: iso(m.leftAt),
        color: m.color,
        upiId: m.upiId,
        version: m.version,
        image: image ?? null,
        isPlaceholder: m.userId === null,
      })),
      stops: stopRows.map((s) => ({
        id: s.id,
        name: s.name,
        position: s.position,
        lat: s.lat,
        lng: s.lng,
        arriveAt: iso(s.arriveAt),
        departAt: iso(s.departAt),
        stayMinutes: s.stayMinutes,
        notes: s.notes,
        modeFromPrev: s.modeFromPrev,
        legMinutes: s.legMinutes,
        legNotes: s.legNotes,
        version: s.version,
        updatedAt: s.updatedAt.toISOString(),
      })),
      expenses: expenseRows.map((e) => {
        const r = ledger.shares.get(e.id)!;
        return {
          id: e.id,
          title: e.title,
          amountMinor: e.amountMinor,
          originalAmountMinor: e.originalAmountMinor,
          originalCurrency: e.originalCurrency,
          fxRate: e.fxRate,
          category: e.category,
          spentOn: e.spentOn,
          paidById: e.paidById,
          splitType: e.splitType,
          participantMode: e.participantMode,
          isPlanned: e.isPlanned,
          stopId: e.stopId,
          notes: e.notes,
          version: e.version,
          createdAt: e.createdAt.toISOString(),
          updatedAt: e.updatedAt.toISOString(),
          splits: splitsByExpense.get(e.id) ?? [],
          shares: Object.fromEntries(r.shares),
          excluded: r.excluded,
          payerFallback: r.payerFallback,
        };
      }),
      settlements: settlementRows.map((s) => ({
        id: s.id,
        fromId: s.fromId,
        toId: s.toId,
        amountMinor: s.amountMinor,
        paidOn: s.paidOn,
        method: s.method,
        note: s.note,
        createdAt: s.createdAt.toISOString(),
      })),
      balances,
      transfers,
      unsimplifiedCount: pairwiseTransferCount(ledger.directDebts),
      totalSpend: ledgerExpenses.reduce((s, e) => s + e.amountMinor, 0),
    };
  },
);

export async function loadActivity(tripId: string, limit = 30) {
  const rows = await db
    .select()
    .from(activities)
    .where(eq(activities.tripId, tripId))
    .orderBy(desc(activities.createdAt))
    .limit(limit);
  return rows.map((a) => ({
    id: a.id,
    kind: a.kind,
    summary: a.summary,
    actorName: a.actorName,
    createdAt: a.createdAt.toISOString(),
  }));
}

/** The signed-in user's trips with a few headline numbers, newest first. */
export async function listMyTrips(userId: string) {
  const rows = await db
    .select({ tripId: members.tripId })
    .from(members)
    .innerJoin(trips, eq(trips.id, members.tripId))
    .where(eq(members.userId, userId))
    .orderBy(desc(trips.startDate), desc(trips.createdAt))
    .limit(50);
  const views = await Promise.all(rows.map((r) => loadTripView(r.tripId, userId)));
  return views
    .filter((v): v is TripView => v !== null)
    .map((v) => ({
      id: v.trip.id,
      name: v.trip.name,
      startDate: v.trip.startDate,
      endDate: v.trip.endDate,
      currency: v.trip.currency,
      status: v.trip.status,
      isDemo: v.trip.isDemo,
      role: v.me.role,
      memberCount: v.members.length,
      route:
        v.stops.length > 4
          ? [v.stops[0].name, `+${v.stops.length - 2} stops`, v.stops[v.stops.length - 1].name]
          : v.stops.map((s) => s.name),
      totalSpend: v.totalSpend,
      myNet: v.balances[v.me.memberId]?.net ?? 0,
    }));
}
