import React, { useState } from "react";
import { Keyboard } from "./keyboard";

const names = ["Đô", "Rê", "Mi", "Fa", "Sol", "La", "Si"];
const symbols = ["C", "D", "E", "F", "G", "A", "B"];
const answers = [64, 67, 71];

export function NaturalNotesLesson({
  active,
  volume,
  onComplete,
}: {
  active: boolean;
  volume: number;
  onComplete?: () => void;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<"correct" | "incorrect" | null>(null);

  function choose(note: number) {
    setResult(null);
    setSelected(current =>
      current.includes(note)
        ? current.filter(value => value !== note)
        : [...current, note]
    );
  }

  return (
    <div className="natural-lesson">
      <section className="teaching-card natural-symbols">
        <h2>Tên nốt và ký hiệu quốc tế</h2>
        <table>
          <tbody>
            <tr>
              <th scope="row">Tên nốt</th>
              {names.map(name => (
                <td key={name}>{name}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">Ký hiệu</th>
              {symbols.map(symbol => (
                <td key={symbol}>{symbol}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </section>
      <section className="teaching-card natural-repeat">
        <h2>Quy luật lặp lại</h2>
        <p>Sau Si là Đô. Cùng tên nốt, mỗi quãng tám bên phải nghe cao hơn.</p>
        <Keyboard
          octave="repeat"
          group={0}
          silent
          selected={[48, 60, 72, 84]}
        />
      </section>
      <section
        className="teaching-card natural-practice"
        aria-labelledby="find-notes-title"
      >
        <div className="natural-practice-copy">
          <h2 id="find-notes-title">Tìm các phím Mi, Sol, Si</h2>
          <ul className="note-landmarks">
            <li>
              <b>Đô</b> ← nhóm 2
            </li>
            <li>
              Nhóm 2 → <b>Mi</b>
            </li>
            <li>
              <b>Sol</b> giữa phím đen 1 và 2 của nhóm 3
            </li>
            <li>
              Nhóm 3 → <b>Si</b>
            </li>
          </ul>
          <div className="natural-result" role="status">
            Đã chọn {selected.length} / 3 phím.
            {result === "correct" &&
              " Chính xác! Em đã tìm đúng Mi, Sol và Si."}
            {result === "incorrect" &&
              " Chưa chính xác. Hãy quan sát lại vị trí các phím."}
          </div>
          <div className="task-actions">
            <button
              className="natural-check"
              type="button"
              disabled={!active}
              onClick={() => {
                const correct =
                  selected.length === answers.length &&
                  answers.every(note => selected.includes(note));
                setResult(correct ? "correct" : "incorrect");
                if (correct) onComplete?.();
              }}
            >
              Kiểm tra
            </button>
            <button
              className="natural-retry"
              type="button"
              disabled={!active}
              onClick={() => {
                setSelected([]);
                setResult(null);
              }}
            >
              Thử lại
            </button>
          </div>
        </div>
        <div className="natural-keyboard-wrap">
          <Keyboard
            octave="practice"
            group={0}
            enabled={active}
            volume={volume}
            selected={selected}
            onChoose={choose}
          />
        </div>
      </section>
    </div>
  );
}
