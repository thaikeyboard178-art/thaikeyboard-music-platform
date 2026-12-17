/**
 * MT-05V2.R10 · Where audio takes are kept: this browser's IndexedDB, on this device (like the projects, which are in localStorage).
 * A project keeps only the take's description (audio-take.ts); the samples are stored here as 16-bit PCM, keyed by take id.
 * Nothing is sent to a server. Clearing the site's data deletes the takes; the screen says so.
 */
export const takeStorageNotice = "Recordings are kept in this browser on this device (IndexedDB), not on the server. Export Project (File menu) includes them in the project file; export WAV or MP3 to keep the sound.";

const legacyDatabaseName = "thaikeyboard-arranger-takes";
/** R20B · one IndexedDB per account on a shared computer (see localNamespace); without a namespace, the takes saved before R20B. */
export const takeDatabaseName = (namespace?: string) => namespace ? `${legacyDatabaseName}.a.${namespace}` : legacyDatabaseName;
const storeName = "takes";
/** R20B · when each take was written, kept apart from the samples so tidying never has to read audio. */
const metaName = "meta";
const databaseVersion = 2;

export interface TakeStore {
  put(id: string, samples: Float32Array, sampleRate: number): Promise<void>;
  get(id: string): Promise<{ samples: Float32Array; sampleRate: number } | undefined>;
  remove(id: string): Promise<void>;
  /** Ids of every take kept here. */
  keys(): Promise<string[]>;
  /** R20B · When each take was written (ms). A take missing here has an unknown age and is not tidied. */
  savedAt?(): Promise<ReadonlyMap<string, number>>;
  /** R20B · Records `at` as the time of the takes that have no time yet (takes written before R20B). */
  stamp?(ids: readonly string[], at: number): Promise<void>;
}

/** Float [-1, 1] → 16-bit PCM, the same quantisation as the WAV export. */
export function toPcm16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let index = 0; index < samples.length; index++) {
    const value = Math.max(-1, Math.min(1, samples[index]));
    out[index] = Math.round(value < 0 ? value * 32768 : value * 32767);
  }
  return out;
}

export function fromPcm16(pcm: Int16Array): Float32Array {
  const out = new Float32Array(pcm.length);
  for (let index = 0; index < pcm.length; index++) out[index] = pcm[index] / (pcm[index] < 0 ? 32768 : 32767);
  return out;
}

function request<T>(source: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    source.onsuccess = () => resolve(source.result);
    source.onerror = () => reject(source.error ?? new Error("IndexedDB lỗi."));
  });
}

export class DeviceTakeStore implements TakeStore {
  private opened?: Promise<IDBDatabase>;

  constructor(private readonly factory: IDBFactory = indexedDB, private readonly name = legacyDatabaseName, private readonly clock: () => number = Date.now) {}

  private open(): Promise<IDBDatabase> {
    this.opened ??= new Promise((resolve, reject) => {
      const opening = this.factory.open(this.name, databaseVersion);
      opening.onupgradeneeded = () => {
        const database = opening.result;
        // Version 1 (R10) had only the samples; the meta store is added beside them, nothing is moved or deleted.
        if (!database.objectStoreNames.contains(storeName)) database.createObjectStore(storeName);
        if (!database.objectStoreNames.contains(metaName)) database.createObjectStore(metaName);
      };
      opening.onsuccess = () => resolve(opening.result);
      opening.onerror = () => { this.opened = undefined; reject(opening.error ?? new Error("Không mở được kho bản thu.")); };
    });
    return this.opened;
  }

