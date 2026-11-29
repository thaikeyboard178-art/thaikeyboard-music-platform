export const tempoUnits = {
  quarter: { symbol: "♩", name: "nốt đen" },
  eighth: { symbol: "♪", name: "móc đơn" },
  dottedQuarter: { symbol: "♩.", name: "nốt đen chấm dôi" },
} as const;

export const metronomeMeters = {
  "2/4": { beatsPerBar: 2, subdivisions: 1, unit: "quarter" },
  "3/4": { beatsPerBar: 3, subdivisions: 1, unit: "quarter" },
  "4/4": { beatsPerBar: 4, subdivisions: 1, unit: "quarter" },
  "3/8": { beatsPerBar: 3, subdivisions: 1, unit: "eighth" },
  "6/8": { beatsPerBar: 2, subdivisions: 3, unit: "dottedQuarter" },
  "9/8": { beatsPerBar: 3, subdivisions: 3, unit: "dottedQuarter" },
  "12/8": { beatsPerBar: 4, subdivisions: 3, unit: "dottedQuarter" },
} as const;

export type MetronomeMeter = keyof typeof metronomeMeters;
