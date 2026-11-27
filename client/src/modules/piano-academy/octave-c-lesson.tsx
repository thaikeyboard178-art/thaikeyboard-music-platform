import React, { useLayoutEffect, useRef, useState } from "react";
import { Keyboard, fullKeys } from "./keyboard";
import { LessonHeading } from "./lesson-heading";

const symbols = ["C", "", "D", "", "E", "F", "", "G", "", "A", "", "B"];
const cNotes = fullKeys.filter(key => key.midi % 12 === 0).map(key => key.midi);
const regions = ["C1–C2", "C3–C4", "C5–C6", "C7–C8"];
const modes = ["Khám phá", "Nghe âm vực", "Thực hành"] as const;
const cName = (midi: number) => "C" + (Math.floor(midi / 12) - 1);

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
  const [mode, setMode] = useState<number>(0);
  const [region, setRegion] = useState(1);
  const [landmark, setLandmark] = useState(60);
  const [zoom, setZoom] = useState(false);
  const [heard, setHeard] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [feedback, setFeedback] = useState("");
  const viewport = useRef<HTMLDivElement>(null);
  const guidedOctave = mode === 0 && zoom;
  const practice = mode === 2;
  const reference = fullKeys.find(key => key.midi === heard);
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!active || !el || guidedOctave) return;
    const first = fullKeys.find(key => key.midi === cNotes[region * 2]);
    const second = fullKeys.find(key => key.midi === cNotes[region * 2 + 1]);
    if (first && second)
      el.scrollLeft =
        ((first.position + second.position + 1) / 104) * el.scrollWidth -
        el.clientWidth / 2;
  }, [active, guidedOctave, region]);

  function choose(note: number) {
    if (practice) {
      if (!selected.includes(note) && selected.length === cNotes.length) return;
      setSelected(current =>
        current.includes(note)
          ? current.filter(value => value !== note)
          : current.length < cNotes.length
            ? [...current, note]
            : current
      );
      setFeedback("");
    } else if (guidedOctave && symbols[note % 12]) {
      setHeard(note);
    } else if (mode === 0 && cNotes.includes(note)) {
      setLandmark(note);
    }
  }

  function check() {
    if (selected.length !== cNotes.length) return;
    const correct = cNotes.every(note => selected.includes(note));
    setFeedback(
      correct
        ? "Chính xác! Em đã tìm được tám nốt Đô."
        : "Chưa chính xác. Hãy quan sát lại các nhóm hai phím đen."
    );
    if (correct) onComplete();
  }

  return (
    <>
      <LessonHeading number={4} title={title} intro={intro} />
      <section className="teaching-card octave-work">
        <div
          className="octave-modes"
          role="tablist"
          aria-label="Hoạt động Trang 04"
        >
          {modes.map((name, index) => (
            <button
              key={name}
              id={`octave-mode-${index}`}
              type="button"
              role="tab"
              tabIndex={mode === index ? 0 : -1}
              aria-selected={mode === index}
              aria-controls="octave-activity"
              onClick={() => setMode(index)}
              onKeyDown={event => {
                const next =
                  event.key === "ArrowRight"
                    ? (index + 1) % modes.length
                    : event.key === "ArrowLeft"
                      ? (index + modes.length - 1) % modes.length
                      : event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? modes.length - 1
                          : null;
                if (next === null) return;
                event.preventDefault();
                setMode(next);
                event.currentTarget.parentElement
                  ?.querySelectorAll("button")
                  [next]?.focus();
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div
          id="octave-activity"
          role="tabpanel"
          aria-labelledby={`octave-mode-${mode}`}
        >
          <div className="octave-controls">
            <h2>
              {practice
                ? "Tìm tám nốt Đô"
                : mode === 1
                  ? "Đô trầm và Đô cao"
                  : guidedOctave
                    ? "Từ Đô tìm các nốt khác"
                    : "Các nốt Đô trên đàn Piano"}
            </h2>
            {!guidedOctave && (
              <label>
                Chuyển vùng đàn{" "}
                <select
                  value={region}
                  onChange={event => setRegion(Number(event.target.value))}
                >
                  {regions.map((label, index) => (
                    <option key={label} value={index}>
                      {label}
                      {mode === 1 &&
                        [" · Trầm", " · Trung", " · Cao", " · Cao"][index]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <p>
            {practice
              ? "Hãy tìm các nốt Đô từ C1 đến C8."
              : mode === 1
                ? "Các nốt Đô có cùng tên nhưng âm thanh thay đổi từ trầm đến cao."
                : guidedOctave
                  ? "Khi biết vị trí Đô, em có thể tìm các nốt còn lại trên những phím trắng."
                  : "Chạm một nốt Đô để nghe và chọn làm mốc."}
          </p>
          {guidedOctave && (
            <p className="octave-symbols">C – D – E – F – G – A – B – C</p>
          )}
          <div
            ref={viewport}
            className={`piano-scroll octave-scroll${guidedOctave ? " octave-zoom" : ""}`}
          >
            <Keyboard
              full={!guidedOctave}
              octave={guidedOctave ? "discovery" : undefined}
              octaveStart={landmark}
              group={0}
              enabled={active}
              volume={volume}
              selectable={practice}
              concealNoteNames={practice}
              selected={
                practice
                  ? selected
                  : guidedOctave
                    ? [
                        landmark,
                        landmark + 12,
                        ...(heard === null ? [] : [heard]),
                      ]
                    : [...cNotes]
              }
              labeledNotes={!practice && !guidedOctave ? cNotes : undefined}
              onChoose={choose}
            />
          </div>
          {mode === 0 && (
            <div className="octave-feedback">
              <p aria-live="polite">
                {guidedOctave
                  ? reference
                    ? `${reference.name.replace(/\d+$/, "")} (${symbols[reference.midi % 12]})`
                    : `Mốc ${cName(landmark)}`
                  : landmark === 108
                    ? "C8 là nốt cao nhất. Chọn một nốt Đô thấp hơn để xem quãng tám kế tiếp."
                    : ""}
              </p>
              <div className="task-actions">
                <button
                  type="button"
                  disabled={!guidedOctave && landmark === 108}
                  onClick={() => {
                    setHeard(null);
                    setZoom(!guidedOctave);
                  }}
                >
                  {guidedOctave
                    ? "Về bàn phím 88 phím"
                    : `Tìm nốt từ ${cName(landmark)}`}
                </button>
              </div>
            </div>
          )}
          {practice && (
            <div className="octave-feedback">
              <p aria-live="polite">
                {selected.length}/8 {feedback}
              </p>
              <div className="task-actions">
                <button
                  type="button"
                  disabled={selected.length !== cNotes.length}
                  onClick={check}
                >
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
        </div>
      </section>
    </>
  );
}
