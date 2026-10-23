import { parseMoneyAmount } from "@/lib/format-money";

function coerceDecimal(
  value: string | null | undefined,
): number | null {
  if (value == null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const normalized = trimmed.replace(/\s/g, "").replace(",", ".");
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) ? n : null;
}

/** Ratio (current − previous) / previous ; null si comparaison impossible. */
export function computeYoYRatio(
  current: string | null | undefined,
  previous: string | null | undefined,
): number | null {
  const prev = coerceDecimal(previous);
  if (prev === null || prev === 0) {
    return null;
  }
  const curr = coerceDecimal(current);
  if (curr === null) {
    return null;
  }
  return (curr - prev) / prev;
}

/** Absolute delta current − previous (missing previous counts as 0) ; null if no current value. */
export function computeAbsoluteDelta(
  current: string | null | undefined,
  previous: string | null | undefined,
): string | null {
  const curr = coerceDecimal(current);
  if (curr === null) {
    return null;
  }
  return String(curr - (coerceDecimal(previous) ?? 0));
}

export function formatSurfaceM2(
  value: string | null | undefined,
  locale: "fr" | "en",
): string {
  const n = coerceDecimal(value);
  if (n === null) {
    return "—";
  }
  const intlLocale = locale === "en" ? "en-GB" : "fr-FR";
  return `${new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(n)} m²`;
}

export function formatDeltaPct(ratio: number): string {
  return (ratio * 100).toFixed(1);
}

export { coerceDecimal, parseMoneyAmount };
