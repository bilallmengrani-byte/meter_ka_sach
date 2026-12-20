import assert from "node:assert/strict";
import { auditBill } from "../lib/audit.ts";
import { buildComplaint, EMPTY_CONSUMER_DETAILS } from "../lib/complaint.ts";
import { ruleDetailText } from "../lib/ruleText.ts";
import type { BillDocument } from "../lib/schema.ts";

/**
 * Six fake bills: three correct, three with one planted error each.
 * Run with: npm run test:audit
 */

function bill(overrides: Partial<BillDocument>): BillDocument {
  return {
    bill_month: "January 2026",
    meter_no: "14-2287-9031",
    units: 250,
    previous_reading: 11800,
    current_reading: 12050,
    slab_rate: 30,
    energy_charge: 7500,
    fpa: 0,
    fc_surcharge: 400,
    gst_amount: 1350,
    arrears: 0,
    total_payable: 9450,
    line_items: [
      { label: "Energy Charge", amount: 7500 },
      { label: "FC Surcharge", amount: 400 },
      { label: "General Sales Tax", amount: 1350 },
      { label: "Meter Rent", amount: 200 },
    ],
    confidence: "high",
    ...overrides,
  };
}

const correctBills: Array<{ name: string; bill: BillDocument; expectedTotal: number }> = [
  {
    name: "Correct 1 — clean bill, no arrears",
    bill: bill({}),
    expectedTotal: 9450,
  },
  {
    name: "Correct 2 — arrears listed, energy within 2% rounding",
    bill: bill({
      units: 410,
      previous_reading: 5000,
      current_reading: 5410,
      slab_rate: 29.75,
      energy_charge: 12200,
      fpa: 350,
      fc_surcharge: 500,
      gst_amount: 2196,
      arrears: 1800,
      total_payable: 17346,
      line_items: [
        { label: "Energy Charge", amount: 12200 },
        { label: "FPA", amount: 350 },
        { label: "FC Surcharge", amount: 500 },
        { label: "General Sales Tax", amount: 2196 },
        { label: "Arrears", amount: 1800 },
        { label: "Meter Rent", amount: 300 },
      ],
    }),
    expectedTotal: 17346,
  },
  {
    name: "Correct 3 — negative FPA, new meter starts at zero, GST rounding",
    bill: bill({
      bill_month: "November 2025",
      meter_no: "31-0098-2210",
      units: 120,
      previous_reading: 0,
      current_reading: 120,
      slab_rate: 22,
      energy_charge: 2640,
      fpa: -100,
      fc_surcharge: 200,
      gst_amount: 475,
      arrears: 0,
      total_payable: 3365,
      line_items: [
        { label: "Energy Charge", amount: 2640 },
        { label: "FPA", amount: -100 },
        { label: "FC Surcharge", amount: 200 },
        { label: "General Sales Tax", amount: 475 },
        { label: "Meter Rent", amount: 150 },
      ],
    }),
    expectedTotal: 3365,
  },
];

