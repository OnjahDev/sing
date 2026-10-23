import type {
  VasCatalogGroupFieldsFragment,
  VasCatalogProductFieldsFragment,
} from "@comexposium_vas/graphql";
import type { AppLocale } from "@/providers/locale-context";
import {
  productDescription,
  productDisplayName,
} from "@/components/vas/product-display-name";
import { resolveApiAssetUrl, resolveProductPreviewUrl } from "@/lib/api-base";
import { parseMoneyAmount } from "@/lib/format-money";
import {
  isOtherVasCategory,
  type VasCatalogTreeData,
  type VasCatalogTreeItem,
} from "@/lib/vas-catalog-tree-utils";

/** Variante (= format) d'une famille produit : un `Product` du catalogue. */
export type VasV2Variant = VasCatalogProductFieldsFragment;

/**
 * Famille produit pour la vue catalogue V2 : un `ProductGroup` regroupant ses formats,
 * ou un `Product` isolé ramené à une famille mono-format. Porte sa sous-famille (section
 * dynamique) et les agrégats utiles au tri/filtre.
 */
export type VasV2Family = {
  /** Identifiant stable et préfixé par type (évite toute collision group/product). */
  id: string;
  name: string;
  description?: string;
  familyShort: string;
  subFamily: string;
  imageUrl: string | null;
  /** Formats triés par prix de vente croissant. */
  variants: VasV2Variant[];
  minPrice: number;
  maxPrice: number;
  /** KPI digitaux (texte Klipso) du premier format qui en porte un, sinon `null`. */
  kpi: string | null;
  /** Plus proche DLC à venir (en jours), `null` si aucun format n'a de DLC future. */
  earliestDlcDays: number | null;
  /** Disponibilité agrégée : commandable, épuisée (stock) ou clôturée (DLC dépassée). */
  availability: VasV2Availability;
};

export type VasV2Availability = "open" | "out" | "closed";

const MS_PER_DAY = 86_400_000;

/** Nombre de jours (entier, signé) entre aujourd'hui et une DLC ISO `YYYY-MM-DD`. */
export function dlcDaysFromToday(
  iso: string | null | undefined,
  today: Date,
): number | null {
  if (!iso) {
    return null;
  }
  const due = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(due.getTime())) {
    return null;
  }
  const midnight = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  return Math.round((due.getTime() - midnight.getTime()) / MS_PER_DAY);
}

export type DlcUrgency = "closed" | "urgent" | "soon" | "open";

/** Palier d'urgence d'une DLC : clôturée, urgente (≤7j), proche (≤21j) ou ouverte. */
export function dlcUrgency(days: number | null): DlcUrgency | null {
  if (days === null) {
    return null;
  }
  if (days < 0) {
    return "closed";
  }
  if (days <= 7) {
    return "urgent";
  }
  if (days <= 21) {
    return "soon";
  }
  return "open";
}

/**
 * `margeInterneVas` (texte libre Klipso) : une absence de donnée y est renseignée comme
 * "0%" plutôt que vide. On l'assimile donc à "pas de donnée" au même titre qu'une chaîne vide.
 */
export function hasMeaningfulMargeInterneVas(
  margeInterneVas: string | null | undefined,
): boolean {
  const trimmed = margeInterneVas?.trim();
  if (!trimmed) {
    return false;
  }
  return !/^0+([.,]0+)?\s*%?$/.test(trimmed);
}

export type StockState = "out" | "low" | "ok" | "unknown";

/** État de stock d'un format à partir du stock disponible (`null` = non géré). */
export function variantStockState(
  stockDisponible: number | null | undefined,
): StockState {
  if (stockDisponible == null) {
    return "unknown";
  }
  if (stockDisponible <= 0) {
    return "out";
  }
  if (stockDisponible < 10) {
    return "low";
  }
  return "ok";
}

function earliestUpcomingDlcDays(
  variants: VasV2Variant[],
  today: Date,
): number | null {
  let earliest: number | null = null;
  for (const variant of variants) {
    const days = dlcDaysFromToday(variant.dateLimiteCommandeVas, today);
    if (days === null || days < 0) {
      continue;
    }
    earliest = earliest === null ? days : Math.min(earliest, days);
  }
  return earliest;
}

function familyAvailability(
  variants: VasV2Variant[],
  today: Date,
): VasV2Availability {
  const orderable = variants.some((variant) => {
    const stockOk =
      variant.stockDisponible == null || variant.stockDisponible > 0;
    const days = dlcDaysFromToday(variant.dateLimiteCommandeVas, today);
    const dlcOk = days == null || days >= 0;
    return stockOk && dlcOk;
  });
  if (orderable) {
    return "open";
  }
  const allOutOfStock = variants.every(
    (variant) => variant.stockDisponible != null && variant.stockDisponible <= 0,
  );
  return allOutOfStock ? "out" : "closed";
}

function firstKpi(variants: VasV2Variant[]): string | null {
  for (const variant of variants) {
    const kpi = variant.kpiDigitaux?.trim();
    if (kpi) {
      return kpi;
    }
  }
  return null;
}

function sortVariantsByPrice(variants: VasV2Variant[]): VasV2Variant[] {
  return [...variants].sort(
    (a, b) => parseMoneyAmount(a.basePrice) - parseMoneyAmount(b.basePrice),
  );
}

