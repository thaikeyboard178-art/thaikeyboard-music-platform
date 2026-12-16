/**
 * MT-05V2.R07 · User Arranger Studio — the student's PROJECT.
 *
 * A project is the student's own work: which published Style revision it uses (pinned), the chord progression, the arrangement
 * timeline, tempo, transpose and a personal mixer. It is NOT a Style and it never changes the Style Library: the Admin Style Mix is
 * only the starting point of the personal mixer.
 *
 * Everything here is pure. Playback goes through the existing engine: `compileArrangement` (R01/R02), the same compiler the
 * Style Import Lab and the Style Manager use. There is no second engine.
 */
import { compileArrangement, type Arrangement } from "../arrangement";
import { coreInstrumentCatalog } from "../core-sound-library";
import { parseChord } from "../chords";
import {
  arrangerBusId, arrangerBusOf, isMain, mixForTrack, usesHarmony, type Harmony, type MixerSettings, type Progression, type Project, type SectionInstance,
  type SectionProgression, type StudioSectionType, type StudioStyle, type TrackMix,
} from "../model";
import { readProgressionText } from "../progression-text";
import { secondsPerTick } from "../schedule";
import { describeSections, meterBarTicks, meterUnitTicks, sectionLabels, sectionOrder, type Playback } from "../style-library/document";
import { neutralMix, persistentMixer } from "../style-library/mixer-state";
import { readStoredVariant, type StyleVariantProposal } from "../ai-style/proposal";
import { readAudioTake, type ProjectAudioTake } from "./audio-take";
import { readPerformance } from "./performance";
import { migrateV1, readTrackSet, type Clip, type RecTrack } from "./tracks";

export const projectFormat = "thaikeyboard-arranger-project";
export const projectSchemaVersion = 2;
export const maxRepeat = 16;
export const maxMainBars = 64;
export const maxBarsInProgression = 128;
export const tempoRange = [30, 300] as const;
export const transposeRange = [-11, 11] as const;

export type Meter = { readonly numerator: number; readonly denominator: number };

/** One chord in a bar. `position` counts the unit of the time signature's denominator, from 1 (the first beat of the bar). */
export interface ChordSlot {
  readonly symbol: string;
  readonly position: number;
}

/** A bar with no chord holds the chord that sounds before it (written "%" in quick text). */
export interface ChordBar {
  readonly chords: readonly ChordSlot[];
}

export interface StudioSection {
  readonly id: string;
  readonly type: StudioSectionType;
  /** Main A / Main B only: how many bars one pass lasts. Intro, Fill and Outro last as long as the Style's pattern. */
  readonly bars?: number;
  /** How many times the section plays in a row (1 = once). */
  readonly repeat: number;
  /** Section Mode: this section's own progression. Kept when the project is in Global Mode, so switching modes loses nothing. */
  readonly progression: readonly ChordBar[];
  /** A progression inherited from Global can continue through consecutive repeats of this section. */
  readonly continuousHarmony?: true;
}

export interface PinnedStyleRef {
  readonly styleId: string;
  readonly revision: number;
  readonly name: string;
  readonly categoryName: string;
  readonly meter: Meter;
  readonly contentHash?: string;
}

export type LoopMode = "off" | "song" | "section";

export interface StudioProject {
  readonly format: typeof projectFormat;
  readonly schemaVersion: typeof projectSchemaVersion;
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly style: PinnedStyleRef;
  readonly tempoBpm: number;
  readonly transposeSemitones: number;
  readonly harmonyMode: Harmony["mode"];
  readonly globalProgression: readonly ChordBar[];
  readonly sections: readonly StudioSection[];
  /** The personal mixer. Undefined: the Admin Style Mix of the pinned revision, unchanged. Never holds Solo. */
  readonly mixer?: MixerSettings;
  readonly loop: { readonly mode: LoopMode; readonly sectionId?: string };
  readonly metronome: boolean;
  readonly countInBars: 0 | 1 | 2;
  /** The student's recording tracks (R18), in track order. They never take part in the harmony. */
  readonly recTracks: readonly RecTrack[];
  /** Clips on those tracks: MIDI notes, or a reference to audio samples (kept in take-storage.ts; a project file carries them too). */
  readonly clips: readonly Clip[];
  /** The student's AI variant of the pinned Style (R16): the compact proposal; the Style is rebuilt from it and the pinned base when the project opens. */
  readonly variant?: StyleVariantProposal;
}

