"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useContainerMinWidth } from "@/hooks/use-container-min-width";

type ClampStyle = {
  lineClamp: number;
  maxHeightPx: number;
};

type AdaptiveLineClampTextProps = {
  text: string;
  className?: string;
  /** Nombre de lignes en layout empilé (< lg). */
  fallbackLineClamp?: number;
  onTruncatedChange?: (truncated: boolean) => void;
};

function readLineHeight(el: HTMLElement): number {
  const style = getComputedStyle(el);
  let lineHeight = parseFloat(style.lineHeight);
  if (Number.isNaN(lineHeight)) {
    const fontSize = parseFloat(style.fontSize);
    lineHeight = Number.isNaN(fontSize) ? 20 : fontSize * 1.25;
  }
  return lineHeight;
}

/**
 * En layout large : remplit la hauteur du conteneur flex parent et affiche
 * autant de lignes que possible, avec « … » si le texte dépasse.
 * En layout étroit : line-clamp fixe (fallback).
 */
export function AdaptiveLineClampText({
  text,
  className,
  fallbackLineClamp = 3,
  onTruncatedChange,
}: AdaptiveLineClampTextProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);
  const wideLayout = useContainerMinWidth(textRef);
  const [clampStyle, setClampStyle] = useState<ClampStyle | null>(null);
  const onTruncatedChangeRef = useRef(onTruncatedChange);
  const truncatedRef = useRef<boolean | null>(null);

  // eslint-disable-next-line react-hooks/refs -- keeps ref synced with latest callback prop
  onTruncatedChangeRef.current = onTruncatedChange;

  const measure = useCallback(() => {
    const container = containerRef.current;
    const el = textRef.current;
    if (!container || !el) {
      return;
    }

    if (!wideLayout) {
      setClampStyle((prev) => (prev === null ? prev : null));
      return;
    }

    const height = container.clientHeight;
    if (height <= 0) {
      return;
    }

    const lineHeight = readLineHeight(el);
    const lineClamp = Math.max(1, Math.floor((height - 1) / lineHeight));
    const maxHeightPx = lineClamp * lineHeight;

    setClampStyle((prev) => {
      if (
        prev?.lineClamp === lineClamp &&
        prev?.maxHeightPx === maxHeightPx
      ) {
        return prev;
      }
      return { lineClamp, maxHeightPx };
    });
  }, [wideLayout]);

  const reportTruncation = useCallback(() => {
    const el = textRef.current;
    if (!el) {
      return;
    }
    const truncated = el.scrollHeight > el.clientHeight + 1;
    if (truncatedRef.current === truncated) {
      return;
    }
    truncatedRef.current = truncated;
    onTruncatedChangeRef.current?.(truncated);
  }, []);

  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- imperative DOM measurement, not render-derived state
    measure();
  }, [text, measure]);

  useLayoutEffect(() => {
    reportTruncation();
  }, [text, clampStyle, wideLayout, reportTruncation]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [measure]);

  const paragraphClassName = cn(
    "text-muted-foreground text-sm",
    wideLayout
      ? "overflow-hidden [display:-webkit-box] [-webkit-box-orient:vertical]"
      : `line-clamp-${fallbackLineClamp}`,
    !wideLayout && className,
  );

  const paragraph = (
    <p
      ref={textRef}
      className={paragraphClassName}
      style={
        wideLayout && clampStyle
          ? {
              WebkitLineClamp: clampStyle.lineClamp,
              maxHeight: clampStyle.maxHeightPx,
            }
          : undefined
      }
    >
      {text}
    </p>
  );

  if (!wideLayout) {
    return paragraph;
  }

  return (
    <div
      ref={containerRef}
      className={cn("min-h-0 flex-1 overflow-hidden", className)}
    >
      {paragraph}
    </div>
  );
}
