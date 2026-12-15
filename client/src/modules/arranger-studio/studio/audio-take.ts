/**
 * MT-05V2.R10 · The student's AUDIO TAKE: what a microphone or an audio interface heard while the accompaniment played.
 *
 * - One take per project: a mono recording that starts at a song position (`startTick`). Recording again replaces it.
 * - Audio does not stretch with tempo: the take keeps the tempo it was recorded at. If the project tempo changes afterwards the
 *   take is not played (and not exported) until the tempo is set back; the screen says so. No time-stretching is pretended.
 * - The samples live in this browser's IndexedDB (see take-storage.ts); the project keeps only this description.
 * - Alignment: a sample captured at AudioContext time t is sound that reached the input `inputLatency` earlier, played by a student
 *   who was hearing what the output emitted `outputLatency` earlier still. Both are subtracted (plus a manual correction).
 */
import type { Arrangement } from "../arrangement";
import type { MixerSettings, Style, StyleTrack, TrackMix } from "../model";

export const audioTrackId = "audio-take";
export const audioTrackLabel = "Bản thu";
export const maxTakeSeconds = 15 * 60;
export const takeLatencyRangeMs = [-500, 500] as const;

export interface AudioTakeMix {
  readonly gainDb: number;
  readonly pan: number;
  readonly mute: boolean;
}

export interface ProjectAudioTake {
  readonly id: string;
  /** Song position (ticks) of the take's first sample, after latency compensation. May be fractional. */
  readonly startTick: number;
  /** The tempo the take was recorded at; it only plays at this tempo. */
  readonly tempoBpm: number;
  readonly sampleRate: number;
  readonly frames: number;
  readonly mix: AudioTakeMix;
  readonly deviceLabel?: string;
  readonly recordedAt?: string;
  /** Latency subtracted when recording (ms): measured output + input latency plus the student's own correction. */
  readonly compensationMs: number;
}

export const neutralTakeMix: AudioTakeMix = { gainDb: 0, pan: 0, mute: false };

export const audioTrack: StyleTrack = { id: audioTrackId, role: "audio", label: audioTrackLabel, instrumentId: audioTrackId };

// One Style object per accompaniment Style (as performance.ts): the player keeps its sampler while the Style object is the same.
const styles = new WeakMap<Style, Style>();
/** The score with the take's track (no events: the take is played as a clip on that track's bus). */
export function withTakeTrack(score: Arrangement, playable: boolean): Arrangement {
  if (!playable || score.style.tracks.some(track => track.id === audioTrackId)) return score;
  let style = styles.get(score.style);
  if (!style) styles.set(score.style, style = { ...score.style, tracks: [...score.style.tracks, audioTrack] });
  return { ...score, style };
}

export const takeSeconds = (take: Pick<ProjectAudioTake, "frames" | "sampleRate">) => take.frames / take.sampleRate;

/** Why the take cannot be heard now, or undefined when it plays. */
export function takeBlocked(take: ProjectAudioTake | undefined, tempoBpm: number): string | undefined {
  if (!take) return undefined;
  if (Math.abs(take.tempoBpm - tempoBpm) > 1e-6) return `Bản thu được thu ở ${take.tempoBpm} BPM; dự án đang ở ${tempoBpm} BPM. Đặt lại ${take.tempoBpm} BPM để nghe và xuất bản thu (âm thanh thu không co giãn theo tempo).`;
  return undefined;
}

/** Song position (ticks) of the first captured sample: the heard position at capture time, minus the latencies. */
export function alignedStartTick(capturedAtTick: number, compensationMs: number, secondsPerTick: number): number {
  return capturedAtTick - compensationMs / 1000 / secondsPerTick;
}

/** Which part of the take sounds in the song range [fromTick, toTick): offsets in seconds into the take, and the song tick where it starts. */
export function takeSegment(take: Pick<ProjectAudioTake, "startTick" | "frames" | "sampleRate">, secondsPerTick: number, fromTick: number, toTick: number):
  { readonly atTick: number; readonly offsetSeconds: number; readonly durationSeconds: number } | undefined {
  const takeEnd = take.startTick + takeSeconds(take) / secondsPerTick;
  const start = Math.max(fromTick, take.startTick);
  const end = Math.min(toTick, takeEnd);
  if (end <= start) return undefined;
  return { atTick: start, offsetSeconds: (start - take.startTick) * secondsPerTick, durationSeconds: (end - start) * secondsPerTick };
}

export const takeEndTick = (take: Pick<ProjectAudioTake, "startTick" | "frames" | "sampleRate">, secondsPerTick: number) => take.startTick + takeSeconds(take) / secondsPerTick;

