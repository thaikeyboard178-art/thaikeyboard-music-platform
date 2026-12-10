import { IndexedDbBackend } from "../style-library/backends";
import { StyleCatalog } from "../style-library/catalog";
import { coreSoundLibraryView } from "../style-library/sound-view";
import type { Actor } from "../style-library/model";
import { labSoundPack } from "../style-import-lab/sound-pack";

/** Production will replace this with an authenticated administrator. The prototype has no accounts. */
export const testAdmin: Actor = { id: "admin-thu-nghiem", name: "Quản trị thử nghiệm" };

/** The local test store. Nothing here reaches a server. */
export function createTestCatalog(): StyleCatalog {
  return new StyleCatalog(new IndexedDbBackend(), coreSoundLibraryView(labSoundPack));
}

export const environmentNotice = "KHO THỬ NGHIỆM CỤC BỘ — dữ liệu chỉ nằm trong trình duyệt này (IndexedDB), chưa lưu lên server và chưa dùng cho người dùng thật.";

export function describeError(error: unknown): { message: string; issues: readonly string[] } {
  if (error && typeof error === "object" && "issues" in error) {
    const { message, issues } = error as { message: string; issues: readonly string[] };
    return { message, issues };
  }
  return { message: error instanceof Error ? error.message : "Thao tác không thành công.", issues: [] };
}
