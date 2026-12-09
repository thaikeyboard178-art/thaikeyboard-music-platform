import { PPQ, type PatternEvent, type StudioStyle, type StyleSection } from "./model";

const tick = (beat: number) => Math.round(beat * PPQ);
const bar = 4 * PPQ;
const drum = (beat: number, hit: string, velocity: number): PatternEvent =>
  ({ trackId: "RHY1", kind: "hit", hit, tick: tick(beat), durationTicks: 120, velocity });
const perc = (beat: number, hit: "shaker" | "tambourine", velocity: number): PatternEvent =>
  ({ trackId: "RHY2", kind: "hit", hit, tick: tick(beat), durationTicks: 120, velocity });
const bass = (beat: number, length: number, velocity: number, lead = false): PatternEvent => ({
  trackId: "BASS", kind: "bass", choice: lead ? "lead-to-next-bass" : "root-or-slash",
  tick: tick(beat), durationTicks: tick(length), velocity,
});
const piano = (beat: number, length: number, velocity: number, shape: "close" | "open" = "close"): PatternEvent =>
  ({ trackId: "CHD1", kind: "voicing", shape, tick: tick(beat), durationTicks: tick(length), velocity });
const picked = (beat: number, length: number, degree: string, velocity: number): PatternEvent =>
  ({ trackId: "CHD2", kind: "degree", articulation: "pluck", degree, tick: tick(beat), durationTicks: tick(length), velocity });
const stroke = (beat: number, length: number, direction: "down" | "up", velocity: number): PatternEvent =>
  ({ trackId: "CHD2", kind: "strum", articulation: "pluck", direction,
    spacingTicks: direction === "down" ? 23 : 19, tick: tick(beat), durationTicks: tick(length), velocity });
const strings = (beat: number, length: number, degree: string, velocity: number): PatternEvent =>
  ({ trackId: "PAD", kind: "degree", articulation: "arco", degree, tick: tick(beat), durationTicks: tick(length), velocity });

function section(bars: readonly (readonly PatternEvent[])[]): StyleSection {
  return { patternBars: bars.length, events: bars.flatMap((items, i) => items.map(event => ({ ...event, tick: event.tick + i * bar }))) };
}

function hats(velocities: readonly number[], openLast = false): PatternEvent[] {
  return velocities.map((velocity, i) =>
    drum(i / 2, openLast && i === velocities.length - 1 ? "hi-hat-open" : "hi-hat-closed", velocity));
}

function mainA(index: number): PatternEvent[] {
  const pickup = index === 3;
  const secondKick = index % 2 === 0 ? 2 : 2.5;
  return [
    ...hats([53, 34, 44, 36, 51, 40, 45, pickup ? 48 : 36]),
    drum(0, "kick", 93), drum(secondKick, "kick", 77), drum(1, "snare", 84), drum(3, "snare", 88),
    bass(0, 1.42, 81), bass(secondKick, pickup ? 0.63 : 1.05, 73),
    ...(pickup ? [bass(3.5, 0.34, 65, true)] : []),
    piano(0, 0.96, 62), piano(2.25, 0.51, 57),
    picked(1.48, 0.36, index % 2 === 0 ? "1" : "5", 51),
    ...(index === 1
      ? [picked(3.21, 0.36, "1", 56), picked(3.62, 0.26, "5", 45)]
      : [stroke(3.25, 0.29, "up", pickup ? 57 : 53)]),
  ];
}

function mainB(index: number): PatternEvent[] {
  const turn = index === 3;
  return [
    ...hats([61, 45, 54, 43, 62, 44, 58, 47], index % 2 === 0),
    drum(0, "kick", 101), drum(1.5, "kick", 85), drum(2.75, "kick", 94),
    drum(1, "snare", 96), drum(3, "snare", 99),
    ...(index === 0 ? [drum(0, "crash", 67)] : []),
    ...(turn ? [drum(3.5, "tom", 74)] : []),
    perc(0.5, "shaker", 58), perc(1.5, "shaker", 78), perc(2.5, "shaker", 62), perc(3.5, "shaker", 80),
    ...(turn ? [perc(3, "tambourine", 76)] : []),
    bass(0, 1.16, 87), bass(1.5, 0.58, 79), bass(2.75, 0.63, 84),
    ...(turn ? [bass(3.5, 0.36, 69, true)] : []),
    piano(0, 0.74, 70, "open"), piano(index % 2 === 0 ? 2 : 2.25, 0.49, 64, "open"),
    stroke(1.04, 0.39, "down", 66), stroke(1.74, 0.17, "up", 46),
    stroke(2.76, 0.25, "down", 59),
    ...(turn ? [picked(3.56, 0.33, "5", 53)] : [stroke(3.54, 0.37, "up", 56)]),
    ...(index === 1 ? [] : [strings(0.13, turn ? 2.54 : 3.58, "1", 63), strings(0.2, 3.4, "5", 55)]),
  ];
}

