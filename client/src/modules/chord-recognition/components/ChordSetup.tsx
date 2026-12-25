import React from "react";
import type { ChordConfiguration, ChordLevelChoice, PlaybackConfiguration } from "../types";
import { MIXED_LEVEL, PracticeCountSelector } from "@/features/training/PracticeView";
import { LEVELS } from "../curriculum/levels";
import {
  LevelSelector,
  QuestionCount,
  SettingsButtonGroup,
  SettingsLayout,
  SettingsSlider,
  SettingsToggle,
  StartButton,
  type SetupActions,
} from "@/features/settings/Settings";

export function PlaybackControls({
  value,
  onChange,
  disabled = false,
}: {
  value: PlaybackConfiguration;
  onChange: (value: PlaybackConfiguration) => void;
  disabled?: boolean;
}) {
  const melodyDisabled = disabled || value.mode === "harmony";
  return (
    <div className="settings-fields">
      <SettingsButtonGroup
        label="Cách phát"
        value={value.mode}
        disabled={disabled}
        options={[
          { value: "melody", label: "Giai điệu" },
          { value: "harmony", label: "Hòa thanh" },
          { value: "both", label: "Giai điệu rồi hòa thanh" },
        ]}
        onChange={mode => onChange({ ...value, mode })}
      />
      <SettingsButtonGroup
        label="Hướng giai điệu"
        value={value.direction}
        disabled={melodyDisabled}
        options={[
          { value: "ascending", label: "Đi lên" },
          { value: "descending", label: "Đi xuống" },
          { value: "random", label: "Ngẫu nhiên" },
        ]}
        onChange={direction => onChange({ ...value, direction })}
      />
      <SettingsSlider
        label="Khoảng cách nốt"
        min={150}
        max={1000}
        step={10}
        unit="ms"
        value={value.spacingMs}
        disabled={melodyDisabled}
        onChange={spacingMs => onChange({ ...value, spacingMs })}
      />
    </div>
  );
}

export function ChordSetup({
  config,
  onChange,
  actions,
  error,
}: {
  config: ChordConfiguration;
  onChange: (value: ChordConfiguration) => void;
  actions: SetupActions;
  error: string | null;
}) {
  return (
    <SettingsLayout label="Thiết lập hợp âm">
      <h2>
        {config.method === "visual" ? "Nhìn hợp âm" : "Nghe hợp âm"}
      </h2>
      <LevelSelector
        label="Level"
        value={config.level}
        onChange={level => onChange({ ...config, level })}
        options={[
          ...LEVELS.map(level => ({
            value: level.level as ChordLevelChoice,
            label: `Level ${level.level}`,
            description: level.description,
          })),
          { value: MIXED_LEVEL, label: "Hỗn hợp", description: "Trộn đều câu hỏi của cả 6 level" },
        ]}
      />
      {actions.scored
        ? <p className="settings-hint">{config.method === "visual"
          ? "Khuông nhạc · âm vực giữa · thế gốc"
          : "Piano · âm vực giữa · rải từ thấp lên cao rồi phát đồng thời · 1 lần nghe lại"}</p>
        : <>
      <div className="settings-fields">
        <SettingsButtonGroup
          label="Kiểu đáp án"
          value={config.answerMode}
          onChange={answerMode => onChange({ ...config, answerMode })}
          options={[
            { value: "quality", label: "Nhận diện loại hợp âm" },
            { value: "full", label: "Tên hợp âm đầy đủ" },
          ]}
        />
        <SettingsButtonGroup
          label="Âm vực"
          value={config.register}
          onChange={register => onChange({ ...config, register })}
          options={[
            { value: 3, label: "Thấp · Quãng tám 3" },
            { value: 4, label: "Trung · Quãng tám 4" },
            { value: 5, label: "Cao · Quãng tám 5" },
          ]}
        />
        {config.method === "visual" && (
          <SettingsButtonGroup
            label="Cách hiển thị"
            value={config.display}
            onChange={display => onChange({ ...config, display })}
            options={[
              { value: "staff", label: "Khuông nhạc" },
              { value: "piano", label: "Piano" },
              { value: "both", label: "Cả hai" },
            ]}
          />
        )}
        <SettingsToggle
          label="Cho phép thế đảo"
          checked={config.inversions}
          onChange={inversions => onChange({ ...config, inversions })}
        />
      </div>
      {config.method === "ear" && (
        <>
          <PlaybackControls
            value={config.playback}
            onChange={playback => onChange({ ...config, playback })}
          />
          <SettingsButtonGroup
            label="Số lần nghe lại"
            value={config.replayLimit ?? "unlimited"}
            options={[
              { value: "unlimited", label: "Không giới hạn" },
              { value: 3, label: "3 lần" },
              { value: 1, label: "1 lần" },
            ]}
            onChange={limit =>
              onChange({
                ...config,
                replayLimit: limit === "unlimited" ? null : limit,
              })
            }
          />
          <p className="settings-hint">
            Lượt phát đầu tiên không tính vào số lần nghe lại.
          </p>
        </>
      )}
        </>}
      <SettingsToggle label="Tự động chuyển câu tiếp theo" checked={config.autoAdvance ?? true}
        onChange={autoAdvance => onChange({ ...config, autoAdvance })} />
      <QuestionCount scored={actions.scored}>
        <PracticeCountSelector value={config.questionCount} onChange={questionCount => onChange({ ...config, questionCount })} />
      </QuestionCount>
      {error && (
        <p role="alert" className="chord-error">
          {error}
        </p>
      )}
      <StartButton actions={actions} />
    </SettingsLayout>
  );
}
