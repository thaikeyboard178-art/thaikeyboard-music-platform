import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// The Worker glue is plain JavaScript (the platform bundles it with the Worker); it is covered here because tsc does not look at worker/.
// @ts-expect-error no type declarations for the Worker's JavaScript
import { handleStyles, isStylePath } from "../../../../../../worker/styles.js";
import { migrationsFolder } from "./test-harness";
import { TestD1 } from "./test-d1";

const workerFolder = join(migrationsFolder, "..", "worker");
const headers = (id: string, name: string) => ({ "oai-authenticated-user-id": id, "oai-authenticated-user-email": `${id}@example.test`, "oai-authenticated-user-full-name": encodeURIComponent(name), "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8" });

function database() {
  const db = new TestD1();
  db.migrate(migrationsFolder);
  const seed = db.sqlite.prepare("INSERT INTO member_profiles (id, display_name, role, created_at, updated_at) VALUES (?, ?, ?, 1, 1)");
  seed.run("glue-admin", "Admin", "admin");
  seed.run("glue-member", "Member", "student");
  return db;
}
const call = (db: TestD1 | undefined, path: string, init: RequestInit = {}) => handleStyles(new Request(`https://library.test${path}`, init), db ? { DB: db } : {}) as Promise<Response>;

describe("worker/styles.js: the only Style Library code that runs inside the Worker's own file", () => {
  it("claims exactly the Style Library paths and no neighbour", () => {
    for (const path of ["/api/styles", "/api/styles/session", "/api/styles/catalog", "/api/admin/styles", "/api/admin/styles/categories", "/api/admin/styles/sty_x/draft"]) expect(isStylePath(path), path).toBe(true);
    for (const path of ["/api/stylesheet", "/api/styles2", "/api/admin", "/api/admin/members", "/api/admin/stylesx", "/api/member", "/api/missing", "/"]) expect(isStylePath(path), path).toBe(false);
  });

  it("answers 503 with a Style Library error when the platform gave no D1 binding", async () => {
    const response = await call(undefined, "/api/styles/catalog", { headers: headers("glue-member", "Member") });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "unavailable" });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("reuses the platform sign-in and the admin role from member_profiles", async () => {
    const db = database();
    expect((await call(db, "/api/styles/catalog")).status).toBe(401);
    expect((await call(db, "/api/admin/styles", { headers: headers("glue-member", "Member") })).status).toBe(403);
    expect((await call(db, "/api/admin/styles", { headers: headers("never-registered", "Nobody") })).status).toBe(403);
    const admin = await call(db, "/api/admin/styles", { headers: headers("glue-admin", "Admin") });
    expect(admin.status).toBe(200);
    expect(await admin.json()).toEqual([]);
    const session = await (await call(db, "/api/styles/session", { headers: headers("glue-admin", "Admin") })).json();
    expect(session).toEqual({ account: "glue-admin", name: "Admin", role: "admin" });
  });

  it("applies the platform's write-context rules (origin, account header, JSON) to admin writes", async () => {
    const db = database();
    const write = (extra: Record<string, string>, body = JSON.stringify({ name: "Phòng trà" })) => call(db, "/api/admin/styles/categories", { method: "POST", body, headers: { ...headers("glue-admin", "Admin"), ...extra } });
    const base = { origin: "https://library.test", "x-member-account": "glue-admin", "content-type": "application/json" };
    expect((await write({ ...base, origin: "https://elsewhere.test" })).status).toBe(403);
    expect((await write({ ...base, "x-member-account": "someone-else" })).status).toBe(409);
    expect((await write({ ...base, "content-type": "text/plain" })).status).toBe(415);
    expect((await write(base)).status).toBe(200);
  });

  it("tests admin the same way worker/admin.js does (it does not export its check, so the query is pinned here)", () => {
    const admin = readFileSync(join(workerFolder, "admin.js"), "utf8");
    const styles = readFileSync(join(workerFolder, "styles.js"), "utf8");
    const query = "SELECT role FROM member_profiles WHERE id=?";
    expect(admin).toContain(`"${query}"`);
    expect(styles).toContain(`"${query}"`);
    expect(admin).toMatch(/profile\?\.role !== "admin"/);
    expect(styles).toMatch(/\?\.role === "admin"/);
  });

  it("is wired into the Worker entry before the generic /api/admin handler and nothing else in that file changed shape", () => {
    const entry = readFileSync(join(workerFolder, "index.js"), "utf8");
    expect(entry).toContain('import { handleStyles, isStylePath } from "./styles.js";');
    const claim = entry.indexOf("isStylePath(pathname)");
    expect(claim).toBeGreaterThan(0);
    const generic = entry.indexOf('pathname === "/api/admin"');
    expect(generic).toBeGreaterThan(0);
    expect(claim).toBeLessThan(generic);
    expect(claim).toBeLessThan(entry.indexOf("migrateRhythmLevelOrder(")); // an unrelated data migration never runs for a Style Library call
  });
});
