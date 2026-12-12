/**
 * MT-05V2.R16 · Fixture Styles for the generator's tests: hand-written in code (not imported from any file), one per style group.
 * Pop Rock / Funk (16th feel), Ballad (the master Acoustic Pop style) and Latin / Jazz (bossa, with a triplet-free clave and walking bass).
 * They exercise the generator; they are not part of the Style library.
 */
import { PPQ, type PatternEvent, type StudioStyle, type StyleSection, type StyleTrack } from "../model";
import { acousticPopMaster } from "../acoustic-pop-master";

const tk = (beat: number) => Math.round(beat * PPQ);
const BAR = 4 * PPQ;
type Row = readonly [beat: number, length: number, velocity: number];

function bars(count: number, make: (bar: number) => PatternEvent[]): StyleSection {
  return { patternBars: count, events: Array.from({ length: count }, (_, b) => make(b).map(e => ({ ...e, tick: e.tick + b * BAR }))).flat() };
}
const hit = (trackId: string, name: string, beat: number, velocity: number): PatternEvent => ({ trackId, kind: "hit", hit: name, tick: tk(beat), durationTicks: 120, velocity });
const bassNote = (beat: number, length: number, velocity: number, choice: "root-or-slash" | "lead-to-next-bass" = "root-or-slash"): PatternEvent =>
  ({ trackId: "BASS", kind: "bass", choice, tick: tk(beat), durationTicks: tk(length), velocity });
const voicing = (trackId: string, [beat, length, velocity]: Row, shape: "close" | "open" = "close"): PatternEvent => ({ trackId, kind: "voicing", shape, tick: tk(beat), durationTicks: tk(length), velocity });
const strum = (trackId: string, [beat, length, velocity]: Row, direction: "down" | "up"): PatternEvent =>
  ({ trackId, kind: "strum", articulation: "pluck", direction, spacingTicks: direction === "down" ? 22 : 18, tick: tk(beat), durationTicks: tk(length), velocity });
const degree = (trackId: string, [beat, length, velocity]: Row, d: string, articulation: "pluck" | "arco" = "pluck"): PatternEvent =>
  ({ trackId, kind: "degree", articulation, degree: d, tick: tk(beat), durationTicks: tk(length), velocity });

const mix = (gainDb: number, pan = 0) => ({ gainDb, pan, mute: false, solo: false });
const track = (id: string, role: StyleTrack["role"], label: string, instrumentId: string, gainDb: number, extra: Partial<StyleTrack> = {}): StyleTrack =>
  ({ id, role, label, instrumentId, defaultMix: mix(gainDb), ...extra });
const guitarStrings = { tuning: [40, 45, 50, 55, 59, 64], maxFret: 12, maxSpan: 4 } as const;

