"use client";

import { useMemo, useRef, useState } from "react";
import BillSheet from "@/components/BillSheet";
import { parseNumber, toLatinDigits } from "@/lib/format";
import type { Dictionary, Lang } from "@/lib/i18n";
import {
  emptyBillDocument,
  type BillDocument,
  type ReadErrorCode,
} from "@/lib/schema";

type Props = {
  lang: Lang;
  t: Dictionary;
  photoUrl: string | null;
  initialBill: BillDocument | null;
  code: ReadErrorCode;
  onCheck: (bill: BillDocument) => void;
  onRetry: () => void;
};

type Draft = {
  bill_month: string;
  meter_no: string;
  units: string;
  previous_reading: string;
  current_reading: string;
  slab_rate: string;
  energy_charge: string;
  fpa: string;
  fc_surcharge: string;
  gst_amount: string;
  arrears: string;
  total_payable: string;
};

type DraftItem = { id: number; label: string; amount: string };

type NumberKey = Exclude<keyof Draft, "bill_month" | "meter_no">;

const OPTIONAL_NUMBERS: NumberKey[] = ["fpa", "fc_surcharge", "arrears"];
const REQUIRED_NUMBERS: NumberKey[] = [
  "units",
  "previous_reading",
  "current_reading",
  "slab_rate",
  "energy_charge",
  "gst_amount",
  "total_payable",
];
const MONEY_POSITIVE: NumberKey[] = ["units", "slab_rate", "energy_charge", "total_payable"];
// FPA can be a credit, and arrears can be negative on a credit bill.
const ALLOW_NEGATIVE: NumberKey[] = ["fpa", "arrears"];

function makeDraft(initial: BillDocument | null): Draft {
  if (!initial) {
    const empty = emptyBillDocument();
    return {
      bill_month: "",
      meter_no: "",
      units: "",
      previous_reading: "",
      current_reading: "",
      slab_rate: "",
      energy_charge: "",
      fpa: "0",
      fc_surcharge: "0",
      gst_amount: "",
      arrears: "0",
      total_payable: "",
    };
  }
  return {
    bill_month: initial.bill_month,
    meter_no: initial.meter_no,
    units: String(initial.units),
    previous_reading: String(initial.previous_reading),
    current_reading: String(initial.current_reading),
    slab_rate: String(initial.slab_rate),
    energy_charge: String(initial.energy_charge),
    fpa: String(initial.fpa),
    fc_surcharge: String(initial.fc_surcharge),
    gst_amount: String(initial.gst_amount),
    arrears: String(initial.arrears),
    total_payable: String(initial.total_payable),
  };
}

const inputClass =
  "mt-1.5 block min-h-[44px] w-full rounded-[3px] border border-ink/15 bg-white/50 px-3 text-[14px] font-medium text-ink outline-none transition-colors duration-150 placeholder:text-ink/45 focus:border-ink/55 focus:bg-white";

