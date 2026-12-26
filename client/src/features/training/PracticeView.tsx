import React, { useRef, type ReactNode } from "react";
import { ArrowRight, BookOpen, Flag, RotateCcw, type LucideIcon } from "lucide-react";
import { SettingsButtonGroup } from "@/features/settings/Settings";
import { QuestionDetails, type DetailRow } from "./ResultDetails";
import "./practice-view.css";

// One Practice format for every question-and-answer exercise. Tap keeps its own
// screen because the learner plays instead of choosing an answer.

export const PRACTICE_QUESTION_COUNTS = [5, 10, 20, 30, 50] as const;
export type PracticeQuestionCount = (typeof PRACTICE_QUESTION_COUNTS)[number];
export const DEFAULT_PRACTICE_QUESTION_COUNT: PracticeQuestionCount = 10;
export const isPracticeQuestionCount = (value: unknown): value is PracticeQuestionCount =>
  PRACTICE_QUESTION_COUNTS.some(count => count === value);
export const PRACTICE_POINTS = 10;

export const MIXED_LEVEL = "mixed";
export type PracticeLevel = number | typeof MIXED_LEVEL;
export const levelName = (level: number | string) =>
  level === MIXED_LEVEL ? "Hỗn hợp" : `Level ${level}`;

/** The exercises of one module, shown the same way in every module. */
export function ActivityTabs<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: readonly { value: T; name: string; hint: string; Icon: LucideIcon }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="activity-tabs" role="group" aria-label={label}>
      {options.map(({ value: option, name, hint, Icon }) => (
        <button key={option} type="button" aria-pressed={value === option}
          data-activity-choice={option} onClick={() => onChange(option)}>
          <Icon size={20} aria-hidden="true" />
          <span><strong>{name}</strong><small>{hint}</small></span>
        </button>
      ))}
    </div>
  );
}

/**
 * A lookup table is a tool, not an exercise, so it opens from the page heading
 * next to the guide and never sits among the exercises.
 */
export function ReferenceTable({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="training-secondary reference-open" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        <BookOpen size={17} aria-hidden="true" />{title}
      </button>
      <dialog ref={dialog} className="reference-dialog" aria-label={title} onClose={onClose}>
        <div className="reference-dialog-heading">
          <h2>{title}</h2>
          <button type="button" className="training-secondary" onClick={() => dialog.current?.close()}>Đóng</button>
        </div>
        {children}
      </dialog>
    </>
  );
}

export function PracticeCountSelector({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: PracticeQuestionCount) => void;
}) {
  return (
    <SettingsButtonGroup
      label="Số câu"
      value={value as PracticeQuestionCount}
      onChange={onChange}
      options={PRACTICE_QUESTION_COUNTS.map(count => ({ value: count, label: `${count} câu` }))}
    />
  );
}

