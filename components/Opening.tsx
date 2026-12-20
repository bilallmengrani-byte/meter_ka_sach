"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import BillSheet from "@/components/BillSheet";
import Stamp from "@/components/Stamp";
import { formatNumber } from "@/lib/format";
import type { Dictionary, Lang } from "@/lib/i18n";

type Props = {
  lang: Lang;
  t: Dictionary;
  onFile: (file: File) => void;
  onFinish: () => void;
};

const BUTTONS_READY_MS = 2400;
const AUTO_LEAVE_MS = 4200;
const REDUCED_LEAVE_MS = 3000;
const FADE_MS = 160;

/** The sample overcharge the opening title card reveals. Decoration only. */
const PREVIEW_OVERCHARGE = 1840;
const PREVIEW_TOTAL = 15143;
const COUNT_DELAY_MS = 1150;
const COUNT_DURATION_MS = 600;

function CameraIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <path
        d="M4.5 10.5h5l1.7-2.6h9.6l1.7 2.6h5v14.2h-23V10.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="17.4" r="4.3" stroke="currentColor" strokeWidth="1.7" />
      <path d="M24 13.5h1.2" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

function GalleryIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <rect
        x="5"
        y="6"
        width="22"
        height="20"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <circle cx="11.5" cy="12.5" r="2" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="m7.5 23 6-6 4.2 4 3.2-3 3.6 4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The opening title card, "the overcharge reveal": the bill sheet lands, a
 * red pen circles the printed total, the overcharge counts up, the stamp
 * slams and the card shakes, then the wordmark wipes in and the camera
 * buttons rise. CSS keyframes do the motion; the count runs in JS.
 * Tap anywhere to skip. The sequence plays on every fresh page load and
 * starts only once the tab is visible with fonts ready. With reduced
 * motion the same card appears calm (150ms fades) instead of being skipped.
 */
