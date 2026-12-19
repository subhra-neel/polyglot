/**
 * Tamil: the romanisation check, the content files, and the generated SQL
 * loaded into a real Postgres engine next to Kannada.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkUnit, loadContentDir } from "../content-pipeline/build.ts";
import { loadPatterns } from "../content-pipeline/patterns.ts";
import { loadScenes } from "../content-pipeline/scenes.ts";
import { romaniseTa, normaliseRomanTa } from "../content-pipeline/romanise-ta.ts";
import { sameAsScript } from "../content-pipeline/languages.ts";
import { ROOT, asUser, createTestDb } from "./helpers/db.mjs";
import { checkJsonSchema, replyJsonSchema, toRoman } from "../src/lib/tutor/turn";
import { buildSystemPrompt } from "../src/lib/tutor/prompt";
import { CHECK_SYSTEM_TA } from "../src/lib/tutor/check";
import { bcp47ForScript } from "../src/lib/language-info";
import { sameWord } from "../src/lib/speech-match";

describe("romaniseTa", () => {
  it.each([
    ["வணக்கம்", "vaNakkam"],
    ["எப்படி இருக்கீங்க?", "eppaDi irukkīnga?"],
    ["நல்லா இருக்கேன்", "nallā irukkēn"],
    ["நன்றி", "nandri"],
    ["ரொம்ப", "romba"],
    ["கொஞ்சம்", "konjam"],
    ["சாப்டீங்களா?", "sāpTīngaLā?"],
    ["மன்னிச்சுக்கோங்க", "mannichchukkōnga"],
    ["தமிழ்", "tamizh"],
    ["எங்க", "enga"],
    ["ரெண்டு", "reNDu"],
    ["காற்று", "kāttu"],
    ["ஃபேன்", "fēn"],
  ])("%s → %s", (script, roman) => {
    expect(romaniseTa(script)).toBe(roman);
  });

  it("compares voicing loosely, as Tamil script does not mark it", () => {
    expect(sameAsScript("ta", "bil", "பில்").ok).toBe(true);
    expect(sameAsScript("ta", "chennai", "சென்னை").ok).toBe(true);
    expect(normaliseRomanTa("idu")).toBe(normaliseRomanTa("itu"));
  });

  it("still catches a wrong vowel or letter", () => {
    expect(sameAsScript("ta", "vanakam", "வணக்கம்").ok).toBe(false);
    expect(sameAsScript("ta", "nalla irukkēn", "நல்லா இருக்கேன்").ok).toBe(false);
  });

  it("refuses a Tamil character it does not know", () => {
    expect(() => romaniseTa("௰")).toThrow(/No romanisation/);
  });
});

describe("Tamil content files", () => {
  const { units, problems } = loadContentDir(join(ROOT, "content", "ta"));

  it("have no problems", () => {
    expect(problems).toEqual([]);
  });

  it("cover the eight Level 1 units, with every sentence shown and sourced", () => {
    expect(units.filter((u) => u.level === 1).map((u) => u.unit)).toEqual([
      "greetings", "who-i-am", "this-and-that", "i-want", "is-there", "numbers-money", "polite-requests", "repair",
    ]);
    const sentences = units.flatMap((u) => u.lessons.flatMap((l) => l.sentences));
    expect(sentences.length).toBeGreaterThan(240);
    expect(sentences.every((s) => s.status !== "draft" && s.sources.length > 0)).toBe(true);
  });

  it("match Kannada's units at Levels 2 to 5, with Chennai slang in place of Bengaluru's", () => {
    const kn = loadContentDir(join(ROOT, "content", "kn")).units.filter((u) => u.level > 1);
    const ta = units.filter((u) => u.level > 1);
    const key = (u: { level: number; unit: string; unit_position?: number }) =>
      `${u.level}:${u.unit_position}:${u.unit.replace("bengaluru-slang", "chennai-slang")}`;
    expect(ta.map(key).sort()).toEqual(kn.map(key).sort());
  });

  it("catch a typo in a Tamil sentence", () => {
    const unit = {
      language: "ta", level: 1, unit: "greetings", unit_title: "Greetings", unit_position: 1,
      lessons: [{ slug: "one", title: "One", sentences: [
        { id: "hello", roman: "vanakkam", script: "வணக்கம்", meaning: "Hello", why: "x", status: "source_checked",
          sources: ["Test"], tokens: [{ word: "vanakkam", gloss: "hello" }] },
      ] }],
    };
    expect(checkUnit("test.yaml", unit).problems[0].message).toMatch(/does not match script/);
  });

  it("have a sentence lab and tutor scenes that pass the same check", () => {
    expect(loadPatterns(join(ROOT, "content", "ta", "patterns.yaml")).problems).toEqual([]);
    expect(loadScenes(join(ROOT, "content", "ta", "scenes.yaml")).problems).toEqual([]);
  });
});

describe("Tamil in the database", () => {
  const LEARNER = "77777777-7777-7777-7777-777777777777";
  let db: PGlite;

  beforeAll(async () => {
    db = await createTestDb(
      readFileSync(join(ROOT, "supabase", "content.sql"), "utf8"),
      `insert into auth.users (id, email) values ('${LEARNER}', 'l@example.com');`,
    );
  }, 60_000);

  afterAll(async () => {
    await db.close();
  });

  const call = async <T>(query: string) =>
    asUser(db, LEARNER, async () => (await db.query<{ result: T }>(`select ${query} as result`)).rows[0].result);

  it("puts Tamil's units on its own path, leaving Kannada's as it was", async () => {
    const ta = await call<{ levels: { level: number; units: { slug: string }[] }[] }>("public.get_path('ta')");
    expect(ta.levels.map((l) => l.level)).toEqual([1, 2, 3, 4, 5]);
    expect(ta.levels.map((l) => l.units.length)).toEqual([8, 7, 7, 6, 1]);
    const kn = await call<{ levels: { level: number }[] }>("public.get_path('kn')");
    expect(kn.levels.map((l) => l.level)).toEqual([1, 2, 3, 4, 5]);
  });

  it("reads a Tamil lesson by the same unit slug Kannada uses", async () => {
    const lesson = await call<{ sentences: { roman: string }[] }>("public.get_lesson('greetings', 'hello-how-are-you', 'ta')");
    expect(lesson.sentences[0].roman).toBe("vaNakkam");
    const kn = await call<{ sentences: { roman: string }[] }>("public.get_lesson('greetings', 'hello-how-are-you', 'kn')");
    expect(kn.sentences[0].roman).toBe("namaskāra");
  });

  it("keeps each language's revision cards apart", async () => {
    await call("public.complete_lesson('greetings', 'hello-how-are-you', 'ta')");
    await call("public.complete_lesson('greetings', 'hello-how-are-you', 'kn')");
    await asUser(db, LEARNER, () => db.exec("update public.review_cards set due = now() - interval '1 minute'"));
    const ta = await call<{ sentence: { roman: string } }[]>("public.get_review_queue(100, 'ta')");
    const all = await call<unknown[]>("public.get_review_queue(100)");
    expect(ta.length).toBeGreaterThan(0);
    expect(ta.every((c) => !/namaskāra/.test(c.sentence.roman))).toBe(true);
    expect(all.length).toBeGreaterThan(ta.length);
  });

  it("lists the Tamil tutor scenes", async () => {
    const scenes = await call<{ slug: string }[]>("public.get_scenarios('ta')");
    expect(scenes.map((s) => s.slug)).toEqual([
      "new-neighbour", "tea-stall", "auto-ride", "asking-the-way",
      "weekend-chat", "neighbour-family", "pharmacy", "flat-hunting",
      "colleague-needs-help", "lost-delivery-rider", "old-friend-at-the-tea-shop",
    ]);
  });
});

describe("Tamil in the tutor and speech", () => {
  it("writes the tutor's Tamil in English letters, and still Kannada for Kannada", () => {
    expect(toRoman("நல்லா இருக்கேன்")).toBe("nallā irukkēn");
    expect(toRoman("ಚೆನ್ನಾಗಿದ್ದೀನಿ")).toBe("chennāgiddīni");
  });

  it("picks the voice from the script", () => {
    expect(bcp47ForScript("வணக்கம்")).toBe("ta-IN");
    expect(bcp47ForScript("ನಮಸ್ಕಾರ")).toBe("kn-IN");
  });

  it("asks the model for Tamil in a Tamil scene", () => {
    const prompt = buildSystemPrompt(
      { title: "Tea", persona: "Murugan, a tea stall owner", setting: "A stall.", goals: "Order tea." },
      { level: 1, mistakes: [], known_sentences: [] },
      { check: null, learnerTurns: 0 },
      "ta",
    );
    expect(prompt).toMatch(/spoken Chennai Tamil/);
    expect(prompt).not.toMatch(/Kannada/);
    expect(CHECK_SYSTEM_TA).not.toMatch(/Kannada/);
    expect(JSON.stringify(checkJsonSchema("ta"))).toMatch(/Tamil script/);
    expect(JSON.stringify(replyJsonSchema("ta"))).toMatch(/Tamil script/);
  });

  it("accepts the usual loose spellings when matching what was said or typed", () => {
    expect(sameWord("taNNi", "thanni")).toBe(true);
    expect(sameWord("vēNum", "venum")).toBe(true);
    expect(sameWord("tamizh", "tamil")).toBe(true);
    expect(sameWord("idu", "idhu")).toBe(true);
  });
});
