export const PPQ = 960;
export const sectionTypes = ["intro", "main-a", "main-b", "fill", "outro"] as const;
export type SectionType = (typeof sectionTypes)[number];
export type TrackRole = "drum" | "bass" | "comp";
export type DrumHit = "kick" | "snare" | "hi-hat-closed" | "hi-hat-open" | "crash" | "tom";

export interface Ref {
  readonly id: string;
  readonly revision: string;
}

export interface StyleTrack {
  readonly id: string;
  readonly role: TrackRole;
  readonly instrumentId: string;
  readonly range?: readonly [number, number];
}

interface PatternTiming {
  readonly trackId: string;
  readonly tick: number;
  readonly durationTicks: number;
  readonly velocity: number;
}

export type PatternEvent = PatternTiming & (
  | { readonly kind: "hit"; readonly hit: DrumHit }
  | { readonly kind: "bass"; readonly choice: "root-or-slash" }
  | { readonly kind: "bass"; readonly choice: "lead-to-next-bass" }
  | { readonly kind: "bass"; readonly choice: "degree"; readonly degree: string }
  | { readonly kind: "voicing"; readonly shape: "close" | "open" }
);

export interface StyleSection {
  readonly patternBars: number;
  readonly events: readonly PatternEvent[];
}

export interface Style extends Ref {
  readonly schemaVersion: 1;
  readonly title: string;
  readonly ppq: typeof PPQ;
  readonly meter: { readonly numerator: number; readonly denominator: number };
  readonly defaultTempoBpm: number;
  readonly soundPack: Ref;
  readonly tracks: readonly StyleTrack[];
  readonly sections: Readonly<Record<SectionType, StyleSection>>;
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