/** Instruments the performance may use: the pitched instruments of the Core Sound Library. */
export const performanceInstruments = coreInstrumentCatalog.filter(instrument => instrument.kind === "pitched")
  .map(instrument => ({ id: instrument.id, name: instrument.displayName }));
const isPerformanceInstrument = (id: string) => performanceInstruments.some(instrument => instrument.id === id);

// ---- chords and bars ---------------------------------------------------------------------------------------------------

export const barUnits = (meter: Meter) => meter.numerator;

/** Throws the parser's own message when the symbol is not a supported chord. */
export function checkChord(symbol: string): void {
  parseChord(symbol);
}

export function chordError(symbol: string): string | undefined {
  try {
    parseChord(symbol);
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}

export function sortedChords(bar: ChordBar): ChordSlot[] {
  return [...bar.chords].sort((a, b) => a.position - b.position);
}

/** Bars → engine progression. Positions are in the meter unit (R02 rule), so 6/8 counts eighths and 3/4 counts quarters. */
export function toProgression(bars: readonly ChordBar[], meter: Meter): Progression {
  const unit = meterUnitTicks(meter);
  return {
    bars: bars.length,
    changes: bars.flatMap((bar, index) => sortedChords(bar).map(chord => ({ bar: index, tickInBar: (chord.position - 1) * unit, symbol: chord.symbol }))),
  };
}

/** Quick text for the chord editor: "C | Am, F@3 | % | G7". "%" (or nothing) holds the chord before. */
export function barsToText(bars: readonly ChordBar[]): string {
  return bars.map(bar => {
    const chords = sortedChords(bar);
    if (!chords.length) return "%";
    return chords.map(chord => chord.position === 1 ? chord.symbol : `${chord.symbol}@${chord.position}`).join(", ");
  }).join(" | ");
}

/**
 * Reads quick text with the existing progression reader, one bar at a time (so a held bar "%" is allowed). Chords without "@"
 * share the bar evenly, exactly as the Lab and the Style Manager read them.
 */
export function textToBars(text: string, meter: Meter): ChordBar[] {
  const trimmed = text.trim().replace(/^\|/, "").replace(/\|$/, "");
  if (!trimmed) throw new Error("Nhập ít nhất một ô hợp âm, ví dụ: C | Am | F | G7.");
  const pieces = trimmed.split(/\s*(?:\|[ \t]*\r?\n[ \t]*\||\||\r?\n)\s*/);
  if (pieces.length > maxBarsInProgression) throw new Error(`Vòng hợp âm dài tối đa ${maxBarsInProgression} ô.`);
  const unit = meterUnitTicks(meter);
  return pieces.map((piece, index) => {
    const value = piece.trim();
    if (value === "" || value === "%") return { chords: [] };
    try {
      const { changes } = readProgressionText(value, meterBarTicks(meter), unit);
      return {
        chords: changes.map(change => {
          checkChord(change.symbol);
          const position = change.tickInBar / unit + 1;
          if (!Number.isInteger(position)) throw new Error(`“${change.symbol}” rơi vào giữa phách khi chia đều ô ${meter.numerator}/${meter.denominator}. Ghi rõ vị trí, ví dụ ${change.symbol}@${Math.ceil(position)}.`);
          return { symbol: change.symbol, position };
        }),
      };
    } catch (error) {
      throw new Error(`Ô ${index + 1}: ${(error as Error).message.replace(/^Ô 1: /, "")}`);
    }
  });
}

/** Problems a person can fix in the editor, by bar. Empty when the progression plays. */
export function progressionIssues(bars: readonly ChordBar[], meter: Meter): string[] {
  const issues: string[] = [];
  if (!bars.length) return ["Chưa có ô hợp âm nào."];
  if (!bars[0].chords.some(chord => chord.position === 1)) issues.push("Ô 1 cần một hợp âm ở phách 1.");
  bars.forEach((bar, index) => {
    const seen = new Set<number>();
    for (const chord of bar.chords) {
      const error = chordError(chord.symbol);
      if (error) issues.push(`Ô ${index + 1}: ${error}`);
      if (!Number.isInteger(chord.position) || chord.position < 1 || chord.position > barUnits(meter)) {
        issues.push(`Ô ${index + 1}: vị trí ${chord.position} nằm ngoài ô ${meter.numerator}/${meter.denominator}.`);
      }
      if (seen.has(chord.position)) issues.push(`Ô ${index + 1}: hai hợp âm cùng ở vị trí ${chord.position}.`);
      seen.add(chord.position);
    }
  });
  return issues;
}

/** The chord name as the student will hear it after Transpose (the stored symbol never changes). */
export function heardSymbol(symbol: string, transpose: number): string {
  try {
    return parseChord(symbol, transpose).symbol;
  } catch {
    return symbol;
  }
}

// ---- style capability ----------------------------------------------------------------------------------------------------

export interface SectionCapability {
  readonly type: StudioSectionType;
  readonly label: string;
  readonly patternBars: number;
  readonly harmony: boolean;
  readonly flexible: boolean;
}

/** The sections this Style really has. A section without events is not offered: the studio never invents one. */
export function sectionCapabilities(style: StudioStyle): SectionCapability[] {
  return describeSections(style).filter(section => !section.empty).map(section => ({
    type: section.id, label: section.label, patternBars: section.bars, harmony: usesHarmony(style, section.id), flexible: isMain(section.id),
  }));
}

export function sectionBars(section: StudioSection, capability: SectionCapability | undefined): number {
  if (!capability) return section.bars ?? 1;
  return capability.flexible ? section.bars ?? capability.patternBars : capability.patternBars;
}

// ---- new project ---------------------------------------------------------------------------------------------------------

let counter = 0;
export function newId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10);
  counter += 1;
  return `${prefix}-${random}${counter.toString(36)}`;
}

