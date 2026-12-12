import { compileArrangement } from "../arrangement";
import { PPQ, type StudioSectionType, type TrackMix } from "../model";
import { readProgressionText } from "../progression-text";
import { hitWeight } from "../drum-key-map";
import { compileSffStyle, describeSffTracks, functionScore, withDerivedSections, describeTrackCoverage, suggestSectionMapping, type PackForImport, type TrackCoverage, type SectionMapping, type SffLabTrack, type SffSource, type SffTrackSettings } from "../sff-style";
import { classifyRoles, computeBasicMix, defaultSourceWeight, genreGroupFor, type GenreGroup } from "../style-library/basic-mix";
import { infoFromRows, toBasicTracks } from "../style-manager/mix-input";
import { resolveTrackSettings, type MappingRegistry } from "./mapping-registry";

/**
 * R13 · Automatic Style processing. After a file is opened, everything an administrator used to do by hand is decided here, from the
 * file itself, with the existing compiler, the existing Sound Library tables and the existing Basic Mix. Nothing here changes a note:
 * a note outside the sample range is played by the nearest sample of the SAME octave, shifted, and is reported, never dropped or moved.
 */

export const sectionOrder = ["intro", "main-a", "main-b", "fill-a", "fill-b", "outro"] as const satisfies readonly StudioSectionType[];
export type SectionId = typeof sectionOrder[number];

/** What the administrator hears when nothing else is typed. One chord per bar over four bars. */
export const defaultChords = "C | Cm | Dm | C/E";
export const waltzChords = "Fmaj7";

/** A pitch shift beyond this many semitones is "too large": another timbre of the same kind with a better range is preferred. */
export const largeShiftSemitones = 12;

export interface SectionAvailability {
  readonly ok: boolean;
  /** Why the section cannot be played, in words an administrator can read. Absent when `ok` or when the file has no such section. */
  readonly reason?: string;
}

export interface AutoStyle {
  /** The opened file with its derived one-bar Intro/Outro sections (R16B). Use it for every later compile. */
  readonly source: SffSource;
  readonly mapping: SectionMapping;
  /** Explicit decisions only (a replaced timbre). Defaults are applied by {@link withAutoDefaults}. */
  readonly trackEdits: Readonly<Record<string, SffTrackSettings>>;
  readonly mixEdits: Readonly<Record<string, Partial<TrackMix>>>;
  readonly genre: GenreGroup;
  readonly availability: Readonly<Record<SectionId, SectionAvailability>>;
  /** Plain-language account of what was decided, for the detailed report. */
  readonly notices: readonly string[];
  readonly tempoBpm?: number;
  readonly meter?: readonly [number, number];
}

/** Defaults that make a valid Style playable without any decision. A value the administrator set explicitly (true or false) wins. */
export function withAutoDefaults(settings: SffTrackSettings): SffTrackSettings {
  return { ...settings, allowOutOfRange: settings.allowOutOfRange ?? true, allowArticulationFallback: settings.allowArticulationFallback ?? true,
    allowPartialDrums: settings.allowPartialDrums ?? true };
}

/** The six buttons the administrator sees: a section is playable only when the file really has data for it. */
export function sectionLabelOf(id: SectionId): string {
  return { intro: "Intro", "main-a": "Main A", "main-b": "Main B", "fill-a": "Fill A", "fill-b": "Fill B", outro: "Outro" }[id];
}

export function chordsFor(meter: readonly [number, number] | undefined): string {
  return meter && meter[0] === 3 ? waltzChords : defaultChords;
}

export interface TrackRegister {
  readonly low: number;
  readonly high: number;
}

/** Lowest and highest sounding pitch per track after CASM, from the compiled arrangement. */
export function usedRegisters(events: readonly { kind: string; trackId: string; midi?: number; pitchChanges?: readonly { midi: number }[] }[]): Map<string, TrackRegister> {
  const used = new Map<string, TrackRegister>();
  for (const event of events) {
    if (event.kind !== "note" || event.midi === undefined) continue;
    const current = used.get(event.trackId) ?? { low: 127, high: 0 };
    const pitches = [event.midi, ...(event.pitchChanges ?? []).map(change => change.midi)];
    used.set(event.trackId, { low: Math.min(current.low, ...pitches), high: Math.max(current.high, ...pitches) });
  }
  return used;
}

/** Semitones the register reaches beyond the instrument's sample range: 0 when it fits. */
export function shiftNeeded(register: TrackRegister, range: readonly [number, number] | undefined): number {
  if (!range) return 0;
  return Math.max(0, range[0] - register.low, register.high - range[1]);
}

