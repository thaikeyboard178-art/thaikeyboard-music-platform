import type { ScoreEvent } from "./arrangement";
import { arrangerBusOf, isUserStrip, mixForTrack, stripAudible, type MixerSettings, type StyleTrack } from "./model";
import type { SoundBank } from "./sound-bank";

interface TrackBus {
  track: StyleTrack;
  gain: GainNode;
  pan: StereoPannerNode;
  /** Listening tap only. Nothing is routed through it, so the output stays bit-identical with or without meters. */
  meter?: MeterTap;
}

/** Sample peak and short-term RMS of one point in the signal path, read on demand. */
export interface MeterTap {
  readonly analyser: AnalyserNode;
  readonly buffer: Float32Array<ArrayBuffer>;
}

/** Levels in dBFS (-Infinity for silence). `clipped` is sticky until `resetClipping`. */
export interface LevelReading {
  readonly peakDb: number;
  readonly rmsDb: number;
  readonly clipped: boolean;
}

export interface MixLevels {
  readonly tracks: Readonly<Record<string, LevelReading>>;
  readonly master: LevelReading;
  /** R18B: the Arranger Bus (the Style's instruments together, before the Master). */
  readonly arrangerBus?: LevelReading;
}

/** A sample at or above this level counts as clipping (-0.1 dBFS). */
export const clipThreshold = 10 ** (-0.1 / 20);

export interface Voice {
  readonly source: AudioBufferSourceNode;
  readonly envelope: GainNode;
  readonly started: number;
  readonly trackId: string;
  readonly chokeGroup?: string;
  readonly level: number;
  ends: number;
}

interface ScheduledPitch {
  readonly time: number;
  readonly midi: number;
}

const gainFromDb = (db: number) => 10 ** (db / 20);

export class Sampler {
  private readonly master: GainNode;
  private readonly buses = new Map<string, TrackBus>();
  private readonly voices = new Set<Voice>();
  private masterMeter?: MeterTap;
  /** R18B: every Style instrument goes through this one bus (gain, pan) before the Master; the student's own tracks go straight to the Master. */
  private readonly busGain: GainNode;
  private readonly busPan: StereoPannerNode;
  private readonly busMeter?: MeterTap;
  private readonly clipped = new Set<string>();
  peakVoices = 0;

  constructor(private readonly context: BaseAudioContext, private readonly bank: SoundBank, tracks: readonly StyleTrack[], settings: MixerSettings) {
    this.master = context.createGain();
    this.master.connect(context.destination);
    this.masterMeter = this.tap(this.master);
    this.busGain = context.createGain();
    this.busPan = context.createStereoPanner();
    this.busGain.connect(this.busPan).connect(this.master);
    this.busMeter = this.tap(this.busPan);
    for (const track of tracks) {
      const gain = context.createGain();
      const pan = context.createStereoPanner();
      gain.connect(pan).connect(isUserStrip(track.id) ? this.master : this.busGain);
      this.buses.set(track.id, { gain, pan, track, meter: this.tap(pan) });
    }
    this.setMix(settings, true);
  }

