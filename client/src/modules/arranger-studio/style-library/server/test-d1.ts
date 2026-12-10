import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { D1Like, D1Statement } from "./d1";

// Vite 5 does not know the prefix-only builtin `node:sqlite`, so it is loaded through Node itself.
const { DatabaseSync: Database } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");

/**
 * A D1 stand-in for fast in-process tests, built on SQLite itself (node:sqlite). It applies the same SQL the real D1 runs and
 * emulates the documented limits that matter to the Style Library, so a store that works here does not depend on a laxer database:
 *  - a string or BLOB larger than 2,000,000 bytes is rejected;
 *  - a statement with more than 100 bound parameters or more than 100,000 bytes of SQL is rejected;
 *  - a batch is one transaction that rolls back completely when any statement fails;
 *  - foreign keys are enforced.
 * It is a test double. The same SQL and the built Worker are also exercised on real workerd D1 by tools/check-style-server.mjs and tools/check-style-recovery.mjs (Miniflare).
 */
export const testD1Limits = { maxValueBytes: 2_000_000, maxSqlBytes: 100_000, maxBoundParameters: 100 } as const;

const byteLength = (value: unknown) => typeof value === "string" ? new TextEncoder().encode(value).length : value instanceof Uint8Array ? value.length : 0;

function check(sql: string, values: readonly unknown[]) {
  if (new TextEncoder().encode(sql).length > testD1Limits.maxSqlBytes) throw new Error("D1_ERROR: statement too long: SQLITE_TOOBIG");
  if (values.length > testD1Limits.maxBoundParameters) throw new Error("D1_ERROR: too many SQL variables: SQLITE_ERROR");
  for (const value of values) {
    if (value === undefined) throw new Error("D1_TYPE_ERROR: Type 'undefined' not supported for value 'undefined'");
    if (byteLength(value) > testD1Limits.maxValueBytes) throw new Error("D1_ERROR: string or blob too big: SQLITE_TOOBIG");
  }
}

const wrap = (reason: unknown) => new Error(`D1_ERROR: ${reason instanceof Error ? reason.message : String(reason)}: SQLITE_CONSTRAINT`);

class TestStatement implements D1Statement {
  constructor(readonly owner: TestD1, readonly sql: string, readonly values: readonly unknown[]) {}
  bind(...values: unknown[]): D1Statement { return new TestStatement(this.owner, this.sql, values); }
  execute(): { results: Record<string, unknown>[] } {
    check(this.sql, this.values);
    this.owner.queries++;
    const statement = this.owner.sqlite.prepare(this.sql);
    const values = this.values as SQLInputValue[];
    // `all` serves SELECT and write statements alike; a write simply returns no rows.
    return { results: statement.all(...values) as Record<string, unknown>[] };
  }
  async first<T>(): Promise<T | null> { try { return (this.execute().results[0] as T | undefined) ?? null; } catch (reason) { throw wrap(reason); } }
  async all<T>(): Promise<{ results: T[] }> { try { return this.execute() as { results: T[] }; } catch (reason) { throw wrap(reason); } }
  async run(): Promise<unknown> { try { this.execute(); return { success: true }; } catch (reason) { throw wrap(reason); } }
}

export class TestD1 implements D1Like {
  readonly sqlite: DatabaseSync;
  /** Statements executed since the last reset. A Worker invocation may run at most 1,000 (Paid) or 50 (Free). */
  queries = 0;
  /** Test hook, runs once just before the next batch starts: places a competing write exactly between a read and its write. */
  beforeNextBatch?: () => Promise<void>;

  constructor(location = ":memory:") {
    this.sqlite = new Database(location);
    this.sqlite.exec("PRAGMA foreign_keys = ON");
  }

  prepare(query: string): D1Statement { return new TestStatement(this, query, []); }

  async batch(statements: D1Statement[]): Promise<{ results?: unknown[] }[]> {
    const hook = this.beforeNextBatch;
    this.beforeNextBatch = undefined;
    if (hook) await hook();
    this.sqlite.exec("BEGIN");
    try {
      const results = statements.map(statement => (statement as TestStatement).execute());
      this.sqlite.exec("COMMIT");
      return results;
    } catch (reason) {
      this.sqlite.exec("ROLLBACK");
      throw wrap(reason);
    }
  }

  /** Applies drizzle migrations the way drizzle's D1 migrator does: split on the statement breakpoint, run in order. */
  migrate(folder: string) {
    for (const file of readdirSync(folder).filter(name => /^\d{4}_.*\.sql$/.test(name)).sort()) {
      for (const statement of readFileSync(join(folder, file), "utf8").split("--> statement-breakpoint")) if (statement.trim()) this.sqlite.exec(statement);
    }
  }

  close() { this.sqlite.close(); }
}
