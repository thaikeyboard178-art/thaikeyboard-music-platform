/**
 * MT-05V2.R07 · Exports. The accompaniment alone stays exactly as R07 made it; since R09/R10 an export can also hold the student's
 * MIDI performance (a track of the score) and their audio take (mixed in after the render).
 *
 * WAV renders offline with the same Sampler and schedule the player uses (`renderAudition` + `encodeWav`, R05), at the project's
 * tempo and with the student's mixer. MP3 (R11) is the very same render, encoded by LAME (mp3.ts) instead of written as WAV.
 * MIDI writes the compiled notes (midi-export.ts).
 */
import type { Arrangement } from "../arrangement";
import { encodeWav, renderAudition } from "../audition";
import type { MixerSettings } from "../model";
import { loadSoundBank, requiredInstruments } from "../sound-bank";
import { resolveLabSoundPack } from "../style-import-lab/sound-pack";
import { mixTakeInto, takeGains } from "./audio-take";
import { encodeMp3, mp3Kbps } from "./mp3";

/** A recorded take to mix into an export (R10): mono samples placed at `startSeconds` of the song. */
export interface ExportClip {
  readonly samples: Float32Array;
  readonly sampleRate: number;
  readonly startSeconds: number;
  /** The mixer strip of the clip's track (R18). Without it: the R10 single take strip. */
  readonly trackId?: string;
}

type ExportClips = ExportClip | readonly ExportClip[] | undefined;

/** The rendered song (44.1 kHz stereo) exactly as both audio formats hold it. */
async function renderMix(score: Arrangement, mixer: MixerSettings, clips: ExportClips, exactLength: boolean): Promise<AudioBuffer> {
  const pack = resolveLabSoundPack(score.style.soundPack);
  if (!pack) throw new Error(`Thiếu sound pack ${score.style.soundPack.id}@${score.style.soundPack.revision} của Style.`);
  const bank = await loadSoundBank(new OfflineAudioContext(2, 128, 44100), pack, requiredInstruments(score));
  const { buffer } = await renderAudition(score, bank, mixer, 44100, exactLength ? 0 : undefined);
  // Every audio clip goes through the same strip settings as in the Studio (gain, pan, Solo, master), added after the render.
  for (const clip of clips === undefined ? [] : Array.isArray(clips) ? clips as readonly ExportClip[] : [clips as ExportClip]) {
    mixTakeInto(Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index)), buffer.sampleRate,
      clip.samples, clip.sampleRate, clip.startSeconds, clip.trackId ? takeGains(mixer, clip.trackId) : takeGains(mixer));
  }
  return buffer;
}

export async function renderWav(score: Arrangement, mixer: MixerSettings, clips?: ExportClips, exactLength = false): Promise<{ blob: Blob; seconds: number; peak: number }> {
  const buffer = await renderMix(score, mixer, clips, exactLength);
  const { bytes, peak } = encodeWav(buffer);
  return { blob: new Blob([bytes], { type: "audio/wav" }), seconds: buffer.duration, peak };
}

/** R11: the same render as `renderWav`, as a constant-bit-rate MP3 (`mp3Kbps`). `onProgress` reports the encoding, 0..1. */
export async function renderMp3(score: Arrangement, mixer: MixerSettings, clips?: ExportClips, onProgress?: (done: number) => void, exactLength = false):
  Promise<{ blob: Blob; seconds: number; kbps: number }> {
  const buffer = await renderMix(score, mixer, clips, exactLength);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
  const { blob } = await encodeMp3(channels, buffer.sampleRate, { onProgress });
  return { blob, seconds: buffer.duration, kbps: mp3Kbps };
}

export function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function safeFileBase(title: string): string {
  return title.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "bai-dem";
}
