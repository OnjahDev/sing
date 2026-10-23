import type { VasCatalogTreeQuery } from "@comexposium_vas/graphql";
import { stripProductDescriptionText } from "@/lib/strip-product-description";

export const VAS_FILTER_ALL = "Toutes";

export const VAS_URL_CATEGORY = "category";
export const VAS_URL_SUB_FAMILY = "subFamily";
export const VAS_URL_SUB_SUB_FAMILY = "subSubFamily";

export type VasCatalogFilters = {
  category: string;
  subFamily: string;
  subSubFamily: string;
};

export type VasCatalogFilterPath = Partial<
  Pick<VasCatalogFilters, "category" | "subFamily" | "subSubFamily">
>;

export type VasCatalogFilterOption = {
  value: string;
  label: string;
  path: VasCatalogFilterPath;
};

export type VasCatalogTreeData = VasCatalogTreeQuery["vasCatalogTree"];

export type VasCatalogTreeItem =
  VasCatalogTreeData[number]["subFamilies"][number]["subSubFamilies"][number]["items"][number];

export function filterValueForApi(value: string | null | undefined): string | null {
  const t = value?.trim();
  if (!t || t === VAS_FILTER_ALL) {
    return null;
  }
  return t;
}

export function readCatalogFilters(
  searchParams: URLSearchParams,
): VasCatalogFilters {
  return {
    category: searchParams.get(VAS_URL_CATEGORY) ?? VAS_FILTER_ALL,
    subFamily: searchParams.get(VAS_URL_SUB_FAMILY) ?? VAS_FILTER_ALL,
    subSubFamily: searchParams.get(VAS_URL_SUB_SUB_FAMILY) ?? VAS_FILTER_ALL,
  };
}

export function buildCatalogFilterSearchParams(
  current: URLSearchParams,
  filters: VasCatalogFilters,
): URLSearchParams {
  const next = new URLSearchParams(current);
  const entries: [string, string][] = [
    [VAS_URL_CATEGORY, filters.category],
    [VAS_URL_SUB_FAMILY, filters.subFamily],
    [VAS_URL_SUB_SUB_FAMILY, filters.subSubFamily],
  ];

  for (const [key, value] of entries) {
    if (value === VAS_FILTER_ALL) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
  }

  return next;
}

function withAllFilters(
  path: VasCatalogFilterPath,
): VasCatalogFilters {
  return {
    category: path.category ?? VAS_FILTER_ALL,
    subFamily: path.subFamily ?? VAS_FILTER_ALL,
    subSubFamily: path.subSubFamily ?? VAS_FILTER_ALL,
  };
}

export function filtersForCategory(category: string): VasCatalogFilters {
  return {
    category,
    subFamily: VAS_FILTER_ALL,
    subSubFamily: VAS_FILTER_ALL,
  };
}

export function filtersForSubFamily(
  category: string,
  subFamily: string,
): VasCatalogFilters {
  return {
    category,
    subFamily,
    subSubFamily: VAS_FILTER_ALL,
  };
}

export function filtersForSubSubFamily(
  category: string,
  subFamily: string,
  subSubFamily: string,
): VasCatalogFilters {
  return {
    category,
    subFamily,
    subSubFamily,
  };
}

export function resolveFiltersFromSelection(
  tree: VasCatalogTreeData,
  path: VasCatalogFilterPath,
): VasCatalogFilters {
  if (path.subSubFamily && path.subSubFamily !== VAS_FILTER_ALL) {
    const resolved = findSubSubFamilyPath(tree, path.subSubFamily, {
      category: path.category,
      subFamily: path.subFamily,
    });
    if (resolved) {
      return withAllFilters(resolved);
    }
  }

  if (path.subFamily && path.subFamily !== VAS_FILTER_ALL) {
    const resolved = findSubFamilyPath(tree, path.subFamily, path.category);
    if (resolved) {
      return withAllFilters(resolved);
    }
  }

  if (path.category && path.category !== VAS_FILTER_ALL) {
    return filtersForCategory(path.category);
  }

  return {
    category: VAS_FILTER_ALL,
    subFamily: VAS_FILTER_ALL,
    subSubFamily: VAS_FILTER_ALL,
  };
}

