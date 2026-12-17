// MT-05V2-R20B · Full backup of the Style Library — Factory AND members' Personal Styles, favourites, slot limits and submissions.
//
// For the server operator only. By the owner's decision (17/12/2026) members' own content is not downloadable from the Admin page,
// whose backup button exports the Factory library alone. This tool works on a SQLite copy of the D1 database (D1 is SQLite), e.g. a
// D1 export loaded into SQLite, or a Miniflare/workerd persist file. It never talks to a live database by itself.
//
//   pnpm exec tsx client/src/modules/arranger-studio/tools/style-full-backup.mjs export  <source.sqlite> <backup.json>
//   pnpm exec tsx client/src/modules/arranger-studio/tools/style-full-backup.mjs restore <new-empty.sqlite> <backup.json>
//   pnpm exec tsx client/src/modules/arranger-studio/tools/style-full-backup.mjs verify  <source.sqlite> <restored.sqlite>
//
// `restore` creates the target file, applies every migration in drizzle/ and loads the backup; it refuses an existing non-empty file.
// The backup file holds members' private content: keep it with the database's own backups, never in Git or shared folders.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkIntegrity, checkPersonalIntegrity, exportFullBackup, fullFingerprint, restoreFullBackup } from "../style-library/server/backup.ts";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
const repo = fileURLToPath(new URL("../../../../../", import.meta.url));

/** The few D1 calls the backup code uses, on node:sqlite. A batch is one transaction, as on D1. */
function d1(path, { create = false } = {}) {
  if (!create) assert(existsSync(path), `${path} does not exist.`);
  const sqlite = new DatabaseSync(path);
  sqlite.exec("PRAGMA foreign_keys = ON");
  const statement = (sql, values = []) => ({
    sql, values,
    bind: (...next) => statement(sql, next),
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    first: async () => sqlite.prepare(sql).all(...values)[0] ?? null,
    run: async () => { sqlite.prepare(sql).run(...values); return { success: true }; },
  });
  return {
    sqlite,
    prepare: sql => statement(sql),
    batch: async statements => {
      sqlite.exec("BEGIN");
      try { const out = statements.map(s => ({ results: sqlite.prepare(s.sql).all(...s.values) })); sqlite.exec("COMMIT"); return out; }
      catch (reason) { sqlite.exec("ROLLBACK"); throw reason; }
    },
  };
}

function migrate(db) {
  const folder = resolve(repo, "drizzle");
  for (const file of readdirSync(folder).filter(name => /^\d{4}_.*\.sql$/.test(name)).sort())
    for (const part of readFileSync(join(folder, file), "utf8").split("--> statement-breakpoint")) if (part.trim()) db.sqlite.exec(part);
}

const operator = { id: "operator-full-backup", name: "Full backup tool" };
const [command, first, second] = process.argv.slice(2);

if (command === "export") {
  assert(first && second, "export <source.sqlite> <backup.json>");
  const db = d1(first);
  const file = await exportFullBackup(db);
  writeFileSync(second, JSON.stringify(file));
  console.log(`exported ${JSON.stringify(file.counts)} · digest ${file.digest.slice(0, 16)}… → ${second}`);
} else if (command === "restore") {
  assert(first && second, "restore <new-empty.sqlite> <backup.json>");
  assert(!existsSync(first), `${first} exists. Restore only into a new file.`);
  const db = d1(first, { create: true });
  migrate(db);
  const report = await restoreFullBackup(db, JSON.parse(readFileSync(second, "utf8")), operator);
  console.log(`restored ${JSON.stringify(report.counts)}`);
  if (report.problems.length || report.personalProblems.length) { console.error([...report.problems, ...report.personalProblems].join("\n")); process.exit(1); }
  console.log("integrity: Factory OK · Personal OK");
} else if (command === "verify") {
  assert(first && second, "verify <source.sqlite> <restored.sqlite>");
  const [a, b] = [d1(first), d1(second)];
  const problems = [...await checkIntegrity(b, { verifyHashes: true }), ...await checkPersonalIntegrity(b)];
  const same = await fullFingerprint(a) === await fullFingerprint(b);
  console.log(`fingerprint ${same ? "MATCH" : "DIFFERENT"} · integrity ${problems.length ? problems.join("; ") : "OK"}`);
  process.exit(same && !problems.length ? 0 : 1);
} else {
  console.error("Usage: style-full-backup.mjs export|restore|verify …");
  process.exit(2);
}
