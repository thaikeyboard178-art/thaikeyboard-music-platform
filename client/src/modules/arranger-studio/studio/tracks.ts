/**
 * MT-05V2.R18 · Recording tracks and clips: the model of the multitrack workstation.
 *
 * - Chord and Arranger tracks are virtual (they come from the project's chords and sections). Only the student's own tracks are
 *   stored: `RecTrack` (MIDI or Audio) and the clips on them. Array order is the track order.
 * - A MIDI clip keeps its notes relative to the clip start, so moving a clip moves its notes. An audio clip points at an asset
 *   (samples kept by take-storage.ts); audio is tempo-locked as in R10.
 * - Every MIDI track is played by the same engine as the accompaniment (one more Style track with a Core Sound Library
 *   instrument). Nothing here touches the harmony, the sections or the Style.
 */
import type { Arrangement, ScoreEvent } from "../arrangement";
import { userStripPrefix, type MixerSettings, type Style, type StyleTrack, type TrackMix } from "../model";
import { sortNotes, type PerformanceNote, type ProjectPerformance } from "./performance";
import type { ProjectAudioTake } from "./audio-take";

export const maxRecTracks = 32;
export const maxClips = 400;
export const maxNotesPerClip = 20_000;
export const trackColors = ["#e05d5d", "#e0955d", "#d6c14a", "#6bbf6b", "#4ab8b0", "#5d94e0", "#8f6be0", "#d460a8"] as const;
export const defaultMidiInstrument = "piano";

export interface TrackMixState { readonly gainDb: number; readonly pan: number; readonly mute: boolean }
export const neutralTrackMix: TrackMixState = { gainDb: 0, pan: 0, mute: false };

export interface RecTrack {
  readonly id: string;
  readonly kind: "midi" | "audio";
  readonly name: string;
  readonly color: string;
  /** MIDI: a pitched Core Sound Library instrument. */
  readonly instrumentId?: string;
  /** Audio: the audio input chosen for this track (a browser device id; the label is kept for the screen). */
  readonly inputId?: string;
  readonly inputLabel?: string;
  readonly mix: TrackMixState;
}

export interface MidiClip {
  readonly kind: "midi";
  readonly id: string;
  readonly trackId: string;
  readonly name: string;
  readonly startTick: number;
  readonly lengthTicks: number;
  /** Ticks relative to the clip start. */
  readonly notes: readonly PerformanceNote[];
  readonly inputName?: string;
  readonly recordedAt?: string;
}

interface Fade {readonly at:number;readonly length:number}
export interface AudioClip {
  readonly kind: "audio";
  readonly id: string;
  readonly trackId: string;
  readonly name: string;
  /** Song position (ticks) of the first sample, after latency compensation. May be fractional. */
  readonly startTick: number;
  /** The audio asset (take-storage key). */
  readonly assetId: string;
  readonly tempoBpm: number;
  readonly sampleRate: number;
  readonly frames: number;
  readonly offsetFrames?: number;
  readonly sourceFrames?: number;
  readonly gainDb?: number;
  readonly muted?: boolean;
  readonly fadeIn?: Fade;
  readonly fadeOut?: Fade;
  readonly compensationMs: number;
  readonly deviceLabel?: string;
  readonly recordedAt?: string;
}

export type Clip = MidiClip | AudioClip;

export interface TrackSet { readonly recTracks: readonly RecTrack[]; readonly clips: readonly Clip[] }

/** The engine's track id for a recording track (also its mixer strip id). */
export const stripId = (trackId: string) => `${userStripPrefix}${trackId}`;
export const trackOfStrip = (strip: string) => strip.startsWith(userStripPrefix) ? strip.slice(userStripPrefix.length) : undefined;
export const stripRole = (kind: RecTrack["kind"]) => kind === "midi" ? "live" : "audio";

let counter = 0;
export const newTrackId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ---- clip geometry ----------------------------------------------------------------------------------------------------------

