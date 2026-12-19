import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ContentUnavailableError } from "@/lib/lessons";
import { getLanguage } from "@/lib/language";
import type { StoredCard } from "@/lib/srs";

export type Progress = {
  daily_review_goal: number;
  show_english: boolean;
  show_script: boolean;
  time_zone: string;
  due_now: number;
  due_today: number;
  reviewed_today: number;
  sentences_started: number;
  sentences_retained: number;
  reviews_30d: number;
  recall_rate_30d: number | null;
  lessons_completed: number;
  next_lesson: {
    unit_slug: string;
    unit_title: string;
    unit_position: number;
    lesson_slug: string;
    lesson_title: string;
  } | null;
  flags_open: number;
};

export type CardSentence = {
  id: string;
  roman: string;
  script: string | null;
  meaning: string;
  why: string | null;
  formality: "neutral" | "respectful" | "casual";
  register: "neutral" | "colloquial" | "formal";
};

export type QueueCard = StoredCard & { sentence: CardSentence };

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new ContentUnavailableError("Supabase is not connected.");
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new ContentUnavailableError(error.message);
  return data as T;
}

export const getProgress = async () => rpc<Progress>("get_progress", { p_language: await getLanguage() });

/** Due cards for the learner's current language (all languages if the database predates 0007). */
export async function getReviewQueue(limit = 20): Promise<QueueCard[]> {
  const language = await getLanguage();
  try {
    return await rpc<QueueCard[]>("get_review_queue", { p_limit: limit, p_language: language });
  } catch (error) {
    if (language === "kn" && /could not find the function|p_language/i.test((error as Error).message)) {
      return rpc<QueueCard[]>("get_review_queue", { p_limit: limit });
    }
    throw error;
  }
}
export const getReviewCard = (id: number) => rpc<QueueCard | null>("get_review_card", { p_card_id: id });

export type WeakSpots = {
  units: {
    slug: string;
    title: string;
    level: number;
    last_score: number;
    last_total: number;
    last_pct: number;
    best_pct: number;
    attempts: number;
  }[];
  mistakes: { tag: string; occurrences: number; example: { said?: string; corrected?: string | null } | null }[];
};

/** Empty (rather than an error) until 0005_unit_checks.sql has been run, so Me still works. */
export const getWeakSpots = async () =>
  rpc<WeakSpots>("get_weak_spots", { p_language: await getLanguage() }).catch((error: Error) => {
    console.error("[weak spots]", error.message);
    return { units: [], mistakes: [] } satisfies WeakSpots;
  });

/** Plain-English names for the tutor's mistake tags. */
export const MISTAKE_LABELS: Record<string, string> = {
  wrong_case_ending: "Word endings like nanage (to me) vs nānu (I)",
  wrong_verb_form: "Verb forms",
  wrong_person_ending: "Who-endings on verbs (-īni I, -īri you, -ide it)",
  wrong_word: "Choosing the right word",
  word_order: "Word order (verb last)",
  register_mismatch: "Respectful vs casual (nīvu / nīnu)",
  missing_word: "Missing words",
  spelling: "Spelling",
  english_used: "Using English words",
  other: "Other",
};

/** The same names with Tamil examples. */
export const MISTAKE_LABELS_TA: Record<string, string> = {
  ...MISTAKE_LABELS,
  wrong_case_ending: "Word endings like enakku (to me) vs nān (I)",
  wrong_person_ending: "Who-endings on verbs (-ēn I, -īnga you, -ukku it)",
  register_mismatch: "Respectful vs casual (nīnga / nī, vānga / vā)",
};

export const mistakeLabels = (language: string) => (language === "ta" ? MISTAKE_LABELS_TA : MISTAKE_LABELS);
