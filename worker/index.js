import { handleMember } from "./member.js";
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

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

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
    if (request.method === "HEAD") return new Response(null, { headers });
    const body = asset.binary
      ? decodeBase64(asset.content)
      : asset.content;
    return new Response(body, { headers });
  },
};