export const audioSeconds = (clip: Pick<AudioClip, "frames" | "sampleRate">) => clip.frames / clip.sampleRate;
export const audioEndTick = (clip: Pick<AudioClip, "frames" | "sampleRate" | "startTick">, secondsPerTick: number) => clip.startTick + audioSeconds(clip) / secondsPerTick;
export const clipEndTick = (clip: Clip, secondsPerTick: number) => clip.kind === "midi" ? clip.startTick + clip.lengthTicks : audioEndTick(clip, secondsPerTick);
export const clipLengthTicks = (clip: Clip, secondsPerTick: number) => clipEndTick(clip, secondsPerTick) - clip.startTick;

/** Why an audio clip cannot be heard now (audio does not stretch with the tempo), or undefined. */
export type Say = (text: string, params?: Readonly<Record<string, string | number>>) => string;
const plain: Say = (text, params) => params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => name in params ? String(params[name]) : whole) : text;
export function clipBlocked(clip: Clip, tempoBpm: number, say: Say = plain): string | undefined {
  if (clip.kind === "audio" && Math.abs(clip.tempoBpm - tempoBpm) > 1e-6) {
    return say("\"{name}\" was recorded at {recorded} BPM; the project is at {tempo} BPM. Set it back to hear and export it (audio does not stretch with the tempo).", { name: clip.name, recorded: clip.tempoBpm, tempo: tempoBpm });
  }
  return undefined;
}

export const snapTick = (tick: number, grid: number) => grid > 0 ? Math.round(tick / grid) * grid : tick;

// ---- track operations --------------------------------------------------------------------------------------------------------

const nextName = (tracks: readonly RecTrack[], base: string) => {
  const used = new Set(tracks.map(track => track.name));
  for (let n = 1; ; n++) if (!used.has(`${base} ${n}`)) return `${base} ${n}`;
};

export function addTrack(set: TrackSet, kind: RecTrack["kind"], options: Partial<Pick<RecTrack, "name" | "instrumentId" | "inputId" | "inputLabel">> = {}): { set: TrackSet; track: RecTrack } {
  if (set.recTracks.length >= maxRecTracks) throw new Error(`A project holds up to ${maxRecTracks} recording tracks.`);
  const color = trackColors[set.recTracks.length % trackColors.length];
  const track: RecTrack = {
    id: newTrackId("trk"), kind, name: options.name?.trim() || nextName(set.recTracks, kind === "midi" ? "MIDI" : "Audio"), color, mix: neutralTrackMix,
    ...(kind === "midi" ? { instrumentId: options.instrumentId ?? defaultMidiInstrument } : {}),
    ...(kind === "audio" && options.inputId ? { inputId: options.inputId } : {}),
    ...(kind === "audio" && options.inputLabel ? { inputLabel: options.inputLabel } : {}),
  };
  return { set: { ...set, recTracks: [...set.recTracks, track] }, track };
}

export const editTrack = (set: TrackSet, id: string, edit: Partial<Omit<RecTrack, "id" | "kind">>): TrackSet =>
  ({ ...set, recTracks: set.recTracks.map(track => track.id === id ? { ...track, ...edit } : track) });

export const removeTrack = (set: TrackSet, id: string): TrackSet =>
  ({ recTracks: set.recTracks.filter(track => track.id !== id), clips: set.clips.filter(clip => clip.trackId !== id) });

export function moveTrack(set: TrackSet, id: string, toIndex: number): TrackSet {
  const from = set.recTracks.findIndex(track => track.id === id);
  if (from < 0) return set;
  const next = [...set.recTracks];
  const [track] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, toIndex)), 0, track);
  return { ...set, recTracks: next };
}

/** A copy of the track after it, with copies of its clips (audio clips share the same asset). */
export function duplicateTrack(set: TrackSet, id: string): { set: TrackSet; track?: RecTrack } {
  const source = set.recTracks.find(track => track.id === id);
  if (!source || set.recTracks.length >= maxRecTracks) return { set };
  const copy: RecTrack = { ...source, id: newTrackId("trk"), name: `${source.name} (copy)`, color: trackColors[set.recTracks.length % trackColors.length] };
  const clips = set.clips.filter(clip => clip.trackId === id).map(clip => ({ ...clip, id: newTrackId("clp"), trackId: copy.id }));
  const at = set.recTracks.findIndex(track => track.id === id) + 1;
  const recTracks = [...set.recTracks.slice(0, at), copy, ...set.recTracks.slice(at)];
  return { set: { recTracks, clips: [...set.clips, ...clips] }, track: copy };
}

