import {
  DetailTable,
  QuestionDetails,
  answerStatus,
  type DetailStatus,
} from "../training/ResultDetails";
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
        {rounds.length > 0 && (
          <DetailTable label="Kết quả từng vòng">
            <table
              className="question-detail-table"
              aria-label="Kết quả từng vòng"
            >
              <thead>
                <tr>
                  {["Vòng", "Độ chính xác", "Đầu nốt thiếu", "Chạm thừa"].map(
                    h => (
                      <th scope="col" key={h}>
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {rounds.map((r, i) => (
                  <tr key={i}>
                    <th scope="row">Vòng {r.round ?? i + 1}</th>
                    <td>
                      {r.status === "skipped"
                        ? "Bỏ qua"
                        : r.accuracy == null
                          ? "Chưa chơi"
                          : text(r.accuracy) + "%"}
                    </td>
                    <td>{text(r.missed)}</td>
                    <td>{text(r.extra)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DetailTable>
        )}
        <p>
          Điểm tham chiếu {text(d.scoreOutOfTen)}/10 · Sớm{" "}
          {text(d.earlyTapCount)} · Muộn {text(d.lateTapCount)} · Chạm thừa{" "}
          {text(d.extraTapCount)}
        </p>
      </>
    );
  }
  const xpAnswers = (d.xp as { answers?: unknown } | undefined)?.answers;
  const answers = [d.answers, d.recentAnswers, xpAnswers].find(Array.isArray);
  if (!answers?.length) return null;
  return (
    <QuestionDetails
      rows={answers.map((r, i) => {
        const isNote = typeof r.note === "string";
        const answer = isNote ? r.note : r.answer;
        const choice = isNote ? r.answer : r.choice;
        let status: DetailStatus;
        if (
          ["correct", "incorrect", "skipped", "unanswered"].includes(r.status)
        )
          status = r.status;
        else if (typeof r.correct === "boolean")
          status = r.correct ? "correct" : "incorrect";
        else status = answerStatus(choice, answer, r.skipped);
        const offset =
          d.recentAnswers === answers && typeof d.presented === "number"
            ? Math.max(0, d.presented - answers.length)
            : 0;
        return {
          number:
            isNote && Number.isInteger(r.index) ? r.index : offset + i + 1,
          prompt: r.prompt ?? r.example,
          answer,
          choice:
            isNote && !choice && status === "incorrect" ? "Hết giờ" : choice,
          status,
          explanation: r.explanation,
        };
      })}
    />
  );
}
