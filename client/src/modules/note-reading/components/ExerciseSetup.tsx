import React from "react";
import { NOTE_LEVEL_DESCRIPTIONS, NOTE_TIMES } from "../curriculum";
import type { AnswerMethod } from "../types";
import {
  LevelSelector,
  QuestionCount,
  SettingsButtonGroup,
  SettingsLayout,
  SettingsToggle,
  StartButton,
  type SetupActions,
} from "@/features/settings/Settings";

export type SetupValues = {
  answerMethod: AnswerMethod;
  questionCount: number;
  speedLimitSeconds: number | null;
  autoAdvance: boolean;
};

export function ExerciseSetup({
  value,
  onChange,
  level,
  setLevel,
  levels,
  actions,
}: {
  value: SetupValues;
  onChange: (value: SetupValues) => void;
  level: number;
  setLevel: (level: number) => void;
  levels: number;
  actions: SetupActions;
}) {
  function update(patch: Partial<SetupValues>) {
    onChange({ ...value, ...patch });
  }
  return (
    <SettingsLayout label="Thiết lập đọc nốt">
      <h2>Chọn cách bạn muốn luyện</h2>
      <LevelSelector
        label="Level"
        value={level}
        onChange={setLevel}
        options={Array.from({ length: levels }, (_, i) => ({
          value: i + 1,
          label: `Level ${i + 1}`,
        }))}
      />
      <p className="settings-hint">{NOTE_LEVEL_DESCRIPTIONS[level - 1]}</p>
      <QuestionCount scored={actions.scored}>
        <SettingsButtonGroup
          label="Số câu"
          value={value.questionCount}
          onChange={questionCount => update({ questionCount })}
          options={[5, 10, 20, 50, 0].map(count => ({
            value: count,
            label: count ? `${count} câu` : "Không giới hạn",
          }))}
        />
      </QuestionCount>
      {actions.scored ? (
        <p className="settings-hint">Trắc nghiệm · {level === 6 ? 3 : 10} giây mỗi câu</p>
      ) : <>
      {level === 6 ? (
        <p className="settings-hint">Thời gian suy nghĩ · Cố định 3 giây mỗi câu</p>
      ) : (
        <SettingsButtonGroup
          label="Thời gian suy nghĩ"
          value={value.speedLimitSeconds ?? 0}
          onChange={seconds => update({ speedLimitSeconds: seconds || null })}
          options={NOTE_TIMES.map(seconds => ({
            value: seconds ?? 0,
            label: seconds ? `${seconds} giây` : "Không giới hạn",
          }))}
        />
      )}
      <SettingsButtonGroup
        label="Cách trả lời"
        value={value.answerMethod}
        onChange={answerMethod => update({ answerMethod })}
        options={[
          { value: "multiple-choice", label: "Trắc nghiệm" },
          { value: "piano", label: "Piano ảo" },
        ]}
      />
      </>}
      <SettingsToggle
        label="Tự động chuyển câu tiếp theo"
        checked={value.autoAdvance}
        onChange={autoAdvance => update({ autoAdvance })}
      />
      <StartButton actions={actions} />
    </SettingsLayout>
  );
}
