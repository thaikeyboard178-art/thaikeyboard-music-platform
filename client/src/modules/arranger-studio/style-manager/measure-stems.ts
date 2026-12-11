/**
 * Measures how loud each track is when the Style is auditioned (R06 Basic Mix input).
 *
 * Every track is rendered alone, offline, through the same Sampler and the same score the administrator hears, at 0 dB gain (pan as set,
 * master 0 dB), and measured with the K-weighted gated loudness of tools/loudness.mjs (ITU-R BS.1770 method; the figure is a relative scale).
 * It changes nothing: no mixer value, no sample, no pattern.
 */
import type { Arrangement } from "../arrangement";
import { renderAudition } from "../audition";
import type { MixerSettings, TrackMix } from "../model";
import { DecodedSampleCache, loadSoundBank, requiredInstruments, type SoundPackDefinition } from "../sound-bank";
import { integratedLoudness } from "../tools/loudness.mjs";

let sharedCache: DecodedSampleCache | undefined;
/** Decoded samples are reused between measurements (and kept small): one cache for the page. */
export const stemSampleCache = () => sharedCache ??= new DecodedSampleCache(48 * 1024 * 1024);

export interface StemMeasurement {
  readonly lufs: number | null;
  readonly peakDb: number | null;
}

export type StemMeasurements = Readonly<Record<string, StemMeasurement>>;

export async function measureStems(score: Arrangement, pack: SoundPackDefinition, mixer: MixerSettings, options: {
  readonly cache?: DecodedSampleCache;
  readonly onProgress?: (done: number, total: number) => void;
  readonly signal?: AbortSignal;
} = {}): Promise<StemMeasurements> {
  const bank = await loadSoundBank(new OfflineAudioContext(2, 128, 44100), pack, requiredInstruments(score), options.cache);
  const sounding = new Set(score.events.map(event => event.trackId));
  const tracks = score.style.tracks;
  const result: Record<string, StemMeasurement> = {};
  let done = 0;
  for (const track of tracks) {
    if (options.signal?.aborted) throw new DOMException("Đã hủy đo.", "AbortError");
    if (!sounding.has(track.id)) { result[track.id] = { lufs: null, peakDb: null }; options.onProgress?.(++done, tracks.length); continue; }
    const stem: Record<string, TrackMix> = {};
    for (const other of tracks) {
      const mix = mixer.tracks[other.id] ?? other.defaultMix ?? { gainDb: 0, pan: 0, mute: false, solo: false };
      stem[other.id] = other.id === track.id ? { gainDb: 0, pan: mix.pan, mute: false, solo: true } : { ...mix, solo: false };
    }
    const { buffer } = await renderAudition(score, bank, { masterGainDb: 0, tracks: stem });
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
    let peak = 0;
    for (const channel of channels) for (const value of channel) peak = Math.max(peak, Math.abs(value));
    const lufs = integratedLoudness(channels, buffer.sampleRate);
    result[track.id] = { lufs: Number.isFinite(lufs) ? lufs : null, peakDb: peak > 0 ? 20 * Math.log10(peak) : null };
    options.onProgress?.(++done, tracks.length);
  }
  return result;
}
