import {
  CatalogError,
  canonicalJson,
  sha256Hex,
  toPlaybackDocument,
  type StyleDocument,
  type PublishedSummary,
} from "../model";
import { align, withUnconfirmedRights } from "../rules";
import { blocking, validateDraft } from "../validate";
import { coreInstrumentCatalog } from "../../core-sound-library";
import { coreInstrumentRevision } from "../sound-view";
import { describeSoundRefs } from "../document";
import { resolveVariant } from "../../ai-style/apply";
import { applyLevelOne } from "../level-one";
import { maxDocumentRequestBytes } from "../api";
import { decodeDocument, encodeDocument } from "./codec";
import { d1Limits, translateD1Error } from "./d1";
import type { StyleHttpDeps, Identity } from "./http";

// Base64 gzip, including versions retained after a soft delete.
const byteCount = "(length(payload)/4*3 - CASE WHEN substr(payload,-2)='==' THEN 2 WHEN substr(payload,-1)='=' THEN 1 ELSE 0 END)";
const usage = "(SELECT COALESCE(sum("+byteCount+"),0) FROM style_versions JOIN style_personal USING(id) WHERE owner=?)";
const quota = 20*1024*1024;
const freeSlots = 5;
type Source =
  | "factory-derived"
  | "user-customized"
  | "rule-based"
  | "ai-generated";
interface Version {
  id: string;
  rev: number;
  head: number;
  deleted: number;
  origin_id: string;
  origin_rev: number;
  category: string;
  categoryName: string;
  summary: string;
  payload: string;
}
function invalid(message = "Dữ liệu Style không hợp lệ."): never {
  throw new CatalogError("invalid", message);
}
function missing(): never {
  throw new CatalogError("not-found", "Không tìm thấy Style hoặc phiên bản.");
}
function stale(): never {
  throw new CatalogError(
    "conflict",
    "Style đã thay đổi. Tải lại thư viện và mở bản mới nhất."
  );
}
const uid = () => crypto.randomUUID().replaceAll("-", "");
const slots =
  "COALESCE((SELECT slots FROM style_limits WHERE owner=? AND owner NOT GLOB '!r22b/*')," + freeSlots + ")";
const joins =
  " FROM style_personal p JOIN style_versions v ON v.id=p.id JOIN style_categories c ON c.id=v.category ";
const unpack = async (row: Version): Promise<StyleDocument> =>
  JSON.parse(await decodeDocument(row.payload, d1Limits.maxDocumentBytes));
