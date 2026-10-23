import { describe, expect, it } from "vitest";
import {
  categoryTagKey,
  groupRecommendedItemsByCategoryTag,
} from "./group-recommended-items-by-category-tag";

describe("groupRecommendedItemsByCategoryTag", () => {
  it("regroupe par sous-famille et sous-sous-famille", () => {
    const groups = groupRecommendedItemsByCategoryTag([
      {
        rank: 2,
        score: 1,
        sousFamille: "Pub",
        sousSousFamille: "Web",
      },
      {
        rank: 1,
        score: 2,
        sousFamille: "Obj",
        sousSousFamille: null,
      },
      {
        rank: 3,
        score: 0.5,
        sousFamille: "Pub",
        sousSousFamille: "Web",
      },
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0]?.sousFamille).toBe("Obj");
    expect(groups[0]?.items.map((i) => i.rank)).toEqual([1]);
    expect(groups[1]?.sousFamille).toBe("Pub");
    expect(groups[1]?.sousSousFamille).toBe("Web");
    expect(groups[1]?.items.map((i) => i.rank)).toEqual([2, 3]);
  });

  it("place les items sans catégorie en dernier", () => {
    const groups = groupRecommendedItemsByCategoryTag([
      { rank: 1, score: 1, sousFamille: null, sousSousFamille: null },
      { rank: 2, score: 1, sousFamille: "A", sousSousFamille: null },
    ]);

    expect(groups[0]?.sousFamille).toBe("A");
    expect(groups[1]?.sousFamille).toBeNull();
  });
});

describe("categoryTagKey", () => {
  it("normalise les espaces", () => {
    expect(categoryTagKey("  Pub ", " Web ")).toBe(
      categoryTagKey("Pub", "Web"),
    );
  });
});
