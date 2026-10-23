"use client";

import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { VasCatalogGroupCard } from "@/components/vas/vas-catalog-group-card";
import { VasCatalogProductLine } from "@/components/vas/vas-catalog-product-line";
import {
  filtersForSubSubFamily,
  isOtherVasCategory,
  type VasCatalogFilters,
  type VasCatalogTreeData,
} from "@/lib/vas-catalog-tree-utils";
import { vasCatalogAnchorId } from "@/lib/vas-catalog-breadcrumb";

type VasCatalogSubSubFamilySectionProps = {
  categoryName: string;
  subFamilyName: string;
  subSub: VasCatalogTreeData[number]["subFamilies"][number]["subSubFamilies"][number];
  onApplyFilters: (filters: VasCatalogFilters) => void;
};

export function VasCatalogSubSubFamilySection({
  categoryName,
  subFamilyName,
  subSub,
  onApplyFilters,
}: VasCatalogSubSubFamilySectionProps) {
  const { t } = useTranslation("vas");

  const groupCount = subSub.items.filter((i) => i.__typename === "ProductGroup").length;
  const productCount = subSub.items.reduce((acc, item) => {
    if (item.__typename === "ProductGroup") {
      return acc + item.products.length;
    }
    return acc + 1;
  }, 0);
  // Niveau « Autre » : pas de header, les items s'affichent directement.
  const hideHeader = isOtherVasCategory(subSub.name);

  return (
    <section
      id={vasCatalogAnchorId(
        "subSubFamily",
        categoryName,
        subFamilyName,
        subSub.name,
      )}
      data-vas-catalog-anchor
      data-vas-catalog-level="subSubFamily"
      data-vas-catalog-category={categoryName}
      data-vas-catalog-sub-family={subFamilyName}
      data-vas-catalog-sub-sub-family={subSub.name}
      className="flex scroll-mt-4 flex-col gap-3"
    >
      {hideHeader ? null : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            className="cursor-pointer font-medium text-left text-base hover:underline"
            onClick={() =>
              onApplyFilters(
                filtersForSubSubFamily(categoryName, subFamilyName, subSub.name),
              )
            }
          >
            {subSub.name}
          </button>
          <div className="flex flex-wrap gap-2">
            {groupCount > 0 ? (
              <Badge variant="outline" className="text-xs">
                {t("catalog.tree.groupCount", { count: groupCount })}
              </Badge>
            ) : null}
            <Badge variant="outline" className="text-xs">
              {t("catalog.tree.productCount", { count: productCount })}
            </Badge>
          </div>
        </div>
      )}
      <ul className="flex flex-col gap-3">
        {subSub.items.map((item) => (
          <li key={item.__typename === "ProductGroup" ? item.id : item.id}>
            {item.__typename === "ProductGroup" ? (
              <VasCatalogGroupCard group={item} />
            ) : (
              <VasCatalogProductLine product={item} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
