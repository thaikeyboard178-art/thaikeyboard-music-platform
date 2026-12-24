import {
  BarNote,
  BarlineType,
  Beam,
  Dot,
  Formatter,
  Renderer,
  Stave,
  StaveNote,
  StaveTie,
  Tuplet,
  Voice,
} from "vexflow";
import { cells, writtenTicks, type QuizPhrase } from "./phraseNotation";

// Engrave the exact figures used in the question, with barlines and beams by
// beat. Scored decks opened before the bank was corrected can still hold a note
// that runs over a barline; that boundary is only marked below the staff.
const durations: Record<number, string> = {
  3: "16",
  6: "8",
  9: "8d",
  12: "q",
  18: "qd",
  24: "h",
  36: "hd",
  48: "w",
};
function createCell(code: string) {
  const cell = cells[code];
  const tied = code === "T" || code === "t";
  const ticks = writtenTicks(code);
  const notes = ticks.map(length => {
    const duration =
      code === "a" ? "8" : code === "b" ? "q" : durations[length];
    const dotted = duration.endsWith("d");
    const note = new StaveNote({
      keys: ["b/4"],
      duration: duration + (cell.silent ? "r" : ""),
      dots: dotted ? 1 : 0,
      stemDirection: 1,
    });
    if (dotted) Dot.buildAndAttach([note], { all: true });
    return note;
  });
  const beam = code === "a" ? new Beam(notes) : null;
  const tuplet =
    notes.length === 3
      ? new Tuplet(notes, {
          numNotes: 3,
          notesOccupied: 2,
          bracketed: true,
          ratioed: false,
        })
      : null;
  const tie = tied
    ? new StaveTie({ firstNote: notes[0], lastNote: notes[1] })
    : null;
  return { notes, ticks, beam, tuplet, tie, silent: !!cell.silent };
}

type DrawnCell = ReturnType<typeof createCell>;

/** Beam neighbouring flagged notes that share one beat; rests break a beam. */
function beamByBeat(row: readonly DrawnCell[], start: number, beat: number) {
  const beams: Beam[] = [];
  let pending: StaveNote[] = [];
  let pendingBeat = -1;
  const flush = () => {
    if (pending.length > 1) beams.push(new Beam(pending));
    pending = [];
  };
  let tick = start;
  for (const cell of row) {
    for (const [i, note] of cell.notes.entries()) {
      const length = cell.ticks[i];
      const index = Math.floor(tick / beat);
      const beamable =
        !cell.silent &&
        !cell.tuplet &&
        length < 12 &&
        tick + length <= (index + 1) * beat;
      if (!beamable || index !== pendingBeat) flush();
      if (beamable) pending.push(note);
      pendingBeat = index;
      tick += length;
    }
  }
  flush();
  return beams;
}

export function drawQuizPhrase(
  host: HTMLDivElement,
  phrase: QuizPhrase,
  width: number
) {
  const rows: ReturnType<typeof createCell>[][] = [[]];
  let used = 0;
  for (const code of phrase.codes) {
    const cell = createCell(code);
    const space = 40 * cell.notes.length;
    if (used && used + space > width - 100) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1].push(cell);
    used += space;
  }
  host.replaceChildren();
  const renderer = new Renderer(host, Renderer.Backends.SVG);
  const rowHeight = 134;
  renderer.resize(width, rows.length * rowHeight);
  const context = renderer.getContext();
  const [top, bottom] = phrase.meter.split("/").map(Number);
  const bar = (top * 48) / bottom;
  const beat = bottom === 8 ? 18 : 12;
  let pos = 0;
  rows.forEach((row, index) => {
    const y = index * rowHeight;
    const stave = new Stave(8, y + 15, width - 16);
    if (index === 0) stave.addClef("percussion").addTimeSignature(phrase.meter);
    stave.setEndBarType(BarlineType.NONE).setContext(context).draw();
    const notes = row.flatMap(group => group.notes);
    const ticks = row.flatMap(group => group.ticks);
    const beams = beamByBeat(row, pos, beat);
    const tickables: (StaveNote | BarNote)[] = [];
    let end = pos;
    for (const [i, note] of notes.entries()) {
      tickables.push(note);
      end += ticks[i];
      if (end % bar === 0) tickables.push(new BarNote(BarlineType.SINGLE));
    }
    const voice = new Voice({ numBeats: top, beatValue: bottom })
      .setMode(Voice.Mode.SOFT)
      .addTickables(tickables);
    new Formatter().joinVoices([voice]).formatToStave([voice], stave);
    voice.draw(context, stave);
    for (const beam of beams) beam.setContext(context).draw();
    for (const group of row) {
      for (const mark of [group.beam, group.tuplet, group.tie])
        mark?.setContext(context).draw();
    }
    for (const [i, note] of notes.entries()) {
      const end = pos + ticks[i];
      for (
        let mark = (Math.floor(pos / bar) + 1) * bar;
        mark < end;
        mark += bar
      ) {
        const left = note.getAbsoluteX();
        const right = notes[i + 1]?.getAbsoluteX() ?? stave.getNoteEndX();
        const x = left + ((right - left) * (mark - pos)) / ticks[i];
        context.save().setFont("sans-serif", 11).setFillStyle("#526471");
        context.fillText(
          `Ô ${1 + mark / bar}`,
          Math.min(width - 27, x - 4),
          y + 116
        );
        context.restore();
      }
      pos = end;
    }
  });
  const svg = host.querySelector("svg")!;
  svg.setAttribute("viewBox", `0 0 ${width} ${rows.length * rowHeight}`);
  svg.setAttribute("data-quiz-notation", "rhythmic-phrase");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", phrase.prefix);
}
