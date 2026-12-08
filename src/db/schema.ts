import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";
import { CATEGORIES, PARTICIPANT_MODES, SPLIT_TYPES, TRAVEL_MODES } from "../lib/constants";

/**
 * Text compared byte-by-byte. Fractional-index keys mix upper and lower case
 * ("a0", "Zz"), so locale collations would sort them wrongly.
 */
const binaryText = customType<{ data: string }>({
  dataType: () => 'text COLLATE "C"',
});

/* ------------------------------------------------------------------ */
/* Enums                                                               */
/* ------------------------------------------------------------------ */

export const tripStatus = pgEnum("trip_status", ["active", "closed"]);
export const memberRole = pgEnum("member_role", ["admin", "member"]);
export const travelMode = pgEnum("travel_mode", TRAVEL_MODES);
export const expenseCategory = pgEnum("expense_category", CATEGORIES);
export const splitType = pgEnum("split_type", SPLIT_TYPES);
export const participantMode = pgEnum("participant_mode", PARTICIPANT_MODES);

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* ------------------------------------------------------------------ */
/* Auth.js tables                                                      */
/* ------------------------------------------------------------------ */

export const users = pgTable("user", {
  id: id(),
  name: text(),
  email: text().unique(),
  emailVerified: timestamp({ mode: "date", withTimezone: true }),
  image: text(),
  isGuest: boolean().notNull().default(false),
  createdAt: createdAt(),
});

