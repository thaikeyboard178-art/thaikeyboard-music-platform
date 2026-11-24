import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import type { DatabaseSync as SqliteDatabase } from "node:sqlite";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");

export function testBindings(migrations = fileURLToPath(new URL("../drizzle/", import.meta.url))) {
  const sqlite: SqliteDatabase = new DatabaseSync(":memory:");

  sqlite.exec("PRAGMA foreign_keys=ON");
  for (const file of readdirSync(migrations)
    .filter(f => f.endsWith(".sql"))
    .sort()) {
    sqlite.exec(readFileSync(join(migrations, file), "utf8"));
  }

  function prepare(sql: string) {
    const statement = sqlite.prepare(sql);
    return {
      bind(...params: (string | number | null)[]) {
        return {
          async first() {
            return statement.get(...params);
          },
          async run() {
            return { meta: { changes: statement.run(...params).changes } };
          },
          async all() {
            if (statement.columns().length)
              return {
                results: statement.all(...params),
                meta: { changes: 0 },
              };
            return {
              results: [],
              meta: { changes: statement.run(...params).changes },
            };
          },
        };
      },
    };
  }
  let previousBatch: Promise<unknown> = Promise.resolve();
  const env = {
    DB: {
      prepare,
      batch(queries: { all: () => Promise<unknown> }[]) {
        const execute = async () => {
          sqlite.exec("BEGIN");
          try {
            const results = [];
            for (const query of queries) results.push(await query.all());
            sqlite.exec("COMMIT");
            return results;
          } catch (error) {
            sqlite.exec("ROLLBACK");
            throw error;
          }
        };
        const result = previousBatch.then(execute);
        previousBatch = result.catch(() => undefined);
        return result;
      },
    },
  };
  return { sqlite, env };
}
