"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import BillSheet from "@/components/BillSheet";
import type { Dictionary, Lang } from "@/lib/i18n";

type Props = {
  lang: Lang;
  t: Dictionary;
  onFile: (file: File) => void;
  onFinish: () => void;
};

const INTRO_KEY = "mks-intro-seen";
const TAGLINE = "بل کی جانچ، سچ کے ساتھ";
const BUTTONS_READY_MS = 900;
const AUTO_LEAVE_MS = 1450;
const FADE_MS = 160;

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
 * The opening title card: ink navy, a red line, the bill sheet landing,
 * the wordmark wipe and two camera buttons. CSS keyframes do the motion.
 * Tap anywhere to skip. Later visits in the same tab only fade in 150ms.
 */
export default function Opening({ lang, t, onFile, onFinish }: Props) {
  const isUr = lang === "ur";
  const [leaving, setLeaving] = useState(false);
  const [quick, setQuick] = useState(false);
  const [buttonsReady, setButtonsReady] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);
  const finished = useRef(false);
  const leavingRef = useRef(false);
  const pickerOpen = useRef(false);

  const endNow = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    try {
      window.sessionStorage.setItem(INTRO_KEY, "1");
    } catch {
      // Private browsing can block storage. The intro still works once.
    }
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

  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(INTRO_KEY) === "1";
    } catch {
      // Treat storage errors as a first visit.
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      endNow();
      return clearTimers;
    }

    if (seen) {
      // Later visits in this tab: show the finished card and fade it out.
      leavingRef.current = true;
      setQuick(true);
      setLeaving(true);
      const timer = window.setTimeout(endNow, FADE_MS + 10);
      timers.current.push(timer);
      return clearTimers;
    }

    const readyTimer = window.setTimeout(() => setButtonsReady(true), BUTTONS_READY_MS);
    const leaveTimer = window.setTimeout(() => {
      if (!pickerOpen.current) leave();
    }, AUTO_LEAVE_MS);
    timers.current.push(readyTimer, leaveTimer);
    return clearTimers;
    // The intro runs once on mount. Do not restart it on a language change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endNow, leave]);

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
      className={`intro ${quick ? "intro-quick" : ""} ${leaving ? "intro-leave" : ""}`}
      onClick={leave}
      role="presentation"
    >
      <div className="intro-inner">
        <span className="intro-line" aria-hidden="true" />

        <div className="intro-wordmark">
          <div className="intro-wordmark-inner">
            <span className="intro-wordmark-text" aria-label={t.common.wordmark}>
              Meter Ka Sach
            </span>
            <span className="intro-wordmark-dot" aria-hidden="true" />
          </div>
        </div>
        <p lang="ur" dir="rtl" className="intro-tagline">
          {TAGLINE}
        </p>

        <div className="intro-sheet" aria-hidden="true">
          <BillSheet>
            <div className="p-4">
              <div className="relative aspect-[4/3.5] w-full border border-dashed border-ink/30 bg-paper/35 px-4 py-3.5">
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
                      {[86, 68, 78, 54].map((width, index) => (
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

                  <div>
                    <div className="flex items-center justify-between gap-3 border-t border-dotted border-ink/20 pt-2.5">
                      <div className="h-[4px] w-20 bg-ink/20" />
                      <div className="h-[4px] w-14 bg-red/40" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </BillSheet>
        </div>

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
