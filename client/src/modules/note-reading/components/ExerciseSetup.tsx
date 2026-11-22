import React from "react";
import { ledgerRangeLabel } from "../notation/musicTheory";
import type {
  AnswerMethod,
  ClefSelection,
  LedgerRange,
  NoteRange,
} from "../types";
import { legacyRangeAlias } from "../services/preferences";
import type { ExerciseMode } from "@/features/training/types";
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
  clef: ClefSelection;
  range: NoteRange;
  mode: ExerciseMode;
  answerMethod: AnswerMethod;
  questionCount: number;
  speedLimitSeconds: number | null;
  ledgerRange: LedgerRange;
  autoAdvance: boolean;
};

const exerciseModes = [
  { value: "free", label: "Luyện tự do" },
  { value: "challenge", label: "Thử thách" },
  { value: "speed", label: "Luyện tốc độ" },
  { value: "daily", label: "Thử thách hôm nay" },
] as const;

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
  function updateLedger(ledgerRange: LedgerRange) {
    update({ ledgerRange, range: legacyRangeAlias(ledgerRange) });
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
      {!actions.scored && (
        <p className="settings-hint">
          Level áp dụng khi chấm điểm. Bài luyện dùng khóa nhạc và phạm vi nốt
          bên dưới.
        </p>
      )}
      <SettingsButtonGroup
        label="Cách luyện"
        value={value.mode}
        onChange={mode => update({ mode })}
        options={exerciseModes}
      />
      <SettingsButtonGroup
        label="Khóa nhạc"
        value={value.clef}
        onChange={clef => update({ clef })}
        options={[
          { value: "treble", label: "Khóa Sol" },
          { value: "bass", label: "Khóa Fa" },
          { value: "mixed", label: "Xen kẽ" },
        ]}
      />
      <div className="settings-fields">
        {(["above", "below"] as const).map(side => (
          <SettingsButtonGroup
            key={side}
            label={
              side === "above" ? "Dòng phụ phía trên" : "Dòng phụ phía dưới"
            }
            value={value.ledgerRange[side]}
            onChange={count =>
              updateLedger({ ...value.ledgerRange, [side]: count })
            }
            options={[0, 1, 2, 3, 4].map(count => ({
              value: count,
              label: count === 0 ? "Không có" : `${count} dòng`,
            }))}
          />
        ))}
      </div>
      <button
        type="button"
        className="staff-only-button"
        aria-pressed={
          value.ledgerRange.above === 0 && value.ledgerRange.below === 0
        }
        onClick={() => updateLedger({ above: 0, below: 0 })}
      >
        Chỉ trong khuông · 5 dòng kẻ, 4 khe
      </button>
      <p className="ledger-range-summary">
        {ledgerRangeLabel(value.ledgerRange)} · Bao gồm các dòng kẻ và khe trong
        phạm vi.
      </p>
      <SettingsButtonGroup
        label="Cách trả lời"
        value={value.answerMethod}
        onChange={answerMethod => update({ answerMethod })}
        options={[
          { value: "multiple-choice", label: "Trắc nghiệm" },
          { value: "piano", label: "Piano ảo" },
        ]}
      />
      {value.mode === "speed" && (
        <SettingsButtonGroup
          label="Giới hạn thời gian mỗi câu"
          value={value.speedLimitSeconds ?? 0}
          onChange={seconds => update({ speedLimitSeconds: seconds || null })}
          options={[0, 3, 5, 8].map(seconds => ({
            value: seconds,
            label: seconds ? `${seconds} giây` : "Không giới hạn",
          }))}
        />
      )}
      <SettingsToggle
        label="Tự động chuyển câu tiếp theo"
        checked={value.autoAdvance}
        onChange={autoAdvance => update({ autoAdvance })}
      />
      <QuestionCount scored={actions.scored}>
        {value.mode === "daily" ? (
          <p>10 câu · Thử thách hôm nay</p>
        ) : value.mode === "free" ? (
          <p>Không giới hạn câu</p>
        ) : (
          <SettingsButtonGroup
            label="Số câu"
            value={value.questionCount}
            onChange={questionCount => update({ questionCount })}
            options={[10, 20, 30, 50].map(count => ({
              value: count,
              label: count,
            }))}
          />
        )}
      </QuestionCount>
      <StartButton actions={actions} />
    </SettingsLayout>
  );
}
