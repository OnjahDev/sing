import { describe, expect, it, vi } from "vitest";
import {
  captureExhibitorScrollRestore,
  clearExhibitorScrollRestore,
  exhibitorScrollRestoreStorageKey,
  openSectionKeysToState,
  readExhibitorScrollRestore,
  recommendedProductScrollTargetId,
  saveExhibitorScrollRestore,
} from "@/lib/exhibitor-scroll-restore";

function mockSessionStorage() {
  const store = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
  vi.stubGlobal("sessionStorage", sessionStorage);
  return store;
}

describe("exhibitor-scroll-restore", () => {
  it("génère un identifiant DOM stable pour un produit", () => {
    expect(recommendedProductScrollTargetId("abc-123")).toBe(
      "recommended-product-abc-123",
    );
  });

  it("capture scrollTop et sections ouvertes sans conteneur", () => {
    expect(captureExhibitorScrollRestore(null, "prod-1")).toEqual({
      scrollTop: 0,
      productId: "prod-1",
      openSectionKeys: [],
    });
  });

  it("convertit les clés de sections ouvertes en état collapsible", () => {
    expect(openSectionKeysToState(undefined)).toEqual({});
    expect(openSectionKeysToState([])).toEqual({});
    expect(openSectionKeysToState(["achat_historique", "priorites_salon"])).toEqual({
      achat_historique: true,
      priorites_salon: true,
    });
  });

  it("persiste et relit l'état en sessionStorage", () => {
    mockSessionStorage();
    const exhibitorId = "exh-42";
    const restore = {
      scrollTop: 120,
      productId: "prod-9",
      openSectionKeys: ["salon-priorities"],
    };

    saveExhibitorScrollRestore(exhibitorId, restore);
    expect(sessionStorage.getItem(exhibitorScrollRestoreStorageKey(exhibitorId))).toBe(
      JSON.stringify(restore),
    );
    expect(readExhibitorScrollRestore(exhibitorId)).toEqual(restore);

    clearExhibitorScrollRestore(exhibitorId);
    expect(readExhibitorScrollRestore(exhibitorId)).toBeNull();
  });
});
