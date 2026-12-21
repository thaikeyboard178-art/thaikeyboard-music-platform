import type { Arrangement } from "./arrangement";
import { clicksBetween, noClicks, pulseTicks, type ClickOptions } from "./click";
import { sameRef, type MixerSettings, type Ref, type Style, type TickRange } from "./model";
import { Sampler, type MixLevels, type Voice } from "./sampler";
import { clipPieces, PlaybackSchedule, secondsPerTick } from "./schedule";
import { DecodedSampleCache, loadSoundBank, requiredInstruments, type SoundBank, type SoundPackDefinition } from "./sound-bank";

const horizonSeconds = 0.14;
const pollMs = 25;
const leadSeconds = 0.045;
/** A recorded note this close before the first beat belongs to the first beat (R09). */
const earlyGraceSeconds = 0.15;
/** A monitored key held longer than this stops by itself. */
const monitorMaxSeconds = 30;

export type PlayerPhase = "stopped" | "loading" | "playing" | "paused";

export interface PlayerSnapshot {
  readonly phase: PlayerPhase;
  readonly tick: number;
  readonly error: string;
  /** True while the count-in clicks before the music (R07). */
  readonly countingIn?: boolean;
}

/** A recorded buffer that plays with the song (R10): song ticks [startTick, endTick) through the bus of `trackId`. */
export interface PlayerClip {
  readonly trackId: string;
  readonly buffer: AudioBuffer;
  readonly startTick: number;
  readonly endTick: number;
}

interface Run {
  schedule: PlaybackSchedule;
  anchor: number;
  secondsPerTick: number;
  queued: number;
  /** Seconds of count-in before `anchor` (0 without count-in). */
  countIn: number;
}

/**
 * R20N (owner 21/12): Play after Pause counts in exactly like Play from a stop, in Simple AND Studio Mode, following the Count-in setting:
 * with Count-in Off (0 bars) the song resumes at once. Only a swap of the score under running music (fromPlay false) never counts in.
 */
