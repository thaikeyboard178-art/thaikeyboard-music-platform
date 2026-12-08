export const readingPitches = {
  C4: { name: "Đô", midi: 60, step: -2, finger: 1 },
  D4: { name: "Rê", midi: 62, step: -1, finger: 2 },
  E4: { name: "Mi", midi: 64, step: 0, finger: 3 },
  A3: { name: "La", midi: 57, step: 8, finger: 3 },
  B3: { name: "Si", midi: 59, step: 9, finger: 2 },
} as const;

export type ReadingPitch = keyof typeof readingPitches;
export type ReadingHand = "left" | "right";
export const practicePitches: Record<ReadingHand, readonly ReadingPitch[]> = {
  right: ["C4", "D4", "E4"],
  left: ["A3", "B3", "C4"],
};

export type NoteBeats = 1 | 2;

export type ReadingBar =
  | readonly [[ReadingPitch, 1], [ReadingPitch, 1]]
  | readonly [[ReadingPitch, 2]];

export type EightMeasures<T> = readonly [T, T, T, T, T, T, T, T];

export type ReadingScore = { title: string; bars: EightMeasures<ReadingBar> };
export type ReadingMeasure =
  | { staff: "treble"; hand: "right"; notes: ReadingBar }
  | { staff: "bass"; hand: "left"; notes: ReadingBar };

export type TwoClefScore = {
  title: string;
  measures: EightMeasures<ReadingMeasure>;
};
export type PianoScore = ReadingScore | TwoClefScore;

export function readingMeasure(
  hand: ReadingHand,
  notes: ReadingBar
): ReadingMeasure {
  return hand === "left"
    ? { staff: "bass", hand, notes }
    : { staff: "treble", hand, notes };
}

export const scoreOne = {
  title: "Đô, Rê, Mi",
  bars: [
    [
      ["C4", 1],
      ["C4", 1],
    ],
    [["C4", 2]],
    [
      ["D4", 1],
      ["D4", 1],
    ],
    [["D4", 2]],
    [
      ["E4", 1],
      ["E4", 1],
    ],
    [["D4", 2]],
    [
      ["D4", 1],
      ["D4", 1],
    ],
    [["C4", 2]],
  ],
} as const satisfies ReadingScore;

export const scoreTwo = {
  title: "Luyện đọc Đô, Rê, Mi",
  bars: [
    [
      ["C4", 1],
      ["D4", 1],
    ],
    [["E4", 2]],
    [
      ["D4", 1],
      ["C4", 1],
    ],
    [["D4", 2]],
    [
      ["C4", 1],
      ["E4", 1],
    ],
    [["D4", 2]],
    [
      ["E4", 1],
      ["D4", 1],
    ],
    [["C4", 2]],
  ],
} as const satisfies ReadingScore;

export const practiceExercises = [
  { id: "exercise-01", label: "Bài tập 01", score: scoreTwo },
  {
    id: "exercise-02",
    label: "Bài tập 02",
    score: {
      title: "Giai điệu Mi, Rê, Đô",
      bars: [
        [
          ["E4", 1],
          ["D4", 1],
        ],
        [["C4", 2]],
        [
          ["D4", 1],
          ["E4", 1],
        ],
        [["C4", 2]],
        [
          ["C4", 1],
          ["D4", 1],
        ],
        [["E4", 2]],
        [
          ["D4", 1],
          ["C4", 1],
        ],
        [["C4", 2]],
      ],
    },
  },
  {
    id: "exercise-03",
    label: "Bài tập 03",
    score: {
      title: "Luyện chuyển ngón",
      bars: [
        [
          ["C4", 1],
          ["E4", 1],
        ],
        [["D4", 2]],
        [
          ["E4", 1],
          ["C4", 1],
        ],
        [["D4", 2]],
        [
          ["D4", 1],
          ["E4", 1],
        ],
        [["C4", 2]],
        [
          ["E4", 1],
          ["D4", 1],
        ],
        [["C4", 2]],
      ],
    },
  },
] as const satisfies readonly {
  id: string;
  label: string;
  score: ReadingScore;
}[];

export type RequiredPracticeId = (typeof practiceExercises)[number]["id"];

export const firstLeftScore: ReadingScore = {
  title: "Đô, Si, La",
  bars: [
    [
      ["C4", 1],
      ["C4", 1],
    ],
    [["C4", 2]],
    [
      ["B3", 1],
      ["B3", 1],
    ],
    [["B3", 2]],
    [
      ["A3", 1],
      ["A3", 1],
    ],
    [["B3", 2]],
    [
      ["B3", 1],
      ["B3", 1],
    ],
    [["C4", 2]],
  ],
};

