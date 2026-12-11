import { compileArrangement } from "../arrangement";
import { PPQ, type StudioSectionType, type TrackMix } from "../model";
import { readProgressionText } from "../progression-text";
import { compileSffStyle, describeSffTracks, suggestSectionMapping, type PackForImport, type SectionMapping, type SffLabTrack, type SffSource, type SffTrackSettings } from "../sff-style";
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
  return { ...settings, allowOutOfRange: settings.allowOutOfRange ?? true, allowArticulationFallback: settings.allowArticulationFallback ?? true };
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
      for (const id of row.compatibleInstruments) {
        const candidate = pack.instruments?.[id];
        if (!candidate || id === chosenId) continue;
        const candidateShift = shiftNeeded(register, candidate.keyRange);
        const sameFamily = !!candidate.family && candidate.family === chosen.family;
        // A different family must be clearly better (at most the threshold); the same family only has to be better by a few semitones.
        const acceptable = sameFamily ? candidateShift + 3 <= shift : candidateShift <= largeShiftSemitones && candidateShift + 6 <= shift;
        if (!acceptable) continue;
        if (!best || candidateShift < best.shift || candidateShift === best.shift && sameFamily && !best.sameFamily) best = { id, shift: candidateShift, sameFamily };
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
export function autoProcess(source: SffSource, pack: PackForImport, registry: MappingRegistry, styleName = ""): AutoStyle {
  const notices: string[] = [];
  const suggestions = suggestSectionMapping(source);
  const wanted = Object.fromEntries(sectionOrder.flatMap(id => suggestions[id] ? [[id, suggestions[id]!]] : [])) as SectionMapping;
  const settingsFor = (rows: readonly SffLabTrack[], edits: Readonly<Record<string, SffTrackSettings>> = {}) =>
    Object.fromEntries(rows.map(row => [row.id, withAutoDefaults(resolveTrackSettings(row, registry, source.sha256, edits[row.id]))])) as Record<string, SffTrackSettings>;

  // 1. Sections: only those the file really holds AND the engine can build. Nothing is invented for the rest.
  let candidateRows: SffLabTrack[] = [];
  try { candidateRows = describeSffTracks(source, Object.keys(wanted).length ? wanted : undefined, pack); } catch { candidateRows = describeSffTracks(source, undefined, pack); }
  const candidateSettings = settingsFor(candidateRows);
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
  let settings = settingsFor(rows);
  const trackEdits: Record<string, SffTrackSettings> = {};
  if (first && source.playbackAuthorized) {
    try {
      const { style } = compileSffStyle(source, { sections: mapping, tracks: settings, soundPack: pack, title: "auto" });
      const progression = readProgressionText(chordsFor(base?.meter), PPQ * 4 * style.meter.numerator / style.meter.denominator, PPQ * 4 / style.meter.denominator);
      const score = compileArrangement(style, { schemaVersion: 1, id: "auto-style", revision: 1, title: "auto", style, tempoBpm: style.defaultTempoBpm, transposeSemitones: 0,
        sections: sectionOrder.filter(id => mapping[id]).map(id => ({ id, type: id })), harmony: { mode: "global", progression },
        mixer: { masterGainDb: 0, tracks: {} } });
      for (const decision of decideRegisters(rows, usedRegisters(score.events as never), settings, pack)) {
        notices.push(decision.message);
        if (decision.replacedFrom) trackEdits[decision.trackId] = { instrumentId: decision.instrumentId };
      }
      if (Object.keys(trackEdits).length) settings = settingsFor(rows, trackEdits);
    } catch (error) {
      notices.push(`Chưa kiểm tra được âm vực: ${error instanceof Error ? error.message : "lỗi dựng thử"}.`);
    }
  }

  // 3. Basic Mix: the existing computation, from the Sound Library calibration table. No measurement is needed to start.
  const genre = genreGroupFor(styleName);
  const mixEdits = autoMixEdits(rows, settings, genre);

  return { mapping, trackEdits, mixEdits, genre, availability, notices,
    ...(base ? { tempoBpm: base.bpm, meter: base.meter as readonly [number, number] } : {}) };
}