// ---- clip operations ---------------------------------------------------------------------------------------------------------

export function addClip(set: TrackSet, clip: Clip): TrackSet {
  if (set.clips.length >= maxClips) throw new Error(`A project holds up to ${maxClips} clips.`);
  return { ...set, clips: [...set.clips, clip] };
}

export const moveClip = (set: TrackSet, id: string, startTick: number, trackId?: string): TrackSet => ({
  ...set,
  clips: set.clips.map(clip => {
    if (clip.id !== id) return clip;
    const target = trackId ? set.recTracks.find(track => track.id === trackId) : undefined;
    const sameKind = target && target.kind === clip.kind;
    return { ...clip, startTick: Math.max(0, startTick), ...(sameKind ? { trackId: target.id } : {}) };
  }),
});

export const removeClip = (set: TrackSet, id: string): TrackSet => ({ ...set, clips: set.clips.filter(clip => clip.id !== id) });
export const renameClip = (set: TrackSet, id: string, name: string): TrackSet =>
  ({ ...set, clips: set.clips.map(clip => clip.id === id && name.trim() ? { ...clip, name: name.trim().slice(0, 80) } : clip) });

/** A copy placed right after the original (or at `startTick`). */
export function duplicateClip(set: TrackSet, id: string, secondsPerTick: number, startTick?: number): { set: TrackSet; clip?: Clip } {
  const source = set.clips.find(clip => clip.id === id);
  if (!source) return { set };
  const copy: Clip = { ...source, id: newTrackId("clp"), name: `${source.name} (copy)`, startTick: startTick ?? clipEndTick(source, secondsPerTick) };
  return { set: addClip(set, copy), clip: copy };
}

/** Assets still referenced by a clip. */
export const usedAssets = (clips: readonly Clip[]) => new Set(clips.flatMap(clip => clip.kind === "audio" ? [clip.assetId] : []));

// ---- recording ---------------------------------------------------------------------------------------------------------------

/** A new MIDI clip from notes recorded at absolute song ticks. Returns undefined when nothing was played. */
export function midiClipFromTake(track: RecTrack, notes: readonly PerformanceNote[], endTick: number, options: { inputName?: string; recordedAt?: string; index: number }): MidiClip | undefined {
  if (!notes.length) return undefined;
  const sorted = sortNotes(notes);
  const startTick = Math.max(0, Math.min(...sorted.map(note => note.startTick)));
  const lastEnd = Math.max(...sorted.map(note => note.endTick), endTick);
  return {
    kind: "midi", id: newTrackId("clp"), trackId: track.id, name: `${track.name} · take ${options.index}`, startTick, lengthTicks: Math.max(1, lastEnd - startTick),
    notes: sorted.map(note => ({ ...note, startTick: note.startTick - startTick, endTick: note.endTick - startTick })),
    ...(options.inputName ? { inputName: options.inputName } : {}), ...(options.recordedAt ? { recordedAt: options.recordedAt } : {}),
  };
}

export const takeCount = (set: TrackSet, trackId: string) => set.clips.filter(clip => clip.trackId === trackId).length + 1;

export interface ArmState { readonly armed: ReadonlySet<string> }

/**
 * Arms a track. One MIDI track and one Audio track at most can be armed together (one MIDI input and one audio input at a time);
 * arming another of the same kind moves the arm.
 */
export function armTrack(set: TrackSet, armed: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const track = set.recTracks.find(item => item.id === id);
  if (!track) return armed;
  const next = new Set([...armed].filter(other => set.recTracks.find(item => item.id === other)?.kind !== track.kind));
  next.add(id);
  return next;
}

export const disarmTrack = (armed: ReadonlySet<string>, id: string): ReadonlySet<string> => new Set([...armed].filter(other => other !== id));

