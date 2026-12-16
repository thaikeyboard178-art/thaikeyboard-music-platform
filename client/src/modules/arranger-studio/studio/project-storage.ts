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

const indexKey = "thaikeyboard.arranger-studio.projects.v1";
const projectKey = (id: string) => `thaikeyboard.arranger-studio.project.v1.${id}`;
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
}

type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const summaryOf = (project: StudioProject): ProjectSummary => ({
  id: project.id, title: project.title, styleName: project.style.name, styleRevision: project.style.revision, updatedAt: project.updatedAt,
});

export class DeviceProjectStore implements ProjectStore {
  readonly kind = "device" as const;
  constructor(private readonly storage: KeyValue) {}

  private index(): ProjectSummary[] {
    try {
      const value = JSON.parse(this.storage.getItem(indexKey) ?? "[]") as unknown;
      return Array.isArray(value) ? value.filter((item): item is ProjectSummary => typeof item?.id === "string" && typeof item?.title === "string") : [];
    } catch {
      return [];
    }
  }

  private write(index: readonly ProjectSummary[]) {
    this.storage.setItem(indexKey, JSON.stringify(index));
  }

  list(): ProjectSummary[] {
    return this.index().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  }

  load(id: string): StudioProject {
    const text = this.storage.getItem(projectKey(id));
    if (text === null) throw new Error("Không tìm thấy dự án này trên thiết bị.");
    return readProject(JSON.parse(text));
  }

  save(project: StudioProject): ProjectSummary {
    const index = this.index().filter(item => item.id !== project.id);
    if (index.length >= maxProjects) throw new Error(`Thiết bị này đã có ${maxProjects} dự án. Xóa bớt dự án cũ rồi lưu lại.`);
    const stored = storedProject(project);
    const summary = summaryOf(stored);
    try {
      this.storage.setItem(projectKey(project.id), JSON.stringify(stored));
      this.write([...index, summary]);
    } catch (error) {
      throw new Error(`Không lưu được trên thiết bị (bộ nhớ trình duyệt đầy hoặc bị chặn). Dự án CHƯA được lưu. ${(error as Error).message}`);
    }
    return summary;
  }

  remove(id: string): void {
    this.storage.removeItem(projectKey(id));
    this.write(this.index().filter(item => item.id !== id));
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
