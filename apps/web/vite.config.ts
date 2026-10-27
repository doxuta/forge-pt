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
        background_color: "#FFFBF7",
        theme_color: "#E8590C",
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
        // woff2 so the offline app still renders in Be Vietnam Pro.
        globPatterns: ["**/*.{js,css,html,woff2}"],
        cleanupOutdatedCaches: true,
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
