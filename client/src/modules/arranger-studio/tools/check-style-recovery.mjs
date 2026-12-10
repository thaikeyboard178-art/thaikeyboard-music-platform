// MT-05V2.R04 backup and recovery check on REAL workerd D1 (Miniflare):
//   persisted source D1  --export-->  backup JSON  --restore-->  brand-new empty D1 (migrated from drizzle/)  -->  compare
// It compares Style ID, Revision, Category, content hash, publication state and sound references record by record, runs the integrity
// checks (including SHA-256 re-verification of every non-draft document), and serves the member catalog from BOTH databases through the
// built Worker to prove the restored library answers the same.
//
//   ARRANGER_MINIFLARE_DIR=<dir with node_modules/miniflare> pnpm exec tsx client/src/modules/arranger-studio/tools/check-style-recovery.mjs \
//     <persistDir written by check-style-server.mjs> <output-dir-outside-the-repo> [backup.json downloaded by the administrator]
// Run it while no test bed is using that persist directory. Without a backup file argument a fresh export is taken from the source.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const miniflareDir = process.env.ARRANGER_MINIFLARE_DIR;
assert(miniflareDir, "Set ARRANGER_MINIFLARE_DIR.");
const { Miniflare } = await import(pathToFileURL(createRequire(resolve(miniflareDir, "x.js")).resolve("miniflare")).href);
const { checkIntegrity, exportBackup, libraryFingerprint, restoreBackup } = await import("../style-library/server/backup.ts");

const [sourcePersist, output, backupPath] = process.argv.slice(2);
assert(sourcePersist && output, "Pass <source persist dir> and <output dir>.");
mkdirSync(output, { recursive: true });
const repo = fileURLToPath(new URL("../../../../../", import.meta.url));
const worker = readFileSync(resolve(repo, "dist/server/index.js"), "utf8");
const journal = JSON.parse(readFileSync(resolve(repo, "drizzle/meta/_journal.json"), "utf8"));
const report = { checks: [] };
const check = (name, detail = "") => { report.checks.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };

const open = persist => new Miniflare({ modules: true, compatibilityDate: "2025-01-01", script: worker, d1Databases: { DB: "r04-style-library" }, d1Persist: resolve(persist, "d1") });
const member = { "oai-authenticated-user-id": "test-member-b", "oai-authenticated-user-email": "member.b@example.test", "oai-authenticated-user-full-name": "Th%C3%A0nh%20vi%C3%AAn%20B", "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8" };

async function snapshot(mf) {
  const db = await mf.getD1Database("DB");
  const all = async sql => (await db.prepare(sql).all()).results;
  const catalog = await (await mf.dispatchFetch("http://library.test/api/styles/catalog", { headers: member })).json();
  return {
    db,
    fingerprint: await libraryFingerprint(db),
    categories: await all("SELECT id, name, sort_order, archived, version FROM style_categories ORDER BY id"),
    styles: await all("SELECT id, version, latest_revision, published_revision, ever_published FROM styles ORDER BY id"),
    revisions: await all("SELECT style_id, revision, state, category_id, name, content_hash, document_bytes, revoke_reason FROM style_revisions ORDER BY style_id, revision"),
    soundRefs: await all("SELECT style_id, revision, instrument_id, instrument_revision FROM style_sound_refs ORDER BY style_id, revision, instrument_id"),
    meta: await all("SELECT * FROM style_catalog_meta"),
    catalog,
  };
}

// ---- 1. the source library, as the Chromium run left it -------------------------------------------------------------------
const sourceMf = open(sourcePersist);
const source = await snapshot(sourceMf);
assert(source.styles.length >= 3, "the source holds the Styles of the acceptance run");
const states = Object.fromEntries(Object.entries(Object.groupBy(source.revisions, row => row.state)).map(([state, rows]) => [state, rows.length]));
check("source library read from the persisted D1", `${source.categories.length} categories · ${source.styles.length} Styles · ${source.revisions.length} revisions ${JSON.stringify(states)} · ${source.soundRefs.length} sound references · fingerprint ${source.fingerprint.slice(0, 16)}…`);
assert.deepEqual(await checkIntegrity(source.db, { verifyHashes: true }), [], "the source passes its own integrity checks");
const backup = backupPath ? JSON.parse(readFileSync(backupPath, "utf8")) : await exportBackup(source.db);
if (!backupPath) writeFileSync(resolve(output, "backup-from-source.json"), JSON.stringify(backup));
check(backupPath ? "the backup the administrator downloaded is used" : "backup exported from the source", `${JSON.stringify(backup).length} bytes · format ${backup.format} v${backup.formatVersion} · digest ${backup.digest.slice(0, 16)}…`);
await sourceMf.dispose();

