"use client";

import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ChevronRightIcon, SparklesIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import type { VasSalespeopleQuery } from "@comexposium_vas/graphql";
import { MoneyAmount } from "@/components/ui/money-amount";
import { getSalespersonAvatarDataUri } from "@/lib/salesperson-avatar-color";
import { getSalesRepresentativeCatalogMock } from "@/lib/sales-representative-catalog-mock";
import { cn } from "@/lib/utils";

type SalesRepresentativeCardProps = {
  salesperson: VasSalespeopleQuery["salespeople"]["edges"][number]["node"];
};

const AVATAR_RENDER_PX = 112;
const AVATAR_DISPLAY_PX = 80;

export function SalesRepresentativeCard({ salesperson }: SalesRepresentativeCardProps) {
  const { t } = useTranslation("salespeople");

  const avatarSrc = useMemo(
    () =>
      getSalespersonAvatarDataUri(
        salesperson.id,
        AVATAR_RENDER_PX,
        salesperson.email,
      ),
    [salesperson.id, salesperson.email],
  );

  const mock = useMemo(
    () => getSalesRepresentativeCatalogMock(salesperson.id),
    [salesperson.id],
  );

  const managedLabel = t("catalog.managedAccounts", {
    count: salesperson.assignedExhibitorCount,
  });

  const ariaLabel = `${salesperson.name}, ${salesperson.email}. ${t("catalog.openDetail")}`;

  return (
    <Link
      to={`/sales-representatives/${salesperson.id}`}
      aria-label={ariaLabel}
      className="group block h-full rounded-xl outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="flex h-full w-full flex-col overflow-hidden pt-0 transition-[box-shadow] group-hover:shadow-md group-hover:ring-foreground/20">
        <CardHeader className="flex flex-col items-center gap-3 border-0 px-6 pt-6 pb-0 text-center">
          <div
            className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted p-1 ring-1 ring-border"
            aria-hidden
          >
            <img
              src={avatarSrc}
              alt=""
              width={AVATAR_DISPLAY_PX}
              height={AVATAR_DISPLAY_PX}
              className="size-full rounded-full object-cover"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <CardTitle className="line-clamp-2 text-balance text-base leading-snug">
              {salesperson.name}
            </CardTitle>
            <p className="line-clamp-2 text-muted-foreground text-xs leading-snug">
              {salesperson.email}
            </p>
          </div>
        </CardHeader>

        <CardContent className="flex flex-1 flex-col gap-3 px-6 pt-4 pb-2">
          <div className="grid gap-2.5 text-left text-xs">
            <div className="flex flex-col gap-0.5 border-border/60 border-b pb-2.5">
              <span className="text-muted-foreground">
                {t("catalog.metrics.managedLabel")}
              </span>
              <span className="font-medium text-foreground">{managedLabel}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span>{t("catalog.metrics.expectedRevenueLabel")}</span>
                <SparklesIcon
                  className="size-3.5 shrink-0 opacity-90"
                  aria-hidden={false}
                  aria-label={t("catalog.metrics.expectedRevenueAiBadgeAria")}
                />
              </span>
              <MoneyAmount
                value={mock.expectedRevenueEur}
                className="font-medium text-foreground"
              />
            </div>
          </div>
        </CardContent>

        <CardFooter className="mt-auto border-border/60 border-t !py-3">
          <div
            className={cn(
              buttonVariants({ variant: "default", size: "default" }),
              "w-full justify-center gap-2 pr-2 group-hover:bg-primary/90",
            )}
          >
            <span>{t("catalog.openDetailCta")}</span>
            <ChevronRightIcon className="size-4 shrink-0 opacity-90" aria-hidden />
          </div>
        </CardFooter>
      </Card>
    </Link>
  );
}
