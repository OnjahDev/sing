"use client";

import { useEffect, useMemo } from "react";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { VasCatalogCategorySection } from "@/components/vas/vas-catalog-category-section";
import { VasCatalogHeader } from "@/components/vas/vas-catalog-header";
import {
  buildCatalogFilterSearchParams,
  filterTreeByCatalogFilters,
  filterTreeBySearch,
  normalizeCatalogFilters,
  readCatalogFilters,
  resolveFiltersFromSelection,
  type VasCatalogFilterOption,
  type VasCatalogFilters,
} from "@/lib/vas-catalog-tree-utils";
import { VasCatalogTreeDocument } from "@comexposium_vas/graphql";
import { useVasCatalogScrollSpy } from "@/hooks/use-vas-catalog-scroll-spy";
import { activeSessionId } from "@/lib/edition-defaults";

type VasCatalogTreeProps = {
  search: string;
};

export function VasCatalogTree({ search }: VasCatalogTreeProps) {
  const { t } = useTranslation("vas");
  const [searchParams, setSearchParams] = useSearchParams();

  useVasCatalogScrollSpy(true);

  const rawFilters = readCatalogFilters(searchParams);

  const { data, error, loading } = useQuery(VasCatalogTreeDocument, {
    variables: {
      sessionId: activeSessionId(),
      category: null,
      subFamily: null,
      subSubFamily: null,
    },
  });

  const fullTree = (data?.vasCatalogTree ?? []).filter(
    (c): c is NonNullable<typeof c> => c?.familyShort != null,
  );

  const filters = useMemo(
    () => normalizeCatalogFilters(fullTree, rawFilters),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rawFilters is rebuilt each render; depending on its primitive fields keeps this memo stable
    [fullTree, rawFilters.category, rawFilters.subFamily, rawFilters.subSubFamily],
  );

  const { category, subFamily, subSubFamily } = filters;

  const filteredTree = useMemo(() => {
    const byFilters = filterTreeByCatalogFilters(fullTree, filters);
    return filterTreeBySearch(byFilters, search);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uses the destructured primitive fields of the memoized filters; the object dep is redundant
  }, [fullTree, category, subFamily, subSubFamily, search]);

  const applyFilters = (next: VasCatalogFilters) => {
    setSearchParams(buildCatalogFilterSearchParams(searchParams, next), {
      replace: true,
    });
  };

  const applyFilterSelection = (option: VasCatalogFilterOption) => {
    applyFilters(resolveFiltersFromSelection(fullTree, option.path));
  };

  useEffect(() => {
    if (fullTree.length === 0) {
      return;
    }

    const normalized = normalizeCatalogFilters(fullTree, rawFilters);
    const changed =
      normalized.category !== rawFilters.category ||
      normalized.subFamily !== rawFilters.subFamily ||
      normalized.subSubFamily !== rawFilters.subSubFamily;

    if (!changed) {
      return;
    }

    setSearchParams(buildCatalogFilterSearchParams(searchParams, normalized), {
      replace: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- depends on rawFilters' primitive fields on purpose; the rebuilt object would re-run setSearchParams each render
  }, [
    fullTree,
    rawFilters.category,
    rawFilters.subFamily,
    rawFilters.subSubFamily,
    searchParams,
    setSearchParams,
  ]);

  if (error) {
    return (
      <p className="text-destructive text-sm">
        {t("catalog.error", { message: error.message })}
      </p>
    );
  }

  if (loading && fullTree.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("catalog.loading")}</p>;
  }

  return (
    <div className="flex flex-col gap-8">
      <VasCatalogHeader
        tree={fullTree}
        category={category}
        subFamily={subFamily}
        subSubFamily={subSubFamily}
        onCategoryChange={applyFilterSelection}
        onSubFamilyChange={applyFilterSelection}
        onSubSubFamilyChange={applyFilterSelection}
      />

      {filteredTree.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("catalog.empty")}</p>
      ) : (
        <div className="flex flex-col gap-12">
          {filteredTree.map((cat) => (
            <VasCatalogCategorySection
              key={cat.familyShort}
              category={cat}
              onApplyFilters={applyFilters}
            />
          ))}
        </div>
      )}
    </div>
  );
}
