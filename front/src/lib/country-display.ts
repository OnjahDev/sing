import { hasFlag } from "country-flag-icons";

/** Code ISO 3166-1 alpha-2 affichable (pays affilié prioritaire). */
export function exhibitorCountryCode(
  affiliatedCountry: string | null | undefined,
  country: string | null | undefined,
): string | null {
  const code = (affiliatedCountry ?? country)?.trim().toUpperCase();
  if (!code || code.length !== 2) {
    return null;
  }
  return hasFlag(code) ? code : null;
}

export function countryDisplayName(
  code: string,
  locale: string,
): string | undefined {
  try {
    const dn = new Intl.DisplayNames([locale], { type: "region" });
    return dn.of(code.toUpperCase());
  } catch {
    return code;
  }
}
