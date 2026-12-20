"use client";

import { useRef, useState } from "react";
import BillSheet from "@/components/BillSheet";
import type { Dictionary, Lang } from "@/lib/i18n";

type Props = {
  lang: Lang;
  t: Dictionary;
  onFile: (file: File) => void;
};

function CameraIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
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
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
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

function LockIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="h-3.5 w-3.5 shrink-0">
      <rect
        x="3.2"
        y="7"
        width="9.6"
        height="6.6"
        rx="1"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path
        d="M5.2 7V5.3a2.8 2.8 0 0 1 5.6 0V7"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export default function Camera({ lang, t, onFile }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [invalid, setInvalid] = useState(false);
  const isUr = lang === "ur";

  function handlePicked(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onFile(file);
  }

  const seedLines = [
    { w: "w-[86%]", bold: true },
    { w: "w-[62%]", bold: false },
    { w: "w-[74%]", bold: false },
    { w: "w-[54%]", bold: false },
  ];

  const actions = (
    <div className="grid grid-cols-2 gap-3">
      <button
        type="button"
        className="btn btn-primary px-3"
        onClick={() => cameraRef.current?.click()}
      >
        <CameraIcon className="h-[19px] w-[19px] shrink-0" />
        <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
          {t.camera.camera}
        </span>
      </button>
      <button
        type="button"
        className="btn btn-secondary px-3"
        onClick={() => galleryRef.current?.click()}
      >
        <GalleryIcon className="h-[19px] w-[19px] shrink-0" />
        <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
          {t.camera.gallery}
        </span>
      </button>
    </div>
  );

  const privacy = (
    <p
      lang={lang}
      className={`mt-4 flex items-center justify-center gap-2 text-center text-[12.5px] text-grey lg:justify-start lg:text-left ${
        isUr ? "font-urdu text-[13px] leading-[1.9]" : "leading-5"
      }`}
    >
      <LockIcon />
      <span>{t.camera.privacy}</span>
    </p>
  );

  const invalidNote = invalid ? (
    <p
      role="alert"
      lang={lang}
      className={`mt-1 text-center text-[12px] text-red lg:text-left ${
        isUr ? "font-urdu leading-[1.9]" : ""
      }`}
    >
      {t.camera.invalidImage}
    </p>
  ) : null;

  return (
    <section className="flex w-full flex-1 flex-col items-center justify-center py-5 sm:py-8">
      <div className="w-full max-w-[430px] lg:max-w-[1040px]">
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-center lg:gap-16">
          <div className="hidden lg:block">
            <p className="eyebrow flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-[6px] w-[6px] bg-red" />
              {t.common.wordmark}
            </p>
            <h1
              lang={lang}
              className={isUr ? "hero-title-ur mt-2" : "hero-title mt-3"}
            >
              {t.camera.title}
            </h1>
            <p
              lang={lang}
              className={`mt-4 max-w-[420px] text-[17px] text-ink/65 ${
                isUr ? "urdu text-right text-[18px] leading-[1.95]" : "leading-[1.5]"
              }`}
            >
              {t.common.tagline}
            </p>
            <div className="mt-8 max-w-[360px]">{actions}</div>
            {privacy}
            {invalidNote}
          </div>

          <BillSheet>
            <div className="p-4 sm:p-6">
              <div className="relative aspect-[4/4.55] w-full border border-dashed border-ink/30 bg-paper/35 px-4 py-4 sm:px-5 sm:py-5">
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
                <div aria-hidden="true">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <p className="eyebrow">{t.camera.frameKicker}</p>
                      <div className="mt-3 h-[5px] w-[58%] bg-ink/15" />
                      <div className="mt-1.5 h-[3px] w-[36%] bg-ink/10" />
                    </div>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-ink/10">
                      <div className="h-4 w-4 border border-ink/15" />
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    {seedLines.map((line, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between gap-3"
                      >
                        <div
                          className={`h-[3px] ${line.w} ${
                            line.bold ? "bg-ink/15" : "bg-ink/10"
                          }`}
                        />
                        <div className="h-[3px] w-8 bg-ink/10" />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col items-center text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/20 bg-paper text-ink">
                    <CameraIcon className="h-6 w-6" />
                  </span>
                  <h1
                    lang={lang}
                    className={
                      (isUr
                        ? "urdu mt-2 max-w-[250px] text-[26px] font-bold text-ink sm:text-[30px]"
                        : "mt-3 max-w-[250px] text-[28px] font-bold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[30px]") +
                      " lg:hidden"
                    }
                  >
                    {t.camera.title}
                  </h1>
                </div>

                <div aria-hidden="true">
                  <div className="flex items-center justify-between gap-3 border-t border-ink/15 pt-2.5">
                    <div className="h-[4px] w-20 bg-ink/20" />
                    <div className="h-[4px] w-14 bg-red/35" />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <div className="h-[3px] w-28 bg-ink/10" />
                    <div className="h-[3px] w-10 bg-ink/10" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-dotted border-ink/25 px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5 lg:hidden">
            {actions}
            {privacy}
            {invalidNote}
          </div>
        </BillSheet>
        </div>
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
    </section>
  );
}
