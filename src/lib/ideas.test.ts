import { describe, expect, it } from "vitest";
import {
  appendNote,
  cleanIdeas,
  hasIdeas,
  MAX_PER_TAB,
  mapsUrl,
  normaliseName,
  noteLine,
  placeKey,
} from "./ideas";

const idea = (name: string, extra: Partial<Record<"where" | "why" | "tip", string>> = {}) => ({
  name,
  where: extra.where ?? "",
  why: extra.why ?? `Because ${name} is great`,
  tip: extra.tip ?? "",
  price: "cheap" as const,
});

describe("placeKey", () => {
  it("ignores case, accents, punctuation and extra spaces", () => {
    expect(placeKey("  Jaipur ")).toBe("jaipur");
    expect(placeKey("Mont-Saint-Michel")).toBe(placeKey("mont saint michel"));
    expect(placeKey("Zürich")).toBe("zurich");
    expect(normaliseName("Ajmer (Dargah)")).toBe("ajmer dargah");
  });

  it("adds coordinates rounded to 0.1° so the same city shares a key", () => {
    expect(placeKey("Jaipur", 26.9124, 75.7873)).toBe("jaipur@26.9,75.8");
    expect(placeKey("Jaipur", 26.94, 75.82)).toBe("jaipur@26.9,75.8");
    expect(placeKey("Jaipur", 26.96, 75.8)).toBe("jaipur@27.0,75.8");
  });

  it("falls back to the name when coordinates are missing or broken", () => {
    expect(placeKey("Pushkar", null, null)).toBe("pushkar");
    expect(placeKey("Pushkar", 26.4, undefined)).toBe("pushkar");
    expect(placeKey("Pushkar", Number.NaN, 74.5)).toBe("pushkar");
  });

  it("never produces a negative zero", () => {
    expect(placeKey("Null Island", -0.01, -0.02)).toBe("null island@0.0,0.0");
  });
});

describe("cleanIdeas", () => {
  it("rejects replies with the wrong shape", () => {
    expect(cleanIdeas(null)).toBeNull();
    expect(cleanIdeas("Here are some ideas!")).toBeNull();
    expect(cleanIdeas({ intro: "x", places: [{ name: "A" }], food: [] })).toBeNull();
    expect(
      cleanIdeas({ intro: "x", places: [{ ...idea("A"), price: "₹₹₹₹" }], food: [] }),
    ).toBeNull();
  });

  it("keeps an honest empty answer, dropping unusable items", () => {
    const empty = cleanIdeas({ intro: "I don't know this place.", places: [], food: [] });
    expect(empty).toEqual({ intro: "I don't know this place.", places: [], food: [] });
    expect(hasIdeas(empty!)).toBe(false);
    const blanks = cleanIdeas({
      intro: "x",
      places: [idea("   ")],
      food: [{ ...idea("Dal"), why: " " }],
    });
    expect(blanks).toEqual({ intro: "x", places: [], food: [] });
    expect(hasIdeas(cleanIdeas({ intro: "x", places: [idea("Fort")], food: [] })!)).toBe(true);
  });

  it("trims, de-duplicates and caps each tab", () => {
    const many = Array.from({ length: 10 }, (_, i) => idea(`Place ${i}`));
    const out = cleanIdeas({
      intro: "  The   Pink City. ",
      places: [idea(" Hawa  Mahal "), idea("hawa mahal"), ...many],
      food: [idea("Dal Baati Churma", { where: "  Rawat  " })],
    });
    expect(out?.intro).toBe("The Pink City.");
    expect(out?.places[0].name).toBe("Hawa Mahal");
    expect(out?.places.filter((p) => p.name.toLowerCase() === "hawa mahal")).toHaveLength(1);
    expect(out?.places).toHaveLength(MAX_PER_TAB);
    expect(out?.food[0].where).toBe("Rawat");
  });

  it("shortens over-long text on a word boundary", () => {
    const out = cleanIdeas({
      intro: "x",
      places: [idea("Fort", { why: "word ".repeat(100) })],
      food: [],
    });
    const why = out!.places[0].why;
    expect(why.length).toBeLessThanOrEqual(220);
    expect(why.endsWith("word…")).toBe(true);
  });
});

describe("mapsUrl", () => {
  it("searches for the idea in the stop, without repeating names", () => {
    expect(mapsUrl({ name: "Hawa Mahal", where: "Old City" }, "Jaipur")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Hawa%20Mahal%2C%20Old%20City%2C%20Jaipur",
    );
    expect(mapsUrl({ name: "Pushkar Lake", where: "pushkar" }, "Pushkar")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Pushkar%20Lake%2C%20pushkar",
    );
  });
});

describe("noteLine and appendNote", () => {
  it("writes a short bullet, preferring the tip", () => {
    expect(
      noteLine(
        { name: "Amber Fort", where: "Amer", why: "Hilltop fort", tip: "Go early" },
        "places",
      ),
    ).toBe("• Amber Fort (Amer) — Go early");
    expect(
      noteLine({ name: "Pyaaz kachori", where: "", why: "Flaky and spicy", tip: "" }, "food"),
    ).toBe("• Try Pyaaz kachori — Flaky and spicy");
  });

  it("appends on a new line and skips duplicates", () => {
    expect(appendNote(null, "• A")).toBe("• A");
    expect(appendNote("Hotel booked\n", "• A")).toBe("Hotel booked\n• A");
    expect(appendNote("Hotel booked\n• A", "• A")).toBeNull();
  });
});
