import { type Chord, parseChord } from "./chords";
import { chooseBassNote, chooseChordVoicing, chooseDegreeNote, chooseStrumVoicing } from "./harmony";
import {
  isMain, sameRef, styleSection, usesHarmony, type PatternEvent, type Progression,
  type Project, type SectionInstance, type Style, type TickRange,
} from "./model";
import { patternBarsForTrack, validateStyle } from "./style";
import { conflictingCasmBass, renderCasmNote } from "./casm-events";
import { isCasmEnabled, pickCasmRegion, type CasmRule } from "./casm";

export interface SectionSpan extends TickRange {
  readonly id: string;
  readonly type: SectionInstance["type"];
  readonly bars: number;
  readonly harmonyStartTick: number;
  readonly harmonyEndTick: number;
}

export interface ChordSpan extends TickRange {
  readonly chord: Chord;
}

export interface ScorePitchChange {
  readonly tick: number;
  readonly midi: number;
}

export type ScoreEvent = {
  readonly id: number;
  readonly trackId: string;
  readonly sectionId: string;
  readonly startTick: number;
  endTick: number;
  readonly velocity: number;
  readonly articulation?: string;
  readonly casmSource?: number;
  readonly casmDestination?: number;
} & (
  | { readonly kind: "hit"; readonly hit: string }
  | { readonly kind: "note"; readonly midi: number; readonly chordSymbol: string;
      readonly pitchChanges?: ScorePitchChange[]; releaseCutoffTick?: number }
);

export interface Arrangement {
  readonly style: Style;
  readonly tempoBpm: number;
  readonly barTicks: number;
  readonly beatTicks: number;
  readonly durationTicks: number;
  readonly harmonyDurationTicks: number;
  readonly sections: readonly SectionSpan[];
  readonly chords: readonly ChordSpan[];
  readonly events: readonly ScoreEvent[];
}

export class ArrangementError extends Error {
  constructor(message: string, readonly location: {
    readonly sectionId?: string; readonly bar: number; readonly beat: number; readonly symbol: string;
  }) {
    super(message);
    this.name = "ArrangementError";
  }
}

interface Phrase {
  readonly lengthTicks: number;
  readonly changes: readonly { tick: number; chord: Chord }[];
}

function readPhrase(progression: Progression, barTicks: number, beatTicks: number, transpose: number, sectionId?: string): Phrase {
  const lengthTicks = progression.bars * barTicks;
  if (!Number.isSafeInteger(progression.bars) || progression.bars < 1 || !Number.isSafeInteger(lengthTicks)) {
    throw new Error("Vòng hòa âm cần có số ô nhịp nguyên dương.");
  }
  const seen = new Set<number>();
  const changes = progression.changes.map(({ bar, tickInBar, symbol }) => {
    const tick = bar * barTicks + tickInBar;
    const location = { sectionId, bar: bar + 1, beat: 1 + tickInBar / beatTicks, symbol };
    const label = `${sectionId ? `Đoạn ${sectionId}` : "Global"} · ô ${location.bar} · vị trí ${location.beat}`;
    if (!Number.isSafeInteger(bar) || bar < 0 || bar >= progression.bars ||
        !Number.isSafeInteger(tickInBar) || tickInBar < 0 || tickInBar >= barTicks || seen.has(tick)) {
      throw new ArrangementError(`${label}: vị trí hòa âm bị trùng hoặc nằm ngoài vòng.`, location);
    }
    seen.add(tick);
    try {
      return { tick, chord: parseChord(symbol, transpose) };
    } catch (error) {
      throw new ArrangementError(`${label}: ${(error as Error).message}`, location);
    }
  }).sort((a, b) => a.tick - b.tick);
  if (changes[0]?.tick !== 0) throw new Error("Cần đặt hợp âm tại phách đầu vòng hòa âm.");
  return { lengthTicks, changes };
}

