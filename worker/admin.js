import {
  assertWriteContext,
  identity,
  json,
  readBody,
  RequestError,
} from "./member.js";
import { readAdmin } from "./adminRead.js";

async function requireAdmin(request, db) {
  const account = identity(request);
  if (!account)
    throw new RequestError(401, "Hãy đăng nhập để truy cập khu vực quản trị.");
  const profile = await db
    .prepare("SELECT role FROM member_profiles WHERE id=?")
    .bind(account.id)
    .first();
  if (profile?.role !== "admin")
    throw new RequestError(403, "Tài khoản này không có quyền quản trị.");
  return account;
}
export async function adminPageStatus(request, env) {
  try {
    await requireAdmin(request, env.DB);
    return 200;
  } catch (err) {
    return err instanceof RequestError ? err.status : 503;
  }
}
const unavailable = () =>
  json({ error: "Chưa thể truy cập dữ liệu quản trị. Vui lòng thử lại." }, 503);
const editableRole = role => role === "student" || role === "teacher";

async function changeRole(request, db, account) {
  // Only audit business operations after validating the request origin and session.
  assertWriteContext(request, account);
  const body = await readBody(request, 2048);
  const valid =
    Object.keys(body).length === 4 &&
    body.confirmed === true &&
    editableRole(body.from) &&
    editableRole(body.to) &&
    body.from !== body.to &&
    typeof body.target === "string" &&
    body.target.length > 0 &&
    body.target.length <= 256 &&
    body.target !== account.id;
  const target =
    typeof body.target === "string" && body.target.length <= 256
      ? body.target
      : null;
  const after = editableRole(body.to) ? body.to : null;
  const before = editableRole(body.from) ? body.from : null;
  const id = crypto.randomUUID();
  const time = Date.now();
  // The same D1 transaction checks both roles, persists its decision, and applies
  // only that particular successful decision. An audit write failure rolls back.
  const audit = db
    .prepare(
      `INSERT INTO admin_audit
    (id, actor, action, target, occurred_at, outcome, before_role, after_role)
    SELECT ?, a.id, 'change-role', t.id, ?,
      CASE WHEN ?=1 AND t.role=? THEN 'success' ELSE 'failure' END, t.role, ?
    FROM member_profiles a LEFT JOIN member_profiles t ON t.id=?
    WHERE a.id=? AND a.role='admin'`
    )
    .bind(id, time, Number(valid), before, after, target, account.id);
  const update = db
    .prepare(
      `UPDATE member_profiles SET role=?, updated_at=?
    WHERE id=? AND role=? AND EXISTS
    (SELECT 1 FROM admin_audit WHERE id=? AND outcome='success')`
    )
    .bind(after, time, target, before, id);
  const [log, changed] = await db.batch([audit, update]);
  if (!log.meta.changes)
    throw new RequestError(403, "Quyền quản trị đã thay đổi.");
  if (!valid)
    throw new RequestError(
      400,
      "Chỉ được xác nhận chuyển Student và Teacher cho một tài khoản khác."
    );
  if (!changed.meta.changes)
    throw new RequestError(
      409,
      "Vai trò đã thay đổi hoặc tài khoản không thuộc phạm vi cho phép."
    );
  return json({ updated: true });
}

export async function handleAdmin(request, env) {
  try {
    const account = await requireAdmin(request, env.DB);
    const url = new URL(request.url);
    const section = url.pathname.slice("/api/admin/".length);
    if (section === "role" && request.method === "POST")
      return await changeRole(request, env.DB, account);
    if (request.method !== "GET")
      throw new RequestError(405, "Thao tác không được hỗ trợ.");
    if (
      ![
        "overview",
        "members",
        "member",
        "sessions",
        "session",
        "modules",
        "system",
        "audit",
      ].includes(section)
    )
      throw new RequestError(404, "Không tìm thấy nội dung quản trị.");
    return json(await readAdmin(env.DB, section, url.searchParams));
  } catch (err) {
    return err instanceof RequestError
      ? json({ error: err.message }, err.status)
      : unavailable();
  }
}
