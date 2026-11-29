import React, { type ReactNode, useId } from "react";
import "./settings.css";

type Option<T> = {
  value: T;
  label: ReactNode;
  accessibleLabel?: string;
  disabled?: boolean;
  description?: string;
};

type Choices<T> = {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
};

export function SettingsButtonGroup<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
  variant,
}: Choices<T> & { variant?: "mode" | "level" }) {
  const description = options.find(
    option => option.value === value
  )?.description;
  return (
    <fieldset className="settings-field" disabled={disabled}>
      <legend>{label}</legend>
      <div
        className={`settings-choices${variant ? ` settings-choices--${variant}` : ""}`}
      >
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            aria-label={option.accessibleLabel}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {description && <p className="settings-hint">{description}</p>}
    </fieldset>
  );
}

export function LevelSelector<T extends string | number>(props: Choices<T>) {
  return <SettingsButtonGroup {...props} variant="level" />;
}

export function SettingsDropdown<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
}: Choices<T>) {
  const id = useId();
  return (
    <div className="settings-field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={event => {
          const option = options.find(
            option => String(option.value) === event.target.value
          );
          if (option && !option.disabled) onChange(option.value);
        }}
      >
        {options.map(option => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function SettingsChoice<T extends string | number>(props: Choices<T>) {
  return props.options.length > 6 ? (
    <SettingsDropdown {...props} />
  ) : (
    <SettingsButtonGroup {...props} />
  );
}

export function SettingsToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="settings-toggle">
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        onChange={event => onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export function SettingsSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="settings-slider">
      <span>
        {label}{" "}
        <output>
          {value} {unit}
        </output>
      </span>
      <input
        type="range"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={event => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export type SetupActions = {
  scored: boolean;
  start: () => void;
  startDisabled: boolean;
};

export function SettingsLayout({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <section className="settings-layout" aria-label={label}>
      {children}
    </section>
  );
}

export function QuestionCount({
  scored,
  children,
}: {
  scored: boolean;
  children: ReactNode;
}) {
  return scored ? (
    <div className="settings-fixed">
      <strong>Số câu</strong>
      <span>10 câu · Cố định</span>
    </div>
  ) : (
    <>{children}</>
  );
}

export function StartButton({
  actions,
  children = "Bắt đầu luyện",
  disabled,
}: {
  actions: SetupActions;
  children?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="settings-start"
      disabled={disabled || actions.startDisabled}
      onClick={actions.start}
    >
      {actions.scored ? "Bắt đầu chấm điểm" : children}
    </button>
  );
}