function placePhrase(phrase: Phrase, startTick: number, endTick: number, output: ChordSpan[], harmonyStartTick = 0) {
  const firstOrigin = startTick - harmonyStartTick % phrase.lengthTicks;
  for (let origin = firstOrigin; origin < endTick; origin += phrase.lengthTicks) {
    for (let i = 0; i < phrase.changes.length; i++) {
      const { tick, chord } = phrase.changes[i];
      if (origin + tick >= endTick) break;
      const from = Math.max(startTick, origin + tick);
      const to = Math.min(endTick, origin + (phrase.changes[i + 1]?.tick ?? phrase.lengthTicks));
      if (from < to) output.push({ startTick: from, endTick: to, chord });
    }
  }
}

function spanIndexAt<T extends TickRange>(spans: readonly T[], tick: number): number {
  let left = 0;
  let right = spans.length - 1;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (spans[mid].endTick <= tick) left = mid + 1;
    else right = mid;
  }
  return left;
}

function spanAt<T extends TickRange>(spans: readonly T[], tick: number): T {
  return spans[spanIndexAt(spans, tick)];
}

export function positionAt(score: Arrangement, tick: number) {
  const inSong = Math.min(score.durationTicks - 1, Math.max(0, Math.floor(tick)));
  const section = spanAt(score.sections, inSong);
  const harmonic = section.harmonyStartTick < section.harmonyEndTick;
  return {
    section, chord: harmonic ? spanAt(score.chords, inSong).chord : undefined,
    harmonyTick: section.harmonyStartTick + (harmonic ? inSong - section.startTick : 0),
    bar: Math.floor(inSong / score.barTicks) + 1,
    beat: Math.floor(inSong % score.barTicks / score.beatTicks) + 1,
  };
}

interface PlacedEvent extends TickRange {
  readonly pattern: PatternEvent;
  readonly section: SectionSpan;
}

function placePatterns(style: Style, sections: readonly SectionSpan[], barTicks: number): PlacedEvent[] {
  const placed: PlacedEvent[] = [];
  for (const section of sections) {
    const pattern = styleSection(style, section.type)!;
    for (const event of pattern.events) {
      const period = patternBarsForTrack(pattern, event.trackId) * barTicks;
      for (let startTick = section.startTick + event.tick; startTick < section.endTick; startTick += period) {
        placed.push({
          pattern: event, section, startTick,
          endTick: Math.min(section.endTick, startTick + event.durationTicks),
        });
      }
    }
  }
  return placed.sort((a, b) => a.startTick - b.startTick);
}

