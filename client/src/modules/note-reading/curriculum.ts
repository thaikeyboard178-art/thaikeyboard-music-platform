import { createSeededRandom } from "./services/exercises";
import { getLedgerPositions, noteAtDiatonicPosition } from "./notation/musicTheory";
import type { NoteEvent, NoteExercise } from "./types";

export const NOTE_CURRICULUM_VERSION = 2;
export const NOTE_TIMES = [null, 3, 5, 10, 15] as const;
export const NOTE_LEVEL_DESCRIPTIONS = [
  "Khóa Sol · Chỉ trong khuông",
  "Khóa Fa · Chỉ trong khuông",
  "Khóa Sol và Fa · Chỉ trong khuông",
  "Khóa Sol · Ngoài khuông đến 4 dòng phụ mỗi phía",
  "Khóa Fa · Ngoài khuông đến 4 dòng phụ mỗi phía",
  "Tổng hợp Level 3, 4 và 5 · 3 giây mỗi câu",
];

const staff = getLedgerPositions({ above: 0, below: 0 });
const outside = getLedgerPositions({ above: 4, below: 4 }).filter(p => !staff.includes(p));

export function levelExercise(
  level: number,
  index: number,
  seed: number,
  previous?: Pick<NoteEvent, "clef" | "diatonicPosition">
): NoteExercise {
  const groups = level === 6 ? [3, 4, 5] : [level];
  const block = Math.floor((index - 1) / groups.length);
  const random = createSeededRandom((seed + block) >>> 0);
  for (let i = groups.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [groups[i], groups[j]] = [groups[j], groups[i]];
  }
  const group = groups[(index - 1) % groups.length];
  // The staff group alternates clefs with a randomized starting clef.
  const firstClef = createSeededRandom(seed)() < 0.5 ? 0 : 1;
  const chosenClef = group === 3
    ? ((firstClef + block) % 2 ? "bass" : "treble")
    : group === 1 || group === 4 ? "treble" : "bass";
  const positions = (group >= 4 ? outside : staff).filter(
    position => previous?.clef !== chosenClef || previous.diatonicPosition !== position
  );
  const position = positions[Math.floor(random() * positions.length)];
  const id = `note-${seed}-${index}`;
  return { id, index, note: noteAtDiatonicPosition(chosenClef, position, id) };
}