export function normalizeCatalogFilters(
  tree: VasCatalogTreeData,
  filters: VasCatalogFilters,
): VasCatalogFilters {
  if (filters.category === VAS_FILTER_ALL) {
    if (filters.subFamily !== VAS_FILTER_ALL) {
      const resolved = findSubFamilyPath(tree, filters.subFamily);
      if (resolved?.category) {
        return withAllFilters({
          category: resolved.category,
          subFamily: filters.subFamily,
          subSubFamily: filters.subSubFamily,
        });
      }
    }

    if (filters.subSubFamily !== VAS_FILTER_ALL) {
      const resolved = findSubSubFamilyPath(tree, filters.subSubFamily, {
        subFamily: filters.subFamily !== VAS_FILTER_ALL ? filters.subFamily : undefined,
      });
      if (resolved) {
        return withAllFilters(resolved);
      }
    }

    return filters;
  }

  if (filters.subSubFamily !== VAS_FILTER_ALL) {
    const resolved = findSubSubFamilyPath(tree, filters.subSubFamily, {
      category: filters.category,
      subFamily: filters.subFamily !== VAS_FILTER_ALL ? filters.subFamily : undefined,
    });
    if (resolved) {
      return withAllFilters(resolved);
    }
  }

  if (filters.subFamily !== VAS_FILTER_ALL) {
    const resolved = findSubFamilyPath(
      tree,
      filters.subFamily,
      filters.category,
    );
    if (resolved) {
      return withAllFilters({
        ...resolved,
        subSubFamily: filters.subSubFamily,
      });
    }
  }

  return filters;
}

export function buildCategoryFilterOptions(
  tree: VasCatalogTreeData,
): VasCatalogFilterOption[] {
  return tree.map((category) => ({
    value: category.familyShort,
    label: category.familyShort,
    path: { category: category.familyShort },
  }));
}

export function buildSubFamilyFilterOptions(
  tree: VasCatalogTreeData,
  category: string,
): VasCatalogFilterOption[] {
  const source =
    category === VAS_FILTER_ALL
      ? tree
      : tree.filter((item) => item.familyShort === category);

  const options = source.flatMap((item) =>
    item.subFamilies.map((subFamily) => ({
      value: subFamily.name,
      label: subFamily.name,
      path: {
        category: item.familyShort,
        subFamily: subFamily.name,
      },
    })),
  );

  return disambiguateFilterOptionLabels(options);
}

export function buildSubSubFamilyFilterOptions(
  tree: VasCatalogTreeData,
  category: string,
  subFamily: string,
): VasCatalogFilterOption[] {
  const source =
    category === VAS_FILTER_ALL
      ? tree
      : tree.filter((item) => item.familyShort === category);

  const options = source.flatMap((item) =>
    item.subFamilies
      .filter(
        (sf) => subFamily === VAS_FILTER_ALL || sf.name === subFamily,
      )
      .flatMap((sf) =>
        sf.subSubFamilies.map((subSub) => ({
          value: subSub.name,
          label: subSub.name,
          path: {
            category: item.familyShort,
            subFamily: sf.name,
            subSubFamily: subSub.name,
          },
        })),
      ),
  );

  return disambiguateFilterOptionLabels(options);
}

function disambiguateFilterOptionLabels(
  options: VasCatalogFilterOption[],
): VasCatalogFilterOption[] {
  const counts = new Map<string, number>();
  for (const option of options) {
    counts.set(option.value, (counts.get(option.value) ?? 0) + 1);
  }

  return options.map((option) => {
    if ((counts.get(option.value) ?? 0) <= 1) {
      return option;
    }

    const parts = [
      option.path.category,
      option.path.subFamily,
    ].filter(Boolean);

    return {
      ...option,
      label: parts.length > 0 ? `${option.value} (${parts.join(" › ")})` : option.value,
    };
  });
}

function findSubFamilyPath(
  tree: VasCatalogTreeData,
  subFamily: string,
  categoryHint?: string,
): VasCatalogFilterPath | null {
  for (const category of tree) {
    if (categoryHint && category.familyShort !== categoryHint) {
      continue;
    }
    const match = category.subFamilies.find((sf) => sf.name === subFamily);
    if (match) {
      return {
        category: category.familyShort,
        subFamily: match.name,
      };
    }
  }
  return null;
}

function findSubSubFamilyPath(
  tree: VasCatalogTreeData,
  subSubFamily: string,
  hints?: VasCatalogFilterPath,
): VasCatalogFilterPath | null {
  for (const category of tree) {
    if (hints?.category && category.familyShort !== hints.category) {
      continue;
    }
    for (const subFamily of category.subFamilies) {
      if (hints?.subFamily && subFamily.name !== hints.subFamily) {
        continue;
      }
      const match = subFamily.subSubFamilies.find(
        (ssf) => ssf.name === subSubFamily,
      );
      if (match) {
        return {
          category: category.familyShort,
          subFamily: subFamily.name,
          subSubFamily: match.name,
        };
      }
    }
  }
  return null;
}

/** Catégorie « fourre-tout » renvoyée par le back pour les produits sans catégorie. */
export const VAS_CATALOG_OTHER_CATEGORY = "Autre";

