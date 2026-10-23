"use client";

import { useCallback } from "react";
import { useLocation } from "react-router-dom";
import { useExhibitorDetailScrollOptional } from "@/providers/exhibitor-detail-scroll-provider";
import {
  buildProductNavState,
  type ProductFromExhibitorNavState,
} from "@/lib/nav-location-state";
import {
  captureExhibitorScrollRestore,
  saveExhibitorScrollRestore,
} from "@/lib/exhibitor-scroll-restore";

export function useExhibitorProductLink(exhibitorId: string) {
  const location = useLocation();
  const scrollContext = useExhibitorDetailScrollOptional();

  const getProductLinkProps = useCallback(
    (
      productId: string,
    ): {
      to: string;
      state: ProductFromExhibitorNavState;
      onClick: () => void;
    } => ({
      to: `/vas/${productId}`,
      state: buildProductNavState(exhibitorId, location.state),
      onClick: () => {
        saveExhibitorScrollRestore(
          exhibitorId,
          captureExhibitorScrollRestore(
            scrollContext?.scrollRoot ?? null,
            productId,
          ),
        );
      },
    }),
    [exhibitorId, location.state, scrollContext?.scrollRoot],
  );

  return { getProductLinkProps };
}
