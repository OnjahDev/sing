import { describe, expect, it } from "vitest";
import {
  groupRecommendedItemsBySousFamille,
  sousFamilleKey,
} from "./group-recommended-items-by-sous-famille";

describe("groupRecommendedItemsBySousFamille", () => {
  it("regroupe par sousFamille (Business, Visibilité, …)", () => {
    const groups = groupRecommendedItemsBySousFamille([
      {
        rank: 2,
        score: 1,
        sousFamille: "Visibilité",
      },
      {
        rank: 1,
        score: 2,
        sousFamille: "Business",
      },
      {
        rank: 3,
        score: 0.5,
        sousFamille: "Visibilité",
      },
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0]?.sousFamille).toBe("Business");
    expect(groups[0]?.items.map((i) => i.rank)).toEqual([1]);
    expect(groups[1]?.sousFamille).toBe("Visibilité");
    expect(groups[1]?.items.map((i) => i.rank)).toEqual([2, 3]);
  });

  it("ordonne Business avant Visibilité avant Expérience", () => {
    const groups = groupRecommendedItemsBySousFamille([
      { rank: 1, score: 1, sousFamille: "Expérience" },
      { rank: 2, score: 1, sousFamille: "Business" },
      { rank: 3, score: 1, sousFamille: "Visibilité" },
    ]);

    expect(groups.map((g) => g.sousFamille)).toEqual([
      "Business",
      "Visibilité",
      "Expérience",
    ]);
  });

  it("place les items sans pilier en dernier", () => {
    const groups = groupRecommendedItemsBySousFamille([
      { rank: 1, score: 1, sousFamille: null },
      { rank: 2, score: 1, sousFamille: "Business" },
    ]);

    expect(groups[0]?.sousFamille).toBe("Business");
    expect(groups[1]?.sousFamille).toBeNull();
  });
});

describe("sousFamilleKey", () => {
  it("normalise les espaces", () => {
    expect(sousFamilleKey("  Business ")).toBe(sousFamilleKey("Business"));
  });
});
