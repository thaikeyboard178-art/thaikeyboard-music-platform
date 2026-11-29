import React, { useState, type ReactNode } from "react";
import { exams, type ExamId, type XPResult } from "@shared/scoring/v1.js";
import "./scoring.css";

import ScoredExam from "./ScoredExam";
import {
  SettingsButtonGroup, LevelSelector, SettingsLayout, SettingsToggle, StartButton,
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
      settings={resumeScored ? {...settings,level:resume!.level} : settings}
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
  const [level,setLevel]=useState(initialMode==="scored"?settings.level:1);
  const [answerMethod,setMethod]=useState("multiple-choice");
  const [autoAdvance,setAuto]=useState(true);
  const groups=exam==="note-reading"?["Sol trong khuông","Fa trong khuông","Sol và Fa","Sol ngoài khuông","Fa ngoài khuông","Sol/Fa trong và ngoài khuông"]:
    exam==="rhythm-quiz"?["Trường độ cơ bản và lặng đen","Móc đơn và chia đôi phách","Chấm dôi và dấu nối","Móc kép, lặng móc kép, móc giật, đòn gánh","Nhóm nhịp 3/8, 6/8, 9/8","Liên ba, onset và dấu lặng"]:
    exam.startsWith("chord")?["Trưởng và thứ","Giảm và tăng","Sus2 và sus4","Hợp âm bảy","Bán giảm, giảm bảy và thứ–trưởng bảy","Hợp âm 9, 11 và 13"]:
    [...(exam==="pitch-ear"?["Cao, thấp, bằng"]:[]),"Quãng 2 và 3","Quãng 4, tritone và 5","Quãng 6, 7 và 8","Tổng hợp quãng đơn","Quãng kép"];
  const condition=exam==="note-reading"?(level===6?"3 giây/câu":"Không giới hạn thời gian"):
    exam==="chord-ear"?"Piano · thế gốc · rải lên rồi hòa thanh · 600 ms · nghe tối đa 2 lượt":
    exam==="pitch-ear"?"Piano · giai điệu · 800 ms · nghe tối đa 2 lượt":
    exam==="chord-visual"?"Khuông và Piano · thế gốc · octave 4":
    exam==="pitch-visual"?"Khuông Sol và Piano · âm vực giữa":"4 phương án/câu";
  return (
    <ScoredExam exam={exam} settings={{ level, configuration:{answerMethod,autoAdvance} }}>
      {(start, blocked) => (
        <div className="settings-shell">
          <ModePicker mode={mode} change={change} disabled={blocked} />
          {mode==="scored" ? <SettingsLayout label="Thiết lập chấm điểm">
            <LevelSelector label="Level" value={level} onChange={setLevel} options={groups.map((description,i)=>({value:i+1,label:"Level "+(i+1),description}))}/>
            <p>{groups[level-1]} · 10 câu · {condition}</p>
            {exam==="note-reading" && <SettingsButtonGroup label="Cách trả lời" value={answerMethod} onChange={setMethod} options={[{value:"multiple-choice",label:"Trắc nghiệm"},{value:"piano",label:"Piano ảo"}]}/>}
            <SettingsToggle label="Tự động chuyển câu tiếp theo" checked={autoAdvance} onChange={setAuto}/>
            <StartButton actions={{scored:true,start,startDisabled:blocked}}/>
          </SettingsLayout> : children({
            scored: false,
            start: onPracticeStart,
            startDisabled:
              blocked,
          })}
        </div>
      )}
    </ScoredExam>
  );
}
