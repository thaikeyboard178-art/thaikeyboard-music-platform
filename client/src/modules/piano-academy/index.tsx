import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
} from "react";
import {
  BookOpen,
  List,
  SlidersHorizontal,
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
import { PlayerKeyboardReleases } from "./keyboard";
import {
  LessonScreenControl,
  RotateGuide,
  rotateGuideMedia,
} from "./lesson-screen";
import {
  BlackKeyGlossary,
  defaultPianoSettings,
  PianoTool,
  ToolsMenu,
  toolTitles,
  type Tool,
} from "./player-tools";
import {
  MasterMuteButton,
  MasterVolumeSlider,
  usePlayerVolume,
  type PlayerVolume,
} from "./player-volume";
import {
  createMetronomeTransport,
  MetronomeTransportContext,
} from "./tempo-metronome";
import { MetronomeTool } from "./metronome-tool";
import "./style.css";
import "./keyboard-lesson.css";
import "./player-tools.css";
import { getLessonCompletionStatus } from "./lesson-progress";
import {
  AcademyStorage,
  UnsavedProgress,
  useAcademyStorage,
} from "./academy-storage";
type Panel = {
  name: "contents" | "tools" | Tool;
  returnToTools?: Tool;
  focusTool?: Tool;
};

export default function PianoAcademy({
  registry = lessonRegistry,
}: {
  registry?: ReturnType<typeof createLessonRegistry>;
} = {}) {
  const [location] = useLocation();
  const master = usePlayerVolume();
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
      <PlayerSession lesson={lesson} master={master} />
    </AcademyStorage>
  );
}

export function PianoAcademyPlayer({ lesson }: { lesson: LessonDefinition }) {
  const master = usePlayerVolume();
  return <PlayerSession lesson={lesson} master={master} />;
}

type PlayerSessionProps = { lesson: LessonDefinition; master: PlayerVolume };

function PlayerSession({ lesson, master }: PlayerSessionProps) {
  const [metronome] = useState(createMetronomeTransport);
  const [keyboards] = useState(() => new Set<() => void>());
  const stopAudio = useCallback(() => {
    metronome.stop();
    for (const release of keyboards) release();
  }, [metronome, keyboards]);

  useLayoutEffect(() => () => metronome.dispose(), [metronome]);

  return (
    <MetronomeTransportContext.Provider value={metronome}>
      <PlayerKeyboardReleases.Provider value={keyboards}>
        <LessonPlayer lesson={lesson} master={master} stopAudio={stopAudio} />
      </PlayerKeyboardReleases.Provider>
    </MetronomeTransportContext.Provider>
  );
}

