/** The pieces of a chord name a person picks from (Root, Chord Type, Slash Bass). Every suffix is one the existing chord parser supports. */
export const chordRoots: readonly string[] = ["C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B"];

export const chordKinds: readonly { readonly suffix: string; readonly label: string }[] = [
  { suffix: "", label: "Major" }, { suffix: "m", label: "Minor" }, { suffix: "7", label: "Dom7" },
  { suffix: "maj7", label: "Maj7" }, { suffix: "m7", label: "Min7" }, { suffix: "6", label: "6" },
  { suffix: "m6", label: "m6" }, { suffix: "sus4", label: "sus4" }, { suffix: "sus2", label: "sus2" },
  { suffix: "7sus4", label: "7sus4" }, { suffix: "add9", label: "add9" }, { suffix: "9", label: "9" },
  { suffix: "maj9", label: "Maj9" }, { suffix: "m9", label: "m9" }, { suffix: "m7b5", label: "m7b5" },
  { suffix: "dim", label: "dim" }, { suffix: "dim7", label: "dim7" }, { suffix: "aug", label: "aug" },
  { suffix: "7(b9)", label: "7b9" }, { suffix: "7(#9)", label: "7#9" }, { suffix: "mMaj7", label: "mMaj7" },
  { suffix: "5", label: "Power (5)" },
];

export interface ChordParts { readonly root: string; readonly suffix: string; readonly bass: string }

export function splitChord(symbol: string): ChordParts | undefined {
  const match = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(symbol.trim());
  return match ? { root: match[1]!, suffix: match[2]!, bass: match[3] ?? "" } : undefined;
}

export const joinChord = (parts: ChordParts) => `${parts.root}${parts.suffix}${parts.bass ? `/${parts.bass}` : ""}`;
