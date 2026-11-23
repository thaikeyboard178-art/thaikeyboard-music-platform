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

// The original stimulus also exists in already-open Scored decks. Decode the
// same written labels that the question author uses so those decks render too.
const byLabel = new Map(
  Object.entries(cells).map(([code, cell]) => [cell.label, code])
);
export function readQuizPhrase(prompt: string | undefined) {
  const match =
    /^Nhịp (4\/4|[369]\/8), đọc từ đầu ô nhịp: ([^.]+)\. (.+)$/u.exec(
      prompt ?? ""
    );
  if (!match) return null;
  const codes: string[] = [];
  for (const label of match[2].split(" → ")) {
    const code = byLabel.get(label);
    if (!code) return null;
    codes.push(code);
  }
  return {
    meter: match[1],
    codes,
    question: match[3],
    prefix: prompt!.slice(0, -match[3].length),
  };
}
export type QuizPhrase = NonNullable<ReturnType<typeof readQuizPhrase>>;