export default function CouldNotRead({
  lang,
  t,
  photoUrl,
  initialBill,
  code,
  onCheck,
  onRetry,
}: Props) {
  const isUr = lang === "ur";
  const [draft, setDraft] = useState<Draft>(() => makeDraft(initialBill));
  const [items, setItems] = useState<DraftItem[]>(() => {
    const source = initialBill?.line_items ?? [];
    if (source.length > 0) {
      return source.map((item, index) => ({
        id: index,
        label: item.label,
        amount: String(item.amount),
      }));
    }
    return [{ id: 0, label: "", amount: "" }];
  });
  const nextItemId = useRef(items.length + 1);
  const [error, setError] = useState(false);

  const labels = useMemo(
    () => ({
      bill_month: t.error.bill_month,
      meter_no: t.error.meter_no,
      units: t.error.units,
      previous_reading: t.error.previous_reading,
      current_reading: t.error.current_reading,
      slab_rate: t.error.slab_rate,
      energy_charge: t.error.energy_charge,
      fpa: t.error.fpa,
      fc_surcharge: t.error.fc_surcharge,
      gst_amount: t.error.gst_amount,
      arrears: t.error.arrears,
      total_payable: t.error.total_payable,
    }),
    [t],
  );

  function setField(key: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    if (error) setError(false);
  }

  function setItem(id: number, field: "label" | "amount", value: string) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
    if (error) setError(false);
  }

  function addItem() {
    if (items.length >= 40) return;
    setItems((current) => [
      ...current,
      { id: nextItemId.current++, label: "", amount: "" },
    ]);
  }

  function removeItem(id: number) {
    setItems((current) => current.filter((item) => item.id !== id));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const month = draft.bill_month.trim();
    const meter = toLatinDigits(draft.meter_no).trim();
    if (!month || !meter) {
      setError(true);
      return;
    }

    const numbers = {} as Record<NumberKey, number>;
    for (const key of [...REQUIRED_NUMBERS, ...OPTIONAL_NUMBERS]) {
      const raw = draft[key].trim();
      const value = raw === "" && OPTIONAL_NUMBERS.includes(key) ? 0 : parseNumber(raw);
      if (!Number.isFinite(value)) {
        setError(true);
        return;
      }
      if (MONEY_POSITIVE.includes(key) && value <= 0) {
        setError(true);
        return;
      }
      if (value < 0 && !ALLOW_NEGATIVE.includes(key)) {
        setError(true);
        return;
      }
      numbers[key] = value;
    }

    const cleanedItems = items
      .map((item) => ({
        label: item.label.trim(),
        amountRaw: item.amount.trim(),
      }))
      .filter((item) => item.label !== "" || item.amountRaw !== "");
    if (cleanedItems.length === 0 || cleanedItems.length > 40) {
      setError(true);
      return;
    }
    const lineItems: Array<{ label: string; amount: number }> = [];
    for (const item of cleanedItems) {
      const amount = parseNumber(item.amountRaw);
      if (!item.label || !Number.isFinite(amount)) {
        setError(true);
        return;
      }
      lineItems.push({ label: item.label, amount });
    }

    const bill: BillDocument = {
      bill_month: month,
      meter_no: meter,
      units: numbers.units,
      previous_reading: numbers.previous_reading,
      current_reading: numbers.current_reading,
      slab_rate: numbers.slab_rate,
      energy_charge: numbers.energy_charge,
      fpa: numbers.fpa,
      fc_surcharge: numbers.fc_surcharge,
      gst_amount: numbers.gst_amount,
      arrears: numbers.arrears,
      total_payable: numbers.total_payable,
      line_items: lineItems,
      confidence: "high",
    };
    onCheck(bill);
  }

  const fieldLabelClass = isUr
    ? "block font-urdu text-[12px] leading-[1.8] text-grey"
    : "eyebrow block";

  function renderField(key: NumberKey) {
    return (
      <div key={key}>
        <label htmlFor={`mks-${key}`} className={fieldLabelClass}>
          {labels[key]}
        </label>
        <input
          id={`mks-${key}`}
          name={key}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          maxLength={18}
          dir="ltr"
          value={draft[key]}
          onChange={(event) => setField(key, event.target.value)}
          className={`${inputClass} tnum text-left`}
        />
      </div>
    );
  }

  return (
    <section className="fade-150 w-full flex-1 py-5 sm:py-8 lg:py-9">
      <div className="mx-auto w-full max-w-[720px] lg:max-w-[920px]">
        <BillSheet>
          <div className="px-5 pt-5 sm:px-8 sm:pt-7 lg:px-10 lg:pt-8">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="eyebrow flex items-center gap-2">
                  <span aria-hidden="true" className="inline-block h-[6px] w-[6px] bg-red" />
                  {t.error.kicker}
                </p>
                <h1
                  lang={lang}
                  className={isUr ? "page-title-ur mt-1" : "page-title mt-2"}
                >
                  {code === "low_confidence" ? t.error.lowTitle : t.error.title}
                </h1>
                <p
                  lang={lang}
                  className={
                    isUr
                      ? "urdu mt-1 text-right text-[14px] leading-[1.95] text-ink/70 sm:text-[15px]"
                      : "mt-2 max-w-[480px] text-[14.5px] leading-[1.55] text-ink/70 sm:text-[16px]"
                  }
                >
                  {code === "low_confidence" ? t.error.lowBody : t.error.body}
                </p>
              </div>

              {photoUrl ? (
                <figure className="w-[82px] shrink-0 sm:w-[116px]">
                  <div className="rotate-2 border border-ink/10 bg-white p-1 shadow-paper">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoUrl}
                      alt={t.verdict.photoAlt}
                      className="block h-auto w-full select-none"
                    />
                  </div>
                </figure>
              ) : null}
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="mt-4 border-t border-dotted border-ink/20 px-5 py-5 sm:px-8 sm:py-6 lg:px-10 lg:py-7">
              <h2 className="eyebrow">{t.error.readKicker}</h2>
              <p
                lang={lang}
                className={`mt-1 text-[12.5px] text-grey ${
                  isUr ? "font-urdu text-[13px] leading-[1.9]" : "leading-[1.5]"
                }`}
              >
                {t.error.readHint}
              </p>
            {code === "not_configured" ? (
              <p
                lang={lang}
                className={`mt-4 border-l-2 border-red bg-red/[0.045] py-2 pl-3 pr-3 text-[12.5px] leading-[1.55] text-ink/75 ${
                  isUr ? "urdu text-right text-[13px] leading-[1.9]" : ""
                }`}
              >
                {t.error.notConfigured}
              </p>
            ) : null}

              <div className="mt-4 grid grid-cols-1 gap-x-5 gap-y-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="mks-bill_month" className={fieldLabelClass}>
                  {labels.bill_month}
                </label>
                <input
                  id="mks-bill_month"
                  name="bill_month"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={80}
                  dir="auto"
                  value={draft.bill_month}
                  onChange={(event) => setField("bill_month", event.target.value)}
                  className={`${inputClass} ${
                    isUr || /[\u0600-\u06FF]/.test(draft.bill_month) ? "font-urdu" : ""
                  }`}
                />
              </div>
              <div>
                <label htmlFor="mks-meter_no" className={fieldLabelClass}>
                  {labels.meter_no}
                </label>
                <input
                  id="mks-meter_no"
                  name="meter_no"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={80}
                  dir="ltr"
                  value={draft.meter_no}
                  onChange={(event) => setField("meter_no", event.target.value)}
                  className={`${inputClass} tnum`}
                />
              </div>
              </div>
            </div>

            <div className="border-t border-dotted border-ink/20 px-5 py-4 sm:px-8 sm:py-5">
              <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 sm:grid-cols-4 sm:gap-x-5">
                {(["units", "previous_reading", "current_reading", "slab_rate"] as NumberKey[]).map(renderField)}
              </div>
            </div>

            <div className="border-t border-dotted border-ink/20 px-5 py-4 sm:px-8 sm:py-5">
              <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 sm:grid-cols-4 sm:gap-x-5">
                {(
                  [
                    "energy_charge",
                    "fpa",
                    "fc_surcharge",
                    "gst_amount",
                    "arrears",
                    "total_payable",
                  ] as NumberKey[]
                ).map(renderField)}
              </div>
              <p
                lang={lang}
                className={`mt-3 text-[11.5px] text-grey ${
                  isUr ? "font-urdu text-[12px] leading-[1.9]" : "leading-4"
                }`}
              >
                {t.error.optionalZero}
              </p>
            </div>

            <div className="border-t border-dotted border-ink/20 px-5 py-4 sm:px-8 sm:py-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="eyebrow">
                  {t.error.lineItems}
                </h3>
                <button
                  type="button"
                  onClick={addItem}
                  disabled={items.length >= 40}
                  className="min-h-[34px] border border-ink/20 px-2.5 text-[11px] font-semibold text-ink transition-colors duration-150 hover:border-ink/55 disabled:opacity-50"
                >
                  + {t.error.addItem}
                </button>
              </div>

              <div className="mt-3 space-y-2">
                {items.map((item, index) => (
                  <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_112px_auto] items-end gap-2">
                    <div>
                      <label
                        htmlFor={`mks-item-label-${item.id}`}
                        className="sr-only"
                      >
                        {t.error.itemLabel}
                      </label>
                      <input
                        id={`mks-item-label-${item.id}`}
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        dir="auto"
                        maxLength={120}
                        placeholder={`${t.error.itemLabel} ${index + 1}`}
                        value={item.label}
                        onChange={(event) => setItem(item.id, "label", event.target.value)}
                        className={`${inputClass} mt-0`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`mks-item-amount-${item.id}`}
                        className="sr-only"
                      >
                        {t.error.itemAmount}
                      </label>
                      <input
                        id={`mks-item-amount-${item.id}`}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        dir="ltr"
                        maxLength={18}
                        placeholder="0"
                        value={item.amount}
                        onChange={(event) => setItem(item.id, "amount", event.target.value)}
                        className={`${inputClass} tnum mt-0 text-right`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label={t.error.removeItem}
                      title={t.error.removeItem}
                      className="flex h-[44px] w-[38px] items-center justify-center border border-ink/15 text-ink/60 transition-colors duration-150 hover:border-red/50 hover:text-red"
                    >
                      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="h-4 w-4">
                        <path
                          d="M3 4.5h10M6.2 4.5V3.2h3.6v1.3M4.5 4.5l.6 8.3h5.8l.6-8.3M6.7 7v3.5M9.3 7v3.5"
                          stroke="currentColor"
                          strokeWidth="1.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-dotted border-ink/20 px-5 py-4 sm:px-8 sm:py-5">
              {error ? (
                <p
                  role="alert"
                  lang={lang}
                  className={`mb-4 border-l-2 border-red bg-red/[0.05] px-3 py-2 text-[12.5px] text-red ${
                    isUr ? "urdu text-right text-[13px] leading-[1.9]" : "leading-[1.5]"
                  }`}
                >
                  {t.error.missing}
                </p>
              ) : null}

              <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={onRetry}
                  className="btn btn-secondary flex-1 px-4"
                >
                  <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
                    {t.error.retry}
                  </span>
                </button>
                <button type="submit" className="btn btn-primary flex-1 px-4">
                  <span lang={lang} className={isUr ? "font-urdu text-[15px] leading-[1.7]" : ""}>
                    {t.error.check}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </BillSheet>
      </div>
    </section>
  );
}