/** Pieces of the take to start during a playback run: the engine's clip schedule (schedule.ts). */
export { clipPieces as takePieces, type ClipPiece as TakePiece } from "../schedule";

/** The mixer with the take's strip (Solo shared with the other strips). */
export function mixerWithTake(mixer: MixerSettings, take: ProjectAudioTake | undefined, solo: ReadonlySet<string>, playable = true): MixerSettings {
  if (!take || !playable) return mixer;
  const strip: TrackMix = { ...take.mix, solo: solo.has(audioTrackId) };
  return { ...mixer, tracks: { ...mixer.tracks, [audioTrackId]: strip } };
}

/** The mixer for a take-only export: every other strip muted. */
export function mixerOnlyTake(mixer: MixerSettings): MixerSettings {
  return { ...mixer, tracks: Object.fromEntries(Object.entries(mixer.tracks).map(([id, mix]) => [id, id === audioTrackId ? mix : { ...mix, mute: true }])) };
}

const gainFromDb = (db: number) => 10 ** (db / 20);

/** How loud the take is in a mix: 0 when muted or silenced by another strip's Solo. Equal-power pan, as the engine's StereoPanner. */
export function takeGains(mixer: MixerSettings, trackId: string = audioTrackId): { left: number; right: number } {
  const strip = mixer.tracks[trackId];
  if (!strip) return { left: 0, right: 0 };
  const anySolo = Object.values(mixer.tracks).some(mix => mix.solo && !mix.mute);
  if (strip.mute || (anySolo && !strip.solo)) return { left: 0, right: 0 };
  const level = gainFromDb(strip.gainDb) * gainFromDb(mixer.masterGainDb);
  const x = (strip.pan + 1) / 2;
  return { left: level * Math.cos(x * Math.PI / 2), right: level * Math.sin(x * Math.PI / 2) };
}

/**
 * Adds the take (mono) into a rendered stereo mix, in place. `channels` hold the accompaniment (possibly silent), rendered from
 * song tick 0 at `sampleRate`. The take is resampled linearly when its rate differs. Grows nothing: a take past the end is cut.
 */
export function mixTakeInto(channels: readonly Float32Array[], sampleRate: number, take: Float32Array, takeRate: number, startSeconds: number,
  gains: { left: number; right: number }): void {
  const [left, right = left] = channels;
  if (!gains.left && !gains.right) return;
  const first = Math.ceil(startSeconds * sampleRate);
  for (let frame = Math.max(0, first); frame < left.length; frame++) {
    const position = (frame / sampleRate - startSeconds) * takeRate;
    if (position >= take.length - 1) break;
    if (position < 0) continue;
    const index = Math.floor(position);
    const fraction = position - index;
    const value = take[index] + (take[index + 1] - take[index]) * fraction;
    left[frame] += value * gains.left;
    if (right !== left) right[frame] += value * gains.right;
  }
}

/** Peak (0..1) of a take, for the recording meter and checks. */
export function peakOf(samples: Float32Array): number {
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  return peak;
}

// ---- reading from storage ------------------------------------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function readAudioTake(value: unknown): ProjectAudioTake | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || typeof value.id !== "string" || !/^[\w-]{1,80}$/.test(value.id) || !finite(value.startTick) || !finite(value.tempoBpm) ||
      value.tempoBpm < 30 || value.tempoBpm > 300 || !Number.isSafeInteger(value.sampleRate) || (value.sampleRate as number) < 8000 || (value.sampleRate as number) > 192000 ||
      !Number.isSafeInteger(value.frames) || (value.frames as number) < 1 || (value.frames as number) > maxTakeSeconds * (value.sampleRate as number) ||
      !finite(value.compensationMs) || !isRecord(value.mix)) throw new Error("Bản thu của dự án không hợp lệ.");
  const { mix } = value;
  if (!finite(mix.gainDb) || mix.gainDb < -60 || mix.gainDb > 12 || !finite(mix.pan) || mix.pan < -1 || mix.pan > 1 || typeof mix.mute !== "boolean") {
    throw new Error("Mixer của bản thu không hợp lệ.");
  }
  return {
    id: value.id, startTick: value.startTick, tempoBpm: value.tempoBpm, sampleRate: value.sampleRate as number, frames: value.frames as number,
    compensationMs: value.compensationMs, mix: { gainDb: mix.gainDb, pan: mix.pan, mute: mix.mute },
    ...(typeof value.deviceLabel === "string" && value.deviceLabel.length <= 120 ? { deviceLabel: value.deviceLabel } : {}),
    ...(typeof value.recordedAt === "string" && value.recordedAt.length <= 40 ? { recordedAt: value.recordedAt } : {}),
  };
}
