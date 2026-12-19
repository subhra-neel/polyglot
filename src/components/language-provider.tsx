"use client";

import { createContext, useContext } from "react";
import { type LanguageCopy, languageCopy } from "@/lib/language-info";

const LanguageContext = createContext<LanguageCopy>(languageCopy("kn"));

/** Makes the learner's course language available to client components. */
export function LanguageProvider({ code, children }: { code: string; children: React.ReactNode }) {
  return <LanguageContext.Provider value={languageCopy(code)}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);
