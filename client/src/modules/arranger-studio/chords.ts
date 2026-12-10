export interface ChordDegree {
  readonly label: string;
  readonly semitones: number;
}

export interface Chord {
  readonly rawSymbol: string;
  readonly symbol: string;
  readonly root: number;
  readonly bass: number;
  readonly hasSlashBass: boolean;
  readonly degrees: readonly ChordDegree[];
  readonly casmType: number;
}

const pitchClasses: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const sharps = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const flats = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const degreeSemitones: Readonly<Record<string, number>> = {
  "1": 0, "2": 2, "b3": 3, "3": 4, "4": 5, "b5": 6, "5": 7, "#5": 8,
  "6": 9, "bb7": 9, "b7": 10, "7": 11, "8": 12, "b9": 13, "9": 14, "#9": 15,
  "11": 17, "#11": 18, "b13": 20, "13": 21,
};

interface Quality {
  readonly bit: number;
  readonly degrees: readonly ChordDegree[];
}

// Ordered by the SFF chord mask bit. Bit 34 cancels an accompaniment rather than naming a chord.
const casmQualities = [
  ["1 3 5", "", "maj", "M"],
  ["1 3 5 6", "6", "maj6"],
  ["1 3 5 7", "maj7", "M7", "Δ7"],
  ["1 3 5 7 #11", "maj7(#11)", "maj7#11"],
  ["1 3 5 9", "add9", "maj(add9)"],
  ["1 3 5 7 9", "maj9", "maj7(9)"],
  ["1 3 5 6 9", "6/9", "6add9", "6(9)"],
  ["1 3 #5", "aug", "+"],
  ["1 b3 5", "m", "min", "-"],
  ["1 b3 5 6", "m6", "min6"],
  ["1 b3 5 b7", "m7", "min7"],
  ["1 b3 b5 b7", "m7b5", "m7(b5)", "ø7", "ø"],
  ["1 b3 5 9", "madd9", "m(add9)"],
  ["1 b3 5 b7 9", "m9", "m7(9)"],
  ["1 b3 5 b7 11", "m11", "m7(11)"],
  ["1 b3 5 7", "mMaj7", "m(maj7)"],
  ["1 b3 5 7 9", "mMaj9", "mMaj7(9)"],
  ["1 b3 b5", "dim", "°"],
  ["1 b3 b5 bb7", "dim7", "°7"],
  ["1 3 5 b7", "7"],
  ["1 4 5 b7", "7sus4", "7sus"],
  ["1 3 b5 b7", "7b5", "7(b5)"],
  ["1 3 5 b7 9", "9", "7(9)"],
  ["1 3 5 b7 #11", "7#11", "7(#11)"],
  ["1 3 5 b7 13", "7(13)"],
  ["1 3 5 b7 b9", "7(b9)", "7b9"],
  ["1 3 5 b7 b13", "7(b13)", "7b13"],
  ["1 3 5 b7 #9", "7(#9)", "7#9"],
  ["1 3 #5 7", "maj7aug", "maj7#5", "maj7(#5)"],
  ["1 3 #5 b7", "7aug", "7#5", "7(#5)"],
  ["1 8", "(1+8)", "octave"],
  ["1 5", "5", "(1+5)"],
  ["1 4 5", "sus4", "sus"],
  ["1 2 5", "sus2", "(1+2+5)"],
];

const qualities = new Map<string, Quality>();
const qualitiesByBit = casmQualities.map(([formula, ...aliases], bit) => {
  const quality = { bit, degrees: formula.split(" ").map(label => ({ label, semitones: degreeSemitones[label] })) };
  for (const alias of aliases) qualities.set(alias, quality);
  return quality;
});

export function casmChordDegrees(bit: number): readonly ChordDegree[] | undefined {
  return qualitiesByBit[bit]?.degrees;
}

export function pitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

function pitchValue(letter: string, accidental: string): number {
  return pitchClasses[letter] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
}

export function parseChord(rawSymbol: string, transposeSemitones = 0): Chord {
  if (!Number.isSafeInteger(transposeSemitones)) throw new Error("Transpose phải là số bán âm nguyên.");
  const text = rawSymbol.trim().replaceAll("♯", "#").replaceAll("♭", "b").replace(/\s+/g, "");
  const match = /^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/.exec(text);
  const definition = match && qualities.get(match[3]);
  if (!match || !definition) {
    throw new Error(`Hợp âm “${rawSymbol}” chưa được hỗ trợ hoặc chưa đúng cú pháp.`);
  }
  const [, letter, accidental, quality, bassLetter, bassAccidental] = match;
  const shift = pitchClass(transposeSemitones);
  const root = pitchClass(pitchValue(letter, accidental) + shift);
  const bass = bassLetter ? pitchClass(pitchValue(bassLetter, bassAccidental) + shift) : root;
  const names = accidental === "b" || bassAccidental === "b" ? flats : sharps;
  const symbol = transposeSemitones === 0 ? rawSymbol : `${names[root]}${quality}${bassLetter ? "/" + names[bass] : ""}`;
  return { rawSymbol, symbol, root, bass, hasSlashBass: !!bassLetter, degrees: definition.degrees, casmType: definition.bit };
}
