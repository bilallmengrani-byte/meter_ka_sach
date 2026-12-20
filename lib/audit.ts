import type { BillDocument } from "./schema";
import { ruleDetailText } from "./ruleText.ts";

/**
 * Meter Ka Sach audit.
 *
 * The six rules are plain TypeScript and have no AI in them. All money
 * differences are in rupees. Rules use a small tolerance so rounding never
 * becomes an accusation. The one shared gap (items vs total, when unlisted
 * arrears explain it) is counted once in the overcharge total.
 */

export const GST_RATE = 0.18;
export const RUPEES_TOLERANCE = 2;
const READING_TOLERANCE = 0.005;
const PERCENT_TOLERANCE = 0.02;

export const RULE_TEXTS = [
  "Line items add up to the total payable.",
  "Units × slab rate equals the energy charge.",
  "GST equals 18% of the energy charge.",
  "Previous reading + units equals the current reading.",
  "The same charge does not appear twice.",
  "Arrears in the total are listed as a line item.",
] as const;

export type RuleDetail =
  | { kind: "itemsTotal"; sum: number; total: number }
  | { kind: "energyCharge"; units: number; rate: number; energy: number; expected: number }
  | { kind: "gst"; energy: number; gst: number; expected: number }
  | { kind: "readings"; previous: number; units: number; current: number; expected: number }
  | {
      kind: "duplicate";
      duplicate: { label: string; count: number; kept: number; extra: number; more: number } | null;
    }
  | {
      kind: "arrears";
      state: "none" | "outside" | "listed" | "unlisted";
      arrears: number;
      included: number;
      listed: number;
    };

export type RuleResult = {
  rule: string;
  passed: boolean;
  billSays: string;
  correctSays: string;
  difference: number;
  detail: RuleDetail;
};

export type AuditResult = {
  rules: RuleResult[];
  failed: RuleResult[];
  overcharge: number;
  correctTotal: number;
  allPassed: boolean;
};

function money(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function nearlyEqual(a: number, b: number, tolerance: number): boolean {
  return Math.abs(a - b) <= tolerance + 1e-9;
}

function itemsTotal(bill: BillDocument): number {
  return money(
    bill.line_items.reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0),
  );
}

/**
 * Rule 1. Sum of printed line items equals the total payable.
 * A two-rupee tolerance covers printed rounding only.
 */
export function checkLineItemsTotal(bill: BillDocument): RuleResult {
  const sum = itemsTotal(bill);
  const total = bill.total_payable;
  const difference = money(Math.abs(sum - total));
  const passed = nearlyEqual(sum, total, RUPEES_TOLERANCE);
  const detail: RuleDetail = { kind: "itemsTotal", sum, total };
  return {
    rule: RULE_TEXTS[0],
    passed,
    ...ruleDetailText(detail, "en"),
    difference: passed ? 0 : difference,
    detail,
  };
}

/**
 * Rule 2. Units × slab rate equals the energy charge, with 2% tolerance.
 */
export function checkEnergyCharge(bill: BillDocument): RuleResult {
  const expected = money(bill.units * bill.slab_rate);
  const difference = money(Math.abs(bill.energy_charge - expected));
  const tolerance = Math.max(RUPEES_TOLERANCE, Math.abs(expected) * PERCENT_TOLERANCE);
  const passed = nearlyEqual(bill.energy_charge, expected, tolerance);
  const detail: RuleDetail = {
    kind: "energyCharge",
    units: bill.units,
    rate: bill.slab_rate,
    energy: bill.energy_charge,
    expected,
  };
  return {
    rule: RULE_TEXTS[1],
    passed,
    ...ruleDetailText(detail, "en"),
    difference: passed ? 0 : difference,
    detail,
  };
}

/**
 * Rule 3. GST equals 18% of the energy charge, with 2% tolerance.
 * Pakistani electricity bills apply the standard 18% GST rate.
 */
export function checkGst(bill: BillDocument): RuleResult {
  const expected = money(bill.energy_charge * GST_RATE);
  const difference = money(Math.abs(bill.gst_amount - expected));
  const tolerance = Math.max(RUPEES_TOLERANCE, Math.abs(expected) * PERCENT_TOLERANCE);
  const passed = nearlyEqual(bill.gst_amount, expected, tolerance);
  const detail: RuleDetail = {
    kind: "gst",
    energy: bill.energy_charge,
    gst: bill.gst_amount,
    expected,
  };
  return {
    rule: RULE_TEXTS[2],
    passed,
    ...ruleDetailText(detail, "en"),
    difference: passed ? 0 : difference,
    detail,
  };
}

/**
 * Rule 4. Previous reading + units equals the current reading (exact).
 * A reading gap is valued at the slab rate so the difference stays in rupees.
 */
export function checkReadings(bill: BillDocument): RuleResult {
  const expected = money(bill.previous_reading + bill.units);
  const readingGap = Math.abs(bill.current_reading - expected);
  const difference = money(readingGap * Math.abs(bill.slab_rate));
  const passed = readingGap <= READING_TOLERANCE;
  const detail: RuleDetail = {
    kind: "readings",
    previous: bill.previous_reading,
    units: bill.units,
    current: bill.current_reading,
    expected,
  };
  return {
    rule: RULE_TEXTS[3],
    passed,
    ...ruleDetailText(detail, "en"),
    difference: passed ? 0 : difference,
    detail,
  };
}

