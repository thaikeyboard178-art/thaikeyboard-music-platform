import type { Ref } from "../model";
import { describePlaybackRegister, type PackForImport } from "../sff-style";
import { validateStyle } from "../style";
import { compileDocumentSection, describeSections, meterLabel } from "./document";
import { canonicalJson, styleDocumentSchemaVersion, toPlaybackDocument, type StyleCategory, type StyleDocument } from "./model";
import { rangePolicy } from "./rules";

export interface Issue {
  readonly severity: "error" | "warning";
  readonly code: string;
  readonly message: string;
}

export interface InstrumentEntry {
  readonly id: string;
  readonly revision: string;
}

/** What the publish gate needs to know about the Sound Library. The Style Library never owns samples. */
export interface SoundLibraryView {
  readonly ref: Ref;
  readonly pack: PackForImport;
  readonly instruments: readonly InstrumentEntry[];
}

/**
 * Largest canonical document a revision may hold, on every store. Decided from measurement (R04): about 600 bytes per note and a 40–50×
 * gzip ratio, so 4 MiB (roughly 7,000 notes per Style) compresses to ~100 KB, far below the 2 MB row limit of D1. The cost that
 * grows with size is the CPU of validating and hashing a document on the server, not storage.
 */
export const maxDocumentBytes = 4 * 1024 * 1024;
/** Above this, validation and publishing take noticeably longer on the server (about 50 ms per 1.2 MB measured). */
export const productionRowAdvisoryBytes = 1_500_000;
const tempoRange = [30, 300] as const;

const error = (code: string, message: string): Issue => ({ severity: "error", code, message });
const warning = (code: string, message: string): Issue => ({ severity: "warning", code, message });

export function documentBytes(document: StyleDocument): number {
  return new TextEncoder().encode(canonicalJson(document)).length;
}

/** Checks that must hold for any stored revision, including drafts. */
export function validateDraft(document: StyleDocument, categoryId: string, categories: readonly StyleCategory[]): Issue[] {
  const issues: Issue[] = [];
  if (document.schemaVersion !== styleDocumentSchemaVersion) return [error("schema", `Phiên bản tài liệu ${String(document.schemaVersion)} chưa được hỗ trợ.`)];
  const { meta } = document;
  if (!meta.name.trim()) issues.push(error("name", "Nhập tên Style."));
  else if (meta.name.trim().length > 80) issues.push(error("name", "Tên Style tối đa 80 ký tự."));
  const category = categories.find(item => item.id === categoryId);
  if (!category) issues.push(error("category", "Chọn danh mục có trong thư viện."));
  else if (category.archived) issues.push(error("category", `Danh mục “${category.name}” đã lưu trữ.`));
  if (!Number.isFinite(meta.defaultTempoBpm) || meta.defaultTempoBpm < tempoRange[0] || meta.defaultTempoBpm > tempoRange[1]) {
    issues.push(error("tempo", `Tempo mặc định cần nằm trong ${tempoRange[0]}–${tempoRange[1]} BPM.`));
  }
  if (meta.tags.length > 12 || meta.tags.some(tag => !tag.trim() || tag.length > 24)) issues.push(error("tags", "Tối đa 12 tag, mỗi tag 1–24 ký tự."));
  if (meta.description.length > 600) issues.push(error("description", "Mô tả tối đa 600 ký tự."));
  if (document.style.schemaVersion !== 2) issues.push(error("style-schema", "Chỉ lưu Style định dạng engine phiên bản 2."));
  if (meta.meter.numerator !== document.style.meter.numerator || meta.meter.denominator !== document.style.meter.denominator) {
    issues.push(error("meter", `Số chỉ nhịp ${meterLabel(meta.meter)} không khớp dữ liệu Style ${meterLabel(document.style.meter)}.`));
  }
  try {
    validateStyle(document.style);
  } catch (reason) {
    issues.push(error("style", reason instanceof Error ? reason.message : "Dữ liệu Style không hợp lệ."));
  }
  const bytes = documentBytes(document);
  if (bytes > maxDocumentBytes) issues.push(error("size", `Tài liệu Style ${(bytes / 1048576).toFixed(1)} MiB vượt giới hạn ${maxDocumentBytes / 1048576} MiB.`));
  else if (bytes > productionRowAdvisoryBytes) issues.push(warning("size", `Tài liệu ${(bytes / 1048576).toFixed(2)} MiB lớn hơn mức khuyến nghị: lưu và xuất bản trên máy chủ sẽ chậm hơn. Giới hạn tối đa ${maxDocumentBytes / 1048576} MiB.`));
  return issues;
}

