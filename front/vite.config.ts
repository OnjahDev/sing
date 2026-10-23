import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// Staging derrière un reverse-proxy : VITE_HOST=0.0.0.0 + VITE_HMR_CLIENT_PORT=443
// + VITE_HMR_PROTOCOL=wss pour que le HMR WebSocket remonte via Cloudflare → nginx
// → Vite, plutôt que tenter le port Vite direct.
// VITE_PROXY_API : cible des proxy /api /graphql /static (par défaut le back local sur :3000)
// VITE_PORT / VITE_STRICT_PORT : override du port Vite (défaut 5173 non-strict).
// Utilisé par la stack staging Guillaume (5273 strict, pour coexister avec d'autres devs).

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // loadEnv lit front/.env, .env.local, .env.<mode>, .env.<mode>.local. On passe ""
  // pour récupérer toutes les variables (pas que celles préfixées VITE_) — on a besoin
  // de VITE_PROXY_API/VITE_HOST/VITE_HMR_* côté config Node.
  const env = loadEnv(mode, process.cwd(), "");

  const apiTarget = env.VITE_PROXY_API ?? "http://localhost:3000";
  const host = env.VITE_HOST ?? "127.0.0.1";
  const hmrProtocol = env.VITE_HMR_PROTOCOL ?? "ws";
  const hmrClientPort = env.VITE_HMR_CLIENT_PORT
    ? Number.parseInt(env.VITE_HMR_CLIENT_PORT, 10)
    : undefined;
  const port = env.VITE_PORT ? Number.parseInt(env.VITE_PORT, 10) : undefined;
  const strictPort = env.VITE_STRICT_PORT === "true" || env.VITE_STRICT_PORT === "1";

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host,
      allowedHosts: [
        "localhost",
        "127.0.0.1",
        "4.231.61.54",
        "vas-staging.comexposium.com",
        "host.docker.internal",
      ],
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true },
        "/graphql": { target: apiTarget, changeOrigin: true },
        "/static": { target: apiTarget, changeOrigin: true },
      },
      ...(port ? { port } : {}),
      ...(strictPort ? { strictPort } : {}),
      ...(hmrClientPort ? { hmr: { protocol: hmrProtocol, clientPort: hmrClientPort } } : {}),
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        "@comexposium_vas/graphql": path.resolve(
          __dirname,
          "../graphql/src/generated/graphql.ts",
        ),
      },
    },
    // Évite un bundle deps figé après `graphql codegen` (ex. stockDisponible absent).
    optimizeDeps: {
      exclude: ["@comexposium_vas/graphql"],
    },
  };
});
