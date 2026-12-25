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
import { cells, writtenTicks, type QuizPhrase, type QuizRows } from "./phraseNotation";

// Engrave the exact figures used in the question, with barlines and beams by
// beat. Scored decks opened before the bank was corrected can still hold a note
// that runs over a barline; that boundary is only marked below the staff.
const GAP_WIDTH = 76;
const HIGHLIGHT = "#c2410c";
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

/** A dashed box with a question mark where the bar is still incomplete. */
function drawGap(
  host: HTMLDivElement,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const svg = host.querySelector("svg")!;
  const make = (name: string, attributes: Record<string, string | number>) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes))
      node.setAttribute(key, String(value));
    return svg.appendChild(node);
  };
  make("rect", {
    x,
    y,
    width,
    height,
    rx: 6,
    fill: "#fff6e0",
    stroke: "#a85b00",
    "stroke-width": 1.5,
    "stroke-dasharray": "5 4",
    "data-quiz-gap": "true",
  });
  make("text", {
    x: x + width / 2,
    y: y + height / 2 + 9,
    "text-anchor": "middle",
    "font-family": "sans-serif",
    "font-size": 26,
    "font-weight": 700,
    fill: "#a85b00",
    stroke: "none",
  }).textContent = "?";
}

/** Four numbered bars, side by side where there is room. */
export function drawQuizRows(host: HTMLDivElement, rows: QuizRows, available: number) {
  const [top, bottom] = rows.meter.split("/").map(Number);
  const beat = bottom === 8 ? 18 : 12;
  const columns = available >= 560 ? 2 : 1;
  // A crowded bar is drawn at its natural width and the whole picture is scaled down.
  const crowded = Math.max(...rows.rows.map(row => row.codes.flatMap(writtenTicks).length));
  const columnWidth = Math.max(available / columns, 110 + crowded * 31);
  const width = columnWidth * columns;
  const rowHeight = 104;
  const lines = Math.ceil(rows.rows.length / columns);
  host.replaceChildren();
  const renderer = new Renderer(host, Renderer.Backends.SVG);
  renderer.resize(width, lines * rowHeight);
  const context = renderer.getContext();
  rows.rows.forEach(({ codes, joins }, index) => {
    const x = (index % columns) * columnWidth;
    const y = Math.floor(index / columns) * rowHeight;
    const stave = new Stave(x + 32, y, columnWidth - 44);
    stave.addTimeSignature(rows.meter);
    stave.setEndBarType(BarlineType.SINGLE).setContext(context).draw();
    context.save().setFont("sans-serif", 20, "bold").setFillStyle("#8c3f2c");
    context.fillText(String(index + 1), x + 8, stave.getYForLine(2) + 7);
    context.restore();
    const row = codes.map(createCell);
    const beams: Beam[] = [];
    if (rows.beamed) {
      let group = [row[0].notes[0]];
      for (let i = 0; i < row.length; i++) {
        if (joins[i]) group.push(row[i + 1].notes[0]);
        else {
          if (group.length > 1) beams.push(new Beam(group));
          if (row[i + 1]) group = [row[i + 1].notes[0]];
        }
      }
    } else beams.push(...beamByBeat(row, 0, beat));
    const voice = new Voice({ numBeats: top, beatValue: bottom })
      .setMode(Voice.Mode.SOFT)
      .addTickables(row.flatMap(cell => cell.notes));
    new Formatter().joinVoices([voice]).formatToStave([voice], stave);
    voice.draw(context, stave);
    for (const beam of beams) beam.setContext(context).draw();
    for (const cell of row)
      for (const mark of [cell.beam, cell.tuplet, cell.tie]) mark?.setContext(context).draw();
  });
  const svg = host.querySelector("svg")!;
  svg.setAttribute("viewBox", `0 0 ${width} ${lines * rowHeight}`);
  svg.setAttribute("width", String(available));
  svg.setAttribute("height", String((lines * rowHeight * available) / width));
  svg.style.width = `${available}px`;
  svg.style.height = "auto";
  svg.setAttribute("data-quiz-notation", "bar-comparison");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", rows.prefix);
}

