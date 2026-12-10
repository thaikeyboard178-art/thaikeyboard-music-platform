import { type Chord, pitchClass } from "./chords";
import type { PatternEvent, StringLayout } from "./model";

type BassEvent = Extract<PatternEvent, { kind: "bass" }>;
type MidiRange = readonly [number, number];

function nearestInRange(pitch: number, [low, high]: MidiRange, reference: number): number {
  const first = low + pitchClass(pitch - low);
  if (first > high) throw new Error("Cao độ nằm ngoài âm khu của nhạc cụ.");
  const octave = Math.max(0, Math.min(Math.floor((high - first) / 12), Math.round((reference - first) / 12)));
  return first + octave * 12;
}

const rootFunctionDegrees: ReadonlySet<string> = new Set(["1", "8"]);

export function chooseBassNote(
  event: BassEvent,
  chord: Chord,
  range: MidiRange,
  previous?: number,
  nextChord?: Chord,
): number | undefined {
  const center = (range[0] + range[1]) / 2;
  const reference = (event.choice === "degree" ? event.sourceMidi : undefined) ??
    (previous === undefined ? center : previous * 0.65 + center * 0.35);
  // A slash chord changes only the events that play the chord's bass (root) function. Approach notes and
  // other degrees keep their own function, so the written bassline is not flattened onto one note.
  if (event.choice === "lead-to-next-bass") {
    if (!nextChord) return undefined;
    const target = nearestInRange(nextChord.bass, range, reference);
    const lead = target > range[0] ? target - 1 : target + 1;
    return lead <= range[1] ? lead : undefined;
  }
  if (event.choice === "root-or-slash" || rootFunctionDegrees.has(event.degree)) {
    return nearestInRange(chord.bass, range, reference);
  }
  return chooseDegreeNote(chord, event.degree, range, reference);
}

export function chooseDegreeNote(chord: Chord, label: string, range: MidiRange, reference = (range[0] + range[1]) / 2): number {
  const degree = chord.degrees.find(degree => degree.label === label) ??
    chord.degrees.find(degree => !/^[#b]/.test(label) && degree.label.replace(/^[#b]/, "") === label);
  if (!degree) throw new Error(`Hợp âm không có bậc ${label}.`);
  return nearestInRange(chord.root + degree.semitones, range, reference);
}

/** Voice all chord degrees, using inversion and octave placement to limit movement. */
export function chooseChordVoicing(
  chord: Chord,
  shape: "close" | "open",
  [low, high]: MidiRange,
  previous: readonly number[] = [],
): number[] {
  const classes = chord.degrees.map(degree => pitchClass(chord.root + degree.semitones));
  const center = (low + high) / 2;
  let best: number[] | undefined;
  let bestCost = Infinity;
  for (let inversion = 0; inversion < classes.length; inversion++) {
    for (let start = low + pitchClass(classes[inversion] - low); start <= high; start += 12) {
      const notes = [start];
      for (let voice = 1; voice < classes.length; voice++) {
        const next = classes[(inversion + voice) % classes.length];
        const prior = notes[voice - 1];
        notes.push(prior + (pitchClass(next - prior) || 12));
      }
      if (shape === "open") {
        notes[notes.length - 2] -= 12;
        notes.sort((a, b) => a - b);
      }
      if (notes[0] < low || notes[notes.length - 1] > high) continue;
      const spread = notes[notes.length - 1] - notes[0];
      const average = notes.reduce((sum, note) => sum + note, 0) / notes.length;
      const motion = previous.length
        ? notes.reduce((sum, note) => sum + Math.min(...previous.map(p => Math.abs(p - note))), 0)
        : 0;
      const cost = Math.abs(average - center) * 1.5 + motion + Math.abs(spread - (shape === "open" ? 18 : 10));
      if (cost < bestCost) {
        best = notes;
        bestCost = cost;
      }
    }
  }
  if (!best) throw new Error("Không xếp được đủ bậc hợp âm trong âm khu của track.");
  return best;
}

/** Select a reachable chord fragment, with at most one note on each string. */
export function chooseStrumVoicing(chord: Chord, layout: StringLayout, [low, high]: MidiRange): number[] {
  const weights = new Map(chord.degrees.map(({ label, semitones }) => [
    pitchClass(chord.root + semitones), /[2347]/.test(label) || /^[b#]/.test(label) ? 5 : label === "1" ? 4 : 2,
  ]));
  const choices = layout.tuning.map(open => Array.from({ length: layout.maxFret + 1 }, (_, fret) => ({
    fret, midi: open + fret,
  })).filter(({ midi }) => midi >= low && midi <= high && weights.has(pitchClass(midi))));
  const notes: number[] = [];
  let best: number[] = [];
  let bestValue = -Infinity;

  function consider(stringIndex: number, lowestFret: number, highestFret: number, fretSum: number) {
    if (stringIndex === choices.length) {
      const classes = new Set(notes.map(pitchClass));
      if (classes.size < 2) return;
      const value = [...classes].reduce((sum, note) => sum + weights.get(note)!, 0) +
        0.55 * notes.length - 0.18 * fretSum;
      if (value > bestValue) {
        bestValue = value;
        best = [...notes];
      }
      return;
    }
    consider(stringIndex + 1, lowestFret, highestFret, fretSum);
    for (const { fret, midi } of choices[stringIndex]) {
      const lowest = fret ? Math.min(lowestFret, fret) : lowestFret;
      const highest = Math.max(highestFret, fret);
      if (highest - lowest > layout.maxSpan || notes.includes(midi)) continue;
      notes.push(midi);
      consider(stringIndex + 1, lowest, highest, fretSum + fret);
      notes.pop();
    }
  }

  consider(0, Infinity, 0, 0);
  if (!best.length) throw new Error("Không tìm được thế bấm phù hợp với hợp âm trên track.");
  return best;
}
