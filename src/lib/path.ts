import "server-only";
import knScenes from "@/content/kn-scenes.json";
import taScenes from "@/content/ta-scenes.json";
import { getLanguage } from "@/lib/language";
import { languageCopy } from "@/lib/language-info";
import { getPath, getUnit, getUnits, type LessonSummary, type PathLevelData } from "@/lib/lessons";
import { getProgress, type Progress } from "@/lib/progress";
import { pickUpNext, type UpNext } from "@/lib/up-next";

/**
 * The course as one path: every level's units in order, each with its
 * lessons, its unit check, and any tutor scenes that practise it.
 */

export const LEVELS: Record<number, { title: string; canDo: string }> = {
  1: { title: "Absolute beginner", canDo: "Greet, introduce yourself, ask for things, ask where and how much." },
  2: { title: "Basic communication", canDo: "Describe your day, family and plans; talk about yesterday." },
  3: { title: "Conversational", canDo: "Shop, bargain, order food, explain a problem, see a pharmacist." },
  4: { title: "Intermediate", canDo: "Talk at work, join ideas with but, because and if, deal with deliveries and complaints." },
  5: { title: "Advanced", canDo: "Talk like a local: Bengaluru street talk, praise and complaints with slang." },
};

/** Tamil's levels say what Tamil's lessons teach (only Level 1 has lessons so far). */
const TAMIL_LEVELS: Record<number, { title: string; canDo: string }> = {
  1: { title: "Absolute beginner", canDo: "Greet, introduce yourself, ask for things, ask where and how much, take an auto." },
  2: { title: "Basic communication", canDo: "Describe your day, family and plans; talk about yesterday." },
  3: { title: "Conversational", canDo: "Shop, bargain, order food, explain a problem." },
  4: { title: "Intermediate", canDo: "Talk at work, join ideas with but, because and if." },
  5: { title: "Advanced", canDo: "Talk like a local: Chennai street talk." },
};

export const levelsFor = (language: string) => (language === "ta" ? TAMIL_LEVELS : LEVELS);
const SCENES: Record<string, SceneInfo[]> = { kn: knScenes as SceneInfo[], ta: taScenes as SceneInfo[] };

export type PathScene = { slug: string; title: string };
export type PathUnit = {
  slug: string;
  title: string;
  position: number;
  level: number;
  lessons: LessonSummary[];
  scenes: PathScene[];
};
export type PathLevel = { level: number; title: string; canDo: string; units: PathUnit[] };
export type LearningPath = {
  levels: PathLevel[];
  progress: Progress;
  startLevel: number;
  upNext: UpNext | null;
  /** The course language's English name, e.g. "Tamil". */
  languageName: string;
};

type SceneInfo = { slug: string; title: string; min_level: number; uses_units: string[] };

/**
 * Puts each tutor scene after the last unit it practises (in path order), so
 * a scene comes up once everything it needs has been learned. Scenes whose
 * units are not on the path are left out.
 */
export function placeScenes(unitOrder: string[], list: SceneInfo[]): Map<string, PathScene[]> {
  const at = new Map<string, PathScene[]>();
  for (const scene of list) {
    const positions = scene.uses_units.map((u) => unitOrder.indexOf(u)).filter((i) => i >= 0);
    if (!positions.length) continue;
    const unit = unitOrder[Math.max(...positions)];
    at.set(unit, [...(at.get(unit) ?? []), { slug: scene.slug, title: scene.title }]);
  }
  return at;
}

/** The older way: one call per level, then one per unit. */
async function getPathByUnit(): Promise<PathLevelData[]> {
  const byLevel = await Promise.all([1, 2, 3, 4, 5].map((l) => getUnits(l)));
  const withLessons = byLevel.map((units, i) => ({ level: i + 1, units: units.filter((u) => u.lesson_count > 0) }));
  const details = await Promise.all(withLessons.flatMap((l) => l.units.map((u) => getUnit(u.slug))));
  const lessonsBySlug = new Map(details.filter(Boolean).map((u) => [u!.slug, u!.lessons]));
  return withLessons.map(({ level, units }) => ({
    level,
    units: units.map((u) => ({ slug: u.slug, title: u.title, position: u.position, lessons: lessonsBySlug.get(u.slug) ?? [] })),
  }));
}

export async function getLearningPath(): Promise<LearningPath> {
  const language = await getLanguage();
  const levelInfo = levelsFor(language);
  const [progress, fast] = await Promise.all([getProgress(), getPath()]);
  const data = (fast?.levels ?? (await getPathByUnit())).filter((l) => levelInfo[l.level] && l.units.length);
  const startLevel = fast?.start_level ?? 1;

  const order = data.flatMap((l) => l.units.map((u) => u.slug));
  const sceneAt = placeScenes(order, SCENES[language] ?? SCENES.kn);

  const levels = data.map(({ level, units }) => ({
    level,
    ...levelInfo[level],
    units: units.map((u) => ({
      slug: u.slug,
      title: u.title,
      position: u.position,
      level,
      lessons: u.lessons,
      scenes: sceneAt.get(u.slug) ?? [],
    })),
  }));
  return { levels, progress, startLevel, upNext: pickUpNext(levels, startLevel), languageName: languageCopy(language).name };
}
