import { checkPcmSize } from "./live-mode";
/**
 * MT-05V2.R07 · Where a student's projects are kept.
 *
 * The platform has no server-side project storage yet, and R07 does not extend the shared database. Projects are therefore kept
 * IN THIS BROWSER on this device (localStorage), and the screen says so. A project can also be written to a file and opened from
 * a file, which is how a student moves it to another device. Nothing here talks to a server.
 */
import { projectFormat, readProject, storedProject, type StudioProject } from "./project";
import { fromPcm16, toPcm16, type TakeStore } from "./take-storage";
import { newTrackId, usedAssets } from "./tracks";

export const storageNotice = "Dự án được lưu trong trình duyệt trên thiết bị này — chưa lưu lên máy chủ. Dùng “Xuất tệp dự án” để mang sang máy khác.";

/**
 * R20B · One classroom computer is shared by several accounts. Each account keeps its projects under its own key prefix; the keys of
 * projects saved before R20B (no namespace) stay where they are and are offered as "not linked to an account". This separates data
 * inside the app; it is not a security boundary against someone who opens the browser's developer tools on the same computer.
 */
export function localNamespace(account: string): string {
  // FNV-1a 64-bit: stable and short, and the key does not spell out the account. Not a security hash.
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(account)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return hash.toString(16).padStart(16, "0");
}

export function projectStorageKeys(namespace?: string) {
  const base = namespace ? `thaikeyboard.arranger-studio.a.${namespace}.` : "thaikeyboard.arranger-studio.";
  const prefix = `${base}project.v1.`;
  return { index: `${base}projects.v1`, prefix, project: (id: string) => `${prefix}${id}` } as const;
}
export const maxProjects = 200;

export interface ProjectSummary {
  readonly id: string;
  readonly title: string;
  readonly styleName: string;
  readonly styleRevision: number;
  readonly updatedAt: string;
}

export interface ProjectStore {
  /** Device storage. `kind` lets the screen word the save state honestly. */
  readonly kind: "device";
  list(): ProjectSummary[];
  load(id: string): StudioProject;
  save(project: StudioProject): ProjectSummary;
  remove(id: string): void;
  /**
   * R20B · The audio every saved project refers to. `complete` is false when a saved project could not be read: its audio is then
   * unknown, so nothing may be tidied away. Optional for stores that keep no audio.
   */
  referencedAssets?(): { ids: Set<string>; complete: boolean };
}

/** `key`/`length` let the store find projects the list lost (a corrupt list, another tab's save). Without them the list is trusted. */
type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem"> & Partial<Pick<Storage, "key" | "length">>;

const notSaved = (error: unknown) => new Error(`Không lưu được trên thiết bị (bộ nhớ trình duyệt đầy hoặc bị chặn). Dự án CHƯA được lưu. ${(error as Error).message}`);

const summaryOf = (project: StudioProject): ProjectSummary => ({
  id: project.id, title: project.title, styleName: project.style.name, styleRevision: project.style.revision, updatedAt: project.updatedAt,
});

export class DeviceProjectStore implements ProjectStore {
  readonly kind = "device" as const;
  private readonly keys: ReturnType<typeof projectStorageKeys>;
  /** `namespace` from localNamespace(account). Without one: the projects saved before R20B. */
  constructor(private readonly storage: KeyValue, namespace?: string) {
    this.keys = projectStorageKeys(namespace);
  }

  /** The stored list, or undefined when it exists but cannot be read. */
  private index(): ProjectSummary[] | undefined {
    const text = this.storage.getItem(this.keys.index);
    if (text === null) return [];
    try {
      const value = JSON.parse(text) as unknown;
      if (!Array.isArray(value)) return undefined;
      return value.filter((item): item is ProjectSummary => typeof item?.id === "string" && typeof item?.title === "string");
    } catch {
      return undefined;
    }
  }

  /** Ids of every project actually stored under this prefix, or undefined when the storage cannot be enumerated. */
  private storedIds(): string[] | undefined {
    const { storage } = this;
    if (typeof storage.key !== "function" || typeof storage.length !== "number") return undefined;
    const ids: string[] = [];
    for (let at = 0; at < storage.length; at++) {
      const key = storage.key(at);
      if (key?.startsWith(this.keys.prefix)) ids.push(key.slice(this.keys.prefix.length));
    }
    return ids;
  }

  private summaryFromContent(id: string): ProjectSummary | undefined {
    try { return summaryOf(this.load(id)); } catch { return undefined; }
  }

  /**
   * R20B · The list is a cache of what is stored. It is checked against the stored projects: an entry without content is dropped,
   * content without an entry (a corrupt list, another tab's save) is added back. Unreadable content is left out of the list but never deleted.
   */
  private reconciled(): ProjectSummary[] {
    const index = this.index();
    const ids = this.storedIds();
    if (!ids) return index ?? [];
    const present = new Set(ids);
    const byId = new Map((index ?? []).filter(item => present.has(item.id)).map(item => [item.id, item] as const));
    for (const id of ids) if (!byId.has(id)) { const summary = this.summaryFromContent(id); if (summary) byId.set(id, summary); }
    return [...byId.values()];
  }

  private write(index: readonly ProjectSummary[]) {
    this.storage.setItem(this.keys.index, JSON.stringify(index));
  }

  list(): ProjectSummary[] {
    return this.reconciled().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  }

  load(id: string): StudioProject {
    const text = this.storage.getItem(this.keys.project(id));
    if (text === null) throw new Error("Không tìm thấy dự án này trên thiết bị.");
    return readProject(JSON.parse(text));
  }

