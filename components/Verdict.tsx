"use client";

import { useEffect, useRef, useState } from "react";
import BillSheet from "@/components/BillSheet";
import RuleRow from "@/components/RuleRow";
import Stamp from "@/components/Stamp";
import type { AuditResult } from "@/lib/audit";
import {
  formatNumber,
  formatRate,
  formatRs,
  hasUrdu,
} from "@/lib/format";
import { fill, type Dictionary, type Lang } from "@/lib/i18n";
import type { BillDocument } from "@/lib/schema";

type Props = {
  lang: Lang;
  t: Dictionary;
  bill: BillDocument;
  audit: AuditResult;
  photoUrl: string | null;
  firstRun: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
  onComplaint: () => void;
  onReset: () => void;
};

/**
 * Approximate places on the bill photo for each rule, in percent.
 * The model contract has no bounding boxes, so the circle is a guide.
 */
const HIGHLIGHTS = [
  { x: 84.5, y: 65.8, w: 19, h: 5.6 },
  { x: 88.6, y: 50.6, w: 12, h: 4.2 },
  { x: 88.6, y: 56.9, w: 12, h: 4.2 },
  { x: 88.6, y: 36.0, w: 14, h: 4.2 },
  { x: 83, y: 55.4, w: 25, h: 21 },
  { x: 84.5, y: 65.8, w: 23, h: 7.2 },
];

const COUNT_MS = 700;
const HAPTIC_MS = 310;
const RULE_REVEAL_BASE_MS = 380;
const RULE_REVEAL_STEP_MS = 55;

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-[17px] w-[17px]">
      <path
        d="M3.5 8h2.8L9.6 5v10L6.3 12H3.5V8Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {on ? (
        <>
          <path d="M12.2 7.5a3.5 3.5 0 0 1 0 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M14.3 5.6a6 6 0 0 1 0 8.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </>
      ) : (
        <path d="m12.3 7.6 4.2 4.8m0-4.8-4.2 4.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      )}
    </svg>
  );
}

