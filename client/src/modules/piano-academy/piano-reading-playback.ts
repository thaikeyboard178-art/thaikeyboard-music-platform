import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { PlayerKeyboardReleases } from "./keyboard";
import { PianoAudio } from "./piano-audio";
import { readingPitches, type ReadingNote } from "./piano-reading-scores";

type Run = { timer?: ReturnType<typeof setTimeout> };
export type ReadingPlaybackKind = "score" | "audition";

export function usePianoReadingPlayback(active: boolean, volume: number) {
  const [piano] = useState(() => new PianoAudio());
  const [kind, setKind] = useState<ReadingPlaybackKind | null>(null);
  const [note, setNote] = useState<ReadingNote | null>(null);
  const [error, setError] = useState(false);
  const runRef = useRef<Run | null>(null);
  const releases = useContext(PlayerKeyboardReleases);

  const stop = useCallback(() => {
    clearTimeout(runRef.current?.timer);
    runRef.current = null;
    piano.silence();
    setKind(null);
    setNote(null);
  }, [piano]);

  useLayoutEffect(() => piano.setVolume(volume), [piano, volume]);
  useLayoutEffect(() => {
    releases?.add(stop);
    return () => {
      releases?.delete(stop);
      clearTimeout(runRef.current?.timer);
      runRef.current = null;
      piano.dispose();
    };
  }, [piano, releases, stop]);
  useLayoutEffect(() => {
    if (!active) stop();
  }, [active, stop]);
  useEffect(() => {
    const conceal = () => {
      if (document.hidden) stop();
    };
    window.addEventListener("blur", stop);
    window.addEventListener("pagehide", stop);
    document.addEventListener("visibilitychange", conceal);
    return () => {
      window.removeEventListener("blur", stop);
      window.removeEventListener("pagehide", stop);
      document.removeEventListener("visibilitychange", conceal);
    };
  }, [stop]);

  async function play(
    nextKind: ReadingPlaybackKind,
    notes: readonly ReadingNote[],
    bpm: number,
    onEnd?: () => void
  ) {
    if (!active || document.hidden || !notes.length) return;
    stop();
    const run: Run = {};
    runRef.current = run;
    setKind(nextKind);
    setError(false);
    const beatMs = 60000 / bpm;
    try {
      if (nextKind === "score") {
        const pitches = new Set(
          notes.map(item => readingPitches[item.pitch].midi)
        );
        // As in the five-note practice, release before decoding so warming
        // the existing cache cannot trigger notes before the first downbeat.
        await Promise.all(
          [...pitches].map(midi => {
            const pending = piano.press(midi, () => {});
            piano.release(midi);
            return pending;
          })
        );
      }
      let deadline = performance.now();
      async function advance(index: number) {
        if (runRef.current !== run) return;
        piano.silence();
        const current = notes[index];
        if (!current) {
          stop();
          onEnd?.();
          return;
        }
        const result = await piano.press(
          readingPitches[current.pitch].midi,
          () => {}
        );
        if (runRef.current !== run) return;
        if (result !== "playing") throw new Error("Piano note did not start");
        setNote(current);
        // Keep a deadline across notes and give delayed onsets their full
        // duration after an audio unlock or a long main-thread stall.
        const now = performance.now();
        deadline = Math.max(deadline, now - 12) + current.beats * beatMs;
        run.timer = setTimeout(
          () => {
            void advance(index + 1).catch(fail);
          },
          Math.max(0, deadline - now)
        );
      }
      function fail() {
        if (runRef.current !== run) return;
        stop();
        setError(true);
      }
      await advance(0);
    } catch {
      if (runRef.current !== run) return;
      stop();
      setError(true);
    }
  }

  return { kind, note, error, play, stop };
}
