import { IndexedDbBackend } from "../style-library/backends";
import { StyleCatalog } from "../style-library/catalog";
import { HttpCatalogStore } from "../style-library/http-store";
import { coreSoundLibraryView } from "../style-library/sound-view";
import type { Actor } from "../style-library/model";
import type { StoreEnvironment, StyleCatalogStore } from "../style-library/store";
import { labSoundPack } from "../style-import-lab/sound-pack";

/**
 * Used only by the LOCAL test store, which has no accounts. The server store ignores the actor: it takes the signed-in account
 * from the platform session.
 */
export const testAdmin: Actor = { id: "admin-thu-nghiem", name: "Quản trị thử nghiệm" };

export type CatalogHandle = StyleCatalogStore & { reset?: () => Promise<void>; whoAmI?: HttpCatalogStore["whoAmI"]; backup?: HttpCatalogStore["backup"] };

/** The local test store. Nothing here reaches a server. */
export function createTestCatalog(): StyleCatalog {
  return new StyleCatalog(new IndexedDbBackend(), coreSoundLibraryView(labSoundPack));
}

/** Backend selection is explicit: `?library=server` uses the Worker + D1 store, anything else the local test store. There is no automatic fallback. */
export function librarySelection(search: string = typeof window === "undefined" ? "" : window.location.search): "server" | "local" {
  return new URLSearchParams(search).get("library") === "server" ? "server" : "local";
}

/**
 * `library` is the caller's explicit choice. The Admin Dashboard passes "server": the Style Manager there always uses the Worker + D1
 * library, never needs `?library=server`, and never falls back to the local test store. Without it (the Lab) the URL decides.
 */
export function createCatalog(search?: string, library?: "server" | "local"): CatalogHandle {
  return (library ?? librarySelection(search)) === "server" ? new HttpCatalogStore() : createTestCatalog();
}

export const environmentNotice = "KHO THỬ NGHIỆM CỤC BỘ — dữ liệu chỉ nằm trong trình duyệt này (IndexedDB), chưa lưu lên server và chưa dùng cho người dùng thật.";
export const serverNotice = "KHO TRÊN MÁY CHỦ (môi trường thử nghiệm) — Style được lưu vào Worker + D1 và dùng chung giữa các trình duyệt. Chỉ tài khoản quản trị được lưu, xuất bản, gỡ hay thu hồi.";

export const noticeFor = (environment: StoreEnvironment) => environment.savesToServer ? serverNotice : environmentNotice;

export function describeError(error: unknown): { message: string; issues: readonly string[]; code?: string } {
  if (error && typeof error === "object" && "issues" in error) {
    const { message, issues, code } = error as { message: string; issues: readonly string[]; code?: string };
    return { message, issues, ...(code ? { code } : {}) };
  }
  return { message: error instanceof Error ? error.message : "Thao tác không thành công.", issues: [] };
}

/** What the person at the keyboard needs to know about a refused or failed write. */
export type SaveState = "idle" | "saving" | "saved" | "conflict" | "offline" | "denied" | "failed";

export function saveStateOf(error: unknown): SaveState {
  const code = (error as { code?: string } | undefined)?.code;
  if (code === "conflict" || code === "precondition" || code === "immutable") return "conflict";
  if (code === "unavailable") return "offline";
  if (code === "unauthenticated" || code === "forbidden") return "denied";
  return "failed";
}

export const saveStateText = (state: SaveState, environment: StoreEnvironment): string => {
  const where = environment.savesToServer ? "server" : "kho thử nghiệm cục bộ (CHƯA lên server)";
  switch (state) {
    case "saving": return `Đang lưu lên ${where}…`;
    case "saved": return environment.savesToServer ? "Đã lưu lên server — máy chủ đã xác nhận." : "Đã lưu vào kho thử nghiệm cục bộ — chưa lên server.";
    case "conflict": return "Xung đột dữ liệu — Style đã được thay đổi ở nơi khác. Hãy mở lại dữ liệu mới rồi sửa lại.";
    case "offline": return "Lỗi kết nối — dữ liệu CHƯA được lưu.";
    case "denied": return "Không có quyền thực hiện thao tác này.";
    case "failed": return "Không lưu được — xem lý do bên dưới.";
    default: return "";
  }
};
