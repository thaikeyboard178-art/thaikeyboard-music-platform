import type { Arrangement } from "./arrangement";
import { sameRef, type MixerSettings, type Ref, type Style, type TickRange } from "./model";
import { Sampler, type MixLevels } from "./sampler";
import { PlaybackSchedule, secondsPerTick } from "./schedule";
import { DecodedSampleCache, loadSoundBank, requiredInstruments, type SoundBank, type SoundPackDefinition } from "./sound-bank";

const horizonSeconds = 0.14;
const pollMs = 25;
const leadSeconds = 0.045;

export type PlayerPhase = "stopped" | "loading" | "playing" | "paused";

interface Run {
  schedule: PlaybackSchedule;
  anchor: number;
  secondsPerTick: number;
  queued: number;
}

export class ArrangerPlayer {
  private context?: AudioContext;
  private bank?: { key: string; pending: Promise<SoundBank> };
  private loaded?: SoundBank;
  private sampler?: Sampler;
  private samplerStyle?: Style;
  private run?: Run;
  private timer?: ReturnType<typeof setTimeout>;
  private phase: PlayerPhase = "stopped";
  private position = 0;
  private epoch = 0;
  private error = "";
  private score?: Arrangement;
  private tempo = 84;
  private loop?: TickRange;
  private mix?: MixerSettings;
  private played = 0;
  private missed = 0;
  private timingBins = new Uint32Array(101);
  private readonly decodedCache?: DecodedSampleCache;

  constructor(
    private readonly changed: () => void,
    private readonly resolveSoundPack: (ref: Ref) => SoundPackDefinition | undefined,
    private readonly newContext = () => new AudioContext(),
    cacheBytes?: number,
  ) {
    if (cacheBytes !== undefined && Number.isFinite(cacheBytes) && cacheBytes > 0) this.decodedCache = new DecodedSampleCache(cacheBytes);
  }

  private clockTick(run: Run): number {
    return Math.max(0, (this.context!.currentTime - run.anchor) / run.secondsPerTick);
  }

  get currentTick(): number {
    return this.run ? this.run.schedule.position(this.clockTick(this.run)) : this.position;
  }

  snapshot() {
    return { phase: this.phase, tick: this.currentTick, error: this.error };
  }

  metrics() {
    const target = Math.ceil(this.played * 0.95);
    let total = 0;
    const p95LatenessMs = this.timingBins.findIndex(count => (total += count) >= target);
    return {
      ...this.loaded?.stats, scheduledEvents: this.played, missedEvents: this.missed,
      retainedCacheBytes: this.decodedCache?.retainedBytes ?? 0,
      p95LatenessMs, peakVoices: this.sampler?.peakVoices ?? 0, activeVoices: this.sampler?.activeVoices ?? 0,
    };
  }

  async play(score: Arrangement, tempo: number, mix: MixerSettings, loop?: TickRange): Promise<void> {
    if (this.phase === "playing" || this.phase === "loading") return;
    const request = ++this.epoch;
    this.score = score;
    this.tempo = tempo;
    this.loop = loop;
    this.mix = mix;
    this.error = "";
    this.phase = "loading";
    this.changed();
    try {
      if (!this.context) {
        this.context = this.newContext();
        this.context.addEventListener("statechange", this.handleContext);
      }
      const context = this.context;
      await context.resume();
      if (request !== this.epoch) return;
      const ref = score.style.soundPack;
      const pack = this.resolveSoundPack(ref);
      if (!pack || !sameRef(ref, pack)) throw new Error(`Thiếu sound pack ${ref.id}@${ref.revision} của style.`);
      const instruments = requiredInstruments(score);
      const key = JSON.stringify([ref.id, ref.revision, instruments]);
      if (this.bank?.key !== key) this.bank = { key, pending: loadSoundBank(context, pack, instruments, this.decodedCache) };
      const load = this.bank;
      const bank = await load.pending.catch(error => {
        if (this.bank === load) this.bank = undefined;
        throw error;
      });
      if (request !== this.epoch) return;
      if (context.state !== "running") throw new Error("Trình duyệt đã tạm ngưng âm thanh. Hãy bấm Phát để tiếp tục.");
      if (!this.sampler || this.samplerStyle !== score.style || this.loaded !== bank) {
        this.sampler?.dispose();
        this.sampler = new Sampler(context, bank, score.style.tracks, this.mix!);
        this.samplerStyle = score.style;
      }
      this.loaded = bank;
      this.sampler.setMix(this.mix!);
      if (this.position >= score.durationTicks) this.position = 0;
      this.startRun();
    } catch (error) {
      if (request === this.epoch) this.fail(error);
    }
  }

