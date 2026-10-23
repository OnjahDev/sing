import type { AppLocale } from "@/providers/locale-context";
import { stripProductDescriptionText } from "@/lib/strip-product-description";

export function productDisplayName(
  locale: AppLocale,
  product: { nameFr: string; nameEn: string },
): string {
  return locale === "en" ? product.nameEn : product.nameFr;
}

export function productDescription(
  locale: AppLocale,
  product: { descriptionFr?: string | null; descriptionEn?: string | null },
): string | undefined {
  const raw =
    locale === "en"
      ? product.descriptionEn?.trim() || product.descriptionFr?.trim()
      : product.descriptionFr?.trim() || product.descriptionEn?.trim();
  if (!raw) {
    return undefined;
  }
  const plain = stripProductDescriptionText(raw);
  return plain.length > 0 ? plain : undefined;
}