export interface RegisterDecision {
  readonly trackId: string;
  readonly instrumentId: string;
  /** Set when the timbre was replaced because the shift on the first choice was too large. */
  readonly replacedFrom?: string;
  readonly shiftSemitones: number;
  readonly message: string;
}

/**
 * Registers: for each pitched track decide the timbre whose samples cover the notes with the least shift. The first choice (the voice
 * the file asked for) is kept unless the shift would exceed {@link largeShiftSemitones} and another timbre of the same kind does clearly
 * better; the same instrument family is preferred. Octaves are never changed: the sampler shifts the nearest sample to the note.
 */
export function decideRegisters(rows: readonly SffLabTrack[], registers: ReadonlyMap<string, TrackRegister>,
  settings: Readonly<Record<string, SffTrackSettings>>, pack: PackForImport): RegisterDecision[] {
  const decisions: RegisterDecision[] = [];
  for (const row of rows) {
    const register = registers.get(row.id);
    const chosenId = settings[row.id]?.instrumentId;
    const chosen = chosenId ? pack.instruments?.[chosenId] : undefined;
    if (row.kind !== "pitched" || !register || !chosenId || !chosen?.keyRange) continue;
    const shift = shiftNeeded(register, chosen.keyRange);
    if (shift === 0) continue;
    let best: { id: string; shift: number; sameFamily: boolean } | undefined;
    if (shift > largeShiftSemitones) {
      const program = Number(row.sourcePrograms?.[0]?.split("/")[2]);
      const sourceProgram = Number.isFinite(program) ? program : null;
      const family = (row.sourceFamily ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const baseline = functionScore(chosen, chosenId, sourceProgram, family);
      for (const id of row.compatibleInstruments) {
        const candidate = pack.instruments?.[id];
        if (!candidate || id === chosenId) continue;
        // R16B · The timbre never leaves its group, and never gets worse in musical function: a wider key range is no reason to
        // turn a guitar, a sax or a pad into a piano. The sampler shifts the nearest sample instead.
        const sameGroup = !!candidate.group && candidate.group === chosen.group;
        if (!sameGroup && (chosen.group || !chosen.family || candidate.family !== chosen.family || functionScore(candidate, id, sourceProgram, family) < baseline)) continue;
        const candidateShift = shiftNeeded(register, candidate.keyRange);
        if (candidateShift + 3 > shift) continue;
        if (!best || candidateShift < best.shift) best = { id, shift: candidateShift, sameFamily: true };
      }
    }
    const label = row.sourceVoice || `Kênh ${row.sourceChannel}`;
    if (best) {
      decisions.push({ trackId: row.id, instrumentId: best.id, replacedFrom: chosenId, shiftSemitones: best.shift,
        message: best.shift === 0
          ? `${label}: nốt vượt âm vực của ${chosenId} (${shift} bán cung), đã chọn âm sắc ${best.id} phủ trọn âm vực.`
          : `${label}: nốt vượt âm vực của ${chosenId} (${shift} bán cung), đã chọn âm sắc ${best.id} (còn lệch ${best.shift} bán cung).` });
    } else {
      decisions.push({ trackId: row.id, instrumentId: chosenId, shiftSemitones: shift,
        message: `${label}: có nốt ngoài âm vực của ${chosenId}; dùng mẫu gần nhất và dời cao độ tối đa ${shift} bán cung, giữ nguyên quãng tám.` });
    }
  }
  return decisions;
}

/** A better kit must beat the current one by more than this share of notes, so a tie never swaps a voice the file asked for. */
const kitGainMinimum = 0.02;

/** R15 · Share of the groove a kit carries, weighing each hit by its musical function (a substitute of the same function counts less than the real hit). */
export function functionalCoverage(coverage: TrackCoverage): number {
  let total = 0;
  let carried = 0;
  for (const key of coverage.keys) {
    if (key.manual && key.status === "skipped") continue;
    const weight = key.notes * hitWeight(key.label.replaceAll(" ", "-"));
    total += weight;
    carried += key.status === "exact" || key.status === "alias" ? weight : key.status === "substituted" ? weight * 0.7 : 0;
  }
  return total ? carried / total : 1;
}

/**
 * R14 · Coverage decisions, made once per opened file (pure):
 *  - a drum track is played by the compatible kit that carries the most of the groove, weighed by musical function (R15) (the file's own kit is kept on a tie);
 *  - a drum track that still sounds only part of its notes PLAYS that part with a warning (partial drums are allowed by default);
 *  - a track that cannot sound at all, or has no instrument family in the Sound Library, is MUTED with a notice,
 *    so one missing sample set never stops the whole Style. Nothing is deleted: the administrator can choose another timbre or key mapping.
 * A timbre the administrator saved before (registry) is respected and not replaced.
 */
export function decideCoverage(source: SffSource, mapping: SectionMapping | undefined, rows: readonly SffLabTrack[],
  settings: Readonly<Record<string, SffTrackSettings>>, pack: PackForImport): { edits: Record<string, SffTrackSettings>; notices: string[] } {
  const edits: Record<string, SffTrackSettings> = {};
  const notices: string[] = [];
  for (const row of rows) {
    const label = row.sourceVoice || `Kênh ${row.sourceChannel}`;
    const current = settings[row.id];
    if (row.kind === "pitched" && !current?.instrumentId) {
      // R16B · No timbre of the right kind exists. The track is reported as a LIMITATION (never silently given a piano); the placeholder
      // instrument only keeps the Style valid while the track is muted.
      const fallback = row.compatibleInstruments[0];
      if (!fallback) continue;
      edits[row.id] = { instrumentId: fallback, mix: { mute: true } };
      notices.push(`${label}: Sound Library chưa có âm sắc đúng loại cho voice này (program ${row.sourcePrograms?.[0] ?? "?"}, họ ${row.sourceFamily ?? "chưa rõ"}); track được tắt tiếng thay vì dùng âm sắc sai. Chọn âm sắc trong Thiết lập nâng cao nếu muốn nghe.`);
      continue;
    }
    if (row.kind !== "drum" || !current?.instrumentId) continue;
    const chosenByFile = current.instrumentId === row.suggestedInstrumentId;
    let best = describeTrackCoverage(source, mapping, row.id, current.instrumentId, pack, current);
    if (!best) continue;
    let bestId = current.instrumentId;
    let bestScore = functionalCoverage(best);
    const startScore = bestScore;
    if (chosenByFile && bestScore < 1) {
      for (const id of row.compatibleInstruments) {
        if (id === current.instrumentId) continue;
        const candidate = describeTrackCoverage(source, mapping, row.id, id, pack, current);
        const score = candidate ? functionalCoverage(candidate) : 0;
        if (candidate && score > bestScore + kitGainMinimum) { best = candidate; bestId = id; bestScore = score; }
      }
      if (bestId !== current.instrumentId) {
        edits[row.id] = { instrumentId: bestId };
        notices.push(`${label}: dùng bộ ${bestId} thay cho ${current.instrumentId}, mang được ${Math.round(bestScore * 100)}% phần nhịp quan trọng thay vì ${Math.round(startScore * 100)}%.`);
      }
    }
    if (chosenByFile && best.blocked) {
      edits[row.id] = { ...edits[row.id], mix: { mute: true } };
      notices.push(`${label}: không có nốt trống nào phát được với ${bestId}; track được tắt tiếng. Chọn bộ khác hoặc gán phím trong Thiết lập nâng cao.`);
    }
  }
  return { edits, notices };
}

/** Can this source section be built by the engine with these track settings? The reason is plain language. */
export function sectionAvailability(source: SffSource, id: SectionId, name: string, tracks: Readonly<Record<string, SffTrackSettings>>, pack: PackForImport): SectionAvailability {
  try {
    compileSffStyle(source, { sections: { [id]: name }, tracks, soundPack: pack, title: "auto" });
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : "Không dựng được section." };
  }
}

