import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const here = (path: string) => decodeURIComponent(new URL(path, import.meta.url).pathname);

export default defineConfig({
  plugins: [
    // Must run before the React plugin. Absolute paths: `pnpm test` runs from the repo root.
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      routesDirectory: here("./src/routes"),
      generatedRouteTree: here("./src/routeTree.gen.ts"),
    }),
    react(),
    tailwindcss(),
    VitePWA({
      // The user decides when to reload, so a new version never swaps in mid-workout.
      registerType: "prompt",
      includeAssets: ["favicon.ico", "forge-icon.svg", "apple-touch-icon-180x180.png"],
      manifest: {
        name: "Forge",
        short_name: "Forge",
        description: "PT riêng của bạn",
        lang: "vi",
        start_url: "/",
        display: "standalone",
        background_color: "#F2F2F7",
        theme_color: "#F2F2F7",
        icons: [
          { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        // API responses are never cached or answered by the app shell.
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ["**/*.{js,css,html}"],
        // The 3D body's model (public/body3d: .glb, .webp, .json) stays out of the precache, as
        // globPatterns only takes code. Its scene and fit worker chunks are precached with the
        // shell they belong to: left out, an old shell after a deploy imported chunks the server
        // no longer had and showed the flat figure until reloaded.
        cleanupOutdatedCaches: true,
        // Fallback push handler for browsers without Declarative Web Push (iOS < 18.4, desktop).
        importScripts: ["push-sw.js"],
        // Exercise photos are linked from jsDelivr at a pinned commit, never bundled: cached on
        // first view so the workout screen still shows them offline afterwards.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/gh\/yuhonas\/free-exercise-db@/,
            handler: "CacheFirst",
            options: {
              // v2: an earlier build cached opaque (status 0) copies, which a crossOrigin <img>
              // cannot use; a new name never serves them.
              cacheName: "exercise-images-v2",
              expiration: { maxEntries: 300, maxAgeSeconds: 180 * 24 * 60 * 60 },
              // 200 only: the <img> loads with crossOrigin="anonymous" (jsDelivr sends CORS
              // headers), so responses are readable; an opaque one would fail a CORS load.
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    // Keep the browser Origin header: the API rejects auth POSTs from a foreign origin.
    proxy: { "/api": "http://localhost:3000" },
  },
  test: {
    name: "web",
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
  },
});
