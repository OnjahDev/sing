import { Injectable } from '@nestjs/common';
import type { Image, Product, ProductGroup } from '@prisma/client';
import {
  ProductCatalogService,
  productAvailableForAnalysisWhere,
  type ProductWithImage,
} from './product-catalog.service';
import { PrismaService } from '../prisma/prisma.service';

export type ProductGroupWithImage = ProductGroup & {
  image: Image | null;
  products: Product[];
};

export type VasCatalogTreeItemNode = ProductGroupWithImage | ProductWithImage;

export type VasCatalogTreeSubSubFamilyNode = {
  name: string;
  items: VasCatalogTreeItemNode[];
};

export type VasCatalogTreeSubFamilyNode = {
  name: string;
  subSubFamilies: VasCatalogTreeSubSubFamilyNode[];
  productCount: number;
};

export type VasCatalogTreeCategoryNode = {
  familyShort: string;
  subFamilies: VasCatalogTreeSubFamilyNode[];
  productCount: number;
  groupCount: number;
};

const OTHER_CATEGORY = 'Autre';

/** Libellé de catégorie VAS, avec repli « Autre » quand le niveau n'est pas renseigné. */
export function vasCatalogCategoryLabel(
  value: string | null | undefined,
): string {
  return value?.trim() || OTHER_CATEGORY;
}

/** Tri des catégories VAS : « Autre » (non renseigné) toujours en dernier. */
export function compareVasCategoryNames(a: string, b: string): number {
  const aOther = a === OTHER_CATEGORY;
  const bOther = b === OTHER_CATEGORY;
  if (aOther !== bOther) {
    return aOther ? 1 : -1;
  }
  return a.localeCompare(b, 'fr');
}

@Injectable()
export class VasCatalogTreeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ProductCatalogService,
  ) {}

  async buildTree(filters: {
    sessionId: string;
    category?: string | null;
    subFamily?: string | null;
    subSubFamily?: string | null;
  }): Promise<VasCatalogTreeCategoryNode[]> {
    const sessionId = filters.sessionId.trim();
    const products = await this.prisma.product.findMany({
      where: {
        sessionId,
        isActive: true,
        hiddenInBackOffice: false,
        ...productAvailableForAnalysisWhere(sessionId),
      },
      include: {
        image: true,
        productGroup: { include: { image: true, products: true } },
      },
      orderBy: [{ familyShort: 'asc' }, { code: 'asc' }],
    });

    const categoryFilter = normalizeFilter(filters.category);
    const subFamilyFilter = normalizeFilter(filters.subFamily);
    const subSubFamilyFilter = normalizeFilter(filters.subSubFamily);

    const byCategory = new Map<
      string,
      Map<string, Map<string, VasCatalogTreeItemNode[]>>
    >();

    const groupedProductIds = new Set<string>();

    for (const product of products) {
      const group = product.productGroup;
      if (!group || !group.isActive) {
        continue;
      }
      if (groupedProductIds.has(product.id)) {
        continue;
      }
      const memberIds = group.products
        .filter((p) => p.isActive && !p.hiddenInBackOffice)
        .map((p) => p.id);
      for (const id of memberIds) {
        groupedProductIds.add(id);
      }

      const familyShort = vasCatalogCategoryLabel(
        group.familyShort?.trim() || product.familyShort,
      );
      const sousFamille = vasCatalogCategoryLabel(group.sousFamille);
      const sousSousFamille = vasCatalogCategoryLabel(group.sousSousFamille);

      if (
        !matchesFilters(familyShort, sousFamille, sousSousFamille, {
          categoryFilter,
          subFamilyFilter,
          subSubFamilyFilter,
        })
      ) {
        continue;
      }

      const visibleMembers = products.filter((p) => memberIds.includes(p.id));
      if (visibleMembers.length === 0) {
        continue;
      }

      const item: VasCatalogTreeItemNode =
        visibleMembers.length === 1
          ? visibleMembers[0]
          : {
              ...group,
              image: group.image,
              products: visibleMembers,
            };

      pushItem(byCategory, familyShort, sousFamille, sousSousFamille, item);
    }

    for (const product of products) {
      if (groupedProductIds.has(product.id)) {
        continue;
      }
      const familyShort = vasCatalogCategoryLabel(
        product.familyShort?.trim() || parseCategoryPath(product.categoryPath, 0),
      );
      const sousFamille = vasCatalogCategoryLabel(
        parseCategoryPath(product.categoryPath, 1),
      );
      const sousSousFamille = vasCatalogCategoryLabel(
        parseCategoryPath(product.categoryPath, 2),
      );

      if (
        !matchesFilters(familyShort, sousFamille, sousSousFamille, {
          categoryFilter,
          subFamilyFilter,
          subSubFamilyFilter,
        })
      ) {
        continue;
      }

      pushItem(byCategory, familyShort, sousFamille, sousSousFamille, product);
    }

    return [...byCategory.entries()]
      .sort(([a], [b]) => compareVasCategoryNames(a, b))
      .map(([familyShort, subFamilyMap]) => {
        const subFamilies = [...subFamilyMap.entries()]
          .sort(([a], [b]) => compareVasCategoryNames(a, b))
          .map(([subFamilyName, subSubMap]) => {
            const subSubFamilies = [...subSubMap.entries()]
              .sort(([a], [b]) => compareVasCategoryNames(a, b))
              .map(([subSubName, items]) => ({
                name: subSubName,
                items: sortItems(items),
              }));
            const productCount = subSubFamilies.reduce(
              (acc, ssf) => acc + countProductsInItems(ssf.items),
              0,
            );
            return {
              name: subFamilyName,
              subSubFamilies,
              productCount,
            };
          });

        const productCount = subFamilies.reduce(
          (acc, sf) => acc + sf.productCount,
          0,
        );
        const groupCount = subFamilies.reduce(
          (acc, sf) =>
            acc +
            sf.subSubFamilies.reduce(
              (a2, ssf) => a2 + ssf.items.filter(isProductGroupItem).length,
              0,
            ),
          0,
        );

        return {
          familyShort,
          subFamilies,
          productCount,
          groupCount,
        };
      });
  }
}

