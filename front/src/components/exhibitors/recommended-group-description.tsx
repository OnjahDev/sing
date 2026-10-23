"use client";

import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { InfoIcon } from "lucide-react";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import type { ProductFromExhibitorNavState } from "@/lib/nav-location-state";
import { cn } from "@/lib/utils";

const descriptionBlockClassName =
  "flex min-h-0 flex-col gap-2 rounded-lg text-left outline-none";

type RecommendedGroupDescriptionProps = {
  title: string;
  description: string;
  productTo?: string;
  productLinkState?: ProductFromExhibitorNavState;
  onProductLinkClick?: () => void;
  variantLinkHoverClassName?: string | null;
};

export function RecommendedGroupTitle({
  title,
  className,
}: {
  title: string;
  className?: string;
}) {
  return (
    <span className={cn("font-semibold text-base leading-snug", className)}>
      {title}
    </span>
  );
}

function RecommendedDescriptionHoverContent({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <HoverCardContent side="top" align="start" className="w-80 space-y-2">
      <RecommendedGroupTitle title={title} />
      <p className="whitespace-pre-wrap text-muted-foreground text-sm">
        {description}
      </p>
    </HoverCardContent>
  );
}

export function RecommendedGroupDescription({
  title,
  description,
  productTo,
  productLinkState,
  onProductLinkClick,
  variantLinkHoverClassName,
}: RecommendedGroupDescriptionProps) {
  const { t } = useTranslation("vas");

  const isNavigable = productTo != null;
  const linkHoverClassName = cn(
    "cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-ring",
    variantLinkHoverClassName ?? "hover:bg-muted/50",
  );
  const infoButtonClassName = cn(
    "inline-flex shrink-0 rounded-md p-0.5 text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring",
    variantLinkHoverClassName ?? "hover:bg-muted/50 hover:text-foreground",
  );

  return (
    <div className={descriptionBlockClassName}>
      <div className="flex min-w-0 items-start gap-1.5">
        {isNavigable ? (
          <Link
            to={productTo}
            state={productLinkState}
            onClick={onProductLinkClick}
            className={cn("min-w-0 rounded-lg", linkHoverClassName)}
            aria-label={`${title}. ${t("catalog.openProductDetail")}`}
          >
            <RecommendedGroupTitle title={title} />
          </Link>
        ) : (
          <RecommendedGroupTitle title={title} className="min-w-0" />
        )}
        <HoverCard>
          <HoverCardTrigger
            render={<button type="button" />}
            delay={200}
            closeDelay={120}
            className={infoButtonClassName}
            aria-label={t("detail.description")}
          >
            <InfoIcon className="size-4" aria-hidden />
          </HoverCardTrigger>
          <RecommendedDescriptionHoverContent
            title={title}
            description={description}
          />
        </HoverCard>
      </div>
    </div>
  );
}
