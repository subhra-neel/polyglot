"use client";

import { useFormStatus } from "react-dom";
import { switchLanguage } from "@/app/actions/language";
import { useLanguage } from "@/components/language-provider";
import { ALL_LANGUAGES } from "@/lib/language-info";

function Choice({ code, name, nativeName, current }: { code: string; name: string; nativeName: string; current: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="language"
      value={code}
      aria-pressed={current}
      disabled={pending}
      className={`flex-1 rounded-full px-4 py-2 text-sm font-semibold ${
        current ? "bg-accent text-accent-ink" : "text-muted"
      }`}
    >
      {name} <span className="font-normal opacity-80" lang={code}>{nativeName}</span>
    </button>
  );
}

/** Which course you're studying: Kannada or Tamil. Each keeps its own progress. */
export function LanguageSwitcher() {
  const current = useLanguage();
  return (
    <form action={switchLanguage} aria-label="Language you're learning" className="flex gap-1 rounded-full border border-line bg-surface p-1">
      {ALL_LANGUAGES.map((l) => (
        <Choice key={l.code} code={l.code} name={l.name} nativeName={l.nativeName} current={l.code === current.code} />
      ))}
    </form>
  );
}