export interface PublishedChoice {
  readonly styleId: string;
  readonly revision: number;
  readonly categoryName: string;
  readonly contentHash?: string;
  readonly document: Playback;
}

function defaultBars(document: Playback): ChordBar[] {
  try {
    return textToBars(document.defaultChords, document.meta.meter);
  } catch {
    return [{ chords: [{ symbol: "C", position: 1 }] }];
  }
}

/** The two starting points: Simple (a looping 8-bar groove) and Studio (a full 14-bar song that stops by itself). */
export type StartKind = "simple" | "studio";

const startPlans: Record<StartKind, readonly (readonly [StudioSectionType, number | undefined])[]> = {
  // Count-in 1 bar, loop on; Main A 3 + Fill A 1 + Main B 3 + Fill B 1 = 8 bars; no Intro/Outro.
  simple: [["main-a", 3], ["fill-a", undefined], ["main-b", 3], ["fill-b", undefined]],
  // Intro 1 + Main A 3 + Fill A 1 + Main A 3 + Fill B 1 + Main B 4 + Outro 1 = 14 bars; no loop, stops after the Outro.
  studio: [["intro", undefined], ["main-a", 3], ["fill-a", undefined], ["main-a", 3], ["fill-b", undefined], ["main-b", 4], ["outro", undefined]],
};

/** Count-in and loop that go with each starting point. */
export const startSettings = (kind: StartKind): Pick<StudioProject, "loop" | "countInBars"> =>
  kind === "simple" ? { loop: { mode: "song" }, countInBars: 1 } : { loop: { mode: "off" }, countInBars: 0 };

/** A first arrangement from what the Style offers (only the sections it has). Starting values only: every length can be edited. */
export function defaultSections(style: StudioStyle, _progressionBars: number, kind: StartKind = "studio"): StudioSection[] {
  const has = new Set(sectionCapabilities(style).map(capability => capability.type));
  const sections: StudioSection[] = [];
  for (const [type, bars] of startPlans[kind]) {
    if (!has.has(type)) continue;
    // A fill only makes sense between two mains.
    if (type.startsWith("fill") && !(has.has("main-a") || has.has("main-b"))) continue;
    sections.push({ id: newId(type), type, ...(isMain(type) && bars ? { bars } : {}), repeat: 1, progression: [] });
  }
  if (!sections.some(section => isMain(section.type))) {
    const first = sectionCapabilities(style).find(capability => capability.harmony);
    if (first && !sections.some(section => section.type === first.type)) sections.push({ id: newId(first.type), type: first.type, repeat: 1, progression: [] });
  }
  return sections;
}

/** True when the arrangement, loop and count-in are exactly the starting point of `kind` (nothing edited yet). */
export function isStartOf(project: StudioProject, style: StudioStyle, kind: StartKind): boolean {
  const reference = defaultSections(style, project.globalProgression.length, kind);
  const settings = startSettings(kind);
  const same = project.sections.length === reference.length && project.sections.every((section, index) => {
    const other = reference[index]!;
    return section.type === other.type && section.bars === other.bars && section.repeat === 1 && section.progression.length === 0;
  });
  return same && project.loop.mode === settings.loop.mode && project.countInBars === settings.countInBars;
}

