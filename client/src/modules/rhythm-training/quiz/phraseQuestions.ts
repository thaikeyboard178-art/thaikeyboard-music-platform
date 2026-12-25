// Every generated question shows one bar, written the way a textbook writes it,
// and asks something a learner can answer by looking at that bar.
// Durations use twelfths of a quarter note, including exact triplet divisions.
import type { QuizNotation, QuizQuestion } from "./questionBank";
import type { RhythmMeter, RhythmSegment, RhythmTrack } from "../types";
import { getDefaultPulseBpm } from "../rhythm/meters";
import { requireValidRhythmPattern } from "../rhythm/validate";
import {
  cells,
  isWritablePhrase,
  MARKED,
  writeRows,
  writtenTicks,
  type QuizRow,
} from "./phraseNotation";

const QUARTER = 12;
const total = (codes: readonly string[]) =>
  codes.reduce(
    (all, code) => all + cells[code].lengths.reduce((a, b) => a + b, 0),
    0
  );

type Task =
  | "name"
  | "position"
  | "rests"
  | "fill"
  | "missing"
  | "length"
  | "enough"
  // Forms used in graded theory papers: find the time signature, place the
  // barline, complete a bar with a rest, remove the extra note, choose the bar
  // that is right for its meter or beamed by the beat, and name an equal note.
  | "signature"
  | "barline"
  | "rest"
  | "extra"
  | "fits"
  | "beams"
  | "equal";
// The order gives each task its number in the question ID.
const taskIds: readonly Task[] = [
  "name",
  "position",
  "rests",
  "fill",
  "missing",
  "length",
  "enough",
  "signature",
  "barline",
  "rest",
  "extra",
  "fits",
  "beams",
  "equal",
];

/** Figures that belong together, and the ticks in the bar where they may start. */
type Unit = readonly [codes: string, starts?: readonly number[]];
type Lesson = Readonly<{
  units: readonly Unit[];
  focus: string;
  concept: string;
  count: number;
  tasks: readonly Task[];
  /** Meters for the forms that are about the whole bar. */
  meters: readonly number[];
  /** Note value used to count what a bar still needs. */
  missing: Readonly<{ ticks: number; name: string; max: number }>;
  /** Lengths offered as answers. */
  lengths: readonly number[];
  /** Notes offered by name. */
  names: readonly number[];
}>;
const common: readonly Task[] = [
  "name", "barline", "position", "fits", "rests", "extra", "fill",
  "missing", "rest", "length", "enough",
];
const quarterNotes = { ticks: 12, name: "nốt đen", max: 3 };
const eighths = { ticks: 6, name: "nốt móc đơn", max: 4 };
const sixteenths = { ticks: 3, name: "nốt móc kép", max: 4 };
const half = [0, 24];

