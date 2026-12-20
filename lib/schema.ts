import { z } from "zod";

export const lineItemSchema = z
  .object({
    label: z.string().max(120),
    amount: z.number().finite(),
  })
  .strict();

export const billSchema = z
  .object({
    bill_month: z.string().max(80),
    meter_no: z.string().max(80),
    units: z.number().finite(),
    previous_reading: z.number().finite(),
    current_reading: z.number().finite(),
    slab_rate: z.number().finite(),
    energy_charge: z.number().finite(),
    fpa: z.number().finite(),
    fc_surcharge: z.number().finite(),
    gst_amount: z.number().finite(),
    arrears: z.number().finite(),
    total_payable: z.number().finite(),
    line_items: z.array(lineItemSchema).max(40),
    confidence: z.enum(["high", "low"]),
  })
  .strict();

export type LineItem = z.infer<typeof lineItemSchema>;
export type BillDocument = z.infer<typeof billSchema>;

export type ReadProvider = "gemini" | "groq";

export type ReadErrorCode =
  | "low_confidence"
  | "unreadable"
  | "not_configured"
  | "bad_request"
  | "server_error";

export type ReadResponse =
  | { ok: true; bill: BillDocument; provider: ReadProvider }
  | {
      ok: false;
      code: ReadErrorCode;
      bill: BillDocument | null;
      provider?: ReadProvider;
    };

/**
 * A low-confidence read can still be shown on the error screen for hand
 * correction. Missing core figures always count as low confidence.
 */
export function finalizeBill(input: BillDocument): BillDocument {
  const bill: BillDocument = {
    ...input,
    bill_month: input.bill_month.trim(),
    meter_no: input.meter_no.trim(),
    line_items: input.line_items.map((item) => ({
      label: item.label.trim(),
      amount: item.amount,
    })),
  };

  const coreMissing =
    bill.bill_month.length === 0 ||
    bill.meter_no.length === 0 ||
    bill.units <= 0 ||
    bill.slab_rate <= 0 ||
    bill.energy_charge <= 0 ||
    bill.total_payable <= 0 ||
    bill.line_items.length === 0;

  if (coreMissing) bill.confidence = "low";
  return bill;
}

export function emptyBillDocument(): BillDocument {
  return {
    bill_month: "",
    meter_no: "",
    units: 0,
    previous_reading: 0,
    current_reading: 0,
    slab_rate: 0,
    energy_charge: 0,
    fpa: 0,
    fc_surcharge: 0,
    gst_amount: 0,
    arrears: 0,
    total_payable: 0,
    line_items: [],
    confidence: "low",
  };
}
