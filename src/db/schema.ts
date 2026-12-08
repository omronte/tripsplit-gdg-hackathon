import {
  bigint,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const key = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const created = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const people = pgTable("person", {
  id: key(),
  name: text().notNull(),
  createdAt: created(),
});

export const journeys = pgTable(
  "journey",
  {
    id: key(),
    name: text().notNull(),
    origin: text().notNull(),
    destination: text().notNull(),
    startDate: date({ mode: "string" }).notNull(),
    endDate: date({ mode: "string" }).notNull(),
    currency: text().notNull().default("INR"),
    joinCode: text().notNull(),
    budgetMinor: bigint({ mode: "number" }),
    ownerId: text()
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    createdAt: created(),
  },
  (table) => [uniqueIndex("journey_code_idx").on(table.joinCode)],
);

export const companions = pgTable(
  "companion",
  {
    id: key(),
    journeyId: text()
      .notNull()
      .references(() => journeys.id, { onDelete: "cascade" }),
    personId: text()
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    displayName: text().notNull(),
    role: text().notNull().default("member"),
    activeFrom: date({ mode: "string" }).notNull(),
    activeUntil: date({ mode: "string" }),
    joinedAt: created(),
  },
  (table) => [
    index("companion_journey_idx").on(table.journeyId),
    uniqueIndex("companion_person_journey_idx").on(table.journeyId, table.personId),
  ],
);

export const waypoints = pgTable(
  "waypoint",
  {
    id: key(),
    journeyId: text()
      .notNull()
      .references(() => journeys.id, { onDelete: "cascade" }),
    label: text().notNull(),
    position: integer().notNull(),
    modeFromPrevious: text(),
    note: text(),
  },
  (table) => [index("waypoint_order_idx").on(table.journeyId, table.position)],
);

export const costs = pgTable(
  "cost",
  {
    id: key(),
    journeyId: text()
      .notNull()
      .references(() => journeys.id, { onDelete: "cascade" }),
    title: text().notNull(),
    amountMinor: bigint({ mode: "number" }).notNull(),
    category: text().notNull(),
    spentOn: date({ mode: "string" }).notNull(),
    payerId: text()
      .notNull()
      .references(() => companions.id, { onDelete: "restrict" }),
    splitType: text().notNull().default("equal"),
    participantIds: jsonb().$type<string[]>().notNull(),
    splitValues: jsonb().$type<Record<string, number>>().notNull().default({}),
    createdAt: created(),
  },
  (table) => [index("cost_journey_date_idx").on(table.journeyId, table.spentOn)],
);
