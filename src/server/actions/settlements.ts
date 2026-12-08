"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { members, settlements } from "@/db/schema";
import { formatMoney } from "@/lib/money";
import { settlementSchema } from "@/lib/validation";
import { ActionError, assertMember } from "@/server/session";
import { afterChange, run } from "./util";

/** Record a real payment ("Karan paid Aman ₹2,900"). Allowed on closed trips too. */
export async function recordSettlement(input: z.input<typeof settlementSchema>) {
  return run(async () => {
    const v = settlementSchema.parse(input);
    const { user, trip } = await assertMember(v.tripId, { allowClosed: true });
    if (v.fromId === v.toId) throw new ActionError("Pick two different people");
    const people = await db
      .select({ id: members.id, name: members.displayName })
      .from(members)
      .where(and(eq(members.tripId, v.tripId), inArray(members.id, [v.fromId, v.toId])));
    if (people.length !== 2) throw new ActionError("Those people aren't on this trip");
    const name = (id: string) => people.find((p) => p.id === id)!.name;
    await db
      .insert(settlements)
      .values({ ...v, method: v.method ?? null, note: v.note ?? null, createdById: user.id });
    await afterChange(
      v.tripId,
      user,
      "settlement.add",
      `${name(v.fromId)} paid ${name(v.toId)} ${formatMoney(v.amountMinor, trip.currency)}`,
    );
    return null;
  });
}

export async function deleteSettlement(input: { tripId: string; settlementId: string }) {
  return run(async () => {
    const { user } = await assertMember(input.tripId, { allowClosed: true });
    const [row] = await db
      .update(settlements)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(settlements.id, input.settlementId),
          eq(settlements.tripId, input.tripId),
          isNull(settlements.deletedAt),
        ),
      )
      .returning({ id: settlements.id });
    if (!row) return null;
    await afterChange(input.tripId, user, "settlement.delete", `${user.name} removed a payment`);
    return null;
  });
}
