"use client";

import {
  cloneElement,
  isValidElement,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { ListFilterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type FilterPanelChildProps = {
  open?: boolean;
  onClose?: () => void;
};

type ColumnFilterButtonProps = {
  active?: boolean;
  ariaLabel: string;
  children: ReactNode;
  align?: "start" | "center" | "end";
  className?: string;
};

export function ColumnFilterButton({
  active = false,
  ariaLabel,
  children,
  align = "start",
  className,
}: ColumnFilterButtonProps) {
  const [open, setOpen] = useState(false);
  const handleClose = () => setOpen(false);

  const panel =
    isValidElement(children) && children != null
      ? cloneElement(children as ReactElement<FilterPanelChildProps>, {
          open,
          onClose: handleClose,
        })
      : children;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={cn(
              "relative shrink-0 text-muted-foreground hover:text-foreground",
              active && "text-primary",
              className,
            )}
            aria-label={ariaLabel}
            aria-expanded={open}
            data-filter-active={active ? "" : undefined}
            onClick={(e) => e.stopPropagation()}
          />
        }
      >
        <ListFilterIcon className="size-3.5" aria-hidden />
        {active ? (
          <span
            className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-primary"
            aria-hidden
          />
        ) : null}
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className="w-64 p-0"
        onClick={(e) => e.stopPropagation()}
      >
        {panel}
      </PopoverContent>
    </Popover>
  );
}