/** Re-apply a starting point to a project that was never edited: only sections, loop and count-in change. */
export function applyStart(project: StudioProject, style: StudioStyle, kind: StartKind): StudioProject {
  return { ...project, sections: defaultSections(style, project.globalProgression.length, kind), ...startSettings(kind) };
}

export function createProject(choice: PublishedChoice, now: string, title?: string, kind: StartKind = "studio"): StudioProject {
  const { document } = choice;
  const globalProgression = defaultBars(document);
  return {
    format: projectFormat, schemaVersion: projectSchemaVersion, id: newId("project"), title: title?.trim() || "Untitled",
    createdAt: now, updatedAt: now,
    style: { styleId: choice.styleId, revision: choice.revision, name: document.meta.name, categoryName: choice.categoryName, meter: { ...document.meta.meter },
      ...(choice.contentHash ? { contentHash: choice.contentHash } : {}) },
    tempoBpm: document.meta.defaultTempoBpm, transposeSemitones: 0, harmonyMode: "global", globalProgression,
    sections: defaultSections(document.style, globalProgression.length, kind), ...startSettings(kind), metronome: false, recTracks: [], clips: [],
  };
}

/**
 * Move a project onto another Style (or another revision of the same Style). The harmony and the timeline are kept; sections the
 * new Style does not have are kept too but marked, so nothing the student wrote disappears silently. The personal mixer is
 * dropped when the tracks differ: it belongs to the old Style's tracks.
 */
export function switchStyle(project: StudioProject, choice: PublishedChoice, now: string): StudioProject {
  const { document } = choice;
  const sameMeter = document.meta.meter.numerator === project.style.meter.numerator && document.meta.meter.denominator === project.style.meter.denominator;
  const sameTracks = project.mixer && Object.keys(project.mixer.tracks).every(id => document.style.tracks.some(track => track.id === id));
  return {
    ...project, updatedAt: now,
    style: { styleId: choice.styleId, revision: choice.revision, name: document.meta.name, categoryName: choice.categoryName, meter: { ...document.meta.meter },
      ...(choice.contentHash ? { contentHash: choice.contentHash } : {}) },
    ...(sameMeter ? {} : { globalProgression: defaultBars(document), sections: defaultSections(document.style, defaultBars(document).length) }),
    ...(project.style.styleId === choice.styleId ? {} : { tempoBpm: document.meta.defaultTempoBpm }),
    mixer: sameTracks && project.style.styleId === choice.styleId ? project.mixer : undefined,
    loop: { mode: project.loop.mode === "section" ? "off" : project.loop.mode },
    variant: project.variant && project.style.styleId === choice.styleId && project.style.revision === choice.revision ? project.variant : undefined,
  };
}

// ---- mixer ---------------------------------------------------------------------------------------------------------------

/** The Admin Style Mix of the pinned revision, as the engine reads it. */
export function styleMixer(document: Playback): MixerSettings {
  return { masterGainDb: document.mixer.masterGainDb, tracks: document.mixer.tracks as Readonly<Record<string, TrackMix>> };
}

/** What the student hears: the personal mixer (or the Style Mix) plus this session's Solo, which is never stored. */
export function effectiveMixer(document: Playback, project: StudioProject, solo: ReadonlySet<string>): MixerSettings {
  const base = project.mixer ?? styleMixer(document);
  const tracks = Object.fromEntries(document.style.tracks.map(track => {
    const mix = mixForTrack(base, track);
    return [track.id, { ...mix, solo: solo.has(track.id) }];
  }));
  return { masterGainDb: base.masterGainDb, tracks, arrangerBus: { ...arrangerBusOf(base), solo: solo.has(arrangerBusId) } };
}

/**
 * What is played and exported: the heard mix with the tracks that cannot sound silenced. A track whose notes leave its sound's
 * range is never stretched unless the Admin allowed it for that track; the Studio then leaves that track out (for this playback
 * only — nothing is saved) instead of stopping the whole song.
 */
export function silenceTracks(mixer: MixerSettings, silenced: readonly string[]): MixerSettings {
  if (!silenced.length) return mixer;
  return { ...mixer, tracks: Object.fromEntries(Object.entries(mixer.tracks).map(([id, mix]) => [id, silenced.includes(id) ? { ...mix, mute: true } : mix])) };
}