// ---- Funk Pop Rock, 100 BPM, 16th feel ---------------------------------------------------------------------------------------
const hats16 = (v: readonly number[]) => v.map((velocity, i) => hit("DRM", "hi-hat-closed", i / 4, velocity));
const funkMain = (variation: number): PatternEvent[] => [
  ...hats16([88, 40, 62, 44, 84, 42, 64, 46, 88, 40, 62, 44, 84, 42, 66, variation ? 70 : 48]),
  hit("DRM", "kick", 0, 108), hit("DRM", "kick", 0.75, 80), hit("DRM", "kick", 2.25, 92), hit("DRM", "kick", variation ? 3.25 : 2.75, 84),
  hit("DRM", "snare", 1, 104), hit("DRM", "snare", 3, 106), hit("DRM", "snare", 1.75, 38), hit("DRM", "snare", 3.5, 36),
  bassNote(0, 0.5, 104), bassNote(0.75, 0.25, 82), bassNote(1.5, 0.25, 74), bassNote(2.25, 0.5, 96), bassNote(2.75, 0.25, 78), bassNote(variation ? 3.25 : 3.5, 0.5, 90, "lead-to-next-bass"),
  strum("GTR", [0.5, 0.2, 80], "down"), strum("GTR", [0.75, 0.2, 60], "up"), strum("GTR", [1.5, 0.2, 84], "down"), strum("GTR", [1.75, 0.2, 58], "up"),
  strum("GTR", [2.5, 0.2, 80], "down"), strum("GTR", [3.25, 0.2, 62], "up"), strum("GTR", [3.5, 0.2, 86], "down"),
  voicing("EP", [0, 0.45, 70]), voicing("EP", [1.5, 0.3, 66]), voicing("EP", [2.75, 0.3, 64]),
  degree("ORG", [0, 3.9, 50], "1", "arco"), degree("ORG", [0, 3.9, 46], "5", "arco"),
];
const funkMainB = (variation: number): PatternEvent[] => [
  ...hit16Ride(),
  hit("DRM", "kick", 0, 112), hit("DRM", "kick", 0.5, 88), hit("DRM", "kick", 1.75, 90), hit("DRM", "kick", 2.5, 96), hit("DRM", "kick", 3.25, 84),
  hit("DRM", "snare", 1, 112), hit("DRM", "snare", 3, 112), hit("DRM", "snare", 2.75, 40),
  ...(variation === 3 ? [hit("DRM", "high-tom", 3.5, 90), hit("DRM", "mid-tom", 3.75, 96)] : [hit("DRM", "crash", 0, 78)]),
  bassNote(0, 0.5, 110), bassNote(0.5, 0.25, 90), bassNote(1.25, 0.25, 76), bassNote(1.75, 0.5, 98), bassNote(2.5, 0.5, 100), bassNote(3.25, 0.5, 88, "lead-to-next-bass"),
  strum("GTR", [0, 0.2, 92], "down"), strum("GTR", [0.5, 0.2, 76], "up"), strum("GTR", [0.75, 0.2, 90], "down"), strum("GTR", [1.5, 0.2, 94], "down"),
  strum("GTR", [2, 0.2, 76], "up"), strum("GTR", [2.5, 0.2, 94], "down"), strum("GTR", [3.25, 0.2, 80], "up"),
  voicing("EP", [0, 0.6, 76], "open"), voicing("EP", [1.75, 0.4, 70]), voicing("EP", [2.5, 0.5, 74], "open"),
  degree("ORG", [0, 1.9, 56], "1", "arco"), degree("ORG", [2, 1.9, 56], "5", "arco"),
];
function hit16Ride(): PatternEvent[] { return Array.from({ length: 8 }, (_, i) => hit("DRM", "hi-hat-closed", i / 2, i % 2 ? 66 : 92)); }

export const funkPopRockFixture: StudioStyle = {
  schemaVersion: 2, id: "fixture-funk-pop-rock", revision: "1", title: "Funk Pop Rock (fixture)", ppq: PPQ,
  meter: { numerator: 4, denominator: 4 }, defaultTempoBpm: 100, soundPack: { id: "fixture", revision: "1" },
  tracks: [
    track("DRM", "primary-rhythm", "Drums", "acoustic-kit", -4),
    track("BASS", "bass", "Bass", "fingered-electric-bass", -6, { range: [28, 43] }),
    track("GTR", "primary-chord", "Guitar", "clean-electric-guitar", -9, { range: [40, 76], strings: guitarStrings }),
    track("EP", "secondary-chord", "Electric piano", "dx-electric-piano", -9, { range: [48, 84] }),
    track("ORG", "harmonic-background", "Organ", "rock-organ", -14, { range: [48, 76] }),
  ],
  sections: {
    intro: bars(1, () => [hit("DRM", "kick", 0, 100), hit("DRM", "snare", 1, 96), hit("DRM", "kick", 2, 100), hit("DRM", "snare", 3, 98), hit("DRM", "hi-hat-closed", 0, 80), hit("DRM", "hi-hat-closed", 2, 80)]),
    "main-a": bars(4, b => funkMain(b % 2)),
    "main-b": bars(4, b => funkMainB(b)),
    "fill-a": bars(1, () => [hit("DRM", "kick", 0, 104), hit("DRM", "snare", 1, 100), hit("DRM", "snare", 2.5, 90), hit("DRM", "snare", 3, 104), hit("DRM", "high-tom", 3.25, 92), hit("DRM", "mid-tom", 3.5, 96), hit("DRM", "low-tom", 3.75, 100), bassNote(0, 1, 96), bassNote(2.5, 1, 92), strum("GTR", [0, 0.3, 90], "down"), strum("GTR", [3, 0.3, 94], "down")]),
    "fill-b": bars(1, () => [hit("DRM", "kick", 0, 108), hit("DRM", "snare", 1, 108), hit("DRM", "snare", 2, 104), hit("DRM", "high-tom", 2.5, 100), hit("DRM", "mid-tom", 3, 104), hit("DRM", "low-tom", 3.5, 108), hit("DRM", "crash", 3.75, 110), bassNote(0, 1.5, 100), bassNote(2.5, 1, 100)]),
    outro: bars(1, () => [hit("DRM", "kick", 0, 104), hit("DRM", "crash", 0, 96), bassNote(0, 3.9, 90), strum("GTR", [0, 3.5, 84], "down"), voicing("EP", [0, 3.8, 70], "open")]),
  },
};

