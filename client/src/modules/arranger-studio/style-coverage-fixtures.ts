import type { CasmRegion, CasmRule } from "./casm";
import type { SffNote, SffSource, SffSourceSection, SffSourceTrack } from "./sff-style";

/**
 * R14 · Synthetic Styles for coverage tests. Built by code from the PROFILE of the problem (which kit programs and which drum keys real
 * Yamaha styles use), never from a real file: no musical data of any Yamaha style is in the repository.
 */

const region: CasmRegion = { ntr: 1, ntt: 2, bass: false, highKey: 11, noteLimit: [0, 127], rtr: 3 };
export const casmRule = (source: number): CasmRule => ({ source, destination: source, sourceRoot: 0, sourceChordType: 2, centralBounds: [0, 127],
  enabledRootBits: Array.from({ length: 12 }, (_, i) => i), enabledChordBits: Array.from({ length: 34 }, (_, i) => i),
  regions: { low: region, central: region, high: region } });

export const sectionTicks = 7680;
const drumTrack = (channel: number, program: number): SffSourceTrack => ({ selector: `0:${channel}`, sourceChannel: channel, bankAndProgram0: [[127, 0, program]], roleLabels: ["RHY"] });
const pitchedTrack = (voice: readonly [number, number, number]): SffSourceTrack => ({ selector: "0:3", sourceChannel: 3, bankAndProgram0: [voice] });
const noteAt = (channel: number, pitch: number, index: number): SffNote => ({ track: 0, channel, pitch, start: (index * 37) % (sectionTicks - 500), end: (index * 37) % (sectionTicks - 500) + 120, velocity: 70 });

function section(name: string, startTick: number, tracks: readonly SffSourceTrack[], notes: readonly SffNote[]): SffSourceSection {
  return { name, startTick, endTick: startTick + sectionTicks, bars: 1, meter: [4, 4], bpm: 96, tracks, notes,
    casm: { rules: tracks.map(track => casmRule(track.sourceChannel)), unsupportedRules: [] } };
}
export const makeSource = (sections: readonly SffSourceSection[], sha256 = "synthetic-r14"): SffSource =>
  ({ format: "SFF GE", ppq: 1920, sha256, playbackAuthorized: true, sections, warnings: [] });

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** The ten keys the old table knew. */
export const oldKeys = [36, 38, 40, 42, 44, 45, 46, 47, 49, 54];
/** Keys Yamaha styles really use that the old table did not know (General MIDI percussion). */
export const gmExtraKeys = [35, 37, 39, 41, 43, 48, 50, 51, 52, 53, 55, 56, 57, ...range(59, 70), 75, 80, 81];
/** Keys outside GM 35–81. */
export const outsideKeys = [26, 27, 28, 29, 31, 32, 33, 34, 82, 86];

export interface DrumProfile { readonly program: number; readonly keys: readonly number[]; readonly notesPerKey: number }

/**
 * Fifteen drum tracks shaped like the measured problem: kit programs 0 (×7), 1 (×2), 40 (×2), 59 (×1), 86 (×3); seven of them the
 * Standard Kit; keys beyond the old ten; a few extras outside GM. The note counts are synthetic.
 */
export const drumProfiles: readonly DrumProfile[] = [
  { program: 0, keys: oldKeys, notesPerKey: 40 }, { program: 0, keys: [...oldKeys, 35, 37, 41, 43, 48, 50, 51, 52, 55, 57], notesPerKey: 30 },
  { program: 0, keys: [...oldKeys, 51, 53, 59, 33], notesPerKey: 36 }, { program: 0, keys: [...oldKeys, 37, 39, 56, 82, 31], notesPerKey: 28 },
  { program: 0, keys: [...oldKeys, ...range(60, 70), 75], notesPerKey: 14 }, { program: 0, keys: [36, 38, 42, 44, 46, 33, 34], notesPerKey: 45 },
  { program: 0, keys: [...oldKeys, 35, 41, 43, 48, 50, 80, 81], notesPerKey: 25 },
  { program: 1, keys: [...oldKeys, 35, 37, 51, 59], notesPerKey: 34 }, { program: 1, keys: [...oldKeys, 41, 43, 48, 50, 26, 27], notesPerKey: 30 },
  { program: 40, keys: [36, 38, 42, 46, 44, 37, 51], notesPerKey: 40 }, { program: 40, keys: [...oldKeys, 39, 53, 55, 57, 28, 29], notesPerKey: 26 },
  { program: 59, keys: [...oldKeys, ...range(60, 69), 56, 70], notesPerKey: 18 },
  { program: 86, keys: [36, 38, 42, 46, 35, 37, 33], notesPerKey: 44 }, { program: 86, keys: [...oldKeys, 41, 43, 52, 53, 32, 34], notesPerKey: 28 },
  { program: 86, keys: [...oldKeys, 35, 48, 50, 86, 33], notesPerKey: 32 },
];

/** One section holding all fifteen drum channels (channels 1–16 minus the melodic ones are enough for a fixture). */
export function drumStyle(profiles: readonly DrumProfile[] = drumProfiles): SffSource {
  const tracks = profiles.map((profile, index) => drumTrack(index + 1, profile.program));
  const notes = profiles.flatMap((profile, index) => profile.keys.flatMap((pitch, keyIndex) =>
    Array.from({ length: profile.notesPerKey }, (_, i) => noteAt(index + 1, pitch, keyIndex * 97 + i))));
  return makeSource([section("Main A", 0, tracks, notes)]);
}

/** Ninety-three voice sets in the shape of real Yamaha selections: almost all with a variant LSB (107–123), a few exact approved banks. */
export function voiceSets(): readonly (readonly [number, number, number])[] {
  const sets: [number, number, number][] = [[0, 0, 0], [0, 0, 24], [0, 0, 33], [0, 0, 48], [0, 0, 65], [0, 114, 33], [0, 110, 27], [0, 113, 0]];
  const programs = [...range(0, 7), ...range(16, 51), ...range(56, 103)];
  for (let i = 0; sets.length < 93; i += 1) {
    const program = programs[(i * 7) % programs.length]!;
    const lsb = 107 + (i % 17);
    const msb = i % 11 === 10 ? 121 : 0;
    if (!sets.some(([m, l, p]) => m === msb && l === lsb && p === program) && !(msb === 0 && lsb === 114 && program === 33) && !(msb === 0 && lsb === 110 && program === 27) && !(msb === 0 && lsb === 113 && program === 0)) sets.push([msb, lsb, program]);
  }
  return sets;
}

export function voiceStyle(sets: readonly (readonly [number, number, number])[] = voiceSets()): SffSource {
  return makeSource(sets.map((voice, index) => section(`Voice ${index}`, index * sectionTicks, [pitchedTrack(voice)], [noteAt(3, 60, 0)])));
}