function normalizeFilter(value: string | null | undefined): string | null {
  const t = value?.trim();
  if (!t || t.toLowerCase() === 'toutes') {
    return null;
  }
  return t;
}

function matchesFilters(
  familyShort: string,
  sousFamille: string,
  sousSousFamille: string,
  filters: {
    categoryFilter: string | null;
    subFamilyFilter: string | null;
    subSubFamilyFilter: string | null;
  },
): boolean {
  if (filters.categoryFilter && filters.categoryFilter !== familyShort) {
    return false;
  }
  if (filters.subFamilyFilter && filters.subFamilyFilter !== sousFamille) {
    return false;
  }
  if (
    filters.subSubFamilyFilter &&
    filters.subSubFamilyFilter !== sousSousFamille
  ) {
    return false;
  }
  return true;
}

function parseCategoryPath(
  path: string | null | undefined,
  index: number,
): string | null {
  if (!path?.trim()) {
    return null;
  }
  const separator = path.includes('>') ? '>' : ' / ';
  const parts = path
    .split(separator)
    .map((p) => p.trim())
    .filter(Boolean);
  if (index === 0 && parts.length >= 1) {
    return parts[0] || null;
  }
  if (index === 1 && parts.length >= 2) {
    return parts[1] || null;
  }
  if (index === 2 && parts.length >= 3) {
    return parts[2] || null;
  }
  return null;
}

function pushItem(
  byCategory: Map<string, Map<string, Map<string, VasCatalogTreeItemNode[]>>>,
  familyShort: string,
  sousFamille: string,
  sousSousFamille: string,
  item: VasCatalogTreeItemNode,
): void {
  if (!byCategory.has(familyShort)) {
    byCategory.set(familyShort, new Map());
  }
  const subMap = byCategory.get(familyShort)!;
  if (!subMap.has(sousFamille)) {
    subMap.set(sousFamille, new Map());
  }
  const subSubMap = subMap.get(sousFamille)!;
  if (!subSubMap.has(sousSousFamille)) {
    subSubMap.set(sousSousFamille, []);
  }
  subSubMap.get(sousSousFamille)!.push(item);
}

function sortItems(items: VasCatalogTreeItemNode[]): VasCatalogTreeItemNode[] {
  return [...items].sort((a, b) => {
    const nameA = itemLabel(a);
    const nameB = itemLabel(b);
    return nameA.localeCompare(nameB, 'fr');
  });
}

function isProductGroupItem(
  item: VasCatalogTreeItemNode,
): item is ProductGroupWithImage {
  return 'key' in item;
}

function itemLabel(item: VasCatalogTreeItemNode): string {
  if (isProductGroupItem(item)) {
    return item.nameFr;
  }
  return item.nameFr;
}

function countProductsInItems(items: VasCatalogTreeItemNode[]): number {
  return items.reduce((acc, item) => {
    if (isProductGroupItem(item)) {
      return acc + (item.products?.length ?? 0);
    }
    return acc + 1;
  }, 0);
}
