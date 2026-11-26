import React, { useState } from "react";
import { Keyboard, teachingKeys } from "./keyboard";

const naturalNotes = [
  ["Đô", "C"],
  ["Rê", "D"],
  ["Mi", "E"],
  ["Fa", "F"],
  ["Sol", "G"],
  ["La", "A"],
  ["Si", "B"],
] as const;
const expectedC = teachingKeys
  .filter(key => !key.black && key.midi % 12 === 0)
  .map(key => key.midi);

export function NaturalNotesLesson({
  active,
  volume,
}: {
  active: boolean;
  volume: number;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [lastPlayed, setLastPlayed] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [checked, setChecked] = useState(false);

  function choose(note: number) {
    setLastPlayed(note);
    setChecked(false);
    setFeedback("");
    setSelected(current =>
      current.includes(note)
        ? current.filter(value => value !== note)
        : [...current, note]
    );
  }

  function check() {
    setChecked(true);
    const found = [...selected].sort((a, b) => a - b);
    const target = [...expectedC].sort((a, b) => a - b);
    const correct =
      found.length === target.length &&
      found.every((note, i) => note === target[i]);
    setFeedback(
      correct
        ? "Chính xác! Đô đứng bên trái mỗi nhóm hai phím đen."
        : "Hãy chọn đủ các phím Đô đang thấy trên bàn phím."
    );
  }

  function retry() {
    setSelected([]);
    setLastPlayed(null);
    setChecked(false);
    setFeedback("");
  }

  const noteName = (midi: number) => {
    const chromaticNames = [
      "Đô",
      "Đô♯",
      "Rê",
      "Rê♯",
      "Mi",
      "Fa",
      "Fa♯",
      "Sol",
      "Sol♯",
      "La",
      "La♯",
      "Si",
    ];
    return `${chromaticNames[midi % 12]}${Math.floor(midi / 12) - 1}`;
  };

  return (
    <div
      className="natural-lesson"
      aria-label="Bảy nốt nhạc và quy luật lặp lại"
    >
      <div className="natural-heading">
        <p className="natural-kicker">Khám phá · Nghe · Tìm</p>
        <p className="natural-lead">
          Bảy nốt đi theo một vòng lặp: sau Si, chuỗi bắt đầu lại từ Đô.
        </p>
      </div>

      <div className="natural-note-row" aria-label="Bảy tên nốt tự nhiên">
        {naturalNotes.map(([solfege, letter], index) => (
          <span
            className={
              lastPlayed !== null &&
              lastPlayed % 12 === [0, 2, 4, 5, 7, 9, 11][index]
                ? "is-current"
                : ""
            }
            key={letter}
          >
            <b>{solfege}</b>
            <small>{letter}</small>
          </span>
        ))}
      </div>

      <div className="natural-cycle" aria-label="Hai chuỗi nốt liên tiếp">
        {[0, 1].map(cycle => (
          <div className="natural-cycle-row" key={cycle}>
            {naturalNotes.map(([solfege], index) => (
              <span
                className={index === 0 ? "cycle-do" : ""}
                key={`${cycle}-${solfege}`}
              >
                {solfege}
              </span>
            ))}
            <span className="cycle-repeat" aria-hidden="true">
              ↻
            </span>
          </div>
        ))}
        <p>Si → Đô · chuỗi bắt đầu lại</p>
      </div>

      <section className="natural-practice" aria-labelledby="find-do-title">
        <div className="natural-practice-copy">
          <div>
            <span className="natural-step">Thực hành</span>
            <h2 id="find-do-title">Tìm các phím Đô</h2>
          </div>
          <p>
            Chạm vào mọi phím Đô trên bàn phím. Mỗi phím sẽ phát tiếng Piano.
          </p>
          <div className="natural-result" aria-live="polite" role="status">
            {feedback ||
              (lastPlayed !== null
                ? `Đang nghe: ${noteName(lastPlayed)}`
                : `Đã chọn ${selected.length} phím`)}
          </div>
          <div className="natural-actions">
            <button
              type="button"
              className="natural-check"
              onClick={check}
              disabled={!active}
            >
              Kiểm tra
            </button>
            <button
              type="button"
              className="natural-retry"
              onClick={retry}
              disabled={!active}
            >
              Thử lại
            </button>
          </div>
        </div>
        <div className="natural-keyboard-wrap">
          <p className="natural-keyboard-hint">
            Đô nằm ngay bên trái nhóm hai phím đen.
          </p>
          <Keyboard
            group={0}
            volume={volume}
            enabled={active}
            teaching
            labels={false}
            selected={selected}
            onChoose={choose}
          />
          {checked && feedback.startsWith("Chính xác") && (
            <span className="natural-success" aria-label="Đáp án chính xác">
              ✓
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
