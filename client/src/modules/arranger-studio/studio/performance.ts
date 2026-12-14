/**
 * MT-05V2.R09 · The student's MIDI PERFORMANCE: what they play on a MIDI keyboard over the accompaniment, kept as a track of its own.
 *
 * - It is recorded, never interpreted: no chord recognition, nothing here reaches the harmony, the sections or the Style. The
 *   accompaniment is compiled first, from the project's own chords; the performance is added to the compiled score afterwards.
 * - Notes are kept in ticks (musical time), so a later tempo change moves them with the music, as in any sequencer.
 * - They are played by the same engine as the accompaniment: one more track ("Biểu diễn") with a Core Sound Library instrument.
 *   There is no second engine and no second sampler.
 */
import type { Arrangement, ScoreEvent } from "../arrangement";
import type { MixerSettings, Style, StyleTrack, TrackMix } from "../model";

export const performanceTrackId = "performance";
export const performanceRole = "live";
export const performanceLabel = "Biểu diễn";
export const defaultPerformanceInstrument = "piano";
export const maxPerformanceNotes = 20_000;
export const latencyRangeMs = [-250, 250] as const;

export interface PerformanceNote {
  readonly key: number;
  readonly velocity: number;
  readonly startTick: number;
  readonly endTick: number;
}

export interface PerformanceMix {
  readonly gainDb: number;
  readonly pan: number;
  readonly mute: boolean;
}

export interface ProjectPerformance {
  /** A pitched Core Sound Library instrument. */
  readonly instrumentId: string;
  readonly mix: PerformanceMix;
  /** Sorted by start. */
  readonly notes: readonly PerformanceNote[];
  /** Name of the MIDI input of the last take, for the student's own reference. */
  readonly inputName?: string;
  readonly recordedAt?: string;
}

export const neutralPerformanceMix: PerformanceMix = { gainDb: 0, pan: 0, mute: false };

export function emptyPerformance(instrumentId = defaultPerformanceInstrument): ProjectPerformance {
  return { instrumentId, mix: neutralPerformanceMix, notes: [] };
}

export const performanceTrack = (instrumentId: string): StyleTrack => ({ id: performanceTrackId, role: performanceRole, label: performanceLabel, instrumentId });

// ---- recording ---------------------------------------------------------------------------------------------------------------

/** One MIDI message as the browser gives it: the bytes and the time it arrived (the `performance.now()` clock, in ms). */
export interface MidiInputMessage {
  readonly data: ArrayLike<number>;
  readonly timeStamp: number;
}

/**
 * Collects notes from MIDI messages. `tickAt` maps a message time to the song position the student HEARD at that moment (the
 * player knows the audio output latency); it returns undefined outside the recorded run (count-in, after the end).
 * Sustain pedal (CC 64) holds released notes until the pedal is lifted. Channels are merged; everything else is ignored.
 */
export class PerformanceRecorder {
  private readonly open = new Map<number, { startTick: number; velocity: number }>();
  /** Keys physically down now. */
  private readonly down = new Set<number>();
  /** Keys released while the sustain pedal is down: they sound until the pedal is lifted. */
  private readonly held = new Set<number>();
  private pedal = false;
  private readonly collected: PerformanceNote[] = [];
  private lastTick = 0;
  messages = 0;

  constructor(private readonly tickAt: (timeStamp: number) => number | undefined, private readonly offsetTicks = 0) {}

  get noteCount(): number { return this.collected.length + this.open.size; }

  receive(message: MidiInputMessage): { key: number; velocity: number; on: boolean } | undefined {
    const [status = 0, a = 0, b = 0] = Array.from(message.data);
    const kind = status & 0xf0;
    if (kind !== 0x90 && kind !== 0x80 && kind !== 0xb0) return undefined;
    this.messages++;
    const raw = this.tickAt(message.timeStamp);
    const tick = raw === undefined ? undefined : Math.max(0, Math.round(raw + this.offsetTicks));
    if (tick !== undefined) this.lastTick = Math.max(this.lastTick, tick);
    if (kind === 0xb0) {
      if (a !== 64) return undefined;
      const down = b >= 64;
      if (!down && this.pedal) for (const key of [...this.held]) if (!this.down.has(key)) this.close(key, tick ?? this.lastTick);
      this.pedal = down;
      if (!down) this.held.clear();
      return undefined;
    }
    const on = kind === 0x90 && b > 0;
    if (on) {
      if (this.open.has(a)) this.close(a, tick ?? this.lastTick); // a repeated key ends the previous note
      this.down.add(a);
      if (tick !== undefined) this.open.set(a, { startTick: tick, velocity: b });
      return { key: a, velocity: b, on: true };
    }
    this.down.delete(a);
    if (this.pedal) this.held.add(a);
    else this.close(a, tick ?? this.lastTick);
    return { key: a, velocity: 0, on: false };
  }

