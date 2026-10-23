"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NetworkStatus } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import {
  ExhibitorRecommendedItemsDocument,
  ExhibitorScoredProductsAllDocument,
  ExhibitorScoredProductsDocument,
  ProductCatalogAdminDocument,
  UpdateProductCatalogSettingDocument,
  type SortDirection,
} from "@comexposium_vas/graphql";
import { invalidateExhibitorScoredProductsCache } from "@/lib/apollo";
import { compareCatalogPillars } from "@/lib/group-recommended-items-by-sous-famille";
import { ProductCategoryBadge } from "@/components/exhibitors/product-category-badge";
import { VasCatalogSearchBar } from "@/components/vas/vas-catalog-search-bar";
import { productDisplayName } from "@/components/vas/product-display-name";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DataTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/data-table";
import { SortableTableColumnHeader } from "@/components/ui/sortable-table-column-header";
import { cn } from "@/lib/utils";
import { useAppLocale } from "@/providers/locale-context";
import { activeSessionId } from "@/lib/edition-defaults";

const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 320;

type CatalogAdminNode = {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  sousFamille?: string | null;
  sousSousFamille?: string | null;
  availableForAnalysis: boolean;
  availableForSalonPriorities: boolean;
  stockDisponible?: number | null;
};

function CatalogSettingCheckbox({
  checked,
  disabled,
  ariaLabel,
  onCheckedChange,
}: {
  checked: boolean;
  disabled: boolean;
  ariaLabel: string;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <Checkbox
      checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      onCheckedChange={onCheckedChange}
      className="mx-auto"
    />
  );
}

