/**
 * MT-05V2.R16D · Style Editor view model. Everything here is READ from the Engine: the source pattern comes from the Style, the realised notes
 * from `compileArrangement` run on that Style with the administrator's chords, tempo and mixer. Nothing is invented, sampled or smoothed.
 *
 * Two kinds of data are kept apart on purpose:
 *   - SOURCE notes: the Style's pattern events, as stored. They are chord-relative payloads (a CASM note, a bass rule, a voicing shape, a
 *     strum). Their tick is the pattern tick; a track pattern shorter than the section is repeated exactly as the Engine repeats it.
 *   - REAL notes: what the Engine schedules after the chords are applied (actual MIDI pitch or drum sound, start, end, velocity).
 *
 * The view is read-only. The ids and scopes below exist so that later work (editing a note, asking an AI to rewrite one track or one
 * section) can address the same things without changing this model.
 */
import { positionAt, type Arrangement, type ScoreEvent } from "../arrangement";
import { analyzeStyle } from "../ai-style/analysis";
import { PPQ, sectionTypes, styleSection, type PatternEvent, type StudioSectionType, type StudioStyle, type StyleTrack } from "../model";
import { patternBarsForTrack } from "../style";
import { compileDocumentSection, sectionLabels, type Playback } from "../style-library/document";
import { canonicalHit } from "../drum-key-map";
import { drumName, pitchName, sortDrumLanes } from "./drum-names";

export type TrackKind = "drum" | "pitched";

export interface SourceNote {
  /** Stable within one section view: `section/track/index@loop`. */
  readonly key: string;
  readonly sectionType: StudioSectionType;
  readonly trackId: string;
  /** Index of the event in the Style's section (what an editor would change). */
  readonly eventIndex: number;
  /** Placed tick inside the section (pattern tick plus loop offset). */
  readonly tick: number;
  readonly patternTick: number;
  readonly durationTicks: number;
  readonly velocity: number;
  /** 0 = the written pattern, 1+ = the Engine repeats a shorter track pattern. */
  readonly loop: number;
  readonly kind: PatternEvent["kind"];
  /** Drum sound id (tracks of kind "drum"), else "". */
  readonly lane: string;
  readonly sourceMidi?: number;
  readonly label: string;
}

export interface RealNote {
  readonly key: string;
  readonly trackId: string;
  readonly startTick: number;
  readonly endTick: number;
  readonly velocity: number;
  readonly kind: "hit" | "note";
  readonly lane: string;
  readonly midi?: number;
  readonly chord?: string;
  readonly articulation?: string;
  /** The source note this one was realised from, when it can be told. */
  readonly sourceKey?: string;
}

export interface TrackView {
  readonly id: string;
  readonly label: string;
  readonly instrumentId: string;
  readonly role: string;
  readonly kind: TrackKind;
  /** Drum lanes in editor order (only the sounds this track plays in some section of the Style). */
  readonly lanes: readonly string[];
}

export interface SectionTrackView {
  readonly trackId: string;
  readonly patternBars: number;
  readonly source: readonly SourceNote[];
  readonly real: readonly RealNote[];
  readonly lanes: readonly string[];
  /** Lowest and highest pitch among real and source pitches (pitched tracks), else undefined. */
  readonly pitchRange?: readonly [number, number];
}

export interface SectionView {
  readonly type: StudioSectionType;
  readonly label: string;
  readonly bars: number;
  readonly empty: boolean;
  readonly lengthTicks: number;
  readonly harmonic: boolean;
  readonly chords: readonly { readonly startTick: number; readonly endTick: number; readonly symbol: string }[];
  readonly tracks: Readonly<Record<string, SectionTrackView>>;
  /** Set when the Engine could not realise this section with the chords (the source is still shown). */
  readonly error?: string;
  readonly score?: Arrangement;
}

export interface StyleView {
  readonly title: string;
  readonly meter: { readonly numerator: number; readonly denominator: number };
  readonly tempoBpm: number;
  readonly barTicks: number;
  readonly beatTicks: number;
  readonly stepTicks: number;
  readonly stepsPerBar: number;
  readonly tracks: readonly TrackView[];
  readonly sections: Readonly<Record<StudioSectionType, SectionView>>;
}

export const sectionOrderForView = ["intro", "main-a", "fill-a", "main-b", "fill-b", "outro"] as const satisfies readonly StudioSectionType[];

