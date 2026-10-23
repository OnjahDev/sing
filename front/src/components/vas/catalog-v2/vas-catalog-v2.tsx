"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { RotateCcw } from "lucide-react";
import { VasCatalogTreeDocument } from "@comexposium_vas/graphql";
import { activeSessionId } from "@/lib/edition-defaults";
import { useAppLocale } from "@/providers/locale-context";
import {
  collectSubFamilies,
  flattenTreeToFamilies,
  priceCeiling,
  selectVisibleFamilies,
  type VasV2Family,
  type VasV2Sort,
} from "@/lib/vas-catalog-v2";
import { VasCatalogV2Card } from "@/components/vas/catalog-v2/vas-catalog-v2-card";
import { VasCatalogV2Table } from "@/components/vas/catalog-v2/vas-catalog-v2-table";
import {
  VasCatalogV2Toolbar,
  type VasV2View,
} from "@/components/vas/catalog-v2/vas-catalog-v2-toolbar";
import { VasProductFormatsDialog } from "@/components/vas/catalog-v2/vas-product-formats-dialog";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";

type VasCatalogV2Props = {
  /** Masque le titre, le résumé et le compteur total (embarqué dans un container qui a déjà son propre titre). */
  hideHeader?: boolean;
  /** Panier de recommandation exposant : boutons « ajouter au panier » affichés uniquement si fournis. */
  productIdSet?: Set<string>;
  onToggleProduct?: (product: CartItemProduct) => void;
};