export function changeTrackMix(document: Playback, project: StudioProject, trackId: string, edit: Partial<Omit<TrackMix, "solo">>): MixerSettings {
  const base = project.mixer ?? styleMixer(document);
  const track = document.style.tracks.find(item => item.id === trackId);
  const current = track ? mixForTrack(base, track) : base.tracks[trackId] ?? neutralMix;
  return persistentMixer({ ...base, masterGainDb: base.masterGainDb, tracks: { ...base.tracks, [trackId]: { ...current, ...edit, solo: false } } });
}

/** R18B: Volume, Pan and Mute of the Arranger Bus (the whole backing). Stored in the project; its Solo is session-only. */
export function changeArrangerBus(document: Playback, project: StudioProject, edit: Partial<Omit<TrackMix, "solo">>): MixerSettings {
  const base = project.mixer ?? styleMixer(document);
  return persistentMixer({ ...base, arrangerBus: { ...arrangerBusOf(base), ...edit, solo: false } });
}

export function changeMasterGain(document: Playback, project: StudioProject, gainDb: number): MixerSettings {
  const base = project.mixer ?? styleMixer(document);
  return persistentMixer({ ...base, masterGainDb: gainDb });
}

// ---- compile -------------------------------------------------------------------------------------------------------------

export interface TimelineEntry {
  readonly section: StudioSection;
  readonly index: number;
  readonly label: string;
  readonly bars: number;
  readonly startBar: number;
  readonly endBar: number;
  readonly harmony: boolean;
  readonly available: boolean;
}

/** The timeline as the student sees it, bar numbers counted from 1. A section the Style lacks still shows, marked unavailable. */
export function describeTimeline(style: StudioStyle, sections: readonly StudioSection[]): TimelineEntry[] {
  const capabilities = new Map(sectionCapabilities(style).map(capability => [capability.type, capability]));
  let bar = 0;
  return sections.map((section, index) => {
    const capability = capabilities.get(section.type);
    const bars = sectionBars(section, capability) * section.repeat;
    const entry = { section, index, label: sectionLabels[section.type], bars, startBar: bar + 1, endBar: bar + bars,
      harmony: capability?.harmony ?? section.type !== "intro", available: !!capability };
    bar += bars;
    return entry;
  });
}

export const engineSectionId = (section: StudioSection, pass: number) => pass === 0 ? section.id : `${section.id}~${pass + 1}`;

/** Start a slice with the harmony already sounding at its first beat, then keep the written changes and holds. */
function chordWindow(bars: readonly ChordBar[], offset: number, length: number): ChordBar[] {
  if (!bars.length) return [];
  const first = offset % bars.length;
  const result = Array.from({ length }, (_, at) => bars[(first + at) % bars.length]);
  if (result[0] && !result[0].chords.some(chord => chord.position === 1)) {
    for (let distance = 1; distance <= bars.length; distance += 1) {
      const previous = sortedChords(bars[(first + bars.length - distance) % bars.length]).at(-1);
      if (!previous) continue;
      result[0] = { chords: [{ ...previous, position: 1 }, ...result[0].chords] };
      break;
    }
  }
  return result;
}

export function inheritSectionChords(project: StudioProject, timeline: readonly TimelineEntry[]): StudioSection[] {
  let harmonicBar = 0;
  return timeline.map(({ section, harmony, bars }) => {
    if (!harmony) return section;
    const offset = harmonicBar;
    harmonicBar += bars;
    if (section.progression.length) return section;
    return { ...section, progression: chordWindow(project.globalProgression, offset, Math.min(bars, project.globalProgression.length)), continuousHarmony: true };
  });
}

export interface CompiledProject {
  readonly score: Arrangement;
  readonly project: Project;
  readonly timeline: readonly TimelineEntry[];
  /** Engine section id → the student's section id. */
  readonly owner: ReadonlyMap<string, string>;
}

export class ProjectError extends Error {
  constructor(message: string, readonly where: { readonly sectionId?: string; readonly bar?: number } = {}) {
    super(message);
    this.name = "ProjectError";
  }
}

/**
 * Student project → engine Project → Arrangement. Repeats become consecutive instances of the same section (the engine has no
 * repeat field; this changes nothing in it). In Section Mode every instance of a section gets that section's progression and
 * starts it from its first bar unless it was partitioned continuously from Global. Progressions can loop or be cut to the section length.
 */
