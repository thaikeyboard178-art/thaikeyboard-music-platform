/**
 * MT-05V2.R16 · Style analysis. Turns a Style into the structured description a generator (the local composer, or a language model
 * behind a server endpoint later) needs: the grid, each track's role, its vocabulary of event payloads, and its notes per section.
 * Pure and deterministic: the same Style always gives the same vocabulary order, so a stored proposal can refer to payloads by index.
 */
import { canonicalHit } from "../drum-key-map";
import { coreInstrumentCatalog } from "../core-sound-library";
import { PPQ, sectionTypes, styleSection, type PatternEvent, type StudioSectionType, type StudioStyle, type StyleTrack } from "../model";
import { patternBarsForTrack } from "../style";

/** An event without its timing: what is played, not when. */
export type Payload = PatternEvent extends infer E ? E extends PatternEvent ? Omit<E, "trackId" | "tick" | "durationTicks" | "velocity"> : never : never;
export type TrackRole = "drums" | "bass" | "comping" | "pad" | "line";
export type HitClass = "kick" | "snare" | "hat" | "ride" | "crash" | "tom" | "perc";
export type PositionClass = "down" | "beat" | "off8" | "off16";

export interface Grid {
  readonly stepTicks: number;
  readonly stepsPerBar: number;
  readonly stepsPerBeat: number;
  readonly barTicks: number;
  /** Share of all original onsets that fall exactly on the grid. */
  readonly aligned: number;
}

export interface VocabItem {
  readonly payload: Payload;
  /** Index among the track's payloads. */
  readonly index: number;
  readonly uses: number;
  /** Drums only. */
  readonly hitClass?: HitClass;
  /** The shortest duration this payload needs to stay valid (a strum needs room for its strings). */
  readonly minDuration: number;
  readonly meanVelocity: number;
  readonly meanLength: number;
  /** How often it was used at each position class in the original. */
  readonly at: Readonly<Record<PositionClass, number>>;
}

export interface Note {
  readonly tick: number;
  readonly duration: number;
  readonly velocity: number;
  readonly v: number;
}

export interface TrackAnalysis {
  readonly trackId: string;
  readonly label: string;
  readonly role: TrackRole;
  readonly instrumentId: string;
  readonly group: string;
  readonly vocabulary: readonly VocabItem[];
  readonly sections: Readonly<Partial<Record<StudioSectionType, { readonly bars: number; readonly notes: readonly Note[] }>>>;
  /** Notes per bar, over the main sections. */
  readonly density: number;
  readonly meanVelocity: number;
  readonly polyphony: number;
}

export interface StyleAnalysis {
  readonly styleId: string;
  readonly revision: string;
  readonly title: string;
  readonly meter: { readonly numerator: number; readonly denominator: number };
  readonly tempoBpm: number;
  readonly grid: Grid;
  readonly feel: "straight" | "triplet";
  readonly tracks: readonly TrackAnalysis[];
  readonly sections: readonly { readonly type: StudioSectionType; readonly bars: number; readonly tracks: number; readonly notes: number }[];
  readonly fingerprint: string;
}

const stepCandidates = [240, 320, 160, 120, 480];

export const positionClass = (step: number, grid: Grid): PositionClass => {
  const inBar = ((step % grid.stepsPerBar) + grid.stepsPerBar) % grid.stepsPerBar;
  if (inBar === 0) return "down";
  const inBeat = inBar % grid.stepsPerBeat;
  if (inBeat === 0) return "beat";
  return grid.stepsPerBeat % 2 === 0 && inBeat === grid.stepsPerBeat / 2 ? "off8" : "off16";
};

export const metricWeight: Record<PositionClass, number> = { down: 1, beat: 0.7, off8: 0.5, off16: 0.25 };

export function hitClassOf(hit: string): HitClass {
  const name = canonicalHit(hit);
  if (/kick/.test(name)) return "kick";
  if (/snare|side-stick|clap/.test(name)) return "snare";
  if (/hi-hat|hat|closed|pedal/.test(name)) return "hat";
  if (/ride/.test(name)) return "ride";
  if (/crash|china|splash/.test(name)) return "crash";
  if (/tom/.test(name)) return "tom";
  return "perc";
}

/** FNV-1a over the pattern content: a stored proposal is only valid for the Style it was made from. */
export function fingerprintOf(style: StudioStyle): string {
  let hash = 0x811c9dc5;
  const text = JSON.stringify([style.tracks.map(track => [track.id, track.instrumentId]), style.meter, sectionTypes.map(type => styleSection(style, type))]);
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, "0");
}

export function chooseGrid(style: StudioStyle): Grid {
  const barTicks = style.meter.numerator * PPQ * 4 / style.meter.denominator;
  const beatTicks = PPQ * 4 / style.meter.denominator;
  const ticks: number[] = [];
  for (const type of sectionTypes) for (const event of styleSection(style, type)?.events ?? []) ticks.push(event.tick);
  let best = { step: 240, aligned: -1 };
  for (const step of stepCandidates) {
    if (barTicks % step !== 0 || beatTicks % step !== 0) continue;
    const aligned = ticks.length ? ticks.filter(tick => tick % step === 0).length / ticks.length : 1;
    if (aligned > best.aligned + 0.02) best = { step, aligned };
  }
  return { stepTicks: best.step, stepsPerBar: barTicks / best.step, stepsPerBeat: beatTicks / best.step, barTicks, aligned: Math.max(best.aligned, 0) };
}

