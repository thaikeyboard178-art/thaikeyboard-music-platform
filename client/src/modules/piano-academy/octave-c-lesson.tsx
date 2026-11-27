import React, { useLayoutEffect, useRef, useState } from "react";
import { Keyboard, fullKeys } from "./keyboard";
import { LessonHeading } from "./lesson-heading";

const cNotes = fullKeys.filter(key => key.midi % 12 === 0).map(key => key.midi);

export function OctaveCLesson({
  title,
  intro,
  active,
  volume,
  onComplete,
}: {
  title: string;
  intro: string;
  active: boolean;
  volume: number;
  onComplete: () => void;
}) {
  const [practice, setPractice] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [feedback, setFeedback] = useState("");
  const [region, setRegion] = useState(cNotes[3]);
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!active) return;
    const el = viewport.current;
    const key = fullKeys.find(key => key.midi === region);
    if (el && key)
      el.scrollLeft =
        ((key.position + 0.5) / 52) * el.scrollWidth - el.clientWidth / 2;
  }, [active, region]);
  function check() {
    const correct =
      selected.length === cNotes.length &&
      cNotes.every(note => selected.includes(note));
    setFeedback(
      correct
        ? "Chính xác! Em đã tìm được tất cả tám nốt Đô."
        : "Chưa chính xác. Hãy quan sát lại vị trí các nhóm hai phím đen."
    );
    if (correct) onComplete();
  }
  return (
    <>
      <LessonHeading number={4} title={title} intro={intro} />
      <section className="teaching-card octave-overview">
        <h2>Các nốt Đô trên đàn Piano</h2>
        <p>
          Trên đàn Piano, nốt Đô xuất hiện nhiều lần ở những vị trí khác nhau.
        </p>
        <Keyboard
          full
          group={0}
          silent
          selected={cNotes}
          labeledNotes={cNotes}
        />
      </section>
      <section className="teaching-card octave-work">
        <div className="octave-controls">
          <div className="octave-modes">
            <button
              type="button"
              aria-pressed={!practice}
              onClick={() => setPractice(false)}
            >
              Đô trầm và Đô cao
            </button>
            <button
              type="button"
              aria-pressed={practice}
              onClick={() => setPractice(true)}
            >
              Tìm các nốt Đô
            </button>
          </div>
          <label>
            Vùng đàn{" "}
            <select
              value={region}
              onChange={e => setRegion(Number(e.target.value))}
            >
              {cNotes.map((note, i) => (
                <option key={note} value={note}>
                  C{i + 1}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p>
          {practice
            ? "Hãy tìm và chọn tám nốt Đô từ C1 đến C8 trên bàn phím."
            : "Các nốt Đô có cùng tên, nhưng âm thanh thay đổi từ trầm đến cao."}
        </p>
        <div className="piano-scroll octave-scroll" ref={viewport}>
          <Keyboard
            full
            group={0}
            enabled={active}
            volume={volume}
            selectable={practice}
            selected={practice ? selected : cNotes}
            labeledNotes={practice ? undefined : cNotes}
            onChoose={
              practice
                ? note => {
                    setSelected(current =>
                      current.includes(note)
                        ? current.filter(n => n !== note)
                        : [...current, note]
                    );
                    setFeedback("");
                  }
                : undefined
            }
          />
        </div>
        {practice && (
          <div className="octave-feedback">
            <p aria-live="polite">
              Đã chọn {selected.length} phím. {feedback}
            </p>
            <div className="task-actions">
              <button type="button" onClick={check}>
                Kiểm tra
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelected([]);
                  setFeedback("");
                }}
              >
                Thử lại
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
