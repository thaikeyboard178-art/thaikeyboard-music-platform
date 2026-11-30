import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
} from "react";
import {
  List,
  SlidersHorizontal,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
  Piano,
  Square,
} from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { academyPath, lessonPath } from "./paths";
import type { LessonDefinition, LessonMetadata } from "./lesson-definition";
import { BookContents } from "./book-contents";
import { bookPageLink, bookPlan, type BookPage } from "./book-plan";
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
  glossaryTitles,
  PianoTool,
  PianoToolSettings,
  ToolsMenu,
  type GlossaryTool,
  type PianoScrollPositions,
  type PianoSettings,
  type Tool,
} from "./player-tools";
import {
  FloatingLayer,
  FloatingWindow,
  type FloatingTool,
} from "./floating-window";
import {
  MasterMuteButton,
  MasterVolumeSlider,
  usePlayerVolume,
  type PlayerVolume,
} from "./player-volume";
import {
  createMetronomeTransport,
  MetronomeTransportContext,
  useTempoMetronome,
} from "./tempo-metronome";
import { MetronomeTool } from "./metronome-tool";
import type { MetronomeMeter } from "./metronome-meters";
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
  name: "contents" | "tools" | GlossaryTool;
  returnToTools?: GlossaryTool;
  focusTool?: GlossaryTool;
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
    (requested !== null &&
      !lesson.pages.some(
        page => page.id === requested && page.status === "available"
      ))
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
      <PlayerSession
        lesson={lesson}
        master={master}
        bookLessons={registry.published.filter(
          item => item.bookId === lesson.bookId
        )}
      />
    </AcademyStorage>
  );
}

export function PianoAcademyPlayer({ lesson }: { lesson: LessonDefinition }) {
  const master = usePlayerVolume();
  return <PlayerSession lesson={lesson} master={master} />;
}

type PlayerSessionProps = {
  lesson: LessonDefinition;
  master: PlayerVolume;
  bookLessons?: readonly LessonMetadata[];
};

function PlayerSession({ lesson, master, bookLessons }: PlayerSessionProps) {
  const [metronome] = useState(createMetronomeTransport);
  const [keyboards] = useState(() => new Set<() => void>());
  const releaseKeyboards = useCallback(() => {
    for (const release of keyboards) release();
  }, [keyboards]);
  const stopAudio = useCallback(() => {
    metronome.stop();
    releaseKeyboards();
  }, [metronome, releaseKeyboards]);

  useLayoutEffect(() => () => metronome.dispose(), [metronome]);

  return (
    <MetronomeTransportContext.Provider value={metronome}>
      <PlayerKeyboardReleases.Provider value={keyboards}>
        <LessonPlayer
          lesson={lesson}
          master={master}
          bookLessons={bookLessons}
          stopAudio={stopAudio}
          releaseKeyboards={releaseKeyboards}
        />
      </PlayerKeyboardReleases.Provider>
    </MetronomeTransportContext.Provider>
  );
}

