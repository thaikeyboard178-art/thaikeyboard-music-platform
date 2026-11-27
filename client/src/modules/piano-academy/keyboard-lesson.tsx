import React, { useState } from "react";
import { Keyboard, teachingKeys } from "./keyboard";

import { LessonHeading } from "./lesson-heading";

const groups = teachingKeys
  .filter(k => k.midi % 12 === 1 || k.midi % 12 === 6)
  .map(k => ({
    size: k.group,
    start: k.midi,
    centre: k.position + (k.group - 1) / 2,
  }));
export function KeyboardLesson({
  volume = 1,
  active = true,
  openPiano,
  explain,
  onComplete,
}: {
  volume?: number;
  active?: boolean;
  openPiano: () => void;
  explain: (n: 2 | 3) => void;
  onComplete?: () => void;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [stage, setStage] = useState<2 | 3 | "done">(2);
  const [feedback, setFeedback] = useState("");
  function choose(note: number) {
    if (stage === "done" || !teachingKeys.some(k => k.midi === note && k.black))
      return;
    setFeedback("");
    setSelected(old =>
      old.includes(note) ? old.filter(n => n !== note) : [...old, note]
    );
  }
  function check() {
    const correct = groups.some(
      g =>
        g.size === stage &&
        selected.length === g.size &&
        selected.every(n =>
          [0, 2, ...(g.size === 3 ? [4] : [])].includes(n - g.start)
        )
    );
    if (!correct) {
      setFeedback(`Hãy chọn đủ ${stage} phím đen trong cùng một nhóm.`);
      return;
    }
    setFeedback(
      stage === 2
        ? "Đúng rồi! Tiếp theo là nhóm ba."
        : "Em đã tìm được cả hai kiểu nhóm phím đen."
    );
    if (stage === 3) onComplete?.();
    setStage(stage === 2 ? 3 : "done");
    setSelected([]);
  }
  return (
    <>
      <LessonHeading
        number={2}
        title="Cấu tạo bàn phím Piano"
        intro="Quan sát các phím đen. Chúng luôn xuất hiện theo hai nhóm quen thuộc."
      />
      <section className="teaching-card">
        <header>
          <h2>Khám phá quy luật phím đen</h2>
          <span>Chạm vào phím để nghe tiếng Piano</span>
        </header>
        <div className="group-guide">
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
              <button key={n} onClick={() => explain(n)}>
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
            <button disabled={stage === "done"} onClick={check}>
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
            <button onClick={openPiano}>Bàn phím 88 phím</button>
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
