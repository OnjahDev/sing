"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

/** Icône Lucide (ou équivalent) pour l’en-tête de section. */
export type DetailSectionCardIcon = ComponentType<{
  className?: string;
  "aria-hidden"?: boolean;
}>;

export type DetailSectionCardProps = {
  icon: DetailSectionCardIcon;
  title: ReactNode;
  /** Zone à droite du titre (ex. avatar). */
  headerEnd?: ReactNode;
  /** Contenu sous la ligne titre, toujours dans l’en-tête (ex. badge mock). */
  headerFooter?: ReactNode;
  /** Classes Tailwind pour l’icône d’en-tête (défaut : primary). */
  iconClassName?: string;
  /** Rend l’en-tête cliquable pour replier / déplier le contenu. */
  collapsible?: boolean;
  /** État initial lorsque `collapsible` (défaut : ouvert). */
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  cardClassName?: string;
  contentClassName?: string;
};

const headerBarClass =
  "border-border border-b px-4 py-3 [.border-b]:py-3";

/**
 * Carte de section alignée sur la fiche exposant : `Card` compacte, en-tête
 * avec icône `size-4`, titre `text-base`, padding vertical harmonisé.
 */
export function DetailSectionCard({
  icon: Icon,
  title,
  headerEnd,
  headerFooter,
  iconClassName,
  collapsible = false,
  defaultOpen = false,
  open: openProp,
  onOpenChange: onOpenChangeProp,
  children,
  cardClassName,
  contentClassName,
}: DetailSectionCardProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = openProp ?? internalOpen;
  const onOpenChange = onOpenChangeProp ?? setInternalOpen;

  const titleRowInner = (
    <>
      <Icon
        className={cn("size-4 shrink-0 text-primary", iconClassName)}
        aria-hidden
      />
      <CardTitle className="font-heading font-semibold text-base">
        {title}
      </CardTitle>
    </>
  );

  const chevronClassName = cn(
    "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
    open && "rotate-180",
  );

  const chevronAfterActions =
    collapsible && headerEnd ? (
      <CollapsibleTrigger
        type="button"
        className={cn(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-md transition-colors",
          "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0",
        )}
      >
        <ChevronDownIcon className={chevronClassName} aria-hidden />
      </CollapsibleTrigger>
    ) : null;

  const titleRow = collapsible ? (
    <CollapsibleTrigger
      type="button"
      className={cn(
        "flex min-w-0 flex-row items-center gap-2 text-left transition-colors",
        "hover:text-foreground/90",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0",
        headerEnd ? "min-w-0 flex-1" : "w-full",
      )}
    >
      {titleRowInner}
      {!headerEnd ? (
        <ChevronDownIcon className={cn("ml-auto", chevronClassName)} aria-hidden />
      ) : null}
    </CollapsibleTrigger>
  ) : (
    <div
      className={cn(
        "flex min-w-0 flex-row items-center gap-2",
        headerEnd && "flex-1",
      )}
    >
      {titleRowInner}
    </div>
  );

  const cardHeader = (
    <CardHeader
      className={cn(
        headerBarClass,
        collapsible && !open && "border-b-0",
        headerFooter ? "flex flex-col gap-2" : "flex flex-row",
        !headerFooter &&
          (headerEnd
            ? "items-center justify-between gap-4"
            : "items-center gap-2"),
      )}
    >
      {headerFooter ? (
        <>
          {headerEnd ? (
            <div className="flex flex-row items-center justify-between gap-4">
              {titleRow}
              <div className="flex shrink-0 items-center gap-2">
                {headerEnd}
                {chevronAfterActions}
              </div>
            </div>
          ) : (
            titleRow
          )}
          {headerFooter}
        </>
      ) : headerEnd ? (
        <>
          {titleRow}
          <div className="flex shrink-0 items-center gap-2">
            {headerEnd}
            {chevronAfterActions}
          </div>
        </>
      ) : (
        titleRow
      )}
    </CardHeader>
  );

  const cardBody = (
    <CardContent className={cn(contentClassName)}>{children}</CardContent>
  );

  const card = (
    <Card
      className={cn(
        "min-w-0 max-w-full gap-0 border border-border py-0 ring-0",
        cardClassName,
      )}
    >
      {cardHeader}
      {collapsible ? (
        <CollapsibleContent>{cardBody}</CollapsibleContent>
      ) : (
        cardBody
      )}
    </Card>
  );

  if (!collapsible) {
    return card;
  }

  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      {card}
    </Collapsible>
  );
}
