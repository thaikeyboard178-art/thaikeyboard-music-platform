// Every generated question shows one bar, written the way a textbook writes it,
// and asks something a learner can answer by looking at that bar.
// Durations use twelfths of a quarter note, including exact triplet divisions.
import type { QuizQuestion } from "./questionBank";
import type { RhythmTrack } from "../types";
import { cells, isWritablePhrase, MARKED } from "./phraseNotation";

const QUARTER = 12;
const total = (codes: readonly string[]) =>
  codes.reduce(
    (all, code) => all + cells[code].lengths.reduce((a, b) => a + b, 0),
    0
  );

type Task =
  | "taps"
  | "position"
  | "rests"
  | "on-beat"
  | "missing"
  | "length"
  | "enough";
// The order gives each task its number in the question ID.
const taskIds: readonly Task[] = [
  "taps",
  "position",
  "rests",
  "on-beat",
  "missing",
  "length",
  "enough",
];

/** Figures that belong together, and the ticks in the bar where they may start. */
type Unit = readonly [codes: string, starts?: readonly number[]];
type Lesson = Readonly<{
  units: readonly Unit[];
  focus: string;
  concept: string;
  count: number;
  tasks: readonly Task[];
  /** Note value used to count what a bar still needs. */
  missing: Readonly<{ ticks: number; name: string; max: number }>;
  /** Lengths offered as answers. */
  lengths: readonly number[];
}>;
const allTasks = taskIds;
const quarterNotes = { ticks: 12, name: "nốt đen", max: 3 };
const eighths = { ticks: 6, name: "nốt móc đơn", max: 4 };
const sixteenths = { ticks: 3, name: "nốt móc kép", max: 4 };
const half = [0, 24];

const lessons: Record<RhythmTrack, Lesson> = {
  1: {
    units: [["q"], ["r"], ["h", [0, 12, 24]], ["w", [0]]],
    focus: "qhwr",
    concept: "4-4-scaffold",
    count: 90,
    // At this level every note starts on a beat.
    tasks: allTasks.filter(task => task !== "on-beat"),
    missing: quarterNotes,
    lengths: [12, 24, 36, 48],
  },
  2: {
    units: [["q"], ["ee"], ["ee"], ["ex"], ["xe"], ["r"], ["h", half]],
    focus: "ex",
    concept: "binary-subdivision",
    count: 90,
    tasks: allTasks,
    missing: eighths,
    lengths: [6, 12, 18, 24],
  },
  3: {
    units: [
      ["q"],
      ["r"],
      ["ee"],
      ["de", half],
      ["dx", half],
      ["H", [0, 12]],
      ["T", [0, 12, 24]],
      ["te", [12]],
      ["tx", [12]],
    ],
    focus: "dHtT",
    concept: "dot-arithmetic",
    count: 80,
    tasks: allTasks,
    missing: eighths,
    lengths: [6, 12, 18, 24, 36],
  },
  4: {
    units: [
      ["q"],
      ["r"],
      ["ee"],
      ["ssss"],
      ["ess"],
      ["sse"],
      ["Es"],
      ["ses"],
      ["zsss"],
      ["ssx"],
    ],
    focus: "szE",
    concept: "sixteenth-subdivision",
    count: 90,
    tasks: allTasks,
    missing: sixteenths,
    lengths: [3, 6, 9, 12],
  },
  5: {
    units: [["eee"], ["qe"], ["eq"], ["d"], ["eex"], ["xee"], ["qx"]],
    focus: "eqdx",
    concept: "eighth-metronome-count",
    count: 90,
    tasks: allTasks.filter(task => task !== "on-beat"),
    missing: { ...eighths, max: 5 },
    lengths: [6, 12, 18, 24],
  },
  6: {
    units: [
      ["q"],
      ["r"],
      ["ee"],
      ["a"],
      ["a"],
      ["b", half],
      ["ess"],
      ["sse"],
      ["Es"],
      ["ses"],
      ["T", [12]],
    ],
    focus: "ab",
    concept: "complex-rhythm-combinations",
    count: 96,
    tasks: allTasks,
    missing: sixteenths,
    lengths: [6, 9, 12, 18, 24],
  },
};