function LessonPlayer({
  lesson,
  master,
  stopAudio,
}: PlayerSessionProps & { stopAudio: () => void }) {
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
  const [panel, setPanel] = useState<Panel | null>(null);
  const [shortcuts, setShortcuts] = useState(true);
  const [pianoSettings, setPianoSettings] = useState(defaultPianoSettings);
  const [toolBpm, setToolBpm] = useState(60);
  const container = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const reader = useRef<HTMLElement>(null);
  const panelBody = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const closePanels = useCallback(() => {
    stopAudio();
    setPanel(null);
  }, [stopAudio]);

  function openPanel(name: Panel["name"], trigger?: HTMLElement) {
    stopAudio();
    if (!panel)
      opener.current =
        trigger ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null);
    setPanel({ name });
  }

  function openTool(tool: Tool) {
    stopAudio();
    setPanel({ name: tool, returnToTools: tool });
  }

  function dismissTopPanel() {
    if (panel?.returnToTools === undefined) {
      closePanels();
      return;
    }
    stopAudio();
    setPanel({ name: "tools", focusTool: panel.returnToTools });
  }

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!panel) {
      if (element.open) element.close();
      const trigger = opener.current;
      opener.current = null;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      return;
    }
    if (!element.open) element.showModal();
    if (panelBody.current) panelBody.current.scrollTop = 0;
    const target =
      panel.focusTool === undefined
        ? closeButton.current
        : element.querySelector<HTMLButtonElement>(
            `[data-tool="${panel.focusTool}"]`
          );
    target?.focus({ preventScroll: true });
  }, [panel]);

  useEffect(() => {
    const media = window.matchMedia?.(rotateGuideMedia);
    function rotate() {
      if (media?.matches) closePanels();
    }
    media?.addEventListener?.("change", rotate);
    window.addEventListener("pagehide", closePanels);
    return () => {
      media?.removeEventListener?.("change", rotate);
      window.removeEventListener("pagehide", closePanels);
    };
  }, [closePanels]);
  useEffect(() => {
    stores.progress.visit(lesson.pages[page].id);
    // Browsing in another tab updates persisted resume without moving this tab.
  }, [stores.progress]);
  useEffect(() => {
    const explicit = lesson.pages.findIndex(item => item.id === requested);
    if (explicit >= 0) {
      closePanels();
      stores.progress.visit(lesson.pages[explicit].id);
      setPage(explicit);
    }
    if (restart || resume || requested !== null)
      navigate(path, { replace: true });
  }, [
    lesson,
    path,
    restart,
    resume,
    requested,
    navigate,
    stores.progress,
    closePanels,
  ]);
  function go(n: number) {
    closePanels();
    stores.progress.navigate(lesson.pages[page].id, lesson.pages[n].id);
    setPage(n);
    reader.current?.scrollTo(0, 0);
  }
  const item = lesson.pages[page];
  const fullButton = useRef<HTMLButtonElement>(null);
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
          master.toggleMute();
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [page, panel, master, shortcuts]);
  return (
    <div className="pa pa-focus" ref={container}>
      <header className="bar">
        <nav>
          <button
            className="edge left"
            aria-label="Mục lục"
            onClick={event => openPanel("contents", event.currentTarget)}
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
          onClick={event => openPanel("tools", event.currentTarget)}
        >
          <SlidersHorizontal />
        </button>
        <div className="player-actions">
          <MasterMuteButton master={master} className="player-control" />
          <MasterVolumeSlider master={master} className="player-level" />
          <LessonScreenControl
            buttonRef={fullButton}
            container={container}
            onExit={closePanels}
          />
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
                  volume={master.level}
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
                  openPiano={trigger => openPanel("piano", trigger)}
                  explain={openPanel}
                />
              )}
            </article>
          );
        })}
      </main>
      <dialog
        ref={dialog}
        className={
          "panel " +
          (typeof panel?.name === "number" ? "middle" : (panel?.name ?? ""))
        }
        onCancel={event => {
          event.preventDefault();
          dismissTopPanel();
        }}
        onClose={() => {
          if (panel && !dialog.current?.open) closePanels();
        }}
        onClick={event => {
          if (event.target === dialog.current) {
            const r = dialog.current.getBoundingClientRect();
            if (
              event.clientX < r.left ||
              event.clientX > r.right ||
              event.clientY < r.top ||
              event.clientY > r.bottom
            )
              dismissTopPanel();
          }
        }}
        aria-labelledby="pa-panel-title"
      >
        <header>
          <h2 id="pa-panel-title">
            {panel?.name === "contents"
              ? "Mục lục"
              : panel?.name === "tools"
                ? "Bộ công cụ"
                : panel
                  ? toolTitles[panel.name]
                  : ""}
          </h2>
          <div className="panel-actions">
            {panel?.returnToTools !== undefined && (
              <button type="button" onClick={dismissTopPanel}>
                Về Công cụ
              </button>
            )}
            <button
              type="button"
              ref={closeButton}
              aria-label="Đóng"
              onClick={closePanels}
            >
              <X aria-hidden="true" />
            </button>
          </div>
        </header>
        <div className="panel-body" ref={panelBody}>
          {panel?.name === "contents" ? (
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
          ) : panel?.name === "tools" ? (
            <ToolsMenu
              open={openTool}
              master={master}
              shortcuts={shortcuts}
              setShortcuts={setShortcuts}
            />
          ) : panel?.name === "piano" ? (
            <PianoTool
              master={master}
              settings={pianoSettings}
              changeSettings={change =>
                setPianoSettings(previous => ({ ...previous, ...change }))
              }
            />
          ) : panel?.name === "metronome" ? (
            <MetronomeTool bpm={toolBpm} setBpm={setToolBpm} master={master} />
          ) : typeof panel?.name === "number" ? (
            <BlackKeyGlossary group={panel.name} />
          ) : null}
        </div>
      </dialog>
    </div>
  );
}
