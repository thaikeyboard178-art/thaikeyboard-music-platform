// Each cell describes one note, one rest, or one explicitly named group.
// Durations use twelfths of a quarter note, including exact triplet divisions.
import type { QuizQuestion } from "./questionBank";
import type { RhythmTrack } from "../types";

type Cell = { label: string; lengths: number[]; silent?: boolean };
const cells: Record<string, Cell> = {
  q: { label: "đen", lengths: [12] },
  h: { label: "trắng", lengths: [24] },
  w: { label: "tròn", lengths: [48] },
  r: { label: "lặng đen", lengths: [12], silent: true },
  e: { label: "móc đơn", lengths: [6] },
  x: { label: "lặng móc đơn", lengths: [6], silent: true },
  d: { label: "đen chấm dôi", lengths: [18] },
  H: { label: "trắng chấm dôi", lengths: [36] },
  t: { label: "(đen nối sang móc đơn)", lengths: [18] },
  T: { label: "(đen nối sang đen)", lengths: [24] },
  s: { label: "móc kép", lengths: [3] },
  z: { label: "lặng móc kép", lengths: [3], silent: true },
  E: { label: "móc đơn chấm dôi", lengths: [9] },
  a: { label: "(liên ba móc đơn)", lengths: [4, 4, 4] },
  b: { label: "(liên ba nốt đen)", lengths: [8, 8, 8] },
};
type Lesson = {
  palette: string;
  focus: string;
  unit: number;
  unitName: string;
  concept: string;
  count: number;
};
const lessons: Record<RhythmTrack, Lesson> = {
  1: {
    palette: "qhwr",
    focus: "hwr",
    unit: 12,
    unitName: "phách đen",
    concept: "4-4-scaffold",
    count: 90,
  },
  2: {
    palette: "eqxhr",
    focus: "ex",
    unit: 6,
    unitName: "móc đơn",
    concept: "binary-subdivision",
    count: 90,
  },
  3: {
    palette: "dHtTeqr",
    focus: "dHtT",
    unit: 6,
    unitName: "móc đơn",
    concept: "dot-arithmetic",
    count: 80,
  },
  4: {
    palette: "szeqr",
    focus: "sz",
    unit: 3,
    unitName: "móc kép",
    concept: "sixteenth-subdivision",
    count: 90,
  },
  5: {
    palette: "eqdxr",
    focus: "eqd",
    unit: 6,
    unitName: "móc đơn",
    concept: "eighth-metronome-count",
    count: 90,
  },
  6: {
    palette: "abesEdTzr",
    focus: "ab",
    unit: 3,
    unitName: "móc kép",
    concept: "complex-rhythm-combinations",
    count: 96,
  },
};

function sum(values: number[]) {
  return values.reduce((a, b) => a + b, 0);
}
function numberLabel(value: number) {
  return String(value).replace(".", ",");
}