export const acousticPopMaster: StudioStyle = {
  schemaVersion: 2,
  id: "acoustic-pop-4-4",
  revision: "master-1",
  title: "Acoustic Pop",
  ppq: PPQ,
  meter: { numerator: 4, denominator: 4 },
  defaultTempoBpm: 84,
  soundPack: { id: "acoustic-pop-master", revision: "1" },
  tracks: [
    {
      id: "RHY1", role: "primary-rhythm", label: "Trống", instrumentId: "acoustic-kit",
      defaultMix: { gainDb: -5, pan: 0.05, mute: false, solo: false },
    },
    {
      id: "RHY2", role: "secondary-rhythm", label: "Percussion", instrumentId: "hand-percussion",
      defaultMix: { gainDb: 1, pan: 0.22, mute: false, solo: false },
    },
    {
      id: "BASS", role: "bass", label: "Bass", instrumentId: "fingered-electric-bass", range: [28, 43],
      defaultMix: { gainDb: -7, pan: 0, mute: false, solo: false },
    },
    {
      id: "CHD1", role: "primary-chord", label: "Piano", instrumentId: "acoustic-grand", range: [48, 84],
      defaultMix: { gainDb: -7, pan: -0.16, mute: false, solo: false },
    },
    {
      id: "CHD2", role: "secondary-chord", label: "Guitar nylon", instrumentId: "nylon-acoustic", range: [50, 72],
      strings: { tuning: [50, 55, 59, 64], maxFret: 8, maxSpan: 3 },
      defaultMix: { gainDb: -13, pan: 0.32, mute: false, solo: false },
    },
    {
      id: "PAD", role: "harmonic-background", label: "Viola", instrumentId: "viola-ensemble", range: [57, 76],
      defaultMix: { gainDb: -5, pan: -0.06, mute: false, solo: false },
    },
  ],
  sections: {
    intro: section([[drum(0, "hi-hat-closed", 59), drum(1, "hi-hat-closed", 48),
      drum(2, "hi-hat-closed", 46), drum(3, "hi-hat-closed", 51)]]),
    "main-a": section(Array.from({ length: 4 }, (_, i) => mainA(i))),
    "main-b": section(Array.from({ length: 4 }, (_, i) => mainB(i))),
    "fill-a": section([[
      drum(0, "kick", 87), drum(1, "snare", 76), drum(1.5, "hi-hat-closed", 41),
      drum(2, "kick", 71), drum(2.5, "snare", 53), drum(3, "snare", 68), drum(3.5, "hi-hat-open", 47),
      bass(0, 1.48, 73), bass(2, 1.05, 69), piano(0, 1.39, 60), stroke(2.74, 0.44, "up", 53),
    ]]),
    "fill-b": section([[
      drum(0, "kick", 98), drum(1, "snare", 89), drum(1.75, "tom", 73), drum(2.25, "kick", 89),
      drum(2.5, "tom", 87), drum(3, "snare", 97), drum(3.25, "tom", 88), drum(3.5, "tom", 92), drum(3.75, "snare", 104),
      perc(1.5, "shaker", 77), perc(2.5, "shaker", 79), perc(3, "tambourine", 91),
      bass(0, 1.45, 79), bass(2.25, 0.95, 81), piano(0, 0.93, 69, "open"), piano(2.5, 0.42, 66),
      stroke(1.49, 0.42, "down", 62), stroke(3.04, 0.22, "up", 62), strings(0.5, 3.4, "5", 75),
    ]]),
    outro: section([[
      drum(0, "kick", 81), drum(0, "crash", 64), drum(1.5, "hi-hat-closed", 38),
      bass(0, 3.82, 70), piano(0, 3.92, 61, "open"),
      stroke(0.07, 1.75, "down", 59), picked(2.29, 0.91, "5", 48),
      strings(0.14, 3.74, "1", 54), strings(0.16, 3.54, "5", 51),
    ]]),
  },
};
