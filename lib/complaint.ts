import type { AuditResult } from "./audit";
import { formatNumber, formatRate } from "./format.ts";
import type { Lang } from "./i18n";
import type { BillDocument } from "./schema";

/**
 * Polite, factual complaint text. No threats, no legal claims.
 * Digits stay Latin (1, 2, 3) in both languages.
 */

const RULE_PHRASES: Record<Lang, string[]> = {
  en: [
    "the line items do not add up to the bill total",
    "the energy charge does not match units multiplied by the slab rate",
    "the GST amount does not match 18% of the energy charge",
    "the previous reading plus units does not equal the current reading",
    "the same charge appears more than once in the line items",
    "arrears are included in the total but not listed as a line item",
  ],
  ur: [
    "لائن آئٹمز کا مجموعہ بل کے کل میزان سے مطابقت نہیں رکھتا",
    "توانائی کا چارج یونٹس ضرب سلیب ریٹ کے مطابق نہیں ہے",
    "جی ایس ٹی کی رقم توانائی کے چارج کے 18 فیصد کے مطابق نہیں ہے",
    "پچھلی ریڈنگ اور یونٹس کا مجموعہ موجودہ ریڈنگ کے برابر نہیں ہے",
    "ایک ہی چارج لائن آئٹمز میں ایک سے زیادہ بار درج ہے",
    "بقایا رقم کل میزان میں شامل ہے مگر لائن آئٹم کے طور پر درج نہیں ہے",
  ],
};

export type ConsumerDetails = {
  name: string;
  reference: string;
  company: string;
};

export const EMPTY_CONSUMER_DETAILS: ConsumerDetails = {
  name: "",
  reference: "",
  company: "",
};

export const CONSUMER_STORAGE_KEY = "mks-consumer";

export const ELECTRICITY_COMPANIES = [
  "IESCO",
  "LESCO",
  "K-Electric",
  "GEPCO",
  "FESCO",
  "MEPCO",
  "PESCO",
  "QESCO",
  "HESCO",
  "SEPCO",
  "TESCO",
] as const;

export function joinRulePhrases(phrases: string[], lang: Lang): string {
  if (phrases.length === 0) {
    return lang === "ur"
      ? "بل کے اعداد نوٹیفائیڈ قواعد سے مطابقت نہیں رکھتے"
      : "the figures on the bill do not match the notified rules";
  }
  if (phrases.length === 1) return phrases[0];
  if (lang === "ur") {
    if (phrases.length === 2) return `${phrases[0]} اور ${phrases[1]}`;
    return `${phrases.slice(0, -1).join("، ")}، اور ${phrases[phrases.length - 1]}`;
  }
  if (phrases.length === 2) return `${phrases[0]}, and ${phrases[1]}`;
  return `${phrases.slice(0, -1).join(", ")}, and ${phrases[phrases.length - 1]}`;
}

export function buildComplaint({
  bill,
  audit,
  lang,
  details = EMPTY_CONSUMER_DETAILS,
}: {
  bill: BillDocument;
  audit: AuditResult;
  lang: Lang;
  details?: ConsumerDetails;
}): string {
  const failedIndexes = audit.rules
    .map((rule, index) => (rule.passed ? -1 : index))
    .filter((index) => index >= 0);
  const phrases = failedIndexes.map((index) => RULE_PHRASES[lang][index] ?? RULE_PHRASES[lang][0]);
  const ruleText = joinRulePhrases(phrases, lang);

  const consumerName = details.name.trim();
  const consumerRef = details.reference.trim();
  const company = details.company.trim();

  const values = {
    meter_no: bill.meter_no,
    bill_month: bill.bill_month,
    total: formatNumber(bill.total_payable),
    units: formatNumber(bill.units),
    slab_rate: formatRate(bill.slab_rate),
    correct: formatNumber(audit.correctTotal),
    difference: formatNumber(audit.overcharge),
    rules: ruleText,
  };

  if (lang === "en") {
    const intro = [
      consumerName ? `My name is ${consumerName}.` : "",
      company
        ? `I am a consumer of ${company}.`
        : "I am a consumer of your electricity distribution company.",
      consumerRef ? `My consumer number is ${consumerRef}.` : "",
      `My meter number is ${values.meter_no}.`,
    ]
      .filter(Boolean)
      .join(" ");
    return `${intro} For the bill of ${values.bill_month}, the bill shows Rs ${values.total} against ${values.units} units. By the notified slab of Rs ${values.slab_rate} per unit, the payable amount should be Rs ${values.correct}. The difference is Rs ${values.difference} because ${values.rules}. I request a correction and a revised bill.`;
  }

  const intro = [
    consumerName ? `میرا نام ${consumerName} ہے۔` : "",
    company
      ? `میں ${company} کا صارف ہوں۔`
      : "میں آپ کی بجلی کی تقسیم کار کمپنی کا صارف ہوں۔",
    consumerRef ? `میرا صارف نمبر ${consumerRef} ہے۔` : "",
    `میرا میٹر نمبر ${values.meter_no} ہے۔`,
  ]
    .filter(Boolean)
    .join(" ");
  return `${intro} ${values.bill_month} کے بل میں ${values.units} یونٹس کے مقابلے میں ${values.total} روپے دکھائے گئے ہیں۔ نوٹیفائیڈ سلیب کے مطابق فی یونٹ ${values.slab_rate} روپے ہیں، اس لیے قابل ادائیگی رقم ${values.correct} روپے بنتی ہے۔ فرق ${values.difference} روپے ہے کیونکہ ${values.rules}۔ درخواست ہے کہ تصحیح کر کے نیا بل جاری کیا جائے۔`;
}
