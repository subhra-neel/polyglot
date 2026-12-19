"use client";

import { useLanguage } from "@/components/language-provider";
import Link from "next/link";
import { useMemo, useState } from "react";
import { type AudioUrls, SpeakButtons } from "./speak-buttons";

export type LibraryItem = {
  id: string;
  roman: string;
  script: string | null;
  meaning: string;
  formality: "neutral" | "respectful" | "casual";
  level: number;
  unitSlug: string;
  unitTitle: string;
  lessonSlug: string;
  lessonTitle: string;
  audio: AudioUrls | null;
};

/**
 * Loose matching, so "namaskara" finds "namaskāra" and "dose" finds "dōse":
 * long marks and capitals (the retroflex letters) are ignored.
 */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[?!.,;:'"“”‘’()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function matches(item: Pick<LibraryItem, "roman" | "script" | "meaning">, query: string): boolean {
  const q = fold(query);
  if (!q) return true;
  return fold(item.roman).includes(q) || fold(item.meaning).includes(q) || (item.script ?? "").includes(query.trim());
}

const FORMALITY: Record<string, string> = { respectful: "Respectful", casual: "Casual" };

export function SentenceLibrary({ items, showScript }: { items: LibraryItem[]; showScript: boolean }) {
  const lang = useLanguage();
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<number | null>(null);
  const levels = useMemo(() => [...new Set(items.map((i) => i.level))].sort((a, b) => a - b), [items]);

  const shown = items.filter((i) => (level === null || i.level === level) && matches(i, query));
  const groups: { key: string; title: string; level: number; unitSlug: string; rows: LibraryItem[] }[] = [];
  for (const item of shown) {
    const last = groups[groups.length - 1];
    if (last && last.unitSlug === item.unitSlug) last.rows.push(item);
    else groups.push({ key: item.unitSlug, title: item.unitTitle, level: item.level, unitSlug: item.unitSlug, rows: [item] });
  }

  const chip = (active: boolean) =>
    `h-10 shrink-0 rounded-full border-2 px-4 text-sm font-medium ${
      active ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface"
    }`;

  return (
    <div>
      <label htmlFor="library-search" className="sr-only">
        Search sentences
      </label>
      <input
        id="library-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Search in English or ${lang.name} (e.g. water, ${lang.examples.water})`}
        autoComplete="off"
        className="h-12 w-full rounded-xl border border-line bg-surface px-4 text-base placeholder:text-muted"
      />
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by level">
        <button type="button" aria-pressed={level === null} onClick={() => setLevel(null)} className={chip(level === null)}>
          All
        </button>
        {levels.map((l) => (
          <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)} className={chip(level === l)}>
            Level {l}
          </button>
        ))}
      </div>

      <p className="mt-4 text-sm text-muted" aria-live="polite">
        {shown.length === items.length ? `${items.length} sentences` : `${shown.length} of ${items.length} sentences`}
      </p>

      {groups.length === 0 ? (
        <p className="mt-6 leading-relaxed text-muted">
          Nothing matches “{query}”. Try fewer letters, or the English meaning.
        </p>
      ) : (
        <div className="mt-4 space-y-8">
          {groups.map((g) => (
            <section key={g.key} aria-label={`${g.title}, Level ${g.level}`}>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Level {g.level} · {g.title}
              </h2>
              <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-surface">
                {g.rows.map((s) => (
                  <li key={s.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-lg font-medium leading-snug" lang={lang.latn}>
                          {s.roman}
                        </p>
                        {showScript && s.script ? (
                          <p className="text-muted" lang={lang.code}>
                            {s.script}
                          </p>
                        ) : null}
                        <p className="mt-0.5 text-muted">{s.meaning}</p>
                      </div>
                      {FORMALITY[s.formality] ? (
                        <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
                          {FORMALITY[s.formality]}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <SpeakButtons script={s.script} audio={s.audio} />
                      <Link href={`/learn/${s.unitSlug}/${s.lessonSlug}/sentences`} className="text-sm font-medium text-accent">
                        {s.lessonTitle} ›
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
