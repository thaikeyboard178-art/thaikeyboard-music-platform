import { expansionCalibration } from "./instrument-calibration-r15";

/**
 * Instrument Calibration (R06, tier 1 of the mixing architecture).
 *
 * A description of how loud each Core Sound Library instrument is on its own, measured in R05A with every mixer stage at 0 dB
 * (`docs/arranger-studio/audits/evidence/r05a/instrument-gain.json`, tool `tools/measure-instrument-gain.mjs`). It is READ-ONLY data about
 * the Sound Library. Nothing here changes a sample, a manifest or a sound: the Basic Mix uses it to estimate how loud a track will be.
 *
 * `referenceLufs` is the loudest 400 ms K-weighted block of one note (one hit for kits) at velocity 90, mixer 0 dB. It is a relative scale
 * for comparing instruments, not a broadcast loudness. Drum hits are short, so their LUFS under-reads: `referencePeakDb` is kept beside it.
 *
 * Rows come from the R05A audit tool; regenerate them if the Sound Library changes (a test pins the 24-row shape and the unapplied proposal).
 */
export interface InstrumentCalibration {
  readonly id: string;
  readonly family: string;
  readonly kind: "pitched" | "drum";
  readonly referenceLufs: number;
  readonly referencePeakDb: number;
  /** Loudness change from velocity 16 to 127 (the velocity response). */
  readonly velocityRangeDb: number;
  /** Spread across the register (pitched) or between drum keys (kits). */
  readonly registerSpreadDb: number | null;
}

export const instrumentCalibration: readonly InstrumentCalibration[] = [
  { id: "piano", family: "piano", kind: "pitched", referenceLufs: -23.89, referencePeakDb: -11.16, velocityRangeDb: 19.8, registerSpreadDb: 14.49 },
  { id: "organ", family: "organ", kind: "pitched", referenceLufs: -12.17, referencePeakDb: -6.33, velocityRangeDb: 19.79, registerSpreadDb: 0.57 },
  { id: "guitar", family: "electric-guitar", kind: "pitched", referenceLufs: -10.35, referencePeakDb: -3.29, velocityRangeDb: 18.15, registerSpreadDb: 4.18 },
  { id: "bass", family: "bass", kind: "pitched", referenceLufs: -21.73, referencePeakDb: -8.04, velocityRangeDb: 28.59, registerSpreadDb: 1.41 },
  { id: "standard", family: "drums", kind: "drum", referenceLufs: -24.46, referencePeakDb: -4.64, velocityRangeDb: 20.77, registerSpreadDb: 22.27 },
  { id: "dance", family: "drums", kind: "drum", referenceLufs: -23.17, referencePeakDb: -7.56, velocityRangeDb: 19.79, registerSpreadDb: 19.08 },
  { id: "nylon-guitar", family: "acoustic-guitar", kind: "pitched", referenceLufs: -16.33, referencePeakDb: -6.41, velocityRangeDb: 19.79, registerSpreadDb: 4.92 },
  { id: "viola-ensemble", family: "strings", kind: "pitched", referenceLufs: -21.67, referencePeakDb: -13.07, velocityRangeDb: 27.86, registerSpreadDb: 6.02 },
  { id: "standard-percussion", family: "percussion", kind: "drum", referenceLufs: -38.21, referencePeakDb: -22.52, velocityRangeDb: 22.84, registerSpreadDb: 4.33 },
  { id: "rhodes", family: "electric-piano", kind: "pitched", referenceLufs: -15.17, referencePeakDb: -6.36, velocityRangeDb: 15.79, registerSpreadDb: 3.68 },
  { id: "steel-guitar", family: "acoustic-guitar", kind: "pitched", referenceLufs: -25.09, referencePeakDb: -13.36, velocityRangeDb: 23.42, registerSpreadDb: 9.89 },
  { id: "electric-muted", family: "electric-guitar", kind: "pitched", referenceLufs: -32.11, referencePeakDb: -11.38, velocityRangeDb: 19.79, registerSpreadDb: 8.63 },
  { id: "rock-kit", family: "drums", kind: "drum", referenceLufs: -26.91, referencePeakDb: -7.66, velocityRangeDb: 20.38, registerSpreadDb: 22.27 },
  { id: "latin-percussion", family: "percussion", kind: "drum", referenceLufs: -32.46, referencePeakDb: -6.84, velocityRangeDb: 21.58, registerSpreadDb: 27.02 },
  { id: "bright-piano", family: "piano", kind: "pitched", referenceLufs: -17.28, referencePeakDb: -5.21, velocityRangeDb: 17.87, registerSpreadDb: 5.85 },
  { id: "flute", family: "woodwind", kind: "pitched", referenceLufs: -17.84, referencePeakDb: -13.15, velocityRangeDb: 26.33, registerSpreadDb: 1.74 },
  { id: "trumpet", family: "brass", kind: "pitched", referenceLufs: -17.93, referencePeakDb: -8.07, velocityRangeDb: 25.94, registerSpreadDb: 3 },
  { id: "tenor-sax", family: "woodwind", kind: "pitched", referenceLufs: -17.58, referencePeakDb: -11.35, velocityRangeDb: 27.63, registerSpreadDb: 1.88 },
  { id: "dx-electric-piano", family: "electric-piano", kind: "pitched", referenceLufs: -13.61, referencePeakDb: -9.97, velocityRangeDb: 19.87, registerSpreadDb: 2.85 },
  { id: "rock-organ", family: "organ", kind: "pitched", referenceLufs: -12.83, referencePeakDb: -9.89, velocityRangeDb: 19.79, registerSpreadDb: 3.14 },
  { id: "synth-bass", family: "bass", kind: "pitched", referenceLufs: -17.62, referencePeakDb: -12.9, velocityRangeDb: 21.19, registerSpreadDb: 4.44 },
  { id: "warm-pad", family: "synth", kind: "pitched", referenceLufs: -11.08, referencePeakDb: -6.01, velocityRangeDb: 22.07, registerSpreadDb: 1.95 },
  { id: "synth-lead", family: "synth", kind: "pitched", referenceLufs: -12.22, referencePeakDb: -10.01, velocityRangeDb: 19.83, registerSpreadDb: 1.76 },
  { id: "synth-brass", family: "synth", kind: "pitched", referenceLufs: -13.56, referencePeakDb: -9.18, velocityRangeDb: 19.91, registerSpreadDb: 1.91 },
];

/** The 24 measured rows first, then the R15 estimates. An id never appears in both (a test pins it). */
const byId = new Map([...instrumentCalibration, ...expansionCalibration].map(row => [row.id, row]));
export const calibrationOf = (instrumentId: string): InstrumentCalibration | undefined => byId.get(instrumentId);

/**
 * PROPOSAL, NOT APPLIED. A per-instrument base-gain offset that would remove the unreasonable level differences found in R05A
 * (guitar ~11 dB above bass at equal velocity). Applying it means editing the Core manifest (`gainDb` per sample), which changes the
 * manifest hash and every Style that uses these instruments, so it needs the project owner's separate approval. The Basic Mix does not
 * use these numbers; they are listed so the proposal and its effect stay reviewable. See docs/arranger-studio/instrument-calibration-r06.md.
 */
export const proposedInstrumentOffsetsDb: Readonly<Record<string, number>> = { guitar: -11, organ: -9 };
export const proposedOffsetsApplied = false as const;