  /**
   * Writes the project, then the list. If the list cannot be written, the previous content is put back so "not saved" stays true.
   * Only if even that fails does the error say the content changed (the list then repairs itself from the content).
   */
  save(project: StudioProject): ProjectSummary {
    const others = this.reconciled().filter(item => item.id !== project.id);
    if (others.length >= maxProjects) throw new Error(`Thiết bị này đã có ${maxProjects} dự án. Xóa bớt dự án cũ rồi lưu lại.`);
    const stored = storedProject(project);
    const summary = summaryOf(stored);
    const key = this.keys.project(project.id);
    const previous = this.storage.getItem(key);
    try {
      this.storage.setItem(key, JSON.stringify(stored));
    } catch (error) {
      throw notSaved(error);
    }
    try {
      this.write([...others, summary]);
    } catch (error) {
      let restored = false;
      try {
        if (previous === null) this.storage.removeItem(key); else this.storage.setItem(key, previous);
        restored = true;
      } catch { /* reported below */ }
      if (restored) throw notSaved(error);
      throw new Error(`Nội dung dự án đã được ghi trên thiết bị nhưng danh sách dự án chưa cập nhật được (bộ nhớ trình duyệt đầy). Danh sách sẽ tự sửa khi mở lại. Hãy xuất tệp dự án để giữ an toàn. ${(error as Error).message}`);
    }
    return summary;
  }

  remove(id: string): void {
    this.storage.removeItem(this.keys.project(id));
    this.write(this.reconciled().filter(item => item.id !== id));
  }

  referencedAssets(): { ids: Set<string>; complete: boolean } {
    const ids = new Set<string>();
    const stored = this.storedIds();
    const index = this.index();
    let complete = index !== undefined || stored !== undefined;
    const all = new Set([...(stored ?? []), ...(index ?? []).map(item => item.id)]);
    for (const id of all) {
      const text = this.storage.getItem(this.keys.project(id));
      if (text === null) continue; // listed but deleted: nothing to keep
      try { for (const asset of usedAssets(readProject(JSON.parse(text)).clips)) ids.add(asset); } catch { complete = false; }
    }
    return { ids, complete };
  }
}

/** The text of a project file. Solo is never written. */
export function projectFileText(project: StudioProject): string {
  return `${JSON.stringify(storedProject(project), null, 2)}\n`;
}

export function projectFileName(project: StudioProject): string {
  const base = project.title.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "du-an";
  return `${base}.tkarranger.json`;
}

/** A project opened from a file becomes a NEW project on this device (new id), so it never overwrites one already here. */
export function readProjectFile(text: string, newId: string, now: string): StudioProject {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("Tệp không đọc được (không phải JSON).");
  }
  if (typeof value !== "object" || value === null || (value as { format?: unknown }).format !== projectFormat) {
    throw new Error("Đây không phải tệp dự án Arranger Studio.");
  }
  return { ...readProject(value), id: newId, updatedAt: now };
}

// ---- project files that carry their audio (R18) -----------------------------------------------------------------------------

/** The audio of a project file: 16-bit PCM as base64, by asset id. A file made here opens on any device with all of its audio. */
export interface FileAsset { readonly sampleRate: number; readonly pcm16: string }

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

export function base64ToBytes(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let at = 0; at < binary.length; at++) bytes[at] = binary.charCodeAt(at);
  return bytes;
}

/** A project file with every audio clip's samples inside. An asset missing from this device is listed in `missing`, never skipped silently. */
export async function projectFileWithAssets(project: StudioProject, takes: Pick<TakeStore, "get"> | undefined): Promise<{ text: string; missing: string[]; assets: number }> {
  const assets: Record<string, FileAsset> = {};
  const missing: string[] = [];
  for (const id of usedAssets(project.clips)) {
    const found = takes ? await takes.get(id).catch(() => undefined) : undefined;
    if (!found) { missing.push(id); continue; }
    const pcm = toPcm16(found.samples);
    assets[id] = { sampleRate: found.sampleRate, pcm16: bytesToBase64(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)) };
  }
  const body = { ...storedProject(project), assets };
  return { text: `${JSON.stringify(body)}\n`, missing, assets: Object.keys(assets).length };
}

/** Opens a project file (version 1 or 2) and puts its audio back into this device's take store. Returns the project and any audio the file lacked. */
export async function readProjectFileWithAssets(text: string, newId: string, now: string, takes: Pick<TakeStore, "put" | "get"> | undefined): Promise<{ project: StudioProject; missing: string[] }> {
  const project = readProjectFile(text, newId, now);
  const remap = new Map<string,string>();
  const raw = (JSON.parse(text) as { assets?: Record<string, FileAsset> }).assets ?? {};
  checkPcmSize(raw);
  const missing: string[] = [];
  for (const id of usedAssets(project.clips)) {
    const asset = raw[id];
    if (asset && typeof asset.pcm16 === "string" && Number.isSafeInteger(asset.sampleRate)) {
      const bytes = base64ToBytes(asset.pcm16);
      const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
      if (takes) {
        // A file from another session can reuse an id held by a saved project or Undo.
        const target = await takes.get(id) ? newTrackId("take") : id;
        await takes.put(target, fromPcm16(pcm), asset.sampleRate);
        if (target !== id) remap.set(id,target);
      }
    } else if (!takes || !(await takes.get(id).catch(() => undefined))) {
      missing.push(id);
    }
  }
  const clips = project.clips.map(c => c.kind === "audio" && remap.has(c.assetId) ? {...c,assetId:remap.get(c.assetId)!} : c);
  return { project:{...project,clips}, missing };
}