export function drawQuizPhrase(
  host: HTMLDivElement,
  phrase: QuizPhrase,
  width: number
) {
  const [top, bottom] = phrase.meter.split("/").map(Number);
  const beat = bottom === 8 ? 18 : 12;
  // Rows break between beats, so a beamed beat is never torn in two.
  const beats: DrawnCell[][] = [[]];
  let tick = 0;
  for (const code of phrase.codes) {
    const cell = createCell(code);
    beats[beats.length - 1].push(cell);
    tick += cell.ticks.reduce((a, b) => a + b, 0);
    if (tick % beat === 0) beats.push([]);
  }
  if (beats[beats.length - 1].length === 0) beats.pop();
  const space = (group: readonly DrawnCell[]) =>
    40 * group.reduce((all, cell) => all + cell.notes.length, 0);
  const rows: DrawnCell[][] = [[]];
  beats.forEach((group, index) => {
    const row = rows[rows.length - 1];
    const gapWidth =
      phrase.missing && index === beats.length - 1 ? GAP_WIDTH : 0;
    if (row.length && space(row) + space(group) + gapWidth > width - 100)
      rows.push([...group]);
    else row.push(...group);
  });
  const markedCell = rows.flat()[phrase.marked];
  if (markedCell) {
    const style = { fillStyle: HIGHLIGHT, strokeStyle: HIGHLIGHT };
    for (const note of markedCell.notes) {
      note.setStyle(style);
      note.setStemStyle(style);
      note.setFlagStyle(style);
    }
    for (const mark of [markedCell.beam, markedCell.tuplet, markedCell.tie])
      mark?.setStyle(style);
  }
  host.replaceChildren();
  const renderer = new Renderer(host, Renderer.Backends.SVG);
  const rowHeight = 134;
  renderer.resize(width, rows.length * rowHeight);
  const context = renderer.getContext();
  const full = (top * 48) / bottom;
  const bar = phrase.unchecked
    ? Math.max(1, rows.flat().reduce((all, cell) => all + cell.ticks.reduce((a, b) => a + b, 0), 0))
    : full;
  let pos = 0;
  let number = 0;
  let barlines = 0;
  rows.forEach((row, index) => {
    const y = index * rowHeight;
    const stave = new Stave(8, y + 15, width - 16);
    if (index === 0) stave.addClef("percussion").addTimeSignature(phrase.meter);
    const gap = phrase.missing && index === rows.length - 1;
    const rowTicks = row
      .flatMap(group => group.ticks)
      .reduce((a, b) => a + b, 0);
    const closes = row.length > 0 && (pos + rowTicks) % bar === 0;
    if (gap || closes) barlines++;
    stave
      .setEndBarType(gap || closes ? BarlineType.SINGLE : BarlineType.NONE)
      .setContext(context)
      .draw();
    if (gap) {
      const right = stave.getX() + stave.getWidth() - 10;
      const left =
        row.length > 0 ? right - GAP_WIDTH + 14 : stave.getNoteStartX() + 10;
      const boxTop = stave.getYForLine(0) - 8;
      drawGap(host, left, boxTop, right - left, stave.getYForLine(4) + 8 - boxTop);
    }
    if (row.length === 0) return;
    const notes = row.flatMap(group => group.notes);
    const ticks = row.flatMap(group => group.ticks);
    const beams = beamByBeat(row, pos, beat);
    const tickables: (StaveNote | BarNote)[] = [];
    let end = pos;
    for (const [i, note] of notes.entries()) {
      tickables.push(note);
      end += ticks[i];
      // The stave itself draws the barline that ends a row.
      if (end % bar === 0 && i < notes.length - 1) {
        tickables.push(new BarNote(BarlineType.SINGLE));
        barlines++;
      }
    }
    const voice = new Voice({ numBeats: top, beatValue: bottom })
      .setMode(Voice.Mode.SOFT)
      .addTickables(tickables);
    const formatter = new Formatter().joinVoices([voice]);
    if (gap)
      formatter.format(
        [voice],
        stave.getNoteEndX() - stave.getNoteStartX() - GAP_WIDTH - 14
      );
    else formatter.formatToStave([voice], stave);
    voice.draw(context, stave);
    for (const beam of beams) beam.setContext(context).draw();
    if (phrase.numbered) {
      context.save().setFont("sans-serif", 14, "bold").setFillStyle("#8c3f2c");
      for (const note of notes) {
        const label = String(++number);
        context.fillText(label, note.getAbsoluteX() + 6 - 4 * label.length, y + 116);
      }
      context.restore();
    }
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
  svg.setAttribute("data-barlines", String(barlines));
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", phrase.prefix);
}
