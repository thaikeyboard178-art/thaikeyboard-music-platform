import type {
  ChordPitch,
  PlaybackConfiguration,
} from "../chord-recognition/types";

export const letters = ["C", "D", "E", "F", "G", "A", "B"] as const;
const naturals = [0, 2, 4, 5, 7, 9, 11];
export const classes = [
  "C",
  "C♯/D♭",
  "D",
  "D♯/E♭",
  "E",
  "F",
  "F♯/G♭",
  "G",
  "G♯/A♭",
  "A",
  "A♯/B♭",
  "B",
];
export const theory = [
  ["P1", 0, "Perfect Unison", "Quãng 1 đúng"],
  ["m2", 1, "Minor Second", "Quãng 2 thứ"],
  ["M2", 2, "Major Second", "Quãng 2 trưởng"],
  ["m3", 3, "Minor Third", "Quãng 3 thứ"],
  ["M3", 4, "Major Third", "Quãng 3 trưởng"],
  ["P4", 5, "Perfect Fourth", "Quãng 4 đúng"],
  ["A4", 6, "Augmented Fourth", "Quãng 4 tăng"],
  ["d5", 6, "Diminished Fifth", "Quãng 5 giảm"],
  ["P5", 7, "Perfect Fifth", "Quãng 5 đúng"],
  ["m6", 8, "Minor Sixth", "Quãng 6 thứ"],
  ["M6", 9, "Major Sixth", "Quãng 6 trưởng"],
  ["m7", 10, "Minor Seventh", "Quãng 7 thứ"],
  ["M7", 11, "Major Seventh", "Quãng 7 trưởng"],
  ["P8", 12, "Perfect Octave", "Quãng 8 đúng"],
  ["m9", 13, "Minor Ninth", "Quãng 9 thứ"],
  ["M9", 14, "Major Ninth", "Quãng 9 trưởng"],
  ["m10", 15, "Minor Tenth", "Quãng 10 thứ"],
  ["M10", 16, "Major Tenth", "Quãng 10 trưởng"],
  ["P11", 17, "Perfect Eleventh", "Quãng 11 đúng"],
  ["P12", 19, "Perfect Twelfth", "Quãng 12 đúng"],
  ["m13", 20, "Minor Thirteenth", "Quãng 13 thứ"],
  ["M13", 21, "Major Thirteenth", "Quãng 13 trưởng"],
] as const;
export const pools = [
  [],
  [0, 1, 2, 3, 4, 5, 8, 13],
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12, 13],
  Array.from({ length: 14 }, (_, i) => i),
  Array.from({ length: 8 }, (_, i) => 14 + i),
];
const MAJOR_THIRD = 4;
const DIMINISHED_FIFTH = 7;
// Ledger lines a learner has to read above or below the staff.
const MAX_LEDGER_LINES = 2;
const bottomLine = { treble: 4 * 7 + 2, bass: 2 * 7 + 4 } as const;
function readableOnStaff(p: ChordPitch, clef: Settings["clef"]) {
  const position = p.octave * 7 + letters.indexOf(p.letter) - bottomLine[clef];
  return (
    position >= -2 * MAX_LEDGER_LINES - 1 &&
    position <= 8 + 2 * MAX_LEDGER_LINES + 1
  );
}
/** E♯, B♯, C♭ and F♭ only make a basic interval harder to read. */
const plainlySpelled = (p: ChordPitch) =>
  !["E♯", "B♯", "C♭", "F♭"].includes(p.name);
