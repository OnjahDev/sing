"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type TruncatedTextWithTooltipProps = {
  text: string;
  className?: string;
  tooltipClassName?: string;
};

export function TruncatedTextWithTooltip({
  text,
  className,
  tooltipClassName,
}: TruncatedTextWithTooltipProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [truncated, setTruncated] = useState(false);

  const checkOverflow = useCallback(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    setTruncated(el.scrollWidth > el.clientWidth);
  }, []);

  useLayoutEffect(() => {
    checkOverflow();
  }, [text, checkOverflow]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(checkOverflow);
    observer.observe(el);
    return () => observer.disconnect();
  }, [checkOverflow]);

  const spanClassName = cn("block min-w-0 truncate", className);

  if (!truncated) {
    return (
      <span ref={ref} className={spanClassName}>
        {text}
      </span>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger render={<span ref={ref} className={spanClassName} />}>
        {text}
      </TooltipTrigger>
      <TooltipContent side="top" className={cn("max-w-sm", tooltipClassName)}>
        {text}
      </TooltipContent>
    </Tooltip>
  );
}
