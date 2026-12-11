import type { Arrangement, ScoreEvent, ScorePitchChange } from "./arrangement";
import { PPQ, type TickRange } from "./model";

export interface Occurrence {
  readonly event: ScoreEvent;
  readonly cycle: number;
  readonly start: number;
  readonly end: number;
  readonly cutoff?: number;
  readonly pitchChanges?: readonly ScorePitchChange[];
}

type RegionEvent = Omit<Occurrence, "cycle">;

function clipEvents(score: Arrangement, from: number, to: number): RegionEvent[] {
  const releaseCaps = new Map<string, number>();
  for (const [i, section] of score.sections.entries()) {
    const next = score.sections[i + 1];
    if (next && next.harmonyStartTick === next.harmonyEndTick) releaseCaps.set(section.id, next.startTick);
  }
  return score.events.flatMap(event => {
    if (event.startTick >= to || event.endTick <= from || (event.kind === "hit" && event.startTick < from)) return [];
    const cap = event.kind === "note" ? Math.min(releaseCaps.get(event.sectionId) ?? Infinity,
      event.releaseCutoffTick ?? Infinity) : Infinity;
    const changes = event.kind === "note" ? event.pitchChanges ?? [] : [];
    const currentPitch = changes.findLast(change => change.tick <= from)?.midi;
    const pitchChanges = changes.filter(change => change.tick > from && change.tick < Math.min(to, event.endTick))
      .map(change => ({ ...change, tick: change.tick - from }));
    return [{
      event: event.kind === "note" && currentPitch !== undefined ? { ...event, midi: currentPitch } : event,
      start: Math.max(from, event.startTick) - from, end: Math.min(to, event.endTick) - from,
      cutoff: Number.isFinite(cap) ? cap - from : undefined,
      ...(pitchChanges.length ? { pitchChanges } : {}),
    }];
  });
}

/** One piece of an audio clip (R10: the student's recorded take) to start during a playback run: at `elapsed` ticks of the run, from `offsetTicks` into the take, for `lengthTicks`. */
export interface ClipPiece {
  readonly elapsed: number;
  readonly offsetTicks: number;
  readonly lengthTicks: number;
}

/**
 * The pieces of a clip (song ticks [takeStart, takeEnd)) that START in the elapsed window [fromElapsed, toElapsed) of a run that
 * begins at `startTick` and plays `firstLength` ticks, then repeats `loop` (as PlaybackSchedule). A run that starts inside the
 * take starts the take part-way through; each loop pass starts it again at the loop start.
 */
export function clipPieces(run: { readonly startTick: number; readonly firstLength: number; readonly loop?: { readonly startTick: number; readonly endTick: number } },
  takeStart: number, takeEnd: number, fromElapsed: number, toElapsed: number): ClipPiece[] {
  const pieces: ClipPiece[] = [];
  if (toElapsed <= fromElapsed || takeEnd <= takeStart) return pieces;
  const add = (songStart: number, songEnd: number, offset: number) => {
    const start = Math.max(takeStart, songStart);
    const end = Math.min(takeEnd, songEnd);
    if (end <= start) return;
    const elapsed = offset + start - songStart;
    if (elapsed >= fromElapsed && elapsed < toElapsed) pieces.push({ elapsed, offsetTicks: start - takeStart, lengthTicks: end - start });
  };
  if (fromElapsed < run.firstLength) add(run.startTick, run.startTick + run.firstLength, 0);
  const loop = run.loop;
  if (!loop || loop.endTick <= loop.startTick) return pieces;
  const length = loop.endTick - loop.startTick;
  for (let pass = Math.max(0, Math.floor((fromElapsed - run.firstLength) / length)); run.firstLength + pass * length < toElapsed; pass++) {
    add(loop.startTick, loop.endTick, run.firstLength + pass * length);
  }
  return pieces;
}

export function secondsPerTick(bpm: number): number {
  return 60 / (PPQ * bpm);
}

/** A half-open stream in elapsed ticks, with each cycle derived from one anchor. */
export class PlaybackSchedule {
  readonly startTick: number;
  readonly firstLength: number;
  private readonly loopLength: number;
  private readonly first: readonly RegionEvent[];
  private readonly repeated: readonly RegionEvent[];

  constructor(readonly score: Arrangement, startTick: number, readonly loop?: TickRange) {
    if (loop && (!Number.isSafeInteger(loop.startTick) || !Number.isSafeInteger(loop.endTick) ||
        loop.startTick < 0 || loop.endTick > score.durationTicks || loop.endTick <= loop.startTick)) {
      throw new Error("Vùng lặp nằm ngoài timeline.");
    }
    const end = loop?.endTick ?? score.durationTicks;
    this.startTick = loop && (startTick < loop.startTick || startTick >= end)
      ? loop.startTick
      : Math.min(end, Math.max(0, startTick));
    this.firstLength = end - this.startTick;
    this.loopLength = loop ? end - loop.startTick : 0;
    this.first = clipEvents(score, this.startTick, end);
    this.repeated = loop ? clipEvents(score, loop.startTick, end) : [];
  }

  position(elapsed: number): number {
    const elapsedTicks = Math.max(0, elapsed);
    if (elapsedTicks < this.firstLength || !this.loop) return this.startTick + Math.min(elapsedTicks, this.firstLength);
    return this.loop.startTick + (elapsedTicks - this.firstLength) % this.loopLength;
  }

  between(from: number, to: number): Occurrence[] {
    const events: Occurrence[] = [];
    if (to <= from) return events;
    if (from < this.firstLength) {
      this.append(events, this.first, from, to, 0, 0, this.loop ? this.firstLength : undefined);
    }
    if (to <= this.firstLength || !this.repeated.length) return events;
    const firstCycle = Math.max(0, Math.floor((from - this.firstLength) / this.loopLength));
    for (let cycle = firstCycle; this.firstLength + cycle * this.loopLength < to; cycle++) {
      const offset = this.firstLength + cycle * this.loopLength;
      this.append(events, this.repeated, from, to, offset, cycle + 1, offset + this.loopLength);
    }
    return events;
  }

  private append(output: Occurrence[], list: readonly RegionEvent[], from: number, to: number, offset: number, cycle: number, cutoff?: number) {
    let left = 0;
    let right = list.length;
    while (left < right) {
      const mid = Math.floor((left + right) / 2);
      if (offset + list[mid].start < from) left = mid + 1;
      else right = mid;
    }
    for (let i = left; i < list.length && offset + list[i].start < to; i++) {
      const { event, start, end, cutoff: releaseCap, pitchChanges } = list[i];
      const endOfVoice = releaseCap === undefined ? cutoff : Math.min(cutoff ?? Infinity, offset + releaseCap);
      output.push({ event, cycle, start: offset + start, end: offset + end, cutoff: endOfVoice,
        ...(pitchChanges ? { pitchChanges: pitchChanges.map(change => ({ ...change, tick: offset + change.tick })) } : {}) });
    }
  }
}
