import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The worker owns /api/* plus the API docs. Proxying keeps the browser on one
// origin, so no CORS handling exists in either tier — dev matches production,
// where the API serves both the SPA and /api.
//
// The port is overridable because the E2E stack shifts every port by its slot
// (tests/e2e/boot.ts), letting several worktrees run at once.
const apiProxy = Object.fromEntries(
  ["/api", "/docs", "/openapi.json"].map((path) => [
    path,
    {
      target: `http://127.0.0.1:${process.env.E2E_WORKER_PORT ?? 8787}`,
      changeOrigin: true,
    },
  ]),
);

// The E2E stack serves a production build through `vite preview` instead of
// the dev server. The dev server's dependency optimizer deletes a 500+ file
// temp directory on first start, which a local safe-delete guard blocks; the
// preview path has no optimizer. `emptyOutDir: false` keeps that build from
// clearing the existing dist/ (the same guard), and preview.proxy keeps the
// single-origin shape intact.
const e2eBuild = process.env.E2E_BUILD === "1";

export default defineConfig({
  plugins: [
    // Must precede the react plugin: it generates routeTree.gen.ts from
    // src/routes/, which the react plugin then transforms.
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    // Tailwind v4 is a Vite plugin — no postcss.config, no tailwind.config.js.
    // Design tokens live in @theme inside src/styles.css.
    tailwindcss(),
  ],
  build: e2eBuild ? { emptyOutDir: false } : undefined,
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
});
