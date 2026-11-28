export type Change = { target: string; priority: number; value: unknown };
type Operation = { id: string; time: number; changes: Change[] };
type Register = Change & { operation: Operation };
type StorageAccess = () => Storage;

export const progressChanged = "piano-academy-progress-changed";

function outranks(a: Register, b: Register) {
  return (
    a.priority > b.priority ||
    (a.priority === b.priority &&
      (a.operation.time > b.operation.time ||
        (a.operation.time === b.operation.time &&
          a.operation.id > b.operation.id)))
  );
}

function resolve(operations: readonly Operation[]) {
  const registers = new Map<string, Register>();
  for (const operation of operations) {
    for (const change of operation.changes) {
      const candidate = { ...change, operation };
      const current = registers.get(change.target);
      if (!current || outranks(candidate, current))
        registers.set(change.target, candidate);
    }
  }
  return registers;
}

export function createProgressJournal(
  prefix: string,
  validate: (change: Change) => boolean,
  access: StorageAccess = () => localStorage,
  persistent = true
) {
  const pending = new Map<string, Operation>();
  let lastRead: Operation[] = [];
  let clock = 0;

  function stored(storage: Storage) {
    const operations: Operation[] = [];
    for (const key of Object.keys(storage)) {
      if (!key.startsWith(prefix)) continue;
      const raw = storage.getItem(key);
      try {
        const value = JSON.parse(raw ?? "null") as Operation | null;
        if (
          !value ||
          typeof value.id !== "string" ||
          prefix + value.id !== key ||
          !Number.isSafeInteger(value.time) ||
          value.time < 0 ||
          value.time > 8_640_000_000_000_000 ||
          !Array.isArray(value.changes) ||
          !value.changes.length ||
          !value.changes.every(
            change =>
              change && typeof change.target === "string" && validate(change)
          )
        )
          continue;
        operations.push(value);
      } catch {
        // Leave corrupt or foreign storage entries intact.
      }
    }
    return operations;
  }

  function compact(storage: Storage, durable: Operation[]) {
    const winners = new Set(
      Array.from(resolve(durable).values(), register => register.operation.id)
    );
    for (const operation of durable) {
      // Only durable, immutable winners may supersede an operation. If a second
      // tab prunes one of our winners, its replacement outranks it transitively.
      if (!winners.has(operation.id)) storage.removeItem(prefix + operation.id);
    }
  }

  return {
    read() {
      let available = persistent;
      if (persistent) {
        try {
          lastRead = stored(access());
        } catch {
          available = false;
        }
      }
      return {
        registers: resolve([...lastRead, ...pending.values()]),
        saved: available && pending.size === 0,
      };
    },
    append(changes: Change[]) {
      if (!changes.length) return;
      let storage: Storage | undefined;
      if (persistent) {
        try {
          storage = access();
          lastRead = stored(storage);
        } catch {
          storage = undefined;
        }
      }
      clock = Math.min(
        8_640_000_000_000_000,
        Math.max(Date.now(), clock + 1, ...lastRead.map(op => op.time + 1))
      );
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      const id = Array.from(bytes, value =>
        value.toString(16).padStart(2, "0")
      ).join("");
      pending.set(id, { id, time: clock, changes });
      if (storage) {
        try {
          compact(storage, lastRead);
          for (const operation of pending.values()) {
            storage.setItem(prefix + operation.id, JSON.stringify(operation));
            lastRead.push(operation);
            pending.delete(operation.id);
          }
          lastRead = stored(storage);
          compact(storage, lastRead);
        } catch {
          // Keep failed writes available in this tab and retry on the next edit.
        }
      }
      if (pending.size > 1) {
        const winners = new Set(
          Array.from(
            resolve([...pending.values()]).values(),
            item => item.operation.id
          )
        );
        for (const id of pending.keys())
          if (!winners.has(id)) pending.delete(id);
      }
      window.dispatchEvent(new Event(progressChanged));
    },
  };
}
