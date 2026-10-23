"use client";

import type { ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { RecommendationSectionHeader } from "@/components/exhibitors/recommendation-section-header";
import {
  recommendationSectionSurfaceClassName,
  recommendationSectionTriggerHoverClassName,
} from "@/lib/recommendation-section-meta";
import { cn } from "@/lib/utils";

type RecommendationCollapsibleSubsectionProps = {
  sectionKey: string;
  title: string;
  description?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  contentClassName?: string;
  titleAddon?: ReactNode;
  /** `card` : bordure sur le conteneur entier (Aide à la vente). Défaut : style VAS. */
  variant?: "default" | "card" | "static";
  /** Désactive l’ouverture / fermeture (sections verrouillées). */
  disabled?: boolean;
};

export function RecommendationCollapsibleSubsection({
  sectionKey,
  title,
  description,
  open,
  onOpenChange,
  children,
  footer,
  className,
  contentClassName,
  titleAddon,
  variant = "default",
  disabled = false,
}: RecommendationCollapsibleSubsectionProps) {
  const isCardVariant = variant === "card";
  const isStaticVariant = variant === "static";
  const surfaceClassName = recommendationSectionSurfaceClassName(sectionKey, {
    open: isStaticVariant ? true : open,
  });
  const triggerHoverClassName =
    recommendationSectionTriggerHoverClassName(sectionKey);
  const hasTintedSurface = Boolean(surfaceClassName);

  if (isStaticVariant) {
    return (
      <section
        className={cn(
          "min-w-0 max-w-full overflow-hidden rounded-lg border shadow-xs",
          surfaceClassName ?? "border-border bg-card",
          className,
        )}
      >
        <div
          className={cn(
            "border-border border-b p-3",
            hasTintedSurface ? triggerHoverClassName : undefined,
          )}
        >
          <RecommendationSectionHeader
            sectionKey={sectionKey}
            title={title}
            description={description}
            footer={footer}
            titleAddon={titleAddon}
            size="subsection"
            className="my-0"
          />
        </div>
        <div className={cn("px-0 pt-0 pb-0", contentClassName)}>{children}</div>
      </section>
    );
  }

  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => {
        if (!disabled) {
          onOpenChange(next);
        }
      }}
      className={cn(
        "min-w-0 max-w-full",
        isCardVariant &&
          cn(
            "overflow-hidden rounded-lg border shadow-xs",
            surfaceClassName ?? "border-border bg-card",
          ),
        className,
      )}
    >
      <CollapsibleTrigger
        type="button"
        disabled={disabled}
        aria-disabled={disabled}
        className={cn(
          "flex w-full items-center gap-2 p-3 text-left transition-colors",
          hasTintedSurface
            ? triggerHoverClassName
            : "hover:bg-muted/30",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0",
          disabled &&
            "cursor-not-allowed opacity-60 hover:bg-transparent focus-visible:ring-0",
          isCardVariant
            ? open && "border-b border-current/10"
            : cn(
                "rounded-lg border shadow-xs",
                recommendationSectionSurfaceClassName(sectionKey, { open }) ??
                  "border-border bg-card",
                open ? "rounded-b-none" : undefined,
              ),
        )}
      >
        <div className="min-w-0 flex-1">
          <RecommendationSectionHeader
            sectionKey={sectionKey}
            title={title}
            description={description}
            footer={footer}
            titleAddon={titleAddon}
            size="subsection"
            className="my-0 pointer-events-none"
          />
        </div>
        <ChevronDownIcon
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </CollapsibleTrigger>
      <CollapsibleContent
        className={cn(
          isCardVariant ? "px-3 pt-3 pb-3 pl-11" : "px-3 pt-1 pb-3 pl-11",
          contentClassName,
        )}
      >
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
