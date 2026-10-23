"use client";

import { useQuery } from "@apollo/client/react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { RecommendationSectionBreadcrumbLabel } from "@/components/exhibitors/recommendation-section-breadcrumb-label";
import { Skeleton } from "@/components/ui/skeleton";
import { VasExhibitorDocument, VasSalespersonDocument } from "@comexposium_vas/graphql";
import { isSalespersonNavState } from "@/lib/nav-location-state";
import { useExhibitorDetailScrollOptional } from "@/providers/exhibitor-detail-scroll-provider";
import { activeSessionId } from "@/lib/edition-defaults";

type ExhibitorDetailBreadcrumbProps = {
  exhibitorId: string;
};

export function ExhibitorDetailBreadcrumb({
  exhibitorId,
}: ExhibitorDetailBreadcrumbProps) {
  const location = useLocation();
  const { t } = useTranslation("exhibitors");
  const { t: tSp } = useTranslation("salespeople");
  const spNav = isSalespersonNavState(location.state)
    ? location.state
    : null;
  const scrollContext = useExhibitorDetailScrollOptional();
  const activeSection = scrollContext?.activeRecommendationSection ?? null;
  const scrollRoot = scrollContext?.scrollRoot ?? null;

  const { data, loading } = useQuery(VasExhibitorDocument, {
    variables: { sessionId: activeSessionId(), id: exhibitorId },
  });

  const { data: spData, loading: spLoading } = useQuery(VasSalespersonDocument, {
    variables: { id: spNav?.salespersonId ?? "" },
    skip: !spNav,
  });

  const name = data?.exhibitor?.companyName ?? null;
  const spName = spData?.salesperson?.name ?? null;

  const scrollToTop = () => {
    scrollRoot?.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {spNav ? (
          <BreadcrumbItem>
            <BreadcrumbLink
              render={
                <Link to={`/sales-representatives/${spNav.salespersonId}`} />
              }
            >
              {spLoading && !spName ? (
                <Skeleton className="inline-block h-4 w-36 align-middle" />
              ) : (
                (spName ?? tSp("breadcrumb.salespersonFallback"))
              )}
            </BreadcrumbLink>
          </BreadcrumbItem>
        ) : (
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link to="/exhibitors" />}>
              {t("breadcrumb.listRoot")}
            </BreadcrumbLink>
          </BreadcrumbItem>
        )}
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          {loading && !name ? (
            <Skeleton className="inline-block h-4 w-36 align-middle" />
          ) : activeSection ? (
            <BreadcrumbLink
              render={
                <button type="button" onClick={scrollToTop} className="cursor-pointer truncate" />
              }
            >
              {name ?? t("breadcrumb.exhibitorFallback")}
            </BreadcrumbLink>
          ) : (
            <BreadcrumbPage className="truncate">
              {name ?? t("breadcrumb.exhibitorFallback")}
            </BreadcrumbPage>
          )}
        </BreadcrumbItem>
        {activeSection ? (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>
                <RecommendationSectionBreadcrumbLabel
                  sectionKey={activeSection.key}
                  title={activeSection.title}
                />
              </BreadcrumbPage>
            </BreadcrumbItem>
          </>
        ) : null}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
