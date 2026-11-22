import React, { useState, type ReactNode } from "react";
import { exams, type ExamId, type XPResult } from "@shared/scoring/v1.js";
import "./scoring.css";

import ScoredExam from "./ScoredExam";
import {
  SettingsButtonGroup,
  type SetupActions,
} from "@/features/settings/Settings";
export type LearningMode = "practice" | "scored";

export function ModePicker({
  mode,
  change,
  disabled,
}: {
  mode: LearningMode;
  change: (mode: LearningMode) => void;
  disabled?: boolean;
}) {
  return (
    <SettingsButtonGroup
      label="Chế độ học"
      variant="mode"
      disabled={disabled}
      value={mode}
      onChange={change}
      options={[
        { value: "practice", label: "Luyện tập" },
        { value: "scored", label: "Chấm điểm" },
      ]}
    />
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

export type SharedExamSettings = {
  level: number;
  configuration: Record<string, unknown>;
};

export function LearningSetup({
  exam,
  resume,
  settings,
  onPracticeStart,
  children,
}: {
  exam: Exclude<ExamId, "tap-rhythm">;
  resume?: { exam: unknown; level: number };
  settings: SharedExamSettings;
  onPracticeStart: () => void;
  children: (actions: SetupActions) => ReactNode;
}) {
  const resumeScored =
    resume?.exam === exam &&
    Number.isInteger(resume.level) &&
    resume.level >= 1 &&
    resume.level <= exams[exam].levels;
  return (
    <LearningSetupForm
      key={resumeScored ? resume.level : "new"}
      exam={exam}
      initialMode={resumeScored ? "scored" : "practice"}
      settings={settings}
      onPracticeStart={onPracticeStart}
    >
      {children}
    </LearningSetupForm>
  );
}

function LearningSetupForm({
  exam,
  initialMode,
  settings,
  onPracticeStart,
  children,
}: {
  exam: Exclude<ExamId, "tap-rhythm">;
  initialMode: LearningMode;
  settings: SharedExamSettings;
  onPracticeStart: () => void;
  children: (actions: SetupActions) => ReactNode;
}) {
  const [mode, change] = useState(initialMode);
  return (
    <ScoredExam exam={exam} settings={settings}>
      {(start, blocked) => (
        <div className="settings-shell">
          <ModePicker mode={mode} change={change} disabled={blocked} />
          {children({
            scored: mode === "scored",
            start: mode === "scored" ? start : onPracticeStart,
            startDisabled:
              blocked || (mode === "scored" && settings.level === 0),
          })}
        </div>
      )}
    </ScoredExam>
  );
}