  private close(key: number, tick: number) {
    const note = this.open.get(key);
    this.open.delete(key);
    this.held.delete(key);
    if (!note || this.collected.length >= maxPerformanceNotes) return;
    // A note always lasts at least a 64th of a quarter, so a very short tap is kept and audible.
    this.collected.push({ key, velocity: note.velocity, startTick: note.startTick, endTick: Math.max(note.startTick + 15, tick) });
  }

  /** Ends every sounding note at `endTick` and returns the take, sorted. */
  finish(endTick: number): PerformanceNote[] {
    for (const key of [...this.open.keys()]) this.close(key, Math.max(endTick, this.open.get(key)!.startTick));
    this.held.clear();
    this.pedal = false;
    return sortNotes(this.collected);
  }
}

export const sortNotes = (notes: readonly PerformanceNote[]) => [...notes].sort((a, b) => a.startTick - b.startTick || a.key - b.key);

/**
 * Puts a new take into the performance: notes recorded between `fromTick` and `toTick` replace the old notes that START in that
 * range (punch-in); notes before and after stay. An old note that started earlier and was still sounding is ended at `fromTick`.
 */
export function mergeTake(old: readonly PerformanceNote[], take: readonly PerformanceNote[], fromTick: number, toTick: number): PerformanceNote[] {
  const kept = old.flatMap(note => {
    if (note.startTick >= fromTick && note.startTick < toTick) return [];
    if (note.startTick < fromTick && note.endTick > fromTick) return [{ ...note, endTick: fromTick }];
    return [note];
  });
  return sortNotes([...kept, ...take]).slice(0, maxPerformanceNotes);
}

/** Notes heard while a take is being recorded from `fromTick`: only the ones that will be kept. */
export function notesBefore(notes: readonly PerformanceNote[], fromTick: number): PerformanceNote[] {
  return notes.filter(note => note.startTick < fromTick).map(note => note.endTick > fromTick ? { ...note, endTick: fromTick } : note);
}

/** Moves every note by `ticks` (positive: later). Notes are never moved before the start of the song. */
export function shiftNotes(notes: readonly PerformanceNote[], ticks: number): PerformanceNote[] {
  return notes.map(note => {
    const start = Math.max(0, note.startTick + ticks);
    return { ...note, startTick: start, endTick: Math.max(start + 1, note.endTick + ticks) };
  });
}

export const latencyToTicks = (ms: number, secondsPerTick: number) => Math.round(-ms / 1000 / secondsPerTick);

// ---- the performance inside the compiled score ---------------------------------------------------------------------------------

/**
 * The compiled accompaniment plus the performance track. Notes past the end of the song are left out; a note that runs past it is
 * shortened. The accompaniment's events are untouched, so the harmony can never depend on what was played.
 * `live`: the track is added even without notes, so its instrument is loaded and can sound while the student records.
 */
export function withPerformance(score: Arrangement, performance: ProjectPerformance | undefined, live = false, notes = performance?.notes ?? []): Arrangement {
  if (!performance || (!notes.length && !live) || score.style.tracks.some(track => track.id === performanceTrackId)) return score;
  const sectionAt = (tick: number) => (score.sections.find(span => tick >= span.startTick && tick < span.endTick) ?? score.sections[score.sections.length - 1])?.id ?? "";
  let id = score.events.reduce((max, event) => Math.max(max, event.id), 0);
  const events: ScoreEvent[] = notes.filter(note => note.startTick < score.durationTicks).map(note => ({
    id: ++id, trackId: performanceTrackId, sectionId: sectionAt(note.startTick), startTick: note.startTick,
    endTick: Math.min(note.endTick, score.durationTicks), velocity: note.velocity, kind: "note", midi: note.key, chordSymbol: "",
  }));
  return {
    ...score,
    style: styleWithPerformance(score.style, performance.instrumentId),
    events: [...score.events, ...events].sort((a, b) => a.startTick - b.startTick || a.id - b.id),
  };
}

