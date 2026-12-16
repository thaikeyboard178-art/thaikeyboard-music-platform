import type { Arrangement } from "./arrangement";
import type { MixerSettings } from "./model";
import { Sampler } from "./sampler";
import { PlaybackSchedule, secondsPerTick } from "./schedule";
import type { SoundBank } from "./sound-bank";

export async function renderAudition(score: Arrangement, bank: SoundBank, mix: MixerSettings, sampleRate = 44100, tailSeconds = 2.3) {
  const plan = new PlaybackSchedule(score, 0);
  const tickSeconds = secondsPerTick(score.tempoBpm);
  const context = new OfflineAudioContext(2, Math.ceil((plan.firstLength * tickSeconds + tailSeconds) * sampleRate), sampleRate);
  const sampler = new Sampler(context, bank, score.style.tracks, mix);
  for (const item of plan.between(0, plan.firstLength)) {
    sampler.schedule(item.event, item.start * tickSeconds, item.end * tickSeconds, item.cycle,
      item.cutoff === undefined ? undefined : item.cutoff * tickSeconds, item.pitchChanges?.map(change =>
        ({ midi: change.midi, time: change.tick * tickSeconds })));
  }
  const buffer = await context.startRendering();
  return { buffer, peakVoices: sampler.peakVoices };
}

export function encodeWav(buffer: AudioBuffer) {
  const { numberOfChannels, length, sampleRate } = buffer;
  const dataBytes = length * numberOfChannels * 2;
  const bytes = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(bytes);
  const text = (offset: number, tag: string) => [...tag].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numberOfChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numberOfChannels * 2, true);
  view.setUint16(32, numberOfChannels * 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, dataBytes, true);
  const channels = Array.from({ length: numberOfChannels }, (_, i) => buffer.getChannelData(i));
  let offset = 44;
  let peak = 0;
  for (let i = 0; i < length; i++) {
    for (const channel of channels) {
      const value = channel[i];
      peak = Math.max(peak, Math.abs(value));
      const clipped = Math.max(-1, Math.min(1, value));
      view.setInt16(offset, Math.round(clipped * (clipped < 0 ? 32768 : 32767)), true);
      offset += 2;
    }
  }
  return { bytes, peak };
}
