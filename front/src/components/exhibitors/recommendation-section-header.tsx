"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  recommendationSectionAccentIconClassName,
  recommendationSectionIconClassName,
  recommendationSectionIconContainerClassName,
  recommendationSectionIconElement,
} from "@/lib/recommendation-section-meta";

export type RecommendationSectionHeaderSize = "section" | "subsection";

type RecommendationSectionHeaderProps = {
  sectionKey: string;
  title: string;
  description?: string | null;
  subtitle?: ReactNode;
  /** Badge ou libellé affiché à droite du titre (ex. synthèse IA). */
  titleAddon?: ReactNode;
  footer?: ReactNode;
  className?: string;
  size?: RecommendationSectionHeaderSize;
  hideIcon?: boolean;
  /** Indentation du footer (défaut selon `size`). */
  footerClassName?: string;
};

const sizeStyles: Record<
  RecommendationSectionHeaderSize,
  {
    container: string;
    icon: string;
    title: string;
    footerPl: string;
    root: string;
  }
> = {
  section: {
    container: "size-10",
    icon: "size-5",
    title: "text-lg",
    footerPl: "pl-0",
    root: "mt-8",
  },
  subsection: {
    container: "size-8",
    icon: "size-4",
    title: "text-base",
    footerPl: "pl-11",
    root: "",
  },
};

export function RecommendationSectionHeader({
  sectionKey,
  title,
  description,
  subtitle,
  titleAddon,
  footer,
  className,
  size = "section",
  hideIcon = false,
  footerClassName,
}: RecommendationSectionHeaderProps) {
  const styles = sizeStyles[size];
  const isSectionTitle = size === "section";

  const accentIcon = recommendationSectionAccentIconClassName(sectionKey);

  const iconNode = !hideIcon ? (
    isSectionTitle ? (
      recommendationSectionIconElement(sectionKey, {
        className: cn("size-5 shrink-0", accentIcon),
        "aria-hidden": true,
      })
    ) : (
      <div
        className={cn(
          "flex shrink-0 items-center justify-center rounded-lg border shadow-xs",
          styles.container,
          recommendationSectionIconContainerClassName(sectionKey),
        )}
      >
        {recommendationSectionIconElement(sectionKey, {
          className: cn(
            styles.icon,
            recommendationSectionIconClassName(sectionKey),
          ),
          "aria-hidden": true,
        })}
      </div>
    )
  ) : null;

  if (isSectionTitle) {
    return (
      <div className={cn(styles.root, className)}>
        <div className="flex items-center gap-2.5">
          {iconNode}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className={cn(
                  "font-semibold text-foreground leading-snug",
                  styles.title,
                )}
              >
                {title}
              </h3>
              {titleAddon}
            </div>
          </div>
        </div>
        {subtitle ? (
          <div
            className={cn(
              "mt-1 text-muted-foreground text-sm leading-relaxed",
              !hideIcon && "pl-7",
            )}
          >
            {subtitle}
          </div>
        ) : null}
        {description ? (
          <p
            className={cn(
              "mt-1 text-muted-foreground text-sm leading-relaxed",
              !hideIcon && "pl-7",
            )}
          >
            {description}
          </p>
        ) : null}
        {footer ? (
          <div className={cn("mt-2", footerClassName ?? styles.footerPl)}>
            {footer}
          </div>
        ) : null}
      </div>
    );
  }

  const titleBlock = (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <h3
          className={cn(
            "font-semibold text-foreground leading-snug",
            styles.title,
          )}
        >
          {title}
        </h3>
        {titleAddon}
      </div>
      {subtitle ? (
        <div className="mt-1 text-muted-foreground text-sm leading-relaxed">
          {subtitle}
        </div>
      ) : null}
      {description ? (
        <p className="mt-1 text-muted-foreground text-sm leading-relaxed">
          {description}
        </p>
      ) : null}
    </div>
  );

  return (
    <div className={cn("my-2", className)}>
      <div className="flex items-center gap-3">
        {iconNode}
        {titleBlock}
      </div>
      {footer ? (
        <div className={cn("mt-2", footerClassName ?? styles.footerPl)}>
          {footer}
        </div>
      ) : null}
    </div>
  );
}
