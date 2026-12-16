/**
 * MT-05V2.R18B · the Chord Track is edited where it is drawn. This module is the pure part: which chord-loop bar each bar of the song
 * plays (so an edit goes to the SOURCE loop, never to a copy), the blocks the lane draws, and the checked edits a popup or a drag makes.
 * Nothing here owns state; the Studio applies the returned bars to the one project.
 */
import { sortedChords, progressionIssues, type ChordBar, type ChordSlot, type Meter, type StudioProject, type TimelineEntry } from "./project";

export type ChordScope = { readonly kind: "global" } | { readonly kind: "section"; readonly sectionId: string };
export const scopeKey = (scope: ChordScope) => scope.kind === "global" ? "global" : `section:${scope.sectionId}`;
export const sameScope = (a: ChordScope, b: ChordScope) => scopeKey(a) === scopeKey(b);

export interface BarSource {
  /** Bar of the song, counted from 1. */
  readonly bar: number;
  /** False for a bar that has no harmony (a drum-only Intro): there is nothing to edit there. */
  readonly harmonic: boolean;
  readonly scope: ChordScope;
  /** Which bar of the source chord loop this bar plays (0-based). With an empty Section loop this is the bar the first edit creates. */
  readonly index: number;
  /** Bars in the source loop. */
  readonly length: number;
  readonly sectionId: string;
  readonly sectionLabel: string;
}

/** For every bar of the song, the bar of the chord loop it plays: Global counts one continuous loop over the harmonic bars, Section restarts in each pass. */
export function barSources(timeline: readonly TimelineEntry[], project: Pick<StudioProject, "harmonyMode" | "globalProgression">): BarSource[] {
  const output: BarSource[] = [];
  let counter = 0;
  const globalLength = project.globalProgression.length;
  for (const entry of timeline) {
    const passBars = Math.max(1, entry.bars / entry.section.repeat);
    for (let at = 0; at < entry.bars; at++) {
      const bar = entry.startBar + at;
      const base = { bar, sectionId: entry.section.id, sectionLabel: entry.label };
      if (!entry.harmony) { output.push({ ...base, harmonic: false, scope: { kind: "global" }, index: 0, length: 0 }); continue; }
      if (project.harmonyMode === "global") {
        output.push({ ...base, harmonic: true, scope: { kind: "global" }, index: globalLength ? counter % globalLength : counter, length: globalLength });
        counter += 1;
      } else {
        const length = entry.section.progression.length;
        const inPass = entry.section.continuousHarmony ? at : at % passBars;
        output.push({ ...base, harmonic: true, scope: { kind: "section", sectionId: entry.section.id }, index: length ? inPass % length : inPass, length });
      }
    }
  }
  return output;
}

export const progressionOf = (project: Pick<StudioProject, "globalProgression" | "sections">, scope: ChordScope): readonly ChordBar[] =>
  scope.kind === "global" ? project.globalProgression : project.sections.find(section => section.id === scope.sectionId)?.progression ?? [];

/** Every song bar that plays the same source bar: what a popup tells the person before they change a bar that repeats. */
export const barsSharing = (sources: readonly BarSource[], of: BarSource) =>
  sources.filter(item => item.harmonic && sameScope(item.scope, of.scope) && item.index === of.index).map(item => item.bar);

export interface ChordBlock {
  /** Song bar the block starts in (from 1) and its beat in that bar (from 1). */
  readonly bar: number;
  readonly position: number;
  /** Start and end counted in meter units from the start of the song (a unit is a beat in 4/4 and an eighth in 6/8). */
  readonly startUnit: number;
  readonly endUnit: number;
  readonly symbol: string;
  readonly scope: ChordScope;
  /** The source bar and beat this block is stored at. */
  readonly index: number;
}

/** The blocks of the lane, from the source loops. A chord lasts until the next chord, through held bars, up to the end of the harmonic stretch. */
export function chordBlocks(sources: readonly BarSource[], project: Pick<StudioProject, "globalProgression" | "sections">, units: number): ChordBlock[] {
  const blocks: ChordBlock[] = [];
  let open: { block: Omit<ChordBlock, "endUnit"> } | undefined;
  const close = (end: number) => { if (open) { blocks.push({ ...open.block, endUnit: end }); open = undefined; } };
  for (const source of sources) {
    const origin = (source.bar - 1) * units;
    if (!source.harmonic) { close(origin); continue; }
    const progression = progressionOf(project, source.scope);
    const bar = progression[source.index];
    for (const chord of bar ? sortedChords(bar) : []) {
      close(origin + chord.position - 1);
      open = { block: { bar: source.bar, position: chord.position, startUnit: origin + chord.position - 1, symbol: chord.symbol, scope: source.scope, index: source.index } };
    }
  }
  close(sources.length * units);
  return blocks.filter(block => block.endUnit > block.startUnit);
}

// ---- checked edits (each returns the new bars, or the reason it is refused) ------------------------------------------------------

export type Edited = { readonly bars: ChordBar[]; readonly error?: undefined } | { readonly error: string; readonly bars?: undefined };

const padTo = (bars: readonly ChordBar[], index: number): ChordBar[] => {
  const next = bars.map(bar => ({ chords: bar.chords.map(chord => ({ ...chord })) }));
  while (next.length <= index) next.push({ chords: [] });
  return next;
};