export default function Verdict({
  lang,
  t,
  bill,
  audit,
  photoUrl,
  firstRun,
  soundOn,
  onToggleSound,
  onComplaint,
  onReset,
}: Props) {
  const isUr = lang === "ur";
  const [activeRule, setActiveRule] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const thudStarted = useRef(false);

  const overcharged = !audit.allPassed;
  const amount = Math.max(0, audit.overcharge);
  const amountLabel = `₨ ${formatNumber(amount)}`;
  const colorClass = overcharged ? "text-red" : "text-green";
  const sentence = overcharged
    ? fill(t.verdict.sentenceOver, { amount: formatRs(amount) })
    : t.verdict.sentenceCorrect;
  const topText = overcharged ? t.verdict.stampOver : t.verdict.stampCorrect;
  const bottomText = overcharged
    ? t.verdict.stampOverBottom
    : t.verdict.stampCorrectBottom;
  const monthIsUrdu = hasUrdu(bill.bill_month);
  const shouldDrop = firstRun;
  const [shownAmount, setShownAmount] = useState(
    firstRun && amount > 0 ? 0 : amount,
  );
  const billTotal = Math.max(0, bill.total_payable);
  const correctShare = Math.max(
    0,
    Math.min(100, (audit.correctTotal / Math.max(1, billTotal)) * 100),
  );
  const orderedRules = audit.rules
    .map((rule, index) => ({ rule, index }))
    .sort(
      (a, b) => Number(a.rule.passed) - Number(b.rule.passed) || a.index - b.index,
    );

  // Count the overcharge up on the first run. Later runs show it at once.
  useEffect(() => {
    if (amount <= 0) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!firstRun || reduced) {
      setShownAmount(amount);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / COUNT_MS);
      const eased = 1 - Math.pow(1 - progress, 3);
      setShownAmount(Math.round(amount * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Run once when the verdict appears. The amount is fixed for this result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A short haptic pulse when the stamp lands on a phone.
  useEffect(() => {
    if (!shouldDrop) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => {
      navigator.vibrate?.(18);
    }, HAPTIC_MS);
    return () => window.clearTimeout(timer);
  }, [shouldDrop]);

  function playThud() {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.currentTime = 0;
      audio.volume = 0.7;
      void audio.play().catch(() => {
        // Autoplay can be blocked. The toggle still works after a tap.
      });
    } catch {
      // Ignore audio failures. The verdict is complete without sound.
    }
  }

  useEffect(() => {
    if (soundOn && !thudStarted.current) {
      thudStarted.current = true;
      playThud();
    }
    // Run once when the verdict appears, not on every language change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleSound() {
    if (!soundOn) {
      thudStarted.current = true;
      playThud();
    }
    onToggleSound();
  }

  const highlight = activeRule === null ? null : HIGHLIGHTS[activeRule];

  function selectRule(index: number) {
    const next = activeRule === index ? null : index;
    setActiveRule(next);
    if (next === null) return;

    // On narrow screens the photo sits above the rows. Bring it into view so
    // the red circle is actually seen. Desktop has both side by side.
    const photo = photoRef.current;
    if (!photo || window.matchMedia("(min-width: 1024px)").matches) return;
    const rect = photo.getBoundingClientRect();
    const fullyVisible = rect.top >= 8 && rect.bottom <= window.innerHeight - 8;
    if (!fullyVisible) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      photo.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    }
  }

  return (
    <section className={`w-full flex-1 py-4 sm:py-7 lg:py-9 ${firstRun ? "screen-enter" : "fade-150"}`}>
      <div className="mx-auto w-full max-w-[860px] lg:max-w-[1080px]">
        <BillSheet
          className={`verdict-card relative ${shouldDrop ? "verdict-shake" : ""}`}
        >
          {/* Verdict head */}
          <div className="px-5 pt-5 sm:px-8 sm:pt-7 lg:px-10 lg:pt-8">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 sm:gap-x-6">
              <h1 className="eyebrow col-start-1 row-start-1 flex items-center gap-2 self-start">
                <span
                  aria-hidden="true"
                  className={`inline-block h-[6px] w-[6px] ${overcharged ? "bg-red" : "bg-green"}`}
                />
                {t.verdict.kicker}
              </h1>

              {/* The stamp has its own grid area. On small screens it sits in
                  the kicker row, so it can never cover the amount. */}
              <div
                className="stamp-slot col-start-2 row-start-1 row-span-1 shrink-0 justify-self-end self-start sm:row-span-3"
                aria-live="polite"
              >
                <div className={`stamp-wrap ${shouldDrop ? "stamp-wrap-drop" : ""}`}>
                  <span className="stamp-dent" aria-hidden="true" />
                  <div className={`stamp-anim ${shouldDrop ? "stamp-land" : ""}`}>
                    <div className="stamp-rotor">
                      <Stamp
                        overcharged={overcharged}
                        amountLabel={overcharged ? amountLabel : "₨ 0"}
                        topText={topText}
                        bottomText={bottomText}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div
                dir="ltr"
                className="col-span-2 row-start-2 mt-3 flex items-baseline gap-2 whitespace-nowrap font-sans leading-none sm:col-span-1 sm:col-start-1 sm:row-start-2 sm:mt-4"
              >
                <span className="text-rs verdict-rs font-semibold text-grey">Rs</span>
                <span className={`text-display verdict-amount tnum font-bold ${colorClass}`}>
                  {formatNumber(shownAmount)}
                </span>
              </div>

              <p
                lang={lang}
                className={`col-span-2 row-start-3 mt-3 max-w-[440px] text-ink/75 sm:col-span-1 sm:col-start-1 sm:row-start-3 ${
                  isUr
                    ? "urdu text-right text-[15px] leading-[1.95] sm:text-[16px]"
                    : "text-[15px] leading-[1.5] sm:text-[16.5px]"
                }`}
              >
                {sentence}
              </p>
            </div>

            {/* Units / slab / month strip */}
            <dl className="mt-5 grid grid-cols-[0.8fr_1fr_1.35fr] border-y border-dotted border-ink/20 sm:mt-6">
              <div className="py-3 pr-2 sm:py-3.5 sm:pr-4">
                <dt className="eyebrow">{t.verdict.units}</dt>
                <dd className="tnum mt-1.5 text-[15px] font-semibold leading-none text-ink sm:text-[17px]">
                  {formatNumber(bill.units)}
                </dd>
              </div>
              <div className="border-l border-dotted border-ink/20 py-3 pl-3 pr-2 sm:py-3.5 sm:pl-4">
                <dt className="eyebrow">{t.verdict.slabRate}</dt>
                <dd className="tnum mt-1.5 whitespace-nowrap text-[14.5px] font-semibold leading-none text-ink sm:text-[17px]">
                  Rs {formatRate(bill.slab_rate)}
                  <span className="ml-1 hidden text-[11px] font-normal tracking-normal text-grey sm:inline">
                    {t.verdict.perUnit}
                  </span>
                </dd>
              </div>
              <div className="border-l border-dotted border-ink/20 py-3 pl-3 sm:py-3.5 sm:pl-4">
                <dt className="eyebrow">{t.verdict.billMonth}</dt>
                <dd
                  dir="auto"
                  className={`mt-1.5 font-semibold leading-tight text-ink ${
                    monthIsUrdu
                      ? "font-urdu text-[14px] leading-[1.8]"
                      : "text-[14.5px] sm:text-[17px]"
                  }`}
                >
                  {bill.bill_month}
                </dd>
              </div>
            </dl>

            {/* Before / after: what the bill says vs what it should be */}
            <div className="mt-4 sm:mt-5">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <p className="eyebrow">{t.verdict.billTotal}</p>
                  <p
                    dir="ltr"
                    className="tnum mt-1 text-[15px] font-semibold leading-none text-ink sm:text-[17px]"
                  >
                    {formatRs(billTotal)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="eyebrow">{t.verdict.correctTotal}</p>
                  <p
                    dir="ltr"
                    className={`tnum mt-1 text-[15px] font-semibold leading-none sm:text-[17px] ${
                      overcharged ? "text-green" : "text-ink"
                    }`}
                  >
                    {formatRs(audit.correctTotal)}
                  </p>
                </div>
              </div>
              <div
                dir="ltr"
                className="mt-3 h-[7px] w-full overflow-hidden bg-ink/10"
                aria-hidden="true"
              >
                <div className={`flex h-full w-full ${shouldDrop ? "verdict-bar" : "fade-150"}`}>
                  <span className="h-full bg-green" style={{ width: `${correctShare}%` }} />
                  {overcharged ? <span className="h-full flex-1 bg-red" /> : null}
                </div>
              </div>
            </div>
          </div>

          {/* Bill photo + rule rows */}
          <div className="border-t border-dotted border-ink/20 px-5 py-5 sm:px-8 sm:py-6 lg:px-10 lg:py-7">
            <div className="grid gap-5 lg:grid-cols-[236px_minmax(0,1fr)] lg:gap-9">
              <aside className="flex flex-col items-center lg:items-start">
                {photoUrl ? (
                  <figure className="w-[154px] sm:w-[188px] lg:w-[232px]">
                    <div
                      ref={photoRef}
                      className="relative bg-white p-1.5 shadow-paper ring-1 ring-ink/10"
                    >
                      <div className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photoUrl}
                          alt={t.verdict.photoAlt}
                          className="block h-auto w-full select-none"
                        />
                        {highlight ? (
                          <span
                            key={activeRule}
                            aria-hidden="true"
                            className="bill-circle"
                            style={{
                              left: `${highlight.x - highlight.w / 2}%`,
                              top: `${highlight.y - highlight.h / 2}%`,
                              width: `${highlight.w}%`,
                              height: `${highlight.h}%`,
                            }}
                          />
                        ) : null}
                      </div>
                    </div>
                    <figcaption className="mt-3 text-center text-[10.5px] leading-4 text-grey lg:text-left">
                      <span className="eyebrow mr-1.5">
                        {t.verdict.photoCaption}
                      </span>
                      {t.verdict.highlightNote}
                    </figcaption>
                  </figure>
                ) : (
                  <div className="flex w-[154px] flex-col items-center justify-center border border-dashed border-ink/20 bg-paper/60 px-4 py-9 text-center text-grey sm:w-[188px] lg:w-[232px]">
                    <span className="font-urdu text-lg leading-[1.9]">بل</span>
                    <span className="mt-1 text-[10px] uppercase tracking-[0.16em]">
                      {t.verdict.photoCaption}
                    </span>
                  </div>
                )}
              </aside>

              <div className="min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="eyebrow">
                      {t.verdict.rulesTitle}
                    </h2>
                    <p
                      lang={lang}
                      className={`mt-1 text-[12px] text-grey ${
                        isUr ? "font-urdu text-[12.5px] leading-[1.85]" : "leading-[1.45]"
                      }`}
                    >
                      {t.verdict.rulesHint}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleSound}
                    aria-pressed={soundOn}
                    aria-label={soundOn ? t.common.soundOff : t.common.soundOn}
                    title={soundOn ? t.common.soundOff : t.common.soundOn}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border transition-colors duration-150 ${
                      soundOn
                        ? "border-ink bg-ink text-paper"
                        : "border-ink/20 bg-paper/70 text-ink/55 hover:border-ink/45 hover:text-ink"
                    }`}
                  >
                    <SpeakerIcon on={soundOn} />
                  </button>
                </div>

                <div className="mt-3 border-y border-dotted border-ink/20">
                  {orderedRules.map(({ rule, index }, position) => (
                    <RuleRow
                      key={index}
                      index={index}
                      rule={rule}
                      title={t.verdict.rules[index]}
                      lang={lang}
                      labels={{
                        bill: t.verdict.bill,
                        correct: t.verdict.correct,
                        difference: t.verdict.difference,
                      }}
                      active={activeRule === index}
                      onSelect={() => selectRule(index)}
                      revealDelayMs={
                        shouldDrop
                          ? RULE_REVEAL_BASE_MS + position * RULE_REVEAL_STEP_MS
                          : undefined
                      }
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </BillSheet>

        <div className="mt-5 flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:justify-center">
          {overcharged ? (
            <button type="button" onClick={onComplaint} className="btn btn-red px-6">
              <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
                {t.verdict.complaint}
              </span>
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-4 w-4">
                <path
                  d="M3 14.5V16h12.2M13.2 4l2.8 2.8-7.8 7.8-3.4.6.6-3.4L13.2 4Z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : null}
          <button
            type="button"
            onClick={onReset}
            className={`btn ${overcharged ? "btn-secondary" : "btn-primary"} px-6`}
          >
            <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
              {t.verdict.another}
            </span>
          </button>
        </div>

        <p
          lang={lang}
          className={`mt-4 text-center text-[11.5px] text-grey ${
            isUr ? "font-urdu text-[12px] leading-[1.9]" : "leading-5"
          }`}
        >
          {t.verdict.footer}
        </p>
      </div>

      <audio ref={audioRef} src="/stamp.mp3" preload="auto" />
    </section>
  );
}
