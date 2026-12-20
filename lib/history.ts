import type { BillDocument } from "./schema";

/**
 * "My checks": a small local list of checked bills.
 * Only the figures on the bill are kept. Photos are never stored.
 */

export type HistoryEntry = {
  id: string;
  at: number;
  bill: BillDocument;
};

export const HISTORY_KEY = "mks-history";
export const HISTORY_MAX = 12;

function isEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as { id?: unknown; at?: unknown; bill?: unknown };
  if (typeof entry.id !== "string" || typeof entry.at !== "number") return false;
  if (!entry.bill || typeof entry.bill !== "object") return false;
  const bill = entry.bill as Record<string, unknown>;
  return (
    typeof bill.meter_no === "string" &&
    typeof bill.bill_month === "string" &&
    typeof bill.units === "number" &&
    typeof bill.total_payable === "number" &&
    Array.isArray(bill.line_items)
  );
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isEntry)
      .sort((a, b) => b.at - a.at)
      .slice(0, HISTORY_MAX);
  } catch {
    return [];
  }
}

function saveHistory(entries: HistoryEntry[]): void {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
  } catch {
    // Private browsing can block storage. The list still works for this visit.
  }
}

export function addHistoryEntry(
  bill: BillDocument,
  existing: HistoryEntry[],
): HistoryEntry[] {
  const entry: HistoryEntry = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    at: Date.now(),
    bill,
  };
  const withoutDuplicate = existing.filter(
    (item) =>
      !(
        item.bill.meter_no === bill.meter_no &&
        item.bill.bill_month === bill.bill_month &&
        item.bill.total_payable === bill.total_payable
      ),
  );
  const next = [entry, ...withoutDuplicate].slice(0, HISTORY_MAX);
  saveHistory(next);
  return next;
}

export function clearHistory(): void {
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Nothing to clear when storage is blocked.
  }
}