// One Style object per (Style, instrument): the player keeps its sampler while the Style object stays the same, so adding or
// editing notes never rebuilds the sound buses in the middle of the music.
const styles = new WeakMap<Style, Map<string, Style>>();
function styleWithPerformance(style: Style, instrumentId: string): Style {
  let byInstrument = styles.get(style);
  if (!byInstrument) styles.set(style, byInstrument = new Map());
  let found = byInstrument.get(instrumentId);
  if (!found) byInstrument.set(instrumentId, found = { ...style, tracks: [...style.tracks, performanceTrack(instrumentId)] });
  return found;
}

/** The mixer with the performance strip. Solo works across the accompaniment and the performance alike. */
export function mixerWithPerformance(mixer: MixerSettings, performance: ProjectPerformance | undefined, solo: ReadonlySet<string>): MixerSettings {
  if (!performance) return mixer;
  const strip: TrackMix = { ...performance.mix, solo: solo.has(performanceTrackId) };
  return { ...mixer, tracks: { ...mixer.tracks, [performanceTrackId]: strip } };
}

/** Which part of the song an export or a playback holds. */
export type PartChoice = "accompaniment" | "both" | "performance";

/** The mixer for one export choice: the other part is muted (a MIDI export leaves muted tracks out). */
export function mixerForPart(mixer: MixerSettings, part: PartChoice): MixerSettings {
  if (part === "both") return mixer;
  const tracks = Object.fromEntries(Object.entries(mixer.tracks).map(([id, mix]) => [id,
    part === "accompaniment" ? (id === performanceTrackId ? { ...mix, mute: true } : mix) : (id === performanceTrackId ? mix : { ...mix, mute: true })]));
  return { ...mixer, tracks };
}

export function describePerformance(notes: readonly PerformanceNote[], barTicks: number): string {
  if (!notes.length) return "No performance yet.";
  const first = Math.floor(notes[0].startTick / barTicks) + 1;
  const last = Math.floor(Math.max(...notes.map(note => note.endTick - 1)) / barTicks) + 1;
  return `${notes.length} notes · bars ${first}–${last}`;
}

// ---- reading from storage --------------------------------------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isInt = (value: unknown, low: number, high: number): value is number => Number.isSafeInteger(value) && (value as number) >= low && (value as number) <= high;

/** Validates a stored performance; `instrumentOk` says whether an instrument id is a pitched Core instrument. */
export function readPerformance(value: unknown, instrumentOk: (id: string) => boolean): ProjectPerformance | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || typeof value.instrumentId !== "string" || !instrumentOk(value.instrumentId) || !isRecord(value.mix) || !Array.isArray(value.notes) ||
      value.notes.length > maxPerformanceNotes) throw new Error("Phần biểu diễn của dự án không hợp lệ.");
  const { mix } = value;
  if (typeof mix.gainDb !== "number" || !Number.isFinite(mix.gainDb) || mix.gainDb < -60 || mix.gainDb > 12 || typeof mix.pan !== "number" || !Number.isFinite(mix.pan) ||
      mix.pan < -1 || mix.pan > 1 || typeof mix.mute !== "boolean") throw new Error("Mixer của phần biểu diễn không hợp lệ.");
  const notes = value.notes.map(note => {
    if (!isRecord(note) || !isInt(note.key, 0, 127) || !isInt(note.velocity, 1, 127) || !isInt(note.startTick, 0, 1e9) || !isInt(note.endTick, 1, 1e9) ||
        (note.endTick as number) <= (note.startTick as number)) throw new Error("Nốt trong phần biểu diễn không hợp lệ.");
    return { key: note.key, velocity: note.velocity, startTick: note.startTick, endTick: note.endTick };
  });
  return {
    instrumentId: value.instrumentId, mix: { gainDb: mix.gainDb, pan: mix.pan, mute: mix.mute }, notes: sortNotes(notes),
    ...(typeof value.inputName === "string" && value.inputName.length <= 120 ? { inputName: value.inputName } : {}),
    ...(typeof value.recordedAt === "string" && value.recordedAt.length <= 40 ? { recordedAt: value.recordedAt } : {}),
  };
}
