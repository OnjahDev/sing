/**
 * Mémorise la position de scroll sur la fiche exposant avant d’ouvrir un produit,
 * pour restaurer l’état au retour (breadcrumb ou bouton retour navigateur).
 */

export type ExhibitorScrollRestore = {
  scrollTop: number;
  productId: string;
  openSectionKeys: string[];
};

const STORAGE_PREFIX = "vas:exhibitor-scroll-restore:";

export function exhibitorScrollRestoreStorageKey(exhibitorId: string): string {
  return `${STORAGE_PREFIX}${exhibitorId}`;
}

export function recommendedProductScrollTargetId(productId: string): string {
  return `recommended-product-${productId}`;
}

export function openSectionKeysToState(
  keys: string[] | undefined,
): Record<string, boolean> {
  if (!keys?.length) {
    return {};
  }
  return Object.fromEntries(keys.map((key) => [key, true]));
}

export function captureExhibitorScrollRestore(
  scrollRoot: HTMLElement | null,
  productId: string,
): ExhibitorScrollRestore {
  const openSectionKeys: string[] = [];
  if (scrollRoot) {
    for (const section of scrollRoot.querySelectorAll<HTMLElement>(
      "[data-recommendation-section]",
    )) {
      const key = section.getAttribute("data-recommendation-section");
      if (!key) {
        continue;
      }
      if (section.querySelector('[data-state="open"]') != null) {
        openSectionKeys.push(key);
      }
    }
  }

  return {
    scrollTop: scrollRoot?.scrollTop ?? 0,
    productId,
    openSectionKeys,
  };
}

export function saveExhibitorScrollRestore(
  exhibitorId: string,
  restore: ExhibitorScrollRestore,
): void {
  try {
    sessionStorage.setItem(
      exhibitorScrollRestoreStorageKey(exhibitorId),
      JSON.stringify(restore),
    );
  } catch {
    // sessionStorage indisponible (mode privé, quota…) — navigation sans restauration.
  }
}

function isExhibitorScrollRestore(value: unknown): value is ExhibitorScrollRestore {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  return (
    typeof v.scrollTop === "number" &&
    Number.isFinite(v.scrollTop) &&
    v.scrollTop >= 0 &&
    typeof v.productId === "string" &&
    v.productId.length > 0 &&
    Array.isArray(v.openSectionKeys) &&
    v.openSectionKeys.every((key) => typeof key === "string")
  );
}

export function readExhibitorScrollRestore(
  exhibitorId: string,
): ExhibitorScrollRestore | null {
  try {
    const raw = sessionStorage.getItem(
      exhibitorScrollRestoreStorageKey(exhibitorId),
    );
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isExhibitorScrollRestore(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function clearExhibitorScrollRestore(exhibitorId: string): void {
  try {
    sessionStorage.removeItem(exhibitorScrollRestoreStorageKey(exhibitorId));
  } catch {
    // ignore
  }
}