const beatLabels: Record<number, string> = {
  3: "¼ phách",
  6: "½ phách",
  9: "¾ phách",
  12: "1 phách",
  18: "1½ phách",
  24: "2 phách",
  36: "3 phách",
  48: "4 phách",
};

function subject(code: string, colour = " màu cam") {
  if (cells[code].silent) return `Dấu lặng${colour}`;
  if (code === "a" || code === "b") return `Nhóm liên ba${colour}`;
  if (code === "T" || code === "t") return `Hai nốt nối${colour}`;
  return `Nốt${colour}`;
}

export function phraseQuestions(
  track: RhythmTrack,
  /** Prompts already written by hand for this level. */
  written: ReadonlySet<string> = new Set()
): QuizQuestion[] {
  const lesson = lessons[track];
  const result: QuizQuestion[] = [];
  const seen = new Set<string>();
  // A fixed sequence keeps question IDs, prompts and answers stable between releases.
  let state = 112991 * track;
  const pick = (limit: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * limit);
  };
  let checked = 0;
  const isFocus = (code: string) => lesson.focus.includes(code);

  function fullBar(bar: number): string[] | null {
    const codes: string[] = [];
    let tick = 0;
    for (let guard = 0; tick < bar; guard++) {
      if (guard > 60) return null;
      const [unit, starts] = lesson.units[pick(lesson.units.length)];
      if (starts && !starts.includes(tick)) continue;
      const added = [...unit];
      const length = total(added);
      if (tick + length > bar) continue;
      codes.push(...added);
      tick += length;
    }
    // Neighbouring rests would be written as one longer rest.
    if (codes.some((c, i) => cells[c].silent && cells[codes[i + 1]]?.silent))
      return null;
    return codes;
  }

  /** Three wrong answers from the same list, shown in ascending order. */
  function around(values: readonly number[], answer: number) {
    const others = values.filter(value => value !== answer);
    while (others.length > 3) others.splice(pick(others.length), 1);
    return [...others, answer].sort((a, b) => a - b);
  }
  const consecutive = (answer: number) => {
    const low = Math.max(1, answer - pick(4));
    return [low, low + 1, low + 2, low + 3];
  };

  function build(task: Task): QuizQuestion | null {
    const compound = track === 5;
    const meter = compound ? [3, 6, 9][pick(3)] : 4;
    const bar = compound ? meter * 6 : 48;
    let codes = fullBar(bar);
    if (!codes) return null;
    let marked = -1;
    let ask = "";
    let explanation = "";
    let options: { id: string; label: string }[] = [];
    let correct = "";
    const choose = (
      values: readonly number[],
      answer: number,
      label: (value: number) => string
    ) => {
      options = values.map(value => ({ id: `n${value}`, label: label(value) }));
      correct = `n${answer}`;
    };
    const lengthLabel = (ticks: number) =>
      compound ? `${ticks / 6} móc đơn` : beatLabels[ticks];
    const howLong = compound ? "bằng mấy móc đơn" : "mấy phách";
    const startOf = (index: number) => total(codes!.slice(0, index));

    if (task === "taps") {
      const taps = codes.map(c => (cells[c].silent ? 0 : cells[c].lengths.length));
      const answer = taps.reduce((a, b) => a + b, 0);
      ask = "Chơi ô nhịp này cần gõ mấy lần?";
      choose(consecutive(answer), answer, value => `${value} lần`);
      explanation = [
        "Mỗi nốt gõ một lần",
        ...(codes.some(c => cells[c].silent) ? ["dấu lặng không gõ"] : []),
        ...(codes.some(c => "tT".includes(c)) ? ["hai nốt nối chỉ gõ một lần"] : []),
      ].join(", ");
      explanation += `. Tổng cộng ${answer} lần gõ.`;
    } else if (task === "position") {
      const eligible = codes.flatMap((c, i) => {
        const start = startOf(i);
        const step = compound || track === 2 || track === 3 ? 6 : QUARTER;
        return i > 0 && !cells[c].silent && start % step === 0 ? [i] : [];
      });
      if (!eligible.length) return null;
      marked = eligible[pick(eligible.length)];
      const start = startOf(marked);
      const who = subject(codes[marked]);
      if (compound) {
        const answer = start / 6 + 1;
        ask = `${who} rơi vào móc đơn thứ mấy trong ô nhịp?`;
        const last = Math.max(4, meter);
        const low = Math.min(last - 3, Math.max(1, answer - pick(4)));
        choose([0, 1, 2, 3].map(i => low + i), answer, value => `Móc đơn thứ ${value}`);
        explanation = `Phần đứng trước dài ${answer - 1} móc đơn, nên nốt màu cam rơi vào móc đơn thứ ${answer}.`;
      } else if (track === 2 || track === 3) {
        ask = `Đếm “1 và 2 và 3 và 4 và”. ${who} gõ vào lúc nào?`;
        const answer = start / 6;
        const low = Math.min(4, Math.max(0, answer - pick(4)));
        const label = (value: number) => {
          const beat = Math.floor(value / 2) + 1;
          return value % 2 ? `Chữ “và” sau số ${beat}` : `Số ${beat}`;
        };
        choose([0, 1, 2, 3].map(i => low + i), answer, label);
        const written = label(answer);
        explanation = `Phần đứng trước dài ${beatText(start)} phách, nên gõ vào ${written[0].toLowerCase()}${written.slice(1)}.`;
      } else {
        const answer = start / QUARTER + 1;
        ask = `${who} ${"ab".includes(codes[marked]) ? "bắt đầu ở" : "rơi vào"} phách thứ mấy?`;
        choose([1, 2, 3, 4], answer, value => `Phách ${value}`);
        explanation = `Phần đứng trước dài ${answer - 1} phách, nên đây là phách ${answer}.`;
      }
    } else if (task === "rests") {
      const rests = codes.filter(c => cells[c].silent);
      const answer = total(rests);
      if (!rests.length || !lesson.lengths.includes(answer)) return null;
      ask =
        rests.length === 1
          ? `Dấu lặng trong ô nhịp này dài ${howLong}?`
          : `Các dấu lặng trong ô nhịp này cộng lại dài ${howLong}?`;
      choose(around(lesson.lengths, answer), answer, lengthLabel);
      explanation = `${rests.map(c => `dấu ${cells[c].label} dài ${lengthLabel(total([c]))}`).join(", ")}${rests.length > 1 ? `, cộng lại là ${lengthLabel(answer)}` : ""}.`;
      explanation = explanation[0].toUpperCase() + explanation.slice(1);
    } else if (task === "on-beat") {
      const beats: number[] = [];
      let tick = 0;
      for (const code of codes) {
        if (!cells[code].silent && tick % QUARTER === 0)
          beats.push(tick / QUARTER + 1);
        tick += total([code]);
      }
      const answer = beats.length;
      // With a note on every beat there is nothing to look for.
      if (answer < 1 || answer > 3) return null;
      ask = "Số dưới khuông nhạc là số phách. Có mấy nốt gõ đúng vào đầu phách?";
      choose([1, 2, 3, 4], answer, value => `${value} nốt`);
      explanation = `Có nốt gõ đúng vào phách ${beats.join(", ")}. Tổng cộng ${answer} nốt.`;
    } else if (task === "missing") {
      const { ticks, name, max } = lesson.missing;
      const wanted = (1 + pick(max)) * ticks;
      while (codes.length > 1 && bar - total(codes) < wanted) codes = codes.slice(0, -1);
      if (bar - total(codes) !== wanted) return null;
      const answer = wanted / ticks;
      ask = `Ô nhịp này còn thiếu mấy ${name}?`;
      choose(consecutive(answer), answer, value => `${value} ${name}`);
      explanation = `Ô nhịp ${meter}/${compound ? 8 : 4} dài bằng ${bar / ticks} ${name}. Trong ô đã có ${total(codes) / ticks}, nên còn thiếu ${answer}.`;
    } else if (task === "length") {
      const eligible = codes.flatMap((c, i) =>
        isFocus(c) && lesson.lengths.includes(total([c])) ? [i] : []
      );
      if (!eligible.length) return null;
      marked = eligible[pick(eligible.length)];
      const code = codes[marked];
      const answer = total([code]);
      const together = code === "a" || code === "b" || code === "T" || code === "t";
      ask = `${subject(code)} dài ${together ? "tổng cộng " : ""}${howLong}?`;
      choose(around(lesson.lengths, answer), answer, lengthLabel);
      explanation =
        code === "a"
          ? "Ba nốt liên ba móc đơn chia đều một phách."
          : code === "b"
            ? "Ba nốt liên ba nốt đen chia đều hai phách."
            : code === "T"
              ? "Hai nốt đen nối nhau: 1 + 1 = 2 phách."
              : code === "t"
                ? "Nốt đen nối sang móc đơn: 1 + ½ = 1½ phách."
                : `Đây là ${cells[code].silent ? "dấu " : "nốt "}${cells[code].label}, dài ${lengthLabel(answer)}.`;
    } else {
      const unit = compound ? 6 : QUARTER;
      // Share the four answers out evenly.
      const change = [0, -1, 1, -2][checked % 4];
      if (change < 0) {
        const wanted = -change * unit;
        while (codes.length > 1 && bar - total(codes) < wanted) codes = codes.slice(0, -1);
      } else if (change > 0) {
        codes = [...codes, ...(compound ? ["e"] : [["q"], ["e", "e"]][track === 1 ? 0 : pick(2)])];
      }
      if (total(codes) - bar !== change * unit) return null;
      const name = compound ? "móc đơn" : "phách";
      ask = `Ô nhịp này đã đủ ${name} chưa?`;
      options = [
        { id: "enough", label: "Vừa đủ" },
        { id: "short-1", label: `Thiếu 1 ${name}` },
        { id: "short-2", label: `Thiếu 2 ${name}` },
        { id: "over-1", label: `Thừa 1 ${name}` },
      ];
      correct = change === 0 ? "enough" : change > 0 ? "over-1" : `short${change}`;
      const has = compound ? `${total(codes) / 6}` : beatText(total(codes));
      explanation = `Ô nhịp ${meter}/${compound ? 8 : 4} cần ${bar / unit} ${name}. Trong ô có ${has} ${name}, nên ${change === 0 ? "vừa đủ" : change > 0 ? "thừa 1" : `thiếu ${-change}`}.`;
    }

    if (!codes.some(isFocus) || codes.every(c => cells[c].silent)) return null;
    if (task !== "enough" && !isWritablePhrase(codes, bar)) return null;
    const figures = codes
      .map((c, i) => cells[c].label + (i === marked ? MARKED : ""))
      .join(" → ");
    const id = `rq-${track}-${taskIds.indexOf(task)}-${meter}-${codes.join("")}${marked < 0 ? "" : `-${marked + 1}`}`;
    return {
      id,
      track,
      concept:
        track === 3 && codes.some(c => "tT".includes(c))
          ? "tie-continuation"
          : lesson.concept,
      prompt: `Nhịp ${meter}/${compound ? 8 : 4}, đọc từ đầu ô nhịp: ${figures}. ${ask}`,
      options,
      correctOptionId: correct,
      explanation,
    };
  }

  // Take the question types in turn; one that has run dry gives its place away.
  for (let round = 0; result.length < lesson.count; round++) {
    if (round > 400) throw new Error(`Incomplete Rhythm Quiz inventory at Level ${track}`);
    const task = lesson.tasks[round % lesson.tasks.length];
    for (let attempt = 0; attempt < 400; attempt++) {
      const question = build(task);
      if (!question || seen.has(question.id) || written.has(question.prompt)) continue;
      if (task === "enough") checked++;
      seen.add(question.id);
      result.push(question);
      break;
    }
  }
  return result;
}

function beatText(ticks: number) {
  const whole = Math.floor(ticks / QUARTER);
  const part = { 0: "", 3: "¼", 6: "½", 9: "¾" }[ticks % QUARTER] ?? "";
  return whole ? `${whole}${part}` : part;
}
