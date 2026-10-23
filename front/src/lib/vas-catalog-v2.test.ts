import { describe, expect, it } from "vitest";
import {
  collectSubFamilies,
  dlcDaysFromToday,
  dlcUrgency,
  hasMeaningfulMargeInterneVas,
  priceCeiling,
  selectVisibleFamilies,
  variantStockState,
  type VasV2Family,
} from "@/lib/vas-catalog-v2";

const TODAY = new Date("2026-06-15T09:30:00");

function makeFamily(overrides: Partial<VasV2Family>): VasV2Family {
  return {
    id: "p:1",
    name: "Produit",
    familyShort: "Communication et Promotion",
    subFamily: "Visibilité",
    imageUrl: null,
    variants: [],
    minPrice: 100,
    maxPrice: 100,
    kpi: null,
    earliestDlcDays: null,
    availability: "open",
    ...overrides,
  };
}

describe("dlcDaysFromToday", () => {
  it("compte les jours jusqu'à une DLC ISO, en ignorant l'heure du jour", () => {
    expect(dlcDaysFromToday("2026-06-20", TODAY)).toBe(5);
    expect(dlcDaysFromToday("2026-06-15", TODAY)).toBe(0);
    expect(dlcDaysFromToday("2026-06-10", TODAY)).toBe(-5);
  });

  it("renvoie null pour une valeur absente ou non parsable", () => {
    expect(dlcDaysFromToday(null, TODAY)).toBeNull();
    expect(dlcDaysFromToday("", TODAY)).toBeNull();
    expect(dlcDaysFromToday("pas-une-date", TODAY)).toBeNull();
  });
});

describe("dlcUrgency", () => {
  it("classe les paliers d'urgence", () => {
    expect(dlcUrgency(-1)).toBe("closed");
    expect(dlcUrgency(0)).toBe("urgent");
    expect(dlcUrgency(7)).toBe("urgent");
    expect(dlcUrgency(8)).toBe("soon");
    expect(dlcUrgency(21)).toBe("soon");
    expect(dlcUrgency(22)).toBe("open");
    expect(dlcUrgency(null)).toBeNull();
  });
});

describe("variantStockState", () => {
  it("dérive l'état de stock du stock disponible", () => {
    expect(variantStockState(null)).toBe("unknown");
    expect(variantStockState(0)).toBe("out");
    expect(variantStockState(-2)).toBe("out");
    expect(variantStockState(5)).toBe("low");
    expect(variantStockState(42)).toBe("ok");
  });
});

describe("hasMeaningfulMargeInterneVas", () => {
  it("rejette l'absence de donnée et le \"0%\" Klipso par défaut", () => {
    expect(hasMeaningfulMargeInterneVas(null)).toBe(false);
    expect(hasMeaningfulMargeInterneVas(undefined)).toBe(false);
    expect(hasMeaningfulMargeInterneVas("")).toBe(false);
    expect(hasMeaningfulMargeInterneVas("   ")).toBe(false);
    expect(hasMeaningfulMargeInterneVas("0%")).toBe(false);
    expect(hasMeaningfulMargeInterneVas("0 %")).toBe(false);
    expect(hasMeaningfulMargeInterneVas("0,0%")).toBe(false);
    expect(hasMeaningfulMargeInterneVas("0.0%")).toBe(false);
    expect(hasMeaningfulMargeInterneVas("0")).toBe(false);
  });

  it("accepte toute autre valeur renseignée", () => {
    expect(hasMeaningfulMargeInterneVas("15%")).toBe(true);
    expect(hasMeaningfulMargeInterneVas("N/A")).toBe(true);
    expect(hasMeaningfulMargeInterneVas("10-20%")).toBe(true);
  });
});

describe("priceCeiling", () => {
  it("arrondit le prix max à la centaine supérieure (plancher 100)", () => {
    expect(priceCeiling([makeFamily({ maxPrice: 4250 })])).toBe(4300);
    expect(priceCeiling([makeFamily({ maxPrice: 0 })])).toBe(100);
    expect(priceCeiling([])).toBe(100);
  });
});

describe("collectSubFamilies", () => {
  it("liste les sous-familles dans l'ordre d'apparition avec leur compte", () => {
    const families = [
      makeFamily({ id: "a", subFamily: "Visibilité" }),
      makeFamily({ id: "b", subFamily: "Business" }),
      makeFamily({ id: "c", subFamily: "Visibilité" }),
    ];
    const subFamilies = collectSubFamilies(families);
    expect(subFamilies.map((s) => s.name)).toEqual(["Visibilité", "Business"]);
    expect(subFamilies[0].count).toBe(2);
    expect(subFamilies[1].count).toBe(1);
    expect(subFamilies[0].accent).not.toBe(subFamilies[1].accent);
  });

  it("relègue la sous-famille « Autre » (sans catégorie) en dernier", () => {
    const families = [
      makeFamily({ id: "a", subFamily: "Autre" }),
      makeFamily({ id: "b", subFamily: "Business" }),
      makeFamily({ id: "c", subFamily: "Visibilité" }),
    ];
    expect(collectSubFamilies(families).map((s) => s.name)).toEqual([
      "Business",
      "Visibilité",
      "Autre",
    ]);
  });
});

describe("selectVisibleFamilies", () => {
  const families = [
    makeFamily({ id: "a", name: "Kakémono", subFamily: "Visibilité", minPrice: 4900, maxPrice: 7500, earliestDlcDays: 10 }),
    makeFamily({ id: "b", name: "Emailing", subFamily: "Business", minPrice: 1900, maxPrice: 1900, earliestDlcDays: 3 }),
    makeFamily({ id: "c", name: "Story", subFamily: "Visibilité", minPrice: 1700, maxPrice: 1700, earliestDlcDays: null }),
  ];

  const base = { search: "", subFamilies: [], priceMin: 0, priceMax: 10000, sort: "dlc" as const };

  it("trie par urgence DLC (DLC absente reléguée en fin)", () => {
    const visible = selectVisibleFamilies(families, base);
    expect(visible.map((f) => f.id)).toEqual(["b", "a", "c"]);
  });

  it("trie par prix croissant et décroissant", () => {
    expect(
      selectVisibleFamilies(families, { ...base, sort: "price-asc" }).map((f) => f.id),
    ).toEqual(["c", "b", "a"]);
    expect(
      selectVisibleFamilies(families, { ...base, sort: "price-desc" }).map((f) => f.id),
    ).toEqual(["a", "b", "c"]);
  });

  it("filtre par sous-famille sélectionnée", () => {
    const visible = selectVisibleFamilies(families, {
      ...base,
      subFamilies: ["Business"],
    });
    expect(visible.map((f) => f.id)).toEqual(["b"]);
  });

  it("filtre par plage de prix (chevauchement min/max de la famille)", () => {
    const visible = selectVisibleFamilies(families, {
      ...base,
      priceMin: 0,
      priceMax: 2000,
    });
    expect(visible.map((f) => f.id).sort()).toEqual(["b", "c"]);
  });

  it("filtre par recherche texte sur le nom", () => {
    const visible = selectVisibleFamilies(families, { ...base, search: "kak" });
    expect(visible.map((f) => f.id)).toEqual(["a"]);
  });
});
