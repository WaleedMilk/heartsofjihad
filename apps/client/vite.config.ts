import { defineConfig } from "vite";

/** Production lives at cordobatech.ca/jihad (the Worker route strips the prefix); dev stays at the root. */
export const PROD_BASE = "/jihad/";

// In dev, WebSocket traffic for online rooms goes to `wrangler dev` (pnpm worker:dev, port 8787).
export default defineConfig(({ command }) => ({
  base: command === "build" ? PROD_BASE : "/",
  build: { target: "es2022" },
  server: { proxy: { "/ws": { target: "ws://localhost:8787", ws: true } } },
}));
