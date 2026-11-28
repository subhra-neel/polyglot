import type { LessonSummary } from "@/lib/lessons";

type Levels = { level: number; units: { slug: string; title: string; lessons: LessonSummary[] }[] }[];

export type UpNext = { unit_slug: string; unit_title: string; lesson_slug: string; lesson_title: string; level: number };

/**
 * The lesson to suggest next: the first unfinished one at or above the
 * learner's starting level (set by the placement check), or failing that the
 * first unfinished one anywhere. Every lesson stays open either way.
 */
export function pickUpNext(levels: Levels, startLevel: number): UpNext | null {
  const all = levels.flatMap((l) =>
    l.units.flatMap((u) =>
      u.lessons
        .filter((le) => !le.completed && le.sentence_count > 0)
        .map((le) => ({ unit_slug: u.slug, unit_title: u.title, lesson_slug: le.slug, lesson_title: le.title, level: l.level })),
    ),
  );
  return all.find((x) => x.level >= startLevel) ?? all[0] ?? null;
}