// ---- Bossa nova / Latin jazz, 120 BPM ----------------------------------------------------------------------------------------
const bossaDrums = (variation: number): PatternEvent[] => [
  hit("DRM", "kick", 0, 90), hit("DRM", "kick", 1.5, 78), hit("DRM", "kick", 2, 86), hit("DRM", "kick", 3.5, 76),
  hit("DRM", "side-stick", 0, 76), hit("DRM", "side-stick", 1.5, 70), hit("DRM", "side-stick", 3, 72), hit("DRM", "side-stick", variation ? 3.5 : 2.5, 66),
  ...Array.from({ length: 8 }, (_, i) => hit("DRM", "hi-hat-closed", i / 2, i % 2 ? 46 : 62)),
  hit("DRM", "hi-hat-pedal", 1, 56), hit("DRM", "hi-hat-pedal", 3, 56),
];
const bossaBass = (variation: number): PatternEvent[] => [
  bassNote(0, 1.4, 86), bassNote(1.5, 0.45, 70), bassNote(2, 1.4, 84), bassNote(variation ? 3.25 : 3.5, 0.45, 72, "lead-to-next-bass"),
];
const bossaComp = (variation: number): PatternEvent[] => [
  voicing("PNO", [0, 0.9, 64]), voicing("PNO", [1.5, 0.45, 58]), voicing("PNO", [2.5, 0.45, 60]), voicing("PNO", [variation ? 3.5 : 3.25, 0.4, 56]),
  strum("GTR", [0.5, 0.3, 54], "down"), strum("GTR", [1.5, 0.3, 58], "up"), strum("GTR", [2, 0.3, 54], "down"), strum("GTR", [3.5, 0.3, 56], "up"),
  degree("VIB", [0, 3.8, 40], "5", "arco"),
];
export const latinJazzFixture: StudioStyle = {
  schemaVersion: 2, id: "fixture-bossa-jazz", revision: "1", title: "Bossa Jazz (fixture)", ppq: PPQ,
  meter: { numerator: 4, denominator: 4 }, defaultTempoBpm: 120, soundPack: { id: "fixture", revision: "1" },
  tracks: [
    track("DRM", "primary-rhythm", "Drums", "jazz-kit", -6),
    track("BASS", "bass", "Upright bass", "acoustic-bass", -6, { range: [28, 50] }),
    track("PNO", "primary-chord", "Piano", "acoustic-grand", -8, { range: [48, 84] }),
    track("GTR", "secondary-chord", "Nylon guitar", "nylon-acoustic", -12, { range: [50, 72], strings: { tuning: [50, 55, 59, 64], maxFret: 8, maxSpan: 3 } }),
    track("VIB", "harmonic-background", "Vibes pad", "vibraphone", -16, { range: [57, 84] }),
  ],
  sections: {
    intro: bars(1, () => [hit("DRM", "side-stick", 0, 60), hit("DRM", "side-stick", 2, 60)]),
    "main-a": bars(4, b => [...bossaDrums(b % 2), ...bossaBass(b % 2), ...bossaComp(b % 2)]),
    "main-b": bars(4, b => [...bossaDrums((b + 1) % 2), ...bossaBass(1), ...bossaComp(1), hit("DRM", "ride", 0, 74), hit("DRM", "ride", 2, 70)]),
    "fill-a": bars(1, () => [hit("DRM", "side-stick", 0, 70), hit("DRM", "snare", 3, 70), hit("DRM", "mid-tom", 3.5, 78), bassNote(0, 1.9, 80), voicing("PNO", [0, 1.8, 60])]),
    "fill-b": bars(1, () => [hit("DRM", "snare", 2.5, 76), hit("DRM", "mid-tom", 3, 80), hit("DRM", "low-tom", 3.5, 84), hit("DRM", "kick", 0, 88), bassNote(0, 3, 84), voicing("PNO", [0, 3, 62], "open")]),
    outro: bars(1, () => [hit("DRM", "kick", 0, 80), hit("DRM", "ride", 0, 60), bassNote(0, 3.9, 74), voicing("PNO", [0, 3.9, 62], "open")]),
  },
};

/** The three groups the owner asked for. The Ballad is the master Acoustic Pop style the repository already has. */
export const acceptanceFixtures: readonly { readonly group: string; readonly style: StudioStyle }[] = [
  { group: "Pop Rock / Funk", style: funkPopRockFixture },
  { group: "Ballad", style: acousticPopMaster },
  { group: "Latin / Jazz", style: latinJazzFixture },
];
