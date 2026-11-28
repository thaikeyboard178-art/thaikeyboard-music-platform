import React, { useState } from "react";
import { Link } from "wouter";
import { FingeringLesson } from "./fingering-lesson";
import { Keyboard, fullKeys, teachingKeys } from "./keyboard";
import { matchesBlackGroup } from "./keyboard-lesson";
import { LessonHeading } from "./lesson-heading";
import { lesson, progressStore } from "./lesson-progress";
import { academyPath } from "./paths";
import { TempoLesson } from "./tempo-lesson";
import "./review-lesson.css";

const tabs = ["Kiến thức", "Thực hành", "Tổng kết"];
const names = ["Đô", "Rê", "Mi", "Fa", "Sol", "La", "Si"];
const symbols = ["C", "D", "E", "F", "G", "A", "B"];
const questions = [
  ...[64, 67, 71].map(midi => ({ midi, start: 60 })),
  ...Array.from({ length: 8 }, (_, index) => {
    const midi = 24 + index * 12;
    return { midi, start: Math.max(21, Math.min(96, midi - 5)) };
  }),
];

function keyName(midi: number) {
  return fullKeys.find(key => key.midi === midi)?.name;
}

function QuizActions({
  ready,
  check,
  retry,
}: {
  ready: boolean;
  check: () => void;
  retry: () => void;
}) {
  return (
    <div className="review-actions">
      <button type="button" data-primary disabled={!ready} onClick={check}>
        Kiểm tra
      </button>
      <button type="button" onClick={retry}>
        Thử lại
      </button>
    </div>
  );
}

function BlackGroups({ active, volume }: { active: boolean; volume: number }) {
  const [size, setSize] = useState<2 | 3>(2);
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState("");
  function reset() {
    setSelected([]);
    setResult("");
  }
  return (
    <>
      <div className="review-row">
        <label>
          Nhóm phím đen{" "}
          <select
            value={size}
            onChange={event => {
              setSize(event.currentTarget.value === "2" ? 2 : 3);
              reset();
            }}
          >
            <option value={2}>Hai phím</option>
            <option value={3}>Ba phím</option>
          </select>
        </label>
        <QuizActions
          ready={selected.length > 0}
          retry={reset}
          check={() =>
            setResult(
              matchesBlackGroup(size, selected)
                ? "Chính xác!"
                : `Hãy chọn đúng ${size} phím đen trong cùng một nhóm.`
            )
          }
        />
      </div>
      <Keyboard
        teaching
        group={0}
        enabled={active}
        volume={volume}
        selected={selected}
        onChoose={midi => {
          if (!teachingKeys.some(key => key.midi === midi && key.black)) return;
          setSelected(previous =>
            previous.includes(midi)
              ? previous.filter(note => note !== midi)
              : [...previous, midi]
          );
          setResult("");
        }}
      />
      <p role="status">{result}</p>
    </>
  );
}

