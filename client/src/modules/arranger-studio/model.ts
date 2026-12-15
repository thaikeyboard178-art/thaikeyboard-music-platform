import type { CasmRule } from "./casm";

export const PPQ = 960;
export const prototypeSectionTypes = ["intro", "main-a", "main-b", "fill", "outro"] as const;
export const sectionTypes = ["intro", "main-a", "main-b", "fill-a", "fill-b", "outro"] as const;
type PrototypeSectionType = (typeof prototypeSectionTypes)[number];
export type StudioSectionType = (typeof sectionTypes)[number];
export type SectionType = StudioSectionType | PrototypeSectionType;

export interface Ref {
  readonly id: string;
  readonly revision: string;
}

export interface StringLayout {
  readonly tuning: readonly number[];
  readonly maxFret: number;
  readonly maxSpan: number;
}

export interface StyleTrack {
  readonly id: string;
  readonly role: string;
  readonly label?: string;
  readonly instrumentId: string;
  readonly range?: readonly [number, number];
  readonly defaultMix?: TrackMix;
  readonly strings?: StringLayout;
}

interface PatternTiming {
  readonly trackId: string;
  readonly tick: number;
  readonly durationTicks: number;
  readonly velocity: number;
  readonly articulation?: string;
}

export type PatternEvent = PatternTiming & (
  | { readonly kind: "hit"; readonly hit: string; readonly rule?: CasmRule }
  | { readonly kind: "casm-note"; readonly sourceMidi: number; readonly rule: CasmRule; readonly fixedMidi?: true }
  | { readonly kind: "bass"; readonly choice: "root-or-slash" }
  | { readonly kind: "bass"; readonly choice: "lead-to-next-bass" }
  | { readonly kind: "bass"; readonly choice: "degree"; readonly degree: string; readonly sourceMidi?: number }
  | { readonly kind: "voicing"; readonly shape: "close" | "open" }
  | { readonly kind: "degree"; readonly degree: string; readonly sourceMidi?: number }
  | { readonly kind: "strum"; readonly direction: "down" | "up"; readonly spacingTicks: number }
);

export interface StyleSection {
  readonly patternBars: number;
  readonly trackPatternBars?: Readonly<Record<string, number>>;
  readonly events: readonly PatternEvent[];
}

interface StyleBase extends Ref {
  readonly title: string;
  readonly ppq: typeof PPQ;
  readonly meter: { readonly numerator: number; readonly denominator: number };
  readonly defaultTempoBpm: number;
  readonly soundPack: Ref;
  readonly tracks: readonly StyleTrack[];
}

export type PrototypeStyle = StyleBase & {
  readonly schemaVersion: 1;
  readonly sections: Readonly<Record<PrototypeSectionType, StyleSection>>;
};

export type StudioStyle = StyleBase & {
  readonly schemaVersion: 2;
  readonly sections: Readonly<Record<StudioSectionType, StyleSection>>;
};

export type Style = PrototypeStyle | StudioStyle;

export function styleSection(style: Style, type: SectionType): StyleSection | undefined {
  const sections: Readonly<Partial<Record<SectionType, StyleSection>>> = style.sections;
  return Object.hasOwn(sections, type) ? sections[type] : undefined;
}

export function usesHarmony(style: Style, type: SectionType): boolean {
  return style.schemaVersion === 1 || type !== "intro";
}

export interface SectionInstance {
  readonly id: string;
  readonly type: SectionType;
  readonly bars?: number;
}

export interface ChordChange {
  readonly bar: number;
  readonly tickInBar: number;
  readonly symbol: string;
}

export interface Progression {
  readonly bars: number;
  readonly changes: readonly ChordChange[];
}

export interface SectionProgression extends Progression {
  readonly fit: "exact" | "repeat";
}

export type Harmony =
  | { readonly mode: "global"; readonly progression: Progression }
  | { readonly mode: "section"; readonly progressions: Readonly<Record<string, SectionProgression>> };

export interface TrackMix {
  readonly gainDb: number;
  readonly pan: number;
  readonly mute: boolean;
  readonly solo: boolean;
}

export interface MixerSettings {
  readonly masterGainDb: number;
  readonly tracks: Readonly<Record<string, TrackMix>>;
  /** R18B: the Arranger Bus, one strip for the whole backing (every Style instrument) before it reaches the Master. Absent = neutral. */
  readonly arrangerBus?: TrackMix;
}

/** The student's own tracks (MIDI and Audio) have strips with this prefix; every other strip belongs to the Style, so to the Arranger Bus. */
export const userStripPrefix = "rec-";
export const isUserStrip = (stripId: string) => stripId.startsWith(userStripPrefix);
/** Session-only Solo id of the Arranger Bus. */
export const arrangerBusId = "@arranger-bus";
const neutralBus: TrackMix = { gainDb: 0, pan: 0, mute: false, solo: false };
export const arrangerBusOf = (settings: MixerSettings): TrackMix => settings.arrangerBus ?? neutralBus;

/**
 * Whether a strip is heard once Mute and Solo are applied, for the Style's instruments and the student's tracks alike (one rule for playback,
 * WAV/MP3 and MIDI export). Solo on the Arranger Bus lets the whole backing through unless one of its instruments is soloed too, in which
 * case only that instrument; Solo on the student's strip silences the backing unless the bus (or an instrument of it) is soloed.
 */
export function stripAudible(settings: MixerSettings, stripId: string, mix: TrackMix): boolean {
  if (mix.mute) return false;
  const bus = arrangerBusOf(settings);
  const busSolo = bus.solo && !bus.mute;
  let innerSolo = false;
  let userSolo = false;
  for (const [id, other] of Object.entries(settings.tracks)) if (other.solo && !other.mute) { if (isUserStrip(id)) userSolo = true; else innerSolo = true; }
  if (!busSolo && !innerSolo && !userSolo) return true;
  return isUserStrip(stripId) ? mix.solo : mix.solo || (busSolo && !innerSolo);
}

const neutralTrackMix: TrackMix = { gainDb: 0, pan: 0, mute: false, solo: false };

export function mixForTrack(settings: MixerSettings, track: StyleTrack): TrackMix {
  if (Object.hasOwn(settings.tracks, track.id)) return settings.tracks[track.id];
  return track.defaultMix ?? neutralTrackMix;
}

export interface TickRange {
  readonly startTick: number;
  readonly endTick: number;
}

export interface Project {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly title: string;
  readonly revision: number;
  readonly style: Ref;
  readonly tempoBpm: number;
  readonly transposeSemitones: number;
  readonly sections: readonly SectionInstance[];
  readonly harmony: Harmony;
  readonly mixer: MixerSettings;
  readonly loop?: TickRange;
}

export function isMain(type: SectionType): boolean {
  return type === "main-a" || type === "main-b";
}

export function sameRef(left: Ref, right: Ref): boolean {
  return left.id === right.id && left.revision === right.revision;
}
