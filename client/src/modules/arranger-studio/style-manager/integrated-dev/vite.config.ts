// MT-05V2.R06B · Integrated DEVELOPMENT environment for the Admin Dashboard + Style Manager (TEST ONLY, never deployed).
//
// It serves the REAL main client (client/index.html → App → /admin → "Style Manager") and, next to it, the two things the
// production static build does not have yet: the Python SFF parser endpoint and the Core Sound Library 03D samples
// (the same `/__style-import-lab/*` plugin the Lab uses). `/api/*` is NOT handled here: the test bed
// (tools/style-server-testbed.mjs) sends `/api/*` to the built Worker + D1 and everything else to this server, so the page and the
// API share one origin, as in production.
//
// It changes no shared file: it only reads the main app's plugins and aliases. Run it through integrated-dev/run.sh (see docs/arranger-studio/admin-integration-r06b.md).
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { publicPlatformScript } from "../../../../../../server/_core/publicConfig";
import { styleImportLabServer } from "../../style-import-lab/vite.config";

const repo = fileURLToPath(new URL("../../../../../../", import.meta.url));

/** Same public-value whitelist as the main vite.config.ts serves at /api/platform/config.js in development. */
function publicPlatformConfig(): Plugin {
  return {
    name: "r06b-public-platform-config",
    configureServer(server) {
      server.middlewares.use("/api/platform/config.js", (_request, response) => {
        response.setHeader("Content-Type", "application/javascript");
        response.setHeader("Cache-Control", "no-store");
        response.end(publicPlatformScript());
      });
    },
  };
}

/** `/dev/member-style-library`: the User Style Library as a signed-in Member sees it (development only; see member-library.tsx). */
function memberLibraryPage(): Plugin {
  const entry = fileURLToPath(new URL("./member-library.tsx", import.meta.url));
  return {
    name: "r06b-member-style-library",
    configureServer(server) {
      server.middlewares.use("/dev/member-style-library", async (request, response) => {
        const html = `<!doctype html><html lang="vi"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />` +
          `<title>Thư viện Style — Member (dev)</title></head><body><div id="root"></div><script type="module" src="/@fs${entry}"></script></body></html>`;
        response.setHeader("Content-Type", "text/html");
        response.end(await server.transformIndexHtml(request.url ?? "/", html));
      });
    },
  };
}

/** `/dev/arranger-studio`: the User Arranger Studio (R07) for a signed-in account (development only; see arranger-studio.tsx). */
function arrangerStudioPage(): Plugin {
  const entry = fileURLToPath(new URL("./arranger-studio.tsx", import.meta.url));
  return {
    name: "r07-arranger-studio",
    configureServer(server) {
      server.middlewares.use("/dev/arranger-studio", async (request, response) => {
        const html = `<!doctype html><html lang="vi"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />` +
          `<title>Arranger Studio (dev)</title></head><body><div id="root"></div><script type="module" src="/@fs${entry}"></script></body></html>`;
        response.setHeader("Content-Type", "text/html");
        response.end(await server.transformIndexHtml(request.url ?? "/", html));
      });
    },
  };
}

export default defineConfig({
  plugins: [publicPlatformConfig(), memberLibraryPage(), arrangerStudioPage(), react(), tailwindcss(), styleImportLabServer()],
  resolve: {
    alias: {
      "@": resolve(repo, "client", "src"),
      "@shared": resolve(repo, "shared"),
      "@assets": resolve(repo, "attached_assets"),
    },
  },
  envDir: repo,
  root: resolve(repo, "client"),
  publicDir: resolve(repo, "client", "public"),
  server: {
    host: process.env.ARRANGER_LAB_HOST || "127.0.0.1",
    port: Number(process.env.ARRANGER_INTEGRATED_PORT) || 4187,
    strictPort: true,
    allowedHosts: process.env.ARRANGER_LAB_ALLOWED_HOST ? [process.env.ARRANGER_LAB_ALLOWED_HOST] : [],
    cors: false,
    fs: { allow: [repo] },
  },
});