const errorBills: Array<{
  name: string;
  bill: BillDocument;
  expectedOvercharge: number;
  failedRule: number; // 1-based
  correctTotal: number;
}> = [
  {
    name: "Error 1 — energy charge above units × slab (Rs 1,840)",
    bill: bill({
      units: 320,
      previous_reading: 29146,
      current_reading: 29466,
      slab_rate: 32.5,
      energy_charge: 12240,
      fpa: 0,
      fc_surcharge: 450,
      gst_amount: 2203,
      arrears: 0,
      total_payable: 15143,
      line_items: [
        { label: "Energy Charge", amount: 12240 },
        { label: "FC Surcharge", amount: 450 },
        { label: "General Sales Tax", amount: 2203 },
        { label: "Meter Rent", amount: 250 },
      ],
    }),
    expectedOvercharge: 1840,
    failedRule: 2,
    correctTotal: 13303,
  },
  {
    name: "Error 2 — GST far above 18% of energy (Rs 980)",
    bill: bill({
      bill_month: "October 2025",
      meter_no: "22-4410-7788",
      units: 400,
      previous_reading: 1000,
      current_reading: 1400,
      slab_rate: 35,
      energy_charge: 14000,
      fpa: 0,
      fc_surcharge: 600,
      gst_amount: 3500,
      arrears: 0,
      total_payable: 18400,
      line_items: [
        { label: "Energy Charge", amount: 14000 },
        { label: "FC Surcharge", amount: 600 },
        { label: "General Sales Tax", amount: 3500 },
        { label: "Meter Rent", amount: 300 },
      ],
    }),
    expectedOvercharge: 980,
    failedRule: 3,
    correctTotal: 17420,
  },
  {
    name: "Error 3 — Meter Rent appears twice (Rs 200)",
    bill: bill({
      bill_month: "September 2025",
      meter_no: "08-3321-1940",
      units: 180,
      previous_reading: 7000,
      current_reading: 7180,
      slab_rate: 32,
      energy_charge: 5760,
      fpa: 0,
      fc_surcharge: 350,
      gst_amount: 1037,
      arrears: 0,
      total_payable: 7547,
      line_items: [
        { label: "Energy Charge", amount: 5760 },
        { label: "FC Surcharge", amount: 350 },
        { label: "General Sales Tax", amount: 1037 },
        { label: "Meter Rent", amount: 200 },
        { label: "meter rent", amount: 200 },
      ],
    }),
    expectedOvercharge: 200,
    failedRule: 5,
    correctTotal: 7347,
  },
];

let checks = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    checks += 1;
  } catch (error) {
    console.error(`FAIL  ${name}`);
    throw error;
  }
}

console.log("Meter Ka Sach — audit tests");
console.log("===========================");
console.log("\nSix fake bills (3 correct, 3 with planted errors)\n");

for (const entry of correctBills) {
  const result = auditBill(entry.bill);
  console.log(`${entry.name}`);
  console.log(
    `  rules: ${result.rules.map((rule, index) => `${index + 1}${rule.passed ? "✓" : "✗"}`).join("  ")}`,
  );
  console.log(
    `  overcharge: Rs ${result.overcharge.toLocaleString("en-US")}  |  correct total: Rs ${result.correctTotal.toLocaleString("en-US")}\n`,
  );
  check(`${entry.name} passes every rule`, () => {
    assert.equal(result.allPassed, true);
    assert.equal(result.failed.length, 0);
    assert.equal(result.overcharge, 0);
    assert.equal(result.correctTotal, entry.expectedTotal);
  });
}

for (const entry of errorBills) {
  const result = auditBill(entry.bill);
  console.log(`${entry.name}`);
  console.log(
    `  rules: ${result.rules.map((rule, index) => `${index + 1}${rule.passed ? "✓" : "✗"}`).join("  ")}`,
  );
  console.log(
    `  overcharge: Rs ${result.overcharge.toLocaleString("en-US")}  |  correct total: Rs ${result.correctTotal.toLocaleString("en-US")}`,
  );
  for (const rule of result.failed) {
    console.log(
      `  failed: ${rule.rule}\n          bill: ${rule.billSays} | correct: ${rule.correctSays} | difference: Rs ${rule.difference.toLocaleString("en-US")}`,
    );
  }
  console.log("");
  check(`${entry.name} has exactly one failed rule`, () => {
    assert.equal(result.failed.length, 1);
    assert.equal(result.rules[entry.failedRule - 1].passed, false);
  });
  check(`${entry.name} overcharge and correct total`, () => {
    assert.equal(result.overcharge, entry.expectedOvercharge);
    assert.equal(result.correctTotal, entry.correctTotal);
    assert.equal(
      result.overcharge,
      result.failed.reduce((sum, rule) => sum + rule.difference, 0),
    );
    assert.equal(result.allPassed, false);
  });
}

console.log("Extra edge checks\n-----------------");