export function AdminProductCatalogTab() {
  const { t } = useTranslation("admin");
  const { t: tExhibitors } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const fetchBlocked = useRef(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [categorySort, setCategorySort] = useState<SortDirection>("ASC");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, SEARCH_DEBOUNCE_MS);
  const searchArg = debouncedSearch.trim() || null;
  const sessionId = activeSessionId();

  const { data, error, fetchMore, networkStatus, refetch } = useQuery(
    ProductCatalogAdminDocument,
    {
      variables: {
        sessionId,
        first: PAGE_SIZE,
        after: null as string | null,
        search: searchArg,
      },
      fetchPolicy: "cache-and-network",
      notifyOnNetworkStatusChange: true,
    },
  );

  const [updateSetting] = useMutation(UpdateProductCatalogSettingDocument);

  const loadingMore = networkStatus === NetworkStatus.fetchMore;
  const loadingInitial = networkStatus === NetworkStatus.loading && !data;

  const conn = data?.productCatalogAdmin;
  const edges = useMemo(() => conn?.edges ?? [], [conn?.edges]);
  const sortedEdges = useMemo(() => {
    const rows = [...edges];
    rows.sort((a, b) => {
      const nodeA = a.node as CatalogAdminNode;
      const nodeB = b.node as CatalogAdminNode;
      let cmp = compareCatalogPillars(nodeA.sousFamille, nodeB.sousFamille);
      if (cmp === 0) {
        cmp = productDisplayName(locale, nodeA).localeCompare(
          productDisplayName(locale, nodeB),
          undefined,
          { sensitivity: "base" },
        );
      }
      return categorySort === "DESC" ? -cmp : cmp;
    });
    return rows;
  }, [edges, categorySort, locale]);
  const hasNextPage = conn?.pageInfo?.hasNextPage ?? false;
  const connRef = useRef(conn);
  // eslint-disable-next-line react-hooks/refs -- keeps ref synced with latest value for the observer callback
  connRef.current = conn;
  const searchArgRef = useRef(searchArg);
  // eslint-disable-next-line react-hooks/refs -- keeps ref synced with latest value for the observer callback
  searchArgRef.current = searchArg;
  const loadingMoreRef = useRef(loadingMore);
  // eslint-disable-next-line react-hooks/refs -- keeps ref synced with latest value for the observer callback
  loadingMoreRef.current = loadingMore;

  useEffect(() => {
    const root = scrollRootRef.current;
    const el = sentinelRef.current;
    if (!el || !hasNextPage) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries[0]?.isIntersecting;
        if (!hit || loadingMoreRef.current || fetchBlocked.current) {
          return;
        }
        const current = connRef.current;
        if (!current?.pageInfo?.hasNextPage) {
          return;
        }
        const cursor = current.pageInfo?.endCursor;
        if (!cursor) {
          return;
        }
        fetchBlocked.current = true;
        void fetchMore({
          variables: {
            sessionId,
            first: PAGE_SIZE,
            after: cursor,
            search: searchArgRef.current,
          },
        }).finally(() => {
          fetchBlocked.current = false;
        });
      },
      { root: root ?? undefined, rootMargin: "240px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, fetchMore, sessionId]);

  const handleToggle = useCallback(
    async (
      node: CatalogAdminNode,
      field: "availableForAnalysis" | "availableForSalonPriorities",
      checked: boolean,
    ) => {
      setUpdatingId(node.id);
      try {
        await updateSetting({
          variables: {
            sessionId,
            productId: node.id,
            availableForAnalysis:
              field === "availableForAnalysis"
                ? checked
                : node.availableForAnalysis,
            availableForSalonPriorities:
              field === "availableForSalonPriorities"
                ? checked
                : node.availableForSalonPriorities,
          },
          update(cache) {
            invalidateExhibitorScoredProductsCache(cache);
          },
          refetchQueries: [
            ExhibitorRecommendedItemsDocument,
            ExhibitorScoredProductsAllDocument,
            ExhibitorScoredProductsDocument,
          ],
          awaitRefetchQueries: false,
        });
        await refetch();
      } finally {
        setUpdatingId(null);
      }
    },
    [updateSetting, refetch, sessionId],
  );

  const emptyCategory = tExhibitors("detail.scoredProducts.categoryEmpty");

  const toggleCategorySort = useCallback(() => {
    setCategorySort((current) => (current === "ASC" ? "DESC" : "ASC"));
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      <div className="flex w-full shrink-0 justify-center px-1">
        <VasCatalogSearchBar value={search} onValueChange={setSearch} />
      </div>

      {error ? (
        <p className="text-destructive text-sm">
          {t("productCatalog.error", { message: error.message })}
        </p>
      ) : loadingInitial ? (
        <p className="text-muted-foreground text-sm">
          {t("productCatalog.loading")}
        </p>
      ) : edges.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {searchArg
            ? t("productCatalog.emptySearch")
            : t("productCatalog.empty")}
        </p>
      ) : (
        <div
          ref={scrollRootRef}
          className="min-h-0 flex-1 overflow-auto overscroll-contain rounded-md border border-border"
        >
          <DataTable className="overflow-visible border-0">
            <table className="w-full table-fixed caption-bottom text-sm">
              <TableHeader>
                <TableRow
                  className={cn(
                    "sticky top-0 z-20 border-b bg-background shadow-sm hover:bg-background",
                    "[&_th]:bg-background",
                  )}
                >
                  <TableHead className="min-w-0 w-[46%]">
                    {t("productCatalog.colName")}
                  </TableHead>
                  <TableHead className="w-[12%] whitespace-nowrap">
                    <SortableTableColumnHeader
                      label={t("productCatalog.colCategory")}
                      sortDirection={categorySort}
                      onSortToggle={toggleCategorySort}
                      sortAriaLabel={t("productCatalog.sortCategory")}
                    />
                  </TableHead>
                  <TableHead className="w-[10%] whitespace-nowrap text-center">
                    {t("productCatalog.colAvailableForAnalysis")}
                  </TableHead>
                  <TableHead className="w-[14%] whitespace-nowrap text-center">
                    {t("productCatalog.colAvailableForSalonPriorities")}
                  </TableHead>
                  <TableHead className="w-[12%] whitespace-nowrap text-center">
                    {t("productCatalog.colStockDisponible")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedEdges.map(({ node }) => {
                  const n = node as CatalogAdminNode;
                  const name = productDisplayName(locale, n);
                  const busy = updatingId === n.id;

                  return (
                    <TableRow key={n.id}>
                      <TableCell className="min-w-0 font-medium">
                        {name}
                      </TableCell>
                      <TableCell className="w-[12%] align-middle whitespace-nowrap">
                        <ProductCategoryBadge
                          sousFamille={n.sousFamille}
                          emptyLabel={emptyCategory}
                          className="w-fit max-w-full"
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <CatalogSettingCheckbox
                          checked={n.availableForAnalysis}
                          disabled={busy}
                          ariaLabel={t(
                            "productCatalog.colAvailableForAnalysis",
                          )}
                          onCheckedChange={(checked) => {
                            void handleToggle(
                              n,
                              "availableForAnalysis",
                              checked,
                            );
                          }}
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <CatalogSettingCheckbox
                          checked={n.availableForSalonPriorities}
                          disabled={busy || n.stockDisponible === 0}
                          ariaLabel={t(
                            "productCatalog.colAvailableForSalonPriorities",
                          )}
                          onCheckedChange={(checked) => {
                            void handleToggle(
                              n,
                              "availableForSalonPriorities",
                              checked,
                            );
                          }}
                        />
                      </TableCell>
                      <TableCell className="text-center tabular-nums">
                        {n.stockDisponible == null
                          ? "—"
                          : n.stockDisponible}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </table>
          </DataTable>
          {hasNextPage ? (
            <div
              ref={sentinelRef}
              className="flex h-8 items-center justify-center text-muted-foreground text-xs"
              aria-hidden
            >
              {loadingMore ? t("productCatalog.loadingMore") : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
