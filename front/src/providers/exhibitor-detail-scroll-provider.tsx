"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ActiveRecommendationSection = {
  key: string;
  title: string;
};

/** Fil d'Ariane catalogue VAS selon la section visible au scroll. */
export type ActiveCatalogTrail = {
  category: string;
  subFamily?: string;
  subSubFamily?: string;
};

function recommendationSectionEqual(
  a: ActiveRecommendationSection | null,
  b: ActiveRecommendationSection | null,
): boolean {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  return a.key === b.key && a.title === b.title;
}

function catalogTrailEqual(
  a: ActiveCatalogTrail | null,
  b: ActiveCatalogTrail | null,
): boolean {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  return (
    a.category === b.category &&
    a.subFamily === b.subFamily &&
    a.subSubFamily === b.subSubFamily
  );
}

type ExhibitorDetailScrollContextValue = {
  scrollRoot: HTMLElement | null;
  setScrollRoot: (element: HTMLElement | null) => void;
  activeRecommendationSection: ActiveRecommendationSection | null;
  setActiveRecommendationSection: (
    section: ActiveRecommendationSection | null,
  ) => void;
  activeCatalogTrail: ActiveCatalogTrail | null;
  setActiveCatalogTrail: (trail: ActiveCatalogTrail | null) => void;
};

const ExhibitorDetailScrollContext =
  createContext<ExhibitorDetailScrollContextValue | null>(null);

export function ExhibitorDetailScrollProvider({ children }: { children: ReactNode }) {
  const [scrollRoot, setScrollRootState] = useState<HTMLElement | null>(null);
  const [activeRecommendationSection, setActiveRecommendationSectionState] =
    useState<ActiveRecommendationSection | null>(null);
  const [activeCatalogTrail, setActiveCatalogTrailState] =
    useState<ActiveCatalogTrail | null>(null);

  const setScrollRoot = useCallback((element: HTMLElement | null) => {
    setScrollRootState(element);
    if (!element) {
      setActiveRecommendationSectionState(null);
      setActiveCatalogTrailState(null);
    }
  }, []);

  const setActiveRecommendationSection = useCallback(
    (section: ActiveRecommendationSection | null) => {
      setActiveRecommendationSectionState((prev) =>
        recommendationSectionEqual(prev, section) ? prev : section,
      );
    },
    [],
  );

  const setActiveCatalogTrail = useCallback((trail: ActiveCatalogTrail | null) => {
    setActiveCatalogTrailState((prev) =>
      catalogTrailEqual(prev, trail) ? prev : trail,
    );
  }, []);

  const value = useMemo(
    () => ({
      scrollRoot,
      setScrollRoot,
      activeRecommendationSection,
      setActiveRecommendationSection,
      activeCatalogTrail,
      setActiveCatalogTrail,
    }),
    [
      scrollRoot,
      setScrollRoot,
      activeRecommendationSection,
      setActiveRecommendationSection,
      activeCatalogTrail,
      setActiveCatalogTrail,
    ],
  );

  return (
    <ExhibitorDetailScrollContext.Provider value={value}>
      {children}
    </ExhibitorDetailScrollContext.Provider>
  );
}

export function useExhibitorDetailScroll() {
  const context = useContext(ExhibitorDetailScrollContext);
  if (!context) {
    throw new Error(
      "useExhibitorDetailScroll must be used within ExhibitorDetailScrollProvider",
    );
  }
  return context;
}

export function useExhibitorDetailScrollOptional() {
  return useContext(ExhibitorDetailScrollContext);
}
