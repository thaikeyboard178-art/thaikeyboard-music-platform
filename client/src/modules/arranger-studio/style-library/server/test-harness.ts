import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { testLibrary } from "../test-support";
import { D1StyleStore, type D1StoreOptions } from "./d1-store";
import { TestD1 } from "./test-d1";

const root = fileURLToPath(new URL("../../../../../..", import.meta.url));
export const migrationsFolder = join(root, "drizzle");

/** A fresh in-process database with every real migration applied, and a store over it with a controllable clock. */
export function createTestStore(options: Partial<D1StoreOptions> = {}) {
  const db = new TestD1();
  db.migrate(migrationsFolder);
  let tick = Date.UTC(2026, 0, 1);
  const clock = { advance: (ms = 1000) => { tick += ms; } };
  const store = new D1StyleStore(db, testLibrary, { now: () => (tick += 1000), ...options });
  return { db, store, clock };
}

