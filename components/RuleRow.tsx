"use client";

import { formatRs } from "@/lib/format";
import type { Dictionary, Lang } from "@/lib/i18n";
import type { RuleResult } from "@/lib/audit";
import { ruleDetailText } from "@/lib/ruleText";

type Props = {
  index: number;
  rule: RuleResult;
  title: string;
  lang: Lang;
  labels: Pick<Dictionary["verdict"], "bill" | "correct" | "difference">;
  active: boolean;
  onSelect: () => void;
  revealDelayMs?: number;
};

function TickIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-4 w-4">
      <path
        d="m4.2 10.4 3.7 3.7 7.9-8.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CrossIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-4 w-4">
      <path
        d="m5 5 10 10M15 5 5 15"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function RuleRow({
  index,
  rule,
  title,
  lang,
  labels,
  active,
  onSelect,
  revealDelayMs,
}: Props) {
  const isUr = lang === "ur";
  const detail = ruleDetailText(rule.detail, lang);
  const detailLabel = isUr
    ? "mr-2 inline-block font-urdu text-[11.5px] leading-[1.7] text-grey"
    : "eyebrow mr-1.5";

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      style={revealDelayMs !== undefined ? { animationDelay: `${revealDelayMs}ms` } : undefined}
      className={`relative block w-full border-t border-dotted border-ink/20 px-2 py-3.5 text-left transition-colors duration-150 first:border-t-0 sm:px-3 ${
        revealDelayMs !== undefined ? "verdict-rule-in " : ""
      }${active ? "bg-red/[0.04]" : "hover:bg-ink/[0.025]"}`}
    >
      <span
        aria-hidden="true"
        className={`absolute bottom-2 left-0 top-2 w-[3px] bg-red transition-opacity duration-150 ${
          active ? "opacity-100" : "opacity-0"
        }`}
      />
      <span className="flex items-start gap-3">
        <span
          className={`mt-[3px] flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border ${
            rule.passed
              ? "border-green/25 bg-green/[0.07] text-green"
              : "border-red/25 bg-red/[0.06] text-red"
          }`}
        >
          {rule.passed ? <TickIcon /> : <CrossIcon />}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-2">
            <span className="tnum mt-[4px] w-[20px] shrink-0 text-[11px] font-bold leading-[1.4] tracking-[0.08em] text-ink/35">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span
              lang={lang}
              className={
                isUr
                  ? "urdu block flex-1 text-right text-[14px] font-medium leading-[1.85] text-ink sm:text-[15px] lg:text-[15.5px]"
                  : "block flex-1 text-[13.5px] font-medium leading-[1.45] text-ink sm:text-[14.5px] lg:text-[15px]"
              }
            >
              {title}
            </span>
          </span>

          <span
            className={`mt-1 flex flex-col gap-[3px] pl-[26px] sm:flex-row sm:flex-wrap sm:gap-x-4 sm:gap-y-1 ${
              isUr ? "text-[12px] leading-[1.9] lg:text-[13px]" : "text-[11.5px] leading-[1.45] sm:text-[12px] lg:text-[13px]"
            }`}
          >
            <span className="text-grey">
              <span className={detailLabel}>{labels.bill}</span>
              <span
                className={`${isUr ? "font-urdu " : ""}${
                  rule.passed
                    ? "text-ink/65"
                    : "font-medium text-ink underline decoration-red decoration-[1.5px] underline-offset-[3px]"
                }`}
              >
                {detail.billSays}
              </span>
            </span>
            <span className="text-grey">
              <span className={detailLabel}>{labels.correct}</span>
              <span className={`${isUr ? "font-urdu " : ""}text-ink/70`}>
                {detail.correctSays}
              </span>
            </span>
            <span
              className={`whitespace-nowrap ${isUr ? "font-urdu " : ""}${
                rule.passed ? "text-ink/40" : "font-semibold text-red"
              }`}
            >
              <span className={detailLabel}>{labels.difference}</span>
              {formatRs(rule.difference)}
            </span>
          </span>
        </span>

        <span
          aria-hidden="true"
          className={`mt-[5px] hidden h-[7px] w-[7px] shrink-0 rotate-45 border-r border-t transition-colors sm:block ${
            active ? "border-red" : "border-ink/20"
          }`}
        />
      </span>
    </button>
  );
}