/** What an editor action will address. A track and a bar range are optional: a scope is a section, a track in a section, or a span of bars. */
export interface EditScope {
  readonly styleId: string;
  readonly sectionType: StudioSectionType;
  readonly trackId?: string;
  readonly barRange?: readonly [fromBar: number, toBar: number];
  /** Source events (indexes into the Style's section) when the scope is a selection of notes. */
  readonly eventIndexes?: readonly number[];
}

export interface Selection {
  readonly sectionType: StudioSectionType;
  readonly trackId?: string;
  readonly noteKey?: string;
}

export function selectionScope(styleId: string, selection: Selection, view: StyleView): EditScope {
  const track = selection.trackId ? view.sections[selection.sectionType].tracks[selection.trackId] : undefined;
  const note = selection.noteKey ? track?.source.find(item => item.key === selection.noteKey) ?? track?.real.map(item => track.source.find(source => source.key === item.sourceKey)).find(Boolean) : undefined;
  return { styleId, sectionType: selection.sectionType, ...(selection.trackId ? { trackId: selection.trackId } : {}), ...(note ? { eventIndexes: [note.eventIndex] } : {}) };
}

function describeEvent(event: PatternEvent): string {
  switch (event.kind) {
    case "hit": return drumName(event.hit);
    case "casm-note": return `CASM · nốt nguồn ${pitchName(event.sourceMidi)}`;
    case "bass":
      if (event.choice === "root-or-slash") return "Bass · gốc / slash";
      if (event.choice === "lead-to-next-bass") return "Bass · dẫn tới bass kế";
      return `Bass · bậc ${event.degree}`;
    case "voicing": return `Hợp âm · ${event.shape === "open" ? "rộng" : "gần"}`;
    case "degree": return `Nốt · bậc ${event.degree}`;
    case "strum": return `Strum · ${event.direction === "down" ? "xuống" : "lên"}`;
  }
}

const sourceMidiOf = (event: PatternEvent): number | undefined => "sourceMidi" in event && typeof event.sourceMidi === "number" ? event.sourceMidi : undefined;

/** Whether a track plays drums: most of its stored events are hits. */
function isDrum(style: StudioStyle, track: StyleTrack): boolean {
  let hits = 0, all = 0;
  for (const type of sectionTypes) for (const event of styleSection(style, type)?.events ?? []) if (event.trackId === track.id) { all++; if (event.kind === "hit") hits++; }
  return all > 0 && hits * 2 >= all;
}

function realLane(event: ScoreEvent, drum: boolean): string {
  if (event.kind === "hit") return canonicalHit(event.hit);
  return drum ? `note-${event.midi}` : "";
}

