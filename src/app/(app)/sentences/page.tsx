import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/screen";
import { type LibraryItem, SentenceLibrary } from "@/components/sentence-library";
import { SetupNotice } from "@/components/setup-notice";
import { getCurrentUser } from "@/lib/auth";
import { ContentUnavailableError, getSentenceLibrary } from "@/lib/lessons";
import { getProgress } from "@/lib/progress";
import { audioUrlsFor, getTtsProvider } from "@/lib/tts";

export const metadata: Metadata = { title: "Sentence library" };

async function Library() {
  await getCurrentUser();
  let rows, progress;
  try {
    [rows, progress] = await Promise.all([getSentenceLibrary(), getProgress()]);
  } catch (error) {
    if (error instanceof ContentUnavailableError) return <SetupNotice detail={error.message} />;
    throw error;
  }
  if (rows === null) {
    return (
      <SetupNotice detail="The library needs a database update: run supabase/migrations/0006_path_and_library.sql." />
    );
  }

  const tts = getTtsProvider();
  const items: LibraryItem[] = rows.map((r) => ({
    id: r.id,
    roman: r.roman,
    script: r.script,
    meaning: r.meaning,
    formality: r.formality,
    level: r.level,
    unitSlug: r.unit_slug,
    unitTitle: r.unit_title,
    lessonSlug: r.lesson_slug,
    lessonTitle: r.lesson_title,
    audio: audioUrlsFor(r.id, r.script, tts),
  }));
  return <SentenceLibrary items={items} showScript={progress.show_script} />;
}

export default function SentencesPage() {
  return (
    <>
      <Link href="/practice" className="text-sm font-medium text-accent">
        ‹ Practice
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Sentence library</h1>
      <p className="mt-2 leading-relaxed text-muted">Every sentence in the course. Search, listen, or open its lesson.</p>
      <div className="mt-6">
        <Suspense fallback={<ListSkeleton rows={6} />}>
          <Library />
        </Suspense>
      </div>
    </>
  );
}