function renderEvents(
  placed: readonly PlacedEvent[],
  chords: readonly ChordSpan[],
  tracks: ReturnType<typeof validateStyle>["tracks"],
  barTicks: number,
  beatTicks: number,
): ScoreEvent[] {
  const casmBySection = new Map<SectionSpan, Set<CasmRule>>();
  for (const { pattern, section } of placed) {
    if (pattern.kind !== "casm-note" || !pickCasmRegion(pattern.rule, pattern.sourceMidi).bass) continue;
    const rules = casmBySection.get(section) ?? new Set<CasmRule>();
    rules.add(pattern.rule);
    casmBySection.set(section, rules);
  }
  for (const [section, rules] of casmBySection) {
    for (let i = spanIndexAt(chords, section.startTick); i < chords.length && chords[i].startTick < section.endTick; i++) {
      const span = chords[i];
      const destination = conflictingCasmBass(rules, span.chord);
      if (destination === undefined) continue;
      const tick = Math.max(span.startTick, section.startTick);
      throw new ArrangementError(`Hai nguồn bass CASM cùng được bật ở kênh đích ${destination}.`, {
        sectionId: section.id, bar: Math.floor(tick / barTicks) + 1, beat: 1 + tick % barTicks / beatTicks, symbol: span.chord.rawSymbol,
      });
    }
  }
  const upcomingBass = new Map<number, number>();
  const nextRegularBass = new Map<string, number>();
  for (let i = placed.length - 1; i >= 0; i--) {
    const { pattern, startTick } = placed[i];
    if (pattern.kind !== "bass") continue;
    if (pattern.choice === "lead-to-next-bass") {
      const target = nextRegularBass.get(pattern.trackId);
      if (target !== undefined) upcomingBass.set(i, target);
    } else nextRegularBass.set(pattern.trackId, startTick);
  }

  const events: ScoreEvent[] = [];
  const previousVoicing = new Map<string, readonly number[]>();
  for (const [index, { pattern, section, startTick, endTick }] of placed.entries()) {
    const common = {
      trackId: pattern.trackId, sectionId: section.id, velocity: pattern.velocity,
      ...(pattern.articulation === undefined ? {} : { articulation: pattern.articulation }),
    };
    if (pattern.kind === "hit") {
      const chord = section.harmonyStartTick < section.harmonyEndTick ? spanAt(chords, startTick).chord : undefined;
      if (pattern.rule && !isCasmEnabled(pattern.rule, chord)) continue;
      events.push({ ...common, id: events.length, startTick, endTick, kind: "hit", hit: pattern.hit,
        ...(pattern.rule ? { casmSource: pattern.rule.source, casmDestination: pattern.rule.destination } : {}) });
      continue;
    }
    if (pattern.kind === "casm-note") {
      renderCasmNote(pattern, section.id, section.endTick, startTick, endTick, chords, spanIndexAt(chords, startTick), events);
      continue;
    }
    const track = tracks.get(pattern.trackId)!;
    const range = track.range!;
    let priorNotes = new Map<number, ScoreEvent>();
    for (let cursor = startTick; cursor < endTick;) {
      const { chord, endTick: chordEnd } = spanAt(chords, cursor);
      const release = Math.min(chordEnd, endTick);
      const previous = previousVoicing.get(pattern.trackId);
      const nextBassTick = upcomingBass.get(index);
      const next = nextBassTick === undefined ? undefined : spanAt(chords, nextBassTick).chord;
      let notes: readonly number[];
      try {
        if (pattern.kind === "bass") {
          const bass = chooseBassNote(pattern, chord, range, previous?.[0], next);
          notes = bass === undefined ? [] : [bass];
        } else if (pattern.kind === "degree") {
          notes = [chooseDegreeNote(chord, pattern.degree, range, pattern.sourceMidi ?? previous?.[0])];
        } else if (pattern.kind === "strum") {
          const shape = chooseStrumVoicing(chord, track.strings!, range);
          notes = pattern.direction === "up" ? shape.reverse() : shape;
        } else notes = chooseChordVoicing(chord, pattern.shape, range, previous);
      } catch (error) {
        const bar = Math.floor(cursor / barTicks) + 1;
        const beat = 1 + cursor % barTicks / beatTicks;
        throw new ArrangementError(`Ô ${bar} · ${pattern.trackId} · ${chord.rawSymbol}: ${(error as Error).message}`, {
          sectionId: section.id, bar, beat, symbol: chord.rawSymbol,
        });
      }
      const current = new Map<number, ScoreEvent>();
      for (const [stringIndex, midi] of notes.entries()) {
        const attack = pattern.kind === "strum" ? cursor + stringIndex * pattern.spacingTicks : cursor;
        if (attack >= release) break;
        const held = pattern.kind === "strum" ? undefined : priorNotes.get(midi);
        if (held) {
          held.endTick = release;
          current.set(midi, held);
        } else {
          const note: ScoreEvent = {
            ...common, id: events.length, kind: "note", midi, startTick: attack, endTick: release, chordSymbol: chord.rawSymbol,
          };
          events.push(note);
          current.set(midi, note);
        }
      }
      if (notes.length) previousVoicing.set(pattern.trackId, notes);
      priorNotes = current;
      cursor = release;
    }
  }
  events.sort((a, b) => a.startTick - b.startTick || a.id - b.id);
  const lastNote = new Map<string, ScoreEvent>();
  for (const event of events) {
    if (event.kind !== "note") continue;
    const key = `${event.trackId}:${event.midi}`;
    const earlier = lastNote.get(key);
    if (earlier && earlier.endTick > event.startTick) earlier.endTick = event.startTick;
    lastNote.set(key, event);
  }
  return events.filter(event => event.startTick < event.endTick);
}