function buildFamilyFromGroup(
  group: VasCatalogGroupFieldsFragment,
  familyShort: string,
  subFamily: string,
  locale: AppLocale,
  today: Date,
): VasV2Family {
  const variants = sortVariantsByPrice(group.products);
  const prices = variants.map((v) => parseMoneyAmount(v.basePrice));
  const imageUrl =
    group.image?.url != null
      ? resolveApiAssetUrl(group.image.url)
      : resolveProductPreviewUrl(variants[0]?.primaryImageUrl);
  return {
    id: `g:${group.id}`,
    name: group.nameFr,
    description: productDescription(locale, {
      descriptionFr: group.descriptionFr,
      descriptionEn: group.descriptionEn,
    }),
    familyShort,
    subFamily,
    imageUrl,
    variants,
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
    kpi: firstKpi(variants),
    earliestDlcDays: earliestUpcomingDlcDays(variants, today),
    availability: familyAvailability(variants, today),
  };
}

function buildFamilyFromProduct(
  product: VasCatalogProductFieldsFragment,
  familyShort: string,
  subFamily: string,
  locale: AppLocale,
  today: Date,
): VasV2Family {
  const price = parseMoneyAmount(product.basePrice);
  return {
    id: `p:${product.id}`,
    name: productDisplayName(locale, product),
    description: productDescription(locale, product),
    familyShort,
    subFamily,
    imageUrl: resolveProductPreviewUrl(product.primaryImageUrl),
    variants: [product],
    minPrice: price,
    maxPrice: price,
    kpi: firstKpi([product]),
    earliestDlcDays: earliestUpcomingDlcDays([product], today),
    availability: familyAvailability([product], today),
  };
}

/** Aplatit l'arbre catalogue en une liste de familles produit, sous-famille portée. */
export function flattenTreeToFamilies(
  tree: VasCatalogTreeData,
  locale: AppLocale,
  today: Date,
): VasV2Family[] {
  const families: VasV2Family[] = [];
  for (const category of tree) {
    for (const subFamily of category.subFamilies) {
      for (const subSubFamily of subFamily.subSubFamilies) {
        for (const item of subSubFamily.items as VasCatalogTreeItem[]) {
          if (item.__typename === "ProductGroup") {
            families.push(
              buildFamilyFromGroup(
                item,
                category.familyShort,
                subFamily.name,
                locale,
                today,
              ),
            );
          } else if (item.__typename === "Product") {
            families.push(
              buildFamilyFromProduct(
                item,
                category.familyShort,
                subFamily.name,
                locale,
                today,
              ),
            );
          }
        }
      }
    }
  }
  return families;
}

export type VasV2SubFamily = {
  name: string;
  count: number;
  /** Variable CSS d'accent (palette dérivée de la marque), assignée par ordre d'apparition. */
  accent: string;
};

/** Palette d'accents par sous-famille, dérivée du thème (teinte de marque). */
const SUB_FAMILY_ACCENTS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

/** Accent stable d'une sous-famille (cyclique sur la palette). */
export function subFamilyAccent(index: number): string {
  return SUB_FAMILY_ACCENTS[index % SUB_FAMILY_ACCENTS.length];
}

/**
 * Sous-familles présentes (ordre d'apparition), avec compte et accent dédié.
 * La sous-famille fourre-tout « Autre » (produits sans catégorie) est toujours reléguée
 * en dernier, comme le fait le back pour l'arbre catalogue.
 */
export function collectSubFamilies(families: VasV2Family[]): VasV2SubFamily[] {
  const order: string[] = [];
  const counts = new Map<string, number>();
  for (const family of families) {
    if (!counts.has(family.subFamily)) {
      order.push(family.subFamily);
    }
    counts.set(family.subFamily, (counts.get(family.subFamily) ?? 0) + 1);
  }
  // Tri stable : « Autre » en fin, ordre d'apparition conservé pour le reste.
  order.sort((a, b) => Number(isOtherVasCategory(a)) - Number(isOtherVasCategory(b)));
  return order.map((name, index) => ({
    name,
    count: counts.get(name) ?? 0,
    accent: subFamilyAccent(index),
  }));
}

export type VasV2Sort =
  | "dlc"
  | "price-asc"
  | "price-desc"
  | "name";

/** Borne haute du filtre prix, arrondie à la centaine supérieure. */
export function priceCeiling(families: VasV2Family[]): number {
  const max = families.reduce((acc, f) => Math.max(acc, f.maxPrice), 0);
  return Math.max(100, Math.ceil(max / 100) * 100);
}

type VasV2FilterState = {
  search: string;
  subFamilies: string[];
  priceMin: number;
  priceMax: number;
  sort: VasV2Sort;
};

function familySearchHaystack(family: VasV2Family): string {
  return [
    family.name,
    family.description ?? "",
    family.subFamily,
    family.familyShort,
    ...family.variants.flatMap((v) => [v.nameFr, v.nameEn, v.code]),
  ]
    .join(" ")
    .toLowerCase();
}

const SORTERS: Record<
  VasV2Sort,
  (a: VasV2Family, b: VasV2Family) => number
> = {
  dlc: (a, b) =>
    (a.earliestDlcDays ?? Number.POSITIVE_INFINITY) -
    (b.earliestDlcDays ?? Number.POSITIVE_INFINITY),
  "price-asc": (a, b) => a.minPrice - b.minPrice,
  "price-desc": (a, b) => b.minPrice - a.minPrice,
  name: (a, b) => a.name.localeCompare(b.name),
};

/** Applique recherche, filtre sous-familles, plage de prix et tri. */
export function selectVisibleFamilies(
  families: VasV2Family[],
  state: VasV2FilterState,
): VasV2Family[] {
  const query = state.search.trim().toLowerCase();
  const subFamilySet = new Set(state.subFamilies);
  const filtered = families.filter((family) => {
    if (subFamilySet.size > 0 && !subFamilySet.has(family.subFamily)) {
      return false;
    }
    if (family.minPrice > state.priceMax || family.maxPrice < state.priceMin) {
      return false;
    }
    if (query && !familySearchHaystack(family).includes(query)) {
      return false;
    }
    return true;
  });
  return filtered.sort(SORTERS[state.sort]);
}
