import type { RhythmMeter, WrittenDuration } from "../types";
import { durationToTicks } from "../rhythm/durations";
import { sustainNeedsTie, tieJoinsOnBeat } from "../rhythm/tiePurpose";

/**
 * Tap bars are put together from whole beats, the way a teacher writes them:
 * pick the figure being studied, put it on any beat, then fill the other beats.
 * The generator still checks every result against the Level rules.
 */
export type TapSegment = {
  kind: "note" | "rest";
  duration: WrittenDuration;
  tieGroupId?: string;
};
export type TapStudy = Readonly<{
  level: 1 | 3 | 4 | 5;
  focus: string;
  meter: RhythmMeter;
  bars: 1 | 2 | 4;
  /** The integrated study draws either a dot or a tie. */
  ties: boolean;
  /** Level 1 rest study, which needs two or three rests. */
  restStudy: boolean;
  maxFinePulses: number;
}>;

/** Written values separated by spaces; "-" marks a rest, "." a dot. */
type Cell = string;

const SIXTEENTHS: readonly Cell[] = ["16 16 16 16", "8 16 16", "16 16 8"];
const SIXTEENTH_RESTS: readonly Cell[] = ["-8 16 16", "16 16 -8", "-16 16 16 16", "16 -16 16 16"];
const SNAPS: readonly Cell[] = ["8. 16", "8. 16", "16 8."];
const SANDWICH: Cell = "16 8 16";
const PLAIN: readonly Cell[] = ["4", "8 8"];
const PLAIN_RESTS: readonly Cell[] = ["-4", "8 -8", "-8 8"];
const THREE_EIGHT: readonly Cell[] = ["4 8", "8 4", "8 8 8", "4."];
const THREE_EIGHT_RESTS: readonly Cell[] = ["4 -8", "8 -8 8", "8 8 -8", "8 -4"];

export function supportsTapBars(level: number, meter: RhythmMeter): level is TapStudy["level"] {
  return (
    (meter.denominator === 4 && (level === 1 || level === 3 || level === 4)) ||
    (level === 5 && meter.denominator === 8 && meter.numerator === 3)
  );
}

function parse(cell: Cell): TapSegment[] {
  return cell.split(" ").map(token => ({
    kind: token.startsWith("-") ? "rest" : "note",
    duration: {
      denominator: Math.abs(Number.parseInt(token, 10)) as WrittenDuration["denominator"],
      dots: token.endsWith(".") ? 1 : 0,
    },
  }));
}
const ticks = (cell: Cell) =>
  parse(cell).reduce((sum, segment) => sum + durationToTicks(segment.duration), 0);
const isFine = (cell: Cell) => /(^| )-?16|8\./.test(cell);

/** Figures that make the exercise about its focus. */
function figures(study: TapStudy): readonly Cell[] {
  const { level, focus, meter, ties } = study;
  if (level === 3) {
    if (focus === "ties") return [];
    return focus === "combined" && meter.numerator > 2
      ? ["4. 8", "4. 8", "2."]
      : ["4. 8"];
  }
  if (level !== 4) return [];
  switch (focus) {
    case "dots":
      return [...SNAPS, "4. 16 16", "4. 8"];
    case "snap":
      return ["8. 16"];
    case "sandwich":
      return [SANDWICH];
    case "integrated":
      return ties ? [SANDWICH] : ["8. 16", SANDWICH];
    default:
      return SIXTEENTHS;
  }
}

/** Everything that may fill the beats around the figure. */
function fillers(study: TapStudy): readonly Cell[] {
  const { level, focus, meter, ties } = study;
  if (level === 1) return ["4", "4", "2", "2", "1"];
  const long = meter.numerator > 2 ? ["2"] : [];
  if (level === 3)
    return [
      ...PLAIN, ...PLAIN, "2",
      ...(focus === "ties" ? [] : ["4. 8"]),
      ...(focus === "combined" && meter.numerator > 2 ? ["2."] : []),
    ];
  const fine =
    focus === "snap" ? [...SIXTEENTHS, ...SNAPS]
    : focus === "sandwich" ? [...SIXTEENTHS, SANDWICH]
    : focus === "dots" ? [...SIXTEENTHS, ...SNAPS, "4. 8", "4. 16 16"]
    : focus === "integrated" ? [...SIXTEENTHS, SANDWICH, ...(ties ? [] : SNAPS)]
    : SIXTEENTHS;
  return [...PLAIN, ...PLAIN, ...long, ...fine];
}

function restCells(study: TapStudy): readonly Cell[] {
  if (study.level === 1) return ["-4"];
  return study.level === 3
    ? [...PLAIN_RESTS, ...(study.focus === "ties" ? [] : ["4. -8"])]
    : [...PLAIN_RESTS, ...SIXTEENTH_RESTS];
}

