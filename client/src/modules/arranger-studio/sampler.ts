import type { ScoreEvent } from "./arrangement";
import type { MixerSettings, StyleTrack } from "./model";
import type { SoundBank } from "./sound-bank";

interface TrackBus {
  instrumentId: string;
  gain: GainNode;
  pan: StereoPannerNode;
}

interface Voice {
  readonly source: AudioBufferSourceNode;
  readonly envelope: GainNode;
  readonly started: number;
  readonly trackId: string;
  readonly isOpenHat: boolean;
  readonly level: number;
  ends: number;
}

const neutralTrack = { gainDb: 0, pan: 0, mute: false, solo: false };
const gainFromDb = (db: number) => 10 ** (db / 20);

export class Sampler {
  private readonly master: GainNode;
  private readonly buses = new Map<string, TrackBus>();
  private readonly voices = new Set<Voice>();
  peakVoices = 0;

  constructor(private readonly context: BaseAudioContext, private readonly bank: SoundBank, tracks: readonly StyleTrack[], settings: MixerSettings) {
    this.master = context.createGain();
    this.master.connect(context.destination);
    for (const track of tracks) {
      const gain = context.createGain();
      const pan = context.createStereoPanner();
      gain.connect(pan).connect(this.master);
      this.buses.set(track.id, { gain, pan, instrumentId: track.instrumentId });
    }
    this.setMix(settings, true);
  }

  setMix(settings: MixerSettings, immediately = false): void {
    const time = this.context.currentTime;
    const apply = (param: AudioParam, value: number) => {
      param.cancelScheduledValues(time);
      if (immediately) param.setValueAtTime(value, time);
      else param.setTargetAtTime(value, time, 0.012);
    };
    const solo = [...this.buses.keys()].some(id => settings.tracks[id]?.solo && !settings.tracks[id]?.mute);
    apply(this.master.gain, gainFromDb(settings.masterGainDb));
    for (const [id, bus] of this.buses) {
      const { gainDb, pan, mute, solo: trackSolo } = settings.tracks[id] ?? neutralTrack;
      apply(bus.gain.gain, mute || (solo && !trackSolo) ? 0 : gainFromDb(gainDb));
      apply(bus.pan.pan, pan);
    }
  }

  schedule(event: ScoreEvent, when: number, noteEnd: number, cycle: number, cutoff?: number): void {
    const bus = this.buses.get(event.trackId);
    if (!bus) throw new Error(`Không tìm thấy track âm thanh ${event.trackId}.`);
    const { sample, rate } = this.bank.select(bus.instrumentId, event, cycle);
    const naturalEnd = when + sample.buffer.duration / rate;
    const limit = Math.min(naturalEnd, cutoff ?? Infinity);
    if (limit <= when) return;
    const releaseTime = bus.instrumentId === "acoustic-grand" ? 0.14 : 0.085;
    const release = Math.min(limit, event.kind === "hit" ? naturalEnd : noteEnd);
    const ends = Math.min(limit, release + releaseTime);
    const fadeStart = Math.max(when, Math.min(release, ends - 0.006));
    if (event.kind === "hit" && event.hit === "hi-hat-closed") {
      for (const voice of this.voices) {
        if (voice.isOpenHat && voice.trackId === event.trackId && voice.started <= when) this.release(voice, when, 0.027);
      }
    }

    const source = this.context.createBufferSource();
    const envelope = this.context.createGain();
    source.buffer = sample.buffer;
    source.playbackRate.setValueAtTime(rate, when);
    source.connect(envelope).connect(bus.gain);
    const level = (event.velocity / 127) ** 1.1;
    const attackEnd = Math.min(fadeStart, when + (event.kind === "hit" ? 0.0006 : 0.002));
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(level, attackEnd);
    envelope.gain.setValueAtTime(level, fadeStart);
    envelope.gain.linearRampToValueAtTime(0, ends);
    const voice = {
      source, envelope, started: when, ends, level, trackId: event.trackId,
      isOpenHat: event.kind === "hit" && event.hit === "hi-hat-open",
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
    for (const { gain, pan } of this.buses.values()) {
      gain.disconnect();
      pan.disconnect();
    }
  }
}
