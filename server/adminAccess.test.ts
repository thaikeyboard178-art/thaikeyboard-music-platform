import { beforeEach, afterEach, expect, it } from "vitest";
import { handleAdmin, adminPageStatus } from "../worker/admin.js";
import { handleMember } from "../worker/member.js";
import { testBindings } from "./testBindings";

let sqlite: ReturnType<typeof testBindings>["sqlite"];
let env: ReturnType<typeof testBindings>["env"] & {
  ADMIN_BOOTSTRAP_USER_ID?: string;
};
function req(
  id: string | null,
  path = "/api/admin/members",
  body?: unknown,
  extra?: Record<string, string>
) {
  const headers = new Headers(extra);
  if (id) {
    headers.set("oai-authenticated-user-id", id);
    if (!headers.has("oai-authenticated-user-email"))
      headers.set("oai-authenticated-user-email", id + "@example.test");
    if (!headers.has("X-Member-Account")) headers.set("X-Member-Account", id);
  }
  if (body) headers.set("Content-Type", "application/json");
  return new Request("https://example.test" + path, {
    method: body ? "POST" : "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}
const roleBody = {
  target: "learner",
  from: "student",
  to: "teacher",
  confirmed: true,
};
const change = (
  body: unknown = roleBody,
  id = "owner",
  extra?: Record<string, string>
) => handleAdmin(req(id, "/api/admin/role", body, extra), env);
const profile = async (id: string) =>
  (await (await handleMember(req(id, "/api/member"), env)).json()).user;
const claim = (id: string, confirmed = true) =>
  handleMember(req(id, "/api/member/claim-admin", { confirmed }), env);
const role = (id: string) =>
  sqlite.prepare("SELECT role FROM member_profiles WHERE id=?").get(id)?.role;
const audit = () =>
  sqlite
    .prepare(
      "SELECT actor,target,action,outcome,before_role,after_role FROM admin_audit ORDER BY rowid"
    )
    .all();
beforeEach(async () => {
  ({ sqlite, env } = testBindings());
  for (const id of ["owner", "learner", "helper"]) await profile(id);
});
afterEach(() => sqlite.close());
it("gates pages and data with current server-side roles", async () => {
  sqlite
    .prepare("UPDATE member_profiles SET role='teacher' WHERE id='helper'")
    .run();
  for (const [id, status] of [
    [null, 401],
    ["absent", 403],
    ["helper", 403],
    ["learner", 403],
  ] as const) {
    const request = req(id, undefined, undefined, { "X-Role": "admin" });
    expect(await adminPageStatus(request, env)).toBe(status);
    expect((await handleAdmin(request, env)).status).toBe(status);
  }
  expect((await change(roleBody, "helper")).status).toBe(403);
  sqlite
    .prepare("UPDATE member_profiles SET role='admin' WHERE id='owner'")
    .run();
  expect(await adminPageStatus(req("owner"), env)).toBe(200);
  expect((await handleAdmin(req("owner"), env)).status).toBe(200);
});
it("requires an explicitly designated and confirming student for one initial admin", async () => {
  expect((await claim("owner")).status).toBe(403);
  env.ADMIN_BOOTSTRAP_USER_ID = "owner";
  expect((await profile("owner")).canClaimAdmin).toBe(true);
  expect((await profile("learner")).canClaimAdmin).toBe(false);
  expect((await claim("learner")).status).toBe(403);
  expect((await claim("owner", false)).status).toBe(409);
  expect(role("owner")).toBe("student");
  expect((await claim("owner")).status).toBe(200);
  expect(role("owner")).toBe("admin");
  expect((await claim("owner")).status).toBe(409);
  expect(audit().map(entry => entry.outcome)).toEqual([
    "failure",
    "success",
    "failure",
  ]);
  sqlite
    .prepare("UPDATE member_profiles SET role='student' WHERE id='owner'")
    .run();
  env.ADMIN_BOOTSTRAP_USER_ID = "learner";
  expect((await profile("learner")).canClaimAdmin).toBe(false);
  expect((await claim("learner")).status).toBe(409);
});
it("blocks bootstrap if any admin exists", async () => {
  sqlite
    .prepare("UPDATE member_profiles SET role='admin' WHERE id='helper'")
    .run();
  env.ADMIN_BOOTSTRAP_USER_ID = "owner";
  expect((await claim("owner")).status).toBe(409);
  expect(role("owner")).toBe("student");
});
it("audits changes, verifies both roles and rejects unconfirmed or stale writes", async () => {
  sqlite
    .prepare("UPDATE member_profiles SET role='admin' WHERE id='owner'")
    .run();
  expect(
    (await change(roleBody, "owner", { "X-Member-Account": "learner" })).status
  ).toBe(409);
  expect(
    (await change(roleBody, "owner", { Origin: "https://other.example" }))
      .status
  ).toBe(403);
  expect(audit()).toHaveLength(0);
  expect((await change()).status).toBe(200);
  expect(role("learner")).toBe("teacher");
  expect((await change()).status).toBe(409);
  for (const overrides of [
    { confirmed: false },
    { to: "admin" },
    { target: "owner" },
    { score: 55 },
  ])
    expect((await change({ ...roleBody, ...overrides })).status).toBe(400);
  expect(audit()[0]).toEqual({
    actor: "owner",
    target: "learner",
    action: "change-role",
    outcome: "success",
    before_role: "student",
    after_role: "teacher",
  });
  expect(
    audit()
      .slice(1)
      .every(entry => entry.outcome === "failure")
  ).toBe(true);
  expect(
    (await change({ ...roleBody, from: "teacher", to: "student" })).status
  ).toBe(200);
  expect(role("learner")).toBe("student");
  expect(
    (await handleAdmin(req("owner", "/api/admin/audit", { delete: true }), env))
      .status
  ).toBe(405);
});
it("rolls back the audit when the role update fails and fails closed when the audit cannot write", async () => {
  sqlite
    .prepare("UPDATE member_profiles SET role='admin' WHERE id='owner'")
    .run();
  sqlite.exec(
    "CREATE TRIGGER abort_update BEFORE UPDATE ON member_profiles BEGIN SELECT RAISE(ABORT,'blocked'); END"
  );
  expect((await change()).status).toBe(503);
  expect(audit()).toHaveLength(0);
  sqlite.exec("DROP TRIGGER abort_update");
  sqlite.exec(
    "CREATE TRIGGER abort_audit BEFORE INSERT ON admin_audit BEGIN SELECT RAISE(ABORT,'blocked'); END"
  );
  expect((await change()).status).toBe(503);
  expect(role("learner")).toBe("student");
});
it("syncs an existing member's email only from the authenticated Sites identity", async () => {
  sqlite
    .prepare(
      "UPDATE member_profiles SET email=NULL,display_name='Mi',role='teacher' WHERE id='helper'"
    )
    .run();
  await handleMember(
    req("helper", "/api/member", undefined, {
      "oai-authenticated-user-email": "new@example.test",
    }),
    env
  );
  expect(
    sqlite
      .prepare(
        "SELECT email,display_name,role FROM member_profiles WHERE id='helper'"
      )
      .get()
  ).toEqual({ email: "new@example.test", display_name: "Mi", role: "teacher" });
});
