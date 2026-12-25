import React from "react";
import { NOTE_LEVEL_DESCRIPTIONS, NOTE_TIMES } from "../curriculum";
import { MIXED_LEVEL, PracticeCountSelector, type PracticeLevel } from "@/features/training/PracticeView";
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
  level: PracticeLevel;
  setLevel: (level: PracticeLevel) => void;
  levels: number;
  actions: SetupActions;
}) {
  function update(patch: Partial<SetupValues>) {
    onChange({ ...value, ...patch });
  }
  return (
    <SettingsLayout label="Thiết lập đọc nốt">
      <h2>Note Reading</h2>
      <LevelSelector<PracticeLevel>
        label="Level"
        value={level}
        onChange={setLevel}
        options={[
          ...Array.from({ length: levels }, (_, i) => ({
            value: i + 1,
            label: `Level ${i + 1}`,
            description: NOTE_LEVEL_DESCRIPTIONS[i],
          })),
          { value: MIXED_LEVEL, label: "Hỗn hợp", description: "Trộn đều nốt của các level, tự chọn thời gian" },
        ]}
      />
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
      <QuestionCount scored={actions.scored}>
        <PracticeCountSelector value={value.questionCount} onChange={questionCount => update({ questionCount })} />
      </QuestionCount>
      <StartButton actions={actions} />
    </SettingsLayout>
  );
}
