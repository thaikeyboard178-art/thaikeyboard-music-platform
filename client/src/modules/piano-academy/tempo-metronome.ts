import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { metronomeMeters, type MetronomeMeter } from "./metronome-meters";
import { setAudioGain } from "./player-volume";

const LOOK_AHEAD = 0.1;
const MIN_LEAD = 0.025;
const POLL_MS = 20;
const CLICK_LENGTH = 0.038;
const CLICK_GAIN = 0.26;
const audioError =
  "Chưa phát được metronome. Hãy kiểm tra âm thanh và thử lại.";

type Options = {
  active: boolean;
  bpm: number;
  volume: number;
  meter?: MetronomeMeter;
  beats?: number;
  onBeat?: (index: number) => void;
  onEnd?: () => void;
  onStop?: () => void;
};

type Audio = { context: AudioContext; master: GainNode };
type Pulse = {
  index: number;
  at: number;
  cancel: () => void;
};
type Run = {
  stop: () => void;
  audio?: Audio;
  length: number;
  bpm: number;
  meter?: MetronomeMeter;
  nextIndex: number;
  nextAt: number;
  lastAudible?: Pulse;
  pending: Pulse[];
  voices: Set<() => void>;
  interval?: number;
};

export function createMetronomeTransport() {
  let audio: Audio | undefined;
  let owner: Run | undefined;

  return {
    claim(run: Run, volume: number) {
      // A handoff also cancels a start still waiting for audio unlock.
      owner?.stop();
      owner = run;
      if (audio) {
        setAudioGain(
          audio.master.gain,
          volume * CLICK_GAIN,
          audio.context.currentTime
        );
      } else {
        const context = new AudioContext({ latencyHint: "interactive" });
        const master = context.createGain();
        master.gain.value = volume * CLICK_GAIN;
        master.connect(context.destination);
        audio = { context, master };
      }
      return audio;
    },
    release(run: Run) {
      if (owner === run) owner = undefined;
    },
    setVolume(run: Run, volume: number) {
      if (owner === run && audio)
        setAudioGain(
          audio.master.gain,
          volume * CLICK_GAIN,
          audio.context.currentTime
        );
    },
    stop() {
      owner?.stop();
    },
    dispose() {
      owner?.stop();
      const engine = audio;
      audio = undefined;
      if (engine) void engine.context.close().catch(() => {});
    },
  };
}

export const MetronomeTransportContext = createContext<ReturnType<
  typeof createMetronomeTransport
> | null>(null);

function audibleTime(context: AudioContext) {
  // When available, follow the output clock instead of lighting a count as
  // soon as it enters the scheduling window (or is rendered ahead of output).
  const timestamp = context.getOutputTimestamp?.();
  return timestamp?.performanceTime && timestamp.contextTime !== undefined
    ? Math.min(
        context.currentTime,
        timestamp.contextTime +
          Math.max(0, (performance.now() - timestamp.performanceTime) / 1000)
      )
    : context.currentTime;
}

function scheduleClick(
  { context, master }: Audio,
  run: Run,
  at: number,
  index: number
) {
  const source = context.createOscillator();
  const envelope = context.createGain();
  const downbeat =
    run.meter !== undefined &&
    index % metronomeMeters[run.meter].beatsPerBar === 0;
  source.type = "triangle";
  source.frequency.value = downbeat ? 1680 : 1250;
  envelope.gain.setValueAtTime(downbeat ? 1 : 0.7, at);
  envelope.gain.exponentialRampToValueAtTime(0.001, at + CLICK_LENGTH);
  source.connect(envelope).connect(master);

  function disconnect() {
    run.voices.delete(cancel);
    source.disconnect();
    envelope.disconnect();
  }

  function cancel() {
    source.onended = null;
    // Disconnect synchronously even if an audio interruption froze the clock.
    disconnect();
    source.stop(context.currentTime);
  }

  source.onended = disconnect;
  source.start(at);
  source.stop(at + CLICK_LENGTH);
  run.voices.add(cancel);
  return cancel;
}

function clearRun(run: Run) {
  if (run.interval !== undefined) window.clearInterval(run.interval);
  for (const cancel of run.voices) cancel();
  run.pending.length = 0;
}

function rescheduleAtTempo(run: Run, now: number, bpm: number) {
  const firstFuture = run.pending.find(pulse => pulse.at > now + 0.003);
  const lastRendered =
    run.pending.filter(pulse => pulse.at <= now + 0.003).at(-1) ??
    run.lastAudible;
  run.bpm = bpm;
  if (!lastRendered) {
    // The first click has no previous interval. Keep its onset and change
    // the gap from that click onward.
    if (firstFuture) run.nextAt = firstFuture.at + 60 / bpm;
    return;
  }
  if (firstFuture) {
    run.nextIndex = firstFuture.index;
    run.pending = run.pending.filter(pulse => {
      if (pulse.at < firstFuture.at) return true;
      pulse.cancel();
      return false;
    });
  }
  run.nextAt = Math.max(lastRendered.at + 60 / bpm, now + MIN_LEAD);
}

