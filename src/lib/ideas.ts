import { z } from "zod";

/**
 * AI stop ideas: places to visit and local food for one stop.
 * Suggestions only — nothing here ever reads or writes money.
 */

export const PRICE_LEVELS = ["free", "cheap", "moderate", "pricey"] as const;
export type PriceLevel = (typeof PRICE_LEVELS)[number];

export const PRICE_LABEL: Record<PriceLevel, string> = {
  free: "Free",
  cheap: "Cheap",
  moderate: "Mid-range",
  pricey: "Pricey",
};

/** What the model is asked to return (kept simple so structured outputs accept it). */
const ideaSchema = z.object({
  name: z.string().describe("Place name, or for food the dish name"),
  where: z
    .string()
    .describe(
      "Area or neighbourhood for a place; for food, a well-known spot or area to try it. Empty if unsure.",
    ),
  why: z.string().describe("One short sentence on why it's worth it"),
  tip: z
    .string()
    .describe("One short practical tip: best time, what to order, what to skip. Empty if none."),
  price: z.enum(PRICE_LEVELS),
});

export const IdeasSchema = z.object({
  intro: z.string().describe("One sentence about the place for a traveller"),
  places: z.array(ideaSchema).describe("5 places to visit"),
  food: z.array(ideaSchema).describe("5 local dishes or food experiences"),
});

export type Idea = z.infer<typeof ideaSchema>;
export type Ideas = z.infer<typeof IdeasSchema>;
export type IdeaKind = "places" | "food";

export const MAX_PER_TAB = 6;
const LIMITS = { name: 80, where: 80, why: 220, tip: 220, intro: 240 } as const;

/** Collapse whitespace and cut to a length on a word boundary. */
function tidy(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, "")}…`;
}

function cleanList(list: Idea[]): Idea[] {
  const seen = new Set<string>();
  const out: Idea[] = [];
  for (const raw of list) {
    const idea: Idea = {
      name: tidy(raw.name, LIMITS.name),
      where: tidy(raw.where, LIMITS.where),
      why: tidy(raw.why, LIMITS.why),
      tip: tidy(raw.tip, LIMITS.tip),
      price: raw.price,
    };
    const key = normaliseName(idea.name);
    if (!idea.name || !idea.why || !key || seen.has(key)) continue;
    seen.add(key);
    out.push(idea);
    if (out.length === MAX_PER_TAB) break;
  }
  return out;
}

/**
 * Validate and tidy a model reply. Returns null when the shape is wrong.
 * Empty tabs are a real answer: the model knows nothing reliable about the place.
 */
export function cleanIdeas(value: unknown): Ideas | null {
  const parsed = IdeasSchema.safeParse(value);
  if (!parsed.success) return null;
  const ideas: Ideas = {
    intro: tidy(parsed.data.intro, LIMITS.intro),
    places: cleanList(parsed.data.places),
    food: cleanList(parsed.data.food),
  };
  return ideas;
}

export function hasIdeas(ideas: Ideas): boolean {
  return ideas.places.length > 0 || ideas.food.length > 0;
}

/** Lowercase, strip accents and punctuation, collapse spaces. */
export function normaliseName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Cache key shared by every trip that stops at the same place:
 * normalised name, plus coordinates rounded to 0.1° (~11 km) when known.
 */
export function placeKey(name: string, lat?: number | null, lng?: number | null): string {
  const base = normaliseName(name);
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return base;
  const r = (n: number) => (Math.round(n * 10) / 10).toFixed(1).replace("-0.0", "0.0");
  return `${base}@${r(lat)},${r(lng)}`;
}

/** Google Maps search link so people can check a suggestion is real. */
export function mapsUrl(idea: Pick<Idea, "name" | "where">, stopName: string): string {
  const parts = [idea.name, idea.where, stopName].map((p) => p.trim()).filter(Boolean);
  const unique = parts.filter(
    (p, i) => parts.findIndex((q) => q.toLowerCase() === p.toLowerCase()) === i,
  );
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(unique.join(", "))}`;
}

/** The line "Add to notes" appends to a stop's notes. */
export function noteLine(
  idea: Pick<Idea, "name" | "where" | "why" | "tip">,
  kind: IdeaKind,
): string {
  const subject = kind === "food" ? `Try ${idea.name}` : idea.name;
  const where = idea.where ? ` (${idea.where})` : "";
  const detail = idea.tip || idea.why;
  return tidy(`• ${subject}${where}${detail ? ` — ${detail}` : ""}`, 300);
}

/** Notes with the line appended, or null when it's already there. */
export function appendNote(notes: string | null, line: string): string | null {
  const current = (notes ?? "").replace(/\s+$/, "");
  if (current.split("\n").some((l) => l.trim() === line.trim())) return null;
  return current ? `${current}\n${line}` : line;
}
