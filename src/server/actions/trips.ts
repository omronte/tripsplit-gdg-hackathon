"use server";

import { and, count, eq, gte, isNull, lt, max, min, or, sql } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { expenses, members, stops, trips } from "@/db/schema";
import { formatDay } from "@/lib/format";
import { newJoinCode, normaliseJoinCode } from "@/lib/ids";
import { dateInZone } from "@/lib/money";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { tripCreateSchema, tripUpdateSchema, type TripCreateInput } from "@/lib/validation";
import { geocode } from "@/server/geocode";
import { ActionError, assertMember, getSessionUser } from "@/server/session";
import { afterChange, conflict, run } from "./util";

async function uniqueJoinCode() {
  for (let i = 0; i < 8; i++) {
    const code = newJoinCode();
    const [hit] = await db
      .select({ id: trips.id })
      .from(trips)
      .where(eq(trips.joinCode, code))
      .limit(1);
    if (!hit) return code;
  }
  throw new ActionError("Could not create a join code, please retry");
}

export async function createTrip(input: TripCreateInput) {
  return run(async () => {
    const user = await getSessionUser();
    if (!user) throw new ActionError("Please sign in first", "unauthorized");
    const v = tripCreateSchema.parse(input);
    const [joinCode, originAt] = await Promise.all([
      uniqueJoinCode(),
      v.originPoint ?? geocode(v.origin),
    ]);
    // The destination is looked up near the origin ("Udaipur" from Delhi, not elsewhere).
    const destinationAt =
      v.destinationPoint ??
      (await geocode(v.destination, originAt ? { points: [originAt], maxKm: Infinity } : null));

    const tripId = await db.transaction(async (tx) => {
      const [trip] = await tx
        .insert(trips)
        .values({
          name: v.name,
          startDate: v.startDate,
          endDate: v.endDate,
          currency: v.currency,
          joinCode,
          createdById: user.id,
        })
        .returning();
      await tx.insert(members).values({
        tripId: trip.id,
        userId: user.id,
        displayName: v.yourName?.trim() || user.name,
        role: "admin",
        activeFrom: v.startDate,
        color: 0,
      });
      const first = generateKeyBetween(null, null);
      await tx.insert(stops).values([
        { tripId: trip.id, name: v.origin, position: first, updatedById: user.id, ...originAt },
        {
          tripId: trip.id,
          name: v.destination,
          position: generateKeyBetween(first, null),
          updatedById: user.id,
          ...destinationAt,
        },
      ]);
      return trip.id;
    });

    await afterChange(tripId, user, "trip.create", `${user.name} created the trip`);
    revalidatePath("/trips");
    return { tripId };
  });
}

/** Look up a trip by join code (for the join page preview). */
/** Join codes are short, so limit how fast one network can try them (preview and join share it). */
const joinCodeTries = createRateLimiter({ limit: 30, windowMs: 10 * 60_000 });

async function limitJoinCodeTries() {
  if (!joinCodeTries.hit(clientIp(await headers())).ok) {
    throw new ActionError("Too many tries. Please wait a few minutes and try again.", "invalid");
  }
}

export async function previewJoinCode(code: string) {
  return run(async () => {
    await limitJoinCodeTries();
    const normalised = normaliseJoinCode(code);
    if (normalised.length < 4) throw new ActionError("That code looks too short");
    const [trip] = await db
      .select({ id: trips.id, name: trips.name })
      .from(trips)
      .where(eq(trips.joinCode, normalised))
      .limit(1);
    if (!trip) throw new ActionError("No trip found with that code", "not_found");
    return { code: normalised, tripId: trip.id, name: trip.name };
  });
}

const joinSchema = z.object({
  code: z.string(),
  claimMemberId: z.string().nullable().optional(),
  displayName: z.string().trim().max(40).optional(),
  /** The day they actually joined the group (defaults to today, clamped to the trip). */
  activeFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export async function joinTrip(input: z.input<typeof joinSchema>) {
  return run(async () => {
    const user = await getSessionUser();
    if (!user) throw new ActionError("Please sign in first", "unauthorized");
    await limitJoinCodeTries();
    const v = joinSchema.parse(input);
    const code = normaliseJoinCode(v.code);
    const [trip] = await db.select().from(trips).where(eq(trips.joinCode, code)).limit(1);
    if (!trip) throw new ActionError("This invite link is no longer valid", "not_found");

    const [existing] = await db
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.tripId, trip.id), eq(members.userId, user.id)))
      .limit(1);
    if (existing) return { tripId: trip.id };

    let joinedAs: string;
    let joinedFrom: string;
    if (v.claimMemberId) {
      // Claim a spot the admin reserved ("Neha"). Atomic: only if still unclaimed.
      const claimed = await db
        .update(members)
        .set({ userId: user.id, version: sql`${members.version} + 1` })
        .where(
          and(eq(members.id, v.claimMemberId), eq(members.tripId, trip.id), isNull(members.userId)),
        )
        .returning();
      if (!claimed[0]) throw new ActionError("Someone already claimed that spot", "conflict");
      joinedAs = claimed[0].displayName;
      joinedFrom = claimed[0].activeFrom;
    } else {
      const today = dateInZone(new Date(), trip.timezone);
      const [{ n }] = await db
        .select({ n: count() })
        .from(members)
        .where(eq(members.tripId, trip.id));
      const name = v.displayName?.trim() || user.name;
      // Joining before the trip starts → share from Day 1. Mid-trip → from today (or the day they say).
      let activeFrom =
        today < trip.startDate ? trip.startDate : today > trip.endDate ? trip.endDate : today;
      if (v.activeFrom) {
        if (v.activeFrom < trip.startDate || v.activeFrom > trip.endDate) {
          throw new ActionError("Pick a day within the trip dates");
        }
        activeFrom = v.activeFrom;
      }
      await db.insert(members).values({
        tripId: trip.id,
        userId: user.id,
        displayName: name,
        role: "member",
        activeFrom,
        joinedAt: new Date(),
        color: Number(n) % 8,
      });
      joinedAs = name;
      joinedFrom = activeFrom;
    }

    const fromDay =
      Math.round((Date.parse(joinedFrom) - Date.parse(trip.startDate)) / 86_400_000) + 1;
    await afterChange(
      trip.id,
      user,
      "member.join",
      `${joinedAs} joined the trip (shares costs from Day ${fromDay})`,
    );
    revalidatePath("/trips");
    return { tripId: trip.id };
  });
}

