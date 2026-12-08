import { z } from "zod";
import { CATEGORIES, PARTICIPANT_MODES, SPLIT_TYPES, TRAVEL_MODES } from "./constants";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();
const optionalInstant = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(
    z.iso
      .datetime({ offset: true })
      .or(z.iso.datetime({ local: true }))
      .nullable(),
  )
  .nullable()
  .optional();

const point = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

export const tripCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Give your trip a name").max(60),
    origin: z.string().trim().min(1, "Where does it start?").max(80),
    destination: z.string().trim().min(1, "Where does it end?").max(80),
    startDate: dateStr,
    endDate: dateStr,
    currency: z.string().length(3),
    yourName: z.string().trim().max(40).optional(),
    /** Coordinates from a picked suggestion; otherwise the server looks the name up. */
    originPoint: point.nullable().optional(),
    destinationPoint: point.nullable().optional(),
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: "End date can't be before the start",
    path: ["endDate"],
  });
export type TripCreateInput = z.input<typeof tripCreateSchema>;

export const tripUpdateSchema = z
  .object({
    tripId: z.string(),
    version: z.number().int(),
    name: z.string().trim().min(1).max(60),
    startDate: dateStr,
    endDate: dateStr,
    currency: z.string().length(3),
    budgetMinor: z.number().int().positive().nullable().optional(),
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: "End date can't be before the start",
    path: ["endDate"],
  });

export const stopFieldsSchema = z.object({
  name: z.string().trim().min(1, "Name this stop").max(80),
  arriveAt: optionalInstant,
  departAt: optionalInstant,
  stayMinutes: z
    .number()
    .int()
    .min(0)
    .max(60 * 24 * 60)
    .nullable()
    .optional(),
  notes: optionalText(1000),
  modeFromPrev: z.enum(TRAVEL_MODES).nullable().optional(),
  legMinutes: z
    .number()
    .int()
    .min(0)
    .max(60 * 24 * 7)
    .nullable()
    .optional(),
  legNotes: optionalText(300),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

export const stopCreateSchema = stopFieldsSchema.extend({
  tripId: z.string(),
  /** Insert after this stop; null inserts at the very start. */
  afterStopId: z.string().nullable(),
});

export const stopUpdateSchema = stopFieldsSchema.extend({
  tripId: z.string(),
  stopId: z.string(),
  version: z.number().int(),
});

export const expenseSchema = z.object({
  tripId: z.string(),
  title: z.string().trim().min(1, "What was it for?").max(80),
  amountMinor: z.number().int().positive("Enter an amount").max(1e13),
  originalAmountMinor: z.number().int().positive().nullable().optional(),
  originalCurrency: z.string().length(3).nullable().optional(),
  fxRate: z.string().max(32).nullable().optional(),
  category: z.enum(CATEGORIES),
  spentOn: dateStr,
  paidById: z.string().min(1, "Who paid?"),
  splitType: z.enum(SPLIT_TYPES),
  participantMode: z.enum(PARTICIPANT_MODES),
  splits: z.array(z.object({ memberId: z.string(), value: z.number().nullable() })),
  isPlanned: z.boolean().default(false),
  stopId: z.string().nullable().optional(),
  notes: optionalText(500),
});
export type ExpenseInput = z.input<typeof expenseSchema>;

export const expenseUpdateSchema = expenseSchema.extend({
  expenseId: z.string(),
  version: z.number().int(),
});

export const memberUpdateSchema = z.object({
  tripId: z.string(),
  memberId: z.string(),
  version: z.number().int(),
  displayName: z.string().trim().min(1).max(40),
  activeFrom: dateStr,
  activeUntil: dateStr.nullable(),
  upiId: optionalText(80),
});

export const settlementSchema = z.object({
  tripId: z.string(),
  fromId: z.string(),
  toId: z.string(),
  amountMinor: z.number().int().positive(),
  paidOn: dateStr,
  method: optionalText(30),
  note: optionalText(200),
});