function LessonPlayer({
  lesson,
  master,
  bookLessons = [lesson],
  stopAudio,
  releaseKeyboards,
}: PlayerSessionProps & {
  stopAudio: () => void;
  releaseKeyboards: () => void;
}) {
  const search = useSearch();
  const [, navigate] = useLocation();
  const path = lessonPath(lesson);
  const params = new URLSearchParams(search);
  const requested = params.get("page");
  const restart = params.get("start") === "1";
  const reviewRequested = params.get("review") === "quiz";
  const resume = params.get("resume") === "1" || reviewRequested;
  const { stores, progress, quiz, checkingIdentity } =
    useAcademyStorage(lesson);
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
  const [floating, setFloating] = useState({
    piano: { open: false, minimized: false },
    metronome: { open: false, minimized: false },
  });
  const [front, setFront] = useState<FloatingTool>("piano");
  const [portrait, setPortrait] = useState(
    () => window.matchMedia?.(rotateGuideMedia).matches ?? false
  );
  const [shortcuts, setShortcuts] = useState(true);
  const [pianoSettings, setPianoSettings] = useState<PianoSettings>(() =>
    window.matchMedia?.("(pointer: coarse)").matches
      ? { ...defaultPianoSettings, mode: "compact" }
      : defaultPianoSettings
  );
  const pianoScrollPositions = useRef<PianoScrollPositions>({});
  const widePiano = pianoSettings.mode === "wide";
  function changePianoSettings(change: Partial<PianoSettings>) {
    setPianoSettings(previous => ({ ...previous, ...change }));
  }
  const [toolBpm, setToolBpm] = useState(60);
  const [toolMeter, setToolMeter] = useState<MetronomeMeter>("4/4");
  const clock = useTempoMetronome({
    active: floating.metronome.open && !portrait,
    bpm: toolBpm,
    volume: master.level,
    meter: toolMeter,
  });
  const container = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const reader = useRef<HTMLElement>(null);
  const panelBody = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const toolsButton = useRef<HTMLButtonElement>(null);
  const floatingOpeners = useRef<Partial<Record<FloatingTool, HTMLElement>>>(
    {}
  );
  const focusRequest = useRef<{
    tool: FloatingTool;
    target: "window" | "opener";
  } | null>(null);

  const leaveScreen = useCallback(() => {
    stopAudio();
    setPanel(null);
  }, [stopAudio]);

  function pauseLessonAudio() {
    // The floating clock remains controllable in the toolbar or in the open dialog.
    if (clock.playing) releaseKeyboards();
    else stopAudio();
  }

  function openPanel(name: Panel["name"], trigger?: HTMLElement) {
    pauseLessonAudio();
    if (!panel)
      opener.current =
        trigger ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null);
    setPanel({ name });
  }

  function openTool(tool: Tool) {
    if (typeof tool === "number") {
      setPanel({ name: tool, returnToTools: tool });
    } else {
      openFloating(tool);
    }
  }

  function openFloating(tool: FloatingTool, trigger?: HTMLElement) {
    floatingOpeners.current[tool] = trigger ?? toolsButton.current ?? undefined;
    focusRequest.current = { tool, target: "window" };
    setFront(tool);
    setFloating(state => ({
      ...state,
      [tool]: {
        open: true,
        minimized: tool === "metronome" && state.metronome.minimized,
      },
    }));
    setPanel(null);
  }

  function floatingWindow(tool: FloatingTool) {
    return container.current?.querySelector<HTMLElement>(
      `[data-floating-tool="${tool}"]`
    );
  }

  function closeFloating(tool: FloatingTool) {
    if (tool === "metronome") clock.stop();
    focusRequest.current = { tool, target: "opener" };
    setFloating(state => ({
      ...state,
      [tool]: { ...state[tool], open: false },
    }));
  }

  function dismissTopPanel() {
    if (panel?.returnToTools === undefined) {
      setPanel(null);
      return;
    }
    setPanel({ name: "tools", focusTool: panel.returnToTools });
  }

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element || checkingIdentity) return;
    if (!panel) {
      if (element.open) element.close();
      const trigger = opener.current;
      opener.current = null;
      const request = focusRequest.current;
      focusRequest.current = null;
      if (request?.target === "window") {
        floatingWindow(request.tool)
          ?.querySelector<HTMLButtonElement>(".floating-handle")
          ?.focus({ preventScroll: true });
      } else if (request?.target === "opener") {
        const launcher = floatingOpeners.current[request.tool];
        if (launcher?.isConnected) launcher.focus({ preventScroll: true });
        if (document.activeElement !== launcher)
          toolsButton.current?.focus({ preventScroll: true });
      } else if (trigger?.isConnected) {
        trigger.focus({ preventScroll: true });
      }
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
  }, [panel, floating, checkingIdentity]);

  useEffect(() => {
    const media = window.matchMedia?.(rotateGuideMedia);
    function rotate() {
      setPortrait(media?.matches ?? false);
      if (media?.matches) leaveScreen();
    }
    media?.addEventListener?.("change", rotate);
    window.addEventListener("pagehide", leaveScreen);
    return () => {
      media?.removeEventListener?.("change", rotate);
      window.removeEventListener("pagehide", leaveScreen);
    };
  }, [leaveScreen]);
  useEffect(() => {
    stores.progress.visit(lesson.pages[page].id);
    // Browsing in another tab updates persisted resume without moving this tab.
  }, [stores.progress]);
  useEffect(() => {
    const explicit = lesson.pages.findIndex(item => item.id === requested);
    if (explicit >= 0) {
      leaveScreen();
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
    leaveScreen,
  ]);
  function go(n: number) {
    pauseLessonAudio();
    setPanel(null);
    const from = lesson.pages[page];
    const to = lesson.pages[n].id;
    if (from.completion === "exercise") stores.progress.visit(to);
    else stores.progress.navigate(from.id, to);
    setPage(n);
    reader.current?.scrollTo(0, 0);
  }
  const item = lesson.pages[page];
  const bookPages = bookPlan(bookLessons);
  const current = bookPages.find(
    entry => entry.lesson === lesson && entry.pageId === item.id
  )!;
  const readable = bookPages.filter(entry => entry.available);
  const currentIndex = readable.indexOf(current);
  const previous = readable[currentIndex - 1];
  const following = readable[currentIndex + 1];
  const pageCount = bookPages.length;
  const displayNumber = String(current.bookPageNumber).padStart(2, "0");
  function goTo(target: BookPage | undefined) {
    if (!target?.available || target === current) return;
    if (target.lesson === lesson) {
      go(lesson.pages.findIndex(entry => entry.id === target.pageId));
    } else {
      leaveScreen();
      navigate(bookPageLink(target));
    }
  }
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
          "input, textarea, select, [contenteditable], dialog, .pa-keys, .floating-window, [role=menu], [role=tablist]"
        )
      )
        return;
      switch (e.key.toLowerCase()) {
        case "arrowright":
          goTo(following);
          break;
        case "arrowleft":
          goTo(previous);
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
  }, [
    page,
    panel,
    master,
    shortcuts,
    clock.playing,
    current,
    previous,
    following,
    navigate,
  ]);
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
        <strong className="focus-title">
          {current.bookPageNumber !== item.pageNumber
            ? `${displayNumber}. `
            : ""}
          {item.focusTitle ?? item.title}
        </strong>
        <div
          className="page-controls"
          role="group"
          aria-label="Điều hướng trang"
        >
          <button
            aria-label="Trang trước"
            disabled={!previous}
            onClick={() => goTo(previous)}
          >
            <ChevronLeft />
          </button>
          <label className="page-picker">
            <span>
              Trang {displayNumber} / {pageCount}
            </span>
            <select
              aria-label="Chọn trang"
              value={current.bookPageNumber - 1}
              onChange={e => goTo(bookPages[Number(e.target.value)])}
            >
              {readable.map(p => (
                <option key={p.bookPageNumber} value={p.bookPageNumber - 1}>
                  Trang {String(p.bookPageNumber).padStart(2, "0")} · {p.title}
                </option>
              ))}
            </select>
            <progress
              aria-label="Vị trí trong sách"
              value={current.bookPageNumber}
              max={pageCount}
            />
          </label>
          <button
            aria-label="Trang sau"
            disabled={!following}
            onClick={() => goTo(following)}
          >
            <ChevronRight />
          </button>
        </div>
        <button
          className="edge right"
          ref={toolsButton}
          aria-label="Công cụ"
          onClick={event => openPanel("tools", event.currentTarget)}
        >
          <SlidersHorizontal />
        </button>
        <div className="player-actions">
          {clock.playing && (
            <button
              type="button"
              className="player-control metronome-stop"
              aria-label="Dừng metronome nổi"
              title="Dừng metronome nổi"
              onClick={() => {
                clock.stop();
                toolsButton.current?.focus({ preventScroll: true });
              }}
            >
              <Square aria-hidden="true" />
            </button>
          )}
          <MasterMuteButton master={master} className="player-control" />
          <MasterVolumeSlider master={master} className="player-level" />
          <LessonScreenControl
            buttonRef={fullButton}
            container={container}
            onExit={leaveScreen}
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
        {item.status === "available" && item.completion !== "exercise" && (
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
                  bookPageNumber={
                    bookPages.find(
                      entry =>
                        entry.lesson === lesson &&
                        entry.pageId === definition.id
                    )?.bookPageNumber
                  }
                  active={active}
                  volume={master.level}
                  progress={progress}
                  openQuiz={
                    openQuiz &&
                    lesson.completionPolicy.type === "all-pages-and-quiz" &&
                    lesson.completionPolicy.pageId === definition.id
                  }
                  onPass={() => {
                    stores.progress.passExercise(definition.id);
                    if (definition.completion === "exercise")
                      stores.progress.mark(definition.id, true);
                  }}
                  next={() => go(Math.min(index + 1, lesson.pages.length - 1))}
                  onPage={id => {
                    const target = lesson.pages.findIndex(
                      candidate => candidate.id === id
                    );
                    if (target >= 0) go(target);
                  }}
                  openPiano={trigger => openFloating("piano", trigger)}
                  explain={openPanel}
                />
              )}
            </article>
          );
        })}
      </main>
      <FloatingLayer>
        {bounds =>
          (["piano", "metronome"] as const).map(tool => (
            <FloatingWindow
              key={tool}
              tool={tool}
              bounds={bounds}
              open={floating[tool].open && !portrait}
              minimized={floating[tool].minimized}
              wide={tool === "piano" && widePiano}
              front={front === tool}
              onRaise={() => setFront(tool)}
              onMinimize={() =>
                setFloating(state => ({
                  ...state,
                  [tool]: { ...state[tool], minimized: !state[tool].minimized },
                }))
              }
              onClose={() => closeFloating(tool)}
              titleAction={
                tool === "piano" && (
                  <button
                    type="button"
                    className="piano-mode"
                    aria-label={
                      widePiano
                        ? "Chuyển sang Piano gọn"
                        : "Chuyển sang Piano rộng"
                    }
                    onClick={() =>
                      changePianoSettings({
                        mode: widePiano ? "compact" : "wide",
                      })
                    }
                  >
                    {widePiano ? "Gọn" : "Rộng"}
                  </button>
                )
              }
              toolbar={
                tool === "piano" &&
                widePiano && (
                  <PianoToolSettings
                    settings={pianoSettings}
                    changeSettings={changePianoSettings}
                  />
                )
              }
              minimizedAction={
                tool === "metronome" &&
                clock.playing && (
                  <button
                    type="button"
                    className="floating-action metronome-stop"
                    aria-label="Dừng metronome"
                    title="Metronome đang phát · Dừng"
                    onClick={() => {
                      clock.stop();
                      floatingWindow(tool)
                        ?.querySelector<HTMLButtonElement>(".floating-handle")
                        ?.focus({ preventScroll: true });
                    }}
                  >
                    <Square aria-hidden="true" />
                  </button>
                )
              }
            >
              {tool === "piano" ? (
                <PianoTool
                  master={master}
                  settings={pianoSettings}
                  changeSettings={changePianoSettings}
                  scrollPositions={pianoScrollPositions}
                />
              ) : (
                <MetronomeTool
                  bpm={toolBpm}
                  setBpm={setToolBpm}
                  meter={toolMeter}
                  setMeter={setToolMeter}
                  clock={clock}
                />
              )}
            </FloatingWindow>
          ))
        }
      </FloatingLayer>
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
          if (panel && !dialog.current?.open) setPanel(null);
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
                  ? glossaryTitles[panel.name]
                  : ""}
          </h2>
          <div className="panel-actions">
            {clock.playing && (
              <button
                type="button"
                className="metronome-stop"
                aria-label="Dừng metronome nổi"
                title="Dừng metronome nổi"
                onClick={() => {
                  clock.stop();
                  closeButton.current?.focus({ preventScroll: true });
                }}
              >
                <Square aria-hidden="true" />
              </button>
            )}
            {panel?.returnToTools !== undefined && (
              <button type="button" onClick={dismissTopPanel}>
                Về Công cụ
              </button>
            )}
            <button
              type="button"
              ref={closeButton}
              aria-label="Đóng"
              onClick={() => setPanel(null)}
            >
              <X aria-hidden="true" />
            </button>
          </div>
        </header>
        <div className="panel-body" ref={panelBody}>
          {panel?.name === "contents" ? (
            <BookContents
              lessons={bookLessons}
              pages={bookPages}
              current={current}
              onPage={target => {
                if (target === current) setPanel(null);
                else goTo(target);
              }}
            />
          ) : panel?.name === "tools" ? (
            <ToolsMenu
              open={openTool}
              shortcuts={shortcuts}
              setShortcuts={setShortcuts}
            />
          ) : typeof panel?.name === "number" ? (
            <BlackKeyGlossary group={panel.name} />
          ) : null}
        </div>
      </dialog>
    </div>
  );
}
