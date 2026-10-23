import { createAvatar } from "@dicebear/core";
import { identicon } from "@dicebear/collection";
import {
  FEATURED_SALESPERSON_EMAILS,
  normalizeSalespersonEmail,
} from "@/lib/featured-salespeople";

const FALLBACK_COLOR = "#64748b";

/** Couleurs vives fixes pour les commerciaux mis en avant (alignées Tailwind emerald/sky). */
const FEATURED_VIVID_COLORS: Record<
  (typeof FEATURED_SALESPERSON_EMAILS)[number],
  string
> = {
  "bettina.lancereau@comexposium.com": "#10b981",
  "fabrice.esso@comexposium.com": "#0ea5e9",
};

export function getFeaturedSalespersonVividColor(
  email: string | null | undefined,
): string | null {
  const normalized = normalizeSalespersonEmail(email);
  if (
    (FEATURED_SALESPERSON_EMAILS as readonly string[]).includes(normalized)
  ) {
    return FEATURED_VIVID_COLORS[normalized as FeaturedVividEmail];
  }
  return null;
}

type FeaturedVividEmail = (typeof FEATURED_SALESPERSON_EMAILS)[number];

function toIdenticonRowColor(hex: string): string[] {
  return [hex.replace("#", "")];
}

/** Options partagées : avatar et couleur utilisent le même seed et le même style. */
export function createSalespersonIdenticon(
  salespersonId: string,
  size: number,
  email?: string | null,
) {
  const vividColor = getFeaturedSalespersonVividColor(email);
  return createAvatar(identicon, {
    seed: salespersonId,
    size,
    ...(vividColor ? { rowColor: toIdenticonRowColor(vividColor) } : {}),
  });
}

/**
 * Couleur associée au commercial : palette vive fixe pour Bettina/Fabrice,
 * sinon couleur identicon Dicebear par défaut.
 */
export function getSalespersonAvatarColor(
  salespersonId: string,
  email?: string | null,
): string {
  const vividColor = getFeaturedSalespersonVividColor(email);
  if (vividColor) {
    return vividColor;
  }

  const { extra } = createSalespersonIdenticon(salespersonId, 48).toJson();
  const rowColor = extra.rowColor;
  if (typeof rowColor === "string" && rowColor.length > 0) {
    return rowColor;
  }
  return FALLBACK_COLOR;
}

export function getSalespersonAvatarDataUri(
  salespersonId: string,
  size: number,
  email?: string | null,
): string {
  return createSalespersonIdenticon(salespersonId, size, email).toDataUri();
}
