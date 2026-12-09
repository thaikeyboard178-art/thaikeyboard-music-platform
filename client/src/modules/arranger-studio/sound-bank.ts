import type { Arrangement, ScoreEvent } from "./arrangement";
import type { Ref } from "./model";

export interface SampleDefinition {
  readonly id: string;
  readonly url: string | undefined;
  readonly rootMidi?: number;
  readonly detune?: number;
  readonly hit?: string;
  readonly articulation?: string;
  readonly chokeGroup?: string;
  readonly cutsChokeGroup?: string;
  readonly gainDb?: number;
  readonly lowVelocity: number;
  readonly highVelocity: number;
}

export interface InstrumentDefinition {
  readonly samples: readonly SampleDefinition[];
  readonly attackSeconds?: number;
  readonly releaseSeconds?: number;
}

export interface SoundPackDefinition extends Ref {
  readonly instruments: Readonly<Record<string, InstrumentDefinition>>;
}

interface Sample extends Omit<SampleDefinition, "url"> {
  readonly buffer: AudioBuffer;
  readonly attackSeconds?: number;
  readonly releaseSeconds: number;
}

export interface SoundBank extends Ref {
  readonly stats: { sampleCount: number; downloadBytes: number; decodedBytes: number; loadMs: number };
  select(instrumentId: string, event: ScoreEvent, cycle: number): { sample: Sample; rate: number };
}

export function requiredInstruments(score: Arrangement): string[] {
  const active = new Set(score.events.map(event => event.trackId));
  return [...new Set(score.style.tracks.filter(track => active.has(track.id)).map(track => track.instrumentId))].sort();
}

export async function loadSoundBank(
  context: BaseAudioContext,
  pack: SoundPackDefinition,
  instrumentIds: Iterable<string>,
): Promise<SoundBank> {
  const started = performance.now();
  const definitions = [...new Set(instrumentIds)].flatMap(instrumentId => {
    const instrument = Object.hasOwn(pack.instruments, instrumentId) ? pack.instruments[instrumentId] : undefined;
    if (!instrument?.samples.length) {
      throw new Error(`Thiếu nhạc cụ ${instrumentId} trong sound pack ${pack.id}@${pack.revision}.`);
    }
    return instrument.samples.map(sample => ({
      instrumentId, sample, attackSeconds: instrument.attackSeconds, releaseSeconds: instrument.releaseSeconds ?? 0.085,
    }));
  });
  let downloadBytes = 0;
  let decodedBytes = 0;
  const samples = new Map<string, Sample[]>();
  for (let first = 0; first < definitions.length; first += 4) {
    const batch = await Promise.all(definitions.slice(first, first + 4).map(async ({ instrumentId, sample, attackSeconds, releaseSeconds }) => {
      const { url, ...entry } = sample;
      try {
        if (!url) throw new Error("thiếu đường dẫn");
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const bytes = await response.arrayBuffer();
        downloadBytes += bytes.byteLength;
        const buffer = await context.decodeAudioData(bytes);
        decodedBytes += buffer.length * buffer.numberOfChannels * 4;
        return { instrumentId, sample: { ...entry, buffer, attackSeconds, releaseSeconds } };
      } catch (error) {
        throw new Error(`Không nạp được mẫu ${instrumentId}/${entry.id}: ${(error as Error).message}.`);
      }
    }));
    for (const { instrumentId, sample } of batch) {
      const list = samples.get(instrumentId) ?? [];
      list.push(sample);
      samples.set(instrumentId, list);
    }
  }

  return {
    id: pack.id, revision: pack.revision,
    stats: { sampleCount: definitions.length, downloadBytes, decodedBytes, loadMs: performance.now() - started },
    select(instrumentId, event, cycle) {
      const candidates = (samples.get(instrumentId) ?? []).filter(sample =>
        sample.articulation === event.articulation &&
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
      const sound = event.kind === "hit" ? event.hit : `MIDI ${event.midi}`;
      const articulation = event.articulation ? ` (${event.articulation})` : "";
      throw new Error(`Thiếu mẫu cho ${instrumentId}: ${sound}${articulation}.`);
    },
  };
}