  private startRun(): void {
    this.cancelRun();
    const schedule = new PlaybackSchedule(this.score!, this.position, this.loop);
    this.run = { schedule, anchor: this.context!.currentTime + leadSeconds, secondsPerTick: secondsPerTick(this.tempo), queued: 0 };
    this.position = schedule.startTick;
    this.phase = "playing";
    this.pump();
    this.changed();
  }

  private pump = (): void => {
    const run = this.run;
    const context = this.context;
    if (!run || !context) return;
    if (context.state !== "running") {
      this.pause();
      return;
    }
    const now = context.currentTime;
    const elapsed = this.clockTick(run);
    if (!run.schedule.loop && elapsed >= run.schedule.firstLength) {
      this.position = run.schedule.position(elapsed);
      this.run = undefined;
      this.timer = undefined;
      this.phase = "stopped";
      this.changed();
      return;
    }
    const through = Math.max(run.queued, (now + horizonSeconds - run.anchor) / run.secondsPerTick);
    try {
      for (const occurrence of run.schedule.between(run.queued, through)) {
        const planned = run.anchor + occurrence.start * run.secondsPerTick;
        const end = run.anchor + occurrence.end * run.secondsPerTick;
        const current = context.currentTime;
        if (current - planned > 0.028 || end <= current) {
          this.missed++;
          continue;
        }
        const when = Math.max(planned, current + 0.001);
        const cutoff = occurrence.cutoff === undefined ? undefined : run.anchor + occurrence.cutoff * run.secondsPerTick;
        this.sampler!.schedule(occurrence.event, when, end, occurrence.cycle, cutoff, occurrence.pitchChanges?.map(change =>
          ({ midi: change.midi, time: run.anchor + change.tick * run.secondsPerTick })));
        this.timingBins[Math.min(100, Math.ceil((when - planned) * 1000))]++;
        this.played++;
      }
    } catch (error) {
      this.fail(error);
      return;
    }
    run.queued = through;
    this.timer = setTimeout(this.pump, pollMs);
  };

  private handleContext = (): void => {
    if (this.phase === "playing" && this.context?.state !== "running") this.pause();
  };

  private cancelRun(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.run = undefined;
    this.sampler?.silence();
  }

  private fail(error: unknown): void {
    this.position = this.currentTick;
    this.cancelRun();
    this.phase = "stopped";
    this.error = (error as Error).message;
    this.changed();
  }

  pause(): void {
    if (this.phase !== "playing" && this.phase !== "loading") return;
    this.position = this.currentTick;
    this.epoch++;
    this.cancelRun();
    this.phase = "paused";
    this.changed();
  }

  stop(): void {
    this.epoch++;
    this.cancelRun();
    this.position = 0;
    this.phase = "stopped";
    this.error = "";
    this.changed();
  }

  seek(tick: number): void {
    this.position = Math.max(0, tick);
    if (this.run) this.startRun();
    else this.changed();
  }

  setTempo(tempo: number): void {
    if (!Number.isFinite(tempo) || tempo <= 0 || tempo === this.tempo) return;
    this.position = this.currentTick;
    this.tempo = tempo;
    if (this.run) this.startRun();
  }

  setLoop(loop?: TickRange): void {
    this.position = this.currentTick;
    this.loop = loop;
    if (this.run) this.startRun();
  }

  /** Levels while playing (and for the tail after stopping); undefined before the first note or without analysers. */
  levels(): MixLevels | undefined {
    return this.sampler?.levels();
  }

  resetClipping(): void {
    this.sampler?.resetClipping();
  }

  setMix(mix: MixerSettings): void {
    this.mix = mix;
    this.sampler?.setMix(mix);
  }

  dispose(): void {
    this.epoch++;
    this.cancelRun();
    this.sampler?.dispose();
    this.sampler = undefined;
    this.samplerStyle = undefined;
    this.loaded = undefined;
    this.bank = undefined;
    this.decodedCache?.clear();
    this.context?.removeEventListener("statechange", this.handleContext);
    if (this.context && this.context.state !== "closed") void this.context.close();
  }
}
