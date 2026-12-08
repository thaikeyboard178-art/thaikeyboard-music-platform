import type { TapAttemptResult } from "../exercises/tapCompletion";
import type { OutputClockSample } from "./tapClock";
import type { TapCollectionSnapshot, TapRoundSnapshot } from "./tapEngine";
import type { CapturedTap, TouchStartObservation } from "./tapInput";

type DebugTap = Readonly<{
  source: "keyboard" | "touch" | "mouse" | "pointer";
  eventType: "keydown" | "pointerdown";
  pointerType?: CapturedTap["pointerType"];
  sequence: number;
  eventTimestamp: number;
  eventPerformanceMs: number;
  handlerPerformanceMs: number;
  processingDelayMs: number;
  tapAudioSeconds: number;
  recordedOffsetMs: number | null;
  round: number | null;
  outputClock: OutputClockSample;
}>;

const traceLimit = 1024;

function distribution(values: number[]) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return {
    count: values.length,
    median:
      values.length % 2
        ? values[middle]
        : (values[middle - 1] + values[middle]) / 2,
    p95: values[Math.ceil(values.length * 0.95) - 1],
  };
}

/** Opt-in, in-memory diagnostics for the most recent attempt. No network writes. */
export class TapTimingTrace {
  private session: {
    mode: TapAttemptResult["mode"];
    sessionStartPerformanceMs: number;
    bpm: number;
    countInBars: number;
  } | null = null;
  private snapshot: TapCollectionSnapshot | null = null;
  private audio: {
    baseLatencySeconds: number | null;
    outputLatencySeconds: number | null;
  } | null = null;
  private taps: DebugTap[] = [];
  private touchStarts: TouchStartObservation[] = [];
  private result: TapAttemptResult | null = null;
  private overflow = 0;

  begin(
    mode: TapAttemptResult["mode"],
    sessionStartPerformanceMs: number,
    bpm: number,
    countInBars: number
  ): void {
    this.session = { mode, sessionStartPerformanceMs, bpm, countInBars };
    this.snapshot = null;
    this.audio = null;
    this.taps = [];
    this.touchStarts = [];
    this.result = null;
    this.overflow = 0;
  }

  readonly observeTouchStart = (observation: TouchStartObservation): void => {
    if (!this.session || this.result) return;
    if (this.touchStarts.length === traceLimit) {
      this.overflow++;
      return;
    }
    this.touchStarts.push(observation);
  };

  schedule(snapshot: TapCollectionSnapshot, context: AudioContext): void {
    this.snapshot = snapshot;
    this.audio = {
      baseLatencySeconds: context.baseLatency ?? null,
      outputLatencySeconds: context.outputLatency ?? null,
    };
  }

  capture(
    tap: CapturedTap,
    tapAudioSeconds: number,
    outputClock: OutputClockSample,
    round: TapRoundSnapshot | null
  ): void {
    if (!this.session || this.result) return;
    if (this.taps.length === traceLimit) {
      this.overflow++;
      return;
    }
    this.taps.push({
      source:
        tap.source === "space"
          ? "keyboard"
          : tap.pointerType === "touch" || tap.pointerType === "mouse"
            ? tap.pointerType
            : "pointer",
      eventType: tap.source === "space" ? "keydown" : "pointerdown",
      pointerType: tap.pointerType,
      sequence: tap.sequence,
      eventTimestamp: tap.rawTimestamp,
      eventPerformanceMs: tap.performanceMs,
      handlerPerformanceMs: tap.arrivalMs,
      processingDelayMs: tap.arrivalMs - tap.performanceMs,
      outputClock,
      tapAudioSeconds,
      recordedOffsetMs: round
        ? 1000 * (tapAudioSeconds - round.anchorAudioTime)
        : null,
      round: round?.roundNumber ?? null,
    });
  }

  finish(result: TapAttemptResult): void {
    this.result = result;
  }

  report() {
    const notesBySequence = new Map(
      (this.result?.rounds ?? []).flatMap(round =>
        round.noteResults.flatMap(note =>
          note.tapSequence === null ? [] : [[note.tapSequence, note] as const]
        )
      )
    );
    const taps = this.taps.map(tap => {
      const note = notesBySequence.get(tap.sequence);
      const beat =
        tap.round && note
          ? this.snapshot?.rounds[tap.round - 1].expectedOnsets[
              note.targetIndex
            ]
          : undefined;
      const toPerformance = (audioSeconds: number) =>
        tap.outputClock.performanceTime +
        1000 * (audioSeconds - tap.outputClock.contextTime);
      return {
        ...tap,
        countInStartPerformanceMs: this.snapshot
          ? toPerformance(this.snapshot.countInStartAudioTime)
          : null,
        exerciseStartPerformanceMs: this.snapshot
          ? toPerformance(this.snapshot.exerciseStartAudioTime)
          : null,
        expectedBeatPerformanceMs: beat ? toPerformance(beat.audioTime) : null,
        timingOffsetMs: note?.errorMs ?? null,
        result:
          note?.matchStatus === "matched"
            ? "Perfect"
            : note?.matchStatus === "early"
              ? "Early"
              : note?.matchStatus === "late"
                ? "Late"
                : tap.round === null
                  ? "Outside collection"
                  : this.result?.status === "completed"
                    ? "Extra or skipped"
                    : "Ungraded",
      };
    });
    const sources = [...new Set(taps.map(tap => tap.source))];
    return {
      session: this.session,
      status: this.result?.status ?? null,
      reason: this.result?.reason ?? null,
      accuracyPercent: this.result?.accuracyPercent ?? null,
      audio: this.audio,
      overflow: this.overflow,
      touchStarts: this.touchStarts,
      taps,
      bySource: Object.fromEntries(
        sources.map(source => {
          const rows = taps.filter(tap => tap.source === source);
          return [
            source,
            {
              captured: rows.length,
              recorded: rows.filter(tap => tap.round !== null).length,
              processingDelayMs: distribution(
                rows.map(tap => tap.processingDelayMs)
              ),
              timingOffsetMs: distribution(
                rows.flatMap(tap =>
                  tap.timingOffsetMs === null ? [] : [tap.timingOffsetMs]
                )
              ),
            },
          ];
        })
      ),
    };
  }

  download(): void {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(this.report(), null, 2)], {
        type: "application/json",
      })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "tap-rhythm-timing.json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
