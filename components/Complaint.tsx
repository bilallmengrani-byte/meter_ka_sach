"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import BillSheet from "@/components/BillSheet";
import type { AuditResult } from "@/lib/audit";
import {
  CONSUMER_STORAGE_KEY,
  ELECTRICITY_COMPANIES,
  EMPTY_CONSUMER_DETAILS,
  buildComplaint,
  type ConsumerDetails,
} from "@/lib/complaint";
import { formatRs } from "@/lib/format";
import { fill, type Dictionary, type Lang } from "@/lib/i18n";
import type { BillDocument } from "@/lib/schema";
import { buildShareCardBlob } from "@/lib/shareCard";

type Props = {
  lang: Lang;
  t: Dictionary;
  bill: BillDocument;
  audit: AuditResult;
  onReset: () => void;
};

type Notice = "copied" | "copyFailed" | "cardDone" | "cardFailed" | null;

const inputClass =
  "mt-1.5 block min-h-[44px] w-full rounded-[3px] border border-ink/15 bg-white/50 px-3 text-[14px] font-medium text-ink outline-none transition-colors duration-150 placeholder:text-ink/45 focus:border-ink/55 focus:bg-white";

function loadConsumerDetails(): ConsumerDetails {
  try {
    const raw = window.localStorage.getItem(CONSUMER_STORAGE_KEY);
    if (!raw) return EMPTY_CONSUMER_DETAILS;
    const parsed = JSON.parse(raw) as Partial<ConsumerDetails>;
    return {
      name: typeof parsed.name === "string" ? parsed.name : "",
      reference: typeof parsed.reference === "string" ? parsed.reference : "",
      company: typeof parsed.company === "string" ? parsed.company : "",
    };
  } catch {
    return EMPTY_CONSUMER_DETAILS;
  }
}

function MailIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-[17px] w-[17px]">
      <rect x="2.8" y="4.5" width="14.4" height="11" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
      <path d="m3.4 5.4 6.6 5.2 6.6-5.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the older selection method.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    area.style.top = "0";
    document.body.appendChild(area);
    area.focus();
    area.select();
    area.setSelectionRange(0, area.value.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-[18px] w-[18px]">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.98L2 22l5.15-1.5A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.06.9.9-2.98-.2-.31a8.2 8.2 0 1 1 6.84 3.71Zm4.6-6.14c-.25-.13-1.48-.73-1.71-.81-.23-.09-.4-.13-.56.12-.17.25-.65.81-.8.98-.14.16-.29.18-.54.06-.25-.13-1.06-.39-2.02-1.25-.75-.67-1.25-1.5-1.4-1.75-.14-.25-.01-.39.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.31-.02-.43-.06-.13-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.06 0 1.22.89 2.4 1.01 2.56.12.17 1.72 2.63 4.17 3.69.58.25 1.04.4 1.4.51.59.19 1.12.16 1.55.1.47-.07 1.48-.6 1.69-1.19.21-.58.21-1.08.15-1.19-.06-.1-.23-.17-.48-.3Z" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-[17px] w-[17px]">
      <rect x="7.2" y="7.2" width="9" height="9.4" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12.8 7V4.8c0-.7-.5-1.2-1.2-1.2H4.8c-.7 0-1.2.5-1.2 1.2v7c0 .7.5 1.2 1.2 1.2h2.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function TickIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-[17px] w-[17px]">
      <path d="m4 10.5 4 4 8-9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-[17px] w-[17px]">
      <path d="M10 3v9.5m0 0 3.5-3.5M10 12.5 6.5 9M4 15.8h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Complaint({ lang, t, bill, audit, onReset }: Props) {
  const isUr = lang === "ur";
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [details, setDetails] = useState<ConsumerDetails>(loadConsumerDetails);
  const noticeTimer = useRef<number | null>(null);

  const text = useMemo(
    () => buildComplaint({ bill, audit, lang, details }),
    [bill, audit, lang, details],
  );
  const waHref = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const mailtoHref = `mailto:?subject=${encodeURIComponent(
    fill(t.complaint.emailSubject, { meter: bill.meter_no }),
  )}&body=${encodeURIComponent(text)}`;

  useEffect(() => {
    try {
      window.localStorage.setItem(CONSUMER_STORAGE_KEY, JSON.stringify(details));
    } catch {
      // Private browsing can block storage. The details still apply here.
    }
  }, [details]);

  useEffect(() => {
    return () => {
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  function setDetail(field: keyof ConsumerDetails, value: string) {
    setDetails((current) => ({ ...current, [field]: value }));
  }

  function showNotice(next: Notice, ms = 2600) {
    setNotice(next);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => {
      setNotice(null);
      setCopied(false);
    }, ms);
  }

  async function handleCopy() {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      showNotice("copied", 2000);
    } else {
      setCopied(false);
      showNotice("copyFailed", 3200);
    }
  }

  async function handleDownload() {
    if (cardBusy) return;
    setCardBusy(true);
    setNotice(null);
    try {
      const blob = await buildShareCardBlob({ bill, audit, lang, t });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "meter-ka-sach-share-card.png";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showNotice("cardDone", 2600);
    } catch {
      showNotice("cardFailed", 3200);
    } finally {
      setCardBusy(false);
    }
  }

  const noticeText =
    notice === "copied"
      ? t.complaint.copied
      : notice === "copyFailed"
        ? t.complaint.copyFailed
        : notice === "cardDone"
          ? t.complaint.cardDone
          : notice === "cardFailed"
            ? t.complaint.cardFailed
            : "";
  const noticeFailed = notice === "copyFailed" || notice === "cardFailed";

  return (
    <section className="fade-150 w-full flex-1 py-5 sm:py-8 lg:py-9">
      <div className="mx-auto w-full max-w-[700px] lg:max-w-[920px]">
        <BillSheet>
          <div className="px-5 pt-5 sm:px-8 sm:pt-7 lg:px-10 lg:pt-8">
            <p className="eyebrow flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-[6px] w-[6px] bg-red" />
              {t.complaint.kicker}
            </p>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <h1 lang={lang} className={isUr ? "page-title-ur" : "page-title"}>
                {t.complaint.title}
              </h1>
              <p className="tnum pb-1 text-[14px] font-semibold text-red">
                {formatRs(audit.overcharge)}
              </p>
            </div>
            <p
              lang={lang}
              className={`mt-1 text-[12.5px] text-grey ${
                isUr ? "urdu text-right text-[13px] leading-[1.9]" : "leading-5"
              }`}
            >
              {t.complaint.hint}
            </p>
          </div>

          <div className="mt-4 border-t border-dotted border-ink/20 px-5 py-5 sm:px-8 sm:py-7 lg:px-10 lg:py-8">
            <div className="mb-5 border-b border-dotted border-ink/20 pb-5">
              <p className="eyebrow flex items-center gap-2">
                {t.complaint.detailsTitle}
              </p>
              <p
                lang={lang}
                className={`mt-1 text-[11.5px] text-grey ${
                  isUr ? "font-urdu text-[12px] leading-[1.85]" : "leading-[1.45]"
                }`}
              >
                {t.complaint.detailsHint}
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="mks-consumer-name"
                    lang={lang}
                    className={
                      isUr
                        ? "block font-urdu text-[11.5px] leading-[1.8] text-grey"
                        : "eyebrow block"
                    }
                  >
                    {t.complaint.name}
                  </label>
                  <input
                    id="mks-consumer-name"
                    type="text"
                    dir="auto"
                    autoComplete="name"
                    value={details.name}
                    onChange={(event) => setDetail("name", event.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="mks-consumer-reference"
                    lang={lang}
                    className={
                      isUr
                        ? "block font-urdu text-[11.5px] leading-[1.8] text-grey"
                        : "eyebrow block"
                    }
                  >
                    {t.complaint.reference}
                  </label>
                  <input
                    id="mks-consumer-reference"
                    type="text"
                    dir="auto"
                    value={details.reference}
                    onChange={(event) => setDetail("reference", event.target.value)}
                    className={`${inputClass} tnum`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="mks-consumer-company"
                    lang={lang}
                    className={
                      isUr
                        ? "block font-urdu text-[11.5px] leading-[1.8] text-grey"
                        : "eyebrow block"
                    }
                  >
                    {t.complaint.company}
                  </label>
                  <select
                    id="mks-consumer-company"
                    value={details.company}
                    onChange={(event) => setDetail("company", event.target.value)}
                    className={inputClass}
                  >
                    <option value="">{t.complaint.companyAny}</option>
                    {ELECTRICITY_COMPANIES.map((company) => (
                      <option key={company} value={company}>
                        {company}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div
              className={`relative ${
                isUr ? "border-r-2 border-red/60 pr-4" : "border-l-2 border-red/60 pl-4"
              }`}
            >
              <p
                lang={lang}
                dir={isUr ? "rtl" : "ltr"}
                className={
                  isUr
                    ? "urdu select-text text-right text-[16px] leading-[2.05] text-ink sm:text-[17px] lg:text-[18px]"
                    : "select-text text-[15px] leading-[1.72] text-ink sm:text-[16.5px] lg:text-[17.5px]"
                }
              >
                {text}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-dotted border-ink/20 px-5 py-3 text-[11px] text-grey sm:px-8 lg:px-10">
            <span className="tnum">{bill.meter_no}</span>
            <span aria-hidden="true" className="h-3 w-px bg-ink/15" />
            <span className="tnum">{formatRs(audit.overcharge)}</span>
          </div>
        </BillSheet>

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary px-4"
          >
            <WhatsAppIcon />
            <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
              {t.complaint.whatsapp}
            </span>
          </a>
          <button type="button" onClick={handleCopy} className="btn btn-secondary px-4">
            {copied ? <TickIcon /> : <CopyIcon />}
            <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
              {copied ? t.complaint.copied : t.complaint.copy}
            </span>
          </button>
          <a href={mailtoHref} className="btn btn-secondary px-4 sm:col-span-2 lg:col-span-1">
            <MailIcon />
            <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
              {t.complaint.email}
            </span>
          </a>
          <button
            type="button"
            onClick={handleDownload}
            disabled={cardBusy}
            className="btn btn-secondary px-4 sm:col-span-2 lg:col-span-3"
          >
            <DownloadIcon />
            <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
              {cardBusy ? t.complaint.building : t.complaint.card}
            </span>
          </button>
        </div>

        <p
          role="status"
          aria-live="polite"
          lang={lang}
          className={`mt-3 min-h-[22px] text-center text-[12px] ${
            noticeFailed ? "text-red" : "text-ink/65"
          } ${isUr ? "font-urdu text-[12.5px] leading-[1.9]" : ""}`}
        >
          {noticeText}
        </p>

        <div className="mt-2 flex justify-center">
          <button
            type="button"
            onClick={onReset}
            className="min-h-[44px] px-3 text-[12.5px] font-semibold text-ink underline decoration-ink/30 underline-offset-[5px] transition-colors duration-150 hover:decoration-ink"
          >
            <span lang={lang} className={isUr ? "font-urdu text-[13px] leading-[1.7]" : ""}>
              {t.complaint.another}
            </span>
          </button>
        </div>

        <p
          lang={lang}
          className={`mt-3 text-center text-[11.5px] text-grey ${
            isUr ? "font-urdu text-[12px] leading-[1.9]" : "leading-5"
          }`}
        >
          {t.complaint.footer}
        </p>
      </div>
    </section>
  );
}
