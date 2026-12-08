import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";
import { db } from "@/db";
import { activities, expenseSplits, expenses, members, stops, trips } from "@/db/schema";
import { newJoinCode } from "@/lib/ids";
import { addDays, dateInZone } from "@/lib/money";
import type { SessionUser } from "@/server/session";

const TZ = "Asia/Kolkata";

/**
 * "2026-12-03" + "14:30" in IST → Date. Day 6 is today, so a time later than
 * now is pulled back into the recent past (a feed can't show the future).
 */
function at(date: string, time: string) {
  const t = new Date(`${date}T${time}:00+05:30`);
  const now = Date.now();
  if (t.getTime() <= now) return t;
  const minutesLater = (t.getTime() - new Date(`${date}T00:00:00+05:30`).getTime()) / 60000;
  return new Date(now - Math.max(1, 90 - minutesLater / 16) * 60000);
}

/** The demo trip a user already has, if any. */
export async function findDemoTrip(userId: string) {
  const [row] = await db
    .select({ id: trips.id })
    .from(trips)
    .innerJoin(members, eq(members.tripId, trips.id))
    .where(and(eq(members.userId, userId), eq(trips.isDemo, true)))
    .orderBy(desc(trips.createdAt))
    .limit(1);
  return row?.id ?? null;
}

/**
 * The PDF's sample scenario (section 9), as a live trip the visitor owns.
 * Dates are relative to today so "today" is Day 6 and the admin can close
 * the trip as the final step.
 *
 *  1. Aman creates "Rajasthan Trip" (Day 1–6): Delhi → Jaipur → Pushkar → Udaipur, invites Riya & Karan.
 *  2. Modes: Delhi→Jaipur train, Jaipur→Pushkar cab, Pushkar→Udaipur bus.
 *  3. Aman adds the Jaipur hotel (₹9,000) as a fixed cost shared by the three.
 *  4. Riya pays ₹2,400 for dinner on Day 2, split equally among all three.
 *  5. Day 3: Ajmer is added between Jaipur and Pushkar.
 *  6. Day 4: Neha joins via the link.
 *  7. Karan pays ₹1,200 for a scooter on Day 4, split among all four.
 *     Neha is not charged for the Day 2 dinner or the Jaipur hotel.
 *  9. Day 6: the admin (you, as Aman) closes the trip.
 *
 * A few more realistic expenses make the charts meaningful; they follow the
 * same rules (Neha only shares from Day 4).
 */
