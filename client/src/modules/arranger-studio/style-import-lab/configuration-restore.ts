import { parseChord } from "../chords";
import { PPQ } from "../model";
import { convertLegacyProgressionText, readProgressionText } from "../progression-text";
import type { SffSource } from "../sff-style";
import type { StyleConfiguration } from "./mapping-registry";

export interface StyleRestorePlan {
  readonly configuration: StyleConfiguration;
  readonly chords?: string;
  /** True when a version 1 chord text was converted to the unit of the meter denominator. */
  readonly migrated: boolean;
}

/**
 * Checks a whole Style configuration against the loaded source and returns what to apply.
 * It never touches state: callers apply the plan only when this returns, so a rejected file changes nothing.
 */
export function planStyleRestore(saved: StyleConfiguration, source: SffSource, trackIds: readonly string[]): StyleRestorePlan {
  if (saved.sourceSha256 !== source.sha256) throw new Error("Cấu hình dành cho một file Style khác.");
  const known = new Map(source.sections.map(section => [section.name, section]));
  const mapped = Object.entries(saved.sections).map(([target, marker]) => {
    const section = known.get(marker);
    if (!section) throw new Error(`Section nguồn “${marker}” của ${target} không có trong Style này.`);
    return section;
  });
  const meters = new Set(mapped.map(section => section.meter.join("/")));
  if (meters.size > 1) throw new Error("Các section đã map có số chỉ nhịp khác nhau, không thể phát cùng nhau.");
  const unknownTrack = Object.keys(saved.tracks).find(id => !trackIds.includes(id));
  if (unknownTrack) throw new Error(`Cấu hình có track “${unknownTrack}” không thuộc Style này.`);

  let chords = saved.chords;
  let migrated = false;
  const meter = mapped[0]?.meter;
  if (chords !== undefined && meter === undefined && saved.schemaVersion === 1 && chords.includes("@")) {
    throw new Error("Cấu hình cũ có vị trí hợp âm @n nhưng không xác định được số chỉ nhịp. Chọn lại section rồi nhập hợp âm.");
  }
  if (chords !== undefined && meter !== undefined) {
    const [numerator, denominator] = meter;
    const unit = PPQ * 4 / denominator;
    const barTicks = numerator * unit;
    if (saved.schemaVersion === 1 && chords.includes("@") && denominator !== 4) {
      try {
        chords = convertLegacyProgressionText(chords, barTicks, unit);
        migrated = true;
      } catch {
        throw new Error(`Cấu hình cũ tính @n theo nốt đen và không khớp nhịp ${numerator}/${denominator}. Nhập lại hợp âm theo vị trí 1–${numerator}.`);
      }
    }
    try {
      for (const { symbol } of readProgressionText(chords, barTicks, unit).changes) parseChord(symbol);
    } catch (error) {
      throw new Error(`Hợp âm trong cấu hình không hợp lệ cho nhịp ${numerator}/${denominator}: ${(error as Error).message}`);
    }
  }
  return { configuration: saved, ...(chords === undefined ? {} : { chords }), migrated };
}
