import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { languageInfo, sameAsScript } from "./languages.ts";
import { type Sentence, type UnitFile, unitFileSchema } from "./schema.ts";

export type Problem = { file: string; where: string; message: string };

/** Stable UUID (version 5 layout) from a name, so re-loading keeps the same ids. */
export function stableUuid(name: string): string {
  const hash = createHash("sha1").update(`polyglot:${name}`).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export const sentenceUuid = (language: string, id: string) => stableUuid(`${language}:sentence:${id}`);

/** Everything wrong with one unit file. An empty list means it is ready to load. */
export function checkUnit(file: string, data: unknown): { unit?: UnitFile; problems: Problem[] } {
  const parsed = unitFileSchema.safeParse(data);
  if (!parsed.success) {
    return {
      problems: parsed.error.issues.map((issue) => ({
        file,
        where: issue.path.join("."),
        message: issue.message,
      })),
    };
  }

  const unit = parsed.data;
  const problems: Problem[] = [];
  const all: Sentence[] = [...unit.lessons.flatMap((l) => l.sentences), ...unit.alternatives];
  const ids = new Set<string>();

  for (const s of all) {
    const where = `sentence ${s.id}`;
    if (ids.has(s.id)) problems.push({ file, where, message: "id is used twice" });
    ids.add(s.id);

    // 1. The English-letter form must match the script, letter for letter.
    try {
      const { ok, reads } = sameAsScript(unit.language, s.roman, s.script);
      if (!ok) {
        problems.push({ file, where, message: `roman "${s.roman}" does not match script, which reads "${reads}"` });
      }
    } catch (error) {
      problems.push({ file, where, message: (error as Error).message });
    }

    // 2. The word-by-word breakdown must cover the sentence exactly.
    const { normalise } = languageInfo(unit.language);
    const joined = normalise(s.tokens.map((t) => t.word).join(" "));
    if (joined !== normalise(s.roman)) {
      problems.push({ file, where, message: `words "${joined}" do not add up to "${normalise(s.roman)}"` });
    }
  }

  for (const lesson of unit.lessons) {
    if (new Set(unit.lessons.map((l) => l.slug)).size !== unit.lessons.length) {
      problems.push({ file, where: `lesson ${lesson.slug}`, message: "lesson slug is used twice" });
      break;
    }
  }

  // 3. Variants must point at sentences that exist.
  for (const s of all) {
    for (const v of s.variants) {
      if (!ids.has(v.sentence)) {
        problems.push({ file, where: `sentence ${s.id}`, message: `variant "${v.sentence}" does not exist` });
      }
      if (v.sentence === s.id) {
        problems.push({ file, where: `sentence ${s.id}`, message: "a sentence cannot be its own variant" });
      }
    }
  }

  return { unit, problems };
}

export function loadContentDir(dir: string): { units: UnitFile[]; problems: Problem[] } {
  const units: UnitFile[] = [];
  const problems: Problem[] = [];
  // patterns.yaml (sentence lab) and scenes.yaml (tutor scenes) are checked separately.
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".yaml") && f !== "patterns.yaml" && f !== "scenes.yaml").sort()) {
    const path = join(dir, name);
    let data: unknown;
    try {
      data = parse(readFileSync(path, "utf8"));
    } catch (error) {
      problems.push({ file: path, where: "file", message: (error as Error).message });
      continue;
    }
    const result = checkUnit(path, data);
    problems.push(...result.problems);
    if (result.unit) units.push(result.unit);
  }
  // Lessons are found by unit slug alone (/learn/<unit>), so slugs must be unique across levels.
  const seen = new Map<string, number>();
  const sentenceOwner = new Map<string, string>();
  for (const unit of units) {
    const key = `${unit.language}/${unit.unit}`;
    if (seen.has(key)) {
      problems.push({ file: unit.unit, where: "unit", message: `unit slug "${unit.unit}" is used in levels ${seen.get(key)} and ${unit.level}` });
    }
    seen.set(key, unit.level);
    // Sentence ids are database keys: a repeat would silently move the sentence to the later unit.
    for (const sentence of [...unit.lessons.flatMap((l) => l.sentences), ...unit.alternatives]) {
      const id = `${unit.language}/${sentence.id}`;
      const owner = sentenceOwner.get(id);
      if (owner) {
        problems.push({ file: unit.unit, where: sentence.id, message: `sentence id "${sentence.id}" is already used in unit "${owner}"` });
      } else {
        sentenceOwner.set(id, unit.unit);
      }
    }
    if (unit.level > 1 && !(unit.unit_title && unit.unit_position)) {
      problems.push({ file: unit.unit, where: "unit", message: "units after Level 1 need unit_title and unit_position" });
    }
  }
  return { units, problems };
}

// ---------------------------------------------------------------------------
// SQL generation
// ---------------------------------------------------------------------------