// ---- 2. a brand-new, empty database ----------------------------------------------------------------------------------------
const targetPersist = resolve(output, "restore-target");
rmSync(targetPersist, { recursive: true, force: true });
mkdirSync(targetPersist, { recursive: true });
const targetMf = open(targetPersist);
const targetDb = await targetMf.getD1Database("DB");
for (const entry of journal.entries) {
  const statements = readFileSync(resolve(repo, "drizzle", `${entry.tag}.sql`), "utf8").split("--> statement-breakpoint").map(text => text.trim()).filter(Boolean);
  for (const statement of statements) await targetDb.prepare(statement).run();
}
const emptyStyles = (await targetDb.prepare("SELECT COUNT(*) AS n FROM styles").first()).n;
assert.equal(emptyStyles, 0);
check("new D1 created from drizzle/ migrations only (empty library, seeded categories only)");

const result = await restoreBackup(targetDb, backup, { id: "test-admin-a", name: "Quản trị A" });
assert.deepEqual(result.problems, [], "restore reports no problems");
check("backup restored into the new D1", JSON.stringify(result.counts));
// a library that is not empty must refuse a restore: it would mix two histories
let refused = "";
try { await restoreBackup(targetDb, backup, { id: "recovery-check", name: "Recovery check" }); } catch (error) { refused = error.message; }
assert.match(refused, /Chỉ khôi phục vào kho Style trống/, `second restore must be refused for the right reason, got: ${refused}`);
assert.equal((await targetDb.prepare("SELECT COUNT(*) AS n FROM styles").first()).n, source.styles.length, "the refused restore changed nothing");
check("a second restore into the now non-empty library is refused and changes nothing", refused);
assert.deepEqual(await checkIntegrity(targetDb, { verifyHashes: true }), [], "the restored library passes the integrity checks, including SHA-256 of every non-draft document");
check("integrity checks on the restored library pass (9 SQL invariants + SHA-256 re-verification of every non-draft document)");

// ---- 3. compare -----------------------------------------------------------------------------------------------------------
const restored = await snapshot(targetMf);
assert.deepEqual(restored.categories, source.categories);
check("Categories identical", `${restored.categories.length}`);
assert.deepEqual(restored.styles.map(row => row.id), source.styles.map(row => row.id));
assert.deepEqual(restored.styles, source.styles);
check("Style IDs, versions, newest revision, published revision identical", restored.styles.map(row => `${row.id}@${row.published_revision ?? "—"}`).join(" "));
assert.deepEqual(restored.revisions, source.revisions);
check("Revisions identical: number, state, Category, name, content hash, size, revoke reason", `${restored.revisions.length} revisions · ${restored.revisions.filter(row => row.content_hash).length} with a content hash`);
assert.deepEqual(restored.soundRefs, source.soundRefs);
check("Sound references identical", `${restored.soundRefs.length}`);
assert.equal(restored.fingerprint, source.fingerprint);
check("library fingerprint identical (documents byte for byte)", restored.fingerprint);
// A restore moves the catalog and category versions forward by one on purpose: every member library that is open revalidates.
const [sourceMeta] = source.meta;
const [restoredMeta] = restored.meta;
assert.equal(restoredMeta.catalog_version, sourceMeta.catalog_version + 1);
assert.equal(restoredMeta.categories_version, sourceMeta.categories_version + 1);
check("catalog version moved forward by one (members revalidate after a restore)", `${sourceMeta.catalog_version} → ${restoredMeta.catalog_version}`);
assert.deepEqual({ ...restored.catalog, version: 0 }, { ...source.catalog, version: 0 });
assert.equal(restored.catalog.version, source.catalog.version + 1);
check("the built Worker serves the SAME member catalog (categories, Styles, revisions) from the restored D1", `${restored.catalog.styles.length} published Styles`);
const pinnedStates = [];
for (const row of source.revisions.filter(item => item.content_hash)) {
  const answer = await targetMf.dispatchFetch(`http://library.test/api/styles/${row.style_id}/revisions/${row.revision}`, { headers: member });
  pinnedStates.push(`${row.style_id.slice(0, 8)}@${row.revision}:${answer.status}`);
  assert.equal(answer.status, row.state === "revoked" ? 410 : 200, `${row.style_id}@${row.revision} (${row.state})`);
}
check("pinned revisions behave the same after restore (revoked answers 410, the others 200)", pinnedStates.join(" "));
await targetMf.dispose();

report.finished = new Date().toISOString();
writeFileSync(resolve(output, "r04-recovery-report.json"), JSON.stringify(report, null, 1));
console.log(`ALL ${report.checks.length} RECOVERY CHECKS PASSED`);
