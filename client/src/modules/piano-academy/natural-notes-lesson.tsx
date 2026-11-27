import React, { useState } from "react";
import { Keyboard } from "./keyboard";

const names = ["Đô", "Rê", "Mi", "Fa", "Sol", "La", "Si"];
const symbols = ["C", "D", "E", "F", "G", "A", "B"];
const answers = [64, 67, 71];

export function NaturalNotesLesson({ active, volume }: { active: boolean; volume: number }) {
  const [heard, setHeard] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<"correct" | "incorrect" | null>(null);

  function choose(note: number) {
    if (result === "correct") return;
    if (!selected.includes(note) && selected.length >= 3) return;
    setResult(null);
    setSelected(current => current.includes(note)
      ? current.filter(value => value !== note)
      : [...current, note]);
  }

  return (
    <div className="natural-lesson natural-revision">
      <section className="natural-discovery">
        <h2>Bảy nốt nhạc</h2>
        <p>Trong âm nhạc có bảy tên nốt cơ bản.</p>
        <Keyboard discovery group={0} enabled={active} volume={volume}
          selected={heard === null ? [] : [heard]} onChoose={setHeard} />
      </section>
      <section className="natural-symbols">
        <h2>Tên nốt và ký hiệu quốc tế</h2>
        <table>
          <tbody>
            <tr><th scope="row">Tên nốt</th>{names.map(name => <td key={name}>{name}</td>)}</tr>
            <tr><th scope="row">Ký hiệu</th>{symbols.map(symbol => <td key={symbol}>{symbol}</td>)}</tr>
          </tbody>
        </table>
      </section>
      <section className="natural-repeat">
        <h2>Quy luật lặp lại</h2>
        <p>Sau Si, chuỗi tiếp tục bằng Đô ở âm vực cao hơn.</p>
        <Keyboard octave="repeat" group={0} silent selected={[60, 72]} />
      </section>
      <section className="natural-practice" aria-labelledby="find-notes-title">
        <div className="natural-practice-copy">
          <h2 id="find-notes-title">Tìm các phím Mi, Sol, Si</h2>
          <p>Chạm vào đúng ba phím Mi (E), Sol (G) và Si (B).</p>
          <div className="natural-result" role="status">
            Đã chọn {selected.length}/3 phím.
            {result === "correct" && " Chính xác! Em đã tìm đúng Mi, Sol và Si."}
            {result === "incorrect" && " Chưa chính xác. Hãy quan sát lại vị trí các phím."}
          </div>
          <div className="natural-actions">
            <button className="natural-check" type="button" disabled={!active || result === "correct"}
              onClick={() => setResult(answers.every(note => selected.includes(note)) ? "correct" : "incorrect")}>
              Kiểm tra
            </button>
            <button className="natural-retry" type="button" disabled={!active}
              onClick={() => { setSelected([]); setResult(null); }}>
              Thử lại
            </button>
          </div>
        </div>
        <div className="natural-keyboard-wrap">
          <Keyboard octave="practice" group={0} enabled={active} volume={volume}
            selected={selected} onChoose={choose} />
        </div>
      </section>
    </div>
  );
}
