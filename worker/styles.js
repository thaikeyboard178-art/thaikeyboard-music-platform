// Style Library API (Module 5, R04). Thin glue: the platform's own identity, write-context and body helpers are handed to the
// Style Library's HTTP layer, so authentication and authorization are NOT re-implemented here. The logic lives in
// client/src/modules/arranger-studio/style-library/server/ (type-checked there) and is covered by its tests.
import { assertWriteContext, identity, readBody, RequestError } from "./member.js";
import { handleStyleHttp } from "../client/src/modules/arranger-studio/style-library/server/http.ts";
import { D1StyleStore } from "../client/src/modules/arranger-studio/style-library/server/d1-store.ts";
import { coreSoundLibraryView } from "../client/src/modules/arranger-studio/style-library/sound-view.ts";
import { createCoreSoundPack } from "../client/src/modules/arranger-studio/core-sound-library.ts";

export const isStylePath = pathname =>
  pathname === "/api/styles" || pathname.startsWith("/api/styles/") ||
  pathname === "/api/admin/styles" || pathname.startsWith("/api/admin/styles/");

// The same test admin.js applies (`requireAdmin`): the signed-in account has role "admin" in member_profiles.
// admin.js does not export it and is not part of the R04 scope, so the query is repeated here and pinned by a contract test.
const isAdmin = db => async userId =>
  (await db.prepare("SELECT role FROM member_profiles WHERE id=?").bind(userId).first())?.role === "admin";

const ports = db => ({
  identity,
  isAdmin: isAdmin(db),
  assertWriteContext,
  readBody,
  isRequestError: error => error instanceof RequestError,
});

// One store per D1 binding for the life of the isolate. It only caches immutable published documents; every request still reads state from D1.
const deps = new WeakMap();

function dependencies(db) {
  let found = deps.get(db);
  if (!found) {
    const library = coreSoundLibraryView(createCoreSoundPack(file => file));
    found = { store: new D1StyleStore(db, library), db, ports: ports(db) };
    deps.set(db, found);
  }
  return found;
}

export async function handleStyles(request, env) {
  if (!env.DB) {
    return Response.json(
      { error: "Thư viện Style chưa được kết nối cơ sở dữ liệu.", code: "unavailable" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } }
    );
  }
  return handleStyleHttp(request, dependencies(env.DB));
}
