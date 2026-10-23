"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { ExhibitorScrollRestore } from "@/lib/exhibitor-scroll-restore";
import { openSectionKeysToState } from "@/lib/exhibitor-scroll-restore";
import { recommendationSectionDomId } from "@/lib/recommendation-section-meta";

type VasBasketSectionsContextValue = {
  isSectionOpen: (sectionKey: string) => boolean;
  setSectionOpen: (sectionKey: string, open: boolean) => void;
  activateSection: (sectionKey: string) => void;
};

const VasBasketSectionsContext =
  createContext<VasBasketSectionsContextValue | null>(null);

type VasBasketSectionsProviderProps = {
  children: ReactNode;
  scrollRestore?: ExhibitorScrollRestore | null;
};

export function VasBasketSectionsProvider({
  children,
  scrollRestore = null,
}: VasBasketSectionsProviderProps) {
  const [sectionOpenState, setSectionOpenState] = useState<
    Record<string, boolean>
  >(() => openSectionKeysToState(scrollRestore?.openSectionKeys));

  const isSectionOpen = useCallback(
    (sectionKey: string) => sectionOpenState[sectionKey] ?? false,
    [sectionOpenState],
  );

  const setSectionOpen = useCallback((sectionKey: string, open: boolean) => {
    setSectionOpenState((current) => {
      if ((current[sectionKey] ?? false) === open) {
        return current;
      }
      return { ...current, [sectionKey]: open };
    });
  }, []);

  const activateSection = useCallback((sectionKey: string) => {
    setSectionOpenState((current) => {
      if (current[sectionKey] === true) {
        return current;
      }
      return { ...current, [sectionKey]: true };
    });
    const domId = recommendationSectionDomId(sectionKey);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById(domId)?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    });
  }, []);

  const value = useMemo(
    () => ({ isSectionOpen, setSectionOpen, activateSection }),
    [activateSection, isSectionOpen, setSectionOpen],
  );

  return (
    <VasBasketSectionsContext.Provider value={value}>
      {children}
    </VasBasketSectionsContext.Provider>
  );
}

export function useVasBasketSections() {
  const value = useContext(VasBasketSectionsContext);
  if (!value) {
    throw new Error(
      "useVasBasketSections must be used within VasBasketSectionsProvider",
    );
  }
  return value;
}

export function useVasBasketSectionsOptional() {
  return useContext(VasBasketSectionsContext);
}
