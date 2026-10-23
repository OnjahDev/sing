"use client";

import { useMemo } from "react";
import type { VasProductQuery } from "@comexposium_vas/graphql";
import { MoneyAmount } from "@/components/ui/money-amount";
import { resolveProductPreviewUrl } from "@/lib/api-base";
import { sanitizeProductDescriptionHtml } from "@/lib/sanitize-product-html";
import { useAppLocale } from "@/providers/locale-context";
import { productDisplayName } from "@/components/vas/product-display-name";
import { hasMeaningfulMargeInterneVas } from "@/lib/vas-catalog-v2";
import { useTranslation } from "react-i18next";
type VasProductDetailViewProps = {
  product: NonNullable<VasProductQuery["product"]>;
};

export function VasProductDetailView({ product }: VasProductDetailViewProps) {
  const { t } = useTranslation("vas");
  const { locale } = useAppLocale();
  const title = productDisplayName(locale, product);
  const heroSrc = resolveProductPreviewUrl(product.primaryImageUrl);

  const rawDescription =
    locale === "en" ? product.descriptionEn : product.descriptionFr;

  const safeDescriptionHtml = useMemo(() => {
    if (rawDescription == null || rawDescription.trim() === "") {
      return null;
    }
    return sanitizeProductDescriptionHtml(rawDescription);
  }, [rawDescription]);

  return (
    <article className="flex flex-col gap-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="lg:w-1/2">
          {heroSrc != null ? (
            <img
              src={heroSrc}
              alt=""
              className="max-h-[min(70vh,520px)] w-full rounded-xl border object-contain"
            />
          ) : (
            <div
              className="max-h-[min(70vh,520px)] min-h-[min(40vh,280px)] w-full rounded-xl border bg-muted"
              aria-hidden
            />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div>
            <h1 className="font-heading text-2xl leading-tight">{title}</h1>
            <p className="text-muted-foreground text-sm">
              {t("detail.code")} : {product.code}
            </p>
          </div>
          <dl className="grid gap-2 text-sm">
            <div className="flex flex-wrap gap-2">
              <dt className="text-muted-foreground">{t("detail.type")}</dt>
              <dd>{product.type}</dd>
            </div>
            <div className="flex flex-wrap gap-2">
              <dt className="text-muted-foreground">{t("detail.price")}</dt>
              <dd>
                <MoneyAmount
                  value={product.basePrice}
                  variant="product"
                  currency={product.currency}
                />
              </dd>
            </div>
            {product.dateLimiteCommandeVas ? (
              <div className="flex flex-wrap gap-2">
                <dt className="text-muted-foreground">{t("detail.orderDeadline")}</dt>
                <dd className="tabular-nums">
                  {new Date(
                    `${product.dateLimiteCommandeVas}T00:00:00`,
                  ).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </dd>
              </div>
            ) : null}
            {hasMeaningfulMargeInterneVas(product.margeInterneVas) ? (
              <div className="flex flex-wrap gap-2">
                <dt className="text-muted-foreground">{t("detail.internalMargin")}</dt>
                <dd>{product.margeInterneVas}</dd>
              </div>
            ) : null}
            {product.kpiDigitaux?.trim() ? (
              <div className="flex flex-wrap gap-2">
                <dt className="text-muted-foreground">{t("detail.digitalKpis")}</dt>
                <dd>{product.kpiDigitaux}</dd>
              </div>
            ) : null}
          </dl>
          {safeDescriptionHtml ? (
            <section className="flex flex-col gap-2">
              <h2 className="font-medium text-sm">{t("detail.description")}</h2>
              <div
                className="product-description-html text-muted-foreground text-sm [&_a]:break-words [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:border-muted [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_li]:my-1 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_p]:last:mb-0 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6"
                // HTML catalogue sanitisé en amont par DOMPurify (cf. safeDescriptionHtml)
                dangerouslySetInnerHTML={{ __html: safeDescriptionHtml }}
              />
            </section>
          ) : null}
        </div>
      </div>
    </article>
  );
}
