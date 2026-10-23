"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/ui/card";
import { VasCatalogFilterPills } from "@/components/vas/vas-catalog-filter-pills";
import {
  VAS_FILTER_ALL,
  buildCategoryFilterOptions,
  buildSubFamilyFilterOptions,
  buildSubSubFamilyFilterOptions,
  type VasCatalogFilterOption,
  type VasCatalogTreeData,
} from "@/lib/vas-catalog-tree-utils";

type VasCatalogHeaderProps = {
  tree: VasCatalogTreeData;
  category: string;
  subFamily: string;
  subSubFamily: string;
  onCategoryChange: (option: VasCatalogFilterOption) => void;
  onSubFamilyChange: (option: VasCatalogFilterOption) => void;
  onSubSubFamilyChange: (option: VasCatalogFilterOption) => void;
};

export function VasCatalogHeader({
  tree,
  category,
  subFamily,
  subSubFamily,
  onCategoryChange,
  onSubFamilyChange,
  onSubSubFamilyChange,
}: VasCatalogHeaderProps) {
  const { t } = useTranslation("vas");

  const categoryOptions = useMemo(
    () => buildCategoryFilterOptions(tree),
    [tree],
  );

  const subFamilyOptions = useMemo(
    () => buildSubFamilyFilterOptions(tree, category),
    [category, tree],
  );

  const subSubFamilyOptions = useMemo(
    () => buildSubSubFamilyFilterOptions(tree, category, subFamily),
    [category, subFamily, tree],
  );

  return (
    <Card>
      <CardContent className="flex flex-wrap items-start gap-3">
        <VasCatalogFilterPills
          label={t("catalog.tree.filterCategory")}
          options={categoryOptions}
          value={category}
          onChange={onCategoryChange}
          allLabel={VAS_FILTER_ALL}
        />
        <VasCatalogFilterPills
          label={t("catalog.tree.filterSubFamily")}
          options={subFamilyOptions}
          value={subFamily}
          onChange={onSubFamilyChange}
          allLabel={VAS_FILTER_ALL}
          allPath={
            category !== VAS_FILTER_ALL ? { category } : undefined
          }
        />
        <VasCatalogFilterPills
          label={t("catalog.tree.filterSubSubFamily")}
          options={subSubFamilyOptions}
          value={subSubFamily}
          onChange={onSubSubFamilyChange}
          allLabel={VAS_FILTER_ALL}
          allPath={{
            ...(category !== VAS_FILTER_ALL ? { category } : {}),
            ...(subFamily !== VAS_FILTER_ALL ? { subFamily } : {}),
          }}
        />
      </CardContent>
    </Card>
  );
}