/** Why Record cannot start now, or undefined. */
export function recordBlocked(set: TrackSet, armed: ReadonlySet<string>, ready: { midi: boolean; audio: boolean }, say: Say = plain): string | undefined {
  const tracks = [...armed].map(id => set.recTracks.find(track => track.id === id)).filter((track): track is RecTrack => !!track);
  if (!tracks.length) return say("Arm a track first: add a MIDI or Audio track, then press its Record Arm button.");
  const blocked = tracks.find(track => !ready[track.kind]);
  if (blocked) return blocked.kind === "midi" ? say("\"{name}\" has no MIDI input: connect a MIDI keyboard and allow access.", { name: blocked.name }) : say("\"{name}\" has no audio input: allow the microphone for this page.", { name: blocked.name });
  return undefined;
}

// ---- loop recording rule -----------------------------------------------------------------------------------------------------

/**
 * Loop recording (explicit rule): a take is recorded in ONE pass. When Loop is on, recording stops at the end of the loop region
 * and says so; later passes never replace what was recorded. Returns the tick where recording must stop, or undefined.
 */
export const recordStopTick = (loop: { startTick: number; endTick: number } | undefined, fromTick: number): number | undefined =>
  loop && fromTick >= loop.startTick && fromTick < loop.endTick ? loop.endTick : undefined;

// ---- playing: MIDI tracks into the compiled score ----------------------------------------------------------------------------

const styles = new WeakMap<Style, Map<string, Style>>();
function styleWith(style: Style, tracks: readonly RecTrack[]): Style {
  const key = tracks.map(track => `${track.id}:${track.kind}:${track.instrumentId ?? ""}:${track.name}`).join("|");
  let byKey = styles.get(style);
  if (!byKey) styles.set(style, byKey = new Map());
  let found = byKey.get(key);
  if (!found) {
    const extra: StyleTrack[] = tracks.map(track => ({ id: stripId(track.id), role: stripRole(track.kind), label: track.name, instrumentId: track.kind === "midi" ? track.instrumentId ?? defaultMidiInstrument : "audio-take" }));
    byKey.set(key, found = { ...style, tracks: [...style.tracks, ...extra] });
  }
  return found;
}

/**
 * The compiled accompaniment plus the student's tracks: every MIDI clip's notes become events of its track (placed at the clip's
 * position), and audio tracks get their strip (the audio itself is played as clips on that strip's bus). `live` tracks are
 * always present so an armed instrument is loaded and can sound while the student plays.
 */
export function withRecTracks(score: Arrangement, set: TrackSet, live: ReadonlySet<string> = new Set()): Arrangement {
  const tracks = set.recTracks.filter(track => track.kind === "audio" ? set.clips.some(clip => clip.trackId === track.id) || live.has(track.id)
    : set.clips.some(clip => clip.trackId === track.id) || live.has(track.id));
  if (!tracks.length || tracks.some(track => score.style.tracks.some(existing => existing.id === stripId(track.id)))) return score;
  const sectionAt = (tick: number) => (score.sections.find(span => tick >= span.startTick && tick < span.endTick) ?? score.sections[score.sections.length - 1])?.id ?? "";
  let id = score.events.reduce((max, event) => Math.max(max, event.id), 0);
  const events: ScoreEvent[] = [];
  for (const clip of set.clips) {
    if (clip.kind !== "midi" || !tracks.some(track => track.id === clip.trackId)) continue;
    for (const note of clip.notes) {
      const startTick = clip.startTick + note.startTick;
      if (startTick >= score.durationTicks) continue;
      events.push({ id: ++id, trackId: stripId(clip.trackId), sectionId: sectionAt(startTick), startTick, endTick: Math.min(clip.startTick + note.endTick, score.durationTicks),
        velocity: note.velocity, kind: "note", midi: note.key, chordSymbol: "" });
    }
  }
  return { ...score, style: styleWith(score.style, tracks), events: [...score.events, ...events].sort((a, b) => a.startTick - b.startTick || a.id - b.id) };
}

/** The mixer with a strip per student's track. Solo works across the accompaniment and the student's tracks alike. */
export function mixerWithRecTracks(mixer: MixerSettings, set: TrackSet, solo: ReadonlySet<string>): MixerSettings {
  if (!set.recTracks.length) return mixer;
  const strips: Record<string, TrackMix> = {};
  for (const track of set.recTracks) strips[stripId(track.id)] = { ...track.mix, solo: solo.has(stripId(track.id)) };
  return { ...mixer, tracks: { ...mixer.tracks, ...strips } };
}

