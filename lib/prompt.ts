/**
 * The bill reader prompt and the one JSON contract both providers must follow.
 * Keep this in step with lib/schema.ts. Zod validates every reply.
 */

export const READ_PROMPT = `You are an exact reader of Pakistani electricity bills. The image is one bill. Read only what is printed on it. Do not guess, calculate missing figures, or add charges that are not printed.

Return one JSON object that matches the response schema. No markdown and no commentary.

Field rules:
- bill_month: the billing month and year exactly as printed (for example "January 2026" or the Urdu month text).
- meter_no: the meter number as printed, including dashes. Keep it as a string.
- units: the billed units for this month, as printed. Do not use a different number unless the bill labels it as units.
- previous_reading: the previous meter reading as printed.
- current_reading: the current meter reading as printed.
- slab_rate: the per-unit rate in rupees per unit as printed on the bill. If no single per-unit rate is printed, use 0 and set confidence to "low".
- energy_charge: the printed energy charge in rupees, before taxes and other charges.
- fpa: fuel price adjustment in rupees. Use 0 if it is not printed.
- fc_surcharge: fixed charges / FC surcharge in rupees. Use 0 if it is not printed.
- gst_amount: general sales tax in rupees. Use 0 if it is not printed.
- arrears: arrears or previous balance in rupees. Use 0 if it is not printed.
- total_payable: the final amount payable for this bill in rupees, including all printed charges and arrears. If the bill prints two totals, use the amount payable within the due date.
- line_items: every separate charge row that the bill prints as part of the payable total, with its printed label and amount. Include energy charge, FPA, FC surcharge, GST, arrears, meter rent and every other printed charge exactly once. Do not list subtotals, the grand total, payments already made, or the same row twice unless it is actually printed twice. Use the label in its original script (Urdu or English). If the bill prints no separate charge rows, return an empty array and set confidence to "low".
- confidence: "high" only when units, slab_rate, energy_charge, total_payable, meter number, bill month and all line items are clear and complete. If the photo is blurry, cropped, not a bill, or any of these cannot be read with certainty, set confidence to "low" and use 0 for any figure you cannot read. Never invent a value to make the totals work.
- Numbers must be JSON numbers, not strings. No commas or currency symbols inside numbers.

The bill may be in Urdu or English. Copy labels and month text as printed.`;

export const BILL_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    bill_month: {
      type: "string",
      description: "Billing month and year as printed.",
    },
    meter_no: {
      type: "string",
      description: "Meter number as printed, with dashes.",
    },
    units: { type: "number", description: "Billed units in this bill." },
    previous_reading: { type: "number", description: "Previous meter reading." },
    current_reading: { type: "number", description: "Current meter reading." },
    slab_rate: {
      type: "number",
      description: "Rupees per unit as printed. 0 if not printed.",
    },
    energy_charge: {
      type: "number",
      description: "Energy charge in rupees, before taxes.",
    },
    fpa: { type: "number", description: "Fuel price adjustment in rupees." },
    fc_surcharge: {
      type: "number",
      description: "Fixed charges / FC surcharge in rupees.",
    },
    gst_amount: { type: "number", description: "General sales tax in rupees." },
    arrears: { type: "number", description: "Arrears / previous balance." },
    total_payable: {
      type: "number",
      description: "Final amount payable in rupees, including arrears.",
    },
    line_items: {
      type: "array",
      maxItems: 40,
      description: "Every printed charge row that makes up the total.",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          label: { type: "string", description: "Printed charge label." },
          amount: { type: "number", description: "Printed amount in rupees." },
        },
        required: ["label", "amount"],
      },
    },
    confidence: {
      type: "string",
      enum: ["high", "low"],
      description: "high only when all core figures and line items are clear.",
    },
  },
  required: [
    "bill_month",
    "meter_no",
    "units",
    "previous_reading",
    "current_reading",
    "slab_rate",
    "energy_charge",
    "fpa",
    "fc_surcharge",
    "gst_amount",
    "arrears",
    "total_payable",
    "line_items",
    "confidence",
  ],
} as const;

/** Gemini's responseSchema does not need additionalProperties. */
export const GEMINI_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    bill_month: { type: "string" },
    meter_no: { type: "string" },
    units: { type: "number" },
    previous_reading: { type: "number" },
    current_reading: { type: "number" },
    slab_rate: { type: "number" },
    energy_charge: { type: "number" },
    fpa: { type: "number" },
    fc_surcharge: { type: "number" },
    gst_amount: { type: "number" },
    arrears: { type: "number" },
    total_payable: { type: "number" },
    line_items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          amount: { type: "number" },
        },
        required: ["label", "amount"],
      },
    },
    confidence: { type: "string", enum: ["high", "low"] },
  },
  required: [
    "bill_month",
    "meter_no",
    "units",
    "previous_reading",
    "current_reading",
    "slab_rate",
    "energy_charge",
    "fpa",
    "fc_surcharge",
    "gst_amount",
    "arrears",
    "total_payable",
    "line_items",
    "confidence",
  ],
} as const;

export function retryPrompt(issue: string): string {
  return `Your previous reply was rejected by the JSON schema check (${issue}). Return only a corrected JSON object for the same bill. Every field must be present, numbers must be JSON numbers, confidence must be "high" or "low", and nothing may be added outside the schema.`;
}
