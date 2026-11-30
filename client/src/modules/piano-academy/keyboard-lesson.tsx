import React, { useState } from "react";
import { Keyboard, teachingKeys } from "./keyboard";

import { lessonOne as lesson } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { LessonHeading } from "./lesson-heading";

const groups = teachingKeys
  .filter(k => k.midi % 12 === 1 || k.midi % 12 === 6)
  .map(k => ({
    size: k.group,
    start: k.midi,
    centre: k.position + (k.group - 1) / 2,
  }));
export function matchesBlackGroup(size: 2 | 3, selected: readonly number[]) {
  return groups.some(
    g =>
      g.size === size &&
      selected.length === g.size &&
      selected.every(n =>
        [0, 2, ...(g.size === 3 ? [4] : [])].includes(n - g.start)
      )
  );
}
export function KeyboardLesson({
  volume = 1,
  active = true,
  openPiano,
  explain,
  onComplete,
}: {
  volume?: number;
  active?: boolean;
  openPiano: (trigger: HTMLButtonElement) => void;
  explain: (n: 2 | 3, trigger: HTMLButtonElement) => void;
  onComplete?: () => void;
}) {
  const [guided, setGuided] = useState(true);
  const [selected, setSelected] = useState<number[]>([]);
  const [stage, setStage] = useState<2 | 3 | "done">(2);
  const [feedback, setFeedback] = useState("");
  function choose(note: number) {
    if (stage === "done" || !teachingKeys.some(k => k.midi === note && k.black))
      return;
    setGuided(false);
    setFeedback("");
    setSelected(old =>
      old.includes(note) ? old.filter(n => n !== note) : [...old, note]
    );
  }
  function check() {
    const correct = stage !== "done" && matchesBlackGroup(stage, selected);
    if (!correct) {
      setFeedback(`Hãy chọn đủ ${stage} phím đen trong cùng một nhóm.`);
      return;
    }
    setFeedback(
      stage === 2
        ? "Đúng rồi! Tiếp theo là nhóm ba."
        : "Bạn đã tìm được cả hai kiểu nhóm phím đen."
    );
    if (stage === 3) onComplete?.();
    setStage(stage === 2 ? 3 : "done");
    setSelected([]);
  }
  return (
    <>
      <LessonHeading
        number={2}
        title={lesson.pages[1].title}
        intro={lesson.pages[1].text}
      />
      <section className="teaching-card">
        <header>
          <h2>Khám phá quy luật phím đen</h2>
          <span>Chạm vào phím để nghe tiếng Piano</span>
        </header>
        <div className="group-guide" hidden={!guided}>
          {groups.map(g => (
            <span
              key={g.start}
              style={{
                left: (g.centre / 21) * 100 + "%",
                width: ((g.size - 0.35) / 21) * 100 + "%",
              }}
            >
              Nhóm {g.size}
              <i />
            </span>
          ))}
        </div>
        <Keyboard
          volume={volume}
          enabled={active}
          teaching
          group={0}
          selected={selected}
          onChoose={choose}
        />
      </section>
      <div className="lesson-cards">
        <section className="lesson-observe">
          <h3>Quan sát</h3>
          <p>Nhóm phím đen có mấy loại?</p>
          <div className="counts">
            {([2, 3] as const).map(n => (
              <button
                key={n}
                onClick={event => explain(n, event.currentTarget)}
              >
                <b>{n}</b> phím đen
              </button>
            ))}
          </div>
          <p>Hai nhóm này lặp lại như thế nào?</p>
        </section>
        <section className="lesson-practice">
          <div className="focus-instruction">
            <h3>
              {stage === "done"
                ? "Hoàn thành hoạt động"
                : `Tìm nhóm ${stage} phím đen`}
            </h3>
            {stage !== "done" && (
              <p>Chạm {stage === 2 ? "hai" : "ba"} phím đen cạnh nhau.</p>
            )}
          </div>
          <h3 className="practice-heading">Thực hành ngay</h3>
          <p className="practice-description">
            {stage === "done" ? (
              "Hoàn thành hoạt động."
            ) : (
              <>
                Hãy tìm và chạm vào <strong>một nhóm {stage} phím đen</strong>{" "}
                trên hình.
              </>
            )}
          </p>
          <div className="task-actions">
            <button disabled={guided || stage === "done"} onClick={check}>
              Kiểm tra
            </button>
            <button
              onClick={() => {
                setStage(2);
                setSelected([]);
                setFeedback("");
              }}
            >
              Thử lại
            </button>
            <button
              type="button"
              onClick={() => {
                setGuided(!guided);
                if (!guided) setSelected([]);
              }}
            >
              {guided ? "Ẩn gợi ý" : "Xem nhóm phím"}
            </button>
            <button onClick={event => openPiano(event.currentTarget)}>
              Bàn phím 88 phím
            </button>
          </div>
          <div className="task-feedback" aria-live="polite">
            {feedback ||
              (selected.length ? `Đã chọn ${selected.length} phím đen.` : "")}
          </div>
        </section>
      </div>
    </>
  );
}