const leftPracticeScores: Record<RequiredPracticeId, ReadingScore> = {
  "exercise-01": {
    title: "Luyện đọc Đô, Si, La",
    bars: [
      [
        ["C4", 1],
        ["B3", 1],
      ],
      [["A3", 2]],
      [
        ["B3", 1],
        ["C4", 1],
      ],
      [["B3", 2]],
      [
        ["C4", 1],
        ["A3", 1],
      ],
      [["B3", 2]],
      [
        ["A3", 1],
        ["B3", 1],
      ],
      [["C4", 2]],
    ],
  },
  "exercise-02": {
    title: "Giai điệu La, Si, Đô",
    bars: [
      [
        ["A3", 1],
        ["B3", 1],
      ],
      [["C4", 2]],
      [
        ["B3", 1],
        ["A3", 1],
      ],
      [["C4", 2]],
      [
        ["C4", 1],
        ["B3", 1],
      ],
      [["A3", 2]],
      [
        ["B3", 1],
        ["C4", 1],
      ],
      [["C4", 2]],
    ],
  },
  "exercise-03": {
    title: "Luyện chuyển ngón tay trái",
    bars: [
      [
        ["C4", 1],
        ["A3", 1],
      ],
      [["B3", 2]],
      [
        ["A3", 1],
        ["C4", 1],
      ],
      [["B3", 2]],
      [
        ["B3", 1],
        ["A3", 1],
      ],
      [["C4", 2]],
      [
        ["A3", 1],
        ["B3", 1],
      ],
      [["C4", 2]],
    ],
  },
};

export const leftPracticeExercises = practiceExercises.map(exercise => ({
  ...exercise,
  score: leftPracticeScores[exercise.id],
}));

const right = (notes: ReadingBar) => readingMeasure("right", notes);
const left = (notes: ReadingBar) => readingMeasure("left", notes);

const twoClefScores: Record<RequiredPracticeId, TwoClefScore> = {
  "exercise-01": {
    title: "Đô giữa trên hai khóa",
    measures: [
      right([
        ["C4", 1],
        ["C4", 1],
      ]),
      left([["C4", 2]]),
      right([
        ["C4", 1],
        ["C4", 1],
      ]),
      left([["C4", 2]]),
      right([
        ["C4", 1],
        ["C4", 1],
      ]),
      left([["C4", 2]]),
      right([
        ["C4", 1],
        ["C4", 1],
      ]),
      left([["C4", 2]]),
    ],
  },
  "exercise-02": {
    title: "Si, Đô, Rê trên hai khóa",
    measures: [
      right([
        ["C4", 1],
        ["D4", 1],
      ]),
      left([
        ["C4", 1],
        ["B3", 1],
      ]),
      right([["D4", 2]]),
      left([["B3", 2]]),
      right([
        ["D4", 1],
        ["C4", 1],
      ]),
      left([
        ["B3", 1],
        ["C4", 1],
      ]),
      right([["C4", 2]]),
      left([["C4", 2]]),
    ],
  },
  "exercise-03": {
    title: "Năm nốt La3 đến Mi4",
    measures: [
      right([
        ["C4", 1],
        ["E4", 1],
      ]),
      left([
        ["C4", 1],
        ["A3", 1],
      ]),
      right([["D4", 2]]),
      left([["B3", 2]]),
      right([
        ["E4", 1],
        ["D4", 1],
      ]),
      left([
        ["A3", 1],
        ["B3", 1],
      ]),
      right([["C4", 2]]),
      left([["C4", 2]]),
    ],
  },
};

export const twoClefPracticeExercises = practiceExercises.map(exercise => ({
  ...exercise,
  score: twoClefScores[exercise.id],
}));

export type ReadingNote = {
  pitch: ReadingPitch;
  beats: NoteBeats;
  bar: number;
  offset: number;
  id: string;
  staff: ReadingMeasure["staff"];
  hand: ReadingHand;
};

export function readingNotes(
  score: PianoScore,
  hand: ReadingHand = "right"
): ReadingNote[] {
  const measures =
    "measures" in score
      ? score.measures
      : score.bars.map(bar => readingMeasure(hand, bar));
  return measures.flatMap(({ staff, hand, notes }, barIndex) =>
    notes.map(([pitch, beats], offset) => ({
      pitch,
      beats,
      offset,
      bar: barIndex,
      staff,
      hand,
      id: `${barIndex}-${offset}`,
    }))
  );
}

export const givenNotes: Record<NoteBeats, ReadingNote> = {
  1: {
    pitch: "C4",
    beats: 1,
    offset: 0,
    bar: 0,
    id: "quarter",
    staff: "treble",
    hand: "right",
  },
  2: {
    pitch: "C4",
    beats: 2,
    offset: 0,
    bar: 0,
    id: "half",
    staff: "treble",
    hand: "right",
  },
};
