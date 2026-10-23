"use client";

import { useQuery } from "@apollo/client/react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { VasSalespersonDocument } from "@comexposium_vas/graphql";

type SalespersonDetailBreadcrumbProps = {
  salespersonId: string;
};

export function SalespersonDetailBreadcrumb({
  salespersonId,
}: SalespersonDetailBreadcrumbProps) {
  const { t } = useTranslation("salespeople");
  const { data, loading } = useQuery(VasSalespersonDocument, {
    variables: { id: salespersonId },
  });

  const name = data?.salesperson?.name ?? null;

  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link to="/sales-representatives" />}>
            {t("breadcrumb.listRoot")}
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          {loading && !name ? (
            <Skeleton className="inline-block h-4 w-36 align-middle" />
          ) : (
            <BreadcrumbPage>
              {name ?? t("breadcrumb.salespersonFallback")}
            </BreadcrumbPage>
          )}
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