/** MIDI tracks that hold at least one note, with their clips: what a MIDI export can carry. */
export const midiExportable = (set: TrackSet) => set.recTracks.filter(track => track.kind === "midi" && set.clips.some(clip => clip.kind === "midi" && clip.trackId === track.id && clip.notes.length));
export const audioOnlyTracks = (set: TrackSet) => set.recTracks.filter(track => track.kind === "audio" && set.clips.some(clip => clip.trackId === track.id));

/** Where the student's tracks end (ticks): the end of the last clip. */
export const lastClipTick = (set: TrackSet, secondsPerTick: number) => set.clips.reduce((max, clip) => Math.max(max, clipEndTick(clip, secondsPerTick)), 0);

// ---- migration from R17 (schema 1): one MIDI performance and one audio take ---------------------------------------------------------

export function migrateV1(performance: ProjectPerformance | undefined, audioTake: ProjectAudioTake | undefined): TrackSet {
  let set: TrackSet = { recTracks: [], clips: [] };
  if (performance) {
    const { set: next, track } = addTrack(set, "midi", { name: "MIDI 1", instrumentId: performance.instrumentId });
    set = editTrack(next, track.id, { mix: performance.mix });
    const clip = midiClipFromTake(track, performance.notes, 0, { index: 1, ...(performance.inputName ? { inputName: performance.inputName } : {}), ...(performance.recordedAt ? { recordedAt: performance.recordedAt } : {}) });
    if (clip) set = addClip(set, { ...clip, name: "Take 1" });
  }
  if (audioTake) {
    const { set: next, track } = addTrack(set, "audio", { name: "Audio 1", ...(audioTake.deviceLabel ? { inputLabel: audioTake.deviceLabel } : {}) });
    set = editTrack(next, track.id, { mix: audioTake.mix });
    set = addClip(set, {
      kind: "audio", id: newTrackId("clp"), trackId: track.id, name: "Take 1", startTick: audioTake.startTick, assetId: audioTake.id, tempoBpm: audioTake.tempoBpm,
      sampleRate: audioTake.sampleRate, frames: audioTake.frames, compensationMs: audioTake.compensationMs,
      ...(audioTake.deviceLabel ? { deviceLabel: audioTake.deviceLabel } : {}), ...(audioTake.recordedAt ? { recordedAt: audioTake.recordedAt } : {}),
    });
  }
  return set;
}

// ---- reading from storage ----------------------------------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isInt = (value: unknown, low: number, high: number): value is number => Number.isSafeInteger(value) && (value as number) >= low && (value as number) <= high;
const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
const idText = (value: unknown): value is string => typeof value === "string" && /^[\w-]{1,80}$/.test(value);

function readMixState(value: unknown): TrackMixState {
  if (!isRecord(value) || !finite(value.gainDb) || value.gainDb < -60 || value.gainDb > 12 || !finite(value.pan) || value.pan < -1 || value.pan > 1 || typeof value.mute !== "boolean") {
    throw new Error("Mixer of a recording track is not valid.");
  }
  return { gainDb: value.gainDb, pan: value.pan, mute: value.mute };
}

