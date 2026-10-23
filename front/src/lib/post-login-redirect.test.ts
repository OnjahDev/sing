import { afterEach, describe, expect, it, vi } from "vitest";
import {
  consumePostLoginRedirect,
  isSafePostLoginRedirectPath,
  peekPostLoginRedirect,
  POST_LOGIN_REDIRECT_STORAGE_KEY,
  storePostLoginRedirect,
} from "@/lib/post-login-redirect";

function mockLocalStorage() {
  const store = new Map<string, string>();
  const localStorage = {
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
  vi.stubGlobal("localStorage", localStorage);
  return store;
}

describe("post-login-redirect", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("isSafePostLoginRedirectPath", () => {
    it("accepte un chemin interne valide", () => {
      expect(isSafePostLoginRedirectPath("/exhibitors/clxyz123abc")).toBe(true);
      expect(
        isSafePostLoginRedirectPath("/exhibitors/clxyz123abc/plans/cplan456"),
      ).toBe(true);
      expect(isSafePostLoginRedirectPath("/exhibitors?foo=bar")).toBe(true);
      expect(isSafePostLoginRedirectPath("/exhibitors#section")).toBe(true);
    });

    it("rejette les URLs externes et /login", () => {
      expect(isSafePostLoginRedirectPath("https://evil.com")).toBe(false);
      expect(isSafePostLoginRedirectPath("//evil.com/path")).toBe(false);
      expect(isSafePostLoginRedirectPath("/login")).toBe(false);
      expect(isSafePostLoginRedirectPath("/login?returnTo=/")).toBe(false);
      expect(isSafePostLoginRedirectPath("exhibitors/123")).toBe(false);
    });
  });

  describe("store / peek / consume", () => {
    it("persiste et relit une redirection", () => {
      const store = mockLocalStorage();
      storePostLoginRedirect("/exhibitors/abc");
      expect(store.get(POST_LOGIN_REDIRECT_STORAGE_KEY)).toBe("/exhibitors/abc");
      expect(peekPostLoginRedirect()).toBe("/exhibitors/abc");
      expect(peekPostLoginRedirect()).toBe("/exhibitors/abc");
    });

    it("consume supprime la valeur du localStorage", () => {
      mockLocalStorage();
      storePostLoginRedirect("/exhibitors/abc");
      expect(consumePostLoginRedirect()).toBe("/exhibitors/abc");
      expect(peekPostLoginRedirect()).toBeNull();
      expect(consumePostLoginRedirect()).toBeNull();
    });

    it("ignore les chemins non sûrs à l'écriture", () => {
      const store = mockLocalStorage();
      storePostLoginRedirect("https://evil.com");
      expect(store.has(POST_LOGIN_REDIRECT_STORAGE_KEY)).toBe(false);
    });
  });
});
