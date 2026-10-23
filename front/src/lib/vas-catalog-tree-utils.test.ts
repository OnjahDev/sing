import { describe, expect, it } from "vitest";
import {
  VAS_FILTER_ALL,
  VAS_URL_CATEGORY,
  VAS_URL_SUB_FAMILY,
  VAS_URL_SUB_SUB_FAMILY,
  buildCatalogFilterSearchParams,
  filterTreeByCatalogFilters,
  filtersForSubFamily,
  filtersForSubSubFamily,
  normalizeCatalogFilters,
  resolveFiltersFromSelection,
  type VasCatalogTreeData,
} from "./vas-catalog-tree-utils";

const sampleTree = [
  {
    familyShort: "Communication et Promotion",
    subFamilies: [
      {
        name: "Business",
        subSubFamilies: [
          { name: "Campagnes digitales de Display", items: [] },
          { name: "Signalétique d'orientation intérieure", items: [] },
        ],
        productCount: 2,
      },
      {
        name: "Visibilité",
        subSubFamilies: [
          { name: "Catalogues et guides", items: [] },
        ],
        productCount: 1,
      },
    ],
    productCount: 3,
    groupCount: 0,
  },
] as VasCatalogTreeData;

describe("vas-catalog-tree-utils filters", () => {
  it("écrit les filtres parents dans l'URL", () => {
    const params = buildCatalogFilterSearchParams(
      new URLSearchParams(),
      filtersForSubSubFamily(
        "Communication et Promotion",
        "Business",
        "Campagnes digitales de Display",
      ),
    );

    expect(params.get(VAS_URL_CATEGORY)).toBe("Communication et Promotion");
    expect(params.get(VAS_URL_SUB_FAMILY)).toBe("Business");
    expect(params.get(VAS_URL_SUB_SUB_FAMILY)).toBe(
      "Campagnes digitales de Display",
    );
  });

  it("résout les parents à partir d'une sous-sous-famille seule", () => {
    const normalized = normalizeCatalogFilters(sampleTree, {
      category: VAS_FILTER_ALL,
      subFamily: VAS_FILTER_ALL,
      subSubFamily: "Catalogues et guides",
    });

    expect(normalized).toEqual({
      category: "Communication et Promotion",
      subFamily: "Visibilité",
      subSubFamily: "Catalogues et guides",
    });
  });

  it("conserve la catégorie quand on remet la sous-famille à Toutes", () => {
    const resolved = resolveFiltersFromSelection(sampleTree, {
      category: "Communication et Promotion",
    });

    expect(resolved).toEqual({
      category: "Communication et Promotion",
      subFamily: VAS_FILTER_ALL,
      subSubFamily: VAS_FILTER_ALL,
    });
  });

  it("conserve catégorie et sous-famille quand on remet la sous-sous-famille à Toutes", () => {
    const resolved = resolveFiltersFromSelection(sampleTree, {
      category: "Communication et Promotion",
      subFamily: "Business",
    });

    expect(resolved).toEqual({
      category: "Communication et Promotion",
      subFamily: "Business",
      subSubFamily: VAS_FILTER_ALL,
    });
  });

  it("résout catégorie et sous-famille depuis une sélection partielle", () => {
    const resolved = resolveFiltersFromSelection(sampleTree, {
      subSubFamily: "Signalétique d'orientation intérieure",
    });

    expect(resolved).toEqual({
      category: "Communication et Promotion",
      subFamily: "Business",
      subSubFamily: "Signalétique d'orientation intérieure",
    });
  });

  it("filtre l'arbre côté client par sous-famille", () => {
    const filtered = filterTreeByCatalogFilters(
      sampleTree,
      filtersForSubFamily("Communication et Promotion", "Business"),
    );

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.subFamilies).toHaveLength(1);
    expect(filtered[0]?.subFamilies[0]?.name).toBe("Business");
    expect(filtered[0]?.subFamilies[0]?.subSubFamilies).toHaveLength(2);
  });
});
