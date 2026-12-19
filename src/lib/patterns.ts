import kn from "@/content/kn-patterns.json";
import ta from "@/content/ta-patterns.json";
import { buildSentence, type BuiltSentence, type PatternFile } from "../../content-pipeline/patterns";

/**
 * Sentence-lab patterns, generated from content/<language>/patterns.yaml by
 * `npm run content:build` (checked letter for letter there).
 */
const FILES: Record<string, PatternFile> = { kn: kn as PatternFile, ta: ta as PatternFile };

export const patternsFor = (language: string): PatternFile => FILES[language] ?? FILES.kn;

/** Every pattern id in any language (for static params). */
export const ALL_PATTERN_IDS = [...new Set(Object.values(FILES).flatMap((f) => f.patterns.map((p) => p.id)))];

export type Pattern = PatternFile["patterns"][number];
export type Word = PatternFile["words"][number];
export type { BuiltSentence };

export const getPattern = (language: string, id: string) => patternsFor(language).patterns.find((p) => p.id === id) ?? null;
export const getWord = (language: string, id: string) => patternsFor(language).words.find((w) => w.id === id) ?? null;

export const build = (language: string, patternId: string, wordId: string, endingId: string) =>
  buildSentence(patternsFor(language), patternId, wordId, endingId);
