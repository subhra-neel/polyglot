"use client";

import { useLanguage } from "@/components/language-provider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveStartLevel } from "@/app/(app)/placement/actions";
import { PASS, type PlacementLevel, recommendLevel } from "@/lib/placement";
import { BottomBar, primaryButton } from "./bottom-bar";
import { Exercise, type ExerciseResult } from "./exercise";

const LEVEL_TITLE: Record<number, string> = {
  1: "Absolute beginner",
  2: "Basic communication",
  3: "Conversational",
  4: "Intermediate",
  5: "Advanced",
};

/**
 * The placement check: three questions per level, easiest first. Getting
 * most of a level right moves you up; the first level you don't is where
 * you start. Saving sets the learner's level, then Home suggests lessons
 * from there (every lesson stays open).
 */
export function PlacementCheck({ levels }: { levels: PlacementLevel[] }) {
  const lang = useLanguage();
  const router = useRouter();
  const [started, setStarted] = useState(false);
  const [levelIndex, setLevelIndex] = useState(0);
  const [qIndex, setQIndex] = useState(0);
  const [rightHere, setRightHere] = useState(0);
  const [results, setResults] = useState<{ level: number; right: number }[]>([]);
  const [done, setDone] = useState(false);
  const [saving, startSaving] = useTransition();
  const [failed, setFailed] = useState(false);

  if (levels.length === 0) {
    return <p className="text-muted">There isn&apos;t enough content for a placement check yet.</p>;
  }

  const total = levels.reduce((n, l) => n + l.questions.length, 0);
  const answered = levels.slice(0, levelIndex).reduce((n, l) => n + l.questions.length, 0) + qIndex;
  const progress = done ? 100 : Math.round((answered / total) * 100);
  const header = (
    <div className="flex items-center gap-4">
      <Link href="/learn" aria-label="Leave the placement check" className="text-2xl leading-none text-muted">
        ✕
      </Link>
      <div
        className="h-4 flex-1 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-label="Placement progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
      >
        <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );

  if (!started) {
    return (
      <>
        {header}
        <section className="mt-10 pb-48" aria-label="About the placement check">
          <p className="text-sm font-semibold uppercase tracking-wider text-accent">Placement check</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Find where to start</h1>
          <p className="mt-3 text-lg leading-relaxed text-muted">
            Up to {total} quick questions, easiest first. Each one shows an English meaning: pick the {lang.name} that says
            it. It stops as soon as the questions get too hard, so there&apos;s no penalty for not knowing.
          </p>
          <p className="mt-3 leading-relaxed text-muted">
            Like a swimming test: start in the shallow end and stop at the first length you can&apos;t finish.
          </p>
        </section>
        <BottomBar>
          <button type="button" onClick={() => setStarted(true)} className={primaryButton}>
            Start
          </button>
        </BottomBar>
      </>
    );
  }

  if (done) {
    const level = recommendLevel(results);
    const right = results.reduce((n, r) => n + r.right, 0);
    const asked = results.length * levels[0].questions.length;
    return (
      <>
        {header}
        <section className="mt-10 pb-56 text-center" aria-label="Placement result">
          <p className="text-sm font-semibold uppercase tracking-wider text-accent">Your starting point</p>
          <p className="mt-4 text-5xl font-semibold tracking-tight">Level {level}</p>
          <p className="mt-2 text-xl font-medium">{LEVEL_TITLE[level]}</p>
          <p className="mt-4 text-muted">
            {right} of {asked} right.{" "}
            {level === 1
              ? "Starting at the beginning will build a solid base."
              : `You know the basics up to Level ${level - 1}. Earlier lessons stay open if you want to look back.`}
          </p>
          {failed ? (
            <p className="mt-4 text-sm text-danger" role="status">
              Couldn&apos;t save your level. Try again.
            </p>
          ) : null}
        </section>
        <BottomBar>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              startSaving(async () => {
                const r = await saveStartLevel(level);
                if (!r.ok) return setFailed(true);
                router.push("/learn");
                router.refresh();
              })
            }
            className={primaryButton}
          >
            {saving ? "Saving…" : `Start at Level ${level}`}
          </button>
          <Link href="/learn" className="mt-3 block text-center font-medium text-muted">
            Not now
          </Link>
        </BottomBar>
      </>
    );
  }

  const current = levels[levelIndex];
  const onNext = (r: ExerciseResult) => {
    const right = rightHere + (r.right ? 1 : 0);
    if (qIndex + 1 < current.questions.length) {
      setRightHere(right);
      setQIndex(qIndex + 1);
      return;
    }
    const all = [...results, { level: current.level, right }];
    setResults(all);
    setRightHere(0);
    setQIndex(0);
    if (right < PASS || levelIndex + 1 >= levels.length) setDone(true);
    else setLevelIndex(levelIndex + 1);
  };

  return (
    <>
      {header}
      <p className="mt-6 text-sm font-semibold uppercase tracking-wider text-accent">
        Placement · Level {current.level} · {qIndex + 1} of {current.questions.length}
      </p>
      <div className="mt-2">
        <Exercise key={`${levelIndex}-${qIndex}`} q={current.questions[qIndex]} onNext={onNext} />
      </div>
    </>
  );
}
