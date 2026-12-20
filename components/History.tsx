"use client";

import BillSheet from "@/components/BillSheet";
import { auditBill } from "@/lib/audit";
import { formatRs } from "@/lib/format";
import type { HistoryEntry } from "@/lib/history";
import type { Dictionary, Lang } from "@/lib/i18n";

type Props = {
  lang: Lang;
  t: Dictionary;
  entries: HistoryEntry[];
  onOpen: (entry: HistoryEntry) => void;
  onClear: () => void;
};

function shortDate(at: number): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
    }).format(new Date(at));
  } catch {
    return "";
  }
}

export default function History({ lang, t, entries, onOpen, onClear }: Props) {
  const isUr = lang === "ur";

  return (
    <section className="mx-auto mt-2 w-full max-w-[430px] px-1 pb-2 lg:max-w-[1040px]">
      <BillSheet>
        <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5 lg:px-6 lg:pt-5">
          <div>
            <h2 className="eyebrow">{t.history.title}</h2>
            <p
              lang={lang}
              className={`mt-1 text-[11px] text-grey ${
                isUr ? "font-urdu text-[11.5px] leading-[1.85]" : "leading-[1.45]"
              }`}
            >
              {t.history.hint}
            </p>
          </div>
          <button
            type="button"
            onClick={onClear}
            className="shrink-0 px-1 py-1 text-[11.5px] font-semibold text-ink/55 underline decoration-ink/25 underline-offset-[4px] transition-colors duration-150 hover:text-ink"
          >
            <span lang={lang} className={isUr ? "font-urdu text-[12px] leading-[1.8]" : ""}>
              {t.history.clear}
            </span>
          </button>
        </div>

        <ul className="mt-3 border-t border-dotted border-ink/20 px-4 sm:px-5 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:px-6">
          {entries.map((entry) => {
            const result = auditBill(entry.bill);
            const overcharged = !result.allPassed;
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => onOpen(entry)}
                  aria-label={`${t.history.open}: ${entry.bill.bill_month}`}
                  className="flex w-full items-center justify-between gap-3 border-b border-dotted border-ink/20 py-3 text-left transition-colors duration-150 hover:bg-ink/[0.025]"
                >
                  <span className="min-w-0 flex-1">
                    <span
                      dir="auto"
                      className={`block truncate text-[13.5px] font-medium text-ink ${
                        isUr ? "font-urdu text-[14px] leading-[1.85]" : "leading-[1.4]"
                      }`}
                    >
                      {entry.bill.bill_month}
                    </span>
                    <span className="tnum mt-0.5 block text-[11px] text-grey">
                      {entry.bill.meter_no} · {shortDate(entry.at)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span
                      className={`tnum text-[13px] font-semibold ${
                        overcharged ? "text-red" : "text-green"
                      }`}
                    >
                      {formatRs(overcharged ? result.overcharge : 0)}
                    </span>
                    <span
                      aria-hidden="true"
                      className="block h-[7px] w-[7px] rotate-45 border-r border-t border-ink/25"
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </BillSheet>
    </section>
  );
}
