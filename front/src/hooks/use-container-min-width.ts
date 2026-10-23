"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

/** Seuil aligné sur `@min-[64rem]/exhibitor-main` (layout 2 colonnes carte groupe). */
export const EXHIBITOR_MAIN_WIDE_MIN_PX = 1024;

function findInlineSizeContainer(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null;
  while (node) {
    const { containerType } = getComputedStyle(node);
    if (containerType.includes("size") || containerType.includes("inline-size")) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

/**
 * Vrai lorsque le conteneur `@container` le plus proche est au moins `minWidthPx` de large.
 * Utilisé à la place des media queries viewport quand un panneau latéral réduit la zone utile.
 */
export function useContainerMinWidth(
  anchorRef: RefObject<HTMLElement | null>,
  minWidthPx: number = EXHIBITOR_MAIN_WIDE_MIN_PX,
): boolean {
  const [matches, setMatches] = useState(false);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor) {
      return;
    }

    const container = findInlineSizeContainer(anchor);
    if (!container) {
      setMatches((prev) => {
        const next = window.innerWidth >= minWidthPx;
        return prev === next ? prev : next;
      });
      return;
    }

    const update = () => {
      setMatches((prev) => {
        const next = container.clientWidth >= minWidthPx;
        return prev === next ? prev : next;
      });
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, [anchorRef, minWidthPx]);

  return matches;
}
