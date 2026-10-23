import { describe, expect, it } from "vitest";
import { buildVasCatalogBreadcrumbSegments } from "@/lib/vas-catalog-breadcrumb";

describe("buildVasCatalogBreadcrumbSegments", () => {
  it("retourne une liste vide sans fil visible", () => {
    expect(buildVasCatalogBreadcrumbSegments(null)).toEqual([]);
  });

  it("inclut catégorie, sous-famille et sous-sous-famille du scroll actif", () => {
    const segments = buildVasCatalogBreadcrumbSegments({
      category: "Visibilité",
      subFamily: "Catalogues et guides",
      subSubFamily: "Guide de visite",
    });

    expect(segments.map((segment) => segment.label)).toEqual([
      "Visibilité",
      "Catalogues et guides",
      "Guide de visite",
    ]);
    expect(segments.map((segment) => segment.level)).toEqual([
      "category",
      "subFamily",
      "subSubFamily",
    ]);
  });

  it("n'inclut que la catégorie quand seule la section catégorie est active", () => {
    const segments = buildVasCatalogBreadcrumbSegments({
      category: "Business",
    });

    expect(segments).toHaveLength(1);
    expect(segments[0]?.label).toBe("Business");
  });
});