// Arrears inside the total but missing from line items. Rule 1 and rule 6
// both see this gap; it must count once in the overcharge.
const missingArrears = bill({
  units: 200,
  previous_reading: 100,
  current_reading: 300,
  slab_rate: 50,
  energy_charge: 10000,
  fpa: 0,
  fc_surcharge: 0,
  gst_amount: 1800,
  arrears: 1500,
  total_payable: 13300,
  line_items: [
    { label: "Energy Charge", amount: 10000 },
    { label: "General Sales Tax", amount: 1800 },
  ],
});
const missingArrearsResult = auditBill(missingArrears);
console.log(
  `Missing arrears counted once: rules 1✗ 6✗, overcharge Rs ${missingArrearsResult.overcharge.toLocaleString("en-US")} (expected 1,500)`,
);
check("missing arrears is not double counted", () => {
  assert.equal(missingArrearsResult.rules[0].passed, false);
  assert.equal(missingArrearsResult.rules[5].passed, false);
  assert.equal(missingArrearsResult.rules[0].difference, 1500);
  assert.equal(missingArrearsResult.rules[5].difference, 1500);
  assert.equal(missingArrearsResult.overcharge, 1500);
  assert.equal(missingArrearsResult.correctTotal, 11800);
});

// Same missing arrears, plus Rs 500 more added to the total.
const missingPlusExtra = auditBill({ ...missingArrears, total_payable: 13800 });
console.log(
  `Missing arrears plus Rs 500 unexplained: overcharge Rs ${missingPlusExtra.overcharge.toLocaleString("en-US")} (expected 2,000)`,
);
check("missing arrears plus extra keeps the unexplained Rs 500", () => {
  assert.equal(missingPlusExtra.rules[0].difference, 2000);
  assert.equal(missingPlusExtra.rules[5].difference, 1500);
  assert.equal(missingPlusExtra.overcharge, 2000);
  assert.equal(missingPlusExtra.correctTotal, 11800);
});

// Arrears listed in Urdu should count as listed.
const urduArrears = auditBill({
  ...missingArrears,
  arrears: 1500,
  line_items: [
    { label: "Energy Charge", amount: 10000 },
    { label: "General Sales Tax", amount: 1800 },
    { label: "بقایا", amount: 1500 },
  ],
});
console.log(
  `Arrears listed as "بقایا": rule 6 ${urduArrears.rules[5].passed ? "passes" : "fails"}, overcharge Rs ${urduArrears.overcharge}`,
);
check("Urdu arrears label counts as listed", () => {
  assert.equal(urduArrears.allPassed, true);
  assert.equal(urduArrears.overcharge, 0);
});

// Reading gap: previous + units does not equal current reading.
const readingGap = auditBill(
  bill({
    units: 100,
    previous_reading: 1000,
    current_reading: 1010,
    slab_rate: 20,
    energy_charge: 2000,
    fc_surcharge: 0,
    gst_amount: 360,
    total_payable: 2460,
    line_items: [
      { label: "Energy Charge", amount: 2000 },
      { label: "GST", amount: 360 },
      { label: "Meter Rent", amount: 100 },
    ],
  }),
);
console.log(
  `Reading gap of 90 units at Rs 20: rule 4 ${readingGap.rules[3].passed ? "passes" : "fails"}, difference Rs ${readingGap.rules[3].difference.toLocaleString("en-US")}`,
);
check("reading gap fails rule 4 with money difference", () => {
  assert.equal(readingGap.rules[3].passed, false);
  assert.equal(readingGap.rules[3].difference, 1800);
  assert.equal(readingGap.failed.length, 1);
  assert.equal(readingGap.overcharge, 1800);
});

// A two-rupee rounding gap must not fail.
const rounding = auditBill({ ...bill({}), total_payable: 9452 });
console.log(
  `Rs 2 rounding gap: rule 1 ${rounding.rules[0].passed ? "passes" : "fails"}; overcharge Rs ${rounding.overcharge}`,
);
check("Rs 2 rounding gap passes", () => {
  assert.equal(rounding.allPassed, true);
  assert.equal(rounding.overcharge, 0);
});

