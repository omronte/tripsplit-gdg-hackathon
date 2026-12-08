"use server";

import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { expenseSplits, expenses, members, stops, type Member } from "@/db/schema";
import { computeShares, convertMinor, formatMoney, isActiveOn } from "@/lib/money";
import { formatDay } from "@/lib/format";
import { expenseSchema, expenseUpdateSchema } from "@/lib/validation";
import { ActionError, assertMember } from "@/server/session";
import { afterChange, conflict, run } from "./util";

type ExpenseFields = z.output<typeof expenseSchema>;

/**
 * Foreign-currency expenses: the trip-currency amount is always recomputed here from
 * what was paid and the rate, with the same integer conversion the form previews.
 */
function normalizeCurrency<T extends ExpenseFields>(v: T, tripCurrency: string): T {
  if (!v.originalCurrency || v.originalCurrency === tripCurrency) {
    return { ...v, originalCurrency: null, originalAmountMinor: null, fxRate: null };
  }
  if (!v.originalAmountMinor || !v.fxRate)
    throw new ActionError("Enter the amount and the exchange rate");
  const amountMinor = convertMinor(
    v.originalAmountMinor,
    v.originalCurrency,
    tripCurrency,
    v.fxRate,
  );
  if (!amountMinor) throw new ActionError("Check the exchange rate");
  return { ...v, amountMinor };
}

/**
 * Server-side checks shared by create and update:
 * - the date is one of the trip's days
 * - payer and split people belong to this trip
 * - only an admin may explicitly include someone outside their active dates
 * - the split adds up (same deterministic engine the balances use)
 */
async function validateExpense(
  v: ExpenseFields,
  me: Member,
  trip: { startDate: string; endDate: string },
) {
  // Every expense belongs to a trip day: that's what decides who shares it.
  if (v.spentOn < trip.startDate || v.spentOn > trip.endDate) {
    throw new ActionError(
      `Pick a day between ${formatDay(trip.startDate)} and ${formatDay(trip.endDate)}. Booked in advance? Use the day it's for.`,
      "invalid",
    );
  }
  const tripMembers = await db.select().from(members).where(eq(members.tripId, v.tripId));
  const byId = new Map(tripMembers.map((m) => [m.id, m]));
  if (!byId.has(v.paidById)) throw new ActionError("Pick who paid");

  const splits = v.participantMode === "auto" && v.splitType === "equal" ? [] : v.splits;
  if (v.participantMode === "custom" && splits.length === 0) {
    throw new ActionError("Pick at least one person to split with");
  }
  for (const s of splits) {
    const m = byId.get(s.memberId);
    if (!m) throw new ActionError("Someone in the split is not on this trip");
    if (v.participantMode === "custom" && !isActiveOn(m, v.spentOn) && me.role !== "admin") {
      throw new ActionError(
        `${m.displayName} wasn't on the trip on that day. Only an admin can include them.`,
        "forbidden",
      );
    }
  }
  if (v.stopId) {
    const [stop] = await db
      .select({ id: stops.id })
      .from(stops)
      .where(and(eq(stops.id, v.stopId), eq(stops.tripId, v.tripId)))
      .limit(1);
    if (!stop) throw new ActionError("That stop no longer exists");
  }

  // In "auto" mode with a non-equal split, the stored rows hold the values
  // for the people active that day; in "custom" mode they define the people.
  const ledgerMembers = tripMembers.map((m, order) => ({
    id: m.id,
    name: m.displayName,
    activeFrom: m.activeFrom,
    activeUntil: m.activeUntil,
    order,
  }));
  computeShares(
    {
      id: "draft",
      title: v.title,
      amountMinor: v.amountMinor,
      spentOn: v.spentOn,
      paidById: v.paidById,
      category: v.category,
      splitType: v.splitType,
      participantMode: v.participantMode,
      splits,
    },
    ledgerMembers,
  );
  return splits;
}

function fields(v: ExpenseFields) {
  return {
    title: v.title,
    amountMinor: v.amountMinor,
    originalAmountMinor: v.originalAmountMinor ?? null,
    originalCurrency: v.originalCurrency ?? null,
    fxRate: v.fxRate ?? null,
    category: v.category,
    spentOn: v.spentOn,
    paidById: v.paidById,
    splitType: v.splitType,
    participantMode: v.participantMode,
    isPlanned: v.isPlanned,
    stopId: v.stopId ?? null,
    notes: v.notes ?? null,
  };
}

