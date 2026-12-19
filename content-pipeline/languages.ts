import { normaliseRoman, romanise as romaniseKn } from "./romanise.ts";
import { normaliseRomanTa, romaniseTa } from "./romanise-ta.ts";

/**
 * The languages the course teaches. Everything that differs between them
 * (script, speech codes, how English letters are checked) lives here, so the
 * pipeline and the app read it from one place.
 */

export const COURSE_LANGUAGES = ["kn", "ta"] as const;
export type CourseLanguage = (typeof COURSE_LANGUAGES)[number];

export type LanguageInfo = {
  code: CourseLanguage;
  name: string; // English name, e.g. "Kannada"
  nativeName: string; // in its own script
  city: string; // where the spoken variety comes from
  bcp47: string; // speech services, e.g. "kn-IN"
  /** Script → the app's English letters. Throws on a letter it does not know. */
  romanise: (script: string) => string;
  /** Loose form used to compare English letters with the script. */
  normalise: (roman: string) => string;
  isScriptChar: (char: string) => boolean;
};

export const LANGUAGE_INFO: Record<CourseLanguage, LanguageInfo> = {
  kn: {
    code: "kn",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    city: "Bengaluru",
    bcp47: "kn-IN",
    romanise: romaniseKn,
    normalise: normaliseRoman,
    isScriptChar: (c) => (c.codePointAt(0) ?? 0) >= 0x0c80 && (c.codePointAt(0) ?? 0) <= 0x0cff,
  },
  ta: {
    code: "ta",
    name: "Tamil",
    nativeName: "தமிழ்",
    city: "Chennai",
    bcp47: "ta-IN",
    romanise: romaniseTa,
    normalise: (roman) => normaliseRomanTa(normaliseRoman(roman)),
    isScriptChar: (c) => (c.codePointAt(0) ?? 0) >= 0x0b80 && (c.codePointAt(0) ?? 0) <= 0x0bff,
  },
};

export const isCourseLanguage = (value: unknown): value is CourseLanguage =>
  typeof value === "string" && (COURSE_LANGUAGES as readonly string[]).includes(value);

export const languageInfo = (code: string): LanguageInfo => (isCourseLanguage(code) ? LANGUAGE_INFO[code] : LANGUAGE_INFO.kn);

/** True when the English letters and the script say the same thing. */
export function sameAsScript(language: string, roman: string, script: string): { ok: boolean; reads: string } {
  const info = languageInfo(language);
  const reads = info.romanise(script);
  return { ok: info.normalise(reads) === info.normalise(roman), reads: info.normalise(reads) };
}