function MatchNames() {
  const [question, setQuestion] = useState(0);
  const [choice, setChoice] = useState<string | null>(null);
  const [result, setResult] = useState("");
  function reset() {
    setChoice(null);
    setResult("");
  }
  return (
    <>
      <div className="review-row">
        <label>
          Tên nốt{" "}
          <select
            value={question}
            onChange={event => {
              setQuestion(Number(event.currentTarget.value));
              reset();
            }}
          >
            {names.map((name, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <QuizActions
          ready={choice !== null}
          retry={reset}
          check={() =>
            setResult(
              choice === symbols[question]
                ? "Chính xác!"
                : "Ký hiệu chưa đúng. Em hãy thử lại."
            )
          }
        />
      </div>
      <div className="review-symbols" role="group" aria-label="Ký hiệu quốc tế">
        {symbols.map(symbol => (
          <button
            key={symbol}
            type="button"
            aria-pressed={choice === symbol}
            onClick={() => {
              setChoice(symbol);
              setResult("");
            }}
          >
            {symbol}
          </button>
        ))}
      </div>
      <p role="status">{result}</p>
    </>
  );
}

function FindNote({ active, volume }: { active: boolean; volume: number }) {
  const [question, setQuestion] = useState(0);
  const { midi, start } = questions[question];
  const [choice, setChoice] = useState<number | null>(null);
  const [result, setResult] = useState("");
  function reset() {
    setChoice(null);
    setResult("");
  }
  return (
    <>
      <div className="review-row">
        <label>
          Tìm nốt{" "}
          <select
            value={question}
            onChange={event => {
              setQuestion(Number(event.currentTarget.value));
              reset();
            }}
          >
            {questions.map((item, index) => (
              <option key={item.midi} value={index}>
                {item.midi % 12 === 0
                  ? `C${Math.floor(item.midi / 12) - 1}`
                  : keyName(item.midi)}
              </option>
            ))}
          </select>
        </label>
        <p>Phím đầu vùng: {keyName(start)}.</p>
        <QuizActions
          ready={choice !== null}
          retry={reset}
          check={() =>
            setResult(
              choice === midi ? "Chính xác!" : "Phím chưa đúng. Em hãy thử lại."
            )
          }
        />
      </div>
      <Keyboard
        key={start}
        group={0}
        octave="discovery"
        octaveStart={start}
        concealNoteNames
        selectable
        enabled={active}
        volume={volume}
        selected={choice === null ? [] : [choice]}
        onChoose={note => {
          setChoice(note);
          setResult("");
        }}
      />
      <p role="status">{result}</p>
    </>
  );
}

type Progress = ReturnType<typeof progressStore.read>;

function ReviewSummary({
  progress,
  onPage,
}: {
  progress: Progress;
  onPage: (index: number) => void;
}) {
  const complete = progressStore.status(progress) === "completed";
  return (
    <>
      <h2>{complete ? "Em đã hoàn thành Bài 01!" : "Tiến độ Bài 01"}</h2>
      <p>
        {progressStore.completedCount(progress)}/{lesson.pages.length} trang đã
        học xong
      </p>
      <ol className="review-pages">
        {lesson.pages.map((page, index) => {
          const status = progress.pages[page.id]?.status;
          const symbol =
            status === "completed" ? "✓" : status === "skipped" ? "✕" : null;
          return (
            <li key={page.id}>
              <button type="button" onClick={() => onPage(index)}>
                {String(index + 1).padStart(2, "0")}. {page.title}
                {symbol && (
                  <span
                    className="lesson-page-symbol"
                    data-status={status}
                    aria-label={
                      status === "completed" ? "Đã học xong" : "Đã bỏ qua"
                    }
                  >
                    {symbol}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
      {complete && (
        <>
          <p>Chúc mừng! Em đã hoàn thành Bài 01 — Làm quen với đàn Piano.</p>
          <div className="review-actions">
            <Link href={academyPath}>Về trang khóa học</Link>
            <button type="button" onClick={() => onPage(0)}>
              Học lại Bài 01
            </button>
          </div>
        </>
      )}
    </>
  );
}

export function ReviewLesson({
  active,
  volume,
  progress,
  onPage,
}: {
  active: boolean;
  volume: number;
  progress: Progress;
  onPage: (index: number) => void;
}) {
  const [tab, setTab] = useState(0);
  const [knowledge, setKnowledge] = useState("groups");
  const [practice, setPractice] = useState("finger");
  const page = lesson.pages[7];
  return (
    <>
      <LessonHeading number={8} title={page.title} intro={page.text} />
      <section className="review-work">
        <div className="review-tabs" role="tablist" aria-label="Ôn tập Bài 01">
          {tabs.map((label, index) => (
            <button
              key={label}
              id={`review-tab-${index}`}
              type="button"
              role="tab"
              aria-selected={tab === index}
              tabIndex={tab === index ? 0 : -1}
              aria-controls={`review-panel-${index}`}
              onClick={() => setTab(index)}
              onKeyDown={event => {
                let next: number;
                switch (event.key) {
                  case "ArrowRight":
                    next = (index + 1) % tabs.length;
                    break;
                  case "ArrowLeft":
                    next = (index + tabs.length - 1) % tabs.length;
                    break;
                  case "Home":
                    next = 0;
                    break;
                  case "End":
                    next = tabs.length - 1;
                    break;
                  default:
                    return;
                }
                event.preventDefault();
                setTab(next);
                event.currentTarget.parentElement
                  ?.querySelectorAll("button")
                  [next]?.focus();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          id="review-panel-0"
          role="tabpanel"
          aria-labelledby="review-tab-0"
          hidden={tab !== 0}
        >
          <label className="review-picker">
            Ôn tập{" "}
            <select
              value={knowledge}
              onChange={event => setKnowledge(event.currentTarget.value)}
            >
              <option value="groups">Nhóm phím đen</option>
              <option value="names">Tên nốt nhạc</option>
              <option value="find">Tìm nốt nhạc</option>
            </select>
          </label>
          <div className="review-quiz" hidden={knowledge !== "groups"}>
            <BlackGroups
              active={active && tab === 0 && knowledge === "groups"}
              volume={volume}
            />
          </div>
          <div className="review-quiz" hidden={knowledge !== "names"}>
            <MatchNames />
          </div>
          <div className="review-quiz" hidden={knowledge !== "find"}>
            <FindNote
              active={active && tab === 0 && knowledge === "find"}
              volume={volume}
            />
          </div>
        </div>
        <div
          id="review-panel-1"
          role="tabpanel"
          aria-labelledby="review-tab-1"
          hidden={tab !== 1}
        >
          <label className="review-picker">
            Bài luyện{" "}
            <select
              value={practice}
              onChange={event => setPractice(event.currentTarget.value)}
            >
              <option value="finger">Nhận biết số ngón</option>
              <option value="tempo">Luyện năm nốt</option>
            </select>
          </label>
          <div hidden={practice !== "finger"}>
            <FingeringLesson
              quizOnly
              active={active && tab === 1 && practice === "finger"}
              volume={volume}
            />
          </div>
          <div hidden={practice !== "tempo"}>
            <TempoLesson
              practiceOnly
              active={active && tab === 1 && practice === "tempo"}
              volume={volume}
            />
          </div>
        </div>
        <div
          id="review-panel-2"
          role="tabpanel"
          aria-labelledby="review-tab-2"
          hidden={tab !== 2}
        >
          <ReviewSummary progress={progress} onPage={onPage} />
        </div>
      </section>
    </>
  );
}
