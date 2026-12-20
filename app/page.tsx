"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Camera from "@/components/Camera";
import Complaint from "@/components/Complaint";
import CouldNotRead from "@/components/CouldNotRead";
import History from "@/components/History";
import LanguageToggle from "@/components/LanguageToggle";
import Opening from "@/components/Opening";
import Reading from "@/components/Reading";
import Verdict from "@/components/Verdict";
import { auditBill, type AuditResult } from "@/lib/audit";
import {
  addHistoryEntry,
  clearHistory,
  loadHistory,
  type HistoryEntry,
} from "@/lib/history";
import { prepareImageForUpload } from "@/lib/image";
import {
  DEFAULT_LANG,
  LANG_STORAGE_KEY,
  dictionaries,
  type Lang,
} from "@/lib/i18n";
import type { BillDocument, ReadResponse } from "@/lib/schema";

type Stage = "camera" | "reading" | "verdict" | "complaint" | "error";

type ErrorInfo = {
  bill: BillDocument | null;
  code: "low_confidence" | "unreadable" | "not_configured" | "bad_request" | "server_error";
};

function isReadResponse(value: unknown): value is ReadResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { ok?: unknown; bill?: unknown; code?: unknown };
  if (candidate.ok === true) {
    return Boolean(candidate.bill && typeof candidate.bill === "object");
  }
  if (candidate.ok === false) {
    return typeof candidate.code === "string";
  }
  return false;
}

export default function Home() {
  const [lang, setLang] = useState<Lang>(DEFAULT_LANG);
  const [stage, setStage] = useState<Stage>("camera");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [readOutcome, setReadOutcome] = useState<ReadResponse | null>(null);
  const [prepDone, setPrepDone] = useState(false);
  const [bill, setBill] = useState<BillDocument | null>(null);
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [errorInfo, setErrorInfo] = useState<ErrorInfo>({
    bill: null,
    code: "unreadable",
  });
  const [firstRun, setFirstRun] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const t = dictionaries[lang];
  const previewUrlRef = useRef<string | null>(null);
  const runRef = useRef(0);
  const checkCountRef = useRef(0);

  // Language: default Urdu, remembered in this browser.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === "ur" || saved === "en") setLang(saved);
    } catch {
      // Private browsing can block storage. The default stays Urdu.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [stage]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const changeLang = useCallback((next: Lang) => {
    setLang(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // The choice still applies for this visit.
    }
  }, []);

  const finishIntro = useCallback(() => {
    setShowIntro(false);
  }, []);

  const resetToCamera = useCallback(() => {
    runRef.current += 1;
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPhotoUrl(null);
    setReadOutcome(null);
    setPrepDone(false);
    setBill(null);
    setAudit(null);
    setStage("camera");
  }, []);

  const handleFile = useCallback((file: File) => {
    const runId = runRef.current + 1;
    runRef.current = runId;

    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setPhotoUrl(url);
    setReadOutcome(null);
    setPrepDone(false);
    setBill(null);
    setAudit(null);

    checkCountRef.current += 1;
    setFirstRun(checkCountRef.current === 1);
    setStage("reading");

    void (async () => {
      let outcome: ReadResponse;
      try {
        const image = await prepareImageForUpload(file);
        if (runRef.current === runId) setPrepDone(true);
        const response = await fetch("/api/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image }),
          cache: "no-store",
        });
        const data: unknown = await response.json().catch(() => null);
        if (isReadResponse(data)) {
          outcome = data;
        } else {
          outcome = {
            ok: false,
            code: response.status === 503 ? "not_configured" : "unreadable",
            bill: null,
          };
        }
      } catch {
        if (runRef.current === runId) setPrepDone(true);
        outcome = { ok: false, code: "unreadable", bill: null };
      }
      if (runRef.current !== runId) return;
      setReadOutcome(outcome);
    })();
  }, []);

  const recordHistory = useCallback((checked: BillDocument) => {
    setHistory((current) => addHistoryEntry(checked, current));
  }, []);

  const handleReadingDone = useCallback(
    (outcome: ReadResponse) => {
      if (outcome.ok && outcome.bill.confidence === "high") {
        const result = auditBill(outcome.bill);
        setBill(outcome.bill);
        setAudit(result);
        recordHistory(outcome.bill);
        setStage("verdict");
        return;
      }
      setErrorInfo({
        bill: outcome.bill,
        code: outcome.ok ? "low_confidence" : outcome.code,
      });
      setStage("error");
    },
    [recordHistory],
  );

  const handleManualCheck = useCallback(
    (corrected: BillDocument) => {
      const result = auditBill(corrected);
      setBill(corrected);
      setAudit(result);
      recordHistory(corrected);
      setStage("verdict");
    },
    [recordHistory],
  );

  const handleOpenHistory = useCallback((entry: HistoryEntry) => {
    runRef.current += 1;
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPhotoUrl(null);
    setReadOutcome(null);
    setPrepDone(false);
    setBill(entry.bill);
    setAudit(auditBill(entry.bill));
    setFirstRun(false);
    setStage("verdict");
  }, []);

  const handleClearHistory = useCallback(() => {
    clearHistory();
    setHistory([]);
  }, []);

  return (
    <main className="desk flex min-h-[100dvh] flex-col">
      {showIntro ? (
        <Opening lang={lang} t={t} onFile={handleFile} onFinish={finishIntro} />
      ) : null}
      <div className="relative z-10 mx-auto flex w-full max-w-[1120px] flex-1 flex-col px-4 pb-12 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pt-8">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-2" aria-label={t.common.wordmark}>
            <span className="text-[19px] font-bold leading-none tracking-[-0.03em] text-ink">
              Meter Ka Sach
            </span>
            <span
              aria-hidden="true"
              className="inline-block h-[5px] w-[5px] translate-y-[-2px] bg-red"
            />
          </div>
          <LanguageToggle lang={lang} t={t} onChange={changeLang} />
        </header>

        {stage === "camera" ? (
          <Camera lang={lang} t={t} onFile={handleFile} />
        ) : null}

        {stage === "camera" && history.length > 0 ? (
          <History
            lang={lang}
            t={t}
            entries={history}
            onOpen={handleOpenHistory}
            onClear={handleClearHistory}
          />
        ) : null}

        {stage === "reading" && photoUrl ? (
          <Reading
            lang={lang}
            t={t}
            photoUrl={photoUrl}
            outcome={readOutcome}
            prepDone={prepDone}
            firstRun={firstRun}
            onDone={handleReadingDone}
          />
        ) : null}

        {stage === "verdict" && bill && audit ? (
          <Verdict
            lang={lang}
            t={t}
            bill={bill}
            audit={audit}
            photoUrl={photoUrl}
            firstRun={firstRun}
            soundOn={soundOn}
            onToggleSound={() => setSoundOn((value) => !value)}
            onComplaint={() => setStage("complaint")}
            onReset={resetToCamera}
          />
        ) : null}

        {stage === "error" ? (
          <CouldNotRead
            key={`${runRef.current}-${errorInfo.code}`}
            lang={lang}
            t={t}
            photoUrl={photoUrl}
            initialBill={errorInfo.bill}
            code={errorInfo.code}
            onCheck={handleManualCheck}
            onRetry={resetToCamera}
          />
        ) : null}

        {stage === "complaint" && bill && audit ? (
          <Complaint
            lang={lang}
            t={t}
            bill={bill}
            audit={audit}
            onReset={resetToCamera}
          />
        ) : null}
      </div>
    </main>
  );
}
