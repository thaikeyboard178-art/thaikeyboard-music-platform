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
}

const pitchClasses: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const sharps = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const flats = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const degreeSemitones: Readonly<Record<string, number>> = {
  "1": 0, "2": 2, "b3": 3, "3": 4, "4": 5, "b5": 6, "5": 7, "#5": 8,
  "b7": 10, "7": 11, "b9": 13,
};

function formula(labels: string): readonly ChordDegree[] {
  return labels.split(" ").map(label => ({ label, semitones: degreeSemitones[label] }));
}

const major = formula("1 3 5");
const minor = formula("1 b3 5");
const major7 = formula("1 3 5 7");
const minor7 = formula("1 b3 5 b7");
const halfDiminished = formula("1 b3 b5 b7");
const dominantFlat9 = formula("1 3 5 b7 b9");
const qualities = new Map<string, readonly ChordDegree[]>([
  ["", major], ["maj", major], ["M", major], ["m", minor], ["min", minor], ["-", minor],
  ["maj7", major7], ["M7", major7], ["Δ7", major7], ["m7", minor7], ["min7", minor7],
  ["7", formula("1 3 5 b7")], ["dim", formula("1 b3 b5")], ["°", formula("1 b3 b5")],
  ["aug", formula("1 3 #5")], ["+", formula("1 3 #5")],
  ["sus2", formula("1 2 5")], ["sus4", formula("1 4 5")],
  ["m7b5", halfDiminished], ["m7(b5)", halfDiminished], ["ø7", halfDiminished], ["ø", halfDiminished],
  ["7(b9)", dominantFlat9], ["7b9", dominantFlat9],
]);

export function pitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

function pitchValue(letter: string, accidental: string): number {
  return pitchClasses[letter] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
}

export function parseChord(rawSymbol: string, transposeSemitones = 0): Chord {
  if (!Number.isSafeInteger(transposeSemitones)) throw new Error("Transpose phải là số bán âm nguyên.");
  const text = rawSymbol.trim().replaceAll("♯", "#").replaceAll("♭", "b").replace(/\s+/g, "");
  const match = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(text);
  const degrees = match && qualities.get(match[3]);
  if (!match || !degrees) {
    throw new Error(`Hợp âm “${rawSymbol}” chưa được hỗ trợ hoặc chưa đúng cú pháp.`);
  }
  const [, letter, accidental, quality, bassLetter, bassAccidental] = match;
  const shift = pitchClass(transposeSemitones);
  const root = pitchClass(pitchValue(letter, accidental) + shift);
  const bass = bassLetter ? pitchClass(pitchValue(bassLetter, bassAccidental) + shift) : root;
  const names = accidental === "b" || bassAccidental === "b" ? flats : sharps;
  const symbol = transposeSemitones === 0 ? rawSymbol : `${names[root]}${quality}${bassLetter ? "/" + names[bass] : ""}`;
  return { rawSymbol, symbol, root, bass, hasSlashBass: !!bassLetter, degrees };
}