export function VasCatalogV2({
  hideHeader = false,
  productIdSet,
  onToggleProduct,
}: VasCatalogV2Props = {}) {
  const { t } = useTranslation("vas");
  const { locale } = useAppLocale();
  const today = useMemo(() => new Date(), []);

  const { data, error, loading } = useQuery(VasCatalogTreeDocument, {
    variables: {
      sessionId: activeSessionId(),
      category: null,
      subFamily: null,
      subSubFamily: null,
    },
  });

  const tree = useMemo(
    () =>
      (data?.vasCatalogTree ?? []).filter(
        (category): category is NonNullable<typeof category> =>
          category?.familyShort != null,
      ),
    [data],
  );

  const families = useMemo(
    () => flattenTreeToFamilies(tree, locale, today),
    [tree, locale, today],
  );
  const subFamilies = useMemo(() => collectSubFamilies(families), [families]);
  const ceiling = useMemo(() => priceCeiling(families), [families]);

  const [search, setSearch] = useState("");
  const [selectedSubFamilies, setSelectedSubFamilies] = useState<string[]>([]);
  const [sort, setSort] = useState<VasV2Sort>("dlc");
  const [view, setView] = useState<VasV2View>("grid");
  const [priceMin, setPriceMin] = useState(0);
  const [priceMax, setPriceMax] = useState<number | null>(null);
  const [openFamily, setOpenFamily] = useState<VasV2Family | null>(null);

  const effectiveMax = priceMax ?? ceiling;

  const visible = useMemo(
    () =>
      selectVisibleFamilies(families, {
        search,
        subFamilies: selectedSubFamilies,
        priceMin,
        priceMax: effectiveMax,
        sort,
      }),
    [families, search, selectedSubFamilies, priceMin, effectiveMax, sort],
  );

  const visibleBySubFamily = useMemo(() => {
    const groups = new Map<string, VasV2Family[]>();
    for (const subFamily of subFamilies) {
      groups.set(subFamily.name, []);
    }
    for (const family of visible) {
      const bucket = groups.get(family.subFamily);
      if (bucket) {
        bucket.push(family);
      } else {
        groups.set(family.subFamily, [family]);
      }
    }
    return groups;
  }, [visible, subFamilies]);

  const hasActiveFilters =
    search.trim() !== "" ||
    selectedSubFamilies.length > 0 ||
    priceMin > 0 ||
    (priceMax != null && priceMax < ceiling) ||
    sort !== "dlc";

  const toggleSubFamily = (name: string) => {
    setSelectedSubFamilies((current) =>
      current.includes(name)
        ? current.filter((value) => value !== name)
        : [...current, name],
    );
  };

  const resetFilters = () => {
    setSearch("");
    setSelectedSubFamilies([]);
    setSort("dlc");
    setPriceMin(0);
    setPriceMax(null);
  };

  if (error) {
    return (
      <p className="text-destructive text-sm">
        {t("catalog.error", { message: error.message })}
      </p>
    );
  }

  if (loading && families.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("catalog.loading")}</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      {hideHeader ? null : (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-2xl leading-tight tracking-tight sm:text-3xl">
              {t("catalog.v2.title")}
            </h1>
            <p className="max-w-prose text-muted-foreground text-sm">
              {t("catalog.v2.lede")}
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
            <span className="font-semibold text-2xl text-primary tabular-nums">
              {families.length}
            </span>
            <span className="text-muted-foreground text-xs leading-tight">
              {t("catalog.v2.totalLabel")}
            </span>
          </div>
        </div>
      )}

      <VasCatalogV2Toolbar
        search={search}
        onSearchChange={setSearch}
        subFamilies={subFamilies}
        selectedSubFamilies={selectedSubFamilies}
        onToggleSubFamily={toggleSubFamily}
        sort={sort}
        onSortChange={setSort}
        view={view}
        onViewChange={setView}
        priceMin={priceMin}
        priceMax={effectiveMax}
        priceCeiling={ceiling}
        onPriceChange={(min, max) => {
          setPriceMin(min);
          setPriceMax(max);
        }}
      />

      <div className="flex items-baseline gap-3">
        <span className="text-muted-foreground text-sm">
          {t("catalog.v2.resultCount", { count: visible.length })}
        </span>
        {hasActiveFilters ? (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-primary text-sm hover:underline"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            {t("catalog.v2.reset")}
          </button>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-16 text-center">
          <p className="font-medium">{t("catalog.v2.empty.title")}</p>
          <p className="text-muted-foreground text-sm">
            {t("catalog.v2.empty.description")}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-1 cursor-pointer rounded-full bg-primary px-4 py-2 font-medium text-primary-foreground text-sm"
            >
              {t("catalog.v2.reset")}
            </button>
          ) : null}
        </div>
      ) : view === "table" ? (
        <VasCatalogV2Table
          families={visible}
          subFamilies={subFamilies}
          onOpen={setOpenFamily}
        />
      ) : (
        <div className="flex flex-col gap-10">
          {subFamilies.map((subFamily) => {
            const sectionFamilies = visibleBySubFamily.get(subFamily.name) ?? [];
            if (sectionFamilies.length === 0) {
              return null;
            }
            return (
              <section key={subFamily.name} className="flex flex-col gap-4">
                <div className="flex items-stretch gap-3 border-b pb-3">
                  <span
                    className="w-1 shrink-0 rounded-full"
                    style={{ backgroundColor: subFamily.accent }}
                    aria-hidden
                  />
                  <div className="flex items-center gap-2">
                    <h2 className="font-heading text-lg">{subFamily.name}</h2>
                    <span
                      className="rounded-full px-2 py-0.5 font-medium text-xs tabular-nums"
                      style={{
                        color: subFamily.accent,
                        backgroundColor: `color-mix(in srgb, ${subFamily.accent} 12%, transparent)`,
                      }}
                    >
                      {sectionFamilies.length}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {sectionFamilies.map((family) => (
                    <VasCatalogV2Card
                      key={family.id}
                      family={family}
                      accent={subFamily.accent}
                      onOpen={() => setOpenFamily(family)}
                      inCart={family.variants.some((variant) =>
                        productIdSet?.has(variant.id),
                      )}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <VasProductFormatsDialog
        family={openFamily}
        open={openFamily != null}
        onOpenChange={(next) => {
          if (!next) {
            setOpenFamily(null);
          }
        }}
        productIdSet={productIdSet}
        onToggleProduct={onToggleProduct}
      />
    </div>
  );
}
