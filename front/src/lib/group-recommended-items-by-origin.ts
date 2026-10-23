import type { TFunction } from "i18next";
import { recommendationReasonInfo, normalizeRecommendationLogicKey } from "@/lib/recommendation-reason";

export type RecommendedItemLike = {
  score: number;
  logic: string;
  rank: number;
};

export type RecommendedItemsOriginSection<T extends RecommendedItemLike> = {
  key: string;
  title: string;
  items: T[];
};

const ORDERED_LOGIC_KEYS = [
  "achat_historique",
  "top_5_best_seller",
  "priorites_salon",
  "hors_salon",
] as const;

const ALWAYS_VISIBLE_LOGIC_KEYS = new Set<string>(["priorites_salon"]);

export const HISTORICAL_LOGIC_KEY = "achat_historique";
export const TOP_SELLER_LOGIC_KEY = "top_5_best_seller";
export const SALON_PRIORITIES_LOGIC_KEY = "priorites_salon";
export const HORS_SALON_LOGIC_KEY = "hors_salon";

export function logicShowsScoreColumn(sectionKey: string): boolean {
  const normalizedKey = normalizeRecommendationLogicKey(sectionKey);
  return (
    normalizedKey !== TOP_SELLER_LOGIC_KEY &&
    normalizedKey !== SALON_PRIORITIES_LOGIC_KEY &&
    normalizedKey !== HORS_SALON_LOGIC_KEY
  );
}

export function groupRecommendedItemsByOrigin<T extends RecommendedItemLike>(
  items: T[],
  t: TFunction<"exhibitors">,
): RecommendedItemsOriginSection<T>[] {
  const byLogic = new Map<string, T[]>();

  for (const item of items) {
    const key = normalizeRecommendationLogicKey(item.logic) || "__empty__";
    const list = byLogic.get(key) ?? [];
    list.push(item);
    byLogic.set(key, list);
  }

  for (const list of byLogic.values()) {
    list.sort((a, b) => a.rank - b.rank || b.score - a.score);
  }

  const sections: RecommendedItemsOriginSection<T>[] = [];

  for (const logicKey of ORDERED_LOGIC_KEYS) {
    const group = byLogic.get(logicKey);
    if (!group?.length && !ALWAYS_VISIBLE_LOGIC_KEYS.has(logicKey)) {
      continue;
    }
    const info = recommendationReasonInfo(logicKey, t);
    sections.push({
      key: logicKey,
      title: info?.label ?? logicKey,
      items: group ?? [],
    });
    byLogic.delete(logicKey);
  }

  const otherKeys = [...byLogic.keys()]
    .filter((k) => k !== "__empty__")
    .sort((a, b) => {
      const labelA = recommendationReasonInfo(a, t)?.label ?? a;
      const labelB = recommendationReasonInfo(b, t)?.label ?? b;
      return labelA.localeCompare(labelB, undefined, { sensitivity: "base" });
    });

  for (const logicKey of otherKeys) {
    const group = byLogic.get(logicKey);
    if (!group?.length) {
      continue;
    }
    const info = recommendationReasonInfo(logicKey, t);
    sections.push({
      key: logicKey,
      title: info?.label ?? logicKey,
      items: group,
    });
    byLogic.delete(logicKey);
  }

  const emptyGroup = byLogic.get("__empty__");
  if (emptyGroup?.length) {
    sections.push({
      key: "__empty__",
      title: t("detail.scoredProducts.sectionOther"),
      items: emptyGroup,
    });
  }

  return sections;
}
