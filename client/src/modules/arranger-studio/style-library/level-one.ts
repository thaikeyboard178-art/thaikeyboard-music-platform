/**
 * MT-05V2-R24 · "Level 1" of a student's own Style (decision 23/12/2026): inside the existing patterns of the existing tracks, in the existing
 * Sections, a student may add, delete, duplicate, move, resize, change the velocity of, quantize and copy-bar NOTES. Nothing else about the
 * structure may change: no track added, removed or re-roled, no Section added or removed, no change to a Section's length in bars, no change of meter.
 *
 * The server calls `applyLevelOne` with the revision the edit started from and the edited Style the browser sent. It never trusts the browser: the
 * result is the BASE Style with only the pattern events replaced, and any difference in structure is refused (HTTP 422, English and Vietnamese).
 * The browser calls the same function before saving, so a refusal is explained before anything is sent.
 */
import { CatalogError, canonicalJson } from "./model";
import { validateStyle } from "../style";
import { coreInstrumentCatalog } from "../core-sound-library";
import type { PatternEvent, Style, StudioStyle, StyleSection } from "../model";

/** Notes per pattern (events of one Section). Real Styles hold a few hundred; the 4 MiB document limit allows about 7,000 in all. */
export const maxEventsPerSection = 2000;

const refuse = (en: string, vi: string): never => { throw new CatalogError("invalid", `${vi} / ${en}`); };
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export function applyLevelOne(base: Style, edited: unknown): StudioStyle {
  if (base.schemaVersion !== 2) return refuse("Only Styles in engine format 2 can be edited.", "Chỉ sửa được Style định dạng engine phiên bản 2.");
  if (!isRecord(edited)) return refuse("The edited Style is missing.", "Thiếu dữ liệu Style đã sửa.");
  const { tracks, sections, ...rest } = edited as { tracks?: unknown; sections?: unknown } & Record<string, unknown>;
  const { tracks: baseTracks, sections: baseSections, ...baseRest } = base as Style & Record<string, unknown>;
  if (!isRecord(rest.meter) || canonicalJson(rest.meter) !== canonicalJson(baseRest.meter))
    return refuse("The time signature cannot be changed.", "Không được đổi nhịp (meter).");
  if (canonicalJson(rest) !== canonicalJson(baseRest))
    return refuse("Only the notes of the existing patterns can be changed.", "Chỉ được sửa nốt trong các pattern có sẵn.");
  if (!Array.isArray(tracks) || tracks.length !== baseTracks.length) {
    return refuse("Tracks cannot be added or removed.", "Không được thêm hoặc bớt track.");
  }
  baseTracks.forEach((track, index) => {
    const sent = tracks[index];
    if (!isRecord(sent) || sent.id !== track.id) refuse("Tracks cannot be added, removed or reordered.", "Không được thêm, bớt hay đổi thứ tự track.");
    if (sent.role !== track.role) refuse(`The role of track “${track.label ?? track.id}” cannot be changed.`, `Không được đổi vai trò của track “${track.label ?? track.id}”.`);
    if (canonicalJson(sent) !== canonicalJson(track)) refuse(`Track “${track.label ?? track.id}” cannot be changed here (sound and mix are saved from the Style form).`, `Không được đổi track “${track.label ?? track.id}” tại đây (âm sắc và mix lưu từ biểu mẫu Style).`);
  });
  if (!isRecord(sections)) return refuse("Sections cannot be added or removed.", "Không được thêm hoặc bớt Section.");
  const baseKeys = Object.keys(baseSections).sort(), keys = Object.keys(sections).sort();
  if (baseKeys.length !== keys.length || baseKeys.some((key, i) => key !== keys[i]))
    return refuse("Sections cannot be added or removed.", "Không được thêm hoặc bớt Section.");
  const next: Record<string, StyleSection> = Object.create(null);
  for (const key of baseKeys) {
    const baseSection = (baseSections as Record<string, StyleSection>)[key];
    const sent = sections[key];
    if (!isRecord(sent) || !Array.isArray(sent.events)) return refuse(`Section ${key} is not valid.`, `Section ${key} không hợp lệ.`);
    const { events: _sentEvents, ...sentRest } = sent;
    const { events: _baseEvents, ...baseSectionRest } = baseSection;
    if (sent.patternBars !== baseSection.patternBars)
      return refuse(`The length in bars of Section ${key} cannot be changed.`, `Không được đổi số ô nhịp của Section ${key}.`);
    if (canonicalJson(sentRest) !== canonicalJson(baseSectionRest))
      return refuse(`Pattern lengths of Section ${key} cannot be changed.`, `Không được đổi độ dài pattern của Section ${key}.`);
    if (sent.events.length > maxEventsPerSection)
      return refuse(`Section ${key} has more than ${maxEventsPerSection} notes.`, `Section ${key} có quá ${maxEventsPerSection} nốt.`);
    next[key] = { ...baseSection, events: sent.events as readonly PatternEvent[] };
  }
  const result = { ...base, sections: next } as unknown as StudioStyle;
  for (const track of result.tracks)
    if (!coreInstrumentCatalog.some(item => item.id === track.instrumentId))
      return refuse(`Instrument ${track.instrumentId} is not in the Sound Library.`, `Âm sắc ${track.instrumentId} không có trong Sound Library.`);
  try {
    validateStyle(result);
  } catch (reason) {
    return refuse(`A note is not valid (${reason instanceof Error ? reason.message : "invalid"}).`, `Có nốt không hợp lệ (${reason instanceof Error ? reason.message : "không hợp lệ"}).`);
  }
  return result;
}
