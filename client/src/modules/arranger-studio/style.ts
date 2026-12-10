import { isMain, PPQ, prototypeSectionTypes, sectionTypes, styleSection, usesHarmony, type PatternEvent, type Style, type StyleSection, type StyleTrack } from "./model";
import { validateCasmRule } from "./casm";

const chordDegree = /^[b#]?(?:[1-9]|1[0-3])$/;
const hasText = (value: string) => typeof value === "string" && value.trim().length > 0;

function validateEvent(event: PatternEvent, track: StyleTrack | undefined, endTick: number): void {
  if (!track) throw new Error(`Không tìm thấy track ${event.trackId}.`);
  if (!Number.isSafeInteger(event.tick) || event.tick < 0 ||
      !Number.isSafeInteger(event.durationTicks) || event.durationTicks <= 0 ||
      event.tick + event.durationTicks > endTick) {
    throw new Error(`Sự kiện ${event.trackId} nằm ngoài pattern.`);
  }
  if (!Number.isInteger(event.velocity) || event.velocity < 1 || event.velocity > 127) {
    throw new Error(`Velocity không hợp lệ trên track ${event.trackId}.`);
  }
  if (event.articulation !== undefined && !hasText(event.articulation)) {
    throw new Error(`Articulation không hợp lệ trên track ${event.trackId}.`);
  }
  if (event.kind === "hit") {
    if (!hasText(event.hit)) throw new Error(`Thiếu định danh tiếng trên track ${event.trackId}.`);
    if (event.rule) validateCasmRule(event.rule);
    return;
  }
  if (event.kind === "casm-note") {
    validateCasmRule(event.rule);
    if (!Number.isInteger(event.sourceMidi) || event.sourceMidi < 0 || event.sourceMidi > 127) {
      throw new Error(`Cao độ CASM không hợp lệ trên track ${event.trackId}.`);
    }
    return;
  }
  if (!track.range) throw new Error(`Thiếu âm khu MIDI trên track ${event.trackId}.`);
  if ("sourceMidi" in event && event.sourceMidi !== undefined &&
      (!Number.isInteger(event.sourceMidi) || event.sourceMidi < track.range[0] || event.sourceMidi > track.range[1])) {
    throw new Error(`Cao độ gốc nằm ngoài âm khu trên track ${track.id}.`);
  }
  switch (event.kind) {
    case "voicing":
      if (event.shape === "close" || event.shape === "open") return;
      break;
    case "bass":
      if (event.choice === "root-or-slash" || event.choice === "lead-to-next-bass") return;
      if (event.choice === "degree" && chordDegree.test(event.degree)) return;
      break;
    case "degree":
      if (chordDegree.test(event.degree)) return;
      break;
    case "strum":
      if (track.strings && (event.direction === "down" || event.direction === "up") &&
          Number.isSafeInteger(event.spacingTicks) && event.spacingTicks > 0 &&
          event.spacingTicks * (track.strings.tuning.length - 1) < event.durationTicks) return;
      break;
  }
  throw new Error(`Quy tắc hòa âm không hợp lệ trên track ${track.id}.`);
}

export function patternBarsForTrack(section: StyleSection, trackId: string): number {
  const lengths = section.trackPatternBars;
  return lengths && Object.hasOwn(lengths, trackId) ? lengths[trackId] : section.patternBars;
}

/** The authoring and playback paths use the same meter and event validation. */
export function validateStyle(style: Style) {
  const { numerator, denominator } = style.meter;
  const beatTicks = PPQ * 4 / denominator;
  const barTicks = numerator * beatTicks;
  if ((style.schemaVersion !== 1 && style.schemaVersion !== 2) || style.ppq !== PPQ ||
      !Number.isSafeInteger(numerator) || numerator <= 0 ||
      !Number.isSafeInteger(denominator) || denominator <= 0 ||
      !Number.isSafeInteger(beatTicks) || !Number.isSafeInteger(barTicks)) {
    throw new Error("Meter hoặc độ phân giải tick của style không hợp lệ.");
  }
  if (!style.id || !style.revision || !style.soundPack.id || !style.soundPack.revision ||
      !Number.isFinite(style.defaultTempoBpm) || style.defaultTempoBpm <= 0) {
    throw new Error("Định danh, phiên bản hoặc tempo của style không hợp lệ.");
  }
  const tracks = new Map<string, StyleTrack>();
  for (const track of style.tracks) {
    if (!hasText(track.id) || !hasText(track.role) || !hasText(track.instrumentId) || tracks.has(track.id)) {
      throw new Error(`Track không hợp lệ hoặc trùng ID: ${track.id}.`);
    }
    if (track.range) {
      const [low, high] = track.range;
      if (!Number.isInteger(low) || !Number.isInteger(high) || low < 0 || high > 127 || high < low) {
        throw new Error(`Âm khu MIDI không hợp lệ trên track ${track.id}.`);
      }
    }
    if (track.strings) {
      const { tuning, maxFret, maxSpan } = track.strings;
      if (!track.range || tuning.length < 2 || tuning.length > 8 ||
          tuning.some(note => !Number.isInteger(note) || note < 0 || note > 127) ||
          !Number.isInteger(maxFret) || maxFret < 1 || maxFret > 24 ||
          !Number.isInteger(maxSpan) || maxSpan < 0 || maxSpan > maxFret) {
        throw new Error(`Cấu hình dây và phím bấm không hợp lệ trên track ${track.id}.`);
      }
    }
    tracks.set(track.id, track);
  }
  const expected = style.schemaVersion === 1 ? prototypeSectionTypes : sectionTypes;
  if (!tracks.size || Object.keys(style.sections).length !== expected.length ||
      expected.some(type => !styleSection(style, type))) {
    throw new Error(`Style phiên bản ${style.schemaVersion} cần đủ ${expected.length} section và ít nhất một track.`);
  }
  for (const type of expected) {
    const section = styleSection(style, type)!;
    if (!Number.isSafeInteger(section.patternBars) || section.patternBars <= 0 || !Number.isSafeInteger(section.patternBars * barTicks)) {
      throw new Error(`Pattern ${type} không có độ dài hợp lệ.`);
    }
    if (style.schemaVersion === 2 && !isMain(type) && section.patternBars !== 1) {
      throw new Error(`Section ${type} phải dài đúng một ô.`);
    }
    for (const [id, bars] of Object.entries(section.trackPatternBars ?? {})) {
      if (!tracks.has(id) || !Number.isSafeInteger(bars) || bars <= 0 || bars > section.patternBars) {
        throw new Error(`Độ dài pattern không hợp lệ trên track ${id} ở ${type}.`);
      }
    }
    for (const event of section.events) {
      if (!usesHarmony(style, type) && event.kind !== "hit") throw new Error("Intro chỉ được dùng tiếng trống.");
      validateEvent(event, tracks.get(event.trackId), patternBarsForTrack(section, event.trackId) * barTicks);
    }
  }
  return { barTicks, beatTicks, tracks };
}
