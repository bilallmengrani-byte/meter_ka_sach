"use client";

import type { Dictionary, Lang } from "@/lib/i18n";

type Props = {
  lang: Lang;
  t: Dictionary;
  onChange: (lang: Lang) => void;
};

export default function LanguageToggle({ lang, t, onChange }: Props) {
  const base =
    "inline-flex min-h-[34px] min-w-[62px] items-center justify-center rounded-[3px] px-3 text-[13px] font-semibold transition-colors duration-150";

  return (
    <div
      role="group"
      aria-label={t.common.language}
      className="flex shrink-0 items-center gap-0.5 rounded-[4px] border border-ink/20 bg-paper/80 p-0.5"
    >
      <button
        type="button"
        lang="ur"
        onClick={() => onChange("ur")}
        aria-pressed={lang === "ur"}
        aria-label={t.common.switchToUrdu}
        className={`${base} ${
          lang === "ur" ? "bg-ink text-paper" : "text-ink/65 hover:text-ink"
        }`}
      >
        <span className="font-urdu text-[14px] leading-[1.7]">اردو</span>
      </button>
      <button
        type="button"
        lang="en"
        onClick={() => onChange("en")}
        aria-pressed={lang === "en"}
        aria-label={t.common.switchToEnglish}
        className={`${base} ${
          lang === "en" ? "bg-ink text-paper" : "text-ink/65 hover:text-ink"
        }`}
      >
        English
      </button>
    </div>
  );
}
