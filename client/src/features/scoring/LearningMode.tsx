import React, { lazy, Suspense, useState, type ReactNode } from "react";
import { exams, type ExamId, type XPResult } from "@shared/scoring/v1.js";
import "./scoring.css";

const ScoredExam = lazy(() => import("./ScoredExam"));
export type LearningMode = "practice" | "scored";

export function ModePicker({
  mode,
  change,
}: {
  mode: LearningMode;
  change: (mode: LearningMode) => void;
}) {
  return (
    <fieldset className="learning-mode">
      <legend>Chế độ học</legend>
      <div>
        {(["practice", "scored"] as const).map(value => (
          <button
            type="button"
            key={value}
            aria-pressed={mode === value}
            onClick={() => change(value)}
          >
            {value === "practice" ? "Luyện tập" : "Chấm điểm"}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function ModeStatus({
  mode,
  preview = false,
}: {
  mode: LearningMode;
  preview?: boolean;
}) {
  return (
    <aside className="learning-mode-status" data-mode={mode}>
      <strong>
        {mode === "practice" ? "Đang luyện tập" : "Đang chấm điểm"}
      </strong>
      <span>
        {mode === "practice"
          ? "Kết quả được lưu vào lịch sử thành viên và không tính XP."
          : preview
            ? "Điểm XP tạm tính từ Accuracy. Chưa xác minh XP tài khoản."
            : "Phiên hoàn thành hợp lệ được tính vào XP tích lũy của thành viên."}
      </span>
    </aside>
  );
}

export function XPResultView({
  result,
  completed,
  cumulativeXP,
}: {
  result?: XPResult;
  completed?: boolean;
  cumulativeXP?: number | null;
}) {
  if (!result)
    return (
      <p className="learning-mode-status">
        <strong>Luyện tập</strong>
        <span>XP không áp dụng</span>
      </p>
    );
  const details = [
    [
      "Điểm phiên",
      result.sessionScore == null
        ? "Chưa có điểm"
        : String(Number(result.sessionScore.toFixed(2))),
    ],
    ["XP nhận được", result.earnedXP],
    ["XP tối đa", result.maxXP ?? "—"],
    ...(cumulativeXP != null ? [["XP tích lũy", cumulativeXP]] : []),
  ];
  return (
    <div className="learning-xp">
      {!completed && <p>Chưa hoàn thành — Không cộng XP</p>}
      {result.reason === "guest" && (
        <p>Đăng nhập trước khi bắt đầu phiên để tích lũy XP.</p>
      )}
      {result.reason === "unverified" && (
        <p>Phiên chưa được máy chủ xác minh.</p>
      )}
      {result.reason === "invalid-tap" && (
        <p>Dữ liệu gõ ngoài cấu trúc đề đã cấp.</p>
      )}
      {result.reason === "too-early" && (
        <p>Phiên được nộp trước khi đủ thời gian chạy hai vòng.</p>
      )}
      {result.reason === "no-taps" && <p>Chưa có lượt gõ hợp lệ.</p>}
      <dl>
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function LearningSetup({
  exam,
  resume,
  settings,
  children,
}: {
  exam: Exclude<ExamId, "tap-rhythm">;
  resume?: { exam: unknown; level: number };
  settings?: SharedExamSettings;
  children: ReactNode;
}) {
  const level =
    resume?.exam === exam &&
    Number.isInteger(resume.level) &&
    resume.level >= 1 &&
    resume.level <= exams[exam].levels
      ? resume.level
      : undefined;
  return (
    <LearningSetupForm
      key={level ?? "new"}
      exam={exam}
      level={level}
      settings={settings}
    >
      {children}
    </LearningSetupForm>
  );
}

export type SharedExamSettings = {
  level: number;
  configuration: Record<string, unknown>;
  change: (level: number, configuration: Record<string, any>) => void;
};

function LearningSetupForm({
  exam,
  level,
  settings,
  children,
}: {
  exam: ExamId;
  level?: number;
  settings?: SharedExamSettings;
  children: ReactNode;
}) {
  const [mode, change] = useState<LearningMode>(level ? "scored" : "practice");
  const [locked, setLocked] = useState(false);
  return (
    <>
      {!locked && <ModePicker mode={mode} change={change} />}
      {mode === "practice" && children}
      {mode === "scored" && (
        <div>
          <Suspense
            fallback={<p role="status">Đang mở thiết lập chấm điểm…</p>}
          >
            <ScoredExam
              exam={exam}
              initialLevel={level}
              settings={settings}
              onActive={setLocked}
            />
          </Suspense>
        </div>
      )}
    </>
  );
}
