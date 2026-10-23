"use client";

import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { VasCatalogSubFamilySection } from "@/components/vas/vas-catalog-sub-family-section";
import {
  categoryIconLabel,
  filtersForCategory,
  type VasCatalogFilters,
  type VasCatalogTreeData,
} from "@/lib/vas-catalog-tree-utils";
import { vasCatalogAnchorId } from "@/lib/vas-catalog-breadcrumb";
import { objectiveTagClassName } from "@/lib/objective-tag-styles";
import { cn } from "@/lib/utils";

type VasCatalogCategorySectionProps = {
  category: VasCatalogTreeData[number];
  onApplyFilters: (filters: VasCatalogFilters) => void;
};

export function VasCatalogCategorySection({
  category,
  onApplyFilters,
}: VasCatalogCategorySectionProps) {
  const { t } = useTranslation("vas");
  const subFamilyCount = category.subFamilies.length;

  return (
    <section
      id={vasCatalogAnchorId("category", category.familyShort)}
      data-vas-catalog-anchor
      data-vas-catalog-level="category"
      data-vas-catalog-category={category.familyShort}
      className="flex scroll-mt-4 flex-col gap-6"
    >
      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-[auto_1fr_auto] sm:items-center">
          <div
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-lg border font-bold text-sm",
              objectiveTagClassName(category.familyShort),
            )}
            aria-hidden
          >
            {categoryIconLabel(category.familyShort)}
          </div>
          <div className="min-w-0">
            <button
              type="button"
              className="cursor-pointer font-heading text-left text-xl hover:underline"
              onClick={() =>
                onApplyFilters(filtersForCategory(category.familyShort))
              }
            >
              {category.familyShort}
            </button>
            <p className="text-muted-foreground text-sm">
              {t("catalog.tree.categoryHint")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Badge variant="outline">
              {t("catalog.tree.subFamilyCount", { count: subFamilyCount })}
            </Badge>
            <Badge variant="outline">
              {t("catalog.tree.articleCount", { count: category.productCount })}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-10">
        {category.subFamilies.map((subFamily) => (
          <VasCatalogSubFamilySection
            key={subFamily.name}
            categoryName={category.familyShort}
            subFamily={subFamily}
            onApplyFilters={onApplyFilters}
          />
        ))}
      </div>
    </section>
  );
}
