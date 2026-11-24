import type { XPResult } from "@shared/scoring/v1.js";
import type { TapAttemptResult } from "@/modules/rhythm-training/exercises/tapCompletion";
import type { TapRhythmExercise } from "@/modules/rhythm-training/exercises/tapRhythm";
import type { TapUiConfiguration } from "@/modules/rhythm-training/ui/TapTrainingController";

export type TapTicket = {
  id: string;
  owner: string;
  exercise: TapRhythmExercise;
};
export type VerifiedTap = {
  result: XPResult & { completed: boolean };
  cumulativeXP: number;
};
type Round = {
  roundNumber: number;
  skipped: boolean;
  taps: { sequence: number; offsetMs: number }[];
};
export type TapSubmission = {
  ticket: TapTicket;
  countInBars: number;
  rounds: Round[] | null;
};

async function post<T>(action: string, owner: string, values: object) {
  const response = await fetch("/api/scored/tap/" + action, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Member-Account": owner },
    body: JSON.stringify(values),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw Error(data?.error ?? "Chưa thể xác minh phiên Tap Rhythm.");
  return data as T;
}

export async function issueTap(
  owner: string,
  configuration: TapUiConfiguration,
  avoid?: string
): Promise<TapTicket> {
  const { track, section, meter, bars, focus, pulseBpm } = configuration;
  const id = crypto.randomUUID();
  const data = await post<{ id: string; exercise: TapRhythmExercise; countInBars: number }>(
    "issue",
    owner,
    {
      id,
      configuration: {
        track,
        section,
        bars,
        focus,
        pulseBpm,
        meter: { numerator: meter?.numerator, denominator: meter?.denominator },
      },
      avoid: avoid ?? null,
    }
  );
  if (data?.id !== id || data.countInBars !== configuration.countInBars ||
      data.exercise.track !== track || data.exercise.section !== section ||
      data.exercise.pattern.meter.numerator !== meter?.numerator ||
      data.exercise.pattern.meter.denominator !== meter?.denominator ||
      data.exercise.pattern.measures.length !== bars || data.exercise.pattern.tempo.pulseBpm !== pulseBpm)
    throw Error("Cấu hình trên phiếu thi khác với cấu hình đã chọn.");
  return { ...data, owner };
}

export async function armTap(ticket: TapTicket, countInBars: number) {
  const confirmation = await post<{ id: string; active: boolean }>("arm", ticket.owner, {
    id: ticket.id,
    exerciseId: ticket.exercise.id,
    countInBars,
  });
  if (confirmation?.id !== ticket.id || !confirmation.active) throw Error("Máy chủ chưa xác nhận phiếu thi.");
}

export function tapSubmission(
  ticket: TapTicket,
  countInBars: number,
  receipt: TapAttemptResult | null
): TapSubmission {
  const rounds =
    receipt?.status === "completed" && receipt.reason === null && receipt.rounds
      ? receipt.rounds.map(round => ({
          roundNumber: round.roundNumber,
          skipped: round.status === "skipped",
          taps: round.taps.map(({ offsetMs, sequence }) => ({
            offsetMs,
            sequence,
          })),
        }))
      : null;
  return { ticket, countInBars, rounds };
}

export async function finalizeTap(
  { ticket, rounds }: TapSubmission,
  armed: Promise<unknown> | null
) {
  if (armed) await armed;
  // Retrying a lost finish response submits the existing receipt for the same ticket.
  const result = await post<VerifiedTap>("finish", ticket.owner, {
    id: ticket.id,
    exerciseId: ticket.exercise.id,
    rounds,
  });
  window.dispatchEvent(new Event("member-session-saved"));
  return result;
}