function chargeKey(label: string): string {
  const text = label
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const synonyms: Array<[RegExp, string]> = [
    [/general sales tax|\bgst\b|sales tax/, "gst"],
    [/fuel price adjustment|\bfpa\b/, "fpa"],
    [/fixed charges?|fc surcharge|\bfc\b/, "fc surcharge"],
    [/meter rent/, "meter rent"],
    [/arrear|previous balance|outstanding|old balance|بقایا|بقایہ|پچھلا بیل/, "arrears"],
    [/energy charges?|cost of electricity|electricity charges?/, "energy charge"],
    [/late payment|late fee/, "late payment surcharge"],
  ];
  for (const [pattern, key] of synonyms) {
    if (pattern.test(text)) return key;
  }
  return text.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/**
 * Rule 5. The same charge appears twice in line items.
 * Labels are normalised, so "Meter Rent" and "meter  rent" are one charge.
 */
export function checkDuplicateCharge(bill: BillDocument): RuleResult {
  const groups = new Map<string, { label: string; amounts: number[] }>();
  for (const item of bill.line_items) {
    const key = chargeKey(item.label);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.amounts.push(item.amount);
    else groups.set(key, { label: item.label.trim() || key, amounts: [item.amount] });
  }

  const duplicates = [...groups.values()]
    .filter((group) => group.amounts.length > 1)
    .map((group) => ({
      label: group.label,
      count: group.amounts.length,
      kept: group.amounts[0],
      extra: money(group.amounts.slice(1).reduce((sum, amount) => sum + amount, 0)),
    }))
    .filter((group) => Math.abs(group.extra) > RUPEES_TOLERANCE);

  if (duplicates.length === 0) {
    const detail: RuleDetail = { kind: "duplicate", duplicate: null };
    return {
      rule: RULE_TEXTS[4],
      passed: true,
      ...ruleDetailText(detail, "en"),
      difference: 0,
      detail,
    };
  }

  const extra = money(duplicates.reduce((sum, group) => sum + Math.abs(group.extra), 0));
  const lead = [...duplicates].sort((a, b) => Math.abs(b.extra) - Math.abs(a.extra))[0];
  const detail: RuleDetail = {
    kind: "duplicate",
    duplicate: {
      label: lead.label,
      count: lead.count,
      kept: lead.kept,
      extra: Math.abs(lead.extra),
      more: duplicates.length - 1,
    },
  };
  return {
    rule: RULE_TEXTS[4],
    passed: false,
    ...ruleDetailText(detail, "en"),
    difference: extra,
    detail,
  };
}

function isArrearsLabel(label: string): boolean {
  return /arrear|previous balance|outstanding|old balance|بقایا|بقایہ|پچھلا بیل/i.test(label);
}

/**
 * Rule 6. Arrears are added inside total_payable but not listed in line_items.
 * Only the part of the arrears that is actually inside the total counts.
 */
export function checkArrearsListed(bill: BillDocument): RuleResult {
  const sum = itemsTotal(bill);
  const gap = Math.max(0, bill.total_payable - sum);
  const arrears = Math.max(0, bill.arrears);
  const included = money(Math.min(arrears, gap));
  const listed = money(
    bill.line_items
      .filter((item) => isArrearsLabel(item.label))
      .reduce((total, item) => total + item.amount, 0),
  );

  if (included <= RUPEES_TOLERANCE) {
    const detail: RuleDetail = {
      kind: "arrears",
      state: arrears > RUPEES_TOLERANCE ? "outside" : "none",
      arrears,
      included,
      listed,
    };
    return {
      rule: RULE_TEXTS[5],
      passed: true,
      ...ruleDetailText(detail, "en"),
      difference: 0,
      detail,
    };
  }

  const passed = listed + RUPEES_TOLERANCE >= included;
  const detail: RuleDetail = {
    kind: "arrears",
    state: passed ? "listed" : "unlisted",
    arrears,
    included,
    listed,
  };
  return {
    rule: RULE_TEXTS[5],
    passed,
    ...ruleDetailText(detail, "en"),
    difference: passed ? 0 : included,
    detail,
  };
}

/**
 * Run all six rules and total the overcharge.
 * The total is the sum of failed differences, with the shared rule 1 / rule 6
 * gap counted once, and is never more than the bill total.
 */
export function auditBill(bill: BillDocument): AuditResult {
  const rules: RuleResult[] = [
    checkLineItemsTotal(bill),
    checkEnergyCharge(bill),
    checkGst(bill),
    checkReadings(bill),
    checkDuplicateCharge(bill),
    checkArrearsListed(bill),
  ];

  const failed = rules.filter((rule) => !rule.passed);
  let sum = failed.reduce((total, rule) => total + rule.difference, 0);

  if (!rules[0].passed && !rules[5].passed) {
    sum -= Math.min(rules[0].difference, rules[5].difference);
  }

  const billTotal = Math.max(0, Math.round(bill.total_payable));
  const overcharge = failed.length === 0 ? 0 : Math.min(billTotal, Math.max(0, Math.round(sum)));
  const correctTotal = Math.max(0, Math.round(bill.total_payable) - overcharge);

  return {
    rules,
    failed,
    overcharge,
    correctTotal,
    allPassed: failed.length === 0,
  };
}