export function phraseQuestions(track: RhythmTrack): QuizQuestion[] {
  const lesson = lessons[track];
  const result: QuizQuestion[] = [];
  const seen = new Set<string>();
  // A fixed sequence keeps question IDs, prompts and answers stable between releases.
  let state = 112991 * track;
  const pick = (limit: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * limit);
  };
  for (
    let attempt = 0;
    attempt < 50000 && result.length < lesson.count;
    attempt++
  ) {
    const task = result.length % 8;
    const codes = Array.from(
      { length: 3 + pick(4) },
      () => lesson.palette[pick(lesson.palette.length)]
    );
    if (!codes.some(c => lesson.focus.includes(c)) || new Set(codes).size < 2)
      continue;
    const groups = codes.map(c => cells[c]);
    const durations = groups.map(g => sum(g.lengths));
    const total = sum(durations);
    const attacks = sum(groups.map(g => (g.silent ? 0 : g.lengths.length)));
    const quiet = sum(groups.map((g, i) => (g.silent ? durations[i] : 0)));
    const meter = track === 5 ? [3, 6, 9][pick(3)] : 4;
    const bar = track === 5 ? meter * 6 : 48;
    const phrase = groups.map(g => g.label).join(" → ");
    const context = track === 5 ? `Nhịp ${meter}/8` : "Nhịp 4/4";
    const prefix = `${context}, đọc từ đầu ô nhịp: ${phrase}.`;
    let ask: string, explain: string, answer: number, suffix: string;
    const unit = lesson.unit,
      name = lesson.unitName;
    const lengths = durations.map(n => numberLabel(n / unit)).join(" + ");
    const lastStart = total - durations[durations.length - 1];
    if (task === 0) {
      ask = `Cả mẫu dài bằng bao nhiêu ${name}?`;
      answer = total / unit;
      suffix = name;
      explain = `Quy từng hình ra ${name} rồi cộng: ${lengths} = ${numberLabel(answer)}.`;
    } else if (task === 1) {
      ask = "Cần gõ bao nhiêu lần để chơi hết mẫu?";
      answer = attacks;
      suffix = "lần";
      explain = `Số lần bắt đầu âm ở từng hình hoặc nhóm lần lượt là ${groups.map(g => (g.silent ? 0 : g.lengths.length)).join(" + ")}.`;
    } else if (task === 2) {
      if (!quiet) continue;
      ask = `Tổng thời gian im lặng bằng bao nhiêu ${name}?`;
      answer = quiet / unit;
      suffix = name;
      explain = `Chỉ cộng các dấu lặng: ${groups
        .filter(g => g.silent)
        .map(g => numberLabel(sum(g.lengths) / unit))
        .join(" + ")} = ${numberLabel(answer)} ${name}.`;
    } else if (task === 3) {
      if (groups.at(-1)!.silent) continue;
      ask = `Hình hoặc nhóm cuối bắt đầu sau khoảng thời gian bằng bao nhiêu ${name}, tính từ đầu mẫu?`;
      answer = lastStart / unit;
      suffix = name;
      explain = `Cộng trường độ trước hình cuối: ${durations
        .slice(0, -1)
        .map(n => numberLabel(n / unit))
        .join(" + ")} = ${numberLabel(answer)} ${name}.`;
    } else if (task === 4) {
      if (total % bar === 0) continue;
      ask = `Sau mẫu này cần thêm bao nhiêu ${name} để tới vạch nhịp kế tiếp?`;
      answer = (bar - (total % bar)) / unit;
      suffix = name;
      explain = `Một ô chứa ${bar / unit} ${name}. Phần đã dùng ở ô cuối là ${numberLabel((total % bar) / unit)}, nên còn ${numberLabel(answer)}.`;
    } else if (task === 5) {
      const audible = total - quiet;
      if (!quiet || !audible) continue;
      ask = `Nếu giữ mỗi âm đủ trường độ, phần có âm tương đương bao nhiêu ${name}?`;
      answer = audible / unit;
      suffix = name;
      explain = `Mẫu dài ${numberLabel(total / unit)} ${name}, trong đó phần lặng chiếm ${numberLabel(quiet / unit)}. Phần có âm còn ${numberLabel(answer)}.`;
    } else if (task === 6) {
      const pulse = track === 5 ? (meter === 3 ? 6 : 18) : 12;
      const starts: number[] = [];
      let tick = 0;
      for (const group of groups) {
        for (const duration of group.lengths) {
          if (!group.silent && tick % pulse === 0)
            starts.push(tick / pulse + 1);
          tick += duration;
        }
      }
      const beat =
        track === 5 ? (meter === 3 ? "móc đơn" : "đen chấm dôi") : "đen";
      ask = `Nếu metronome gõ theo nốt ${beat}, có bao nhiêu lần bắt đầu âm trùng với tiếng click?`;
      answer = starts.length;
      suffix = "lần";
      explain = `Đánh số tiếng click từ 1. Các âm bắt đầu trùng tiếng số ${starts.join(", ")}.`;
    } else {
      const skill = [
        {
          from: "hw",
          action: "thay mỗi nốt trắng và nốt tròn bằng các nốt đen đánh rời",
          step: 12,
          unit: "nốt đen",
        },
        {
          from: "q",
          action: "tách mỗi nốt đen thành hai móc đơn đánh rời",
          step: 6,
          unit: "móc đơn",
        },
        {
          from: "Tt",
          action: "bỏ tất cả dấu nối và đánh lại đầu từng nốt",
          step: 0,
          unit: "",
        },
        {
          from: "eq",
          action: "tách mỗi nốt đen và móc đơn thành các móc kép đánh rời",
          step: 3,
          unit: "móc kép",
        },
        {
          from: "d",
          action: "tách mỗi nốt đen chấm dôi thành ba móc đơn đánh rời",
          step: 6,
          unit: "móc đơn",
        },
        {
          from: "ab",
          action: "chỉ gõ nốt đầu tiên của mỗi nhóm liên ba",
          step: -1,
          unit: "",
        },
      ][track - 1];
      const affected = codes.filter(c => skill.from.includes(c));
      if (!affected.length) continue;
      ask = `Nếu ${skill.action} và chơi các hình còn lại như cũ, cả mẫu có bao nhiêu lần gõ?`;
      const changes = affected.map(c =>
        skill.step === -1
          ? -2
          : skill.step === 0
            ? 1
            : sum(cells[c].lengths) / skill.step - 1
      );
      answer = attacks + sum(changes);
      suffix = "lần";
      explain =
        skill.step === -1
          ? `Ban đầu có ${attacks} lần gõ. Mỗi nhóm liên ba bớt 2 lần gõ, nên còn ${attacks} − ${affected.length} × 2 = ${answer}.`
          : `Ban đầu có ${attacks} lần gõ. ${skill.step === 0 ? "Bỏ một dấu nối thì phải gõ thêm một lần." : "Khi chia thành " + skill.unit + ", số lần gõ tăng theo từng hình được tách."} Kết quả là ${attacks} + ${changes.join(" + ")} = ${answer}.`;
    }
    if (!Number.isInteger(answer) || answer < 1) continue;
    const key = [
      task,
      task === 4 ? meter : "",
      (task === 3 || task === 6 ? codes : [...codes].sort()).join(""),
    ].join("-");
    if (seen.has(key)) continue;
    seen.add(key);
    const low = Math.max(0, answer - pick(4));
    const options = Array.from({ length: 4 }, (_, i) => ({
      id: `n${low + i}`,
      label: `${low + i} ${suffix}`,
    }));
    result.push({
      id: `rq-${track}-${task}-${meter}-${codes.join("")}`,
      track,
      concept:
        track === 3 && codes.some(c => "tT".includes(c))
          ? "tie-continuation"
          : lesson.concept,
      prompt: `${prefix} ${ask}`,
      options,
      correctOptionId: `n${answer}`,
      explanation: explain,
    });
  }
  if (result.length !== lesson.count)
    throw new Error(`Incomplete Rhythm Quiz inventory at Level ${track}`);
  return result;
}
