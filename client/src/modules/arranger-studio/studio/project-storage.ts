/**
 * MT-05V2.R07 · Where a student's projects are kept.
 *
 * The platform has no server-side project storage yet, and R07 does not extend the shared database. Projects are therefore kept
 * IN THIS BROWSER on this device (localStorage), and the screen says so. A project can also be written to a file and opened from
 * a file, which is how a student moves it to another device. Nothing here talks to a server.
 */
import { projectFormat, readProject, storedProject, type StudioProject } from "./project";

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