export default function Opening({ lang, t, onFile, onFinish }: Props) {
  const isUr = lang === "ur";
  const [leaving, setLeaving] = useState(false);
  const [started, setStarted] = useState(false);
  const [buttonsReady, setButtonsReady] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [count, setCount] = useState(0);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);
  const finished = useRef(false);
  const leavingRef = useRef(false);
  const pickerOpen = useRef(false);

  const endNow = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onFinish();
  }, [onFinish]);

  const leave = useCallback(() => {
    if (leavingRef.current || finished.current) return;
    leavingRef.current = true;
    setLeaving(true);
    const timer = window.setTimeout(endNow, FADE_MS);
    timers.current.push(timer);
  }, [endNow]);

  function clearTimers() {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  }

  // Start the sequence only when the tab is visible and the fonts are
  // ready, so loading in a background tab never eats the opening.
  useEffect(() => {
    let alive = true;
    const begin = () => {
      if (alive) setStarted(true);
    };
    const whenVisible = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", whenVisible);
      document.fonts.ready.then(begin, begin);
    };
    if (document.visibilityState === "visible") {
      whenVisible();
    } else {
      document.addEventListener("visibilitychange", whenVisible);
    }
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, []);

  useEffect(() => {
    if (!started) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      setButtonsReady(true);
    } else {
      const readyTimer = window.setTimeout(() => setButtonsReady(true), BUTTONS_READY_MS);
      timers.current.push(readyTimer);
    }

    const leaveTimer = window.setTimeout(() => {
      if (!pickerOpen.current) leave();
    }, reduced ? REDUCED_LEAVE_MS : AUTO_LEAVE_MS);
    timers.current.push(leaveTimer);
    return clearTimers;
    // The intro runs once per page load. Do not restart it on a language change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, leave]);

  // The count-up digits. Runs once, timed to the CSS sequence.
  useEffect(() => {
    if (!started) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    let frame = 0;
    const startTimer = window.setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / COUNT_DURATION_MS);
        const eased = 1 - Math.pow(1 - progress, 3);
        setCount(Math.round(PREVIEW_OVERCHARGE * eased));
        if (progress < 1) frame = window.requestAnimationFrame(tick);
      };
      frame = window.requestAnimationFrame(tick);
    }, COUNT_DELAY_MS);

    return () => {
      window.clearTimeout(startTimer);
      window.cancelAnimationFrame(frame);
    };
  }, [started]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        leave();
        return;
      }
      const target = event.target;
      if (
        (event.key === "Enter" || event.key === " ") &&
        !(target instanceof HTMLButtonElement)
      ) {
        event.preventDefault();
        leave();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [leave]);

  // The native "cancel" event fires when the file picker closes with no file.
  useEffect(() => {
    const cancel = () => {
      pickerOpen.current = false;
      leave();
    };
    const camera = cameraRef.current;
    const gallery = galleryRef.current;
    camera?.addEventListener("cancel", cancel);
    gallery?.addEventListener("cancel", cancel);
    return () => {
      camera?.removeEventListener("cancel", cancel);
      gallery?.removeEventListener("cancel", cancel);
    };
  }, [leave]);

  function openPicker(which: "camera" | "gallery", event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (!buttonsReady || leavingRef.current) return;
    setInvalid(false);
    pickerOpen.current = true;
    const picker = which === "camera" ? cameraRef.current : galleryRef.current;
    picker?.click();
  }

  function handlePicked(event: React.ChangeEvent<HTMLInputElement>) {
    event.stopPropagation();
    const file = event.target.files?.[0];
    event.target.value = "";
    pickerOpen.current = false;
    if (!file) {
      leave();
      return;
    }
    if (!file.type.startsWith("image/")) {
      setInvalid(true);
      return;
    }
    onFile(file);
    endNow();
  }

  return (
    <div
      className={`intro ${leaving ? "intro-leave" : ""}`}
      onClick={leave}
      role="presentation"
    >
      {started ? (
        <div className="intro-inner">
          <span className="intro-line" aria-hidden="true" />

        <div className="intro-sheet" aria-hidden="true">
          <BillSheet>
            <div className="p-4">
              <div className="intro-frame relative aspect-[4/3.9] w-full border border-dashed border-ink/30 bg-paper/35 px-4 py-3.5">
                <span
                  aria-hidden="true"
                  className="absolute -left-px -top-px h-3.5 w-3.5 border-l-2 border-t-2 border-red"
                />
                <span
                  aria-hidden="true"
                  className="absolute -right-px -top-px h-3.5 w-3.5 border-r-2 border-t-2 border-red"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-px -left-px h-3.5 w-3.5 border-b-2 border-l-2 border-red"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-px -right-px h-3.5 w-3.5 border-b-2 border-r-2 border-red"
                />

                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <p className="eyebrow">{t.camera.frameKicker}</p>
                        <div className="mt-2.5 h-[5px] w-[58%] bg-ink/15" />
                        <div className="mt-1.5 h-[3px] w-[36%] bg-ink/10" />
                      </div>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-ink/10">
                        <div className="h-4 w-4 border border-ink/15" />
                      </div>
                    </div>

                    <div className="mt-4 space-y-2">
                      {[86, 68, 78].map((width, index) => (
                        <div key={index} className="flex items-center justify-between gap-3">
                          <div
                            className={`h-[3px] ${index === 0 ? "bg-ink/15" : "bg-ink/10"}`}
                            style={{ width: `${width}%` }}
                          />
                          <div className="h-[3px] w-8 bg-ink/10" />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-dotted border-ink/20 pt-2.5">
                    <div className="h-[4px] w-16 bg-ink/20" />
                    <span className="tnum text-[13px] font-bold leading-none text-ink sm:text-[15px]">
                      Rs {formatNumber(PREVIEW_TOTAL)}
                    </span>
                  </div>
                </div>

                <svg
                  className="intro-circle"
                  viewBox="0 0 100 36"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <ellipse
                    cx="50"
                    cy="18"
                    rx="47"
                    ry="13"
                    pathLength={1}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>

                <div className="intro-count">
                  <p
                    lang={lang}
                    className={
                      isUr
                        ? "font-urdu text-[13px] leading-[1.9] text-red"
                        : "text-[11px] font-bold uppercase tracking-[0.12em] text-red"
                    }
                  >
                    {t.verdict.overchargedLabel}
                  </p>
                  <p className="intro-count-number tnum">
                    Rs {formatNumber(count)}
                  </p>
                </div>

                <div className="intro-stamp">
                  <div className="intro-stamp-anim">
                    <div className="stamp-rotor">
                      <Stamp
                        overcharged
                        amountLabel={`₨ ${formatNumber(PREVIEW_OVERCHARGE)}`}
                        topText={t.verdict.stampOver}
                        bottomText={t.verdict.stampOverBottom}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </BillSheet>
        </div>

        <div className="intro-copy">
          <div className="intro-wordmark">
            <div className="intro-wordmark-inner">
              <span className="intro-wordmark-text" aria-label={t.common.wordmark}>
                Meter Ka Sach
              </span>
              <span className="intro-wordmark-dot" aria-hidden="true" />
            </div>
          </div>
          <p lang={lang} dir={isUr ? "rtl" : "ltr"} className="intro-tagline">
            {t.common.tagline}
          </p>

          <div className="intro-actions">
            <button
              type="button"
              className={`btn intro-btn intro-btn-primary px-3 ${
                buttonsReady ? "pointer-events-auto" : "pointer-events-none"
              }`}
              onClick={(event) => openPicker("camera", event)}
              tabIndex={buttonsReady ? 0 : -1}
              aria-disabled={!buttonsReady}
            >
              <CameraIcon className="h-[19px] w-[19px] shrink-0" />
              <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
                {t.camera.camera}
              </span>
            </button>
            <button
              type="button"
              className={`btn intro-btn intro-btn-secondary px-3 ${
                buttonsReady ? "pointer-events-auto" : "pointer-events-none"
              }`}
              onClick={(event) => openPicker("gallery", event)}
              tabIndex={buttonsReady ? 0 : -1}
              aria-disabled={!buttonsReady}
            >
              <GalleryIcon className="h-[19px] w-[19px] shrink-0" />
              <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
                {t.camera.gallery}
              </span>
            </button>
          </div>

          {invalid ? (
            <p
              role="alert"
              lang={lang}
              className={`intro-error ${isUr ? "font-urdu leading-[1.9]" : ""}`}
            >
              {t.camera.invalidImage}
            </p>
          ) : null}
        </div>
      </div>
      ) : null}

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePicked}
        tabIndex={-1}
        aria-hidden="true"
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePicked}
        tabIndex={-1}
        aria-hidden="true"
      />
    </div>
  );
}
