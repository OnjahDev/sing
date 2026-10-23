/**
 * Formatage monétaire unifié (EUR et devises catalogue).
 *
 * Règles d'usage :
 * - Affichage JSX → `<MoneyAmount />` (variante par défaut : `integer`, sans décimales)
 * - Chaîne pour i18n, Recharts, comparaison → `useFormatMoney().format(...)`
 * - Tri / somme prix produits → `parseMoneyAmount` + `sumProductPrices`
 * - Résumés dashboard → `variant: "compact"` ; prix catalogue → `variant: "product"`
 */

import type { AppLocale } from "@/providers/locale-context";

export type MoneyVariant = "compact" | "full" | "integer" | "product";

const DEFAULT_EMPTY = "—";
const DEFAULT_CURRENCY = "EUR";

export function intlLocaleFromAppLocale(locale: AppLocale): string {
  return locale === "en" ? "en-GB" : "fr-FR";
}

/** Parse un montant GraphQL ou catalogue (chaîne décimale). */
export function parseMoneyAmount(value: string): number {
  const normalized = value.replace(/\s/g, "").replace(",", ".");
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) ? n : 0;
}

/** @deprecated Préférer `parseMoneyAmount`. */
export const parseMoney = parseMoneyAmount;

/** @deprecated Préférer `parseMoneyAmount`. */
export const parseProductPrice = parseMoneyAmount;

function coerceNumber(
  value: string | number | null | undefined,
): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const normalized = trimmed.replace(/\s/g, "").replace(",", ".");
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) ? n : null;
}

export type FormatMoneyOptions = {
  value: string | number | null | undefined;
  variant?: MoneyVariant;
  currency?: string;
  locale: AppLocale;
  empty?: string;
};

export function formatMoney({
  value,
  variant = "integer",
  currency = DEFAULT_CURRENCY,
  locale,
  empty = DEFAULT_EMPTY,
}: FormatMoneyOptions): string {
  const n = coerceNumber(value);
  if (n === null) {
    return empty;
  }

  const intlLocale = intlLocaleFromAppLocale(locale);
  let output: string;

  if (variant === "compact") {
    output = new Intl.NumberFormat(intlLocale, {
      style: "currency",
      currency: DEFAULT_CURRENCY,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(n);
  } else if (variant === "integer") {
    output = new Intl.NumberFormat(intlLocale, {
      style: "currency",
      currency: DEFAULT_CURRENCY,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.round(n));
  } else if (variant === "product") {
    try {
      output = new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }).format(n);
    } catch {
      output = `${String(value)} ${currency}`;
    }
  } else {
    output = new Intl.NumberFormat(intlLocale, {
      style: "currency",
      currency: DEFAULT_CURRENCY,
    }).format(n);
  }

  return output;
}

/** Affichage court type « 2,8 M€ » (rétrocompat). */
export function formatEuroCompactFromDecimalString(
  ht: string,
  locale: AppLocale = "fr",
): string {
  return formatMoney({ value: ht, variant: "compact", locale });
}

/** Montant EUR complet (rétrocompat). */
export function formatEuroFullFromDecimalString(
  ht: string,
  locale: AppLocale | string,
): string {
  const appLocale: AppLocale =
    locale === "en" || locale.startsWith("en") ? "en" : "fr";
  return formatMoney({ value: ht, variant: "integer", locale: appLocale });
}

/** Montant EUR arrondi à l'euro entier (rétrocompat). */
export function formatEuroFullIntegerFromDecimalString(
  ht: string,
  locale: AppLocale | string,
): string {
  const appLocale: AppLocale =
    locale === "en" || locale.startsWith("en") ? "en" : "fr";
  return formatMoney({ value: ht, variant: "integer", locale: appLocale });
}

/** Prix catalogue (rétrocompat). */
export function formatProductPrice(
  amount: string,
  currency: string,
  locale: AppLocale | string,
): string {
  const appLocale: AppLocale =
    locale === "en" || locale.startsWith("en") ? "en" : "fr";
  return formatMoney({
    value: amount,
    variant: "product",
    currency,
    locale: appLocale,
  });
}

export function sumProductPrices(items: { basePrice: string }[]): number {
  return items.reduce(
    (sum, item) => sum + parseMoneyAmount(item.basePrice),
    0,
  );
}

/** Compact pour graphiques (ticks Recharts) — entiers, pas notation M€. */
export function formatMoneyCompact(
  value: number,
  locale: AppLocale | string,
): string {
  const appLocale: AppLocale =
    locale === "en" || locale.startsWith("en") ? "en" : "fr";
  return formatMoney({ value, variant: "integer", locale: appLocale });
}