export async function createExpense(input: z.input<typeof expenseSchema>) {
  return run(async () => {
    const parsed = expenseSchema.parse(input);
    const { user, trip, member } = await assertMember(parsed.tripId);
    const v = normalizeCurrency(parsed, trip.currency);
    const splits = await validateExpense(v, member, trip);
    const payerName =
      v.paidById === member.id
        ? member.displayName
        : ((
            await db
              .select({ n: members.displayName })
              .from(members)
              .where(eq(members.id, v.paidById))
              .limit(1)
          )[0]?.n ?? "someone");
    const expenseId = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(expenses)
        .values({ tripId: v.tripId, ...fields(v), createdById: user.id, updatedById: user.id })
        .returning({ id: expenses.id });
      if (splits.length) {
        await tx
          .insert(expenseSplits)
          .values(splits.map((s) => ({ expenseId: row.id, memberId: s.memberId, value: s.value })));
      }
      return row.id;
    });
    await afterChange(
      v.tripId,
      user,
      "expense.add",
      `${user.name} added ${v.title} (${formatMoney(v.amountMinor, trip.currency)}${
        v.paidById !== member.id ? `, paid by ${payerName}` : ""
      })`,
      { expenseId },
    );
    return { expenseId };
  });
}

export async function updateExpense(input: z.input<typeof expenseUpdateSchema>) {
  return run(async () => {
    const parsed = expenseUpdateSchema.parse(input);
    const { user, trip, member } = await assertMember(parsed.tripId);
    const v = normalizeCurrency(parsed, trip.currency);
    const splits = await validateExpense(v, member, trip);
    await db.transaction(async (tx) => {
      // Optimistic concurrency: only update the version the editor started from.
      const updated = await tx
        .update(expenses)
        .set({ ...fields(v), updatedById: user.id, version: sql`${expenses.version} + 1` })
        .where(
          and(
            eq(expenses.id, v.expenseId),
            eq(expenses.tripId, v.tripId),
            eq(expenses.version, v.version),
            isNull(expenses.deletedAt),
          ),
        )
        .returning({ id: expenses.id });
      if (!updated[0]) conflict("expense");
      await tx.delete(expenseSplits).where(eq(expenseSplits.expenseId, v.expenseId));
      if (splits.length) {
        await tx
          .insert(expenseSplits)
          .values(
            splits.map((s) => ({ expenseId: v.expenseId, memberId: s.memberId, value: s.value })),
          );
      }
    });
    await afterChange(
      v.tripId,
      user,
      "expense.update",
      `${user.name} edited ${v.title} (${formatMoney(v.amountMinor, trip.currency)})`,
      { expenseId: v.expenseId },
    );
    return null;
  });
}

export async function deleteExpense(input: { tripId: string; expenseId: string }) {
  return run(async () => {
    const { user } = await assertMember(input.tripId);
    const [row] = await db
      .update(expenses)
      .set({ deletedAt: new Date(), updatedById: user.id, version: sql`${expenses.version} + 1` })
      .where(
        and(
          eq(expenses.id, input.expenseId),
          eq(expenses.tripId, input.tripId),
          isNull(expenses.deletedAt),
        ),
      )
      .returning({ title: expenses.title });
    if (!row) return null;
    await afterChange(input.tripId, user, "expense.delete", `${user.name} deleted ${row.title}`, {
      expenseId: input.expenseId,
    });
    return null;
  });
}

/** Undo a delete. */
export async function restoreExpense(input: { tripId: string; expenseId: string }) {
  return run(async () => {
    const { user } = await assertMember(input.tripId);
    const [row] = await db
      .update(expenses)
      .set({ deletedAt: null, updatedById: user.id, version: sql`${expenses.version} + 1` })
      .where(
        and(
          eq(expenses.id, input.expenseId),
          eq(expenses.tripId, input.tripId),
          isNotNull(expenses.deletedAt),
        ),
      )
      .returning({ title: expenses.title });
    if (!row) return null;
    await afterChange(input.tripId, user, "expense.restore", `${user.name} restored ${row.title}`);
    return null;
  });
}