export async function createDemoTrip(user: SessionUser) {
  const today = dateInZone(new Date(), TZ);
  const d = (n: number) => addDays(today, n - 6); // Day n → date (Day 6 = today)
  const joinCode = await uniqueCode();

  return db.transaction(async (tx) => {
    const created = at(d(1), "06:40");
    const [trip] = await tx
      .insert(trips)
      .values({
        name: "Rajasthan Trip",
        startDate: d(1),
        endDate: d(6),
        currency: "INR",
        timezone: TZ,
        joinCode,
        isDemo: true,
        budgetMinor: 40_000_00,
        createdById: user.id,
        createdAt: created,
      })
      .returning();

    const [aman, riya, karan, neha] = await tx
      .insert(members)
      .values([
        {
          tripId: trip.id,
          userId: user.id,
          displayName: "Aman",
          role: "admin",
          activeFrom: d(1),
          color: 0,
          joinedAt: created,
          upiId: "aman.demo@okaxis",
        },
        {
          tripId: trip.id,
          displayName: "Riya",
          activeFrom: d(1),
          color: 2,
          joinedAt: at(d(1), "07:05"),
          upiId: "riya.demo@oksbi",
        },
        {
          tripId: trip.id,
          displayName: "Karan",
          activeFrom: d(1),
          color: 4,
          joinedAt: at(d(1), "07:12"),
        },
        {
          tripId: trip.id,
          displayName: "Neha",
          activeFrom: d(4),
          color: 1,
          joinedAt: at(d(4), "10:20"),
        },
      ])
      .returning();

    // Route. Ajmer was inserted between Jaipur and Pushkar on Day 3 (fractional key between theirs).
    const pDelhi = generateKeyBetween(null, null);
    const pJaipur = generateKeyBetween(pDelhi, null);
    const pPushkar = generateKeyBetween(pJaipur, null);
    const pUdaipur = generateKeyBetween(pPushkar, null);
    const pAjmer = generateKeyBetween(pJaipur, pPushkar);
    const stopRows = await tx
      .insert(stops)
      .values([
        {
          tripId: trip.id,
          name: "Delhi",
          position: pDelhi,
          lat: 28.6139,
          lng: 77.209,
          departAt: at(d(1), "06:05"),
          notes: "Meet at New Delhi station, gate 1. Shatabdi to Jaipur.",
          updatedById: user.id,
        },
        {
          tripId: trip.id,
          name: "Jaipur",
          position: pJaipur,
          lat: 26.9124,
          lng: 75.7873,
          arriveAt: at(d(1), "10:45"),
          departAt: at(d(3), "09:00"),
          modeFromPrev: "train" as const,
          legMinutes: 280,
          notes: "Hotel Pearl Palace (booked). Amber Fort, Hawa Mahal, Chokhi Dhani dinner.",
          updatedById: user.id,
        },
        {
          tripId: trip.id,
          name: "Ajmer",
          position: pAjmer,
          lat: 26.4499,
          lng: 74.6399,
          arriveAt: at(d(3), "11:30"),
          departAt: at(d(3), "17:00"),
          modeFromPrev: "car" as const,
          legMinutes: 150,
          notes: "Added on Day 3 — Dargah Sharif and Ana Sagar lake on the way to Pushkar.",
          updatedById: user.id,
        },
        {
          tripId: trip.id,
          name: "Pushkar",
          position: pPushkar,
          lat: 26.4897,
          lng: 74.5511,
          arriveAt: at(d(3), "17:45"),
          departAt: at(d(5), "21:30"),
          modeFromPrev: "car" as const,
          legMinutes: 40,
          notes: "Lakeside guesthouse. Scooters to Savitri temple.",
          updatedById: user.id,
        },
        {
          tripId: trip.id,
          name: "Udaipur",
          position: pUdaipur,
          lat: 24.5854,
          lng: 73.7125,
          arriveAt: at(d(6), "05:30"),
          modeFromPrev: "bus" as const,
          legMinutes: 480,
          notes: "Overnight sleeper bus. City Palace and Lake Pichola boat ride.",
          updatedById: user.id,
        },
      ])
      .returning();
    const stop = (name: string) => stopRows.find((s) => s.name === name)!.id;

    type Seed = {
      title: string;
      rupees: number;
      category: "stay" | "food" | "transport" | "activities" | "shopping" | "other";
      day: number;
      paidBy: typeof aman;
      /** Omit for "everyone on the trip that day" (auto). */
      people?: (typeof aman)[];
      planned?: boolean;
      stopName?: string;
      notes?: string;
      time: string;
      by: typeof aman;
    };
    const seeds: Seed[] = [
      // PDF step 3 — fixed cost entered up front, shared by the three.
      {
        title: "Jaipur hotel booking",
        rupees: 9000,
        category: "stay",
        day: 1,
        paidBy: aman,
        people: [aman, riya, karan],
        planned: true,
        stopName: "Jaipur",
        notes: "2 nights, 2 rooms. Booked before the trip.",
        time: "06:50",
        by: aman,
      },
      {
        title: "Shatabdi tickets Delhi → Jaipur",
        rupees: 2655,
        category: "transport",
        day: 1,
        paidBy: karan,
        people: [aman, riya, karan],
        planned: true,
        stopName: "Delhi",
        time: "06:55",
        by: karan,
      },
      {
        title: "Amber Fort entry + guide",
        rupees: 1350,
        category: "activities",
        day: 1,
        paidBy: riya,
        stopName: "Jaipur",
        time: "15:10",
        by: riya,
      },
      // PDF step 4 — Riya's dinner, equal among all three (auto: everyone on the trip that day).
      {
        title: "Dinner at Chokhi Dhani",
        rupees: 2400,
        category: "food",
        day: 2,
        paidBy: riya,
        stopName: "Jaipur",
        time: "21:40",
        by: riya,
      },
      {
        title: "Johari Bazaar block prints",
        rupees: 1800,
        category: "shopping",
        day: 2,
        paidBy: aman,
        people: [aman, riya],
        stopName: "Jaipur",
        notes: "Only Aman and Riya bought these.",
        time: "17:20",
        by: aman,
      },
      {
        title: "Cab Jaipur → Ajmer → Pushkar",
        rupees: 3200,
        category: "transport",
        day: 3,
        paidBy: aman,
        stopName: "Ajmer",
        time: "09:05",
        by: aman,
      },
      {
        title: "Lunch near Dargah",
        rupees: 960,
        category: "food",
        day: 3,
        paidBy: karan,
        stopName: "Ajmer",
        time: "13:30",
        by: karan,
      },
      // PDF step 7 — Karan's scooter on Day 4, split among all four (Neha joined today).
      {
        title: "Scooter rental",
        rupees: 1200,
        category: "transport",
        day: 4,
        paidBy: karan,
        stopName: "Pushkar",
        time: "11:05",
        by: karan,
      },
      {
        title: "Pushkar guesthouse (2 nights)",
        rupees: 4800,
        category: "stay",
        day: 4,
        paidBy: aman,
        stopName: "Pushkar",
        time: "12:00",
        by: aman,
      },
      {
        title: "Camel safari at sunset",
        rupees: 2200,
        category: "activities",
        day: 5,
        paidBy: neha,
        people: [riya, karan, neha],
        stopName: "Pushkar",
        notes: "Aman skipped this one.",
        time: "18:30",
        by: neha,
      },
      {
        title: "Sleeper bus to Udaipur",
        rupees: 2000,
        category: "transport",
        day: 5,
        paidBy: riya,
        stopName: "Pushkar",
        time: "20:45",
        by: riya,
      },
      {
        title: "Lake Pichola boat ride",
        rupees: 1600,
        category: "activities",
        day: 6,
        paidBy: neha,
        stopName: "Udaipur",
        time: "16:00",
        by: neha,
      },
    ];

    const names = new Map([aman, riya, karan, neha].map((m) => [m.id, m.displayName]));
    const log: (typeof activities.$inferInsert)[] = [
      {
        tripId: trip.id,
        actorId: user.id,
        actorName: "Aman",
        kind: "trip.create",
        summary: "Aman created the trip",
        createdAt: created,
      },
      {
        tripId: trip.id,
        actorName: "Riya",
        kind: "member.join",
        summary: "Riya joined the trip (shares costs from Day 1)",
        createdAt: at(d(1), "07:05"),
      },
      {
        tripId: trip.id,
        actorName: "Karan",
        kind: "member.join",
        summary: "Karan joined the trip (shares costs from Day 1)",
        createdAt: at(d(1), "07:12"),
      },
      {
        tripId: trip.id,
        actorId: user.id,
        actorName: "Aman",
        kind: "stop.mode",
        summary: "Aman set Delhi → Jaipur to Train",
        createdAt: at(d(1), "07:20"),
      },
      {
        tripId: trip.id,
        actorId: user.id,
        actorName: "Aman",
        kind: "stop.mode",
        summary: "Aman set Jaipur → Pushkar to Cab",
        createdAt: at(d(1), "07:21"),
      },
      {
        tripId: trip.id,
        actorId: user.id,
        actorName: "Aman",
        kind: "stop.mode",
        summary: "Aman set Pushkar → Udaipur to Bus",
        createdAt: at(d(1), "07:22"),
      },
      {
        tripId: trip.id,
        actorName: "Riya",
        kind: "stop.add",
        summary: "Riya added Ajmer between Jaipur and Pushkar",
        createdAt: at(d(3), "08:40"),
      },
      {
        tripId: trip.id,
        actorName: "Neha",
        kind: "member.join",
        summary: "Neha joined the trip (shares costs from Day 4)",
        createdAt: at(d(4), "10:20"),
      },
    ];

    for (const s of seeds) {
      const createdAt = at(d(s.day), s.time);
      const [e] = await tx
        .insert(expenses)
        .values({
          tripId: trip.id,
          title: s.title,
          amountMinor: s.rupees * 100,
          category: s.category,
          spentOn: d(s.day),
          paidById: s.paidBy.id,
          splitType: "equal",
          participantMode: s.people ? "custom" : "auto",
          isPlanned: s.planned ?? false,
          stopId: s.stopName ? stop(s.stopName) : null,
          notes: s.notes ?? null,
          createdById: s.by.userId,
          createdAt,
          updatedAt: createdAt,
        })
        .returning();
      if (s.people) {
        await tx
          .insert(expenseSplits)
          .values(s.people.map((p) => ({ expenseId: e.id, memberId: p.id, value: null })));
      }
      log.push({
        tripId: trip.id,
        actorId: s.by.userId,
        actorName: names.get(s.by.id)!,
        kind: "expense.add",
        summary: `${names.get(s.by.id)} added ${s.title} (₹${s.rupees.toLocaleString("en-IN")})`,
        createdAt,
      });
    }
    await tx.insert(activities).values(log);
    return trip.id;
  });
}

async function uniqueCode() {
  for (let i = 0; i < 6; i++) {
    const code = newJoinCode();
    const [hit] = await db
      .select({ id: trips.id })
      .from(trips)
      .where(eq(trips.joinCode, code))
      .limit(1);
    if (!hit) return code;
  }
  throw new Error("Could not create a join code");
}