export function useTempoMetronome(options: Options) {
  const latest = useRef(options);
  const shared = useContext(MetronomeTransportContext);
  const local = useRef<ReturnType<typeof createMetronomeTransport> | null>(
    null
  );
  const transport = shared ?? (local.current ??= createMetronomeTransport());
  const currentRun = useRef<Run | null>(null);
  const [playing, setPlaying] = useState(false);
  const [beat, setBeat] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    const run = currentRun.current;
    if (!run) return;
    currentRun.current = null;
    clearRun(run);
    transport.release(run);
    latest.current.onStop?.();
    setPlaying(false);
    setBeat(null);
  }, [transport]);

  const tick = useCallback(
    (run: Run) => {
      const engine = run.audio;
      if (!engine || currentRun.current !== run) return;
      if (!latest.current.active || document.hidden) {
        stop();
        return;
      }
      const { context } = engine;
      // Drive both the visuals and audio from one transport, with the
      // visualization delayed until each scheduled click reaches output.
      const heard = audibleTime(context);
      while (run.pending.length && run.pending[0].at <= heard) {
        const pulse = run.pending.shift()!;
        run.lastAudible = pulse;
        setBeat(pulse.index);
        latest.current.onBeat?.(pulse.index);
        if (currentRun.current !== run) return;
      }

      if (run.nextIndex >= run.length) {
        if (!run.pending.length && heard >= run.nextAt) {
          stop();
          latest.current.onEnd?.();
        }
        return;
      }

      const now = context.currentTime;
      if (run.nextAt <= now + LOOK_AHEAD) {
        // If the UI thread stalled longer than our lookahead, recover with a
        // fresh onset rather than releasing several overdue clicks at once.
        const at = Math.max(run.nextAt, now + 0.005);
        const index = run.nextIndex++;
        run.pending.push({
          at,
          index,
          cancel: scheduleClick(engine, run, at, index),
        });
        run.nextAt = at + 60 / run.bpm;
      }
    },
    [stop]
  );

  const start = useCallback(
    async (prepare?: () => Promise<unknown>) => {
      const { active, bpm, volume, beats, meter } = latest.current;
      if (!active || document.hidden || currentRun.current) return;
      const run: Run = {
        stop,
        length: beats ?? Infinity,
        bpm,
        meter,
        nextIndex: 0,
        nextAt: 0,
        pending: [],
        voices: new Set(),
      };
      currentRun.current = run;
      setError(null);
      setPlaying(true);
      try {
        run.audio = transport.claim(run, volume);
        const { context } = run.audio;
        // Unlock both instruments in the user gesture; let samples finish
        // decoding before scheduling the first beat.
        const unlock =
          context.state === "running" ? undefined : context.resume();
        await Promise.all([unlock, prepare?.()]);
        if (currentRun.current !== run) return;
        run.nextAt = context.currentTime + MIN_LEAD;
        const advance = () => {
          try {
            tick(run);
          } catch {
            stop();
            setError(audioError);
          }
        };
        run.interval = window.setInterval(advance, POLL_MS);
        advance();
      } catch {
        if (currentRun.current !== run) return;
        stop();
        setError(audioError);
      }
    },
    [stop, tick, transport]
  );

  useLayoutEffect(() => {
    latest.current = options;
    if (!options.active) {
      stop();
      return;
    }
    const run = currentRun.current;
    if (run && run.meter !== options.meter) {
      // Restart on the new downbeat after disconnecting every pending click.
      stop();
      void start();
      return;
    }
    if (run?.audio && run.bpm !== options.bpm) {
      if (run.interval === undefined) run.bpm = options.bpm;
      else rescheduleAtTempo(run, run.audio.context.currentTime, options.bpm);
    }
  }, [options, start, stop]);

  useLayoutEffect(() => {
    if (currentRun.current)
      transport.setVolume(currentRun.current, options.volume);
  }, [options.volume, transport]);

  useLayoutEffect(() => {
    return () => {
      const run = currentRun.current;
      if (run) {
        currentRun.current = null;
        clearRun(run);
        transport.release(run);
      }
      if (!shared) transport.dispose();
    };
  }, [shared, transport]);

  useEffect(() => {
    function onVisibility() {
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", stop);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", stop);
    };
  }, [stop]);

  return { playing, beat, error, start, stop };
}