// Overcharge can never exceed the bill total.
const capped = auditBill(
  bill({
    units: 100,
    previous_reading: 0,
    current_reading: 200,
    slab_rate: 100,
    energy_charge: 5000,
    fc_surcharge: 0,
    gst_amount: 900,
    total_payable: 5000,
    line_items: [
      { label: "Energy Charge", amount: 5000 },
      { label: "GST", amount: 900 },
    ],
  }),
);
console.log(
  `Overcharge cap: raw differences exceed total; overcharge Rs ${capped.overcharge.toLocaleString("en-US")} (bill total Rs 5,000)`,
);
check("overcharge is capped at the bill total", () => {
  assert.equal(capped.overcharge, 5000);
  assert.equal(capped.correctTotal, 0);
  assert.ok(capped.overcharge <= capped.rules.reduce((sum, rule) => sum + rule.difference, 0));
});

console.log("\nRule wording and complaint checks\n---------------------------------");

const energyBill = errorBills[0].bill;
const energyAudit = auditBill(energyBill);
const gstAudit = auditBill(errorBills[1].bill);

check("English rule detail text matches the audit output byte for byte", () => {
  for (const rule of energyAudit.rules) {
    assert.deepEqual(ruleDetailText(rule.detail, "en"), {
      billSays: rule.billSays,
      correctSays: rule.correctSays,
    });
  }
  assert.deepEqual(ruleDetailText(energyAudit.rules[1].detail, "en"), {
    billSays: "Energy charge Rs 12,240",
    correctSays: "320 × Rs 32.5 = Rs 10,400",
  });
  assert.deepEqual(ruleDetailText(gstAudit.rules[2].detail, "en"), {
    billSays: "GST Rs 3,500",
    correctSays: "18% of Rs 14,000 = Rs 2,520",
  });
});

check("Urdu rule detail text is translated", () => {
  assert.deepEqual(ruleDetailText(energyAudit.rules[1].detail, "ur"), {
    billSays: "توانائی کا چارج Rs 12,240",
    correctSays: "320 × Rs 32.5 = Rs 10,400",
  });
  assert.deepEqual(ruleDetailText(gstAudit.rules[2].detail, "ur"), {
    billSays: "جی ایس ٹی Rs 3,500",
    correctSays: "Rs 14,000 کا 18% = Rs 2,520",
  });
});

const defaultEnComplaint =
  "I am a consumer of your electricity distribution company. My meter number is 14-2287-9031. For the bill of January 2026, the bill shows Rs 15,143 against 320 units. By the notified slab of Rs 32.50 per unit, the payable amount should be Rs 13,303. The difference is Rs 1,840 because the energy charge does not match units multiplied by the slab rate. I request a correction and a revised bill.";

check("English complaint text is unchanged with empty details", () => {
  assert.equal(
    buildComplaint({ bill: energyBill, audit: energyAudit, lang: "en" }),
    defaultEnComplaint,
  );
  assert.equal(
    buildComplaint({
      bill: energyBill,
      audit: energyAudit,
      lang: "en",
      details: EMPTY_CONSUMER_DETAILS,
    }),
    defaultEnComplaint,
  );
});

check("English complaint includes consumer details when given", () => {
  const text = buildComplaint({
    bill: energyBill,
    audit: energyAudit,
    lang: "en",
    details: { name: "Bilal Mengrani", reference: "14-2287-9031", company: "IESCO" },
  });
  assert.ok(
    text.startsWith(
      "My name is Bilal Mengrani. I am a consumer of IESCO. My consumer number is 14-2287-9031. My meter number is 14-2287-9031.",
    ),
  );
});

check("Urdu complaint uses Urdu text and includes details", () => {
  const text = buildComplaint({
    bill: energyBill,
    audit: energyAudit,
    lang: "ur",
    details: { name: "بلال", reference: "", company: "LESCO" },
  });
  assert.ok(text.startsWith("میرا نام بلال ہے۔ میں LESCO کا صارف ہوں۔ میرا میٹر نمبر 14-2287-9031 ہے۔"));
  assert.ok(text.includes("توانائی کا چارج یونٹس ضرب سلیب ریٹ کے مطابق نہیں ہے"));
  assert.ok(text.includes("درخواست ہے کہ تصحیح کر کے نیا بل جاری کیا جائے۔"));
  assert.ok(!/[^\u0000-\u024F\u0600-\u06FF\u200C\u200D\u060C\u06D4\s×—0-9.,]/u.test(text));
});

console.log(`\nAll ${checks} audit checks passed.`);
