import React from "react";
import type { PracticeRecord } from "./savePractice";

function text(value: unknown) {
  return typeof value === "number" || typeof value === "string"
    ? String(value)
    : "—";
}
export function PracticeDetail({ session }: { session: PracticeRecord }) {
  const d = session.details as Record<string, unknown>;
  if (session.mode.startsWith("tap-")) {
    const rounds = Array.isArray(d.rounds) ? d.rounds : [];
    return (
      <>
        <p>
          Số vòng đã chơi {text(d.roundsPlayed)}/2 · Onset bỏ sót{" "}
          {text(d.missedTargetCount)}/{text(d.playedTargetCount)}
        </p>
        {rounds.map((r, i) => (
          <p key={i}>
            Round {i + 1} ·{" "}
            {r.accuracy == null ? "Chưa chơi" : text(r.accuracy) + "%"}
          </p>
        ))}
        <p>
          Điểm tham chiếu {text(d.scoreOutOfTen)}/10 · Sớm{" "}
          {text(d.earlyTapCount)} · Muộn {text(d.lateTapCount)} · Chạm thừa{" "}
          {text(d.extraTapCount)}
        </p>
      </>
    );
  }
  const answers = Array.isArray(d.answers)
    ? d.answers
    : Array.isArray(d.recentAnswers)
      ? d.recentAnswers
      : [];
  if (!answers.length) return null;
  return (
    <details>
      <summary>{answers.length} câu có chi tiết</summary>
      <ol>
        {answers.map((r, i) => (
          <li key={i}>
            <strong>{text(r.prompt ?? r.example ?? r.note ?? r.answer)}</strong>
            <span>
              {" "}
              ·{" "}
              {r.skipped || r.status === "skipped"
                ? "Bỏ qua"
                : "Đã chọn " + text(r.note ? r.answer : r.choice)}
            </span>
            {r.answer && !r.note && <span> · Đáp án {text(r.answer)}</span>}
          </li>
        ))}
      </ol>
    </details>
  );
}
