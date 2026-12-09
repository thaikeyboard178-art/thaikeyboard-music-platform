import { PPQ, type PatternEvent, type PrototypeStyle, type StyleSection } from "./model";

const bar = PPQ * 4;
const tick = (beat: number) => Math.round(beat * PPQ);
type BassChoice = "root" | "fifth" | "lead";
type DrumHit = "kick" | "snare" | "hi-hat-closed" | "hi-hat-open" | "crash" | "tom";

function hit(beat: number, hit: DrumHit, velocity: number): PatternEvent {
  return { kind: "hit", trackId: "drums", hit, tick: tick(beat), durationTicks: 120, velocity };
}

function bass(beat: number, length: number, velocity: number, choice: BassChoice = "root"): PatternEvent {
  const timing = { kind: "bass" as const, trackId: "bass", tick: tick(beat), durationTicks: tick(length), velocity };
  if (choice === "fifth") return { ...timing, choice: "degree", degree: "5" };
  return { ...timing, choice: choice === "lead" ? "lead-to-next-bass" : "root-or-slash" };
}

function piano(beat: number, length: number, velocity: number, shape: "close" | "open" = "close"): PatternEvent {
  return { kind: "voicing", trackId: "piano", tick: tick(beat), durationTicks: tick(length), velocity, shape };
}

function section(bars: readonly (readonly PatternEvent[])[]): StyleSection {
  return { patternBars: bars.length, events: bars.flatMap((events, i) => events.map(event => ({ ...event, tick: event.tick + i * bar }))) };
}

function hats(velocities: readonly number[], openLast = false): PatternEvent[] {
  return velocities.map((velocity, i) => hit(i / 2, i === velocities.length - 1 && openLast ? "hi-hat-open" : "hi-hat-closed", velocity));
}

function mainA(index: number): PatternEvent[] {
  const turn = index === 3;
  return [
    ...hats([54, 39, 50, 40, 55, 40, 49, turn ? 49 : 36]),
    hit(0, "kick", 94), hit(index % 2 ? 2.5 : 2, "kick", 77),
    hit(1, "snare", 85), hit(3, "snare", 90),
    bass(0, 1.55, 79), bass(2, 0.88, 74, index % 2 ? "fifth" : "root"), bass(3.5, 0.36, 63),
    piano(0, 1.36, 64), piano(2.5, turn ? 0.65 : 1.12, 58),
    ...(turn ? [piano(3.5, 0.36, 55)] : []),
  ];
}

function mainB(index: number): PatternEvent[] {
  const last = index === 3;
  return [
    ...hats([62, 48, 61, 50, 66, 50, 62, 56], index % 2 === 0),
    ...(index === 0 ? [hit(0, "crash", 75)] : []),
    ...(last ? [hit(3.25, "hi-hat-closed", 42), hit(3.75, "hi-hat-closed", 48)] : []),
    hit(0, "kick", 103), hit(1.5, "kick", 84), hit(2.5, "kick", 92),
    hit(1, "snare", 99), hit(3, "snare", 102),
    ...(index % 2 ? [hit(2.75, "snare", 54)] : []),
    bass(0, 0.92, 88), bass(1.5, 0.36, 77, "fifth"), bass(2, 0.45, 83),
    bass(2.75, 0.52, 79), bass(3.5, 0.34, 74, last ? "fifth" : "root"),
    piano(0, 0.83, 73, "open"), piano(1.5, 0.35, 62, "open"),
    piano(2.5, 0.76, 69, "open"), piano(3.5, 0.4, 63, "open"),
  ];
}

export const acousticPop: PrototypeStyle = {
  schemaVersion: 1,
  id: "acoustic-pop-4-4",
  revision: "prototype-1",
  title: "Acoustic Pop",
  ppq: PPQ,
  meter: { numerator: 4, denominator: 4 },
  defaultTempoBpm: 84,
  soundPack: { id: "acoustic-pop-prototype", revision: "1" },
  tracks: [
    {
      id: "piano", label: "Piano", role: "comp", instrumentId: "acoustic-grand", range: [48, 84],
      defaultMix: { gainDb: -7, pan: -0.16, mute: false, solo: false },
    },
    {
      id: "bass", label: "Bass", role: "bass", instrumentId: "fingered-electric-bass", range: [28, 43],
      defaultMix: { gainDb: -7, pan: 0, mute: false, solo: false },
    },
    {
      id: "drums", label: "Trống", role: "drum", instrumentId: "acoustic-kit",
      defaultMix: { gainDb: -5, pan: 0.08, mute: false, solo: false },
    },
  ],
  sections: {
    intro: section([
      [piano(0, 1.8, 58), piano(2.5, 1.38, 53, "open"), hit(2, "hi-hat-closed", 40), hit(3.5, "hi-hat-closed", 43)],
      [piano(0, 1.52, 62), piano(2, 1.72, 59), bass(0, 1.3, 69), bass(2, 1.6, 73),
        hit(0, "kick", 70), hit(2, "kick", 74), hit(3, "snare", 72), ...hats([47, 37, 47, 36, 51, 38, 51, 49])],
    ]),
    "main-a": section(Array.from({ length: 4 }, (_, i) => mainA(i))),
    "main-b": section(Array.from({ length: 4 }, (_, i) => mainB(i))),
    fill: section([[
      piano(0, 1.7, 63), piano(2.5, 1.2, 68, "open"), bass(0, 1.72, 77), bass(2.5, 0.65, 75), bass(3.5, 0.36, 69, "lead"),
      hit(0, "kick", 94), hit(0.5, "hi-hat-closed", 45), hit(1, "snare", 89),
      hit(2, "tom", 73), hit(2.5, "kick", 84), hit(2.75, "tom", 85), hit(3, "snare", 76),
      hit(3.5, "snare", 95), hit(3.75, "snare", 69),
    ]]),
    outro: section([
      [piano(0, 1.76, 64, "open"), piano(2.5, 1.4, 55), bass(0, 1.65, 76), bass(2, 1.82, 67),
        hit(0, "kick", 90), hit(1, "snare", 81), hit(2, "hi-hat-closed", 51), hit(2.5, "hi-hat-closed", 39)],
      [piano(0, 4, 57, "open"), bass(0, 4, 67), hit(0, "kick", 79), hit(0, "crash", 61)],
    ]),
  },
};