function buildSection(playback: Playback, type: StudioSectionType, options: { chords: string; tempoBpm?: number }, drumTracks: ReadonlySet<string>, barTicks: number): SectionView {
  const style = playback.style;
  const pattern = styleSection(style, type)!;
  const lengthTicks = pattern.patternBars * barTicks;
  const tracks: Record<string, SectionTrackView> = {};
  const sourceByTrack = new Map<string, SourceNote[]>();
  pattern.events.forEach((event, eventIndex) => {
    const period = patternBarsForTrack(pattern, event.trackId) * barTicks;
    const drum = drumTracks.has(event.trackId);
    const list = sourceByTrack.get(event.trackId) ?? [];
    for (let loop = 0, tick = event.tick; tick < lengthTicks; loop++, tick = event.tick + loop * period) {
      list.push({
        key: `${type}/${event.trackId}/${eventIndex}@${loop}`, sectionType: type, trackId: event.trackId, eventIndex, tick, patternTick: event.tick, durationTicks: Math.min(event.durationTicks, lengthTicks - tick),
        velocity: event.velocity, loop, kind: event.kind, lane: event.kind === "hit" ? canonicalHit(event.hit) : drum ? `note-${sourceMidiOf(event) ?? 0}` : "",
        ...(sourceMidiOf(event) === undefined ? {} : { sourceMidi: sourceMidiOf(event) }), label: describeEvent(event),
      });
    }
    sourceByTrack.set(event.trackId, list);
  });

  let score: Arrangement | undefined;
  let error: string | undefined;
  if (pattern.events.length) {
    try { score = compileDocumentSection(playback, type, { chords: options.chords, tempoBpm: options.tempoBpm }).score; }
    catch (problem) { error = problem instanceof Error ? problem.message : "Engine không dựng được section này."; }
  }
  const realByTrack = new Map<string, ScoreEvent[]>();
  for (const event of score?.events ?? []) realByTrack.set(event.trackId, [...realByTrack.get(event.trackId) ?? [], event]);

  for (const track of style.tracks) {
    const source = (sourceByTrack.get(track.id) ?? []).sort((a, b) => a.tick - b.tick || a.eventIndex - b.eventIndex);
    const drum = drumTracks.has(track.id);
    const link = (start: number) => { let found: SourceNote | undefined; for (const note of source) { if (note.tick > start) break; found = note; } return found; };
    const real: RealNote[] = (realByTrack.get(track.id) ?? []).map(event => ({
      key: `${type}/${track.id}#${event.id}`, trackId: track.id, startTick: event.startTick, endTick: event.endTick, velocity: event.velocity, kind: event.kind, lane: realLane(event, drum),
      ...(event.kind === "note" ? { midi: event.midi, chord: event.chordSymbol } : {}), ...(event.articulation === undefined ? {} : { articulation: event.articulation }),
      ...(link(event.startTick) ? { sourceKey: link(event.startTick)!.key } : {}),
    })).sort((a, b) => a.startTick - b.startTick);
    const laneSet = new Set<string>();
    if (drum) { for (const item of source) laneSet.add(item.lane); for (const item of real) laneSet.add(item.lane); }
    const pitches = drum ? [] : [...real.flatMap(item => item.midi === undefined ? [] : [item.midi]), ...source.flatMap(item => item.sourceMidi === undefined ? [] : [item.sourceMidi])];
    tracks[track.id] = {
      trackId: track.id, patternBars: patternBarsForTrack(pattern, track.id), source, real, lanes: sortDrumLanes([...laneSet]),
      ...(pitches.length ? { pitchRange: [Math.min(...pitches), Math.max(...pitches)] as const } : {}),
    };
  }
  const chords = (score?.chords ?? []).map(span => ({ startTick: span.startTick, endTick: span.endTick, symbol: span.chord.rawSymbol }));
  return { type, label: sectionLabels[type], bars: pattern.patternBars, empty: pattern.events.length === 0, lengthTicks, harmonic: type !== "intro", chords, tracks, ...(error ? { error } : {}), ...(score ? { score } : {}) };
}

export function buildStyleView(playback: Playback, options: { chords?: string; tempoBpm?: number } = {}): StyleView {
  const style = playback.style;
  const barTicks = style.meter.numerator * PPQ * 4 / style.meter.denominator;
  const beatTicks = PPQ * 4 / style.meter.denominator;
  const drumTracks = new Set(style.tracks.filter(track => isDrum(style, track)).map(track => track.id));
  const grid = analyzeStyle(style).grid;
  const chords = options.chords ?? playback.defaultChords;
  const sections = Object.fromEntries(sectionTypes.map(type => [type, buildSection(playback, type, { chords, tempoBpm: options.tempoBpm }, drumTracks, barTicks)])) as Record<StudioSectionType, SectionView>;
  const tracks: TrackView[] = style.tracks.map(track => {
    const lanes = new Set<string>();
    for (const type of sectionTypes) for (const lane of sections[type].tracks[track.id]?.lanes ?? []) lanes.add(lane);
    return { id: track.id, label: track.label ?? track.id, instrumentId: track.instrumentId, role: track.role, kind: drumTracks.has(track.id) ? "drum" : "pitched", lanes: sortDrumLanes([...lanes]) };
  });
  return { title: style.title, meter: style.meter, tempoBpm: options.tempoBpm ?? playback.meta.defaultTempoBpm, barTicks, beatTicks, stepTicks: grid.stepTicks, stepsPerBar: grid.stepsPerBar, tracks, sections };
}

/** Where a playback position sits, as a section type and a tick inside that section (Engine position, not an estimate). */
export function playheadIn(score: Arrangement, tick: number): { readonly type: StudioSectionType; readonly localTick: number } {
  const position = positionAt(score, tick);
  return { type: position.section.type as StudioSectionType, localTick: Math.max(0, Math.min(score.durationTicks - 1, Math.floor(tick)) - position.section.startTick) };
}

export const laneLabel = (lane: string): string => lane.startsWith("note-") ? `Nốt MIDI ${lane.slice(5)}` : drumName(lane);
