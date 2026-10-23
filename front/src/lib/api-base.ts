/** Base URL du backend (sans slash final). Vide en dev → chemins relatifs + proxy Vite. */
export function getApiBase(): string {
  const raw = import.meta.env.VITE_API_URL?.trim();
  return raw ? raw.replace(/\/$/, "") : "";
}

/** Préfixe une URL d’asset API (ex. `/static/...`) avec la base si nécessaire. */
export function resolveApiAssetUrl(path: string): string {
  const base = getApiBase();
  if (!base) {
    return path;
  }
  if (path.startsWith("/")) {
    return `${base}${path}`;
  }
  return `${base}/${path}`;
}

/** URL d’aperçu produit catalogue : `null` si aucune image. */
export function resolveProductPreviewUrl(
  primaryImageUrl: string | null | undefined,
): string | null {
  if (
    primaryImageUrl != null &&
    typeof primaryImageUrl === "string" &&
    primaryImageUrl.trim() !== ""
  ) {
    return resolveApiAssetUrl(primaryImageUrl.trim());
  }
  return null;
}
