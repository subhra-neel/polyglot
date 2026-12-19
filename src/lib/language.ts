import "server-only";
import { cookies } from "next/headers";
import { type CourseLanguage, isCourseLanguage } from "../../content-pipeline/languages";

export { type CourseLanguage } from "../../content-pipeline/languages";

/**
 * Which course the learner is studying, kept in a cookie so every page,
 * action and API route agrees. Kannada until they switch.
 *
 * Reads a cookie, so call it from a component inside a <Suspense> boundary
 * (the app frame provides one), an action or a route handler.
 */
export const LANGUAGE_COOKIE = "polyglot_language";
export const DEFAULT_LANGUAGE: CourseLanguage = "kn";

export async function getLanguage(): Promise<CourseLanguage> {
  const value = (await cookies()).get(LANGUAGE_COOKIE)?.value;
  return isCourseLanguage(value) ? value : DEFAULT_LANGUAGE;
}
