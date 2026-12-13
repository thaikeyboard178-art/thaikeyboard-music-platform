/**
 * MT-05V2.R16C · Style DNA Analyzer (research). Describes WHAT a Style does in musical terms, as compact data a composer (a language
 * model, or a person) can read: grid and subdivision, per-role bar patterns with accents, syncopation, density, articulation (staccato
 * ratio), phrase periodicity, backbeat and kick–bass relation, and each track's vocabulary with the index a proposal must use.
 * Pure and deterministic. It composes nothing and changes nothing.
 */
import { sectionTypes, type StudioStyle } from "../model";
import { analyzeStyle, positionClass, type StyleAnalysis, type TrackAnalysis } from "./analysis";

export interface TrackDna {
  readonly trackId: string;
  readonly label: string;
  readonly role: TrackAnalysis["role"];
  readonly instrumentId: string;
  readonly group: string;
  /** Index → what the payload is. A proposal note is [tick, durationTicks, velocity, index]. */
  readonly vocabulary: readonly { readonly index: number; readonly payload: string; readonly uses: number }[];
  /** Per section: one string per bar, one character per grid step: . rest, o soft, x medium, X loud (a step with several notes shows the loudest). */
  readonly bars: Readonly<Record<string, readonly { readonly lane: string; readonly steps: string }[]>>;
  readonly syncopation: number;
  readonly notesPerBar: number;
  /** Mean note length divided by the grid step: well below 1 is staccato, above 2 is sustained. */
  readonly articulation: number;
  readonly meanVelocity: number;
}

export interface StyleDna {
  readonly title: string;
  readonly meter: string;
  readonly tempoBpm: number;
  readonly feel: "straight" | "triplet";
  readonly grid: { readonly stepTicks: number; readonly stepsPerBar: number; readonly stepsPerBeat: number; readonly barTicks: number };
  readonly sections: readonly { readonly type: string; readonly bars: number }[];
  /** Bars after which a section's drum pattern repeats exactly (1 = every bar identical), per section. */
  readonly phrasePeriod: Readonly<Record<string, number>>;
  readonly backbeatSteps: readonly number[];
  readonly kickBassLock: number;
  readonly tracks: readonly TrackDna[];
}

const glyph = (velocity: number) => velocity >= 100 ? "X" : velocity >= 70 ? "x" : "o";
const describe = (payload: object): string => {
  const p = payload as Record<string, unknown>;
  return [p.kind, p.hit, p.choice, p.degree, p.shape, p.direction, p.sourceMidi !== undefined ? `midi${p.sourceMidi}` : undefined].filter(value => value !== undefined).join(":");
};

export function styleDna(style: StudioStyle, analysis: StyleAnalysis = analyzeStyle(style)): StyleDna {
  const { grid } = analysis;
  const spb = grid.stepsPerBar;
  const phrasePeriod: Record<string, number> = {};
  const backbeat = new Set<number>();
  let lockHit = 0, lockAll = 0;
  const tracks: TrackDna[] = analysis.tracks.map(track => {
    const bars: Record<string, { lane: string; steps: string }[]> = {};
    let onsets = 0, off = 0, length = 0, count = 0, velocity = 0, barCount = 0;
    for (const type of sectionTypes) {
      const section = track.sections[type];
      if (!section || !section.notes.length) continue;
      const lanes = new Map<string, string[][]>();
      for (const note of section.notes) {
        const item = track.vocabulary[note.v]!;
        const lane = track.role === "drums" ? (item.hitClass ?? "perc") + (item.payload.kind === "hit" && /open/.test(item.payload.hit) ? "-open" : "") : describe(item.payload);
        const rows = lanes.get(lane) ?? Array.from({ length: section.bars }, () => new Array<string>(spb).fill("."));
        const step = Math.round(note.tick / grid.stepTicks);
        const bar = Math.min(section.bars - 1, Math.floor(step / spb));
        const here = rows[bar]![step % spb]!;
        const next = glyph(note.velocity);
        rows[bar]![step % spb] = here === "X" || (here === "x" && next === "o") ? here : next;
        lanes.set(lane, rows);
        onsets += 1; length += note.duration; velocity += note.velocity; count += 1;
        if (positionClass(step, grid) === "off16" || positionClass(step, grid) === "off8") off += 1;
      }
      bars[type] = [...lanes.entries()].flatMap(([lane, rows]) => rows.map(row => ({ lane, steps: row.join("") })));
      barCount += section.bars;
    }
    return { trackId: track.trackId, label: track.label, role: track.role, instrumentId: track.instrumentId, group: track.group,
      vocabulary: track.vocabulary.map(item => ({ index: item.index, payload: describe(item.payload), uses: item.uses })),
      bars, syncopation: onsets ? +(off / onsets).toFixed(2) : 0, notesPerBar: barCount ? +(onsets / barCount).toFixed(1) : 0,
      articulation: count ? +(length / count / grid.stepTicks).toFixed(2) : 0, meanVelocity: count ? Math.round(velocity / count) : 0 };
  });
  for (const info of analysis.sections) {
    const drum = analysis.tracks.find(track => track.role === "drums" && track.sections[info.type]);
    if (!drum) continue;
    const section = drum.sections[info.type]!;
    const perBar = Array.from({ length: section.bars }, (_, bar) => section.notes.filter(note => Math.floor(Math.round(note.tick / grid.stepTicks) / spb) === bar).map(note => `${Math.round(note.tick / grid.stepTicks) % spb}:${note.v}`).sort().join(","));
    phrasePeriod[info.type] = [1, 2, 4].find(period => period < section.bars ? perBar.every((value, bar) => value === perBar[bar % period]) : true) ?? section.bars;
    const accent = Math.max(1, ...section.notes.filter(note => drum.vocabulary[note.v]?.hitClass === "snare").map(note => note.velocity));
    const counts = new Map<number, number>();
    for (const note of section.notes) if (drum.vocabulary[note.v]?.hitClass === "snare" && note.velocity >= 0.75 * accent) counts.set(Math.round(note.tick / grid.stepTicks) % spb, (counts.get(Math.round(note.tick / grid.stepTicks) % spb) ?? 0) + 1);
    for (const [step, n] of counts) if (n >= 0.6 * section.bars) backbeat.add(step);
    const kicks = new Set(section.notes.filter(note => drum.vocabulary[note.v]?.hitClass === "kick").map(note => Math.round(note.tick / grid.stepTicks)));
    for (const bass of analysis.tracks.filter(track => track.role === "bass" && track.sections[info.type])) for (const note of bass.sections[info.type]!.notes) {
      const step = Math.round(note.tick / grid.stepTicks);
      lockAll += 1;
      if (kicks.has(step) || kicks.has(step - 1) || kicks.has(step + 1)) lockHit += 1;
    }
  }
  return { title: analysis.title, meter: `${analysis.meter.numerator}/${analysis.meter.denominator}`, tempoBpm: analysis.tempoBpm, feel: analysis.feel,
    grid: { stepTicks: grid.stepTicks, stepsPerBar: spb, stepsPerBeat: grid.stepsPerBeat, barTicks: grid.barTicks },
    sections: analysis.sections.map(({ type, bars }) => ({ type, bars })), phrasePeriod, backbeatSteps: [...backbeat].sort((a, b) => a - b),
    kickBassLock: lockAll ? +(lockHit / lockAll).toFixed(2) : 0, tracks };
}
