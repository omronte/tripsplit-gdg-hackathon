"use server";

import { and, count, eq, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { expenseSplits, expenses, members, settlements } from "@/db/schema";
import { memberUpdateSchema } from "@/lib/validation";
import { ActionError, assertMember } from "@/server/session";
import { afterChange, conflict, run } from "./util";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const addSchema = z.object({
  tripId: z.string(),
  displayName: z.string().trim().min(1, "Enter a name").max(40),
  activeFrom: dateStr,
});

/** Admin adds someone who isn't on the app yet; they can claim the spot when they join. */
export async function addMember(input: z.input<typeof addSchema>) {
  return run(async () => {
    const v = addSchema.parse(input);
    const { user } = await assertMember(v.tripId, { admin: true });
    const [{ n }] = await db
      .select({ n: count() })
      .from(members)
      .where(eq(members.tripId, v.tripId));
    const [m] = await db
      .insert(members)
      .values({
        tripId: v.tripId,
        displayName: v.displayName,
        activeFrom: v.activeFrom,
        color: Number(n) % 8,
      })
      .returning();
    await afterChange(v.tripId, user, "member.add", `${user.name} added ${m.displayName}`);
    return { memberId: m.id };
  });
}

export async function updateMember(input: z.input<typeof memberUpdateSchema>) {
  return run(async () => {
    const v = memberUpdateSchema.parse(input);
    const { user, trip, member: me } = await assertMember(v.tripId);
    const isSelf = me.id === v.memberId;
    const isAdmin = me.role === "admin";
    if (!isAdmin && !isSelf)
      throw new ActionError("Only a trip admin can edit other people", "forbidden");

    const [target] = await db
      .select()
      .from(members)
      .where(and(eq(members.id, v.memberId), eq(members.tripId, v.tripId)))
      .limit(1);
    if (!target) throw new ActionError("Person not found", "not_found");

    const datesChanged = target.activeFrom !== v.activeFrom || target.activeUntil !== v.activeUntil;
    if (datesChanged && !isAdmin) {
      throw new ActionError("Only a trip admin can change join or leave dates", "forbidden");
    }
    if (v.activeUntil && v.activeUntil < v.activeFrom) {
      throw new ActionError("Last day can't be before the join day");
    }
    const outside = (d: string) => d < trip.startDate || d > trip.endDate;
    if (outside(v.activeFrom) || (v.activeUntil && outside(v.activeUntil))) {
      throw new ActionError("Pick days within the trip's dates");
    }

    const updated = await db
      .update(members)
      .set({
        displayName: v.displayName,
        activeFrom: v.activeFrom,
        activeUntil: v.activeUntil,
        leftAt: v.activeUntil ? (target.leftAt ?? new Date()) : null,
        upiId: v.upiId ?? null,
        version: sql`${members.version} + 1`,
      })
      .where(and(eq(members.id, v.memberId), eq(members.version, v.version)))
      .returning({ id: members.id });
    if (!updated[0]) conflict("person");
    await afterChange(v.tripId, user, "member.update", `${user.name} updated ${v.displayName}`);
    return null;
  });
}

const leftSchema = z.object({
  tripId: z.string(),
  memberId: z.string(),
  /** Last day they share costs (inclusive). null = back on the trip. */
  lastDay: dateStr.nullable(),
});

export async function setMemberLeft(input: z.input<typeof leftSchema>) {
  return run(async () => {
    const v = leftSchema.parse(input);
    const { user, trip, member: me } = await assertMember(v.tripId);
    if (me.role !== "admin" && me.id !== v.memberId) {
      throw new ActionError("Only a trip admin can mark other people as left", "forbidden");
    }
    const [target] = await db
      .select()
      .from(members)
      .where(and(eq(members.id, v.memberId), eq(members.tripId, v.tripId)))
      .limit(1);
    if (!target) throw new ActionError("Person not found", "not_found");
    if (v.lastDay && v.lastDay < target.activeFrom) {
      throw new ActionError("Last day can't be before the day they joined");
    }
    if (v.lastDay && v.lastDay > trip.endDate)
      throw new ActionError("Pick a day within the trip's dates");
    await db
      .update(members)
      .set({
        activeUntil: v.lastDay,
        leftAt: v.lastDay ? new Date() : null,
        version: sql`${members.version} + 1`,
      })
      .where(eq(members.id, v.memberId));
    await afterChange(
      v.tripId,
      user,
      v.lastDay ? "member.left" : "member.rejoin",
      v.lastDay
        ? `${target.displayName} left the trip`
        : `${target.displayName} is back on the trip`,
    );
    return null;
  });
}

const roleSchema = z.object({
  tripId: z.string(),
  memberId: z.string(),
  role: z.enum(["admin", "member"]),
});

export async function setMemberRole(input: z.input<typeof roleSchema>) {
  return run(async () => {
    const v = roleSchema.parse(input);
    const { user } = await assertMember(v.tripId, { admin: true, allowClosed: true });
    const [target] = await db
      .select()
      .from(members)
      .where(and(eq(members.id, v.memberId), eq(members.tripId, v.tripId)))
      .limit(1);
    if (!target) throw new ActionError("Person not found", "not_found");
    if (v.role === "admin" && !target.userId) {
      throw new ActionError("They need to join the trip before becoming an admin");
    }
    if (v.role === "member") {
      const [{ n }] = await db
        .select({ n: count() })
        .from(members)
        .where(
          and(eq(members.tripId, v.tripId), eq(members.role, "admin"), ne(members.id, v.memberId)),
        );
      if (Number(n) === 0) throw new ActionError("A trip needs at least one admin");
    }
    await db
      .update(members)
      .set({ role: v.role, version: sql`${members.version} + 1` })
      .where(eq(members.id, v.memberId));
    await afterChange(
      v.tripId,
      user,
      "member.role",
      `${user.name} made ${target.displayName} ${v.role === "admin" ? "an admin" : "a member"}`,
    );
    return null;
  });
}

export async function removeMember(input: { tripId: string; memberId: string }) {
  return run(async () => {
    const { user, member: me } = await assertMember(input.tripId, { admin: true });
    if (me.id === input.memberId) throw new ActionError("You can't remove yourself");
    const [target] = await db
      .select()
      .from(members)
      .where(and(eq(members.id, input.memberId), eq(members.tripId, input.tripId)))
      .limit(1);
    if (!target) throw new ActionError("Person not found", "not_found");

    const [paid] = await db
      .select({ n: count() })
      .from(expenses)
      .where(and(eq(expenses.paidById, input.memberId), sql`${expenses.deletedAt} is null`));
    const [split] = await db
      .select({ n: count() })
      .from(expenseSplits)
      .innerJoin(expenses, eq(expenses.id, expenseSplits.expenseId))
      .where(and(eq(expenseSplits.memberId, input.memberId), sql`${expenses.deletedAt} is null`));
    const [paidBack] = await db
      .select({ n: count() })
      .from(settlements)
      .where(
        and(
          or(eq(settlements.fromId, input.memberId), eq(settlements.toId, input.memberId)),
          sql`${settlements.deletedAt} is null`,
        ),
      );
    if (Number(paid.n) + Number(split.n) + Number(paidBack.n) > 0) {
      throw new ActionError(
        `${target.displayName} is part of some expenses. Mark them as left instead, so the numbers stay right.`,
      );
    }
    await db.transaction(async (tx) => {
      // Expenses they paid that are already in the bin would block the delete.
      await tx
        .delete(expenses)
        .where(and(eq(expenses.paidById, input.memberId), sql`${expenses.deletedAt} is not null`));
      await tx.delete(members).where(eq(members.id, input.memberId));
    });
    await afterChange(
      input.tripId,
      user,
      "member.remove",
      `${user.name} removed ${target.displayName}`,
    );
    return null;
  });
}
