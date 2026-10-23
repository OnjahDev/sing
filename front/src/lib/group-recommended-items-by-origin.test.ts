import { describe, expect, it } from "vitest";
import {
  groupRecommendedItemsByOrigin,
  logicShowsScoreColumn,
  SALON_PRIORITIES_LOGIC_KEY,
} from "./group-recommended-items-by-origin";

const t = ((key: string) => key) as never;

describe("groupRecommendedItemsByOrigin", () => {
  it("regroupe les items par logic et conserve priorites_salon vide", () => {
    const sections = groupRecommendedItemsByOrigin(
      [
        {
          __typename: "ExhibitorRecommendedProductItem" as const,
          rank: 1,
          score: 5.66,
          logic: "achat_historique",
        },
        {
          __typename: "ExhibitorRecommendedGroupItem" as const,
          rank: 2,
          score: 2.83,
          logic: "achat_historique",
        },
      ],
      t,
    );

    const historical = sections.find((section) => section.key === "achat_historique");
    const priorities = sections.find(
      (section) => section.key === SALON_PRIORITIES_LOGIC_KEY,
    );

    expect(historical?.items).toHaveLength(2);
    expect(priorities?.items).toEqual([]);
  });

  it("normalise top_best_seller vers top_5_best_seller avec titre et ordre canonique", () => {
    const sections = groupRecommendedItemsByOrigin(
      [
        {
          __typename: "ExhibitorRecommendedProductItem" as const,
          rank: 1,
          score: 1,
          logic: "top_best_seller",
        },
      ],
      t,
    );

    const bestSeller = sections.find((section) => section.key === "top_5_best_seller");
    expect(bestSeller?.items).toHaveLength(1);
    expect(bestSeller?.title).toBe("detail.scoredProducts.reason.bestSeller");
  });
});

describe("logicShowsScoreColumn", () => {
  it("masque le score pour best seller, priorités salon et hors salon", () => {
    expect(logicShowsScoreColumn("top_5_best_seller")).toBe(false);
    expect(logicShowsScoreColumn("top_best_seller")).toBe(false);
    expect(logicShowsScoreColumn("priorites_salon")).toBe(false);
    expect(logicShowsScoreColumn("hors_salon")).toBe(false);
    expect(logicShowsScoreColumn("achat_historique")).toBe(true);
  });
});
