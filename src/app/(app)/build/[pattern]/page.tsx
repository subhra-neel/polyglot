import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/screen";
import { type LabSentence, SentenceLab } from "@/components/sentence-lab";
import { getCurrentUser } from "@/lib/auth";
import { getLanguage } from "@/lib/language";
import { ALL_PATTERN_IDS, build, getPattern, patternsFor } from "@/lib/patterns";
import { getProgress } from "@/lib/progress";
import { getTtsProvider, labAudioUrls } from "@/lib/tts";

export const metadata: Metadata = { title: "Build" };

export function generateStaticParams() {
  return ALL_PATTERN_IDS.map((pattern) => ({ pattern }));
}

async function Lab({ params }: { params: Promise<{ pattern: string }> }) {
  const { pattern: id } = await params;
  const language = await getLanguage();
  const pattern = getPattern(language, id);
  if (!pattern) notFound();
  await getCurrentUser();

  const showScript = await getProgress()
    .then((p) => p.show_script)
    .catch(() => false);

  const tts = getTtsProvider();
  const sentences: Record<string, LabSentence> = {};
  for (const slot of pattern.words) {
    for (const ending of pattern.endings) {
      const s = build(language, pattern.id, slot.word, ending.id)!;
      sentences[`${slot.word}|${ending.id}`] = {
        ...s,
        audio: labAudioUrls(language, pattern.id, slot.word, ending.id, s.script, tts),
      };
    }
  }

  return (
    <>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{pattern.title}</h1>
      <div className="mt-6">
        <SentenceLab pattern={pattern} words={patternsFor(language).words} sentences={sentences} showScript={showScript} />
      </div>
    </>
  );
}

export default function PatternPage({ params }: PageProps<"/build/[pattern]">) {
  return (
    <>
      <Link href="/build" className="text-sm font-medium text-accent">
        ‹ All patterns
      </Link>
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Lab params={params} />
      </Suspense>
    </>
  );
}