const lessons: Record<RhythmTrack, Lesson> = {
  1: {
    units: [["q"], ["r"], ["h", [0, 12, 24]], ["w", [0]]],
    focus: "qhwr",
    concept: "4-4-scaffold",
    count: 110,
    tasks: common,
    meters: [4],
    missing: quarterNotes,
    lengths: [12, 24, 36, 48],
    names: [6, 12, 24, 48],
  },
  2: {
    units: [["q"], ["ee"], ["ee"], ["ex"], ["xe"], ["r"], ["h", half]],
    focus: "ex",
    concept: "binary-subdivision",
    count: 130,
    tasks: [...common, "beams"],
    meters: [4],
    missing: eighths,
    lengths: [6, 12, 18, 24],
    names: [6, 12, 24, 48],
  },
  3: {
    units: [
      ["q"],
      ["r"],
      ["ee"],
      ["de", half],
      ["dx", half],
      ["H", [0, 12]],
      // Beat 2 into beat 3 is where a bar of four needs a tie.
      ["T", [12]],
      ["te", [12]],
      ["tx", [12]],
    ],
    focus: "dHtT",
    concept: "dot-arithmetic",
    count: 130,
    tasks: [...common, "signature", "equal"],
    meters: [2, 3, 4],
    missing: eighths,
    lengths: [6, 12, 18, 24, 36],
    names: [6, 12, 18, 24, 36],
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
    count: 130,
    tasks: [...common, "beams"],
    meters: [2, 3],
    missing: sixteenths,
    lengths: [3, 6, 9, 12],
    names: [3, 6, 9, 12],
  },
  5: {
    units: [["eee"], ["qe"], ["eq"], ["d"], ["eex"], ["xee"], ["qx"]],
    focus: "eqdx",
    concept: "eighth-metronome-count",
    count: 130,
    tasks: [...common, "signature", "beams"],
    meters: [3, 6, 9],
    missing: { ...eighths, max: 5 },
    lengths: [6, 12, 18, 24],
    names: [6, 12, 18, 24],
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
    count: 130,
    tasks: [...common, "equal"],
    meters: [3, 4],
    missing: sixteenths,
    lengths: [6, 9, 12, 18, 24],
    names: [3, 6, 9, 12, 24],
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

const noteNames: Record<number, string> = {
  3: "Nốt móc kép",
  6: "Nốt móc đơn",
  9: "Nốt móc đơn chấm dôi",
  12: "Nốt đen",
  18: "Nốt đen chấm dôi",
  24: "Nốt trắng",
  36: "Nốt trắng chấm dôi",
  48: "Nốt tròn",
};
const restNames: Record<number, string> = {
  3: "Dấu lặng móc kép",
  6: "Dấu lặng móc đơn",
  12: "Dấu lặng đen",
  18: "Dấu lặng đen chấm dôi",
  24: "Dấu lặng trắng",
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
  const isTie = (code: string) => code === "t" || code === "T";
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
    const whole = ["signature", "barline", "extra", "fits", "beams"].includes(task);
    const meter = compound
      ? [3, 6, 9][pick(3)]
      : whole
        ? lesson.meters[pick(lesson.meters.length)]
        : 4;
    const bar = compound ? meter * 6 : meter * QUARTER;
    if (task === "fits" || task === "beams") return compare(task, meter, bar);
    let codes = fullBar(bar);
    if (!codes) return null;
    // A tie belongs only in a question about the tie.
    if (codes.some(isTie) && !["position", "length", "equal"].includes(task)) return null;
    let marked = -1;
    let ask = "";
    let explanation = "";
    let options: { id: string; label: string }[] = [];
    let correct = "";
    let notation: QuizNotation | undefined;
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

    if (task === "name") {
      const triplets = track === 6;
      const eligible = codes.flatMap((c, i) =>
        (triplets ? "ab".includes(c) : isFocus(c) && !"tT".includes(c)) ? [i] : []
      );
      if (!eligible.length) return null;
      marked = eligible[pick(eligible.length)];
      const code = codes[marked];
      const answer = total([code]);
      if (triplets) {
        ask = "Nhóm nốt màu cam là gì?";
        options = [
          { id: "a", label: "Liên ba móc đơn" },
          { id: "b", label: "Liên ba nốt đen" },
          { id: "eee", label: "Ba nốt móc đơn thường" },
          { id: "qqq", label: "Ba nốt đen thường" },
        ];
        correct = code;
        explanation = `Số 3 cho biết đây là liên ba. ${code === "a" ? "Ba nốt có vạch nối ngang, nên là liên ba móc đơn." : "Ba nốt không có móc, nên là liên ba nốt đen."}`;
      } else {
        const names = cells[code].silent ? restNames : noteNames;
        const pool = cells[code].silent ? [3, 6, 12, 24] : lesson.names;
        ask = cells[code].silent ? "Dấu lặng màu cam là dấu gì?" : "Nốt màu cam là nốt gì?";
        choose(around(pool, answer), answer, value => names[value]);
        explanation = `Đây là ${names[answer][0].toLowerCase()}${names[answer].slice(1)}, dài ${lengthLabel(answer)}.`;
      }
    } else if (task === "position") {
      if (meter === 3) return null;
      const eligible = codes.flatMap((c, i) => {
        const start = startOf(i);
        const step = compound || track === 2 || track === 3 ? 6 : QUARTER;
        return i > 0 && !cells[c].silent && start % step === 0 ? [i] : [];
      });
      if (!eligible.length) return null;
      marked = eligible[pick(eligible.length)];
      if (codes.some(isTie) && !isTie(codes[marked])) return null;
      const start = startOf(marked);
      const who = subject(codes[marked]);
      if (compound) {
        const answer = start / 6 + 1;
        ask = `Đếm theo móc đơn từ 1 đến ${meter}, ${who[0].toLowerCase()}${who.slice(1)} rơi vào số mấy?`;
        const last = Math.max(4, meter);
        const low = Math.min(last - 3, Math.max(1, answer - pick(4)));
        choose([0, 1, 2, 3].map(i => low + i), answer, value => `Số ${value}`);
        explanation = `Phần đứng trước dài ${answer - 1} móc đơn, nên nốt màu cam rơi vào số ${answer}.`;
      } else if (track === 2 || track === 3) {
        ask = `Khi đếm “1 và 2 và 3 và 4 và”, ${who[0].toLowerCase()}${who.slice(1)} ${"tT".includes(codes[marked]) ? "bắt đầu ở" : "rơi vào"} đâu?`;
        const answer = start / 6;
        const low = Math.min(4, Math.max(0, answer - pick(4)));
        const label = (value: number) => {
          const beat = Math.floor(value / 2) + 1;
          return value % 2 ? `Chữ “và” sau số ${beat}` : `Số ${beat}`;
        };
        choose([0, 1, 2, 3].map(i => low + i), answer, label);
        const written = label(answer);
        explanation = `Phần đứng trước dài ${beatText(start)} phách, nên đó là ${written[0].toLowerCase()}${written.slice(1)}.`;
      } else {
        const answer = start / QUARTER + 1;
        ask = `${who} ${"abT".includes(codes[marked]) ? "bắt đầu ở" : "rơi vào"} phách thứ mấy?`;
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
    } else if (task === "fill") {
      const wanted = lesson.names[pick(lesson.names.length)];
      while (codes.length > 1 && bar - total(codes) < wanted) codes = codes.slice(0, -1);
      if (bar - total(codes) !== wanted) return null;
      ask = "Ô nhịp này còn thiếu một nốt. Điền nốt nào vào dấu “?” cho đủ?";
      choose(around(lesson.names, wanted), wanted, value => noteNames[value]);
      explanation = `Ô nhịp ${meter}/${compound ? 8 : 4} còn thiếu ${lengthLabel(wanted)}, đúng bằng một ${noteNames[wanted][0].toLowerCase()}${noteNames[wanted].slice(1)}.`;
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
      if (codes.some(isTie) && !isTie(code)) return null;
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
    } else if (task === "equal") {
      const eligible = codes.flatMap((c, i) => ("abtT".includes(c) ? [i] : []));
      if (!eligible.length) return null;
      marked = eligible[pick(eligible.length)];
      const code = codes[marked];
      if (codes.some(isTie) && !isTie(code)) return null;
      const answer = total([code]);
      ask = `${isTie(code) ? "Hai nốt nối" : "Nhóm liên ba"} màu cam dài bằng một nốt nào?`;
      choose(around([6, 12, 18, 24, 36], answer), answer, value => noteNames[value]);
      explanation = `${subject(code)} dài ${lengthLabel(answer)}, bằng một ${lower(noteNames[answer])}.`;
    } else if (task === "signature") {
      if (codes.length < 3) return null;
      ask = "Số chỉ nhịp của ô nhịp này là gì?";
      options = (compound ? [3, 6, 9, 12] : [2, 3, 4, 5]).map(value => ({
        id: `meter-${value}`,
        label: `${value}/${compound ? 8 : 4}`,
      }));
      correct = `meter-${meter}`;
      explanation = compound
        ? `Các hình trong ô cộng lại bằng ${meter} móc đơn: số trên là ${meter}, số dưới là 8.`
        : `Các hình trong ô cộng lại bằng ${meter} nốt đen: số trên là ${meter}, số dưới là 4.`;
      notation = staffWithoutMeter(codes, meter, compound);
    } else if (task === "barline") {
      const second = fullBar(bar);
      if (!second || second.some(isTie)) return null;
      const before = codes.flatMap(writtenTicks).length;
      const all = [...codes, ...second];
      const count = all.flatMap(writtenTicks).length;
      const silent = (code: string) => cells[code].silent;
      if (before < 2 || count > 10 || count < 5 || silent(codes[codes.length - 1])) return null;
      codes = all;
      ask = "Hai ô nhịp này thiếu vạch nhịp ở giữa. Vạch nhịp nằm ngay sau nốt số mấy?";
      const low = Math.max(1, Math.min(count - 4, before - pick(4)));
      choose([0, 1, 2, 3].map(i => low + i), before, value => `Nốt số ${value}`);
      explanation = `Một ô ${meter}/${compound ? 8 : 4} dài ${compound ? `${meter} móc đơn` : `${meter} phách`}. Cộng từ đầu đến số ${before} thì vừa đủ, nên kẻ vạch nhịp ở đó.`;
    } else if (task === "rest") {
      const values = compound ? [6, 18] : track === 4 ? [6, 12, 24] : track === 1 ? [12, 24] : [6, 12, 24];
      const wanted = values[pick(values.length)];
      while (codes.length > 1 && bar - total(codes) < wanted) codes = codes.slice(0, -1);
      const start = total(codes);
      if (bar - start !== wanted || start % wanted || cells[codes[codes.length - 1]].silent) return null;
      ask = "Ô nhịp này còn thiếu một dấu lặng. Điền dấu lặng nào vào dấu “?” cho đủ?";
      choose(compound ? [3, 6, 12, 18] : [3, 6, 12, 24], wanted, value => restNames[value]);
      explanation = `Ô nhịp ${meter}/${compound ? 8 : 4} còn thiếu ${lengthLabel(wanted)}, đúng bằng một ${lower(restNames[wanted])}.`;
    } else if (task === "extra") {
      const extra = (compound ? ["d"] : track === 1 ? ["q", "h"] : ["q", "h", "q"])[pick(compound ? 1 : 3) % (track === 1 ? 2 : 3)];
      const beat = compound ? 18 : QUARTER;
      const places = Array.from({ length: codes.length + 1 }, (_, i) => i).filter(i => startOf(i) % beat === 0);
      const at = places[pick(places.length)];
      codes = [...codes.slice(0, at), extra, ...codes.slice(at)];
      const written = codes.flatMap(code => (("ab".includes(code) ? [0, 0, 0] : writtenTicks(code)) as number[]));
      const excess = total([extra]);
      if (excess === bar) return null;
      // Exactly one note may be the one to take out.
      if (written.length < 4 || written.length > 10 || written.filter(length => length === excess).length !== 1) return null;
      const answer = written.indexOf(excess) + 1;
      ask = "Ô nhịp này bị thừa. Bỏ nốt số mấy thì vừa đủ?";
      const low = Math.max(1, Math.min(written.length - 3, answer - pick(4)));
      choose([0, 1, 2, 3].map(i => low + i), answer, value => `Nốt số ${value}`);
      explanation = `Ô nhịp ${meter}/${compound ? 8 : 4} chỉ chứa ${lengthLabel(bar)}, trong ô đang thừa ${lengthLabel(excess)}. Nốt số ${answer} là ${lower(noteNames[excess])}, dài đúng ${lengthLabel(excess)}, nên bỏ nốt đó.`;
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
    if (task !== "enough" && task !== "extra" && !isWritablePhrase(codes, bar)) return null;
    const figures = codes
      .map((c, i) => cells[c].label + (i === marked ? MARKED : ""))
      .join(" → ");
    const id = `rq-${track}-${taskIds.indexOf(task)}-${meter}-${codes.join("")}${marked < 0 ? "" : `-${marked + 1}`}`;
    return {
      id,
      track,
      concept:
        notation
          ? "meter-identification"
          : track === 3 && codes.some(c => "tT".includes(c))
          ? "tie-continuation"
          : lesson.concept,
      prompt: notation ? ask : `Nhịp ${meter}/${compound ? 8 : 4}, đọc từ đầu ô nhịp: ${figures}. ${ask}`,
      options,
      correctOptionId: correct,
      explanation,
      ...(notation ? { notation } : {}),
    };
  }

  /** Four bars, one of them right. */
  function compare(task: "fits" | "beams", meter: number, bar: number): QuizQuestion | null {
    const compound = track === 5;
    const name = `${meter}/${compound ? 8 : 4}`;
    const right = fullBar(bar);
    if (!right || right.some(isTie) || !right.some(isFocus)) return null;
    const size = (codes: readonly string[]) => codes.flatMap(writtenTicks).length;
    if (size(right) > 9) return null;
    const plain = (codes: readonly string[]): QuizRow => ({ codes, joins: codes.map(() => false) });
    const rows: QuizRow[] = [];
    if (task === "fits") {
      if (compound && meter === 9) return null;
      const found = new Set([right.join("")]);
      for (let guard = 0; rows.length < 3; guard++) {
        if (guard > 60) return null;
        const other = fullBar(bar);
        if (!other || other.some(isTie)) continue;
        const wrong = pick(2) ? other.slice(0, -1) : [...other, track === 1 ? "q" : "e"];
        if (wrong.length < 2 || size(wrong) > 9 || found.has(wrong.join(""))) continue;
        found.add(wrong.join(""));
        rows.push(plain(wrong));
      }
      rows.splice(pick(4), 0, plain(right));
    } else {
      if (compound && meter === 3) return null;
      const beat = compound ? 18 : QUARTER;
      const starts = right.map((_, i) => total(right.slice(0, i)));
      const flagged = right.map(c => !cells[c].silent && !"ab".includes(c) && total([c]) < QUARTER);
      const can = right.map((_, i) => flagged[i] && !!flagged[i + 1]);
      const good = can.map((yes, i) => yes && Math.floor(starts[i] / beat) === Math.floor(starts[i + 1] / beat));
      // A wrong beam hides a beat: it runs over one without filling whole beats.
      const hidesBeat = (joins: readonly boolean[]) => {
        for (let i = 0; i < joins.length; i++) {
          if (!joins[i] || joins[i - 1]) continue;
          let last = i;
          while (joins[last]) last++;
          const from = starts[i];
          const to = starts[last] + total([right[last]]);
          const crosses = Math.floor(from / beat) !== Math.floor((to - 1) / beat);
          if (crosses && (compound || from % beat || to % beat || (meter === 4 && from < 24 && to > 24)))
            return true;
        }
        return false;
      };
      // Textbooks do not leave most of the notes unbeamed, so wrong bars should not either.
      const joined = good.filter(Boolean).length;
      if (joined < 2) return null;
      const found = new Set([good.join()]);
      for (let guard = 0; rows.length < 3; guard++) {
        if (guard > 80) return null;
        const joins = can.map(yes => yes && pick(3) > 0);
        if (joins.filter(Boolean).length < joined || !hidesBeat(joins) || found.has(joins.join())) continue;
        found.add(joins.join());
        rows.push({ codes: right, joins });
      }
      rows.splice(pick(4), 0, { codes: right, joins: good });
    }
    const answer = 1 + rows.findIndex(row => task === "fits" ? total(row.codes) === bar : row.joins.every((yes, i) => yes === rowsBeam(row.codes, compound ? 18 : QUARTER)[i]));
    const amount = (codes: readonly string[]) => compound ? `${total(codes) / 6} móc đơn` : `${beatText(total(codes))} phách`;
    const ask = task === "fits" ? `Ô số mấy viết đủ nhịp ${name}?` : "Ô số mấy nối móc đúng theo phách?";
    return {
      id: `rq-${track}-${taskIds.indexOf(task)}-${meter}-${rows.map(row => row.codes.join("") + (task === "beams" ? row.joins.map(Number).join("") : "")).join("_")}`,
      track,
      concept: lesson.concept,
      prompt: writeRows(name, rows, ask),
      options: rows.map((_, i) => ({ id: `n${i + 1}`, label: `Ô ${i + 1}` })),
      correctOptionId: `n${answer}`,
      explanation: task === "fits"
        ? `Nhịp ${name} cần ${amount(right)}. ${rows.map((row, i) => `${i ? "ô" : "Ô"} ${i + 1} có ${amount(row.codes)}`).join(", ")}.`
        : `Mỗi nhóm móc nằm gọn trong một phách${compound ? ", tức là 3 móc đơn" : ""}, nên ô ${answer} đúng. Ba ô kia nối vắt sang phách khác, nhìn không ra từng phách.`,
    };
  }

  // Take the question types in turn; one that has run dry gives its place away.
  const open = [...lesson.tasks];
  while (result.length < lesson.count) {
    const task = open.shift();
    if (!task) throw new Error(`Incomplete Rhythm Quiz inventory at Level ${track}`);
    for (let attempt = 0; attempt < 400; attempt++) {
      const question = build(task);
      if (!question || seen.has(question.id) || written.has(question.prompt)) continue;
      if (task === "enough") checked++;
      seen.add(question.id);
      result.push(question);
      open.push(task);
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

const lower = (text: string) => text[0].toLowerCase() + text.slice(1);

/** Which neighbours share a beam when every beat is beamed on its own. */
function rowsBeam(codes: readonly string[], beat: number) {
  let tick = 0;
  const spans = codes.map(code => {
    const length = cells[code].lengths.reduce((a, b) => a + b, 0);
    const span = { beat: Math.floor(tick / beat), flagged: !cells[code].silent && !"ab".includes(code) && length < QUARTER };
    tick += length;
    return span;
  });
  return spans.map((span, i) => span.flagged && !!spans[i + 1]?.flagged && spans[i + 1].beat === span.beat);
}

/** A complete bar whose time signature the learner has to work out. */
function staffWithoutMeter(codes: readonly string[], top: number, compound: boolean): QuizNotation {
  const written: Record<number, RhythmSegment["duration"]> = {
    3: { denominator: 16, dots: 0 },
    6: { denominator: 8, dots: 0 },
    12: { denominator: 4, dots: 0 },
    18: { denominator: 4, dots: 1 },
    24: { denominator: 2, dots: 0 },
    36: { denominator: 2, dots: 1 },
  };
  const id = `meter-${top}-${codes.join("")}`;
  const meter = { numerator: top, denominator: compound ? 8 : 4 } as RhythmMeter;
  return {
    kind: "canonical",
    pattern: requireValidRhythmPattern({
      id,
      meter,
      tempo: { pulseBpm: getDefaultPulseBpm(meter) },
      measures: [
        {
          id: `${id}-bar`,
          segments: codes.map((code, i) => ({
            id: `${id}-${i + 1}`,
            kind: cells[code].silent ? "rest" : "note",
            duration: written[cells[code].lengths[0]],
          })),
        },
      ],
    }),
    caption: "Ô nhịp này đã đủ. Cộng độ dài các nốt và dấu lặng lại.",
    showTimeSignature: false,
  };
}
