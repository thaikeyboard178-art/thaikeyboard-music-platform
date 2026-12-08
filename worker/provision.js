// Eligibility comes from an explicit Site-owner runtime setting. Both checks
// are repeated inside the single D1 write transaction at confirmation time.
const eligible = `role='student'
 AND NOT EXISTS(SELECT 1 FROM member_profiles WHERE role='admin')
 AND NOT EXISTS(SELECT 1 FROM admin_audit WHERE action='bootstrap-admin' AND outcome='success')`;
export async function canClaimAdmin(env, user) {
  if (env.ADMIN_BOOTSTRAP_USER_ID !== user.id) return false;
  return !!(await env.DB.prepare(
    `SELECT 1 AS eligible FROM member_profiles WHERE id=? AND ${eligible}`
  )
    .bind(user.id)
    .first());
}
export async function provisionFirstAdmin(db, accountId, confirmed) {
  const id = crypto.randomUUID(),
    time = Date.now();
  const log = db
    .prepare(
      `INSERT INTO admin_audit(id,actor,action,target,occurred_at,outcome,before_role,after_role)
    SELECT ?,id,'bootstrap-admin',id,?,CASE WHEN ?=1 AND ${eligible} THEN 'success' ELSE 'failure' END,
    role,'admin' FROM member_profiles WHERE id=?`
    )
    .bind(id, time, Number(confirmed), accountId);
  const update = db
    .prepare(
      `UPDATE member_profiles SET role='admin',updated_at=?
    WHERE id=? AND role='student' AND EXISTS(SELECT 1 FROM admin_audit WHERE id=? AND outcome='success')`
    )
    .bind(time, accountId, id);
  const [, result] = await db.batch([log, update]);
  return result.meta.changes === 1;
}
