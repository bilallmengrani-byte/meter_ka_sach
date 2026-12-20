const westernDigits = "0123456789";

/** Convert Urdu and Arabic-Indic digits to Latin digits. */
export function toLatinDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => westernDigits[d.charCodeAt(0) - 0x06f0])
    .replace(/[٠-٩]/g, (d) => westernDigits[d.charCodeAt(0) - 0x0660]);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Always Latin digits, grouped in threes. */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(round2(Number.isFinite(value) ? value : 0));
}

export function formatRs(value: number): string {
  return `Rs ${formatNumber(value)}`;
}

/** Per-unit rates keep two decimals, like the printed tariff. */
export function formatRate(value: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function hasUrdu(value: string): boolean {
  return /[\u0600-\u06FF]/.test(value);
}

/** Parse a hand-typed number. Accepts commas, spaces and Urdu digits. */
export function parseNumber(value: string): number {
  const cleaned = toLatinDigits(value).replace(/[,\s_]/g, "");
  if (cleaned === "") return Number.NaN;
  return Number(cleaned);
}
