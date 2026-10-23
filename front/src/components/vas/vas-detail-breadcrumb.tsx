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
import { Skeleton } from "@/components/ui/skeleton";
import {
  VasExhibitorDocument,
  VasProductDocument,
  VasSalespersonDocument,
} from "@comexposium_vas/graphql";
import { useAppLocale } from "@/providers/locale-context";
import { productDisplayName } from "@/components/vas/product-display-name";
import {
  isProductFromExhibitorState,
  salespersonNavState,
} from "@/lib/nav-location-state";
import { activeSessionId } from "@/lib/edition-defaults";

type VasDetailBreadcrumbProps = {
  productId: string;
};

export function VasDetailBreadcrumb({ productId }: VasDetailBreadcrumbProps) {
  const location = useLocation();
  const { t } = useTranslation("vas");
  const { t: tExh } = useTranslation("exhibitors");
  const { t: tSp } = useTranslation("salespeople");
  const { locale } = useAppLocale();

  const productNav = isProductFromExhibitorState(location.state)
    ? location.state
    : null;

  const sessionId = activeSessionId();

  const { data, loading } = useQuery(VasProductDocument, {
    variables: { sessionId, id: productId },
  });

  const { data: exhData, loading: exhLoading } = useQuery(VasExhibitorDocument, {
    variables: { sessionId, id: productNav?.fromExhibitorId ?? "" },
    skip: !productNav,
  });

  const { data: spData, loading: spLoading } = useQuery(VasSalespersonDocument, {
    variables: { id: productNav?.fromSalespersonId ?? "" },
    skip: !productNav?.fromSalespersonId,
  });

  const product = data?.product;
  const title =
    product?.nameFr && product?.nameEn
      ? productDisplayName(locale, product)
      : null;
  const exhibitorName = exhData?.exhibitor?.companyName ?? null;
  const salespersonName = spData?.salesperson?.name ?? null;

  if (!productNav) {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link to="/vas" />}>
              {t("breadcrumb.catalogRoot")}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            {loading && !title ? (
              <Skeleton className="inline-block h-4 w-36 align-middle" />
            ) : (
              <BreadcrumbPage>
                {title ?? t("breadcrumb.productFallback")}
              </BreadcrumbPage>
            )}
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }

  const exhibitorId = productNav.fromExhibitorId;
  const spId = productNav.fromSalespersonId;

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {spId ? (
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link to={`/sales-representatives/${spId}`} />}>
              {spLoading && !salespersonName ? (
                <Skeleton className="inline-block h-4 w-36 align-middle" />
              ) : (
                (salespersonName ?? tSp("breadcrumb.salespersonFallback"))
              )}
            </BreadcrumbLink>
          </BreadcrumbItem>
        ) : (
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link to="/exhibitors" />}>
              {tExh("breadcrumb.listRoot")}
            </BreadcrumbLink>
          </BreadcrumbItem>
        )}
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink
            render={
              <Link
                to={`/exhibitors/${exhibitorId}`}
                {...(spId != null
                  ? { state: salespersonNavState(spId) }
                  : {})}
              />
            }
          >
            {exhLoading && !exhibitorName ? (
              <Skeleton className="inline-block h-4 w-36 align-middle" />
            ) : (
              (exhibitorName ?? tExh("breadcrumb.exhibitorFallback"))
            )}
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          {loading && !title ? (
            <Skeleton className="inline-block h-4 w-36 align-middle" />
          ) : (
            <BreadcrumbPage>
              {title ?? t("breadcrumb.productFallback")}
            </BreadcrumbPage>
          )}
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