export async function updateTrip(input: z.input<typeof tripUpdateSchema>) {
  return run(async () => {
    const v = tripUpdateSchema.parse(input);
    const { user, trip } = await assertMember(v.tripId, { admin: true });

    if (v.currency !== trip.currency) {
      // Amounts are stored in the trip currency's minor units: changing it would change their meaning.
      const [{ n }] = await db
        .select({ n: count() })
        .from(expenses)
        .where(and(eq(expenses.tripId, v.tripId), isNull(expenses.deletedAt)));
      if (Number(n) > 0)
        throw new ActionError("The currency can't change once expenses have been added");
    }

    if (v.startDate > trip.startDate || v.endDate < trip.endDate) {
      // Shrinking the trip must not strand expenses or people outside its days.
      const [range] = await db
        .select({ first: min(expenses.spentOn), last: max(expenses.spentOn) })
        .from(expenses)
        .where(and(eq(expenses.tripId, v.tripId), isNull(expenses.deletedAt)));
      if (range?.first && range.first < v.startDate) {
        throw new ActionError(
          `There are expenses on ${formatDay(range.first)}. Move them to a later day before starting the trip on ${formatDay(v.startDate)}.`,
        );
      }
      if (range?.last && range.last > v.endDate) {
        throw new ActionError(
          `There are expenses on ${formatDay(range.last)}. Move them to an earlier day before ending the trip on ${formatDay(v.endDate)}.`,
        );
      }
      const people = await db.select().from(members).where(eq(members.tripId, v.tripId));
      const lateJoiner = people.find((m) => m.activeFrom > v.endDate);
      if (lateJoiner) {
        throw new ActionError(
          `${lateJoiner.displayName} joins on ${formatDay(lateJoiner.activeFrom)}, after the new last day. Change their join day first.`,
        );
      }
      const earlyLeaver = people.find((m) => m.activeUntil !== null && m.activeUntil < v.startDate);
      if (earlyLeaver) {
        throw new ActionError(
          `${earlyLeaver.displayName}'s last day is ${formatDay(earlyLeaver.activeUntil!)}, before the new first day. Change it first.`,
        );
      }
    }

    await db.transaction(async (tx) => {
      const updated = await tx
        .update(trips)
        .set({
          name: v.name,
          startDate: v.startDate,
          endDate: v.endDate,
          currency: v.currency,
          budgetMinor: v.budgetMinor ?? null,
          version: sql`${trips.version} + 1`,
        })
        .where(and(eq(trips.id, v.tripId), eq(trips.version, v.version)))
        .returning({ id: trips.id });
      if (!updated[0]) conflict("trip");
      if (v.startDate !== trip.startDate) {
        // People who were there "from the start" stay from the (new) start.
        await tx
          .update(members)
          .set({ activeFrom: v.startDate, version: sql`${members.version} + 1` })
          .where(
            and(
              eq(members.tripId, v.tripId),
              or(eq(members.activeFrom, trip.startDate), lt(members.activeFrom, v.startDate)),
            ),
          );
      }
      if (v.endDate < trip.endDate) {
        // Leaving on or after the new last day just means staying to the end.
        await tx
          .update(members)
          .set({ activeUntil: null, leftAt: null, version: sql`${members.version} + 1` })
          .where(and(eq(members.tripId, v.tripId), gte(members.activeUntil, v.endDate)));
      }
    });
    await afterChange(v.tripId, user, "trip.update", `${user.name} updated the trip details`);
    return null;
  });
}

export async function setTripStatus(tripId: string, status: "active" | "closed") {
  return run(async () => {
    const { user, trip } = await assertMember(tripId, { admin: true, allowClosed: true });
    if (trip.status === status) return null;
    await db
      .update(trips)
      .set({
        status,
        closedAt: status === "closed" ? new Date() : null,
        version: sql`${trips.version} + 1`,
      })
      .where(eq(trips.id, tripId));
    await afterChange(
      tripId,
      user,
      status === "closed" ? "trip.close" : "trip.reopen",
      status === "closed" ? `${user.name} closed the trip` : `${user.name} reopened the trip`,
    );
    return null;
  });
}

export async function regenerateJoinCode(tripId: string) {
  return run(async () => {
    const { user } = await assertMember(tripId, { admin: true, allowClosed: true });
    const joinCode = await uniqueJoinCode();
    await db.update(trips).set({ joinCode }).where(eq(trips.id, tripId));
    await afterChange(tripId, user, "trip.code", `${user.name} reset the invite link`);
    return { joinCode };
  });
}

export async function deleteTrip(tripId: string) {
  return run(async () => {
    await assertMember(tripId, { admin: true, allowClosed: true });
    await db.transaction(async (tx) => {
      // Expenses first: their payer link to members is RESTRICT.
      await tx.delete(expenses).where(eq(expenses.tripId, tripId));
      await tx.delete(trips).where(eq(trips.id, tripId));
    });
    revalidatePath("/trips");
    return null;
  });
}