export function PracticeProgress({
  name,
  level,
  sourceLevel,
  number,
  total,
  done,
  correct,
  aside,
}: {
  name: string;
  level?: PracticeLevel | null;
  /** The Level this question came from, shown only in a mixed run. */
  sourceLevel?: number | string;
  number: number;
  total: number;
  done: number;
  correct: number;
  aside?: ReactNode;
}) {
  return (
    <>
      <div className="practice-runline">
        <span>
          {name}
          {level != null && ` · ${levelName(level)}`}
          {level === MIXED_LEVEL && sourceLevel != null && (
            <small> · Câu này thuộc {levelName(sourceLevel)}</small>
          )}
        </span>
        <span>{`${correct * PRACTICE_POINTS} điểm`}</span>
        {aside}
        <strong>{`Câu ${number} / ${total}`}</strong>
      </div>
      <div
        className="practice-progress"
        role="progressbar"
        aria-label="Tiến độ câu hỏi"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <span style={{ width: `${(done / total) * 100}%` }} />
      </div>
    </>
  );
}

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export function PracticeOptions({
  options,
  chosenId,
  correctId,
  answered,
  onChoose,
}: {
  options: readonly { id: string; label: string }[];
  chosenId: string | null;
  correctId: string;
  answered: boolean;
  onChoose: (id: string) => void;
}) {
  return (
    <ul className="practice-options" aria-label="Các phương án trả lời">
      {options.map((option, index) => {
        const chosen = chosenId === option.id;
        const state = !answered ? "" : option.id === correctId ? "is-correct" : chosen ? "is-incorrect" : "";
        return (
          <li key={option.id}>
            <button
              type="button"
              className={`practice-option ${state}`}
              aria-label={`${OPTION_LETTERS[index]}. ${option.label}`}
              aria-pressed={chosen}
              data-option-id={option.id}
              disabled={answered}
              onClick={() => onChoose(option.id)}
            >
              <span className="practice-option-letter" aria-hidden="true">{OPTION_LETTERS[index]}</span>
              <span className="practice-option-copy">{option.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function PracticeFeedback({
  correct,
  title,
  answer,
  explanation,
  auto,
  last,
}: {
  correct: boolean;
  title?: string;
  answer: string;
  explanation?: ReactNode;
  auto: boolean;
  last: boolean;
}) {
  return (
    <div className={`practice-feedback ${correct ? "" : "is-incorrect"}`} role="status" aria-live="polite">
      <strong>{title ?? (correct ? "Chính xác!" : "Chưa đúng")} · +{correct ? PRACTICE_POINTS : 0} điểm</strong>
      {!correct && <span>Đáp án đúng: {answer}</span>}
      {explanation && <span>{explanation}</span>}
      {auto && (
        <small>{last ? "Tự động mở kết quả sau 0,9 giây." : "Tự động chuyển câu sau 0,9 giây."}</small>
      )}
    </div>
  );
}

export function PracticeActions({
  answered,
  last,
  onNext,
  onSkip,
  onFinish,
}: {
  answered: boolean;
  last: boolean;
  onNext: () => void;
  onSkip: () => void;
  onFinish: () => void;
}) {
  return (
    <div className="practice-actions">
      {answered ? (
        <button type="button" className="practice-primary" data-practice-next onClick={onNext}>
          {last ? "Xem kết quả" : "Câu tiếp theo"} <ArrowRight size={16} aria-hidden="true" />
        </button>
      ) : (
        <button type="button" className="practice-secondary" onClick={onSkip}>Bỏ qua câu</button>
      )}
      {!(answered && last) && (
        <button type="button" className="practice-secondary" onClick={onFinish}>
          <Flag size={15} aria-hidden="true" /> Kết thúc lượt
        </button>
      )}
    </div>
  );
}

export function PracticeResults({
  name,
  level,
  total,
  correct,
  incorrect,
  skipped,
  rows,
  note,
  onReplay,
  onNew,
  onSetup,
}: {
  name: string;
  level?: PracticeLevel | null;
  total: number;
  correct: number;
  incorrect: number;
  skipped: number;
  rows: DetailRow[];
  note?: ReactNode;
  onReplay: () => void;
  onNew: () => void;
  onSetup: () => void;
}) {
  const answered = correct + incorrect;
  const left = total - answered - skipped;
  return (
    <section className="practice-panel practice-results" aria-labelledby="practice-result-title">
      <p className="module-kicker">
        {name}
        {level != null && ` · ${levelName(level)}`}
      </p>
      <h2 id="practice-result-title" tabIndex={-1}>Kết quả luyện tập</h2>
      <p>{left ? `Kết thúc sớm, còn ${left} câu chưa làm.` : `Đã hoàn thành ${total} câu.`}</p>
      <div className="practice-score">
        <div data-result="points"><strong>{correct * PRACTICE_POINTS}</strong><span>Điểm</span></div>
        <div data-result="accuracy">
          <strong>{answered ? `${Math.round((correct / answered) * 100)}%` : "—"}</strong>
          <span>Độ chính xác</span>
        </div>
      </div>
      <dl className="practice-stats">
        {([["Đúng", correct], ["Sai", incorrect], ["Bỏ qua", skipped], ["Chưa làm", left]] as const).map(
          ([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          )
        )}
      </dl>
      <p className="practice-note">Mỗi câu đúng {PRACTICE_POINTS} điểm. Bỏ qua không bị trừ điểm và không tính vào độ chính xác.</p>
      {note}
      <QuestionDetails rows={rows} />
      <div className="practice-actions">
        <button type="button" className="practice-primary" onClick={onReplay}>
          <RotateCcw size={16} aria-hidden="true" /> Luyện lại
        </button>
        <button type="button" className="practice-secondary" onClick={onNew}>Tạo bài mới</button>
        <button type="button" className="practice-secondary" onClick={onSetup}>Về thiết lập</button>
      </div>
    </section>
  );
}