/** Extra gates for the user library. Every blocking issue is reported, not only the first. */
export function validatePublish(document: StyleDocument, categoryId: string, categories: readonly StyleCategory[], library: SoundLibraryView): Issue[] {
  const issues = validateDraft(document, categoryId, categories);
  if (issues.some(issue => issue.severity === "error" && ["schema", "style", "style-schema", "meter"].includes(issue.code))) return issues;
  const { rights } = document;
  if (!rights.basis) issues.push(error("rights", "Chưa nêu căn cứ quyền sử dụng nguồn Style."));
  else if (rights.statement.trim().length < 5) issues.push(error("rights", "Ghi rõ thông tin quyền sử dụng nguồn Style."));
  if (!rights.confirmed) issues.push(error("rights", "Quản trị viên cần xác nhận quyền sử dụng trước khi xuất bản."));

  const sections = describeSections(document.style);
  const filled = sections.filter(section => !section.empty);
  if (!filled.some(section => section.id === "main-a" || section.id === "main-b")) {
    issues.push(error("sections", "Cần ít nhất một section Main có dữ liệu để người dùng phát."));
  }
  for (const section of sections.filter(item => item.empty)) issues.push(warning("empty-section", `${section.label} chưa có dữ liệu.`));

  if (document.style.soundPack.id !== library.ref.id || document.style.soundPack.revision !== library.ref.revision) {
    issues.push(error("sound-pack", `Style tham chiếu ${document.style.soundPack.id}@${document.style.soundPack.revision}, kho âm sắc hiện có ${library.ref.id}@${library.ref.revision}.`));
  }
  const known = new Map(library.instruments.map(item => [item.id, item.revision]));
  const refs = new Map(document.soundRefs.map(ref => [ref.instrumentId, ref]));
  for (const track of document.style.tracks) {
    const ref = refs.get(track.instrumentId);
    const current = known.get(track.instrumentId);
    if (current === undefined) issues.push(error("instrument", `Track ${track.label ?? track.id}: âm sắc ${track.instrumentId} không có trong Sound Library.`));
    else if (!ref) issues.push(error("instrument", `Track ${track.label ?? track.id}: thiếu tham chiếu âm sắc ${track.instrumentId}.`));
    else if (ref.instrumentRevision !== current) issues.push(error("instrument", `Âm sắc ${track.instrumentId} đã đổi phiên bản (${ref.instrumentRevision || "?"} → ${current}). Kiểm tra lại và lưu bản nháp mới.`));
  }

  if (!issues.some(issue => issue.severity === "error" && ["instrument", "sound-pack", "sections"].includes(issue.code))) {
    for (const section of filled) {
      try {
        const { score } = compileDocumentSection(document, section.id);
        if (!score.events.length) issues.push(error("playback", `${section.label} không phát được nốt nào với hợp âm mặc định “${document.defaultChords}”.`));
        const check = describePlaybackRegister(score, library.pack, rangePolicy(toPlaybackDocument(document)));
        for (const message of check.warnings) {
          const blockedTrack = check.blockedTrackIds.some(id => message.startsWith(`${id} →`));
          issues.push(blockedTrack ? error("register", `${section.label}: ${message}`) : warning("register", `${section.label}: ${message}`));
        }
      } catch (reason) {
        issues.push(error("playback", `${section.label}: ${reason instanceof Error ? reason.message : "không dựng được bản phát."}`));
      }
    }
  }
  if (document.warnings.length) issues.push(warning("import-warnings", `${document.warnings.length} cảnh báo từ lúc nhập/dựng Style cần được xem trước khi xuất bản.`));
  return issues;
}

export const blocking = (issues: readonly Issue[]) => issues.filter(issue => issue.severity === "error");
