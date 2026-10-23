"use client";

import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { VasCatalogSubSubFamilySection } from "@/components/vas/vas-catalog-sub-sub-family-section";
import {
  categoryIconLabel,
  filtersForSubFamily,
  isOtherVasCategory,
  type VasCatalogFilters,
  type VasCatalogTreeData,
} from "@/lib/vas-catalog-tree-utils";
import { vasCatalogAnchorId } from "@/lib/vas-catalog-breadcrumb";
import { cn } from "@/lib/utils";

type VasCatalogSubFamilySectionProps = {
  categoryName: string;
  subFamily: VasCatalogTreeData[number]["subFamilies"][number];
  onApplyFilters: (filters: VasCatalogFilters) => void;
};

export function VasCatalogSubFamilySection({
  categoryName,
  subFamily,
  onApplyFilters,
}: VasCatalogSubFamilySectionProps) {
  const { t } = useTranslation("vas");
  const subSubCount = subFamily.subSubFamilies.length;
  // Niveau « Autre » : pas de header ni d'indentation, les produits remontent sous la catégorie.
  const hideHeader = isOtherVasCategory(subFamily.name);

  return (
    <section
      id={vasCatalogAnchorId("subFamily", categoryName, subFamily.name)}
      data-vas-catalog-anchor
      data-vas-catalog-level="subFamily"
      data-vas-catalog-category={categoryName}
      data-vas-catalog-sub-family={subFamily.name}
      className={cn(
        "flex scroll-mt-4 flex-col gap-4",
        hideHeader ? null : "pl-0 sm:pl-6",
      )}
    >
      {hideHeader ? null : (
        <div className="flex flex-wrap items-start gap-3">
          <div
            className="flex size-9 shrink-0 items-center justify-center rounded-md border font-semibold text-sm"
            aria-hidden
          >
            {categoryIconLabel(subFamily.name)}
          </div>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              className="cursor-pointer font-heading text-left text-lg hover:underline"
              onClick={() =>
                onApplyFilters(filtersForSubFamily(categoryName, subFamily.name))
              }
            >
              {subFamily.name}
            </button>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant="secondary" className="text-xs">
                {t("catalog.tree.subSubFamilyCount", { count: subSubCount })}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                {t("catalog.tree.articleCount", {
                  count: subFamily.productCount,
                })}
              </Badge>
            </div>
          </div>
        </div>
      )}

      <div className={cn("flex flex-col gap-8", hideHeader ? null : "sm:pl-11")}>
        {subFamily.subSubFamilies.map((subSub) => (
          <VasCatalogSubSubFamilySection
            key={subSub.name}
            categoryName={categoryName}
            subFamilyName={subFamily.name}
            subSub={subSub}
            onApplyFilters={onApplyFilters}
          />
        ))}
      </div>
    </section>
  );
}
