import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import {
  BookOpen,
  List,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  X,
  Piano,
  Lightbulb,
  Music2,
  MapPin,
  Target,
  Headphones,
} from "lucide-react";
import { book } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { Keyboard } from "./keyboard";
import { KeyboardFigure } from "./keyboard-figure";
import "./style.css";
const lesson = book.chapters[0].lessons[0];
const terms = { 2: "Nhóm hai phím đen", 3: "Nhóm ba phím đen" };
const explanations = {
  2: "Tìm hai phím đen đứng cạnh nhau. Nhìn sang phải qua khoảng trống rộng hơn, em sẽ thấy một nhóm ba.",
  3: "Tìm ba phím đen đứng cạnh nhau. Qua khoảng trống tiếp theo, nhóm hai lại xuất hiện. Quy luật này lặp lại dọc bàn phím.",
};
function Instrument() {
  const [group, setGroup] = useState(2),
    [labels, setLabels] = useState(false);
  const [volume, setVolume] = useState(0.75),
    [zoom, setZoom] = useState(1),
    [region, setRegion] = useState(4);
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    function centre() {
      if (el)
        el.scrollLeft =
          ((region === 0 ? 0 : 2 + (region - 1) * 7) * el.scrollWidth) / 52 -
          el.clientWidth / 4;
    }
    centre();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(centre);
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [zoom, region]);
  return (
    <section className="instrument">
      <div className="piano-settings">
        <label>
          <input
            type="checkbox"
            checked={labels}
            onChange={e => setLabels(e.target.checked)}
          />{" "}
          Tên nốt
        </label>
        <label>
          Âm lượng{" "}
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(volume * 100)}
            onChange={e => setVolume(Number(e.target.value) / 100)}
          />
        </label>
        <label>
          Thu phóng{" "}
          <select value={zoom} onChange={e => setZoom(Number(e.target.value))}>
            {[1, 1.5, 2, 3].map(n => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </label>
        <label>
          Vùng đàn{" "}
          <select
            value={region}
            onChange={e => {
              setRegion(Number(e.target.value));
              if (
                viewport.current &&
                viewport.current.scrollWidth <= viewport.current.clientWidth
              )
                setZoom(2);
            }}
          >
            {Array.from({ length: 9 }, (_, n) => (
              <option value={n} key={n}>
                {n ? "Đô" + n : "La0"}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div ref={viewport} className="piano-scroll">
        <div
          style={{
            width: zoom * 100 + "%",
            minWidth: "calc(var(--min-white) * " + 52 * zoom + ")",
          }}
        >
          <Keyboard full volume={volume} group={group} labels={labels} />
        </div>
      </div>
      <div className="switches">
        <span>Đánh dấu</span>
        {[0, 2, 3].map(n => (
          <button
            key={n}
            aria-pressed={group === n}
            onClick={() => setGroup(n)}
          >
            {n ? n + " phím đen" : "Tắt"}
          </button>
        ))}
      </div>
    </section>
  );
}
type Panel = "contents" | "tools" | "piano" | 2 | 3 | null;
export default function PianoAcademy() {
  const [page, setPage] = useState(1),
    [panel, setPanel] = useState<Panel>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    reader = useRef<HTMLElement>(null);
  useEffect(() => {
    if (panel !== null) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  function go(n: number) {
    setPage(n);
    setPanel(null);
    reader.current?.scrollTo(0, 0);
  }
  const item = lesson.pages[page];
  return (
    <div className="pa">
      <header className="bar">
        <div className="brand">
          <i>
            <Piano />
          </i>
          <span>
            THAIKEYBOARD<small>Piano Academy</small>
          </span>
        </div>
        <span className="volume">Tập 1 – Căn bản nhập môn</span>
        <strong className="lesson-name">Bài 01. Làm quen với Piano</strong>
        <div className="reading">
          <span>
            Tiến độ đọc{" "}
            <b>{Math.round(((page + 1) / lesson.pages.length) * 100)}%</b>
          </span>
          <progress
            aria-label="Tiến độ đọc"
            value={page + 1}
            max={lesson.pages.length}
          />
        </div>
        <button
          className="edge right"
          aria-label="Công cụ"
          onClick={() => setPanel("tools")}
        >
          <SlidersHorizontal />
        </button>
      </header>
      <nav>
        <button
          className="edge left"
          aria-label="Mục lục"
          onClick={() => setPanel("contents")}
        >
          <List />
        </button>
      </nav>
      <main ref={reader}>
        <article>
          <h1>
            {page === 1 && <span aria-hidden="true">1. </span>}
            {item.title}
          </h1>
          {page === 1 ? (
            <>
              <div className="overview">
                <section>
                  <p className="intro">
                    Đàn Piano có phím trắng và phím đen. Các phím đen lặp lại
                    theo từng nhóm hai và nhóm ba dọc theo bàn phím.
                  </p>
                  <div className="concepts">
                    {([2, 3, 2, 3] as const).map((n, i) => (
                      <button
                        key={i}
                        aria-label={terms[n]}
                        onClick={() => setPanel(n)}
                      >
                        Nhóm
                        <br />
                        {n} phím đen
                        <i />
                      </button>
                    ))}
                  </div>
                  <Keyboard group={0} />
                </section>
                <aside className="tip">
                  <h2>
                    <Lightbulb /> Mẹo ghi nhớ
                  </h2>
                  <p>
                    Tìm hai phím đen đứng cạnh nhau. Nhìn sang phải, em sẽ thấy
                    nhóm ba, rồi lại đến nhóm hai.
                  </p>
                  <div className="sequence">
                    {[2, 3, 2].map((n, i) => (
                      <div key={i}>
                        <span>
                          {Array.from({ length: n }, (_, k) => (
                            <i key={k} />
                          ))}
                        </span>
                        <b>{n}</b>
                      </div>
                    ))}
                  </div>
                </aside>
              </div>
              <div className="cards">
                <section>
                  <h2>
                    <Music2 /> Bảy tên nốt nhạc
                  </h2>
                  <p>
                    Đô – Rê – Mi – Fa – Sol – La – Si. Sau Si, dãy nốt bắt đầu
                    lại từ Đô.
                  </p>
                  <KeyboardFigure />
                  <small className="sample">
                    <Headphones /> Nghe mẫu · Chưa khả dụng
                  </small>
                </section>
                <section>
                  <h2>
                    <MapPin /> Nốt Đô (C)
                  </h2>
                  <p>
                    Tìm nhóm hai phím đen. Phím trắng ngay bên trái phím đen đầu
                    tiên của nhóm là nốt Đô.
                  </p>
                  <div className="closeup">
                    <KeyboardFigure detail />
                  </div>
                </section>
              </div>
              <section className="practice">
                <h2>
                  <Target /> Thực hành ngay
                </h2>
                <div>
                  <p>
                    <b>1</b> Tìm nhóm hai và nhóm ba phím đen trên đàn thật.
                  </p>
                  <p>
                    <b>2</b> Tìm nốt Đô ở hai vị trí khác nhau rồi chơi từ Đô
                    đến Si.
                  </p>
                  <button onClick={() => setPanel("piano")}>
                    <Piano /> Bàn phím ảo
                  </button>
                </div>
              </section>
            </>
          ) : (
            <>
              <p>{item.text}</p>
              <Keyboard group={0} silent />
            </>
          )}
        </article>
      </main>
      <footer>
        <button
          aria-label="Trang trước"
          disabled={!page}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft /> Trang trước
        </button>
        <div>
          {lesson.pages.map((p, i) => (
            <i key={p.id} className={i === page ? "current" : ""} />
          ))}{" "}
          Trang {page + 1} / {lesson.pages.length}
        </div>
        <button
          aria-label="Trang sau"
          disabled={page === lesson.pages.length - 1}
          onClick={() => go(page + 1)}
        >
          Trang tiếp <ChevronRight />
        </button>
      </footer>
      <dialog
        ref={dialog}
        className={
          "panel " + (typeof panel === "number" ? "middle" : (panel ?? ""))
        }
        onClose={() => setPanel(null)}
        onClick={e => {
          if (e.target === dialog.current) {
            const r = dialog.current.getBoundingClientRect();
            if (
              e.clientX < r.left ||
              e.clientX > r.right ||
              e.clientY < r.top ||
              e.clientY > r.bottom
            )
              setPanel(null);
          }
        }}
        aria-labelledby="pa-panel-title"
      >
        <header>
          <h2 id="pa-panel-title">
            {panel === "contents"
              ? "Mục lục"
              : panel === "tools"
                ? "Bộ công cụ"
                : panel === "piano"
                  ? "Bàn phím ảo · A0–C8"
                  : panel
                    ? terms[panel]
                    : ""}
          </h2>
          <button aria-label="Đóng" onClick={() => setPanel(null)}>
            <X />
          </button>
        </header>
        {panel === "contents" ? (
          <>
            <h3>
              <BookOpen /> {book.title}
            </h3>
            <p>Chương 01 · {book.chapters[0].title}</p>
            <h3>Bài 01 · {lesson.title}</h3>
            {lesson.pages.map((p, i) => (
              <button
                className="entry"
                key={p.id}
                aria-current={page === i ? "page" : undefined}
                onClick={() => go(i)}
              >
                0{i + 1}　{p.title}
              </button>
            ))}
          </>
        ) : panel === "tools" ? (
          <>
            <button className="entry" onClick={() => setPanel("piano")}>
              <Piano /> Bàn phím ảo
            </button>
            <h3>Tra cứu kiến thức</h3>
            {([2, 3] as const).map(n => (
              <button className="entry" key={n} onClick={() => setPanel(n)}>
                {terms[n]} ›
              </button>
            ))}
            <p className="note">
              {[
                "Metronome",
                "Nghe mẫu",
                "Nhật ký bài học",
                "Nhận xét giáo viên",
              ].map(name => (
                <span key={name}>
                  {name}
                  <small>Chưa khả dụng</small>
                </span>
              ))}
            </p>
          </>
        ) : panel === "piano" ? (
          <Instrument />
        ) : typeof panel === "number" ? (
          <>
            <p>{explanations[panel]}</p>
            <Keyboard group={panel} silent />
          </>
        ) : null}
      </dialog>
    </div>
  );
}
