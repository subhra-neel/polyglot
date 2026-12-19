import { type CourseLanguage, LANGUAGE_INFO, languageInfo } from "../../content-pipeline/languages";

/**
 * What the interface needs to know about a course language. Safe to use in
 * client components (no secrets, no server-only imports).
 */
export type LanguageCopy = {
  code: CourseLanguage;
  name: string;
  nativeName: string;
  city: string;
  bcp47: string;
  /** lang attribute for text in English letters, e.g. "ta-Latn". */
  latn: string;
  /** Example words for hints and placeholders. */
  examples: { water: string; want: string; respectfulYou: string; casualYou: string };
};

const EXAMPLES: Record<CourseLanguage, LanguageCopy["examples"]> = {
  kn: { water: "nīru", want: "bēku", respectfulYou: "nīvu", casualYou: "nīnu" },
  ta: { water: "taNNi", want: "vēNum", respectfulYou: "nīnga", casualYou: "nī" },
};

export function languageCopy(code: string): LanguageCopy {
  const info = languageInfo(code);
  return {
    code: info.code,
    name: info.name,
    nativeName: info.nativeName,
    city: info.city,
    bcp47: info.bcp47,
    latn: `${info.code}-Latn`,
    examples: EXAMPLES[info.code],
  };
}

export const ALL_LANGUAGES: LanguageCopy[] = Object.keys(LANGUAGE_INFO).map(languageCopy);

/** The speech-service language for a piece of script, from the letters it uses. */
export function bcp47ForScript(script: string): string {
  for (const info of Object.values(LANGUAGE_INFO)) {
    if (Array.from(script).some((c) => info.isScriptChar(c))) return info.bcp47;
  }
  return LANGUAGE_INFO.kn.bcp47;
}
