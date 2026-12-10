import { casmPitch, casmRootOnBoundary, isCasmEnabled, pickCasmRegion, sameCasmChord, type CasmRule } from "./casm";
import type { Chord } from "./chords";
import type { ChordSpan, ScoreEvent } from "./arrangement";
import type { PatternEvent } from "./model";

type ImportedNote = Extract<PatternEvent, { kind: "casm-note" }>;
type RoutedNote = Extract<ScoreEvent, { kind: "note" }>;

export function conflictingCasmBass(rules: Iterable<CasmRule>, chord: Chord): number | undefined {
  const destinations = new Map<number, number>();
  for (const rule of rules) {
    if (!Object.values(rule.regions).some(region => region.bass) || !isCasmEnabled(rule, chord)) continue;
    const previous = destinations.get(rule.destination);
    if (previous !== undefined && previous !== rule.source) return rule.destination;
    destinations.set(rule.destination, rule.source);
  }
}

export function renderCasmNote(
  pattern: ImportedNote, sectionId: string, sectionEnd: number, start: number, end: number,
  chords: readonly ChordSpan[], chordIndex: number, events: ScoreEvent[],
): void {
  const { rule, sourceMidi, fixedMidi } = pattern;
  const region = pickCasmRegion(rule, sourceMidi);
  const continuesAfterSection = chords[chords.length - 1].endTick > sectionEnd;
  const first = chords[chordIndex];
  if (!isCasmEnabled(rule, first.chord)) return;
  const original = fixedMidi ? sourceMidi : casmPitch(rule, region, sourceMidi, first.chord);
  if (original === undefined) return;

  const attack = (midi: number, startTick: number, chord: Chord): RoutedNote => {
    const event: RoutedNote = {
      id: events.length, trackId: pattern.trackId, sectionId, kind: "note", midi, startTick, endTick: end,
      velocity: pattern.velocity, chordSymbol: chord.rawSymbol, casmSource: rule.source, casmDestination: rule.destination,
      ...(pattern.articulation ? { articulation: pattern.articulation } : {}), pitchChanges: [],
      ...(region.bass && continuesAfterSection ? { releaseCutoffTick: sectionEnd } : {}),
    };
    events.push(event);
    return event;
  };
  let current = attack(original, start, first.chord);
  let chord = first.chord;
  let pitch = original;
  const stopAt = (tick: number) => {
    current.endTick = tick;
    current.releaseCutoffTick = tick;
  };
  for (let i = chordIndex + 1; i < chords.length; i++) {
    const span = chords[i];
    const boundary = span.startTick;
    if (boundary >= sectionEnd) break;
    if (boundary >= end) {
      // A regular note-off can still have a sample tail into a chord that mutes this bass source.
      if (region.bass && isCasmEnabled(rule, span.chord)) continue;
      if (region.bass) current.releaseCutoffTick = boundary;
      break;
    }
    if (sameCasmChord(chord, span.chord)) continue;
    chord = span.chord;
    if (!isCasmEnabled(rule, chord) || (!fixedMidi && region.rtr === 0)) {
      stopAt(boundary);
      break;
    }
    if (fixedMidi) continue;
    const next = region.rtr === 2 || region.rtr === 4
      ? casmRootOnBoundary(region, pitch, chord) : casmPitch(rule, region, sourceMidi, chord);
    if (next === undefined) {
      stopAt(boundary);
      break;
    }
    if (region.rtr === 3 || region.rtr === 4) {
      stopAt(boundary);
      current = attack(next, boundary, chord);
    } else if (pitch !== next) current.pitchChanges!.push({ tick: boundary, midi: next });
    pitch = next;
  }
}