export function countInSeconds(fromPlay: boolean, bars: number, barTicks: number, tickSeconds: number): number {
  return fromPlay && bars > 0 ? bars * barTicks * tickSeconds : 0;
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
  private click: ClickOptions = noClicks;
  private readonly clickVoices = new Set<AudioScheduledSourceNode>();
  private readonly decodedCache?: DecodedSampleCache;
  private clips: readonly PlayerClip[] = [];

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

  snapshot(): PlayerSnapshot {
    const run = this.run;
    const countingIn = !!run && run.countIn > 0 && !!this.context && this.context.currentTime < run.anchor;
    return { phase: this.phase, tick: this.currentTick, error: this.error, countingIn };
  }

  /** Metronome and count-in (R07). Off by default, so every earlier screen plays exactly as before. */
  setClick(click: ClickOptions): void {
    this.click = click;
    if (!click.metronome) this.silenceClicks(true);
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

  /** `countIn` false: no count-in even when it is on (R07 uses it to swap in an edited score without stopping the music). */
  async play(score: Arrangement, tempo: number, mix: MixerSettings, loop?: TickRange, countIn = true): Promise<void> {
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
      const context = this.ensureContext();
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
      this.startRun(countIn);
    } catch (error) {
      if (request === this.epoch) this.fail(error);
    }
  }

  private ensureContext(): AudioContext {
    if (!this.context || this.context.state === "closed") {
      this.context = this.newContext();
      this.context.addEventListener("statechange", this.handleContext);
    }
    return this.context;
  }

  /**
   * Loads the sounds of `score` and builds its sampler WITHOUT starting the music, so a MIDI key can be heard at once (R18: an armed
   * MIDI track sounds as you play it, before Record). It does nothing while the music plays and never reports an error: Play does.
   */
  async prepare(score: Arrangement, tempo: number, mix: MixerSettings): Promise<void> {
    if (this.phase === "playing" || this.phase === "loading") return;
    const request = this.epoch;
    try {
      const context = this.ensureContext();
      await context.resume();
      const ref = score.style.soundPack;
      const pack = this.resolveSoundPack(ref);
      if (!pack || !sameRef(ref, pack) || context.state !== "running") return;
      const instruments = requiredInstruments(score);
      const key = JSON.stringify([ref.id, ref.revision, instruments]);
      if (this.bank?.key !== key) this.bank = { key, pending: loadSoundBank(context, pack, instruments, this.decodedCache) };
      const load = this.bank;
      const bank = await load.pending.catch(() => undefined);
      if (!bank || request !== this.epoch || (this.phase as string) === "playing" || (this.phase as string) === "loading") return;
      this.score = score;
      this.tempo = tempo;
      this.mix = mix;
      if (!this.sampler || this.samplerStyle !== score.style || this.loaded !== bank) {
        this.sampler?.dispose();
        this.sampler = new Sampler(context, bank, score.style.tracks, mix);
        this.samplerStyle = score.style;
      }
      this.loaded = bank;
      this.sampler.setMix(mix);
    } catch {
      // Play reports real errors; preparing is only a convenience.
    }
  }

  /** The audio context of this player, running (R10 records the microphone in it, on the music's own clock). */
  async audioContext(): Promise<AudioContext> {
    const context = this.ensureContext();
    await context.resume();
    return context;
  }

  /** The current run: song tick `fromTick` plays at context time `anchor`. Undefined when nothing plays. */
  runTiming(): { readonly anchor: number; readonly secondsPerTick: number; readonly fromTick: number; readonly loop: boolean } | undefined {
    const run = this.run;
    return run ? { anchor: run.anchor, secondsPerTick: run.secondsPerTick, fromTick: run.schedule.startTick, loop: !!run.schedule.loop } : undefined;
  }

  /** The audio clock now (seconds), or undefined before the first playback. */
  contextTime(): number | undefined {
    return this.context?.currentTime;
  }

  /** How far the speakers are behind the context clock now (seconds). */
  outputLatencySeconds(): number {
    const context = this.context;
    if (!context) return 0;
    return Math.max(0, Math.min(1, context.currentTime - this.heardContextTime(context, performance.now())));
  }

  /** The recorded clip that plays with the song (R10), or none. Takes effect at once while playing. */
  setClip(clip: PlayerClip | undefined): void {
    this.setClips(clip ? [clip] : []);
  }

  /** Every recorded clip that plays with the song (R18): several clips per track, several tracks. Takes effect at once while playing. */
  setClips(clips: readonly PlayerClip[]): void {
    if (clips.length === this.clips.length && clips.every((clip, index) => clip === this.clips[index])) return;
    this.clips = clips;
    if (this.run) {
      this.position = this.currentTick;
      this.startRun();
    }
  }

  private startRun(fromPlay = false): void {
    this.cancelRun();
    const schedule = new PlaybackSchedule(this.score!, this.position, this.loop);
    const tickSeconds = secondsPerTick(this.tempo);
    const countIn = countInSeconds(fromPlay, this.click.countInBars, this.score!.barTicks, tickSeconds);
    this.run = { schedule, anchor: this.context!.currentTime + leadSeconds + countIn, secondsPerTick: tickSeconds, queued: 0, countIn };
    this.position = schedule.startTick;
    if (countIn > 0) {
      const pulse = this.pulse();
      const beats = Math.round(this.click.countInBars * this.score!.barTicks / pulse);
      const barPulses = Math.round(this.score!.barTicks / pulse);
      for (let beat = 0; beat < beats; beat++) this.playClick(this.run.anchor - countIn + beat * pulse * tickSeconds, beat % barPulses === 0);
    }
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
      for (const clip of this.clips) {
        if (!this.score?.style.tracks.some(track => track.id === clip.trackId)) continue;
        for (const piece of clipPieces(run.schedule, clip.startTick, clip.endTick, run.queued, through)) {
          const planned = run.anchor + piece.elapsed * run.secondsPerTick;
          const when = Math.max(planned, context.currentTime + 0.001);
          const late = when - planned;
          this.sampler!.playClip(clip.trackId, clip.buffer, when, piece.offsetTicks * run.secondsPerTick + late, piece.lengthTicks * run.secondsPerTick - late);
        }
      }
      if (this.click.metronome) {
        for (const click of clicksBetween(run.schedule, run.queued, through, this.pulse(), this.score!.barTicks)) {
          const at = run.anchor + click.elapsed * run.secondsPerTick;
          if (at >= context.currentTime - 0.005) this.playClick(Math.max(at, context.currentTime + 0.001), click.accent);
        }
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
    this.silenceClicks(false);
  }

  private pulse(): number {
    const score = this.score!;
    return pulseTicks(score.style.meter, score.beatTicks);
  }

  /** A short synthesized click straight to the output: it is a guide for the student, not part of the mix or of an export. */
  private playClick(when: number, accent: boolean): void {
    const context = this.context;
    if (!context) return;
    const tone = context.createOscillator();
    const level = context.createGain();
    tone.frequency.value = accent ? 1760 : 1175;
    level.gain.setValueAtTime(0.0001, when);
    level.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, when + 0.002);
    level.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    tone.connect(level).connect(context.destination);
    tone.start(when);
    tone.stop(when + 0.06);
    this.clickVoices.add(tone);
    tone.onended = () => {
      this.clickVoices.delete(tone);
      level.disconnect();
    };
  }

  /** Stops clicks not yet heard. `futureOnly` keeps a click already sounding (turning the metronome off mid-beat). */
  private silenceClicks(futureOnly: boolean): void {
    const now = this.context?.currentTime ?? 0;
    for (const voice of this.clickVoices) {
      try {
        voice.stop(futureOnly ? Math.max(now, now + 0.001) : 0);
      } catch {
        // already stopped
      }
      if (!futureOnly) this.clickVoices.delete(voice);
    }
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

  /**
   * The song position the student HEARD at a `performance.now()` time in ms (a MIDI message's time stamp, R09). The audio output
   * is behind the context clock by the output latency, so a key pressed with the beat the student hears lands on that beat.
   * Undefined when nothing plays, during the count-in, and after the end of a run without loop. A note a few ms before the
   * first beat is put on the first beat.
   */
  tickAtPerformanceTime(performanceMs: number): number | undefined {
    const run = this.run;
    const context = this.context;
    if (!run || !context || this.phase !== "playing") return undefined;
    const heard = this.heardContextTime(context, performanceMs);
    const elapsed = (heard - run.anchor) / run.secondsPerTick;
    if (elapsed < -earlyGraceSeconds / run.secondsPerTick) return undefined;
    const clamped = Math.max(0, elapsed);
    if (!run.schedule.loop && clamped >= run.schedule.firstLength) return undefined;
    return run.schedule.position(clamped);
  }

  /** The context time whose sound reaches the speakers at `performanceMs`. */
  private heardContextTime(context: AudioContext, performanceMs: number): number {
    const stamp = typeof context.getOutputTimestamp === "function" ? context.getOutputTimestamp() : undefined;
    if (stamp && stamp.contextTime !== undefined && stamp.performanceTime !== undefined && stamp.performanceTime > 0) {
      return stamp.contextTime + (performanceMs - stamp.performanceTime) / 1000;
    }
    const latency = (context.outputLatency || 0) + (context.baseLatency || 0);
    return context.currentTime - latency + (performanceMs - performance.now()) / 1000;
  }

  /**
   * Sounds a key pressed on a MIDI keyboard now, through the bus of `trackId`, so the student hears what they play (R09).
   * Returns a handle for `monitorRelease`; undefined when the sounds are not loaded yet. Monitoring is never recorded by itself.
   */
  monitor(trackId: string, key: number, velocity: number): Voice | undefined {
    const context = this.context;
    const sampler = this.sampler;
    if (!context || !sampler || context.state !== "running" || !this.score?.style.tracks.some(track => track.id === trackId)) return undefined;
    const when = context.currentTime + 0.003;
    try {
      return sampler.schedule({ id: -1, trackId, sectionId: "", startTick: 0, endTick: 1, velocity: Math.max(1, Math.min(127, velocity)), kind: "note", midi: key, chordSymbol: "" },
        when, when + monitorMaxSeconds, 0);
    } catch {
      return undefined;
    }
  }

  monitorRelease(voice: Voice | undefined): void {
    if (voice && this.context) this.sampler?.releaseVoice(voice, this.context.currentTime);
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
