import { serveStatic } from "@hono/node-server/serve-static";
import type { Hono } from "hono";

const isApi = (path: string) => path === "/api" || path.startsWith("/api/");
const isFile = (path: string) => /\.[^/]+$/.test(path);
// Unhashed service workers: the browser must revalidate them to pick up a new build.
const NO_CACHE_FILES = new Set(["/sw.js", "/push-sw.js"]);

/**
 * Serves the built web app from `distDir`. Paths with a file extension are files (a missing one
 * is a 404, not the shell); every other non-API path is a client route and gets `index.html`.
 * Register after the API routes: paths under `/api` fall through to the app's JSON 404.
 */
export function serveWeb(app: Hono, distDir: string): void {
  const files = serveStatic({ root: distDir });
  const shell = serveStatic({ root: distDir, path: "index.html" });
  app.get("*", (c, next) => {
    if (isApi(c.req.path)) return next();
    if (isFile(c.req.path)) {
      if (NO_CACHE_FILES.has(c.req.path)) c.header("Cache-Control", "no-cache");
      return files(c, next);
    }
    // The shell names the hashed assets of the current build: never reuse a stale one.
    c.header("Cache-Control", "no-cache");
    return shell(c, next);
  });
}
