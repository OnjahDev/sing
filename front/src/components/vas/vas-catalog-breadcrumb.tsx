"use client";

import { Fragment, useMemo } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { VasCatalogCategoryBreadcrumbLabel } from "@/components/vas/vas-catalog-category-breadcrumb-label";
import { buildVasCatalogBreadcrumbSegments } from "@/lib/vas-catalog-breadcrumb";
import { categoryIconLabel } from "@/lib/vas-catalog-tree-utils";
import { useExhibitorDetailScrollOptional } from "@/providers/exhibitor-detail-scroll-provider";
import { cn } from "@/lib/utils";

export function VasCatalogBreadcrumb() {
  const { t } = useTranslation("app");
  const scrollContext = useExhibitorDetailScrollOptional();
  const scrollRoot = scrollContext?.scrollRoot ?? null;
  const trail = scrollContext?.activeCatalogTrail ?? null;

  const segments = useMemo(() => buildVasCatalogBreadcrumbSegments(trail), [trail]);

  const scrollToAnchor = (anchorId: string) => {
    const target = scrollRoot?.querySelector<HTMLElement>(`#${CSS.escape(anchorId)}`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          {segments.length > 0 ? (
            <BreadcrumbLink render={<Link to="/vas" />}>
              {t("breadcrumb.vasCatalog")}
            </BreadcrumbLink>
          ) : (
            <BreadcrumbPage>{t("breadcrumb.vasCatalog")}</BreadcrumbPage>
          )}
        </BreadcrumbItem>
        {segments.map((segment, index) => {
          const isLast = index === segments.length - 1;
          return (
            <Fragment key={segment.anchorId}>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                {isLast ? (
                  <BreadcrumbPage className="min-w-0">
                    {segment.level === "category" ? (
                      <VasCatalogCategoryBreadcrumbLabel category={segment.label} />
                    ) : segment.level === "subFamily" ? (
                      <span className="inline-flex min-w-0 max-w-[min(100%,16rem)] items-center gap-2">
                        <span
                          className="flex size-6 shrink-0 items-center justify-center rounded-md border font-semibold text-xs"
                          aria-hidden
                        >
                          {categoryIconLabel(segment.label)}
                        </span>
                        <span className="truncate">{segment.label}</span>
                      </span>
                    ) : (
                      <span className="block max-w-[min(100%,16rem)] truncate">
                        {segment.label}
                      </span>
                    )}
                  </BreadcrumbPage>
                ) : (
                  <BreadcrumbLink
                    render={
                      <button
                        type="button"
                        onClick={() => scrollToAnchor(segment.anchorId)}
                        className={cn("min-w-0 cursor-pointer text-left")}
                      />
                    }
                  >
                    {segment.level === "category" ? (
                      <VasCatalogCategoryBreadcrumbLabel category={segment.label} />
                    ) : segment.level === "subFamily" ? (
                      <span className="inline-flex min-w-0 max-w-[min(100%,16rem)] items-center gap-2">
                        <span
                          className="flex size-6 shrink-0 items-center justify-center rounded-md border font-semibold text-xs"
                          aria-hidden
                        >
                          {categoryIconLabel(segment.label)}
                        </span>
                        <span className="truncate">{segment.label}</span>
                      </span>
                    ) : (
                      <span className="block max-w-[min(100%,16rem)] truncate">
                        {segment.label}
                      </span>
                    )}
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
