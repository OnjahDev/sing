"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import {
  DismissRecommendationCartWithdrawnProductsDocument,
  ExhibitorScoredProductsAllDocument,
  ExportRecommendationCartToKlipsoDocument,
  KlipsoBasketExportsDocument,
  RecommendationCartDocument,
  SetRecommendationCartDocument,
  type RecommendationCartQuery,
} from "@comexposium_vas/graphql";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { activeSessionId } from "@/lib/edition-defaults";

const CART_DEBOUNCE_MS = 500;

function cartContentKey(
  items: Array<{ productId: string; quantity: number }>,
): string {
  return [...items]
    .map((item) => ({
      id: item.productId,
      qty: Math.max(1, Math.floor(item.quantity)),
    }))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((item) => `${item.id}:${item.qty}`)
    .join("|");
}

export type CartItemProduct =
  RecommendationCartQuery["recommendationCart"]["items"][number]["product"];

export type CartWithdrawnProduct =
  RecommendationCartQuery["recommendationCart"]["withdrawnProducts"][number];

export type CartScoredMeta = {
  score: number;
  maxScore: number;
  logic: string;
};

export type KlipsoCartExportStrategy = "recreate" | "update";

export function useRecommendationCart(exhibitorId: string) {
  const { t } = useTranslation("exhibitors");
  const sessionId = activeSessionId();
  const skipPersist = useRef(true);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [itemsByProductId, setItemsByProductId] = useState<
    Map<string, CartItemProduct>
  >(new Map());
  const [quantityByProductId, setQuantityByProductId] = useState<
    Map<string, number>
  >(new Map());

  const { data, loading, error, refetch } = useQuery(RecommendationCartDocument, {
    variables: { sessionId, exhibitorId },
    skip: !exhibitorId,
  });

  const { data: scoredData } = useQuery(ExhibitorScoredProductsAllDocument, {
    variables: { sessionId, exhibitorId, search: null as string | null },
    skip: !exhibitorId,
  });

  const scoredMetaByProductId = useMemo(() => {
    const conn = scoredData?.exhibitorScoredProductsAll;
    const maxScore = conn?.maxScore ?? 0;
    const map = new Map<string, CartScoredMeta>();
    for (const edge of conn?.edges ?? []) {
      if (!edge.product?.id) {
        continue;
      }
      map.set(edge.product.id, {
        score: edge.score,
        maxScore,
        logic: edge.logic,
      });
    }
    return map;
  }, [scoredData?.exhibitorScoredProductsAll]);

  useEffect(() => {
    if (!data?.recommendationCart) {
      return;
    }
    const cart = data.recommendationCart;
    const items = cart.items ?? [];
    const ids = items.flatMap((item) =>
      item.product?.id ? [item.product.id] : [],
    );
    const map = new Map<string, CartItemProduct>();
    const qtyMap = new Map<string, number>();
    for (const item of items) {
      if (!item.product?.id) {
        continue;
      }
      map.set(item.product.id, item.product);
      qtyMap.set(item.product.id, item.quantity);
    }
    skipPersist.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs local cart state from query result
    setProductIds(ids);
    setItemsByProductId(map);
    setQuantityByProductId(qtyMap);
  }, [data?.recommendationCart]);

  // Lignes de panier (produit + quantité) dérivées de l'ordre `productIds` et
  // de la table des quantités : c'est ce qui est persisté côté serveur.
  const persistItems = useMemo(
    () =>
      productIds.map((id) => ({
        productId: id,
        quantity: quantityByProductId.get(id) ?? 1,
      })),
    [productIds, quantityByProductId],
  );
  const debouncedItems = useDebouncedValue(persistItems, CART_DEBOUNCE_MS);

  const [setCartMutation, { loading: saving }] = useMutation(
    SetRecommendationCartDocument,
  );
  const [exportToKlipsoMutation, { loading: exportingToKlipso }] = useMutation(
    ExportRecommendationCartToKlipsoDocument,
  );

  const serverCartKey = useMemo(
    () =>
      cartContentKey(
        (data?.recommendationCart?.items ?? []).flatMap((item) =>
          item.product?.id
            ? [{ productId: item.product.id, quantity: item.quantity }]
            : [],
        ),
      ),
    [data?.recommendationCart?.items],
  );
  const localCartKey = useMemo(
    () => cartContentKey(persistItems),
    [persistItems],
  );
  const cartInSyncWithServer = localCartKey === serverCartKey;
  const serverExportState =
    data?.recommendationCart?.klipsoExportState ?? "NEVER_PUSHED";
  const klipsoExportState = cartInSyncWithServer
    ? serverExportState
    : serverExportState === "NEVER_PUSHED"
      ? "NEVER_PUSHED"
      : "MODIFIED_SINCE_PUSH";
  const lastKlipsoExport = cartInSyncWithServer
    ? (data?.recommendationCart?.lastKlipsoExport ?? null)
    : null;

  useEffect(() => {
    if (!exhibitorId || skipPersist.current) {
      skipPersist.current = false;
      return;
    }
    void setCartMutation({
      variables: { sessionId, exhibitorId, items: debouncedItems },
      refetchQueries: [
        {
          query: RecommendationCartDocument,
          variables: { sessionId, exhibitorId },
        },
      ],
    })
      .then((result) => {
        const cart = result.data?.setRecommendationCart;
        if (!cart) {
          return;
        }
        const map = new Map<string, CartItemProduct>();
        for (const item of cart.items) {
          map.set(item.product.id, item.product);
        }
        setItemsByProductId(map);
      })
      .catch((err: Error) => {
        toast.error(t("detail.cart.saveError", { message: err.message }));
        void refetch();
      });
  }, [debouncedItems, exhibitorId, refetch, setCartMutation, t, sessionId]);

  const productIdSet = useMemo(() => new Set(productIds), [productIds]);

  const cartItems = useMemo(
    () =>
      productIds
        .map((id) => itemsByProductId.get(id))
        .filter((p): p is CartItemProduct => p != null),
    [itemsByProductId, productIds],
  );

  const toggleProduct = useCallback(
    (product: CartItemProduct) => {
      setProductIds((prev) => {
        if (prev.includes(product.id)) {
          return prev.filter((id) => id !== product.id);
        }
        setItemsByProductId((map) => {
          const next = new Map(map);
          next.set(product.id, product);
          return next;
        });
        setQuantityByProductId((map) => {
          if (map.has(product.id)) {
            return map;
          }
          const next = new Map(map);
          next.set(product.id, 1);
          return next;
        });
        return [...prev, product.id];
      });
    },
    [],
  );

  const removeProduct = useCallback((productId: string) => {
    setProductIds((prev) => prev.filter((id) => id !== productId));
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    const normalized = Number.isFinite(quantity)
      ? Math.max(1, Math.floor(quantity))
      : 1;
    setQuantityByProductId((prev) => {
      if (prev.get(productId) === normalized) {
        return prev;
      }
      const next = new Map(prev);
      next.set(productId, normalized);
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    setProductIds([]);
  }, []);

  const exportToKlipso = useCallback(
    async (strategy: KlipsoCartExportStrategy = "recreate") => {
      if (!exhibitorId) {
        return;
      }
      try {
        const result = await exportToKlipsoMutation({
          variables: {
            sessionId,
            exhibitorId,
            simulate: null,
            exportStrategy: strategy === "update" ? "UPDATE" : "RECREATE",
          },
          refetchQueries: [
            {
              query: KlipsoBasketExportsDocument,
              variables: { sessionId, exhibitorId },
            },
          ],
        });
        const payload = result.data?.exportRecommendationCartToKlipso;
        if (payload?.skipped && payload.message) {
          toast.message(
            t("detail.cart.exportToKlipsoSkipped", { message: payload.message }),
          );
        } else if (strategy === "update") {
          toast.success(t("detail.cart.exportToKlipsoUpdateSuccess"));
        } else {
          toast.success(t("detail.cart.exportToKlipsoSuccess"));
        }
        await refetch();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        toast.error(t("detail.cart.exportToKlipsoError", { message }));
      }
    },
    [exhibitorId, exportToKlipsoMutation, refetch, sessionId, t],
  );

  // Produits retirés par l'import du matin car retirés de la vente dans Klipso (#50).
  const withdrawnProducts = useMemo<CartWithdrawnProduct[]>(
    () => data?.recommendationCart?.withdrawnProducts ?? [],
    [data?.recommendationCart?.withdrawnProducts],
  );
  const [dismissWithdrawnMutation, { loading: dismissingWithdrawn }] =
    useMutation(DismissRecommendationCartWithdrawnProductsDocument);
  const dismissWithdrawnProducts = useCallback(async () => {
    if (!exhibitorId) {
      return;
    }
    try {
      // La réponse porte l'id du panier : le cache Apollo vide la liste tout seul.
      await dismissWithdrawnMutation({
        variables: { sessionId, exhibitorId },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(t("detail.cart.withdrawnDismissError", { message }));
    }
  }, [dismissWithdrawnMutation, exhibitorId, sessionId, t]);

  const cartId = data?.recommendationCart?.id ?? null;

  return {
    cartId,
    productIds,
    productIdSet,
    cartItems,
    quantityByProductId,
    scoredMetaByProductId,
    toggleProduct,
    removeProduct,
    setQuantity,
    clearCart,
    exportToKlipso,
    exportingToKlipso,
    klipsoExportState,
    lastKlipsoExport,
    withdrawnProducts,
    dismissWithdrawnProducts,
    dismissingWithdrawn,
    loading,
    saving,
    error,
    refetch,
  };
}
