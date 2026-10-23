import { createAuthClient } from "better-auth/react";

const raw = import.meta.env.VITE_API_URL?.trim();

/**
 * Si `VITE_API_URL` est vide : même origine que le front (ex. proxy Vite → `/api/auth`).
 * Sinon : URL absolue du backend (ex. `http://localhost:3000`).
 */
export const authClient = createAuthClient(
  raw ? { baseURL: raw.replace(/\/$/, "") } : {},
);
