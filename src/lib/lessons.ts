import "server-only";
import { getLanguage } from "@/lib/language";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Reading lessons. Every read goes through a database function
 * (supabase/migrations/0002_lessons.sql) that runs with the learner's own
 * permissions, so draft sentences never reach the app.
 */


export type UnitSummary = {
  slug: string;
  title: string;
  position: number;
  lesson_count: number;
  completed_count: number;
};

export type LessonSummary = {
  slug: string;
  title: string;
  position: number;
  sentence_count: number;
  completed: boolean;
};

export type Unit = { slug: string; title: string; position: number; level: number; lessons: LessonSummary[] };

export type Token = { word: string; gloss: string; breakdown: string | null };
export type Variant = { relation: string; roman: string; meaning: string };

export type Sentence = {
  id: string;
  roman: string;
  script: string | null;
  meaning: string;
  why: string | null;
  pronunciation: string | null;
  register: "neutral" | "colloquial" | "formal";
  formality: "neutral" | "respectful" | "casual";
  region: string | null;
  status: "source_checked" | "native_verified";
  sources: string | null;
  tokens: Token[];
  variants: Variant[];
};

export type Lesson = {
  unit: { slug: string; title: string; position: number };
  lesson: { slug: string; title: string; position: number };
  lesson_count: number;
  completed: boolean;
  next_lesson: { slug: string; title: string } | null;
  sentences: Sentence[];
};

export class ContentUnavailableError extends Error {}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new ContentUnavailableError("Supabase is not connected.");
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new ContentUnavailableError(error.message);
  return data as T;
}

/**
 * Like rpc(), but returns null when the database doesn't have the function
 * yet (a migration not run), so callers can fall back to older functions.
 */
async function rpcIfPresent<T>(name: string, args: Record<string, unknown>): Promise<T | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new ContentUnavailableError("Supabase is not connected.");
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    if (error.code === "PGRST202" || /could not find the function|does not exist/i.test(error.message)) return null;
    throw new ContentUnavailableError(error.message);
  }
  return data as T;
}

export type PathLevelData = {
  level: number;
  units: { slug: string; title: string; position: number; lessons: LessonSummary[] }[];
};

/** The whole path in one call (0006). Null if the database predates it. */
export const getPath = async () =>
  rpcIfPresent<{ start_level: number; levels: PathLevelData[] }>("get_path", { p_language: await getLanguage() });

export type LibrarySentence = {
  id: string;
  roman: string;
  script: string | null;
  meaning: string;
  formality: "neutral" | "respectful" | "casual";
  register: "neutral" | "colloquial" | "formal";
  level: number;
  unit_slug: string;
  unit_title: string;
  lesson_slug: string;
  lesson_title: string;
};

/** Every published sentence with where it's taught (0006). Null if missing. */
export const getSentenceLibrary = async () =>
  rpcIfPresent<LibrarySentence[]>("get_sentence_library", { p_language: await getLanguage() });

export const getUnits = async (level = 1) =>
  rpc<UnitSummary[]>("get_units", { p_language: await getLanguage(), p_level: level });

export const getUnit = async (unitSlug: string) =>
  rpc<Unit | null>("get_unit", { p_unit_slug: unitSlug, p_language: await getLanguage() });

export const getLesson = async (unitSlug: string, lessonSlug: string) =>
  rpc<Lesson | null>("get_lesson", { p_unit_slug: unitSlug, p_lesson_slug: lessonSlug, p_language: await getLanguage() });

/** URL segments are free text; only plain slugs reach the database. */
export const isSlug = (value: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) && value.length <= 80;
