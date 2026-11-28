import { type CheckSentence, makeQuestion, type Question, type Random, shuffle } from "./unit-check";

/**
 * Placement: a few "which is the Kannada?" questions per level, easiest
 * level first. A learner who gets most of a level right moves on; the first
 * level they don't is where they should start. Like a swimming test: you
 * start in the shallow end and stop at the first length you can't finish.
 */

export const PER_LEVEL = 3;
export const PASS = 2;
/** Levels the check tests. Passing them all recommends the level after. */
export const TESTED_LEVELS = [1, 2, 3, 4] as const;

export type PlacementSentence = CheckSentence & { level: number; unit: string };
export type PlacementLevel = { level: number; questions: Question[] };

/** Three questions per level, each about a sentence from a different unit where possible. */
export function buildPlacement(sentences: PlacementSentence[], random: Random): PlacementLevel[] {
  const out: PlacementLevel[] = [];
  for (const level of TESTED_LEVELS) {
    const pool = sentences.filter((s) => s.level === level);
    const units = shuffle([...new Set(pool.map((s) => s.unit))], random);
    const chosen: PlacementSentence[] = [];
    // Round-robin over the units so the questions cover the level.
    for (let round = 0; chosen.length < PER_LEVEL && round < PER_LEVEL; round++) {
      for (const unit of units) {
        if (chosen.length >= PER_LEVEL) break;
        const [pick] = shuffle(
          pool.filter((s) => s.unit === unit && !chosen.includes(s) && !chosen.some((c) => c.meaning === s.meaning)),
          random,
        );
        if (pick) chosen.push(pick);
      }
    }
    const questions = chosen
      .map((s) => makeQuestion("pick", s, pool, random))
      .filter((q): q is Question => q !== null)
      .slice(0, PER_LEVEL);
    if (questions.length === PER_LEVEL) out.push({ level, questions });
  }
  return out;
}

/** The level to start at, from how many were right at each level taken in order. */
export function recommendLevel(results: { level: number; right: number }[]): number {
  for (const r of results) if (r.right < PASS) return r.level;
  const last = results.at(-1)?.level ?? 0;
  return Math.min(5, last + 1);
}