const key = (payload: Payload) => JSON.stringify(payload);
const minDurationOf = (payload: Payload, track: StyleTrack): number => {
  if (payload.kind === "strum" && track.strings) return payload.spacingTicks * (track.strings.tuning.length - 1) + 1;
  return 1;
};

function roleOf(track: StyleTrack, group: string, drum: boolean, notes: readonly Note[], vocabulary: readonly VocabItem[], grid: Grid, kinds: ReadonlySet<string>): { role: TrackRole; polyphony: number } {
  const byTick = new Map<number, number>();
  for (const note of notes) byTick.set(note.tick, (byTick.get(note.tick) ?? 0) + 1);
  const polyphony = Math.max(1, ...byTick.values());
  if (drum) return { role: "drums", polyphony };
  if (group === "bass" || /bass/i.test(track.role) || kinds.has("bass")) return { role: "bass", polyphony };
  const durations = notes.map(note => note.duration).sort((a, b) => a - b);
  const median = durations[Math.floor(durations.length / 2)] ?? 0;
  if (median >= grid.barTicks / 2) return { role: "pad", polyphony };
  const pitches = new Set(vocabulary.map(item => "sourceMidi" in item.payload ? item.payload.sourceMidi : item.index));
  if (polyphony === 1 && pitches.size >= 6) return { role: "line", polyphony };
  return { role: "comping", polyphony };
}

export function analyzeStyle(style: StudioStyle): StyleAnalysis {
  const grid = chooseGrid(style);
  const catalog = new Map(coreInstrumentCatalog.map(item => [item.id, item]));
  const tracks: TrackAnalysis[] = style.tracks.map(track => {
    const instrument = catalog.get(track.instrumentId);
    const vocabulary: { payload: Payload; uses: number; velocity: number; length: number; at: Record<PositionClass, number>; minDuration: number }[] = [];
    const index = new Map<string, number>();
    const kinds = new Set<string>();
    const sections: Partial<Record<StudioSectionType, { bars: number; notes: Note[] }>> = {};
    let eventCount = 0;
    for (const type of sectionTypes) {
      const section = styleSection(style, type);
      if (!section) continue;
      const bars = patternBarsForTrack(section, track.id);
      const notes: Note[] = [];
      for (const event of section.events) {
        if (event.trackId !== track.id) continue;
        const { trackId: _t, tick, durationTicks, velocity, ...payload } = event;
        const id = key(payload as Payload);
        let slot = index.get(id);
        if (slot === undefined) {
          slot = vocabulary.length;
          index.set(id, slot);
          vocabulary.push({ payload: payload as Payload, uses: 0, velocity: 0, length: 0, at: { down: 0, beat: 0, off8: 0, off16: 0 }, minDuration: minDurationOf(payload as Payload, track) });
        }
        const item = vocabulary[slot]!;
        item.uses += 1;
        item.velocity += velocity;
        item.length += durationTicks;
        item.at[positionClass(Math.round(tick / grid.stepTicks), grid)] += 1;
        kinds.add(event.kind);
        eventCount += 1;
        notes.push({ tick, duration: durationTicks, velocity, v: slot });
      }
      if (notes.length || bars) sections[type] = { bars, notes: notes.sort((a, b) => a.tick - b.tick || a.v - b.v) };
    }
    const drum = instrument ? instrument.kind === "drum" : [...kinds].every(kind => kind === "hit") && kinds.size > 0;
    const items: VocabItem[] = vocabulary.map((item, i) => ({
      payload: item.payload, index: i, uses: item.uses, minDuration: item.minDuration,
      meanVelocity: item.uses ? item.velocity / item.uses : 90, meanLength: item.uses ? item.length / item.uses : grid.stepTicks, at: item.at,
      ...(item.payload.kind === "hit" ? { hitClass: hitClassOf(item.payload.hit) } : {}),
    }));
    const all = Object.values(sections).flatMap(section => section.notes);
    const main = (["main-a", "main-b"] as const).flatMap(type => sections[type] ? [sections[type]!] : []);
    const mainBars = main.reduce((sum, section) => sum + section.bars, 0);
    const { role, polyphony } = roleOf(track, instrument?.group ?? "", drum, all, items, grid, kinds);
    return { trackId: track.id, label: track.label ?? track.role, role, instrumentId: track.instrumentId, group: instrument?.group ?? "unknown", vocabulary: items,
      sections, density: mainBars ? main.reduce((sum, section) => sum + section.notes.length, 0) / mainBars : eventCount, meanVelocity: all.length ? all.reduce((s, n) => s + n.velocity, 0) / all.length : 90, polyphony };
  });
  const onsets = style.tracks.length ? tracks.flatMap(track => Object.values(track.sections).flatMap(section => section.notes.map(note => note.tick))) : [];
  const triplet = onsets.length > 0 && grid.stepTicks % 160 === 0 && grid.stepTicks !== 240 && grid.stepTicks !== 480 && grid.stepTicks !== 120;
  return {
    styleId: style.id, revision: style.revision, title: style.title, meter: { ...style.meter }, tempoBpm: style.defaultTempoBpm, grid,
    feel: triplet ? "triplet" : "straight", tracks,
    sections: sectionTypes.flatMap(type => {
      const section = styleSection(style, type);
      if (!section) return [];
      return [{ type, bars: section.patternBars, tracks: new Set(section.events.map(event => event.trackId)).size, notes: section.events.length }];
    }),
    fingerprint: fingerprintOf(style),
  };
}