export function compileProject(document: Playback, project: StudioProject, solo: ReadonlySet<string> = new Set()): CompiledProject {
  const { style } = document;
  const meter = document.meta.meter;
  if (meter.numerator !== project.style.meter.numerator || meter.denominator !== project.style.meter.denominator) {
    throw new ProjectError("Nhịp của Style không khớp với dự án.");
  }
  if (!Number.isFinite(project.tempoBpm) || project.tempoBpm < tempoRange[0] || project.tempoBpm > tempoRange[1]) {
    throw new ProjectError(`Tempo cần từ ${tempoRange[0]} đến ${tempoRange[1]} BPM.`);
  }
  if (!project.sections.length) throw new ProjectError("Thêm ít nhất một đoạn vào cấu trúc bài.");
  const timeline = describeTimeline(style, project.sections);
  const missing = timeline.find(entry => !entry.available);
  if (missing) throw new ProjectError(`${missing.label} (đoạn ${missing.index + 1}) không có trong Style ${document.meta.name}. Xóa đoạn này hoặc chọn Style khác.`, { sectionId: missing.section.id });
  const owner = new Map<string, string>();
  const instances: SectionInstance[] = [];
  for (const entry of timeline) {
    const { section } = entry;
    if (!Number.isSafeInteger(section.repeat) || section.repeat < 1 || section.repeat > maxRepeat) {
      throw new ProjectError(`${entry.label}: số lần lặp cần từ 1 đến ${maxRepeat}.`, { sectionId: section.id });
    }
    if (isMain(section.type) && section.bars !== undefined && (!Number.isSafeInteger(section.bars) || section.bars < 1 || section.bars > maxMainBars)) {
      throw new ProjectError(`${entry.label}: số ô cần từ 1 đến ${maxMainBars}.`, { sectionId: section.id });
    }
    for (let pass = 0; pass < section.repeat; pass++) {
      const id = engineSectionId(section, pass);
      owner.set(id, section.id);
      instances.push({ id, type: section.type, ...(isMain(section.type) && section.bars !== undefined ? { bars: section.bars } : {}) });
    }
  }
  const harmonic = timeline.filter(entry => entry.harmony);
  let harmony: Harmony;
  if (project.harmonyMode === "global") {
    if (harmonic.length) {
      const issues = progressionIssues(project.globalProgression, meter);
      if (issues.length) throw new ProjectError(`Vòng hợp âm chung · ${issues[0]}`);
    }
    harmony = { mode: "global", progression: harmonic.length ? toProgression(project.globalProgression, meter) : { bars: 0, changes: [] } };
  } else {
    const progressions: Record<string, SectionProgression> = {};
    for (const entry of harmonic) {
      const { section } = entry;
      const issues = progressionIssues(section.progression, meter);
      if (issues.length) throw new ProjectError(`${entry.label} (đoạn ${entry.index + 1}) · ${issues[0]}`, { sectionId: section.id });
      const passBars = entry.bars / section.repeat;
      for (let pass = 0; pass < section.repeat; pass++) {
        const bars = section.continuousHarmony ? chordWindow(section.progression, pass * passBars, passBars) : section.progression;
        const progression = toProgression(bars, meter);
        progressions[engineSectionId(section, pass)] = { ...progression, fit: progression.bars === passBars ? "exact" : "repeat" };
      }
    }
    harmony = { mode: "section", progressions };
  }
  const engineProject: Project = {
    schemaVersion: 1, id: project.id, title: project.title, revision: 1, style: { id: style.id, revision: style.revision },
    tempoBpm: project.tempoBpm, transposeSemitones: project.transposeSemitones, sections: instances, harmony,
    mixer: effectiveMixer(document, project, solo),
  };
  let score: Arrangement;
  try {
    score = compileArrangement(style, engineProject);
  } catch (error) {
    const location = (error as { location?: { sectionId?: string; bar: number } }).location;
    const sectionId = location?.sectionId ? owner.get(location.sectionId) : undefined;
    throw new ProjectError((error as Error).message.replace(/Đoạn [^\s:·]+/, () => {
      const entry = timeline.find(item => item.section.id === sectionId);
      return entry ? `${entry.label} (đoạn ${entry.index + 1})` : "Đoạn";
    }), { ...(sectionId ? { sectionId } : {}), ...(location ? { bar: location.bar } : {}) });
  }
  return { score, project: engineProject, timeline, owner };
}

export function durationSeconds(score: Arrangement, tempoBpm: number): number {
  return score.durationTicks * secondsPerTick(tempoBpm);
}

export function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Loop region in ticks for the transport, from the project's loop choice. */
export function loopRange(compiled: CompiledProject, loop: StudioProject["loop"]): { startTick: number; endTick: number } | undefined {
  const { score } = compiled;
  if (loop.mode === "song") return { startTick: 0, endTick: score.durationTicks };
  if (loop.mode !== "section" || !loop.sectionId) return undefined;
  const spans = score.sections.filter(span => compiled.owner.get(span.id) === loop.sectionId);
  if (!spans.length) return undefined;
  return { startTick: spans[0].startTick, endTick: spans[spans.length - 1].endTick };
}

