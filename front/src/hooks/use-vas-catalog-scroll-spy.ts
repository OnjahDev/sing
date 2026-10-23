"use client";

import { useEffect } from "react";
import type { ActiveCatalogTrail } from "@/providers/exhibitor-detail-scroll-provider";
import { useExhibitorDetailScroll } from "@/providers/exhibitor-detail-scroll-provider";

const ANCHOR_SELECTOR = "[data-vas-catalog-anchor]";
const FIRST_SECTION_FOCUS_OFFSET_PX = 96;

const LEVEL_RANK = {
  category: 1,
  subFamily: 2,
  subSubFamily: 3,
} as const;

function readTrailFromAnchor(element: HTMLElement): ActiveCatalogTrail | null {
  const category = element.getAttribute("data-vas-catalog-category");
  if (!category) {
    return null;
  }

  const subFamily = element.getAttribute("data-vas-catalog-sub-family");
  const subSubFamily = element.getAttribute("data-vas-catalog-sub-sub-family");

  return {
    category,
    ...(subFamily ? { subFamily } : {}),
    ...(subSubFamily && subFamily ? { subSubFamily } : {}),
  };
}

/** Le contenu catalogue est atteint quand le haut de la 1ʳᵉ catégorie franchit la zone de lecture. */
function hasReachedFirstCatalogSection(scrollRoot: HTMLElement): boolean {
  const firstCategory = scrollRoot.querySelector<HTMLElement>(
    '[data-vas-catalog-level="category"]',
  );
  if (!firstCategory) {
    return false;
  }

  const rootRect = scrollRoot.getBoundingClientRect();
  const anchorRect = firstCategory.getBoundingClientRect();
  return anchorRect.top <= rootRect.top + FIRST_SECTION_FOCUS_OFFSET_PX;
}

/**
 * Met à jour le fil d'Ariane VAS selon la section du catalogue visible au scroll.
 */
export function useVasCatalogScrollSpy(enabled: boolean) {
  const { scrollRoot, setActiveCatalogTrail, setActiveRecommendationSection } =
    useExhibitorDetailScroll();

  useEffect(() => {
    if (!enabled) {
      return;
    }

    if (!scrollRoot) {
      return;
    }

    const ratios = new Map<HTMLElement, number>();

    const pickActiveTrail = () => {
      if (!hasReachedFirstCatalogSection(scrollRoot)) {
        setActiveCatalogTrail(null);
        return;
      }

      const anchors = scrollRoot.querySelectorAll<HTMLElement>(ANCHOR_SELECTOR);
      if (anchors.length === 0) {
        setActiveCatalogTrail(null);
        return;
      }

      let bestElement: HTMLElement | null = null;
      let bestRank = 0;
      let bestRatio = 0;

      for (const [element, ratio] of ratios) {
        if (ratio <= 0) {
          continue;
        }
        const level = element.getAttribute("data-vas-catalog-level");
        const rank =
          level != null && level in LEVEL_RANK
            ? LEVEL_RANK[level as keyof typeof LEVEL_RANK]
            : 0;
        if (rank > bestRank || (rank === bestRank && ratio > bestRatio)) {
          bestRank = rank;
          bestRatio = ratio;
          bestElement = element;
        }
      }

      if (!bestElement) {
        setActiveCatalogTrail(null);
        return;
      }

      setActiveCatalogTrail(readTrailFromAnchor(bestElement));
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.set(
            entry.target as HTMLElement,
            entry.isIntersecting ? entry.intersectionRatio : 0,
          );
        }
        pickActiveTrail();
      },
      {
        root: scrollRoot,
        threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
        rootMargin: "-56px 0px -45% 0px",
      },
    );

    const observeAnchors = () => {
      observer.disconnect();
      ratios.clear();
      const anchors = scrollRoot.querySelectorAll<HTMLElement>(ANCHOR_SELECTOR);
      for (const anchor of anchors) {
        observer.observe(anchor);
      }
      pickActiveTrail();
    };

    observeAnchors();

    let trackedAnchorCount = anchorCount(scrollRoot);
    const mutationObserver = new MutationObserver(() => {
      const nextCount = anchorCount(scrollRoot);
      if (nextCount === trackedAnchorCount) {
        return;
      }
      trackedAnchorCount = nextCount;
      observeAnchors();
    });
    mutationObserver.observe(scrollRoot, {
      childList: true,
      subtree: true,
    });

    const onScroll = () => {
      pickActiveTrail();
    };
    scrollRoot.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      observer.disconnect();
      mutationObserver.disconnect();
      scrollRoot.removeEventListener("scroll", onScroll);
      setActiveCatalogTrail(null);
    };
  }, [enabled, scrollRoot, setActiveCatalogTrail]);

  useEffect(() => {
    if (enabled) {
      return;
    }
    setActiveCatalogTrail(null);
    setActiveRecommendationSection(null);
  }, [enabled, setActiveCatalogTrail, setActiveRecommendationSection]);
}

function anchorCount(scrollRoot: HTMLElement): number {
  return scrollRoot.querySelectorAll(ANCHOR_SELECTOR).length;
}
