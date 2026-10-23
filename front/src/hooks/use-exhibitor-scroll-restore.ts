"use client";

import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import type { ExhibitorScrollRestore } from "@/lib/exhibitor-scroll-restore";
import {
  clearExhibitorScrollRestore,
  readExhibitorScrollRestore,
  recommendedProductScrollTargetId,
} from "@/lib/exhibitor-scroll-restore";

const RESTORE_TIMEOUT_MS = 4_000;

/**
 * Lit l’état sauvegardé au clic produit et restaure le scroll une fois le DOM prêt.
 */
export function useExhibitorScrollRestore(
  exhibitorId: string,
  scrollContainerRef: React.RefObject<HTMLElement | null>,
): ExhibitorScrollRestore | null {
  const location = useLocation();
  const [scrollRestore, setScrollRestore] = useState<ExhibitorScrollRestore | null>(
    null,
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads scroll restore from external store on navigation
    setScrollRestore(readExhibitorScrollRestore(exhibitorId));
  }, [exhibitorId, location.key]);

  useEffect(() => {
    if (!scrollRestore) {
      return;
    }

    const container = scrollContainerRef.current;
    if (!container) {
      return;
    }

    let cancelled = false;

    const applyScroll = () => {
      if (cancelled) {
        return;
      }
      const target = container.querySelector<HTMLElement>(
        `#${CSS.escape(recommendedProductScrollTargetId(scrollRestore.productId))}`,
      );
      if (target) {
        requestAnimationFrame(() => {
          if (cancelled) {
            return;
          }
          target.scrollIntoView({ block: "center" });
          clearExhibitorScrollRestore(exhibitorId);
          setScrollRestore(null);
        });
        return;
      }
      container.scrollTop = scrollRestore.scrollTop;
      clearExhibitorScrollRestore(exhibitorId);
      setScrollRestore(null);
    };

    const targetId = recommendedProductScrollTargetId(scrollRestore.productId);
    const existing = container.querySelector(`#${CSS.escape(targetId)}`);
    if (existing) {
      requestAnimationFrame(applyScroll);
      return () => {
        cancelled = true;
      };
    }

    const observer = new MutationObserver(() => {
      const target = container.querySelector(`#${CSS.escape(targetId)}`);
      if (target) {
        observer.disconnect();
        requestAnimationFrame(applyScroll);
      }
    });

    observer.observe(container, { childList: true, subtree: true });

    const timeoutId = window.setTimeout(() => {
      observer.disconnect();
      applyScroll();
    }, RESTORE_TIMEOUT_MS);

    return () => {
      cancelled = true;
      observer.disconnect();
      window.clearTimeout(timeoutId);
    };
  }, [exhibitorId, scrollContainerRef, scrollRestore]);

  return scrollRestore;
}