/** The existing Basic Mix, started from the Sound Library calibration table (no measurement): gain per track, nothing else changes. */
export function autoMixEdits(rows: readonly SffLabTrack[], settings: Readonly<Record<string, SffTrackSettings>>, genre: GenreGroup): Record<string, Partial<TrackMix>> {
  const edits: Record<string, Partial<TrackMix>> = {};
  if (!rows.length) return edits;
  const infos = infoFromRows(rows, id => settings[id]?.instrumentId ?? "");
  const roles = classifyRoles(infos.map(info => info.evidence));
  const mixer = { masterGainDb: 0, tracks: Object.fromEntries(rows.map(row => [row.id, { ...row.mix, ...settings[row.id]?.mix, solo: false }])) };
  const result = computeBasicMix(toBasicTracks(infos, roles, mixer), { genre, sourceWeight: defaultSourceWeight });
  for (const row of Object.values(result.tracks)) edits[row.id] = { gainDb: row.afterDb };
  return edits;
}

/** Automatic section mapping, track settings, register decisions and Basic Mix for one opened file. Pure: same input, same output. */
export function autoProcess(original: SffSource, pack: PackForImport, registry: MappingRegistry, styleName = ""): AutoStyle {
  const notices: string[] = [];
  const source = withDerivedSections(original);
  const suggestions = suggestSectionMapping(source);
  const wanted = Object.fromEntries(sectionOrder.flatMap(id => suggestions[id] ? [[id, suggestions[id]!]] : [])) as SectionMapping;
  const settingsFor = (rows: readonly SffLabTrack[], edits: Readonly<Record<string, SffTrackSettings>> = {}) =>
    Object.fromEntries(rows.map(row => [row.id, withAutoDefaults(resolveTrackSettings(row, registry, source.sha256, edits[row.id]))])) as Record<string, SffTrackSettings>;

  // 1. Sections: only those the file really holds AND the engine can build. Nothing is invented for the rest.
  let candidateRows: SffLabTrack[] = [];
  try { candidateRows = describeSffTracks(source, Object.keys(wanted).length ? wanted : undefined, pack); } catch { candidateRows = describeSffTracks(source, undefined, pack); }
  const coverageDecision = decideCoverage(source, Object.keys(wanted).length ? wanted : undefined, candidateRows, settingsFor(candidateRows), pack);
  notices.push(...coverageDecision.notices);
  const candidateSettings = settingsFor(candidateRows, coverageDecision.edits);
  const availability = {} as Record<SectionId, SectionAvailability>;
  const mapping: Partial<Record<SectionId, string>> = {};
  for (const id of sectionOrder) {
    const name = wanted[id];
    if (!name) { availability[id] = { ok: false }; continue; }
    availability[id] = source.playbackAuthorized ? sectionAvailability(source, id, name, candidateSettings, pack) : { ok: false, reason: "Chưa được phép dựng file này." };
    if (availability[id].ok) mapping[id] = name;
    else notices.push(`${sectionLabelOf(id)} (“${name}”) không dùng được: ${availability[id].reason}`);
  }
  const first = sectionOrder.find(id => mapping[id]);
  const base = first ? source.sections.find(section => section.name === mapping[first]) : undefined;
  const rows = describeSffTracks(source, first ? mapping : undefined, pack);

  // 2. Registers: decide timbres from the notes that really sound (after CASM), with the default chord loop.
  let settings = settingsFor(rows, coverageDecision.edits);
  const trackEdits: Record<string, SffTrackSettings> = { ...coverageDecision.edits };
  if (first && source.playbackAuthorized) {
    try {
      const { style } = compileSffStyle(source, { sections: mapping, tracks: settings, soundPack: pack, title: "auto" });
      const progression = readProgressionText(chordsFor(base?.meter), PPQ * 4 * style.meter.numerator / style.meter.denominator, PPQ * 4 / style.meter.denominator);
      const score = compileArrangement(style, { schemaVersion: 1, id: "auto-style", revision: 1, title: "auto", style, tempoBpm: style.defaultTempoBpm, transposeSemitones: 0,
        sections: sectionOrder.filter(id => mapping[id]).map(id => ({ id, type: id })), harmony: { mode: "global", progression },
        mixer: { masterGainDb: 0, tracks: {} } });
      for (const decision of decideRegisters(rows, usedRegisters(score.events as never), settings, pack)) {
        notices.push(decision.message);
        if (decision.replacedFrom) trackEdits[decision.trackId] = { ...trackEdits[decision.trackId], instrumentId: decision.instrumentId };
      }
      if (Object.keys(trackEdits).length) settings = settingsFor(rows, trackEdits);
    } catch (error) {
      notices.push(`Chưa kiểm tra được âm vực: ${error instanceof Error ? error.message : "lỗi dựng thử"}.`);
    }
  }

  // 3. Basic Mix: the existing computation, from the Sound Library calibration table. No measurement is needed to start.
  const genre = genreGroupFor(styleName);
  const mixEdits = autoMixEdits(rows, settings, genre);

  const derived = Object.values(mapping).filter(name => source.sections.some(section => section.name === name && !original.sections.includes(section)));
  if (derived.length) notices.push(`Section một ô nhịp lấy trọn ô nhịp phù hợp của file: ${derived.join(", ")}.`);
  return { source, mapping, trackEdits, mixEdits, genre, availability, notices,
    ...(base ? { tempoBpm: base.bpm, meter: base.meter as readonly [number, number] } : {}) };
}
