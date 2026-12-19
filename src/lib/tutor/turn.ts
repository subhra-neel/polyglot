import { z } from "zod";
import { LANGUAGE_INFO } from "../../../content-pipeline/languages";

/**
 * What the model must return, in two separate calls:
 *  - a CHECK of the learner's line (is it right, what did they mean), and
 *  - the tutor's in-character REPLY.
 * Splitting them stops the roleplay from crowding out the checking.
 */

export const MISTAKE_TAGS = [
  "wrong_case_ending",
  "wrong_verb_form",
  "wrong_person_ending",
  "wrong_word",
  "word_order",
  "register_mismatch",
  "missing_word",
  "spelling",
  "english_used",
  "other",
] as const;

export const CATEGORIES = ["none", "error", "unnatural", "register", "valid_variant", "unclear"] as const;

export const checkSchema = z.object({
  meant_english: z.string().max(300),
  category: z.enum(CATEGORIES),
  corrected_line: z.string().max(300),
  what_was_wrong: z.string().max(400),
  why: z.string().max(500),
  natural_line: z.string().max(300),
  tags: z.array(z.enum(MISTAKE_TAGS)),
});
export type LineCheck = z.infer<typeof checkSchema>;

export const replySchema = z.object({
  reply_line: z.string().min(1).max(400),
  reply_english: z.string().min(1).max(400),
  aside_english: z.string().max(600),
});
export type TutorReply = z.infer<typeof replySchema>;

const SPEAKER: Record<string, { name: string; city: string }> = {
  kn: { name: "Kannada", city: "Bengaluru" },
  ta: { name: "Tamil", city: "Chennai" },
};
const speaker = (language: string) => SPEAKER[language] ?? SPEAKER.kn;

export function checkJsonSchema(language = "kn") {
  const { name, city } = speaker(language);
  return {
    name: "line_check",
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["meant_english", "category", "corrected_line", "what_was_wrong", "why", "natural_line", "tags"],
      properties: {
        meant_english: { type: "string", description: "What the learner was most likely trying to say, in English." },
        category: { type: "string", enum: [...CATEGORIES] },
        corrected_line: { type: "string", description: `The correct sentence in ${name} script, or empty.` },
        what_was_wrong: { type: "string", description: "One short English sentence, or empty." },
        why: { type: "string", description: "One or two short English sentences, or empty." },
        natural_line: { type: "string", description: `How a ${city} speaker would say it, in ${name} script, or empty.` },
        tags: { type: "array", items: { type: "string", enum: [...MISTAKE_TAGS] } },
      },
    },
  } as const;
}

export function replyJsonSchema(language = "kn") {
  const { name } = speaker(language);
  return {
    name: "tutor_reply",
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["reply_line", "reply_english", "aside_english"],
      properties: {
        reply_line: { type: "string", description: `Your next line in character, in ${name} script only.` },
        reply_english: { type: "string", description: "Plain English translation of reply_line." },
        aside_english: {
          type: "string",
          description: "Only when the learner asked a question in English: a short answer in English. Otherwise empty.",
        },
      },
    },
  } as const;
}

export const CHECK_JSON_SCHEMA = checkJsonSchema("kn");
export const REPLY_JSON_SCHEMA = replyJsonSchema("kn");

function parseWith<T>(schema: z.ZodType<T>, raw: string): T | null {
  const json = raw.trim().replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  try {
    const parsed = schema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
export const parseCheck = (raw: string) => parseWith(checkSchema, raw);
export const parseReply = (raw: string) => parseWith(replySchema, raw);

/**
 * Kannada or Tamil script → the app's English-letter spelling, done here
 * rather than by the model. The letters themselves say which language it is.
 * ಫ is written "f": in Bengaluru speech it is usually said that way, and it is
 * in the words learners meet most (kāfi, ofis).
 */
export function toRoman(script: string): string {
  const text = script.normalize("NFC");
  const info =
    Object.values(LANGUAGE_INFO).find((l) => Array.from(text).some((c) => l.isScriptChar(c))) ?? LANGUAGE_INFO.kn;
  return info.romanise(text).replace(/ph/g, "f").replace(/\s+/g, " ").trim();
}

export type StoredCorrection = {
  category: (typeof CATEGORIES)[number];
  meant: string | null;
  corrected_roman: string | null;
  corrected_script: string | null;
  what_was_wrong: string | null;
  why: string | null;
  natural_roman: string | null;
  natural_script: string | null;
  tags: string[];
};

const blankToNull = (s: string) => (s.trim() ? s.trim() : null);

/** Drops a stray verdict word the model sometimes puts at the start ("none naanu is…"). */
const tidy = (s: string) => s.replace(/^\s*(none|error|unnatural|register|valid_variant|unclear)\b[\s.:,-]*/i, "");

/** Loose comparison of English-letter Kannada: no accents, case, doubled letters or punctuation. */
export const looseRoman = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
const COUNTS_AS_MISTAKE = new Set(["error", "unnatural", "register"]);

/**
 * Turns a check into what is stored and shown. `said` is the learner's line:
 * a "valid variant" whose correction is just their own sentence back is a
 * plain ✓ Correct, with nothing to explain.
 */
export function toStoredCorrection(c: LineCheck, said?: string): StoredCorrection {
  const corrected = blankToNull(c.corrected_line);
  const natural = blankToNull(c.natural_line);
  const sameAsSaid =
    said !== undefined && corrected !== null && looseRoman(toRoman(corrected)) === looseRoman(said);
  if ((c.category === "valid_variant" && (sameAsSaid || !corrected)) || c.category === "none") {
    return {
      category: "none",
      meant: blankToNull(c.meant_english),
      corrected_script: null,
      corrected_roman: null,
      what_was_wrong: null,
      why: null,
      natural_script: null,
      natural_roman: null,
      tags: [],
    };
  }
  return {
    category: c.category,
    meant: blankToNull(c.meant_english),
    corrected_script: corrected,
    corrected_roman: corrected ? toRoman(corrected) : null,
    what_was_wrong: blankToNull(tidy(c.what_was_wrong)),
    why: blankToNull(tidy(c.why)),
    natural_script: natural,
    natural_roman: natural ? toRoman(natural) : null,
    tags: COUNTS_AS_MISTAKE.has(c.category) ? [...new Set(c.tags)] : [],
  };
}