/** Where the playhead is, for the transport and the editors. */
export function describePosition(compiled: CompiledProject, tick: number, transpose: number) {
  const { score } = compiled;
  const inSong = Math.min(score.durationTicks - 1, Math.max(0, Math.floor(tick)));
  const span = score.sections.find(item => inSong >= item.startTick && inSong < item.endTick) ?? score.sections[0];
  const sectionId = compiled.owner.get(span.id) ?? span.id;
  const harmonic = span.harmonyStartTick < span.harmonyEndTick;
  const chordSpan = harmonic ? score.chords.find(item => inSong >= item.startTick && inSong < item.endTick) : undefined;
  const entry = compiled.timeline.find(item => item.section.id === sectionId);
  const barInSection = Math.floor((inSong - span.startTick) / score.barTicks);
  const pass = Math.max(0, Number(span.id.split("~")[1] ?? 1) - 1);
  // Which bar of WHICH progression sounds now: Global counts the continuous harmony timeline, Section counts from the section's start.
  const progressionBar = !harmonic ? undefined : compiled.project.harmony.mode === "global"
    ? Math.floor((span.harmonyStartTick + inSong - span.startTick) / score.barTicks)
    : entry?.section.continuousHarmony ? barInSection + pass * span.bars : barInSection;
  return {
    sectionId, sectionLabel: entry?.label ?? "", pass: pass + 1, harmonic,
    chord: chordSpan ? heardSymbol(chordSpan.chord.rawSymbol, transpose) : undefined,
    bar: Math.floor(inSong / score.barTicks) + 1,
    beat: Math.floor(inSong % score.barTicks / score.beatTicks) + 1,
    progressionBar,
  };
}

// ---- reading a stored project -------------------------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown, max = 200): value is string => typeof value === "string" && value.length <= max;
const isInt = (value: unknown, low: number, high: number): value is number => Number.isSafeInteger(value) && (value as number) >= low && (value as number) <= high;

function readBars(value: unknown, where: string): ChordBar[] {
  if (!Array.isArray(value) || value.length > maxBarsInProgression) throw new Error(`${where}: vòng hợp âm không hợp lệ.`);
  return value.map(bar => {
    if (!isRecord(bar) || !Array.isArray(bar.chords) || bar.chords.length > 16) throw new Error(`${where}: ô hợp âm không hợp lệ.`);
    return { chords: bar.chords.map(chord => {
      if (!isRecord(chord) || !isText(chord.symbol, 24) || !isInt(chord.position, 1, 64)) throw new Error(`${where}: hợp âm không hợp lệ.`);
      return { symbol: chord.symbol, position: chord.position };
    }) };
  });
}

function readMix(value: unknown): MixerSettings | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || typeof value.masterGainDb !== "number" || !Number.isFinite(value.masterGainDb) || !isRecord(value.tracks)) throw new Error("Mixer của dự án không hợp lệ.");
  const tracks: Record<string, TrackMix> = {};
  for (const [id, mix] of Object.entries(value.tracks)) {
    if (!isRecord(mix) || typeof mix.gainDb !== "number" || !Number.isFinite(mix.gainDb) || typeof mix.pan !== "number" || !Number.isFinite(mix.pan) ||
        mix.pan < -1 || mix.pan > 1 || typeof mix.mute !== "boolean") throw new Error("Mixer của dự án không hợp lệ.");
    tracks[id] = { gainDb: mix.gainDb, pan: mix.pan, mute: mix.mute, solo: false };
  }
  let arrangerBus: TrackMix | undefined;
  if (value.arrangerBus !== undefined) {
    const bus = value.arrangerBus;
    if (!isRecord(bus) || typeof bus.gainDb !== "number" || !Number.isFinite(bus.gainDb) || typeof bus.pan !== "number" || !Number.isFinite(bus.pan) || bus.pan < -1 || bus.pan > 1 || typeof bus.mute !== "boolean") throw new Error("Mixer của dự án không hợp lệ.");
    arrangerBus = { gainDb: bus.gainDb, pan: bus.pan, mute: bus.mute, solo: false };
  }
  return { masterGainDb: value.masterGainDb, tracks, ...(arrangerBus ? { arrangerBus } : {}) };
}

