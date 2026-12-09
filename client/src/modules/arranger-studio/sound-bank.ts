import p48 from "../piano-academy/audio-assets/48.mp3?url";
import p51 from "../piano-academy/audio-assets/51.mp3?url";
import p54 from "../piano-academy/audio-assets/54.mp3?url";
import p57 from "../piano-academy/audio-assets/57.mp3?url";
import p60 from "../piano-academy/audio-assets/60.mp3?url";
import p63 from "../piano-academy/audio-assets/63.mp3?url";
import p66 from "../piano-academy/audio-assets/66.mp3?url";
import p69 from "../piano-academy/audio-assets/69.mp3?url";
import p72 from "../piano-academy/audio-assets/72.mp3?url";
import p75 from "../piano-academy/audio-assets/75.mp3?url";
import p78 from "../piano-academy/audio-assets/78.mp3?url";
import p81 from "../piano-academy/audio-assets/81.mp3?url";
import p84 from "../piano-academy/audio-assets/84.mp3?url";
import { rootDetuneCents } from "../piano-academy/audio-assets/tuning";
import type { ScoreEvent } from "./arrangement";
import type { DrumHit } from "./model";
import manifest from "./audio-assets/sound-pack.json";

const pianoUrls: Readonly<Record<number, string>> = {
  48: p48, 51: p51, 54: p54, 57: p57, 60: p60, 63: p63, 66: p66,
  69: p69, 72: p72, 75: p75, 78: p78, 81: p81, 84: p84,
};
const kitUrls = import.meta.glob<string>("./audio-assets/*.wav", { eager: true, query: "?url", import: "default" });

interface SampleDefinition {
  id: string;
  url: string | undefined;
  instrumentId: string;
  rootMidi?: number;
  detune?: number;
  hit?: DrumHit;
  lowVelocity: number;
  highVelocity: number;
}

interface Sample extends Omit<SampleDefinition, "url"> {
  buffer: AudioBuffer;
}

export interface SoundBank {
  readonly id: string;
  readonly revision: string;
  readonly stats: { sampleCount: number; downloadBytes: number; decodedBytes: number; loadMs: number };
  select(instrumentId: string, event: ScoreEvent, cycle: number): { sample: Sample; rate: number };
}

export async function loadSoundBank(context: BaseAudioContext): Promise<SoundBank> {
  const started = performance.now();
  const definitions: SampleDefinition[] = [
    ...manifest.piano.samples.map(({ rootMidi }) => ({
      id: `piano-${rootMidi}`, instrumentId: "acoustic-grand", rootMidi,
      url: pianoUrls[rootMidi], detune: rootDetuneCents[rootMidi], lowVelocity: 1, highVelocity: 127,
    })),
    ...manifest.samples.map(row => ({ ...row, url: kitUrls[`./audio-assets/${row.file}`], hit: row.hit as DrumHit | undefined })),
  ];
  let downloadBytes = 0;
  let decodedBytes = 0;
  const samples = new Map<string, Sample[]>();
  for (let first = 0; first < definitions.length; first += 4) {
    const batch = await Promise.all(definitions.slice(first, first + 4).map(async ({ url, ...entry }): Promise<Sample> => {
      try {
        if (!url) throw new Error("thiếu đường dẫn");
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const bytes = await response.arrayBuffer();
        downloadBytes += bytes.byteLength;
        const buffer = await context.decodeAudioData(bytes);
        decodedBytes += buffer.length * buffer.numberOfChannels * 4;
        return { ...entry, buffer };
      } catch (error) {
        throw new Error(`Không nạp được mẫu ${entry.instrumentId}/${entry.id}: ${(error as Error).message}.`);
      }
    }));
    for (const sample of batch) {
      const list = samples.get(sample.instrumentId) ?? [];
      list.push(sample);
      samples.set(sample.instrumentId, list);
    }
  }

  return {
    id: manifest.id, revision: manifest.revision,
    stats: { sampleCount: definitions.length, downloadBytes, decodedBytes, loadMs: performance.now() - started },
    select(instrumentId, event, cycle) {
      const candidates = (samples.get(instrumentId) ?? []).filter(sample =>
        sample.lowVelocity <= event.velocity && sample.highVelocity >= event.velocity);
      if (event.kind === "hit") {
        const takes = candidates.filter(sample => sample.hit === event.hit);
        const sample = takes[(event.id + cycle) % takes.length];
        if (sample) return { sample, rate: 1 };
      } else {
        let closest: Sample | undefined;
        for (const sample of candidates) {
          if (sample.rootMidi !== undefined && (!closest || Math.abs(sample.rootMidi - event.midi) < Math.abs(closest.rootMidi! - event.midi))) {
            closest = sample;
          }
        }
        if (closest) return { sample: closest, rate: 2 ** ((event.midi - closest.rootMidi! - (closest.detune ?? 0) / 100) / 12) };
      }
      throw new Error(`Thiếu mẫu cho ${instrumentId}: ${event.kind === "hit" ? event.hit : `MIDI ${event.midi}`}.`);
    },
  };
}
