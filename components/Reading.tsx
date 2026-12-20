"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import BillSheet from "@/components/BillSheet";
import { formatNumber, formatRate, formatRs } from "@/lib/format";
import type { Dictionary, Lang } from "@/lib/i18n";
import type { BillDocument, ReadResponse } from "@/lib/schema";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";

type Props = {
  lang: Lang;
  t: Dictionary;
  photoUrl: string;
  outcome: ReadResponse | null;
  prepDone: boolean;
  firstRun: boolean;
  onDone: (outcome: ReadResponse) => void;
};

const STEP_TICK_MS = 240;
const PEEL_FLIGHT_MS = 260;
const PEEL_STAGGER_MS = 120;
const PEEL_BUFFER_MS = 60;

/** Four figures are enough. Positions are fractions of the bill photo. */
const PEEL_SOURCES = [
  { x: 0.72, y: 0.17 },
  { x: 0.9, y: 0.392 },
  { x: 0.895, y: 0.425 },
  { x: 0.84, y: 0.655 },
] as const;

type PeelItem = {
  index: number;
  label: string;
  value: string;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  mx: number;
  my: number;
  angle: number;
  length: number;
  delay: number;
};

type PeelStyle = CSSProperties & Record<`--${string}`, string>;

function StepMark({ done }: { done: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
        done ? "border-red bg-red text-paper" : "border-ink/20 bg-paper/40"
      }`}
    >
      {done ? (
        <svg viewBox="0 0 12 12" fill="none" className="h-[9px] w-[9px]">
          <path
            d="m2.2 6.2 2.3 2.3 5-5.2"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <span className="h-[5px] w-[5px] rounded-full bg-ink/10" />
      )}
    </span>
  );
}

function slotValues(bill: BillDocument | null) {
  if (!bill) return [null, null, null, null] as const;
  return [
    bill.meter_no,
    formatNumber(bill.units),
    `Rs ${formatRate(bill.slab_rate)}`,
    formatRs(bill.total_payable),
  ] as const;
}

export default function Reading({
  lang,
  t,
  photoUrl,
  outcome,
  prepDone,
  firstRun,
  onDone,
}: Props) {
  const isUr = lang === "ur";
  const reduced = usePrefersReducedMotion();
  const [tickCount, setTickCount] = useState(0);
  const [imageReady, setImageReady] = useState(false);
  const [valuesVisible, setValuesVisible] = useState(false);
  const [peelItems, setPeelItems] = useState<PeelItem[]>([]);
  const [peelDone, setPeelDone] = useState(false);

  const finished = useRef(false);
  const peelStarted = useRef(false);
  const peelTimer = useRef<number | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const imageBoxRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<Array<HTMLDivElement | null>>([]);

  const highBill =
    outcome?.ok && outcome.bill.confidence === "high" ? outcome.bill : null;
  const canPeel = firstRun && !reduced;
  const values = slotValues(valuesVisible ? highBill : null);

  const labels = [
    t.reading.meter_no,
    t.reading.units,
    t.reading.slab_rate,
    t.reading.total_payable,
  ];

  // Step 1 ticks when the photo has been prepared on the device.
  useEffect(() => {
    if (!prepDone) return;
    setTickCount((current) => Math.max(current, 1));
  }, [prepDone]);

  // Steps 2 to 4 tick once the reply arrives: reading, validating, checking.
  useEffect(() => {
    if (!outcome) return;
    const stepCount = t.reading.steps.length;
    const timers = Array.from({ length: stepCount - 1 }, (_, offset) =>
      window.setTimeout(() => {
        setTickCount((current) => Math.max(current, offset + 2));
      }, 140 + offset * STEP_TICK_MS),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
    // The step count is always four. Do not restart ticks on a language swap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome]);

  useEffect(() => {
    const image = imgRef.current;
    if (image?.complete && image.naturalWidth > 0) setImageReady(true);
  }, []);

  useEffect(() => {
    return () => {
      if (peelTimer.current !== null) window.clearTimeout(peelTimer.current);
    };
  }, []);

  // The peel: four labels lift off the photo and fly to their slots.
  useEffect(() => {
    if (!highBill) return;

    if (!canPeel) {
      // Second check, or prefers-reduced-motion: values fade in, no flight.
      setValuesVisible(true);
      return;
    }
    if (!imageReady || peelStarted.current) return;

    const imageBox = imageBoxRef.current;
    if (!imageBox) return;
    const imageRect = imageBox.getBoundingClientRect();
    if (imageRect.width < 10 || imageRect.height < 10) return;

    const chipLabel = [
      t.reading.meter_no,
      t.reading.units,
      t.reading.slab_rate,
      t.reading.total_payable,
    ];
    const chipValue = [
      highBill.meter_no,
      formatNumber(highBill.units),
      `Rs ${formatRate(highBill.slab_rate)}`,
      formatRs(highBill.total_payable),
    ];

    const items: PeelItem[] = [];
    for (let index = 0; index < PEEL_SOURCES.length; index += 1) {
      const slot = slotRefs.current[index];
      if (!slot) return;
      const slotRect = slot.getBoundingClientRect();
      const source = PEEL_SOURCES[index];
      const startX = imageRect.left + source.x * imageRect.width;
      const startY = imageRect.top + source.y * imageRect.height;
      const targetX = slotRect.left + slotRect.width / 2;
      const targetY = slotRect.top + slotRect.height / 2;
      const dx = targetX - startX;
      const dy = targetY - startY;
      items.push({
        index,
        label: chipLabel[index],
        value: chipValue[index],
        startX,
        startY,
        dx,
        dy,
        mx: dx * 0.55,
        my: dy * 0.55,
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
        length: Math.hypot(dx, dy),
        delay: index * PEEL_STAGGER_MS,
      });
    }

    peelStarted.current = true;
    setPeelItems(items);

    const total =
      PEEL_STAGGER_MS * (PEEL_SOURCES.length - 1) + PEEL_FLIGHT_MS + PEEL_BUFFER_MS;
    peelTimer.current = window.setTimeout(() => {
      setPeelItems([]);
      setPeelDone(true);
      setValuesVisible(true);
    }, total);

    return () => {
      if (peelTimer.current !== null) {
        window.clearTimeout(peelTimer.current);
        peelTimer.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highBill, canPeel, imageReady]);

  // Leave the reading screen only when ticks, reply and peel are all done.
  useEffect(() => {
    if (tickCount < t.reading.steps.length || !outcome) return;
    if (highBill && canPeel && !peelDone) return;
    if (finished.current) return;
    finished.current = true;
    onDone(outcome);
  }, [
    tickCount,
    outcome,
    highBill,
    canPeel,
    peelDone,
    onDone,
    t.reading.steps.length,
  ]);

  return (
    <section
      className={`w-full flex-1 py-5 sm:py-8 lg:py-10 ${firstRun ? "screen-enter" : "fade-150"}`}
      aria-busy="true"
    >
      <div className="mx-auto w-full max-w-[860px] lg:max-w-[1120px]">
        <BillSheet>
          <div className="px-5 pt-5 sm:px-8 sm:pt-7">
            <p className="eyebrow flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-[6px] w-[6px] bg-red" />
              {t.verdict.kicker}
            </p>
            <h1
              lang={lang}
              className={isUr ? "page-title-ur mt-1" : "page-title mt-2"}
            >
              {t.reading.title}
            </h1>
            <p
              lang={lang}
              className={`mt-1 text-[12.5px] text-grey ${
                isUr ? "urdu text-right text-[13px] leading-[1.9]" : ""
              }`}
            >
              {t.reading.note}
            </p>
          </div>

          <div className="mt-4 border-t border-dotted border-ink/20 px-5 py-5 sm:px-8 sm:py-6">
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(132px,0.8fr)] items-center gap-4 sm:grid-cols-[minmax(0,1fr)_260px] sm:gap-10 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)] lg:gap-14">
          <div className="flex justify-center sm:justify-start">
            <div className="photo-tilt relative w-full max-w-[176px] border border-ink/10 bg-white p-1.5 shadow-paper sm:max-w-[330px] sm:p-2 lg:max-w-[420px]">
              <div ref={imageBoxRef} className="relative overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={imgRef}
                  src={photoUrl}
                  alt={t.verdict.photoAlt}
                  className="block h-auto w-full select-none"
                  draggable={false}
                  onLoad={() => setImageReady(true)}
                  onError={() => setImageReady(true)}
                />
                {!outcome ? <span className="scan-beam" aria-hidden="true" /> : null}
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <p className="eyebrow mb-1 hidden sm:block">
              {t.reading.figures}
            </p>
            <div className="border-t border-dotted border-ink/20">
              {labels.map((label, index) => (
                <div
                  key={index}
                  ref={(node) => {
                    slotRefs.current[index] = node;
                  }}
                  className="relative flex min-h-[46px] items-center justify-between gap-2 border-b border-dotted border-ink/20 py-2 sm:min-h-[54px] sm:py-2.5"
                >
                  <div className="min-w-0">
                    <p
                      dir={isUr ? "rtl" : undefined}
                      className={
                        isUr
                          ? "font-urdu text-[11.5px] leading-[1.75] text-grey"
                          : "eyebrow"
                      }
                    >
                      {label}
                    </p>
                    <p
                      dir="ltr"
                      className={`tnum mt-1 truncate text-[14px] font-semibold leading-none sm:mt-1.5 sm:text-[17px] ${
                        values[index] === null
                          ? "text-ink/45"
                          : firstRun && !reduced
                            ? "value-in"
                            : "fade-150"
                      }`}
                    >
                      {values[index] ?? t.reading.waiting}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`h-[5px] w-[5px] shrink-0 transition-colors duration-150 ${
                      peelStarted.current && !valuesVisible && highBill
                        ? "animate-pulse bg-red"
                        : values[index] === null
                          ? "bg-ink/10"
                          : "bg-red"
                    }`}
                  />
                </div>
              ))}
            </div>
          </div>
            </div>
          </div>

          <div
            className="border-t border-dotted border-ink/20 px-5 py-4 sm:px-8 sm:py-5"
            role="status"
            aria-live="polite"
          >
          <ul className="grid grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {t.reading.steps.map((step, index) => {
              const done = tickCount > index;
              return (
                <li key={index} className="flex items-center gap-2.5">
                  <StepMark done={done} />
                  <span
                    lang={lang}
                    className={`transition-opacity duration-150 ${
                      done ? "opacity-100" : "opacity-45"
                    } ${
                      isUr
                        ? "font-urdu text-[13px] leading-[1.8] text-ink"
                        : "text-[12.5px] leading-[1.35] text-ink sm:text-[13px]"
                    }`}
                  >
                    {step}
                  </span>
                </li>
              );
            })}
            </ul>
          </div>
        </BillSheet>
      </div>

      {peelItems.length > 0
        ? createPortal(
            <div className="peel-layer" aria-hidden="true">
              {peelItems.map((item) => (
                <span
                  key={`line-${item.index}`}
                  className="peel-line"
                  style={
                    {
                      "--sx": `${item.startX}px`,
                      "--sy": `${item.startY}px`,
                      "--len": `${item.length}px`,
                      "--angle": `${item.angle}deg`,
                      "--delay": `${item.delay}ms`,
                    } as PeelStyle
                  }
                />
              ))}
              {peelItems.map((item) => (
                <span
                  key={`chip-${item.index}`}
                  className="peel-chip"
                  style={
                    {
                      "--sx": `${item.startX}px`,
                      "--sy": `${item.startY}px`,
                      "--dx": `${item.dx}px`,
                      "--dy": `${item.dy}px`,
                      "--mx": `${item.mx}px`,
                      "--my": `${item.my}px`,
                      "--delay": `${item.delay}ms`,
                    } as PeelStyle
                  }
                >
                  <span
                    lang={lang}
                    className={
                      isUr
                        ? "font-urdu text-[10.5px] leading-[1.6] text-ink/65"
                        : "text-[8.5px] font-bold uppercase tracking-[0.12em] text-ink/70"
                    }
                  >
                    {item.label}
                  </span>
                  <span className="tnum font-sans text-[11px] font-semibold leading-none text-ink sm:text-[12px]">
                    {item.value}
                  </span>
                </span>
              ))}
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
