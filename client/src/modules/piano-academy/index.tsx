import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import {
  BookOpen,
  List,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
  Piano,
} from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { academyPath, lessonPath } from "./paths";
import type { LessonDefinition } from "./lesson-definition";
import { createLessonRegistry, lessonRegistry } from "./lesson-registry";
import { Keyboard } from "./keyboard";
import { LessonScreenControl, RotateGuide } from "./lesson-screen";
import "./style.css";
import "./keyboard-lesson.css";
import { getLessonCompletionStatus } from "./lesson-progress";
import {
  AcademyStorage,
  UnsavedProgress,
  useAcademyStorage,
} from "./academy-storage";
const terms = { 2: "Nhóm hai phím đen", 3: "Nhóm ba phím đen" };
const explanations = {
  2: "Tìm hai phím đen đứng cạnh nhau. Nhìn sang phải qua khoảng trống rộng hơn, em sẽ thấy một nhóm ba.",
  3: "Tìm ba phím đen đứng cạnh nhau. Qua khoảng trống tiếp theo, nhóm hai lại xuất hiện. Quy luật này lặp lại dọc bàn phím.",
};
function Instrument({
  volume,
  setVolume,
}: {
  volume: number;
  setVolume: (v: number) => void;
}) {
  const [group, setGroup] = useState(2),
    [labels, setLabels] = useState(false);
  const [zoom, setZoom] = useState(1),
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
export default function PianoAcademy({
  registry = lessonRegistry,
}: {
  registry?: ReturnType<typeof createLessonRegistry>;
} = {}) {
  const [location] = useLocation();
  const requested = new URLSearchParams(useSearch()).get("page");
  const lesson = registry.resolve(location);
  if (
    !lesson ||
    (requested !== null && !lesson.pages.some(page => page.id === requested))
  ) {
    return (
      <main>
        <h1>
          {lesson ? "Không tìm thấy trang học" : "Không tìm thấy bài học"}
        </h1>
        <Link href={academyPath}>Về Piano Academy</Link>
      </main>
    );
  }
  return (
    <AcademyStorage key={lessonPath(lesson)}>
      <PianoAcademyPlayer lesson={lesson} />
    </AcademyStorage>
  );
}

export function PianoAcademyPlayer({ lesson }: { lesson: LessonDefinition }) {
  const search = useSearch();
  const [, navigate] = useLocation();
  const path = lessonPath(lesson);
  const params = new URLSearchParams(search);
  const requested = params.get("page");
  const restart = params.get("start") === "1";
  const reviewRequested = params.get("review") === "quiz";
  const resume = params.get("resume") === "1" || reviewRequested;
  const { stores, progress, quiz } = useAcademyStorage(lesson);
  const [openQuiz] = useState(
    () =>
      reviewRequested &&
      getLessonCompletionStatus(lesson, progress, quiz.result) ===
        "quiz-required"
  );
  const [page, setPage] = useState(() => {
    const target =
      requested ??
      (restart
        ? lesson.pages[0].id
        : openQuiz && lesson.completionPolicy.type === "all-pages-and-quiz"
          ? lesson.completionPolicy.pageId
          : resume
            ? (stores.progress.nextPage(progress) ?? progress.lastVisitedPageId)
            : progress.lastVisitedPageId);
    return Math.max(
      0,
      lesson.pages.findIndex(item => item.id === target)
    );
  });
  const [panel, setPanel] = useState<Panel>(null);
  const [volume, setVolume] = useState(0.75);
  const [shortcuts, setShortcuts] = useState(true);
  const lastVolume = useRef(0.75);
  const container = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    reader = useRef<HTMLElement>(null);
  useEffect(() => {
    if (panel !== null) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  useEffect(() => {
    stores.progress.visit(lesson.pages[page].id);
    // Browsing in another tab updates persisted resume without moving this tab.
  }, [stores.progress]);
  useEffect(() => {
    const explicit = lesson.pages.findIndex(item => item.id === requested);
    if (explicit >= 0) {
      stores.progress.visit(lesson.pages[explicit].id);
      setPage(explicit);
    }
    if (restart || resume || requested !== null)
      navigate(path, { replace: true });
  }, [lesson, path, restart, resume, requested, navigate, stores.progress]);
  function go(n: number) {
    stores.progress.navigate(lesson.pages[page].id, lesson.pages[n].id);
    setPage(n);
    setPanel(null);
    reader.current?.scrollTo(0, 0);
  }
  const item = lesson.pages[page];
  const fullButton = useRef<HTMLButtonElement>(null);
  function toggleMute() {
    if (volume) {
      lastVolume.current = volume;
      setVolume(0);
    } else setVolume(lastVolume.current);
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        !shortcuts ||
        container.current?.closest("[inert]") ||
        panel !== null ||
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.shiftKey
      )
        return;
      const target = e.target;
      if (
        !(target instanceof HTMLElement) ||
        (target !== document.body && !container.current?.contains(target)) ||
        target.isContentEditable ||
        target.closest(
          "input, textarea, select, [contenteditable], dialog, .pa-keys, [role=menu], [role=tablist]"
        )
      )
        return;
      switch (e.key.toLowerCase()) {
        case "arrowright":
          go(Math.min(page + 1, lesson.pages.length - 1));
          break;
        case "arrowleft":
          go(Math.max(page - 1, 0));
          break;
        case "f":
          fullButton.current?.click();
          break;
        case "m":
          toggleMute();
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [page, panel, volume, shortcuts]);
  return (
    <div className="pa pa-focus" ref={container}>
      <header className="bar">
        <nav>
          <button
            className="edge left"
            aria-label="Mục lục"
            onClick={() => setPanel("contents")}
          >
            <List />
          </button>
        </nav>
        <div className="brand">
          <i>
            <Piano />
          </i>
          <span>
            THAIKEYBOARD<small>Piano Academy</small>
          </span>
        </div>
        <span className="volume">{lesson.book.playerLabel}</span>
        <strong className="lesson-name">{lesson.playerTitle}</strong>
        <strong className="focus-title">{item.focusTitle ?? item.title}</strong>
        <div
          className="page-controls"
          role="group"
          aria-label="Điều hướng trang"
        >
          <button
            aria-label="Trang trước"
            disabled={!page}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft />
          </button>
          <label className="page-picker">
            <span>
              Trang {page + 1} / {lesson.pages.length}
            </span>
            <select
              aria-label="Chọn trang"
              value={page}
              onChange={e => go(Number(e.target.value))}
            >
              {lesson.pages.map((p, i) => (
                <option key={p.id} value={i}>
                  Trang {i + 1} · {p.title}
                </option>
              ))}
            </select>
            <progress
              aria-label="Vị trí trong bài"
              value={page + 1}
              max={lesson.pages.length}
            />
          </label>
          <button
            aria-label="Trang sau"
            disabled={page === lesson.pages.length - 1}
            onClick={() => go(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <button
          className="edge right"
          aria-label="Công cụ"
          onClick={() => setPanel("tools")}
        >
          <SlidersHorizontal />
        </button>
        <div className="player-actions">
          <button
            className="player-control"
            aria-label={volume ? "Tắt tiếng" : "Bật tiếng"}
            title={volume ? "Tắt tiếng" : "Bật tiếng"}
            onClick={toggleMute}
          >
            {volume ? <Volume2 /> : <VolumeX />}
          </button>
          <input
            className="player-level"
            aria-label="Âm lượng Piano"
            type="range"
            min="0"
            max="100"
            value={Math.round(volume * 100)}
            onChange={e => setVolume(Number(e.target.value) / 100)}
          />
          <LessonScreenControl buttonRef={fullButton} container={container} />
          <Link
            className="player-control"
            href={academyPath}
            aria-label="Thoát bài học"
            title="Thoát bài học"
          >
            <LogOut />
          </Link>
        </div>
      </header>
      <RotateGuide />
      <main ref={reader}>
        {(!progress.saved || !quiz.saved) && <UnsavedProgress />}
        {item.status === "available" && (
          <div className="lesson-completion">
            <p className="mobile-lesson-intro">{item.text}</p>
            {progress.pages[item.id]?.status === "completed" ? (
              <>
                <button type="button" disabled>
                  Đã học xong ✓
                </button>
                <button
                  type="button"
                  onClick={() => stores.progress.mark(item.id, false)}
                >
                  Bỏ đánh dấu
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => stores.progress.mark(item.id, true)}
              >
                Đánh dấu đã học xong
              </button>
            )}
          </div>
        )}
        {lesson.pages.map((definition, index) => {
          const { Render } = definition;
          const active = page === index;
          return (
            <article
              key={definition.id}
              className={"keyboard-lesson " + definition.className}
              hidden={!active}
            >
              {definition.status === "pending" ? (
                <>
                  <h1>
                    Trang {index + 1} · {definition.title}
                  </h1>
                  <p>Chưa có nội dung</p>
                </>
              ) : (
                <Render
                  page={definition}
                  active={active}
                  volume={volume}
                  progress={progress}
                  openQuiz={
                    openQuiz &&
                    lesson.completionPolicy.type === "all-pages-and-quiz" &&
                    lesson.completionPolicy.pageId === definition.id
                  }
                  onPass={() => stores.progress.passExercise(definition.id)}
                  next={() => go(Math.min(index + 1, lesson.pages.length - 1))}
                  onPage={id => {
                    const target = lesson.pages.findIndex(
                      candidate => candidate.id === id
                    );
                    if (target >= 0) go(target);
                  }}
                  openPiano={() => setPanel("piano")}
                  explain={setPanel}
                />
              )}
            </article>
          );
        })}
      </main>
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
              <BookOpen /> {lesson.book.title}
            </h3>
            <p>{lesson.chapter.tocLabel}</p>
            <h3>{lesson.tocLabel}</h3>
            {lesson.pages.map((p, i) => {
              const title = `Trang ${String(i + 1).padStart(2, "0")} — ${p.title}`;
              const status = progress.pages[p.id]?.status;
              const symbol =
                status === "completed"
                  ? "✓"
                  : status === "skipped"
                    ? "✕"
                    : null;
              const description =
                status === "completed" ? "đã học xong" : "đã bỏ qua";
              return (
                <button
                  className="entry"
                  data-pending={p.status === "pending" ? true : undefined}
                  key={p.id}
                  aria-current={page === i ? "page" : undefined}
                  aria-label={symbol ? `${title}, ${description}` : title}
                  onClick={() => go(i)}
                >
                  <span>{title}</span>
                  {symbol && (
                    <span
                      aria-hidden="true"
                      className="lesson-page-symbol"
                      data-status={status}
                    >
                      {symbol}
                    </span>
                  )}
                </button>
              );
            })}
          </>
        ) : panel === "tools" ? (
          <>
            <button className="entry" onClick={() => setPanel("piano")}>
              <Piano /> Bàn phím ảo
            </button>
            <p className="audio-credit">
              Tiếng đàn:{" "}
              <a href="https://github.com/Tonejs/audio/tree/master/salamander">
                Salamander Grand Piano
              </a>{" "}
              · Alexander Holm ·{" "}
              <a href="https://creativecommons.org/licenses/by/3.0/">
                CC BY 3.0
              </a>
            </p>
            <label>
              <input
                type="checkbox"
                checked={shortcuts}
                onChange={e => setShortcuts(e.target.checked)}
              />{" "}
              Dùng phím tắt của Player
            </label>
            <p>
              Phím tắt: ← / → chuyển trang · F mở hoặc thu nhỏ Player · M
              bật/tắt tiếng · Esc đóng hộp thoại hoặc thoát chế độ tập trung.
            </p>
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
          <Instrument volume={volume} setVolume={setVolume} />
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
