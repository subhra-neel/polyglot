import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/screen";
import { getLanguage } from "@/lib/language";
import { languageCopy } from "@/lib/language-info";
import { getWord, patternsFor, type Pattern } from "@/lib/patterns";

export const metadata: Metadata = { title: "Build" };

const LEVEL_TITLE: Record<number, string> = {
  1: "Absolute beginner",
  2: "Basic communication",
  3: "Conversational",
  4: "Intermediate",
  5: "Advanced",
};

function PatternLink({ pattern, language }: { pattern: Pattern; language: string }) {
  const example = pattern.template
    .replace("{word}", getWord(language, pattern.words[0].word)!.roman)
    .replace("{ending}", pattern.endings[0].roman);
  return (
    <Link href={`/build/${pattern.id}`} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4">
      <span className="flex-1">
        <span className="block font-medium leading-snug">{pattern.title}</span>
        <span className="mt-1 block text-sm text-muted">
          <span lang={languageCopy(language).latn}>{example}</span> · {pattern.words.length * pattern.endings.length} sentences
        </span>
      </span>
      <span aria-hidden="true" className="text-muted">
        ›
      </span>
    </Link>
  );
}

export default async function BuildPage() {
  const language = await getLanguage();
  const file = patternsFor(language);
  const levels = [...new Set(file.patterns.map((p) => p.level))].sort((a, b) => a - b);
  return (
    <Screen title="Sentence lab" lead={`Make your own ${languageCopy(language).name} sentences from patterns, then practise them.`}>
      <div className="space-y-8">
        {levels.map((level) => (
          <section key={level} aria-labelledby={`lab-level-${level}`}>
            <h2 id={`lab-level-${level}`} className="text-xs font-medium uppercase tracking-wider text-muted">
              Level {level} · {LEVEL_TITLE[level]}
            </h2>
            <ul className="mt-3 space-y-3">
              {file.patterns
                .filter((p) => p.level === level)
                .map((pattern) => (
                  <li key={pattern.id}>
                    <PatternLink pattern={pattern} language={language} />
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </Screen>
  );
}