export function compileArrangement(style: Style, project: Project): Arrangement {
  const { barTicks, beatTicks, tracks } = validateStyle(style);
  if (project.schemaVersion !== 1 || !sameRef(project.style, style) ||
      !Number.isFinite(project.tempoBpm) || project.tempoBpm <= 0 ||
      !Number.isSafeInteger(project.transposeSemitones)) {
    throw new Error("Phiên bản project, style, tempo hoặc transpose không hợp lệ.");
  }
  const ids = new Set<string>();
  let durationTicks = 0;
  let harmonyDurationTicks = 0;
  const sections = project.sections.map(({ id, type, bars: override }): SectionSpan => {
    const pattern = styleSection(style, type);
    if (!id || ids.has(id) || !pattern || (override !== undefined && !isMain(type))) {
      throw new Error(`ID, loại hoặc số ô không hợp lệ ở section ${id}.`);
    }
    ids.add(id);
    const bars = override ?? pattern.patternBars;
    const endTick = durationTicks + bars * barTicks;
    if (!Number.isSafeInteger(bars) || bars < 1 || !Number.isSafeInteger(endTick)) {
      throw new Error(`Số ô nhịp không hợp lệ ở section ${id}.`);
    }
    const harmonyStartTick = harmonyDurationTicks;
    if (usesHarmony(style, type)) harmonyDurationTicks += bars * barTicks;
    const span = { id, type, bars, startTick: durationTicks, endTick, harmonyStartTick, harmonyEndTick: harmonyDurationTicks };
    durationTicks = endTick;
    return span;
  });
  if (!sections.length) throw new Error("Cần có ít nhất một section.");

  const chords: ChordSpan[] = [];
  const harmonicSections = sections.filter(section => section.harmonyStartTick < section.harmonyEndTick);
  if (project.harmony.mode === "global") {
    if (harmonicSections.length) {
      const phrase = readPhrase(project.harmony.progression, barTicks, beatTicks, project.transposeSemitones);
      if (harmonyDurationTicks === durationTicks) placePhrase(phrase, 0, durationTicks, chords);
      else for (const section of harmonicSections) {
        placePhrase(phrase, section.startTick, section.endTick, chords, section.harmonyStartTick);
      }
    }
  } else {
    const { progressions } = project.harmony;
    if (Object.keys(progressions).length !== harmonicSections.length) throw new Error("Hòa âm Section phải khớp các đoạn có hòa âm.");
    for (const section of harmonicSections) {
      const progression = Object.hasOwn(progressions, section.id) ? progressions[section.id] : undefined;
      if (!progression || (progression.fit !== "repeat" && (progression.fit !== "exact" || progression.bars !== section.bars))) {
        throw new Error(`Đoạn ${section.id}: nhập đủ hòa âm cho ${section.bars} ô hoặc bật lặp.`);
      }
      const phrase = readPhrase(progression, barTicks, beatTicks, project.transposeSemitones, section.id);
      placePhrase(phrase, section.startTick, section.endTick, chords);
    }
  }
  const events = renderEvents(placePatterns(style, sections, barTicks), chords, tracks, barTicks, beatTicks);
  return { style, tempoBpm: project.tempoBpm, barTicks, beatTicks, durationTicks, harmonyDurationTicks, sections, chords, events };
}

export function eventTrace(score: Arrangement) {
  return score.events.flatMap(event => [
    { tick: event.startTick, action: "on" as const, event },
    { tick: event.endTick, action: "off" as const, event },
  ]).sort((a, b) => a.tick - b.tick || Number(a.action === "on") - Number(b.action === "on") || a.event.id - b.event.id);
}
