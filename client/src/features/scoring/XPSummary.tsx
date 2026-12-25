import React from "react";
import { exams, type ExamId, type XPResult } from "@shared/scoring/v1.js";
import { getActiveTrainingModules } from "@/app/moduleRegistry";
import { XPResultView } from "./LearningMode";

export type XPReport = {
  xp: number;
  practice: number;
  scored: number;
  completed: number;
  tapPending?: number;
  tapPreview?: number;
  tapFailed?: number;
  skills: {
    exam: ExamId;
    level: number;
    sessions: number;
    xp: number;
    best: number | null;
  }[];
};
export type SessionXP = {
  learningMode?: "scored" | "practice" | "legacy" | "tap-preview";
  exam?: ExamId;
  earnedXP?: number | null;
  sessionScore?: number | null;
};
export const learningLabel = (mode: SessionXP["learningMode"]) =>
  mode === "scored"
    ? "Chấm điểm"
    : mode === "practice"
      ? "Luyện tập"
      : mode === "tap-preview"
        ? "Tap · XP tạm tính"
        : "Legacy";

export function XPSummary({
  data,
  admin = false,
}: {
  data: XPReport;
  admin?: boolean;
}) {
  return (
    <section className="learning-xp">
      <h2>{admin ? "XP đã cấp" : "XP tích lũy"}</h2>
      <dl>
        {[
          ["XP", data.xp],
          ["Phiên luyện tập", data.practice],
          ["Phiên chấm điểm", data.scored],
          ["Chấm điểm hoàn thành", data.completed],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {admin && (
        <p>
          Gõ tiết tấu · {data.tapPending ?? 0} phiên đang chờ xác minh ·{" "}
          {data.tapPreview ?? 0} phiên XP tạm tính · {data.tapFailed ?? 0} xác
          minh thất bại
        </p>
      )}
      {admin && data.skills.length > 0 && (
        <>
          <h3>XP theo module</h3>
          <ul>
            {getActiveTrainingModules().map(module => (
              <li key={module.id}>
                {module.name} ·{" "}
                {data.skills
                  .filter(skill => exams[skill.exam]?.module === module.id)
                  .reduce((total, skill) => total + skill.xp, 0)}{" "}
                XP
              </li>
            ))}
          </ul>
        </>
      )}
      {data.skills.length > 0 && (
        <details>
          <summary>
            {admin
              ? "XP theo module và Level"
              : "Điểm tốt nhất theo bài thi và Level"}
          </summary>
          <ul>
            {data.skills.map(s => (
              <li key={s.exam + s.level}>
                {exams[s.exam]?.label} · Level {s.level} · {s.xp} XP · Điểm tốt
                nhất {s.best == null ? "—" : Number(s.best.toFixed(2))}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
export function SavedXP({
  details,
  tap = false,
}: {
  details: object;
  tap?: boolean;
}) {
  const result = (details as { xp?: XPResult & { completed: boolean } }).xp;
  if (!result) return null;
  const reasons: Record<string, string> = {
    eligible: "Đã xác minh",
    incomplete: "Kết thúc sớm",
    "invalid-data": "Dữ liệu không hợp lệ",
    unverified: "Chưa xác minh",
    "invalid-tap": "Dữ liệu gõ không khớp đề",
    "too-early": "Phiên nộp quá sớm",
    "no-taps": "Chưa có lượt gõ",
  };
  return (
    <>
      <XPResultView result={result} completed={result.completed} />
      <p>
        {result.scoringVersion} · {reasons[result.reason] ?? result.reason}
      </p>
      <p>
        {tap
          ? "Điểm phiên = 20 × Level × Accuracy / 100."
          : "Điểm phiên = 20 × Level × (Đúng − 0,5 × Bỏ qua) / Tổng số câu chuẩn."}
      </p>
    </>
  );
}
