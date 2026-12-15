/**
 * MT-05V2.R10 · Where audio takes are kept: this browser's IndexedDB, on this device (like the projects, which are in localStorage).
 * A project keeps only the take's description (audio-take.ts); the samples are stored here as 16-bit PCM, keyed by take id.
 * Nothing is sent to a server. Clearing the site's data deletes the takes; the screen says so.
 */
export const takeStorageNotice = "Recordings are kept in this browser on this device (IndexedDB), not on the server. Export Project (File menu) includes them in the project file; export WAV or MP3 to keep the sound.";

const databaseName = "thaikeyboard-arranger-takes";
const storeName = "takes";

export interface TakeStore {
  put(id: string, samples: Float32Array, sampleRate: number): Promise<void>;
  get(id: string): Promise<{ samples: Float32Array; sampleRate: number } | undefined>;
  remove(id: string): Promise<void>;
  /** Ids of every take kept here. */
  keys(): Promise<string[]>;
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

  constructor(private readonly factory: IDBFactory = indexedDB, private readonly name = databaseName) {}

  private open(): Promise<IDBDatabase> {
    this.opened ??= new Promise((resolve, reject) => {
      const opening = this.factory.open(this.name, 1);
      opening.onupgradeneeded = () => { opening.result.createObjectStore(storeName); };
      opening.onsuccess = () => resolve(opening.result);
      opening.onerror = () => { this.opened = undefined; reject(opening.error ?? new Error("Không mở được kho bản thu.")); };
    });
    return this.opened;
  }

  private async run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const database = await this.open();
    const transaction = database.transaction(storeName, mode);
    const result = request(work(transaction.objectStore(storeName)));
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Không ghi được bản thu."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Không ghi được bản thu (bộ nhớ trình duyệt có thể đã đầy)."));
    });
    return result;
  }

  async put(id: string, samples: Float32Array, sampleRate: number): Promise<void> {
    const pcm = toPcm16(samples);
    await this.run("readwrite", store => store.put({ sampleRate, pcm: pcm.buffer }, id));
  }

  async get(id: string): Promise<{ samples: Float32Array; sampleRate: number } | undefined> {
    const value = await this.run("readonly", store => store.get(id)) as { sampleRate: number; pcm: ArrayBuffer } | undefined;
    return value ? { samples: fromPcm16(new Int16Array(value.pcm)), sampleRate: value.sampleRate } : undefined;
  }

  async remove(id: string): Promise<void> {
    await this.run("readwrite", store => store.delete(id));
  }

  async keys(): Promise<string[]> {
    return (await this.run("readonly", store => store.getAllKeys())).map(String);
  }
}

/** A store in memory, for tests and for browsers without IndexedDB (the take then lasts only until the page is closed). */
export class MemoryTakeStore implements TakeStore {
  private readonly takes = new Map<string, { samples: Float32Array; sampleRate: number }>();
  async put(id: string, samples: Float32Array, sampleRate: number) { this.takes.set(id, { samples: fromPcm16(toPcm16(samples)), sampleRate }); }
  async get(id: string) { return this.takes.get(id); }
  async remove(id: string) { this.takes.delete(id); }
  async keys() { return [...this.takes.keys()]; }
}

/**
 * Deletes the takes no saved project refers to, except `keep` (the take of the project on screen, saved or not). A take shared by a
 * project and its copy ("Lưu bản sao") stays while either refers to it.
 */
export async function collectTakes(store: TakeStore, referenced: Iterable<string>, keep: Iterable<string>): Promise<string[]> {
  const wanted = new Set([...referenced, ...keep]);
  const removed: string[] = [];
  for (const id of await store.keys()) {
    if (wanted.has(id)) continue;
    await store.remove(id);
    removed.push(id);
  }
  return removed;
}
