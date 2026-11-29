import { describe, expect, it } from "vitest";
import { fold, matches } from "@/components/sentence-library";
import { buildPlacement, PER_LEVEL, type PlacementSentence, recommendLevel } from "@/lib/placement";
import { seeded } from "@/lib/unit-check";

const s = (id: string, level: number, unit: string, roman: string, meaning: string): PlacementSentence => ({
  id,
  roman,
  meaning,
  why: null,
  tokens: [],
  variants: [],
  audio: null,
  level,
  unit,
});

const POOL: PlacementSentence[] = [1, 2, 3, 4].flatMap((level) =>
  ["a", "b", "c"].flatMap((unit) =>
    [1, 2].map((n) => s(`${level}${unit}${n}`, level, `u${level}${unit}`, `roman ${level}${unit}${n}`, `meaning ${level}${unit}${n}`)),
  ),
);

describe("placement check", () => {
  it("asks three questions per level, from different units, easiest level first", () => {
    const levels = buildPlacement(POOL, seeded(7));
    expect(levels.map((l) => l.level)).toEqual([1, 2, 3, 4]);
    for (const l of levels) {
      expect(l.questions).toHaveLength(PER_LEVEL);
      const units = new Set(l.questions.map((q) => q.sentenceId.slice(0, 2)));
      expect(units.size).toBe(3);
      for (const q of l.questions) {
        expect(q.kind).toBe("pick");
        if (q.kind === "pick") {
          expect(q.options).toContain(q.answer);
          // Wrong options come from the same level.
          expect(q.options.every((o) => o.startsWith(`roman ${l.level}`))).toBe(true);
        }
      }
    }
  });

  it("skips a level without enough sentences", () => {
    const levels = buildPlacement(POOL.filter((x) => x.level !== 3 || x.unit === "u3a"), seeded(1));
    expect(levels.map((l) => l.level)).toEqual([1, 2, 4]);
  });

  it("recommends the first level you didn't pass, or the one after the last", () => {
    expect(recommendLevel([{ level: 1, right: 1 }])).toBe(1);
    expect(recommendLevel([{ level: 1, right: 3 }, { level: 2, right: 1 }])).toBe(2);
    expect(recommendLevel([{ level: 1, right: 2 }, { level: 2, right: 2 }, { level: 3, right: 3 }, { level: 4, right: 2 }])).toBe(5);
  });
});

describe("sentence library search", () => {
  it("ignores long marks, capitals and punctuation", () => {
    expect(fold("namaskāra")).toBe("namaskara");
    expect(fold("Dōse!")).toBe("dose");
    expect(matches({ roman: "ūTa āytā?", script: "ಊಟ ಆಯ್ತಾ?", meaning: "Have you eaten?" }, "uta ayta")).toBe(true);
  });

  it("finds by English meaning or Kannada script", () => {
    const item = { roman: "nīru koDi", script: "ನೀರು ಕೊಡಿ", meaning: "Please give me water" };
    expect(matches(item, "water")).toBe(true);
    expect(matches(item, "ನೀರು")).toBe(true);
    expect(matches(item, "coffee")).toBe(false);
    expect(matches(item, "  ")).toBe(true);
  });
});

describe("up next", () => {
  const lesson = (slug: string, completed = false) => ({ slug, title: slug, position: 1, sentence_count: 4, completed });
  const levels = [
    { level: 1, units: [{ slug: "greetings", title: "Greetings", lessons: [lesson("hello", true), lesson("thanks")] }] },
    { level: 2, units: [{ slug: "my-day", title: "My day", lessons: [lesson("now")] }] },
    { level: 3, units: [{ slug: "market", title: "Market", lessons: [lesson("kilo", true), lesson("change")] }] },
  ];

  it("suggests the first unfinished lesson from the starting level", async () => {
    const { pickUpNext } = await import("@/lib/up-next");
    expect(pickUpNext(levels, 1)?.lesson_slug).toBe("thanks");
    expect(pickUpNext(levels, 3)).toMatchObject({ unit_slug: "market", lesson_slug: "change", level: 3 });
  });

  it("falls back to anything unfinished, and to nothing when all are done", async () => {
    const { pickUpNext } = await import("@/lib/up-next");
    const done = levels.map((l) => ({ ...l, units: l.units.map((u) => ({ ...u, lessons: u.lessons.map((x) => ({ ...x, completed: true })) })) }));
    expect(pickUpNext([levels[0], done[1], done[2]], 3)?.lesson_slug).toBe("thanks");
    expect(pickUpNext(done, 1)).toBeNull();
  });
});