export type Mode = "visual" | "ear" | "bonus";
export type Settings = {
  autoAdvance?: boolean;
  level: number;
  count: number;
  register: string;
  direction: string;
  display: string;
  clef: "treble" | "bass";
  playback: PlaybackConfiguration["mode"];
  spacing: number;
  replay: number;
  directed: boolean;
  relative: boolean;
  chromatic: boolean;
};
export const defaults: Settings = {
  level: 1,
  count: 10,
  register: "middle",
  direction: "random",
  display: "both",
  clef: "treble",
  playback: "melody",
  spacing: 450,
  replay: 3,
  directed: false,
  relative: false,
  chromatic: false,
};
export function pitch(step: number, accidental = 0): ChordPitch {
  const index = ((step % 7) + 7) % 7,
    octave = Math.floor(step / 7),
    letter = letters[index];
  const midi = 12 * (octave + 1) + naturals[index] + accidental;
  return {
    letter,
    accidental,
    name:
      letter +
      (accidental > 0 ? "♯".repeat(accidental) : "♭".repeat(-accidental)),
    octave,
    midi,
    pitchClass: ((midi % 12) + 12) % 12,
  };
}
export function transpose(first: ChordPitch, index: number, sign: number) {
  const [symbol, semitones] = theory[index];
  const step =
    first.octave * 7 +
    letters.indexOf(first.letter) +
    sign * (Number(symbol.slice(1)) - 1);
  const midi = first.midi + sign * semitones;
  return pitch(step, midi - pitch(step).midi);
}
export const noteName = (p: ChordPitch) => p.name + p.octave;
export function shuffle<T>(values: readonly T[]): T[] {
  const a = [...values];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** An even share of every Level in random order. Harmony has no first and second note to compare. */
export function generateMixed(mode: "visual" | "ear", s: Settings) {
  const source = mode === "ear" && s.playback === "harmony" ? [2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
  const levels = Array.from({ length: Math.ceil(s.count / source.length) }, () => shuffle(source))
    .flat()
    .slice(0, s.count);
  const decks = new Map(source.map(level => [level, generate(mode, { ...s, level })]));
  return levels.map(level => decks.get(level)!.pop()!);
}
export function generate(
  mode: Mode,
  s: Settings,
  plan?: readonly { interval: number; sign: number }[]
) {
  const bonus = mode === "bonus",
    relative = mode === "ear" && s.relative;
  if (
    !pools[s.level]?.length ||
    ![5, 10, 20, 30, 50].includes(s.count) ||
    !["low", "middle", "high", "random"].includes(s.register)
  )
    throw Error("Cấu hình bài luyện không hợp lệ.");
  if (
    mode === "ear" &&
    s.playback === "harmony" &&
    (relative || s.level === 1 || s.directed)
  )
    throw Error("Dạng bài này cần hai âm phát lần lượt.");
  const audible = mode === "ear" || s.display === "piano";
  // Without a staff A4 and d5 are both "Tritone": keep one so it is not asked twice as often.
  const indexes = pools[s.level].filter(
    index => !(audible && index === DIMINISHED_FIFTH)
  );
  // On a staff the clef, not a fixed octave, decides which notes are readable.
  const byStaff =
    mode === "visual" && s.display !== "piano" && s.register === "middle";
  const fixedReference = bonus && s.relative;
  const kind = bonus
    ? (fixedReference ? "relative" : "absolute")
    : relative
      ? "relative"
      : s.level === 1
        ? "comparison"
        : "interval";
  const reg = byStaff
    ? [1, 2, 3, 4, 5, 6]
    : s.register === "random"
      ? [2, 3, 4, 5]
      : s.register === "low"
        ? [2, 3]
        : s.register === "middle"
          ? [4]
          : [5, 6];
  const list: Question[] = [];
  let bag: number[] = [];
  for (let i = 0; i < s.count; i++) {
    if (!bag.length) bag = shuffle(indexes);
    const slot = plan?.[i];
    const index = slot?.interval ?? (bonus ? 0 : bag.pop()!);
    const signs = slot ? [slot.sign] : bonus
      ? [1]
      : s.direction === "random" || s.level === 1
        ? [1, -1]
        : [s.direction === "down" ? -1 : 1];
    const referenceA = pitch(4 * 7 + letters.indexOf("A"));
    const candidates = fixedReference
      ? [10, 9, 8, 7, 5, 4, 3, 2, 1, 0, 1, 2].flatMap((intervalIndex, pitchClass) => {
          if (!s.chromatic && !naturals.includes(pitchClass)) return [];
          return [{ first: referenceA, second: transpose(referenceA, intervalIndex, pitchClass < 9 ? -1 : 1), intervalIndex }];
        })
      : reg
      .flatMap(oct =>
        letters.flatMap((_, j) =>
          (bonus && !s.chromatic ? [0] : [0, 1, -1]).flatMap(acc =>
            signs.map(sign => {
              const first = pitch(oct * 7 + j, acc),
                second = transpose(first, index, sign);
              return { first, second, intervalIndex: index };
            })
          )
        )
      )
      .filter(
        ({ first, second }) =>
          first.midi >= 24 &&
          first.midi <= 108 &&
          second.midi >= 24 &&
          second.midi <= 108 &&
          Math.abs(second.accidental) <= 1 &&
          plainlySpelled(first) &&
          plainlySpelled(second) &&
          // Reading higher and lower comes before accidentals.
          (kind !== "comparison" ||
            mode === "ear" ||
            (!first.accidental && !second.accidental)) &&
          (!byStaff ||
            (readableOnStaff(first, s.clef) && readableOnStaff(second, s.clef)))
      );
    const previous = list.at(-1);
    const available = candidates.filter(
      ({ first, second }) =>
        first.midi !== previous?.first.midi ||
        second.midi !== previous?.second.midi
    );
    const pair = shuffle(available)[0];
    if (!pair) throw Error("Không có cặp nốt phù hợp với cấu hình.");
    const { first, second } = pair,
      delta = second.midi - first.midi,
      direction = delta > 0 ? "ascending" : delta < 0 ? "descending" : "same";
    const dirs = ["Cao hơn", "Thấp hơn", "Bằng nhau"];
    const interval = (idx: number, up: boolean) => {
      const [id, n, , vi] = theory[idx];
      const name = n === 6 && audible ? "Tritone" : id + " · " + vi;
      return s.directed && n > 0
        ? (up ? "Đi lên · " : "Đi xuống · ") + name
        : name;
    };
    const answer =
      bonus || relative
        ? classes[second.pitchClass]
        : kind === "comparison"
          ? dirs[delta > 0 ? 0 : delta < 0 ? 1 : 2]
          : interval(index, delta > 0);
    const options =
      bonus && !s.chromatic
        ? [...letters]
        : bonus || relative
          ? classes
          : kind === "comparison"
            ? dirs
            : indexes.flatMap(idx =>
                s.directed
                  ? [interval(idx, true), interval(idx, false)]
                  : [interval(idx, true)]
              );
    // Tritone counts once by ear, which leaves three names at Level 3.
    if (kind === "interval" && new Set(options).size < 4)
      options.push(interval(MAJOR_THIRD, true));
    const distractors = shuffle(
      [...new Set(options)].filter(v => v !== answer)
    ).slice(0, 3);
    list.push({
      id: crypto.randomUUID(),
      level: bonus ? null : s.level,
      mode,
      kind,
      reference: kind === "relative" ? first : null,
      first,
      second,
      midi: [first.midi, second.midi],
      semitones: Math.abs(delta),
      number: Number(theory[pair.intervalIndex][0].slice(1)),
      quality: theory[pair.intervalIndex][0][0],
      symbol: theory[pair.intervalIndex][0],
      direction,
      playback: bonus ? "melody" : s.playback,
      answer,
      distractors,
      choices: shuffle([answer, ...distractors]),
    });
  }
  return list;
}
export type Question = {
  id: string;
  level: number | null;
  mode: Mode;
  kind: "absolute" | "relative" | "comparison" | "interval";
  reference: ChordPitch | null;
  first: ChordPitch;
  second: ChordPitch;
  midi: number[];
  semitones: number;
  number: number;
  quality: string;
  symbol: string;
  direction: "ascending" | "descending" | "same";
  playback: Settings["playback"];
  answer: string;
  distractors: string[];
  choices: string[];
};
