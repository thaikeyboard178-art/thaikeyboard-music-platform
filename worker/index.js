import { opsBackup } from "./ops-backup.js";
import { arrangerStagingAsset } from "./arranger-staging-assets.js";
import { handleScored } from "./scored.js";
import { adminPageStatus, handleAdmin } from "./admin.js";
import { handleMember } from "./member.js";
import { handleLeaderboard } from "./leaderboard.js";
import { handleStyles, isStylePath } from "./styles.js";
import { migrateRhythmLevelOrder } from "./rhythmLevelMigration.js";
import assets from "sites:client-assets";

const notFound = () => new Response("Không tìm thấy trang.", { status: 404 });

// Native decoding avoids per-byte iterator allocation for the piano recording.
function decodeBase64(content) {
  if (typeof Uint8Array.fromBase64 === "function") return Uint8Array.fromBase64(content);
  const raw = atob(content);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

let rhythmLevelsMigrated = false;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/__ops/d1-export") return opsBackup(request, env);
    const stagedAsset = await arrangerStagingAsset(request, env.ARRANGER_ASSETS, pathname);
    if (stagedAsset) return stagedAsset;
    // Arranger Studio Style Library (R04). Matched before the generic /api/admin handler and before unrelated data migrations.
    if (isStylePath(pathname)) return handleStyles(request, env);
    if (env.DB && !rhythmLevelsMigrated && (
      pathname === "/api/leaderboard" ||
      /^\/api\/(scored|member|admin)(\/|$)/.test(pathname)
    )) {
      await migrateRhythmLevelOrder(env.DB);
      rhythmLevelsMigrated = true;
    }
    if (pathname === "/api/leaderboard") return handleLeaderboard(request, env);
    if (pathname.startsWith("/api/scored/")) return handleScored(request, env);

    if (pathname === "/api/admin" || pathname.startsWith("/api/admin/")) return handleAdmin(request, env);
    if (pathname === "/api/member" || pathname.startsWith("/api/member/")) {
      return handleMember(request, env);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    // Serve the same SPA document on direct visits to learner and member pages.
    // Unknown API or asset paths must never receive an HTML fallback.
    const asset = Object.hasOwn(assets, pathname)
      ? assets[pathname]
      : /^\/(?!api(?:\/|$)|assets(?:\/|$))[^.]*$/.test(pathname)
        ? assets["/index.html"]
        : undefined;
    if (!asset) return notFound();

    const headers = {
      "Content-Type": asset.type,
      "Cache-Control": pathname.startsWith("/assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
      "X-Content-Type-Options": "nosniff",
    };
    const adminPage = pathname === "/admin" || pathname.startsWith("/admin/");
    const status = adminPage ? await adminPageStatus(request, env) : 200;
    if (adminPage) headers["Cache-Control"] = "private, no-store";
    if (request.method === "HEAD") return new Response(null, { headers, status });
    const body = asset.binary
      ? decodeBase64(asset.content)
      : asset.content;
    return new Response(body, { headers, status });
  },
};
