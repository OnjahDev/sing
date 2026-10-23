import { normalizeTagKey } from "@/lib/objective-tag-styles";

export type SousFamilleLike = {
  sousFamille?: string | null;
};

export type RecommendedItemsPillarGroup<T> = {
  key: string;
  sousFamille: string | null;
  items: T[];
};

/** Ordre d’affichage des piliers catalogue (Business, Visibilité, …). */
const PILLAR_SORT_ORDER = ["business", "visibilite", "experience", "package"];

export function sousFamilleKey(sousFamille?: string | null): string {
  return sousFamille?.trim() ?? "";
}

export function pillarSortIndex(sousFamille: string | null | undefined): number {
  const key = normalizeTagKey(sousFamille ?? "");
  const idx = PILLAR_SORT_ORDER.indexOf(key);
  return idx >= 0 ? idx : PILLAR_SORT_ORDER.length;
}

/** Compare deux libellés pilier (Business, Visibilité, …) pour tri tableau. */
export function compareCatalogPillars(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  const emptyA = !a?.trim();
  const emptyB = !b?.trim();
  if (emptyA !== emptyB) {
    return emptyA ? 1 : -1;
  }
  const pillarA = pillarSortIndex(a);
  const pillarB = pillarSortIndex(b);
  if (pillarA !== pillarB) {
    return pillarA - pillarB;
  }
  return sousFamilleSortLabel(a ?? null).localeCompare(
    sousFamilleSortLabel(b ?? null),
    undefined,
    { sensitivity: "base" },
  );
}

function sousFamilleSortLabel(sousFamille: string | null): string {
  return sousFamille ?? "";
}

function isEmptyPillar(meta: { sousFamille: string | null }): boolean {
  return !meta.sousFamille;
}

/**
 * Regroupe les recommandations par pilier catalogue (`sousFamille` :
 * Business, Visibilité, Expérience, …) — pas par `familyShort`
 * (« Communication et Promotion »).
 */
export function groupRecommendedItemsBySousFamille<
  T extends SousFamilleLike & { rank: number; score: number },
>(items: T[]): RecommendedItemsPillarGroup<T>[] {
  const byKey = new Map<string, T[]>();
  const metaByKey = new Map<string, { sousFamille: string | null }>();

  for (const item of items) {
    const key = sousFamilleKey(item.sousFamille);
    const list = byKey.get(key) ?? [];
    list.push(item);
    byKey.set(key, list);

    if (!metaByKey.has(key)) {
      const label = item.sousFamille?.trim() ?? "";
      metaByKey.set(key, {
        sousFamille: label || null,
      });
    }
  }

  for (const list of byKey.values()) {
    list.sort((a, b) => a.rank - b.rank || b.score - a.score);
  }

  const keys = [...byKey.keys()].sort((keyA, keyB) => {
    const metaA = metaByKey.get(keyA)!;
    const metaB = metaByKey.get(keyB)!;
    const emptyA = isEmptyPillar(metaA);
    const emptyB = isEmptyPillar(metaB);
    if (emptyA !== emptyB) {
      return emptyA ? 1 : -1;
    }
    const pillarA = pillarSortIndex(metaA.sousFamille);
    const pillarB = pillarSortIndex(metaB.sousFamille);
    if (pillarA !== pillarB) {
      return pillarA - pillarB;
    }
    const bestRankA = Math.min(...byKey.get(keyA)!.map((i) => i.rank));
    const bestRankB = Math.min(...byKey.get(keyB)!.map((i) => i.rank));
    if (bestRankA !== bestRankB) {
      return bestRankA - bestRankB;
    }
    return sousFamilleSortLabel(metaA.sousFamille).localeCompare(
      sousFamilleSortLabel(metaB.sousFamille),
      undefined,
      { sensitivity: "base" },
    );
  });

  return keys.map((key) => ({
    key,
    ...metaByKey.get(key)!,
    items: byKey.get(key)!,
  }));
}