export async function personal(
  req: Request,
  user: Identity,
  { db, ports, store }: StyleHttpDeps,
  path: string[]
) {
  const owner = user.id;
  const q = (sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args);
  const guard = (condition: string, ...args: unknown[]) =>
    q(
      "INSERT INTO style_guard(reason) SELECT 'precondition' WHERE NOT (" +
        condition +
        ")",
      ...args
    );
  async function get(id: string, rev?: number, ticket?: string) {
    const row = await q(
      "SELECT v.*,p.head,p.deleted,c.name categoryName" +
        joins +
        "WHERE p.id=? AND v.rev=COALESCE(?,p.head)" +
        (ticket ? " AND EXISTS(SELECT 1 FROM style_submissions s WHERE s.ticket=? AND s.id=v.id AND s.rev=v.rev AND s.decision IS NULL)" : " AND p.owner=?"),
      id,
      rev ?? null,
      ticket ?? owner
    ).first<Version>();
    if (!row || (!rev && row.deleted)) return missing();
    return row;
  }
  const checkOrigin = (row: Version) =>
    store.resolvePinned(row.origin_id, row.origin_rev);
  const admin = path[0] === "submissions";
  if (admin && !(await ports.isAdmin(owner)))
    throw new CatalogError("forbidden", "Chỉ dành cho quản trị viên.");
  if (req.method === "GET") {
    if (admin) {
      if (path[1]) {
        const ticket = await q(
          "SELECT * FROM style_submissions WHERE ticket=? AND decision IS NULL",
          path[1]
        ).first<{ id: string; rev: number }>();
        if (!ticket) return missing();
        const row = await get(ticket.id, ticket.rev, path[1]);
        await checkOrigin(row);
        return toPlaybackDocument(await unpack(row));
      }
      return (
        await db
          .prepare(
            "SELECT s.ticket,v.summary FROM style_submissions s JOIN style_versions v ON v.id=s.id AND v.rev=s.rev WHERE s.decision IS NULL ORDER BY s.submitted DESC"
          )
          .all<{ ticket: string; summary: string }>()
      ).results.map(x => ({ ticket: x.ticket, ...JSON.parse(x.summary) }));
    }
    if (path[0] !== "personal") {
      if (
        path.length !== 1 &&
        !(
          path.length === 3 &&
          path[1] === "revisions" &&
          /^[1-9]\d*$/.test(path[2])
        )
      )
        return missing();
      const row = await get(path[0], path[2] ? Number(path[2]) : undefined);
      await checkOrigin(row);
      return {
        styleId: row.id,
        revision: row.rev,
        contentHash: JSON.parse(row.summary).contentHash,
        categoryId: row.category,
        categoryName: row.categoryName,
        document: toPlaybackDocument(await unpack(row)),
        availability: row.deleted
          ? "withdrawn"
          : row.rev === row.head
            ? "current"
            : "superseded",
      };
    }
    const rows = await q(
      "SELECT v.summary,c.name categoryName,p.id" +
        joins +
        "WHERE p.owner=? AND p.deleted=0 AND p.head=v.rev ORDER BY v.created DESC",
      owner
    ).all<Version>();
    return {
      styles: rows.results.map(r => ({
        ...JSON.parse(r.summary),
        categoryName: r.categoryName,
      })),
      usedBytes: (await q("SELECT "+usage+" n",owner).first<{n:number}>())!.n,
      pending: (await q("SELECT s.id,s.rev FROM style_submissions s JOIN style_personal p ON s.id=p.id WHERE p.owner=? AND s.decision IS NULL",owner).all()).results,
      favorites: (
        await q("SELECT id FROM style_stars WHERE owner=?", owner).all<{
          id: string;
        }>()
      ).results.map(x => x.id),
      limit: (await q("SELECT " + slots + " n", owner).first<{ n: number }>())!
        .n,
      categories: (await store.listCategories({ includeArchived: false }))
        .filter(c => !c.archived)
        .map(({ id, name }) => ({ id, name })),
    };
  }
  if (req.method !== "POST" || (!admin && path[0] !== "personal"))
    return invalid();
  ports.assertWriteContext(req, user);
  if (!admin) {
    // Reserved non-member namespace. Atomic sliding window, separate from actual slot overrides.
    const prefix = "!r22b/" + await sha256Hex(owner) + "/";
    const now = Date.now();
    const [,,permit] = await db.batch([
      q("DELETE FROM style_limits WHERE rowid IN (SELECT rowid FROM style_limits WHERE owner GLOB '!r22b/*' AND slots<=? LIMIT 60)",now-600000),
      q("DELETE FROM style_limits WHERE owner GLOB ? AND slots<=?",prefix+"*",now-600000),
      q("INSERT INTO style_limits(owner,slots) SELECT ?,? WHERE (SELECT count(*) FROM style_limits WHERE owner GLOB ?)<60 RETURNING owner",prefix+uid(),now,prefix+"*")
    ]);
    if (!permit.results?.length) throw new CatalogError("rate","Tối đa 60 lần ghi trong 10 phút. / Limit of 60 writes per 10 minutes.");
  }
  // R24: only the note-editing route (POST …/personal/edit) may carry a whole edited Style; every other action keeps the 256 KiB body limit.
  const editRoute = !admin && path[1] === "edit";
  const b = await ports.readBody(req, editRoute ? maxDocumentRequestBytes : 262144);
  if (!admin && (b.edited !== undefined) !== editRoute) return invalid("Dữ liệu sửa nốt chỉ gửi bằng hành động cập nhật Style. / Edited notes are only sent by the Style update action.");
  if (editRoute && b.action !== "update") return invalid();
  const action = b.action;
  const id = String(b.id ?? "");
  if (admin) {
    const ticket = await q(
      "SELECT id,rev FROM style_submissions WHERE ticket=? AND decision IS NULL",
      id
    ).first<{ id: string; rev: number }>();
    if (!ticket) return missing();
    if (action === "reject") {
      if (
        !(await q(
          "UPDATE style_submissions SET decision='rejected' WHERE ticket=? AND decision IS NULL RETURNING ticket",
          id
        ).first())
      )
        return stale();
      return { ok: true };
    }
    if (action !== "accept") return invalid();
    const row = await get(ticket.id, ticket.rev, id);
    await checkOrigin(row);
    const draft = await store.acceptSubmission(
      {
        categoryId: row.category,
        document: withUnconfirmedRights(await unpack(row)),
      },
      user,
      id,
      { styleId: row.origin_id, revision: row.origin_rev }
    );
    return { styleId: draft.styleId, revision: draft.revision };
  }
  if (action === "favorite") {
    if (b.value === true) {
      if (id.startsWith("my_")) await get(id);
      else await store.getPublished(id);
      await q("INSERT OR IGNORE INTO style_stars VALUES(?,?)", owner, id).run();
    } else if (b.value === false)
      await q(
        "DELETE FROM style_stars WHERE owner=? AND id=?",
        owner,
        id
      ).run();
    else return invalid();
    return { ok: true };
  }
  if (
    typeof b.revision !== "number" ||
    !Number.isSafeInteger(b.revision) ||
    b.revision < 1
  )
    return invalid();
  const rev = b.revision;
  const parent = id.startsWith("my_") ? await get(id, rev) : undefined;
  const current =
    "EXISTS(SELECT 1 FROM style_personal WHERE owner=? AND id=? AND head=? AND deleted=0)";
  if(action==="withdraw"){
    if(!parent || !await q("UPDATE style_submissions SET decision='withdrawn' WHERE id=? AND rev=? AND decision IS NULL AND EXISTS(SELECT 1 FROM style_personal WHERE id=? AND owner=?) RETURNING ticket",id,rev,id,owner).first()) return missing();
    return {ok:true};
  }
  if (action === "delete") {
    if (!parent) return missing();
    try {
      await db.batch([
        guard(current, owner, id, rev),
        q(
          "UPDATE style_personal SET deleted=1 WHERE owner=? AND id=?",
          owner,
          id
        ),
        q("UPDATE style_submissions SET decision='withdrawn' WHERE id=? AND decision IS NULL",id),
        q("DELETE FROM style_stars WHERE owner=? AND id=?", owner, id),
      ]);
    } catch (e) {
      throw translateD1Error(e);
    }
    return { ok: true };
  }
  if (parent && (parent.deleted || parent.head !== rev) && action !== "create")
    return stale();
  const origin = parent?.origin_id ?? id,
    originRev = parent?.origin_rev ?? rev;
  await store.resolvePinned(origin, originRev);
  if (action === "submit") {
    if (!parent || b.consent !== "publish-v1") return invalid();
    if (
      !(await q(
        "INSERT OR IGNORE INTO style_submissions(ticket,id,rev,submitted,consent) SELECT ?,?,?,?,? WHERE " +
          current +
          " RETURNING ticket",
        uid(),
        id,
        rev,
        Date.now(),
        b.consent,
        owner,
        id,
        rev
      ).first())
    )
      throw new CatalogError("conflict", "Bản này đã gửi hoặc đã thay đổi.");
    return { ok: true };
  }
  const update = action === "update" || action === "rename";
  if (
    (!update && action !== "create" && action !== "duplicate") ||
    (!parent && action !== "create")
  )
    return invalid();
  const target = update ? id : "my_" + uid(),
    next = update ? rev + 1 : 1;
  const base = parent
    ? await unpack(parent)
    : (await store.getRevision(id, rev)).document;
  const customize = action === "create" || action === "update";
  const category = customize ? String(b.categoryId) : parent!.category;
  const categories = await store.listCategories({ includeArchived: false });
  const name = typeof b.name === "string" ? b.name.trim() : invalid();
  const meta = {
    ...base.meta,
    name,
    ...(customize
      ? {
          description:
            typeof b.description === "string" ? b.description : invalid(),
          defaultTempoBpm: typeof b.tempo === "number" ? b.tempo : invalid(),
        }
      : {}),
  };
  // R24 Level 1: the pattern is the stored revision's own Style with only its notes replaced; any structural difference is a 422.
  const edited = editRoute ? applyLevelOne(base.style, b.edited) : undefined;
  if (edited && b.variant) return invalid("Không kết hợp biến thể AI với sửa nốt. / An AI variant cannot be combined with note editing.");
  const variant = resolveVariant(
    base.style,
    customize && !edited ? (b.variant as Parameters<typeof resolveVariant>[1]) : undefined
  );
  if (variant.status === "invalid") return invalid(variant.reason);
  const pattern = edited ?? (variant.status === "active" ? variant.style : base.style);
  const mixes: Record<string, StyleDocument["mixer"]["tracks"][string]> =
    Object.create(null);
  const tracks = pattern.tracks.map(track => {
    const input = customize
      ? (b.tracks as Record<string, Record<string, unknown>> | undefined)?.[
          track.id
        ]
      : undefined;
    if (!input) {
      if (base.mixer.tracks[track.id])
        mixes[track.id] = { ...base.mixer.tracks[track.id], solo: false };
      return track;
    }
    const { instrumentId, gainDb, pan, mute } = input;
    const from = coreInstrumentCatalog.find(x => x.id === track.instrumentId);
    if (
      !from ||
      typeof instrumentId !== "string" ||
      !coreInstrumentCatalog.some(
        x => x.id === instrumentId && x.kind === from.kind
      ) ||
      typeof gainDb !== "number" ||
      gainDb < -96 ||
      gainDb > 12 ||
      typeof pan !== "number" ||
      Math.abs(pan) > 1 ||
      typeof mute !== "boolean"
    )
      return invalid();
    mixes[track.id] = { gainDb, pan, mute, solo: false };
    return { ...track, instrumentId };
  });
  const style = { ...pattern, tracks };
  const doc = align(
    {
      ...base,
      meta,
      style,
      soundRefs: describeSoundRefs(style, coreInstrumentRevision),
      mixer: { masterGainDb: base.mixer.masterGainDb, tracks: mixes },
    },
    target,
    next
  );
  const errors = blocking(validateDraft(doc, category, categories));
  if (errors.length) return invalid(errors[0].message);
  const serialized = canonicalJson(doc);
  const encoded = await encodeDocument(serialized);
  if (encoded.b64.length > d1Limits.maxCompressedChars)
    throw new CatalogError("too-large", "Style quá lớn.");
  const notesEdited = !!edited && canonicalJson(edited.sections) !== canonicalJson(base.style.sections);
  const changed = notesEdited || tracks.some(
    (track, i) =>
      track.instrumentId !== pattern.tracks[i].instrumentId ||
      canonicalJson(mixes[track.id] ?? null) !==
        canonicalJson(base.mixer.tracks[track.id] ?? null)
  );
  const source: Source =
    variant.status === "active"
      ? "rule-based"
      : parent && JSON.parse(parent.summary).source === "rule-based"
        ? "rule-based"
        : changed || meta.defaultTempoBpm !== base.meta.defaultTempoBpm
          ? "user-customized"
          : parent
            ? JSON.parse(parent.summary).source
            : "factory-derived";
  const summary: PublishedSummary & { source: Source } = {
    ...meta,
    source,
    styleId: target,
    revision: next,
    categoryId: category,
    categoryName: categories.find(c => c.id === category)!.name,
    contentHash: await sha256Hex(serialized),
  };
  const available =
    "(SELECT COUNT(*) FROM style_personal WHERE owner=? AND deleted=0)<" +
    slots;
  const pins = JSON.stringify(Array.isArray(b.protectedRevisions) ? b.protectedRevisions.filter(Number.isSafeInteger) : []);
  const victim = "SELECT v.rev FROM style_versions v WHERE v.id=? AND v.rev<>? AND NOT EXISTS(SELECT 1 FROM style_submissions s WHERE s.id=v.id AND s.rev=v.rev) AND v.rev NOT IN (SELECT value FROM json_each(?)) ORDER BY v.rev LIMIT 1";
  const count = "(SELECT count(*) FROM style_versions WHERE id=?)";
  const bytes = "("+usage+"+? - CASE WHEN "+count+">=50 THEN COALESCE((SELECT "+byteCount+" FROM style_versions WHERE id=? AND rev=("+victim+")),0) ELSE 0 END)";
  async function checkQuota(){
    const n = await q("SELECT "+bytes+" n",owner,atob(encoded.b64).length,target,target,target,rev,pins).first<{n:number}>();
    if(n && n.n>quota) throw new CatalogError("too-large","Vượt 20 MiB. Dọn Style không dùng. Bản xóa mềm vẫn tính. / Over 20 MiB. Clear unused Styles. Soft-deleted revisions still count.");
  }
  await checkQuota();
  try {
    await db.batch([
      guard(
        "EXISTS(SELECT 1 FROM style_revisions WHERE style_id=? AND revision=? AND state!='revoked')",
        origin,
        originRev
      ),
      ...(update
        ? [
            guard(current, owner, id, rev),
            q("DELETE FROM style_versions WHERE id=? AND "+count+">=50 AND rev=("+victim+")",id,id,id,rev,pins),
            guard(count+"<50",id),
            q(
              "UPDATE style_personal SET head=? WHERE id=? AND owner=?",
              next,
              id,
              owner
            ),
          ]
        : [
            guard(available, owner, owner),
            q(
              "INSERT INTO style_personal(id,owner,head) VALUES(?,?,1)",
              target,
              owner
            ),
          ]),
      q(
        "INSERT INTO style_versions VALUES(?,?,?,?,?,?,?,?)",
        target,
        next,
        origin,
        originRev,
        category,
        JSON.stringify(summary),
        encoded.b64,
        Date.now()
      ),
      guard(usage+"<=?",owner,quota),
    ]);
  } catch (e) {
    await checkQuota();
    if (
      !update &&
      !(
        await q("SELECT " + available + " ok", owner, owner).first<{
          ok: number;
        }>()
      )?.ok
    )
      throw new CatalogError(
        "conflict",
        "My Styles đã đầy. Xóa một Style hoặc cập nhật bản hiện có."
      );
    throw translateD1Error(e);
  }
  return summary;
}