export const accounts = pgTable(
  "account",
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text().$type<AdapterAccountType>().notNull(),
    provider: text().notNull(),
    providerAccountId: text().notNull(),
    refresh_token: text(),
    access_token: text(),
    expires_at: integer(),
    token_type: text(),
    scope: text(),
    id_token: text(),
    session_state: text(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("session", {
  sessionToken: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp({ mode: "date", withTimezone: true }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_token",
  {
    identifier: text().notNull(),
    token: text().notNull(),
    expires: timestamp({ mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

/* ------------------------------------------------------------------ */
/* Trips                                                               */
/* ------------------------------------------------------------------ */

export const trips = pgTable(
  "trip",
  {
    id: id(),
    name: text().notNull(),
    /** First day of the trip (trip-local calendar date, YYYY-MM-DD). */
    startDate: date({ mode: "string" }).notNull(),
    endDate: date({ mode: "string" }).notNull(),
    /** ISO 4217 base currency; all balances are kept in this currency. */
    currency: text().notNull().default("INR"),
    /** IANA time zone used to turn timestamps into trip days. */
    timezone: text().notNull().default("Asia/Kolkata"),
    joinCode: text().notNull(),
    status: tripStatus().notNull().default("active"),
    closedAt: timestamp({ withTimezone: true }),
    isDemo: boolean().notNull().default(false),
    /** Optional overall budget in minor units. */
    budgetMinor: bigint({ mode: "number" }),
    createdById: text().references(() => users.id, { onDelete: "set null" }),
    version: integer().notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("trip_join_code_idx").on(t.joinCode)],
);

/**
 * A person on a trip. May be linked to a user account, or be a placeholder
 * the admin added ("Neha") that a user can later claim when they join.
 */
export const members = pgTable(
  "member",
  {
    id: id(),
    tripId: text()
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    userId: text().references(() => users.id, { onDelete: "set null" }),
    displayName: text().notNull(),
    role: memberRole().notNull().default("member"),
    /** First trip day this person shares costs (inclusive). */
    activeFrom: date({ mode: "string" }).notNull(),
    /** Last trip day this person shares costs (inclusive); null = still on the trip. */
    activeUntil: date({ mode: "string" }),
    /** Exact moment the person joined (audit trail). */
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    leftAt: timestamp({ withTimezone: true }),
    /** Index into the pastel avatar palette. */
    color: integer().notNull().default(0),
    /** UPI id for one-tap settle-up (optional). */
    upiId: text(),
    version: integer().notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("member_trip_idx").on(t.tripId),
    uniqueIndex("member_trip_user_idx")
      .on(t.tripId, t.userId)
      .where(sql`${t.userId} is not null`),
  ],
);

/* ------------------------------------------------------------------ */
/* Route                                                               */
/* ------------------------------------------------------------------ */

export const stops = pgTable(
  "stop",
  {
    id: id(),
    tripId: text()
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /**
     * Fractional index (lexicographically sortable). Inserting between two
     * stops only writes the new row, so concurrent edits never renumber.
     */
    position: binaryText().notNull(),
    lat: doublePrecision(),
    lng: doublePrecision(),
    arriveAt: timestamp({ withTimezone: true }),
    departAt: timestamp({ withTimezone: true }),
    /** Manual stay duration when arrival/departure are not both set. */
    stayMinutes: integer(),
    notes: text(),
    /** Travel mode for the leg that ARRIVES at this stop (null for the first stop). */
    modeFromPrev: travelMode(),
    legMinutes: integer(),
    legNotes: text(),
    version: integer().notNull().default(1),
    updatedById: text().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("stop_trip_pos_idx").on(t.tripId, t.position)],
);

/* ------------------------------------------------------------------ */
/* Expenses                                                            */
/* ------------------------------------------------------------------ */

export const expenses = pgTable(
  "expense",
  {
    id: id(),
    tripId: text()
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    title: text().notNull(),
    /** Amount in the trip's base currency, minor units (paise). */
    amountMinor: bigint({ mode: "number" }).notNull(),
    /** What was actually paid, if in another currency. */
    originalAmountMinor: bigint({ mode: "number" }),
    originalCurrency: text(),
    fxRate: text(),
    category: expenseCategory().notNull().default("other"),
    /** Trip-local calendar date the cost belongs to. */
    spentOn: date({ mode: "string" }).notNull(),
    paidById: text()
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
    splitType: splitType().notNull().default("equal"),
    /** auto = everyone on the trip that day; custom = the listed people. */
    participantMode: participantMode().notNull().default("auto"),
    /** Booked/fixed cost entered up front (hotel, tickets, rental). */
    isPlanned: boolean().notNull().default(false),
    stopId: text().references(() => stops.id, { onDelete: "set null" }),
    notes: text(),
    createdById: text().references(() => users.id, { onDelete: "set null" }),
    updatedById: text().references(() => users.id, { onDelete: "set null" }),
    version: integer().notNull().default(1),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("expense_trip_idx").on(t.tripId, t.spentOn)],
);

/**
 * Per-person split rows. Meaning of `value` depends on the expense's split type:
 * equal → unused (row = included), exact → minor units, shares → weight,
 * percent → basis points (10000 = 100%).
 */
export const expenseSplits = pgTable(
  "expense_split",
  {
    expenseId: text()
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    memberId: text()
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    value: bigint({ mode: "number" }),
  },
  (t) => [primaryKey({ columns: [t.expenseId, t.memberId] })],
);

/** A real-world payment between two people ("Karan paid Aman ₹2,900"). */
export const settlements = pgTable(
  "settlement",
  {
    id: id(),
    tripId: text()
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    fromId: text()
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    toId: text()
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    amountMinor: bigint({ mode: "number" }).notNull(),
    paidOn: date({ mode: "string" }).notNull(),
    method: text(),
    note: text(),
    createdById: text().references(() => users.id, { onDelete: "set null" }),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("settlement_trip_idx").on(t.tripId)],
);

/** Human-readable activity feed (who changed what). */
export const activities = pgTable(
  "activity",
  {
    id: id(),
    tripId: text()
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    actorId: text().references(() => users.id, { onDelete: "set null" }),
    actorName: text(),
    kind: text().notNull(),
    summary: text().notNull(),
    data: jsonb(),
    createdAt: createdAt(),
  },
  (t) => [index("activity_trip_idx").on(t.tripId, t.createdAt)],
);

/* ------------------------------------------------------------------ */
/* AI stop ideas (suggestions only — never money)                      */
/* ------------------------------------------------------------------ */

/**
 * Places-to-visit and local-food ideas for a place, shared by every trip that
 * stops there. Keyed by normalised name + rounded coordinates (see placeKey).
 */
export const placeIdeas = pgTable("place_idea", {
  placeKey: text().primaryKey(),
  label: text().notNull(),
  /** `Ideas` from src/lib/ideas.ts, validated before it is stored. */
  data: jsonb().notNull(),
  model: text().notNull(),
  createdAt: createdAt(),
});

/** One row per real call to the AI model, for the daily per-user and global caps. */
export const ideaRequests = pgTable(
  "idea_request",
  {
    id: id(),
    userId: text().references(() => users.id, { onDelete: "set null" }),
    placeKey: text().notNull(),
    ok: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("idea_request_user_idx").on(t.userId, t.createdAt),
    index("idea_request_time_idx").on(t.createdAt),
  ],
);

/* ------------------------------------------------------------------ */
/* Relations                                                           */
/* ------------------------------------------------------------------ */

export const tripRelations = relations(trips, ({ many }) => ({
  members: many(members),
  stops: many(stops),
  expenses: many(expenses),
  settlements: many(settlements),
}));

export const memberRelations = relations(members, ({ one }) => ({
  trip: one(trips, { fields: [members.tripId], references: [trips.id] }),
  user: one(users, { fields: [members.userId], references: [users.id] }),
}));

export const stopRelations = relations(stops, ({ one }) => ({
  trip: one(trips, { fields: [stops.tripId], references: [trips.id] }),
}));

export const expenseRelations = relations(expenses, ({ one, many }) => ({
  trip: one(trips, { fields: [expenses.tripId], references: [trips.id] }),
  paidBy: one(members, { fields: [expenses.paidById], references: [members.id] }),
  splits: many(expenseSplits),
}));

export const expenseSplitRelations = relations(expenseSplits, ({ one }) => ({
  expense: one(expenses, { fields: [expenseSplits.expenseId], references: [expenses.id] }),
  member: one(members, { fields: [expenseSplits.memberId], references: [members.id] }),
}));

export const settlementRelations = relations(settlements, ({ one }) => ({
  trip: one(trips, { fields: [settlements.tripId], references: [trips.id] }),
}));

export type Trip = typeof trips.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Stop = typeof stops.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type ExpenseSplit = typeof expenseSplits.$inferSelect;
export type Settlement = typeof settlements.$inferSelect;
export type Activity = typeof activities.$inferSelect;
