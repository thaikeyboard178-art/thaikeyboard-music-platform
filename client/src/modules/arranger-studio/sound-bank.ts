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
  readonly loopStartSeconds?: number;
  readonly loopEndSeconds?: number;
  readonly lowVelocity: number;
  readonly highVelocity: number;
}

export interface InstrumentDefinition {
  readonly samples: readonly SampleDefinition[];
  readonly attackSeconds?: number;
  readonly releaseSeconds?: number;
  readonly kind?: "pitched" | "drum";
  readonly family?: string;
  readonly keyRange?: readonly [number, number];
  readonly roundRobin?: boolean;
  /** R15 · What the preset is for. Optional so every earlier pack stays valid; the Core library fills them all. */
  readonly gmPrograms?: readonly number[];
  readonly group?: string;
  readonly role?: string;
  readonly character?: string;
}

export interface SoundPackDefinition extends Ref {
  readonly instruments: Readonly<Record<string, InstrumentDefinition>>;
}

interface Sample extends Omit<SampleDefinition, "url"> {
  readonly buffer: AudioBuffer;
  readonly attackSeconds?: number;
  readonly releaseSeconds: number;
}

/** Distance from a velocity to a sample's velocity layer; 0 inside the layer. */
const velocityGap = (sample: Pick<SampleDefinition, "lowVelocity" | "highVelocity">, velocity: number) =>
  velocity < sample.lowVelocity ? sample.lowVelocity - velocity : velocity > sample.highVelocity ? velocity - sample.highVelocity : 0;

/**
 * R16B · Picks the sample for one note. The velocity layer containing the velocity wins; when the preset has no layer there (a
 * partial layer set, e.g. 1–70 only) the NEAREST layer is used instead of failing, so no note is ever dropped for velocity. The pitch
 * is then matched by the closest root and the sampler shifts it. Articulation is never relaxed here.
 */
export function chooseSample<S extends Omit<SampleDefinition, "url">>(all: readonly S[], event: ScoreEvent, cycle: number, roundRobin: boolean): { sample: S; rate: number } | undefined {
  const sameArticulation = all.filter(sample => sample.articulation === event.articulation &&
    (event.kind === "hit" ? sample.hit === event.hit : sample.rootMidi !== undefined));
  if (!sameArticulation.length) return undefined;
  const gap = Math.min(...sameArticulation.map(sample => velocityGap(sample, event.velocity)));
  const candidates = sameArticulation.filter(sample => velocityGap(sample, event.velocity) === gap);
  if (event.kind === "hit") return { sample: candidates[(event.id + cycle) % candidates.length]!, rate: 1 };
  let closest = candidates[0]!;
  for (const sample of candidates) if (Math.abs(sample.rootMidi! - event.midi) < Math.abs(closest.rootMidi! - event.midi)) closest = sample;
  const root = closest.rootMidi!;
  const takes = roundRobin ? candidates.filter(sample => sample.rootMidi === root) : [];
  const sample = takes.length ? takes[(event.id + cycle) % takes.length]! : closest;
  return { sample, rate: 2 ** ((event.midi - root - (sample.detune ?? 0) / 100) / 12) };
}

export interface SoundBank extends Ref {
  readonly stats: { sampleCount: number; downloadBytes: number; decodedBytes: number; loadMs: number };
  select(instrumentId: string, event: ScoreEvent, cycle: number): { sample: Sample; rate: number };
}

interface DecodedSample { readonly buffer: AudioBuffer; readonly transferBytes: number }

const decodedBytesFor = (buffer: AudioBuffer) => buffer.length * buffer.numberOfChannels * 4;

/** One context owns the cache. Active scores retain their buffers even after LRU eviction. */
export class DecodedSampleCache {
  private readonly stored = new Map<string, AudioBuffer>();
  private readonly inFlight = new Map<string, Promise<DecodedSample>>();
  private epoch = 0;
  retainedBytes = 0;

  constructor(private readonly maxBytes: number) {}

  async read(key: string, load: () => Promise<DecodedSample>): Promise<DecodedSample> {
    const existing = this.stored.get(key);
    if (existing) {
      this.stored.delete(key);
      this.stored.set(key, existing);
      return { buffer: existing, transferBytes: 0 };
    }
    const inFlight = this.inFlight.get(key);
    if (inFlight) return { buffer: (await inFlight).buffer, transferBytes: 0 };
    const epoch = this.epoch;
    const pending = load();
    this.inFlight.set(key, pending);
    try {
      const result = await pending;
      const size = decodedBytesFor(result.buffer);
      if (epoch === this.epoch && size <= this.maxBytes) {
        while (size + this.retainedBytes > this.maxBytes) {
          const oldest = this.stored.entries().next().value!;
          this.stored.delete(oldest[0]);
          this.retainedBytes -= decodedBytesFor(oldest[1]);
        }
        this.stored.set(key, result.buffer);
        this.retainedBytes += size;
      }
      return result;
    } finally {
      if (this.inFlight.get(key) === pending) this.inFlight.delete(key);
    }
  }

  clear(): void {
    this.epoch++;
    this.stored.clear();
    this.inFlight.clear();
    this.retainedBytes = 0;
  }
}

export function requiredInstruments(score: Arrangement): string[] {
  const active = new Set(score.events.map(event => event.trackId));
  // A "live" track (the student's own playing, R09) needs its sound even before it has any note.
  return [...new Set(score.style.tracks.filter(track => active.has(track.id) || track.role === "live").map(track => track.instrumentId))].sort();
}

export async function loadSoundBank(
  context: BaseAudioContext,
  pack: SoundPackDefinition,
  instrumentIds: Iterable<string>,
  cache?: DecodedSampleCache,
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
  const seenBuffers = new Set<AudioBuffer>();
  const samples = new Map<string, Sample[]>();
  for (let first = 0; first < definitions.length; first += 4) {
    const batch = await Promise.all(definitions.slice(first, first + 4).map(async ({ instrumentId, sample, attackSeconds, releaseSeconds }) => {
      const { url, ...entry } = sample;
      try {
        if (!url) throw new Error("thiếu đường dẫn");
        const convert = async (): Promise<DecodedSample> => {
          const response = await fetch(url);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const bytes = await response.arrayBuffer();
          const transferBytes = bytes.byteLength;
          return { buffer: await context.decodeAudioData(bytes), transferBytes };
        };
        const { buffer, transferBytes } = await (cache ? cache.read(JSON.stringify([pack.id, pack.revision, url]), convert) : convert());
        downloadBytes += transferBytes;
        if (!seenBuffers.has(buffer)) {
          seenBuffers.add(buffer);
          decodedBytes += decodedBytesFor(buffer);
        }
        const { loopStartSeconds: start, loopEndSeconds: end } = entry;
        if ((start !== undefined || end !== undefined) &&
            (start === undefined || end === undefined || !Number.isFinite(start) || !Number.isFinite(end) ||
              start < 0 || end <= start || end > buffer.duration)) {
          throw new Error("vùng sustain loop không hợp lệ");
        }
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
      const chosen = chooseSample(samples.get(instrumentId) ?? [], event, cycle, pack.instruments[instrumentId].roundRobin === true);
      if (chosen) return chosen;
      const sound = event.kind === "hit" ? event.hit : `MIDI ${event.midi}`;
      const articulation = event.articulation ? ` (${event.articulation})` : "";
      throw new Error(`Thiếu mẫu cho ${instrumentId}: ${sound}${articulation}.`);
    },
  };
}
