import { CatalogError, emptyCatalog, type CatalogState } from "./model";

/** Where a catalog snapshot lives. Writes carry the version they were based on, so a stale writer is rejected. */
export interface CatalogBackend {
  readonly label: string;
  load(): Promise<CatalogState>;
  save(next: CatalogState, expectedVersion: number): Promise<void>;
  reset(): Promise<void>;
}

const clone = <T>(value: T): T => structuredClone(value);
const stale = () => new CatalogError("conflict", "Kho Style đã được cập nhật ở nơi khác. Tải lại rồi thử lại.");

/** For unit tests. It clones on both sides, as storage does, so shared references cannot hide a mutation bug. */
export class MemoryBackend implements CatalogBackend {
  readonly label = "Bộ nhớ tạm";
  private state: CatalogState = emptyCatalog;

  async load(): Promise<CatalogState> { return clone(this.state); }

  async save(next: CatalogState, expectedVersion: number): Promise<void> {
    if (this.state.version !== expectedVersion) throw stale();
    this.state = clone(next);
  }

  async reset(): Promise<void> { this.state = emptyCatalog; }
}

const databaseName = "thaikeyboard-arranger-style-library-test-store";
const objectStore = "catalog";
const snapshotKey = "snapshot";

function request<T>(source: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    source.onsuccess = () => resolve(source.result);
    source.onerror = () => reject(source.error ?? new Error("IndexedDB lỗi."));
  });
}

/**
 * A test store inside this browser profile. It is not a server: clearing site data deletes it,
 * and other devices never see it. The interface says so.
 */
export class IndexedDbBackend implements CatalogBackend {
  readonly label = "IndexedDB của trình duyệt này";
  private opened?: Promise<IDBDatabase>;

  constructor(private readonly name = databaseName) {}

  private open(): Promise<IDBDatabase> {
    this.opened ??= new Promise((resolve, reject) => {
      const opening = indexedDB.open(this.name, 1);
      opening.onupgradeneeded = () => { opening.result.createObjectStore(objectStore); };
      opening.onsuccess = () => resolve(opening.result);
      opening.onerror = () => reject(opening.error ?? new Error("Không mở được IndexedDB."));
      opening.onblocked = () => reject(new Error("IndexedDB đang bị chặn bởi một tab khác."));
    });
    return this.opened;
  }

  async load(): Promise<CatalogState> {
    const database = await this.open();
    const stored = await request(database.transaction(objectStore, "readonly").objectStore(objectStore).get(snapshotKey)) as CatalogState | undefined;
    return stored ?? emptyCatalog;
  }

  async save(next: CatalogState, expectedVersion: number): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(objectStore, "readwrite");
    const store = transaction.objectStore(objectStore);
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Không ghi được IndexedDB."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Giao dịch IndexedDB bị hủy."));
    });
    // Compare and write inside one transaction: two tabs cannot both pass the version check.
    const current = await request(store.get(snapshotKey)) as CatalogState | undefined;
    if ((current?.version ?? 0) !== expectedVersion) {
      transaction.abort();
      await done.catch(() => undefined);
      throw stale();
    }
    store.put(next, snapshotKey);
    await done;
  }

  async reset(): Promise<void> {
    const database = await this.open();
    database.close();
    this.opened = undefined;
    await new Promise<void>((resolve, reject) => {
      const deleting = indexedDB.deleteDatabase(this.name);
      deleting.onsuccess = () => resolve();
      deleting.onerror = () => reject(deleting.error ?? new Error("Không xóa được kho thử nghiệm."));
      deleting.onblocked = () => reject(new Error("Đóng các tab khác đang dùng kho thử nghiệm rồi thử lại."));
    });
  }
}
