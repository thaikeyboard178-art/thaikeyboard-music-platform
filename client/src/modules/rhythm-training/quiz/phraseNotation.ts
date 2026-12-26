type Cell = { label: string; lengths: number[]; silent?: boolean };
export const cells: Record<string, Cell> = {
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

/** Written note values of one figure; a tied pair is two notes. */
export function writtenTicks(code: string): number[] {
  if (code === "T") return [12, 12];
  if (code === "t") return [12, 6];
  return cells[code].lengths;
}

/**
 * Textbook notation: no single note or rest runs over a barline, and a triplet
 * starts on a beat and stays inside its bar. A tied pair may cross a barline
 * between its two notes.
 */
export function isWritablePhrase(codes: readonly string[], bar: number): boolean {
  let tick = 0;
  for (const code of codes) {
    const triplet = code === "a" || code === "b";
    if (triplet && tick % 12 !== 0) return false;
    const values = writtenTicks(code);
    const parts = triplet ? [values.reduce((a, b) => a + b, 0)] : values;
    for (const length of parts) {
      if ((tick % bar) + length > bar) return false;
      tick += length;
    }
  }
  return true;
}

// The original stimulus also exists in already-open Scored decks. Decode the
// same written labels that the question author uses so those decks render too.
const byLabel = new Map(
  Object.entries(cells).map(([code, cell]) => [cell.label, code])
);
/** Follows the label of the figure a question points at. */
export const MARKED = " (màu cam)";

/** Stands for a bar with nothing written in it yet. */
const EMPTY_BAR = "(ô nhịp trống)";

export type QuizRow = Readonly<{
  codes: readonly string[];
  /** joins[i]: a beam runs from figure i to the next one. */
  joins: readonly boolean[];
}>;
const NEXT = " → ";
const JOINED = " + ";
/** Four bars to compare. A join written with "+" is a beam. */
export function writeRows(meter: string, rows: readonly QuizRow[], question: string) {
  const bars = rows.map(({ codes, joins }, row) =>
    `ô ${row + 1}: ${codes.map((code, i) => cells[code].label + (i === codes.length - 1 ? "" : joins[i] ? JOINED : NEXT)).join("")}`
  );
  return `Nhịp ${meter}, so sánh bốn ô nhịp: ${bars.join("; ")}. ${question}`;
}

export function readQuizRows(prompt: string | undefined) {
  const match = /^Nhịp ([234]\/4|[369]\/8), so sánh bốn ô nhịp: ([^.]+)\. (.+)$/u.exec(prompt ?? "");
  if (!match) return null;
  const rows: QuizRow[] = [];
  for (const bar of match[2].split("; ")) {
    const codes: string[] = [];
    const joins: boolean[] = [];
    for (const part of bar.replace(/^ô \d: /u, "").split(NEXT)) {
      const labels = part.split(JOINED);
      for (const [i, label] of labels.entries()) {
        const code = byLabel.get(label);
        if (!code) return null;
        codes.push(code);
        joins.push(i < labels.length - 1);
      }
    }
    rows.push({ codes, joins });
  }
  return {
    meter: match[1],
    rows,
    question: match[3],
    /** The beams themselves are the question, so draw them exactly as written. */
    beamed: rows.some(row => row.joins.some(Boolean)),
    prefix: prompt!.slice(0, -match[3].length),
  };
}
export type QuizRows = NonNullable<ReturnType<typeof readQuizRows>>;

export function readQuizPhrase(prompt: string | undefined) {
  const match =
    /^Nhịp ([234]\/4|[369]\/8), đọc từ đầu ô nhịp: ([^.]+)\. (.+)$/u.exec(
      prompt ?? ""
    );
  if (!match) return null;
  const codes: string[] = [];
  const labels = match[2] === EMPTY_BAR ? [] : match[2].split(" → ");
  let marked = -1;
  for (const label of labels) {
    const plain = label.endsWith(MARKED) ? label.slice(0, -MARKED.length) : label;
    if (plain !== label) marked = codes.length;
    const code = byLabel.get(plain);
    if (!code) return null;
    codes.push(code);
  }
  return {
    meter: match[1],
    codes,
    question: match[3],
    /** The question asks what the last bar still needs, so the staff shows the gap. */
    missing: /còn thiếu|còn trống/u.test(match[3]),
    /** Index of the figure drawn in orange, or -1. */
    marked,
    /** The barline or the length is the question, so nothing on the staff gives it away. */
    unchecked: /đã đủ (phách|móc đơn) chưa|thiếu vạch nhịp ở giữa|bị thừa/u.test(match[3]),
    /** The answer is a note by its number, so the staff numbers every note and rest. */
    numbered: /nốt số mấy/u.test(match[3]),
    prefix: prompt!.slice(0, -match[3].length),
  };
}
export type QuizPhrase = NonNullable<ReturnType<typeof readQuizPhrase>>;
