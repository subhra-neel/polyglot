import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ROOT, asUser, createTestDb } from "./helpers/db.mjs";

const A = "77777777-7777-7777-7777-777777777777";
const B = "88888888-8888-8888-8888-888888888888";
let db: PGlite;

const call = async <T>(user: string | null, query: string, params: unknown[] = []) =>
  asUser(db, user, async () => (await db.query<{ result: T }>(`select ${query} as result`, params)).rows[0].result);

type PathData = {
  start_level: number;
  levels: { level: number; units: { slug: string; lessons: { slug: string; completed: boolean; sentence_count: number }[] }[] }[];
};

beforeAll(async () => {
  db = await createTestDb(
    readFileSync(join(ROOT, "supabase", "content.sql"), "utf8"),
    `insert into auth.users (id, email) values ('${A}', 'a@example.com'), ('${B}', 'b@example.com');`,
  );
}, 60_000);

afterAll(async () => {
  await db.close();
});

describe("get_path", () => {
  it("returns every level with its units and lessons in order, in one call", async () => {
    const path = await call<PathData>(A, "public.get_path('kn')");
    expect(path.start_level).toBe(1);
    expect(path.levels.map((l) => l.level)).toEqual([1, 2, 3, 4, 5]);
    expect(path.levels[0].units.map((u) => u.slug).slice(0, 2)).toEqual(["greetings", "who-i-am"]);
    expect(path.levels.flatMap((l) => l.units)).toHaveLength(29);
    expect(path.levels[0].units[0].lessons.map((l) => [l.slug, l.sentence_count])).toEqual([
      ["hello-how-are-you", 6],
      ["thanks-sorry-goodbye", 9],
    ]);
  });

  it("matches the older per-unit functions exactly", async () => {
    const path = await call<PathData>(A, "public.get_path('kn')");
    for (const level of path.levels) {
      for (const unit of level.units) {
        const old = await call<{ lessons: unknown[] }>(A, "public.get_unit($1, 'kn')", [unit.slug]);
        expect(unit.lessons).toEqual(old.lessons);
      }
    }
  });

  it("marks a learner's own completed lessons only", async () => {
    await call(A, "public.complete_lesson('greetings', 'hello-how-are-you', 'kn')");
    const a = await call<PathData>(A, "public.get_path('kn')");
    const b = await call<PathData>(B, "public.get_path('kn')");
    expect(a.levels[0].units[0].lessons[0].completed).toBe(true);
    expect(b.levels[0].units[0].lessons[0].completed).toBe(false);
  });

  it("is closed to visitors who are not signed in", async () => {
    await expect(call(null, "public.get_path('kn')")).rejects.toThrow(/permission denied/);
  });
});

describe("set_start_level", () => {
  it("saves the placement level for this learner only, and get_path returns it", async () => {
    await call(A, "public.set_start_level(3, 'kn')");
    expect((await call<PathData>(A, "public.get_path('kn')")).start_level).toBe(3);
    expect((await call<PathData>(B, "public.get_path('kn')")).start_level).toBe(1);
  });

  it("refuses levels outside 1 to 5", async () => {
    await expect(call(A, "public.set_start_level(9, 'kn')")).rejects.toThrow(/level must be 1 to 5/);
    await expect(call(A, "public.set_start_level(0, 'kn')")).rejects.toThrow(/level must be 1 to 5/);
  });
});

describe("get_sentence_library", () => {
  it("lists every published sentence once, with where it is taught, and no drafts", async () => {
    const lib = await call<{ id: string; roman: string; level: number; unit_slug: string; lesson_slug: string }[]>(
      A,
      "public.get_sentence_library('kn')",
    );
    const published = await db.query<{ n: number }>(
      "select count(*)::int as n from public.sentences where validation_status <> 'draft' and lesson_id is not null and language_code = 'kn'",
    );
    expect(lib).toHaveLength(published.rows[0].n);
    expect(new Set(lib.map((s) => s.id)).size).toBe(lib.length);
    expect(lib[0]).toMatchObject({ roman: "namaskāra", level: 1, unit_slug: "greetings", lesson_slug: "hello-how-are-you" });
    const drafts = await db.query<{ id: string }>("select id from public.sentences where validation_status = 'draft'");
    const ids = new Set(lib.map((s) => s.id));
    expect(drafts.rows.some((d) => ids.has(d.id))).toBe(false);
  });
});