/** Un niveau « Autre » est rendu transparent (sans header) pour éviter la redondance. */
export function isOtherVasCategory(name: string): boolean {
  return name.trim() === VAS_CATALOG_OTHER_CATEGORY;
}

export function categoryIconLabel(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed === "—") {
    return "?";
  }
  return trimmed.charAt(0).toUpperCase();
}

function plainDesc(value: string | null | undefined): string {
  if (!value?.trim()) {
    return "";
  }
  return stripProductDescriptionText(value);
}

function itemSearchHaystack(item: VasCatalogTreeItem): string {
  if (item.__typename === "ProductGroup") {
    const parts = [
      item.nameFr,
      plainDesc(item.descriptionFr),
      plainDesc(item.descriptionEn),
      ...item.products.flatMap((p) => [
        p.nameFr,
        p.nameEn,
        p.code,
        p.type,
      ]),
    ];
    return parts.join(" ").toLowerCase();
  }
  return [
    item.nameFr,
    item.nameEn,
    item.code,
    item.type,
    plainDesc(item.descriptionFr),
    plainDesc(item.descriptionEn),
  ]
    .join(" ")
    .toLowerCase();
}

function countProductsInTreeItems(
  items: VasCatalogTreeItem[],
): number {
  return items.reduce((acc, item) => {
    if (item.__typename === "ProductGroup") {
      return acc + item.products.length;
    }
    return acc + 1;
  }, 0);
}

function countGroupsInSubSubFamilies(
  subSubFamilies: VasCatalogTreeData[number]["subFamilies"][number]["subSubFamilies"],
): number {
  return subSubFamilies.reduce(
    (acc, ssf) =>
      acc + ssf.items.filter((item) => item.__typename === "ProductGroup").length,
    0,
  );
}

function mapTreeWithCounts(
  tree: VasCatalogTreeData,
  mapSubFamilies: (
    subFamilies: VasCatalogTreeData[number]["subFamilies"],
  ) => VasCatalogTreeData[number]["subFamilies"],
): VasCatalogTreeData {
  return tree
    .map((category) => {
      const subFamilies = mapSubFamilies(category.subFamilies).filter(
        (sf) => sf.subSubFamilies.length > 0,
      );
      const productCount = subFamilies.reduce((acc, sf) => acc + sf.productCount, 0);
      const groupCount = subFamilies.reduce(
        (acc, sf) => acc + countGroupsInSubSubFamilies(sf.subSubFamilies),
        0,
      );
      return { ...category, subFamilies, productCount, groupCount };
    })
    .filter((category) => category.subFamilies.length > 0);
}

/** Filtre l'arbre complet côté client (évite un second aller-retour réseau à chaque pill). */
export function filterTreeByCatalogFilters(
  tree: VasCatalogTreeData,
  filters: VasCatalogFilters,
): VasCatalogTreeData {
  const { category, subFamily, subSubFamily } = filters;
  if (
    category === VAS_FILTER_ALL &&
    subFamily === VAS_FILTER_ALL &&
    subSubFamily === VAS_FILTER_ALL
  ) {
    return tree;
  }

  let categories = tree;
  if (category !== VAS_FILTER_ALL) {
    categories = categories.filter((c) => c.familyShort === category);
  }

  return mapTreeWithCounts(categories, (subFamilies) => {
    let scoped = subFamilies;
    if (subFamily !== VAS_FILTER_ALL) {
      scoped = scoped.filter((sf) => sf.name === subFamily);
    }

    return scoped.map((sf) => {
      let subSubFamilies = sf.subSubFamilies;
      if (subSubFamily !== VAS_FILTER_ALL) {
        subSubFamilies = subSubFamilies.filter((ssf) => ssf.name === subSubFamily);
      }
      const productCount = subSubFamilies.reduce(
        (acc, ssf) => acc + countProductsInTreeItems(ssf.items),
        0,
      );
      return { ...sf, subSubFamilies, productCount };
    });
  });
}

export function filterTreeBySearch(
  tree: VasCatalogTreeData,
  search: string,
): VasCatalogTreeData {
  const q = search.trim().toLowerCase();
  if (!q) {
    return tree;
  }

  return mapTreeWithCounts(tree, (subFamilies) =>
    subFamilies.map((subFamily) => {
      const subSubFamilies = subFamily.subSubFamilies
        .map((subSub) => ({
          ...subSub,
          items: subSub.items.filter((item) => itemSearchHaystack(item).includes(q)),
        }))
        .filter((subSub) => subSub.items.length > 0);
      const productCount = subSubFamilies.reduce(
        (acc, ssf) => acc + countProductsInTreeItems(ssf.items),
        0,
      );
      return { ...subFamily, subSubFamilies, productCount };
    }),
  );
}
