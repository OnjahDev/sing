"use client";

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
import { ExhibitorDetailBreadcrumb } from "@/components/exhibitors/exhibitor-detail-breadcrumb";
import { SalespersonDetailBreadcrumb } from "@/components/salespeople/salesperson-detail-breadcrumb";
import { VasDetailBreadcrumb } from "@/components/vas/vas-detail-breadcrumb";
import { VasCatalogBreadcrumb } from "@/components/vas/vas-catalog-breadcrumb";

export function AppBreadcrumb() {
  const { t } = useTranslation("app");
  const location = useLocation();
  const pathname = location.pathname;

  if (pathname === "/" || pathname === "/cockpit") {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>{t("breadcrumb.cockpit")}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }

  if (pathname === "/admin") {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>{t("breadcrumb.admin")}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }

  if (pathname.startsWith("/vas/")) {
    const productId = pathname.slice("/vas/".length).split("/")[0];
    if (productId) {
      return <VasDetailBreadcrumb productId={productId} />;
    }
  }

  if (pathname.startsWith("/sales-representatives/")) {
    const salespersonId = pathname
      .slice("/sales-representatives/".length)
      .split("/")[0];
    if (salespersonId) {
      return <SalespersonDetailBreadcrumb salespersonId={salespersonId} />;
    }
  }

  if (pathname.startsWith("/exhibitors/")) {
    const exhibitorId = pathname.slice("/exhibitors/".length).split("/")[0];
    if (exhibitorId) {
      return <ExhibitorDetailBreadcrumb exhibitorId={exhibitorId} />;
    }
  }

  if (pathname === "/sales-representatives") {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>{t("breadcrumb.salespeopleCatalog")}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }

  if (pathname === "/exhibitors") {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>{t("breadcrumb.myAccounts")}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }

  if (pathname === "/vas") {
    return <VasCatalogBreadcrumb />;
  }

  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem className="hidden md:block">
          <BreadcrumbLink render={<Link to="/" />}>
            {t("breadcrumb.application")}
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className="hidden md:block" />
        <BreadcrumbItem>
          <BreadcrumbPage>{t("breadcrumb.cockpit")}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
