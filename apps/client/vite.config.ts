import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { defineConfig } from "vite";

/**
 * Production lives at cordobatech.ca/war. The build is laid out as dist/war/... so a request for /war/assets/x.js
 * matches a static file directly: Cloudflare serves it without running the Worker, so page loads do not count
 * against the Worker request limit. Dev stays at the root.
 */
export const PROD_BASE = "/war/";

// In dev, WebSocket traffic for online rooms goes to `wrangler dev` (pnpm worker:dev, port 8787).
export default defineConfig(({ command }) => ({
  base: command === "build" ? PROD_BASE : "/",
  build: { target: "es2022", outDir: "dist/war", emptyOutDir: true },
  server: { proxy: { "/ws": { target: "ws://localhost:8787", ws: true } } },
  plugins: [{
    name: "war-static-layout",
    apply: "build",
    buildStart() { rmSync("dist", { recursive: true, force: true }); }, // no stale files from older layouts get uploaded
    closeBundle() {
      mkdirSync("dist", { recursive: true });
      writeFileSync("dist/_headers", "/war/*\n  X-Robots-Tag: noindex, nofollow\n");
    },
  }],
}));
