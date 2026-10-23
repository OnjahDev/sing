export type CategoryTagLike = {
  sousFamille?: string | null;
  sousSousFamille?: string | null;
};

export type RecommendedItemsCategoryGroup<T> = {
  key: string;
  sousFamille: string | null;
  sousSousFamille: string | null;
  items: T[];
};

export function categoryTagKey(
  sousFamille?: string | null,
  sousSousFamille?: string | null,
): string {
  const sub = sousFamille?.trim() ?? "";
  const subSub = sousSousFamille?.trim() ?? "";
  return `${sub}\u0001${subSub}`;
}

function categoryTagSortLabel(meta: {
  sousFamille: string | null;
  sousSousFamille: string | null;
}): string {
  const { sousFamille: sub, sousSousFamille: subSub } = meta;
  if (!sub && !subSub) {
    return "";
  }
  if (sub && subSub) {
    return `${sub} › ${subSub}`;
  }
  return sub ?? subSub ?? "";
}

function isEmptyCategoryTag(meta: {
  sousFamille: string | null;
  sousSousFamille: string | null;
}): boolean {
  return !meta.sousFamille && !meta.sousSousFamille;
}

/** Regroupe les recommandations par badge catégorie (sous-famille / sous-sous-famille). */
export function groupRecommendedItemsByCategoryTag<
  T extends CategoryTagLike & { rank: number; score: number },
>(items: T[]): RecommendedItemsCategoryGroup<T>[] {
  const byKey = new Map<string, T[]>();
  const metaByKey = new Map<
    string,
    { sousFamille: string | null; sousSousFamille: string | null }
  >();

  for (const item of items) {
    const key = categoryTagKey(item.sousFamille, item.sousSousFamille);
    const list = byKey.get(key) ?? [];
    list.push(item);
    byKey.set(key, list);

    if (!metaByKey.has(key)) {
      const sub = item.sousFamille?.trim() ?? "";
      const subSub = item.sousSousFamille?.trim() ?? "";
      metaByKey.set(key, {
        sousFamille: sub || null,
        sousSousFamille: subSub || null,
      });
    }
  }

  for (const list of byKey.values()) {
    list.sort((a, b) => a.rank - b.rank || b.score - a.score);
  }

  const keys = [...byKey.keys()].sort((keyA, keyB) => {
    const metaA = metaByKey.get(keyA)!;
    const metaB = metaByKey.get(keyB)!;
    const emptyA = isEmptyCategoryTag(metaA);
    const emptyB = isEmptyCategoryTag(metaB);
    if (emptyA !== emptyB) {
      return emptyA ? 1 : -1;
    }
    return categoryTagSortLabel(metaA).localeCompare(
      categoryTagSortLabel(metaB),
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