export function readTrackSet(value: { recTracks?: unknown; clips?: unknown }, instrumentOk: (id: string) => boolean): TrackSet {
  const rawTracks = value.recTracks ?? [];
  const rawClips = value.clips ?? [];
  if (!Array.isArray(rawTracks) || rawTracks.length > maxRecTracks || !Array.isArray(rawClips) || rawClips.length > maxClips) throw new Error("Recording tracks are not valid.");
  const ids = new Set<string>();
  const recTracks = rawTracks.map((track, index): RecTrack => {
    if (!isRecord(track) || !idText(track.id) || ids.has(track.id) || (track.kind !== "midi" && track.kind !== "audio") || !text(track.name, 80) || !track.name ||
        !text(track.color, 20)) throw new Error(`Recording track ${index + 1} is not valid.`);
    ids.add(track.id);
    if (track.kind === "midi" && (typeof track.instrumentId !== "string" || !instrumentOk(track.instrumentId))) throw new Error(`Instrument of track "${track.name}" is not valid.`);
    return {
      id: track.id, kind: track.kind, name: track.name, color: track.color, mix: readMixState(track.mix),
      ...(track.kind === "midi" ? { instrumentId: track.instrumentId as string } : {}),
      ...(track.kind === "audio" && text(track.inputId, 200) && track.inputId ? { inputId: track.inputId } : {}),
      ...(track.kind === "audio" && text(track.inputLabel, 120) && track.inputLabel ? { inputLabel: track.inputLabel } : {}),
    };
  });
  const clipIds = new Set<string>();
  const clips = rawClips.map((clip, index): Clip => {
    const where = `Clip ${index + 1}`;
    if (!isRecord(clip) || !idText(clip.id) || clipIds.has(clip.id) || !idText(clip.trackId) || !text(clip.name, 80) || !finite(clip.startTick) || clip.startTick < 0) throw new Error(`${where} is not valid.`);
    const track = recTracks.find(item => item.id === clip.trackId);
    if (!track || track.kind !== clip.kind) throw new Error(`${where} does not belong to a track of its kind.`);
    clipIds.add(clip.id);
    const meta = { ...(text(clip.recordedAt, 40) ? { recordedAt: clip.recordedAt } : {}) };
    if (clip.kind === "midi") {
      if (!finite(clip.lengthTicks) || clip.lengthTicks < 1 || clip.lengthTicks > 1e9 || !Array.isArray(clip.notes) || clip.notes.length > maxNotesPerClip) throw new Error(`${where} is not valid.`);
      const notes = clip.notes.map(note => {
        if (!isRecord(note) || !isInt(note.key, 0, 127) || !isInt(note.velocity, 1, 127) || !finite(note.startTick) || note.startTick < 0 || note.startTick > 1e9 || !finite(note.endTick) || note.endTick > 1e9 || note.endTick <= note.startTick) throw new Error(`A note in ${where} is not valid.`);
        return { key: note.key, velocity: note.velocity, startTick: note.startTick, endTick: note.endTick };
      });
      return { kind: "midi", id: clip.id, trackId: clip.trackId, name: clip.name, startTick: clip.startTick, lengthTicks: clip.lengthTicks, notes: sortNotes(notes), ...meta,
        ...(text(clip.inputName, 120) && clip.inputName ? { inputName: clip.inputName } : {}) };
    }
    if (clip.kind !== "audio" || !idText(clip.assetId) || !finite(clip.tempoBpm) || clip.tempoBpm < 30 || clip.tempoBpm > 300 || !isInt(clip.sampleRate, 8000, 192000) ||
        !isInt(clip.frames, 1, 15 * 60 * 192000) || !finite(clip.compensationMs)) throw new Error(`${where} is not valid.`);
    const size = clip.sourceFrames ?? clip.frames
    if (!isInt(size,clip.frames,15*60*192000) || !isInt(clip.offsetFrames??0,0,size-clip.frames) ||
      (clip.gainDb!==undefined && (!finite(clip.gainDb)||Math.abs(clip.gainDb)>60)) ||
      (clip.muted!==undefined && typeof clip.muted!=="boolean")) throw new Error(where)
    function ramp(value: unknown){
      if(value===undefined)return
      if(!isRecord(value)||!isInt(value.at,0,Number(size))||!isInt(value.length,1,Number(size)))throw new Error(where)
      return {at:value.at,length:value.length}
    }
    return { offsetFrames:clip.offsetFrames as number|undefined,sourceFrames:clip.sourceFrames as number|undefined,
      gainDb:clip.gainDb as number|undefined,muted:clip.muted as boolean|undefined,fadeIn:ramp(clip.fadeIn),fadeOut:ramp(clip.fadeOut), kind: "audio", id: clip.id, trackId: clip.trackId, name: clip.name, startTick: clip.startTick, assetId: clip.assetId, tempoBpm: clip.tempoBpm,
      sampleRate: clip.sampleRate, frames: clip.frames, compensationMs: clip.compensationMs, ...meta, ...(text(clip.deviceLabel, 120) && clip.deviceLabel ? { deviceLabel: clip.deviceLabel } : {}) };
  });
  return { recTracks, clips };
}