function checked(bars: ChordBar[], meter: Meter): Edited {
  const issues = progressionIssues(bars, meter);
  return issues.length ? { error: issues[0]! } : { bars };
}

/** Puts a chord at a beat of a bar, replacing the chord that is already there. A bar beyond the loop's end extends the loop with held bars. */
export function putChord(bars: readonly ChordBar[], index: number, position: number, symbol: string, meter: Meter): Edited {
  if (position < 1 || position > meter.numerator) return { error: `Beat ${position} is outside the bar.` };
  const next = padTo(bars, index);
  next[index] = { chords: [...next[index]!.chords.filter(chord => chord.position !== position), { symbol, position }].sort((a, b) => a.position - b.position) };
  return checked(next, meter);
}

export function removeChord(bars: readonly ChordBar[], index: number, position: number, meter: Meter): Edited {
  if (!bars[index]) return { error: "There is no such bar." };
  const next = padTo(bars, 0);
  next[index] = { chords: next[index]!.chords.filter(chord => chord.position !== position) };
  return checked(next, meter);
}

/** Changes one chord's symbol and/or beat. Moving onto a beat that has another chord is refused instead of replacing it. */
export function editChord(bars: readonly ChordBar[], index: number, position: number, change: { readonly symbol?: string; readonly position?: number }, meter: Meter): Edited {
  const bar = bars[index];
  const current = bar?.chords.find(chord => chord.position === position);
  if (!bar || !current) return { error: "There is no such chord." };
  const to = change.position ?? position;
  if (to !== position && bar.chords.some(chord => chord.position === to)) return { error: `Beat ${to} already has a chord.` };
  if (to < 1 || to > meter.numerator) return { error: `Beat ${to} is outside the bar.` };
  const next = padTo(bars, 0);
  next[index] = { chords: next[index]!.chords.map(chord => chord.position === position ? { symbol: change.symbol ?? chord.symbol, position: to } : chord).sort((a, b) => a.position - b.position) };
  return checked(next, meter);
}

/** Moves a chord to another bar and/or beat of the SAME loop. */
export function moveChord(bars: readonly ChordBar[], from: { readonly index: number; readonly position: number }, to: { readonly index: number; readonly position: number }, meter: Meter): Edited {
  const chord = bars[from.index]?.chords.find(item => item.position === from.position);
  if (!chord) return { error: "There is no such chord." };
  if (from.index === to.index && from.position === to.position) return { bars: bars.map(bar => ({ chords: bar.chords.map(item => ({ ...item })) })) };
  if (bars[to.index]?.chords.some(item => item.position === to.position)) return { error: `Bar ${to.index + 1}, beat ${to.position} already has a chord.` };
  if (to.position < 1 || to.position > meter.numerator) return { error: `Beat ${to.position} is outside the bar.` };
  const next = padTo(bars, to.index);
  next[from.index] = { chords: next[from.index]!.chords.filter(item => item.position !== from.position) };
  next[to.index] = { chords: [...next[to.index]!.chords, { symbol: chord.symbol, position: to.position }].sort((a, b) => a.position - b.position) };
  return checked(next, meter);
}

/** The first free beat after a chord (then any free beat), for Add Chord and Duplicate; undefined when the bar is full. */
export function nextFreeBeat(bar: ChordBar | undefined, after: number, units: number): number | undefined {
  const used = new Set((bar?.chords ?? []).map(chord => chord.position));
  for (let position = after + 1; position <= units; position++) if (!used.has(position)) return position;
  for (let position = 1; position <= units; position++) if (!used.has(position)) return position;
  return undefined;
}

/** Splits the bar's beats into the cells the popup draws: each chord with the beats it holds. */
export function barCells(bar: ChordBar | undefined, units: number): { readonly chord?: ChordSlot; readonly from: number; readonly to: number }[] {
  const chords = bar ? sortedChords(bar) : [];
  const cells: { chord?: ChordSlot; from: number; to: number }[] = [];
  let beat = 1;
  for (const [at, chord] of chords.entries()) {
    if (chord.position > beat) cells.push({ from: beat, to: chord.position - 1 });
    cells.push({ chord, from: chord.position, to: (chords[at + 1]?.position ?? units + 1) - 1 });
    beat = (chords[at + 1]?.position ?? units + 1);
  }
  if (beat <= units) cells.push({ from: beat, to: units });
  return cells;
}

/** Bars of a loop changed as a whole: insert an empty or copied bar, or remove one (the loop keeps at least one bar). */
export function insertBar(bars: readonly ChordBar[], after: number, copy: boolean, meter: Meter, max: number): Edited {
  if (bars.length >= max) return { error: `A chord loop has at most ${max} bars.` };
  const next = padTo(bars, 0);
  next.splice(after + 1, 0, { chords: copy && bars[after] ? bars[after]!.chords.map(chord => ({ ...chord })) : [] });
  return checked(next, meter);
}
export function deleteBar(bars: readonly ChordBar[], index: number, meter: Meter): Edited {
  if (bars.length <= 1) return { error: "A chord loop keeps at least one bar." };
  return checked(padTo(bars.filter((_, at) => at !== index), 0), meter);
}
