"use client";

import { useEffect } from "react";
import { useExhibitorDetailScroll } from "@/providers/exhibitor-detail-scroll-provider";

const SECTION_SELECTOR = "[data-recommendation-section]";

/**
 * Met à jour le fil d'Ariane selon la section de recommandations la plus visible
 * dans le conteneur scrollable de la fiche exposant.
 */
export function useRecommendationSectionScrollSpy(enabled: boolean) {
  const { scrollRoot, setActiveRecommendationSection, setActiveCatalogTrail } =
    useExhibitorDetailScroll();

  useEffect(() => {
    if (!enabled) {
      return;
    }

    if (!scrollRoot) {
      return;
    }

    const ratios = new Map<string, number>();

    const pickActiveSection = () => {
      const sections = scrollRoot.querySelectorAll<HTMLElement>(SECTION_SELECTOR);
      if (sections.length === 0) {
        setActiveRecommendationSection(null);
        return;
      }

      let bestKey: string | null = null;
      let bestRatio = 0;
      for (const [key, ratio] of ratios) {
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestKey = key;
        }
      }

      if (!bestKey || bestRatio <= 0) {
        const recommendations = scrollRoot.querySelector("#recommendations");
        if (recommendations) {
          const rootRect = scrollRoot.getBoundingClientRect();
          const blockRect = recommendations.getBoundingClientRect();
          const focusLine = rootRect.top + rootRect.height * 0.35;
          if (blockRect.top <= focusLine && blockRect.bottom > rootRect.top + 48) {
            const first = sections[0];
            const key = first.getAttribute("data-recommendation-section");
            const title = first.getAttribute("data-section-title");
            if (key && title) {
              setActiveRecommendationSection({ key, title });
              return;
            }
          }
        }
        setActiveRecommendationSection(null);
        return;
      }

      const activeEl = scrollRoot.querySelector<HTMLElement>(
        `[data-recommendation-section="${bestKey}"]`,
      );
      const title = activeEl?.getAttribute("data-section-title");
      if (!title) {
        setActiveRecommendationSection(null);
        return;
      }

      setActiveRecommendationSection({ key: bestKey, title });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const key = entry.target.getAttribute("data-recommendation-section");
          if (!key) {
            continue;
          }
          ratios.set(key, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        pickActiveSection();
      },
      {
        root: scrollRoot,
        threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
        rootMargin: "-48px 0px -40% 0px",
      },
    );

    const observeSections = () => {
      observer.disconnect();
      ratios.clear();
      const sections = scrollRoot.querySelectorAll<HTMLElement>(SECTION_SELECTOR);
      for (const section of sections) {
        observer.observe(section);
      }
      pickActiveSection();
    };

    observeSections();

    let trackedSectionCount = sectionsCount(scrollRoot);
    const mutationObserver = new MutationObserver(() => {
      const nextCount = sectionsCount(scrollRoot);
      if (nextCount === trackedSectionCount) {
        return;
      }
      trackedSectionCount = nextCount;
      observeSections();
    });

    const recommendationsRoot = scrollRoot.querySelector("#recommendations");
    if (recommendationsRoot) {
      mutationObserver.observe(recommendationsRoot, {
        childList: true,
        subtree: true,
      });
    }

    const onScroll = () => {
      pickActiveSection();
    };
    scrollRoot.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      observer.disconnect();
      mutationObserver.disconnect();
      scrollRoot.removeEventListener("scroll", onScroll);
      setActiveRecommendationSection(null);
    };
  }, [enabled, scrollRoot, setActiveRecommendationSection]);

  useEffect(() => {
    if (enabled) {
      return;
    }
    setActiveRecommendationSection(null);
    setActiveCatalogTrail(null);
  }, [enabled, setActiveRecommendationSection, setActiveCatalogTrail]);
}

function sectionsCount(scrollRoot: HTMLElement): number {
  return scrollRoot.querySelectorAll(SECTION_SELECTOR).length;
}
