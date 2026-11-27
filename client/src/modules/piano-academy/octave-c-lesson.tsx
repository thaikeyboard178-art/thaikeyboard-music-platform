import React, { useLayoutEffect, useRef, useState } from "react";
import { Keyboard, fullKeys } from "./keyboard";
import { LessonHeading } from "./lesson-heading";

const symbols = ["C", "", "D", "", "E", "F", "", "G", "", "A", "", "B"];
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
  const [mode, setMode] = useState<"listen" | "discover" | "practice">(
    "listen"
  );
  const practice = mode === "practice";
  const [heard, setHeard] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [feedback, setFeedback] = useState("");
  const [region, setRegion] = useState(cNotes[3]);
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!active || mode === "discover") return;
    const el = viewport.current;
    const key = fullKeys.find(key => key.midi === region);
    if (el && key)
      el.scrollLeft =
        ((key.position + 0.5) / 52) * el.scrollWidth - el.clientWidth / 2;
  }, [active, mode, region]);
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
        <p>Trên đàn Piano, nốt Đô xuất hiện ở nhiều âm vực khác nhau.</p>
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
              aria-pressed={mode === "listen"}
              onClick={() => setMode("listen")}
            >
              Đô trầm và Đô cao
            </button>
            <button
              type="button"
              aria-pressed={mode === "discover"}
              onClick={() => setMode("discover")}
            >
              Từ Đô tìm các nốt khác
            </button>
            <button
              type="button"
              aria-pressed={practice}
              onClick={() => setMode("practice")}
            >
              Tìm các nốt Đô
            </button>
          </div>
          {mode !== "discover" && (
            <label>
              Vùng đàn{" "}
              <select
                value={region}
                onChange={e => setRegion(Number(e.target.value))}
              >
                {cNotes.map((note, i) => (
                  <option key={note} value={note}>
                    C{i + 1}
                    {mode === "listen" &&
                      (i < 3 ? " · Trầm" : i < 5 ? " · Trung" : " · Cao")}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {mode === "discover" ? (
          <div className="octave-discovery">
            <p>
              Khi tìm được nốt Đô, em có thể xác định các nốt còn lại theo thứ
              tự trên những phím trắng.
            </p>
            <p className="octave-symbols">C – D – E – F – G – A – B – C</p>
            <Keyboard
              octave="discovery"
              group={0}
              enabled={active}
              volume={volume}
              selected={heard === null ? [60, 72] : [60, 72, heard]}
              onChoose={note => {
                if (symbols[note % 12]) setHeard(note);
              }}
            />
            <p className="octave-heard" aria-live="polite">
              {heard === null
                ? "Chạm một phím trắng để nghe và xem tên nốt."
                : `${fullKeys.find(key => key.midi === heard)?.name.replace(/\d+$/, "")} (${symbols[heard % 12]})`}
            </p>
          </div>
        ) : (
          <>
            <p>
              {practice
                ? "Hãy tìm và chọn tám nốt Đô từ C1 đến C8 trên bàn phím."
                : "Các nốt Đô có cùng tên nhưng âm thanh khác nhau. Càng về bên phải, âm thanh càng cao."}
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
          </>
        )}
      </section>
    </>
  );
}
