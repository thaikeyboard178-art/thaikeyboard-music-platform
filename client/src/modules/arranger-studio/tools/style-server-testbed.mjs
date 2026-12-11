// MT-05V2.R04 style-library test bed (TEST ONLY, never deployed; not imported by the app).
//  - runs the BUILT Sites Worker (dist/server/index.js) on workerd through Miniflare, with a D1 persisted on disk;
//  - applies drizzle/*.sql the way the platform's migrator does (statement by statement, in journal order);
//  - fronts it with a proxy that plays the part of the platform's sign-in: it derives the oai-authenticated-user-* headers
//    from a cookie, and strips any such header the browser sent. In production the platform does this; the Worker never trusts a client.
//  - everything that is not /api/* is forwarded to the Lab dev server so the page and the API share ONE origin, as in production.
//
// usage: ARRANGER_MINIFLARE_DIR=<dir that has node_modules/miniflare> node style-server-testbed.mjs <persistDir> <port> <labOrigin> [--fresh]
// miniflare is NOT a dependency of the repository; install it anywhere outside the working tree (npm i miniflare) and point ARRANGER_MINIFLARE_DIR at it.
// Build the Worker first: pnpm build:sites (-> dist/server/index.js).
import { createServer, request as httpRequest } from "node:http";
import { readFileSync, rmSync, mkdirSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const miniflareDir = process.env.ARRANGER_MINIFLARE_DIR;
if (!miniflareDir) throw new Error("Set ARRANGER_MINIFLARE_DIR to a directory whose node_modules contains miniflare.");
const { Miniflare } = await import(pathToFileURL(createRequire(resolve(miniflareDir, "x.js")).resolve("miniflare")).href);

const [persistDir, portArg, viteOrigin = "http://127.0.0.1:4186"] = process.argv.slice(2);
const repo = fileURLToPath(new URL("../../../../../", import.meta.url));
const workerPath = resolve(repo, "dist/server/index.js");
const port = Number(portArg);
if (process.argv.includes("--fresh")) rmSync(persistDir, { recursive: true, force: true });
mkdirSync(persistDir, { recursive: true });

const people = {
  admin: { id: "test-admin-a", email: "admin.a@example.test", name: "Quản trị A", role: "admin" },
  admin2: { id: "test-admin-b", email: "admin.b@example.test", name: "Quản trị B", role: "admin" },
  member: { id: "test-member-b", email: "member.b@example.test", name: "Thành viên B", role: "student" },
  teacher: { id: "test-teacher-c", email: "teacher.c@example.test", name: "Giáo viên C", role: "teacher" },
};

const mf = new Miniflare({
  modules: true,
  compatibilityDate: "2025-01-01",
  script: readFileSync(workerPath, "utf8"),
  d1Databases: { DB: "r04-style-library" },
  d1Persist: resolve(persistDir, "d1"),
});

const db = await mf.getD1Database("DB");
const journal = JSON.parse(readFileSync(resolve(repo, "drizzle/meta/_journal.json"), "utf8"));
await db.exec("CREATE TABLE IF NOT EXISTS _r04_applied (tag TEXT PRIMARY KEY)");
const applied = new Set((await db.prepare("SELECT tag FROM _r04_applied").all()).results.map(row => row.tag));
for (const entry of journal.entries) {
  if (applied.has(entry.tag)) continue;
  const statements = readFileSync(resolve(repo, "drizzle", `${entry.tag}.sql`), "utf8").split("--> statement-breakpoint").map(s => s.trim()).filter(Boolean);
  for (const statement of statements) await db.prepare(statement).run();
  await db.prepare("INSERT INTO _r04_applied (tag) VALUES (?)").bind(entry.tag).run();
  console.log(`migration ${entry.tag}: ${statements.length} statements`);
}
const now = Date.now();
for (const person of Object.values(people)) {
  await db.prepare("INSERT OR IGNORE INTO member_profiles (id, display_name, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(person.id, person.name, person.role, now, now).run();
}

const strip = new Set(["host", "connection", "content-length", "transfer-encoding", "cookie"]);

function identityHeaders(cookieHeader) {
  const key = /(?:^|;\s*)tk-test-user=([a-z0-9]+)/.exec(cookieHeader ?? "")?.[1];
  const person = key && people[key];
  if (!person) return {};
  return { "oai-authenticated-user-id": person.id, "oai-authenticated-user-email": person.email, "oai-authenticated-user-full-name": encodeURIComponent(person.name), "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8" };
}

/** TEST ONLY: a page to pick a test account by hand (R06B). It sets the same cookie the automated checks set. */
function accountPage() {
  const rows = Object.entries(people).map(([key, person]) => `<li><a href="/dev/login?as=${key}&amp;next=${encodeURIComponent(key.startsWith("admin") ? "/admin" : "/dev/member-style-library")}">${person.name}</a> <small>(${person.role})</small></li>`).join("");
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><title>Tài khoản thử nghiệm</title><body style="font:16px system-ui;max-width:34rem;margin:3rem auto;line-height:1.7">` +
    `<h1>Tài khoản thử nghiệm (không phải production)</h1><ul>${rows}<li><a href="/dev/login?as=none&amp;next=/admin">Đăng xuất</a></li></ul>` +
    `<p>Quản trị → <code>/admin</code> → <b>Style Manager</b>. Thành viên → <code>/dev/member-style-library</code>.</p></body></html>`;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/dev/accounts") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(accountPage()); return; }
    if (url.pathname === "/dev/login") {
      const as = url.searchParams.get("as") ?? "";
      const next = url.searchParams.get("next") ?? "/";
      const known = as === "none" || Object.hasOwn(people, as);
      res.writeHead(known ? 302 : 400, known ? { location: next.startsWith("/") && !next.startsWith("//") ? next : "/", "set-cookie": `tk-test-user=${as === "none" ? "" : as}; Path=/; SameSite=Lax${as === "none" ? "; Max-Age=0" : ""}` } : { "content-type": "text/plain" });
      res.end(known ? "" : "unknown test account");
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        if (strip.has(name) || name.startsWith("oai-") || value === undefined) continue; // a browser can never supply the sign-in headers
        headers.set(name, Array.isArray(value) ? value.join(", ") : value);
      }
      for (const [name, value] of Object.entries(identityHeaders(req.headers.cookie))) headers.set(name, value);
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const response = await mf.dispatchFetch(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: body && !["GET", "HEAD"].includes(req.method) ? body : undefined, redirect: "manual" });
      const out = {};
      response.headers.forEach((value, name) => { out[name] = value; });
      delete out["content-encoding"]; delete out["content-length"];
      res.writeHead(response.status, out);
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    // everything else belongs to the Lab dev server
    const upstream = new URL(viteOrigin);
    const proxied = httpRequest({ host: upstream.hostname, port: upstream.port, path: req.url, method: req.method, headers: req.headers /* Host stays the page's own: the Lab checks Origin against it */ }, answer => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    });
    proxied.on("error", error => { res.writeHead(502); res.end(`lab dev server unreachable: ${error.message}`); });
    req.pipe(proxied);
  } catch (error) {
    res.writeHead(500, { "content-type": "text/plain" });
    res.end(String(error?.stack ?? error));
  }
});
server.listen(port, "127.0.0.1", () => console.log(`R04 test server listening on http://127.0.0.1:${port} (worker ${workerPath}, persist ${persistDir})`));
const stop = async () => { server.close(); await mf.dispose(); process.exit(0); };
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