  /** A meter is optional: a context without analysers (some test doubles) simply reports no levels. */
  private tap(source: AudioNode): MeterTap | undefined {
    if (typeof this.context.createAnalyser !== "function") return undefined;
    const analyser = this.context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0;
    source.connect(analyser);
    return { analyser, buffer: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)) };
  }

  private read(tap: MeterTap | undefined, key: string): LevelReading | undefined {
    if (!tap) return undefined;
    tap.analyser.getFloatTimeDomainData(tap.buffer);
    let peak = 0;
    let sum = 0;
    for (const value of tap.buffer) {
      const magnitude = Math.abs(value);
      if (magnitude > peak) peak = magnitude;
      sum += value * value;
    }
    if (peak >= clipThreshold) this.clipped.add(key);
    const db = (amplitude: number) => amplitude > 0 ? 20 * Math.log10(amplitude) : -Infinity;
    return { peakDb: db(peak), rmsDb: db(Math.sqrt(sum / tap.buffer.length)), clipped: this.clipped.has(key) };
  }

  /** Current levels after each track's gain and pan, and after the master. Reading never changes the sound. */
  levels(): MixLevels | undefined {
    const master = this.read(this.masterMeter, "@master");
    if (!master) return undefined;
    const tracks: Record<string, LevelReading> = {};
    for (const [id, bus] of this.buses) {
      const reading = this.read(bus.meter, id);
      if (reading) tracks[id] = reading;
    }
    const arrangerBus = this.read(this.busMeter, "@arranger-bus");
    return { tracks, master, ...(arrangerBus ? { arrangerBus } : {}) };
  }

  resetClipping(): void {
    this.clipped.clear();
  }

  setMix(settings: MixerSettings, immediately = false): void {
    const time = this.context.currentTime;
    const apply = (param: AudioParam, value: number) => {
      param.cancelScheduledValues(time);
      if (immediately) param.setValueAtTime(value, time);
      else param.setTargetAtTime(value, time, 0.012);
    };
    const channels = [...this.buses.values()].map(bus => ({ bus, mix: mixForTrack(settings, bus.track) }));
    // The solo rule needs the strips' own mixes (the Style's defaults included), so it reads the same settings the export reads.
    const resolved: MixerSettings = { ...settings, tracks: Object.fromEntries(channels.map(({ bus, mix }) => [bus.track.id, mix])) };
    const arrangerBus = arrangerBusOf(settings);
    apply(this.master.gain, gainFromDb(settings.masterGainDb));
    apply(this.busGain.gain, arrangerBus.mute ? 0 : gainFromDb(arrangerBus.gainDb));
    apply(this.busPan.pan, arrangerBus.pan);
    for (const { bus, mix } of channels) {
      apply(bus.gain.gain, stripAudible(resolved, bus.track.id, mix) ? gainFromDb(mix.gainDb) : 0);
      apply(bus.pan.pan, mix.pan);
    }
  }

  /** Schedules one event; returns the voice it started (for `releaseVoice`), or undefined when nothing sounds. */
  schedule(event: ScoreEvent, when: number, noteEnd: number, cycle: number, cutoff?: number,
    pitchChanges: readonly ScheduledPitch[] = []): Voice | undefined {
    const bus = this.buses.get(event.trackId);
    if (!bus) throw new Error(`Không tìm thấy track âm thanh ${event.trackId}.`);
    const { sample, rate } = this.bank.select(bus.track.instrumentId, event, cycle);
    const canSustain = event.kind === "note" && sample.loopStartSeconds !== undefined && sample.loopEndSeconds !== undefined;
    const rates: { time: number; rate: number }[] = [{ time: when, rate }];
    let rest = canSustain ? Infinity : sample.buffer.duration;
    if (event.kind === "note") for (const change of pitchChanges) {
      if (change.time >= noteEnd) break;
      const previous = rates[rates.length - 1];
      const time = Math.max(change.time, when);
      const used = (time - previous.time) * previous.rate;
      if (used >= rest) break;
      rest -= used;
      rates.push({ time, rate: rate * 2 ** ((change.midi - event.midi) / 12) });
    }
    const lastRate = rates[rates.length - 1];
    const naturalEnd = lastRate.time + rest / lastRate.rate;
    const limit = Math.min(naturalEnd, cutoff ?? Infinity);
    if (limit <= when) return undefined;
    const release = Math.min(limit, event.kind === "hit" ? naturalEnd : noteEnd);
    const ends = Math.min(limit, release + sample.releaseSeconds);
    const fadeStart = Math.max(when, Math.min(release, ends - 0.006));
    if (sample.cutsChokeGroup !== undefined) {
      for (const voice of this.voices) {
        if (voice.chokeGroup === sample.cutsChokeGroup && voice.trackId === event.trackId && voice.started <= when) {
          this.release(voice, when, 0.027);
        }
      }
    }

    const source = this.context.createBufferSource();
    const envelope = this.context.createGain();
    source.buffer = sample.buffer;
    if (canSustain) {
      source.loop = true;
      source.loopStart = sample.loopStartSeconds!;
      source.loopEnd = sample.loopEndSeconds!;
    }
    for (const step of rates) if (step.time < ends) source.playbackRate.setValueAtTime(step.rate, step.time);
    source.connect(envelope).connect(bus.gain);
    const level = (event.velocity / 127) ** 1.1 * gainFromDb(sample.gainDb ?? 0);
    const attackEnd = Math.min(fadeStart, when + (sample.attackSeconds ?? (event.kind === "hit" ? 0.0006 : 0.002)));
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(level, attackEnd);
    envelope.gain.setValueAtTime(level, fadeStart);
    envelope.gain.linearRampToValueAtTime(0, ends);
    const voice = {
      source, envelope, started: when, ends, level, trackId: event.trackId,
      chokeGroup: sample.chokeGroup,
    };
    let simultaneous = 1;
    for (const scheduled of this.voices) {
      if (scheduled.started <= when && when < scheduled.ends) simultaneous++;
    }
    this.peakVoices = Math.max(this.peakVoices, simultaneous);
    this.voices.add(voice);
    source.onended = () => {
      this.voices.delete(voice);
      source.disconnect();
      envelope.disconnect();
    };
    source.start(when);
    source.stop(ends);
    return voice;
  }

  /**
   * Plays part of a recorded buffer (R10: the student's audio take) through the bus of `trackId`: from `offset` seconds into the
   * buffer, for `duration` seconds, at `when`. Short fades avoid clicks at the cut points. It stops with `silence()` like any voice.
   */
  playClip(trackId: string, buffer: AudioBuffer, when: number, offset: number, duration: number): void {
    const bus = this.buses.get(trackId);
    if (!bus || duration <= 0.002 || offset >= buffer.duration) return;
    const length = Math.min(duration, buffer.duration - offset);
    const ends = when + length;
    const source = this.context.createBufferSource();
    const envelope = this.context.createGain();
    source.buffer = buffer;
    source.connect(envelope).connect(bus.gain);
    const fade = Math.min(0.004, length / 4);
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(1, when + fade);
    envelope.gain.setValueAtTime(1, ends - fade);
    envelope.gain.linearRampToValueAtTime(0, ends);
    const voice: Voice = { source, envelope, started: when, ends, level: 1, trackId };
    this.voices.add(voice);
    source.onended = () => {
      this.voices.delete(voice);
      source.disconnect();
      envelope.disconnect();
    };
    source.start(when, Math.max(0, offset), length);
  }

  /** Ends a voice started by `schedule` (a key released on a MIDI keyboard while monitoring, R09). */
  releaseVoice(voice: Voice, time = this.context.currentTime): void {
    this.release(voice, time, 0.06);
  }

  private release(voice: Voice, time: number, fade: number): void {
    if (voice.ends <= time) return;
    const at = time <= voice.started ? time : Math.min(voice.ends, time + fade);
    if (at > time) {
      const gain = voice.envelope.gain;
      if (typeof gain.cancelAndHoldAtTime === "function") gain.cancelAndHoldAtTime(time);
      else {
        gain.cancelScheduledValues(time);
        gain.setValueAtTime(voice.level, time);
      }
      gain.linearRampToValueAtTime(0, at);
    }
    voice.ends = at;
    voice.source.stop(at);
  }

  silence(): void {
    for (const voice of this.voices) this.release(voice, this.context.currentTime, 0.016);
  }

  get activeVoices(): number {
    return [...this.voices].filter(voice => voice.ends > this.context.currentTime).length;
  }

  dispose(): void {
    this.silence();
    this.master.disconnect();
    this.masterMeter?.analyser.disconnect();
    this.busGain.disconnect();
    this.busPan.disconnect();
    this.busMeter?.analyser.disconnect();
    for (const { gain, pan, meter } of this.buses.values()) {
      gain.disconnect();
      pan.disconnect();
      meter?.analyser.disconnect();
    }
  }
}