/** Long values stay where the bar is still easy to read. */
function fits(cell: Cell, beat: number, meter: RhythmMeter): boolean {
  const beats = ticks(cell) / 480;
  if (beat + beats > meter.numerator) return false;
  if (meter.numerator !== 4 || beats === 1) return true;
  return beats === 2 ? beat % 2 === 0 : beat === 0;
}

const pick = <T,>(items: readonly T[], random: () => number): T =>
  items[Math.floor(random() * items.length)];

function fillBar(
  study: TapStudy,
  figure: Cell | null,
  rests: number,
  random: () => number
): TapSegment[] | null {
  const { meter } = study;
  const slots: (Cell | null | undefined)[] = Array(meter.numerator).fill(null);
  const canPlace = (cell: Cell, beat: number) =>
    fits(cell, beat, meter) &&
    !(beat === 0 && cell.startsWith("-")) &&
    slots.slice(beat, beat + ticks(cell) / 480).every(slot => slot === null);
  const place = (cell: Cell, beat: number) => {
    slots.fill(undefined, beat, beat + ticks(cell) / 480);
    slots[beat] = cell;
  };
  const beats = slots.map((_, beat) => beat);
  if (figure) {
    const open = beats.filter(beat => canPlace(figure, beat));
    if (!open.length) return null;
    place(figure, pick(open, random));
  }
  for (let index = 0; index < rests; index += 1) {
    const spots = beats.flatMap(beat =>
      restCells(study)
        .filter(cell => canPlace(cell, beat))
        .map(cell => [cell, beat] as const)
    );
    if (!spots.length) return null;
    place(...pick(spots, random));
  }
  for (const beat of beats) {
    if (slots[beat] !== null) continue;
    const options = fillers(study).filter(cell => canPlace(cell, beat));
    if (!options.length) return null;
    place(pick(options, random), beat);
  }
  const cells = slots.filter((cell): cell is Cell => typeof cell === "string");
  if (cells.filter(isFine).length > study.maxFinePulses) return null;
  const segments = cells.flatMap(parse);
  return segments.some((segment, index) =>
    segment.kind === "rest" && segments[index + 1]?.kind === "rest") ? null : segments;
}

const sixteenth = (segment: TapSegment) => segment.duration.denominator === 16;

/** Tie two neighbouring notes at any place where the writing needs a tie. */
function addTie(
  bars: TapSegment[][],
  meter: RhythmMeter,
  random: () => number
): boolean {
  const pairs: [TapSegment, TapSegment][] = [];
  bars.forEach((bar, index) => {
    let offset = 0;
    bar.forEach((left, at) => {
      const length = durationToTicks(left.duration);
      const right = bar[at + 1];
      if (right && left.kind === "note" && right.kind === "note" &&
        sustainNeedsTie(meter, offset, length + durationToTicks(right.duration)) &&
        tieJoinsOnBeat(meter, offset + length))
        pairs.push([left, right]);
      offset += length;
    });
    const last = bar.at(-1)!;
    const next = bars[index + 1]?.[0];
    if (next && last.kind === "note" && next.kind === "note") pairs.push([last, next]);
  });
  // Two tied sixteenths are legal but hard to read, so they stay an exception.
  const readable = pairs.filter(([left, right]) => !(sixteenth(left) && sixteenth(right)));
  const choices = readable.length ? readable : random() < 0.1 ? pairs : [];
  if (!choices.length) return false;
  for (const segment of pick(choices, random)) segment.tieGroupId = "tie-1";
  return true;
}

export function composeTapBars(
  study: TapStudy,
  random: () => number
): TapSegment[][] | null {
  const restTotal = study.restStudy ? (random() < 0.5 ? 2 : 3) : random() < 0.35 ? 1 : 0;
  const restsPerBar = Array<number>(study.bars).fill(0);
  for (let index = 0; index < restTotal; index += 1)
    restsPerBar[Math.floor(random() * study.bars)] += 1;
  const figureBar = Math.floor(random() * study.bars);
  const choices = figures(study);
  const bars: TapSegment[][] = [];
  for (let index = 0; index < study.bars; index += 1) {
    let bar: TapSegment[] | null = null;
    if (study.level === 5) {
      bar = parse(pick(restsPerBar[index] ? THREE_EIGHT_RESTS : THREE_EIGHT, random));
    } else {
      let rests = restsPerBar[index];
      let figure = choices.length && (index === figureBar || random() < 0.4)
        ? pick(choices, random) : null;
      if (figure === "4. 8" && rests === 1 && random() < 0.4) {
        figure = "4. -8";
        rests = 0;
      }
      bar = fillBar(study, figure, rests, random);
    }
    if (!bar) return null;
    bars.push(bar);
  }
  // The same bar twice in a row is what makes exercises feel repeated.
  const written = bars.map(bar => JSON.stringify(bar));
  if (written.some((bar, index) => index > 0 && bar === written[index - 1])) return null;
  if (study.ties && !addTie(bars, study.meter, random)) return null;
  return bars;
}