  private async run<T>(mode: IDBTransactionMode, work: (stores: { takes: IDBObjectStore; meta: IDBObjectStore }) => IDBRequest<T>): Promise<T> {
    const database = await this.open();
    const transaction = database.transaction([storeName, metaName], mode);
    const result = request(work({ takes: transaction.objectStore(storeName), meta: transaction.objectStore(metaName) }));
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Không ghi được bản thu."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Không ghi được bản thu (bộ nhớ trình duyệt có thể đã đầy)."));
    });
    return result;
  }

  async put(id: string, samples: Float32Array, sampleRate: number): Promise<void> {
    const pcm = toPcm16(samples);
    const at = this.clock();
    await this.run("readwrite", ({ takes, meta }) => { meta.put(at, id); return takes.put({ sampleRate, pcm: pcm.buffer }, id); });
  }

  async get(id: string): Promise<{ samples: Float32Array; sampleRate: number } | undefined> {
    const value = await this.run("readonly", ({ takes }) => takes.get(id)) as { sampleRate: number; pcm: ArrayBuffer } | undefined;
    return value ? { samples: fromPcm16(new Int16Array(value.pcm)), sampleRate: value.sampleRate } : undefined;
  }

  async remove(id: string): Promise<void> {
    await this.run("readwrite", ({ takes, meta }) => { meta.delete(id); return takes.delete(id); });
  }

  async keys(): Promise<string[]> {
    return (await this.run("readonly", ({ takes }) => takes.getAllKeys())).map(String);
  }

  async savedAt(): Promise<ReadonlyMap<string, number>> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const out = new Map<string, number>();
      const cursor = database.transaction(metaName, "readonly").objectStore(metaName).openCursor();
      cursor.onsuccess = () => {
        const at = cursor.result;
        if (!at) { resolve(out); return; }
        if (typeof at.value === "number") out.set(String(at.key), at.value);
        at.continue();
      };
      cursor.onerror = () => reject(cursor.error ?? new Error("Không đọc được kho bản thu."));
    });
  }

  async stamp(ids: readonly string[], at: number): Promise<void> {
    if (!ids.length) return;
    await this.run("readwrite", ({ meta }) => { let last!: IDBRequest; for (const id of ids) last = meta.put(at, id); return last; }).catch(() => undefined);
  }
}

/** A store in memory, for tests and for browsers without IndexedDB (the take then lasts only until the page is closed). */
export class MemoryTakeStore implements TakeStore {
  private readonly takes = new Map<string, { samples: Float32Array; sampleRate: number }>();
  private readonly times = new Map<string, number>();
  constructor(private readonly clock: () => number = Date.now) {}
  async put(id: string, samples: Float32Array, sampleRate: number) { this.takes.set(id, { samples: fromPcm16(toPcm16(samples)), sampleRate }); this.times.set(id, this.clock()); }
  async get(id: string) { return this.takes.get(id); }
  async remove(id: string) { this.takes.delete(id); this.times.delete(id); }
  async keys() { return [...this.takes.keys()]; }
  async savedAt() { return new Map(this.times); }
  async stamp(ids: readonly string[], at: number) { for (const id of ids) if (!this.times.has(id)) this.times.set(id, at); }
}

/** R20B · A take younger than this is never tidied: it may belong to a project another tab has not saved yet. */
export const takeGraceMs = 24 * 60 * 60 * 1000;

/**
 * Deletes the takes no saved project refers to, except `keep` (the take of the project on screen, saved or not). A take shared by a
 * project and its copy ("Lưu bản sao") stays while either refers to it.
 * R20B · With `options`, a take written less than `graceMs` ago, or whose time is unknown, is kept; an unknown time is recorded now
 * so the take can be tidied after the grace period. The caller must not call this at all when a saved project could not be read.
 */
export async function collectTakes(store: TakeStore, referenced: Iterable<string>, keep: Iterable<string>, options?: { now: number; graceMs: number }): Promise<string[]> {
  const wanted = new Set([...referenced, ...keep]);
  const times = options && store.savedAt ? await store.savedAt() : undefined;
  const unknown: string[] = [];
  const removed: string[] = [];
  for (const id of await store.keys()) {
    if (wanted.has(id)) continue;
    if (options) {
      const at = times?.get(id);
      if (at === undefined) { unknown.push(id); continue; }
      if (options.now - at < options.graceMs) continue;
    }
    await store.remove(id);
    removed.push(id);
  }
  if (options && unknown.length) await store.stamp?.(unknown, options.now);
  return removed;
}