/** Validates a project read from storage or from a file. Solo is always dropped. Unknown fields are ignored. */
export function readProject(value: unknown): StudioProject {
  if (!isRecord(value) || value.format !== projectFormat) throw new Error("Đây không phải tệp dự án Arranger Studio.");
  if (value.schemaVersion !== 1 && value.schemaVersion !== projectSchemaVersion) throw new Error("This project file version is not supported.");
  const style = value.style;
  if (!isText(value.id, 80) || !value.id || !isText(value.title, 120) || !isText(value.createdAt, 40) || !isText(value.updatedAt, 40) || !isRecord(style) ||
      !isText(style.styleId, 120) || !isInt(style.revision, 1, 1e9) || !isText(style.name, 200) || !isText(style.categoryName, 200) || !isRecord(style.meter) ||
      !isInt(style.meter.numerator, 1, 32) || !isInt(style.meter.denominator, 1, 32)) throw new Error("Thông tin dự án không hợp lệ.");
  if (typeof value.tempoBpm !== "number" || !Number.isFinite(value.tempoBpm) || value.tempoBpm < tempoRange[0] || value.tempoBpm > tempoRange[1] ||
      !isInt(value.transposeSemitones, transposeRange[0], transposeRange[1]) || (value.harmonyMode !== "global" && value.harmonyMode !== "section")) {
    throw new Error("Tempo, dịch giọng hoặc chế độ hòa âm không hợp lệ.");
  }
  if (!Array.isArray(value.sections) || value.sections.length > 256) throw new Error("Cấu trúc bài không hợp lệ.");
  const ids = new Set<string>();
  const sections = value.sections.map((section, index): StudioSection => {
    if (!isRecord(section) || !isText(section.id, 80) || !section.id || ids.has(section.id) || !sectionOrder.includes(section.type as StudioSectionType) ||
        !isInt(section.repeat, 1, maxRepeat) || (section.bars !== undefined && (!isInt(section.bars, 1, maxMainBars) || !isMain(section.type as StudioSectionType)))) {
      throw new Error(`Đoạn ${index + 1} của dự án không hợp lệ.`);
    }
    ids.add(section.id);
    return { id: section.id, type: section.type as StudioSectionType, ...(section.bars !== undefined ? { bars: section.bars as number } : {}),
      repeat: section.repeat, progression: readBars(section.progression ?? [], `Đoạn ${index + 1}`),
      ...(section.continuousHarmony === true ? { continuousHarmony: true } : {}) };
  });
  const loop = isRecord(value.loop) && (value.loop.mode === "off" || value.loop.mode === "song" || value.loop.mode === "section") ? value.loop : { mode: "off" };
  const countIn = value.countInBars === 1 || value.countInBars === 2 ? value.countInBars : 0;
  const mixer = readMix(value.mixer);
  // Schema 1 (R17 and earlier): one MIDI performance and one audio take become a MIDI track and an Audio track, nothing is lost.
  const tracks = value.schemaVersion === 1
    ? migrateV1(readPerformance(value.performance, isPerformanceInstrument), readAudioTake(value.audioTake))
    : readTrackSet(value, isPerformanceInstrument);
  const variant = readStoredVariant(value.variant, style.styleId);
  return {
    format: projectFormat, schemaVersion: projectSchemaVersion, id: value.id, title: value.title, createdAt: value.createdAt, updatedAt: value.updatedAt,
    style: { styleId: style.styleId, revision: style.revision, name: style.name, categoryName: style.categoryName,
      meter: { numerator: style.meter.numerator, denominator: style.meter.denominator }, ...(isText(style.contentHash, 128) ? { contentHash: style.contentHash } : {}) },
    tempoBpm: value.tempoBpm, transposeSemitones: value.transposeSemitones, harmonyMode: value.harmonyMode,
    globalProgression: readBars(value.globalProgression, "Vòng hợp âm chung"), sections,
    ...(mixer ? { mixer } : {}),
    loop: { mode: loop.mode as LoopMode, ...(loop.mode === "section" && isText(loop.sectionId, 80) && ids.has(loop.sectionId) ? { sectionId: loop.sectionId } : {}) },
    metronome: value.metronome === true, countInBars: countIn,
    recTracks: tracks.recTracks, clips: tracks.clips,
    ...(variant ? { variant } : {}),
  };
}

/** What is written to storage or a file: Solo never appears. */
export function storedProject(project: StudioProject): StudioProject {
  return project.mixer ? { ...project, mixer: persistentMixer(project.mixer) } : project;
}