const q = (value: string | null | undefined) =>
  value === null || value === undefined ? "null" : `'${value.replace(/'/g, "''")}'`;
const qArray = (values: string[]) => `array[${values.map(q).join(", ")}]::text[]`;

/**
 * SQL that loads the units into Supabase. Safe to run again after editing:
 * rows are updated in place by stable id, so learners keep their progress.
 * Sentences removed from a file are left in the database (detached from
 * their lesson), never deleted, because learner reviews may point at them.
 */
export function unitsToSql(units: UnitFile[]): string {
  const out: string[] = [
    "-- Generated by `npm run content:build` from content/*.yaml. Do not edit by hand.",
    "-- Safe to run more than once.",
    "",
    "begin;",
    "",
  ];

  for (const unit of units) {
    const lang = unit.language;
    const unitRef = `(select u.id from public.units u join public.levels l on l.id = u.level_id
       where l.language_code = ${q(lang)} and l.number = ${unit.level} and u.slug = ${q(unit.unit)})`;
    const lessonRef = (slug: string) =>
      `(select le.id from public.lessons le where le.unit_id = ${unitRef} and le.slug = ${q(slug)})`;

    out.push(`-- ${lang} level ${unit.level}, unit ${unit.unit}`);
    if (unit.unit_title && unit.unit_position) {
      out.push(
        `insert into public.units (level_id, position, slug, title)
  select l.id, ${unit.unit_position}, ${q(unit.unit)}, ${q(unit.unit_title)} from public.levels l
   where l.language_code = ${q(lang)} and l.number = ${unit.level}
  on conflict (level_id, slug) do update set title = excluded.title, position = excluded.position;`,
      );
    }
    out.push(
      `do $$ begin if ${unitRef} is null then raise exception 'unit ${unit.unit} (level ${unit.level}, ${lang}) is missing: run the migrations first'; end if; end $$;`,
    );

    unit.lessons.forEach((lesson, index) => {
      out.push(
        `insert into public.lessons (unit_id, position, slug, title) values (${unitRef}, ${index + 1}, ${q(lesson.slug)}, ${q(lesson.title)})
  on conflict (unit_id, slug) do update set position = excluded.position, title = excluded.title;`,
      );
    });

    const placed: { s: Sentence; lessonSlug: string | null; position: number | null }[] = [
      ...unit.lessons.flatMap((lesson) =>
        lesson.sentences.map((s, i) => ({ s, lessonSlug: lesson.slug, position: i + 1 })),
      ),
      ...unit.alternatives.map((s) => ({ s, lessonSlug: null, position: null })),
    ];

    for (const { s, lessonSlug, position } of placed) {
      out.push(
        `insert into public.sentences (id, language_code, lesson_id, position, text_roman, text_script, meaning_en, why_note,
    pronunciation_note, register, formality, region, validation_status, source_ref)
  values (${q(sentenceUuid(lang, s.id))}, ${q(lang)}, ${lessonSlug ? lessonRef(lessonSlug) : "null"}, ${position ?? "null"},
    ${q(s.roman)}, ${q(s.script)}, ${q(s.meaning)}, ${q(s.why)}, ${q(s.pronunciation)},
    ${q(s.register)}, ${q(s.formality)}, ${q(s.region)}, ${q(s.status)}, ${q(s.sources.join(" · ") || null)})
  on conflict (id) do update set lesson_id = excluded.lesson_id, position = excluded.position,
    text_roman = excluded.text_roman, text_script = excluded.text_script, meaning_en = excluded.meaning_en,
    why_note = excluded.why_note, pronunciation_note = excluded.pronunciation_note, register = excluded.register,
    formality = excluded.formality, region = excluded.region, validation_status = excluded.validation_status,
    source_ref = excluded.source_ref;`,
      );
    }

    const ids = placed.map(({ s }) => q(sentenceUuid(lang, s.id))).join(", ");
    out.push(`delete from public.sentence_tokens where sentence_id in (${ids});`);
    out.push(`delete from public.sentence_variants where sentence_id in (${ids});`);

    for (const { s } of placed) {
      s.tokens.forEach((t, i) => {
        out.push(
          `insert into public.sentence_tokens (sentence_id, position, surface_roman, lemma_roman, gloss_en, breakdown, grammar_tags)
  values (${q(sentenceUuid(lang, s.id))}, ${i + 1}, ${q(t.word)}, ${q(t.lemma)}, ${q(t.gloss)}, ${q(t.breakdown)}, ${qArray(t.tags)});`,
        );
      });
      for (const v of s.variants) {
        out.push(
          `insert into public.sentence_variants (sentence_id, variant_sentence_id, relation)
  values (${q(sentenceUuid(lang, s.id))}, ${q(sentenceUuid(lang, v.sentence))}, ${q(v.relation)});`,
        );
      }
    }
    out.push("");
  }

  out.push("commit;", "");
  return out.join("\n");
}
