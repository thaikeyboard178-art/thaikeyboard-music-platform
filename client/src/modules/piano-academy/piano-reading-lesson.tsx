import React, {
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CircleHelp } from "lucide-react";
import { UnsavedProgress } from "./academy-storage";
import { useReadingPractice } from "./reading-practice";
import type { PageRendererProps } from "./lesson-definition";
import { LessonHeading } from "./lesson-heading";
import { navigateLessonTabs } from "./lesson-tabs";
import { rotateGuideMedia } from "./lesson-screen";
import { MetronomeTransportContext } from "./tempo-metronome";
import { usePianoReadingPlayback } from "./piano-reading-playback";
import { ReadingNoteSymbol, ReadingSystem } from "./piano-reading-notation";
import {
  givenNotes,
  firstLeftScore,
  leftPracticeExercises,
  practiceExercises,
  readingNotes,
  scoreOne,
  type NoteBeats,
  type ReadingNote,
  type ReadingHand,
  type RequiredPracticeId,
} from "./piano-reading-scores";
import "./piano-reading-lesson.css";

const valuesTabs = [
  { id: "values", label: "Trường độ" },
  { id: "meter", label: "Nhịp 2/4" },
  { id: "sample", label: "Bài tập" },
] as const;
const optionalTab = { id: "random", label: "Bài tập bổ sung" } as const;
type Tab = (typeof valuesTabs)[number]["id"] | RequiredPracticeId | "random";
type ReadingDialog = { kind: "duration" } | { kind: "replace"; id: string };
const durationLabel = { 1: "Nốt đen", 2: "Nốt trắng" } as const;
const durationHelp = "Vì sao nốt trắng kéo dài hai phách?";

export function PianoReadingLesson({
  page,
  bookPageNumber = page.pageNumber,
  active,
  volume,
  progress,
  onPass,
  mode = "practice",
  hand = "right",
}: PageRendererProps & {
  mode?: "values" | "first" | "practice";
  hand?: ReadingHand;
}) {
  const titleId = useId();
  const introduceValues = mode === "values";
  const first = mode === "first";
  const exercises = hand === "left" ? leftPracticeExercises : practiceExercises;
  const tabs = introduceValues ? valuesTabs : [...exercises, optionalTab];
  const [tab, setTab] = useState<Tab>(first ? "sample" : tabs[0].id);
  const { store, snapshot, persistent } = useReadingPractice(
    hand,
    mode === "practice"
  );
  const exercise = exercises.find(item => item.id === tab);
  const random = snapshot?.random;
  const randomTab = tab === "random";
  const score = first
    ? firstLeftScore
    : tab === "sample"
      ? scoreOne
      : randomTab
        ? random?.score
        : exercise?.score;
  const notes = useMemo(() => (score ? readingNotes(score) : []), [score]);
  const [bpm, setBpm] = useState(60);
  const [system, setSystem] = useState<0 | 1>(0);
  const [showFingering, setShowFingering] = useState(true);
  const [selected, setSelected] = useState<ReadingNote | null>(null);
  const [listened, setListened] = useState<NoteBeats[]>([]);
  const [durationAnswer, setDurationAnswer] = useState<NoteBeats | null>(null);
  const [meterAnswer, setMeterAnswer] = useState<NoteBeats | null>(null);
  const [explored, setExplored] = useState(false);
  const [help, setHelp] = useState<ReadingDialog | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const metronome = useContext(MetronomeTransportContext);
  const playback = usePianoReadingPlayback(active && !help, volume);

  const complete = progress.passedExercisePageIds.includes(page.id);
  const confirmed: readonly RequiredPracticeId[] =
    complete && mode === "practice"
      ? exercises.map(item => item.id)
      : (snapshot?.confirmed ?? []);
  const qualified = introduceValues
    ? explored &&
      listened.length === 2 &&
      durationAnswer === 2 &&
      meterAnswer === 1
    : mode === "practice" &&
      confirmed.length === exercises.length &&
      (snapshot?.saved || !persistent);
  const playingScore = playback.kind === "score";
  const visibleSystem =
    playingScore && playback.note ? Math.floor(playback.note.bar / 4) : system;
  const confirmedExercise = exercise && confirmed.includes(exercise.id);
  const randomId = random?.id;
  const visibleRandom = useRef(randomId);

  useLayoutEffect(() => {
    if (randomTab && visibleRandom.current !== randomId) {
      playback.stop();
      setSystem(0);
      setSelected(null);
    }
    visibleRandom.current = randomId;
  }, [randomTab, randomId, playback.stop]);

  useEffect(() => {
    if (active && !complete && qualified) onPass();
  }, [active, complete, onPass, qualified]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (active && help) {
      if (!element.open) element.showModal();
      close.current?.focus({ preventScroll: true });
    } else {
      if (element.open) element.close();
      if (active) opener.current?.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [active, help]);

  useEffect(() => {
    if (!help) return;
    if (!active) {
      setHelp(null);
      return;
    }
    const portrait = window.matchMedia?.(rotateGuideMedia);
    const rotate = () => {
      if (portrait?.matches) setHelp(null);
    };
    portrait?.addEventListener?.("change", rotate);
    return () => portrait?.removeEventListener?.("change", rotate);
  }, [active, help]);

  function changeTab(next: Tab) {
    if (next === tab) return;
    playback.stop();
    if (next === "random") store?.openSupplement();
    setTab(next);
    if (!introduceValues) {
      setSystem(0);
      setSelected(null);
    }
  }

  function openDialog(button: HTMLButtonElement, content: ReadingDialog) {
    playback.stop();
    // Match the existing lesson dialogs: a floating Stop control is covered.
    metronome?.stop();
    opener.current = button;
    setHelp(content);
  }

  function createNewSupplement(button: HTMLButtonElement) {
    if (!random) {
      store?.openSupplement();
      return;
    }
    if (random.practiced) {
      openDialog(button, { kind: "replace", id: random.id });
      return;
    }
    playback.stop();
    store?.replaceSupplement(random.id);
  }

  function listenDuration(beats: NoteBeats) {
    void playback.play("audition", [givenNotes[beats]], 60, () =>
      setListened(previous =>
        previous.includes(beats) ? previous : [...previous, beats]
      )
    );
  }

  function listenScore() {
    setSystem(0);
    void playback.play("score", notes, bpm, () => {
      if (introduceValues) setExplored(true);
      setSystem(1);
    });
  }

  function chooseNote(note: ReadingNote) {
    setSelected(note);
    setSystem(note.bar < 4 ? 0 : 1);
    void playback.play("audition", [note], bpm);
    if (introduceValues && tab === "sample") setExplored(true);
  }

  const clearPlayback = () => {
    setSystem(visibleSystem === 1 ? 1 : 0);
    playback.stop();
  };

  return (
    <section
      className={
        introduceValues
          ? "piano-reading"
          : "piano-reading reading-exercise-page"
      }
    >
      <LessonHeading
        number={bookPageNumber}
        title={page.title}
        intro={first ? "" : page.text}
      />
      <div className="reading-navigation">
        {first ? (
          <>
            <p className="reading-hand-placement">{page.text}</p>
            <div className="reading-practice-controls">
              <button type="button" disabled={complete} onClick={onPass}>
                {complete ? "Đã luyện" : "Tôi đã luyện tập"}
              </button>
            </div>
          </>
        ) : (
          <div
            role="tablist"
            className="reading-tabs"
            aria-label="Nội dung luyện đọc Piano"
            onKeyDown={navigateLessonTabs}
          >
            {tabs.map(item => {
              const required = "score" in item;
              const done = required && confirmed.includes(item.id);
              return (
                <button
                  key={item.id}
                  id={titleId + item.id}
                  type="button"
                  role="tab"
                  aria-controls={titleId + "-panel"}
                  aria-selected={tab === item.id}
                  aria-description={
                    required
                      ? done
                        ? "Bắt buộc · Đã luyện"
                        : "Bắt buộc · Chưa luyện"
                      : item.id === "random"
                        ? "Không bắt buộc"
                        : undefined
                  }
                  tabIndex={tab === item.id ? 0 : -1}
                  onClick={() => changeTab(item.id)}
                >
                  {item.label}
                  {done && <span aria-hidden="true"> ✓</span>}
                </button>
              );
            })}
          </div>
        )}
        {exercise && (
          <div className="reading-practice-controls">
            <button
              type="button"
              disabled={confirmedExercise}
              onClick={() => store?.confirm(exercise.id)}
            >
              {confirmedExercise ? "Đã luyện" : "Tôi đã luyện tập"}
            </button>
          </div>
        )}
        {randomTab && (
          <div className="reading-practice-controls">
            <button
              type="button"
              onClick={event => createNewSupplement(event.currentTarget)}
            >
              Tạo bài mới
            </button>
            {random && (
              <button
                type="button"
                disabled={random.practiced}
                onClick={() => store?.confirmSupplement(random.id)}
              >
                {random.practiced ? "Đã luyện" : "Tôi đã luyện bài này"}
              </button>
            )}
          </div>
        )}
        {complete && introduceValues && (
          <span className="reading-done" role="status">
            Đã học xong trang này.
          </span>
        )}
      </div>
      <div
        id={titleId + "-panel"}
        role={first ? undefined : "tabpanel"}
        aria-labelledby={first ? undefined : titleId + tab}
      >
        {tab === "values" && (
          <>
            <div className="reading-concepts">
              {([1, 2] as const).map(beats => (
                <section key={beats}>
                  <ReadingNoteSymbol beats={beats} />
                  <div>
                    <h2>
                      {durationLabel[beats]} · {beats} phách
                    </h2>
                    <p>
                      Bấm một lần, giữ {beats === 1 ? "một phách" : "hai phách"}
                      .
                    </p>
                  </div>
                  <button
                    aria-pressed={playback.note?.id === givenNotes[beats].id}
                    type="button"
                    onClick={() => listenDuration(beats)}
                  >
                    Nghe {durationLabel[beats].toLowerCase()}
                  </button>
                </section>
              ))}
            </div>
            <p className="reading-intro">
              Trong ví dụ này, nốt đen là đơn vị phách. Nghe cả hai mẫu để so
              sánh.
            </p>
            <div className="reading-question">
              <strong>Nốt nào được giữ trong hai phách?</strong>
              {([1, 2] as const).map(beats => (
                <button
                  key={beats}
                  type="button"
                  aria-pressed={durationAnswer === beats}
                  onClick={() => setDurationAnswer(beats)}
                >
                  {durationLabel[beats]}
                </button>
              ))}
              {durationAnswer !== null && (
                <Feedback correct={durationAnswer === 2} />
              )}
            </div>
          </>
        )}
        {tab === "meter" && (
          <>
            <p className="reading-intro">
              Trong nhịp 2/4, mỗi ô nhịp có tổng trường độ bằng hai phách nốt
              đen.
            </p>
            <div className="reading-concepts reading-equations">
              <section aria-label="Hai nốt đen bằng hai phách">
                <ReadingNoteSymbol beats={1} />
                <span>+</span>
                <ReadingNoteSymbol beats={1} />
                <strong>= 2 phách</strong>
              </section>
              <section aria-label="Một nốt trắng bằng hai phách">
                <ReadingNoteSymbol beats={2} />
                <strong>= 2 phách</strong>
              </section>
            </div>
            <div className="reading-question">
              <strong>Nếu ô đã có một nốt đen, còn thiếu mấy phách?</strong>
              {([1, 2] as const).map(beats => (
                <button
                  key={beats}
                  type="button"
                  aria-pressed={meterAnswer === beats}
                  onClick={() => setMeterAnswer(beats)}
                >
                  {beats} phách
                </button>
              ))}
              {meterAnswer !== null && <Feedback correct={meterAnswer === 1} />}
            </div>
          </>
        )}
        {score && (
          <>
            <div className="reading-score-controls">
              <h2>
                {randomTab
                  ? "Không bắt buộc"
                  : exercise
                    ? "Bắt buộc"
                    : score.title}
              </h2>
              <div className="reading-playback-controls">
                <button
                  type="button"
                  className="reading-listen"
                  disabled={playingScore}
                  onClick={listenScore}
                >
                  Nghe mẫu
                </button>
                <button
                  type="button"
                  disabled={!playback.kind}
                  onClick={clearPlayback}
                >
                  Dừng
                </button>
                <label>
                  Tempo
                  <select
                    value={bpm}
                    disabled={playingScore}
                    onChange={event =>
                      setBpm(Number(event.currentTarget.value))
                    }
                  >
                    {[50, 55, 60, 65, 70, 75, 80, 85, 90].map(value => (
                      <option key={value} value={value}>
                        {value} BPM
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div
                className="reading-system-picker"
                role="group"
                aria-label="Chọn hệ nhạc"
              >
                {([0, 1] as const).map(index => (
                  <button
                    key={index}
                    type="button"
                    disabled={playingScore}
                    aria-pressed={visibleSystem === index}
                    onClick={() => setSystem(index)}
                  >
                    Ô {index * 4 + 1}–{index * 4 + 4}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowFingering(visible => !visible)}
              >
                {showFingering ? "Ẩn số ngón" : "Hiện số ngón"}
              </button>
              <button
                className="reading-help"
                type="button"
                aria-label={durationHelp}
                onClick={event =>
                  openDialog(event.currentTarget, { kind: "duration" })
                }
              >
                <CircleHelp aria-hidden="true" />
                <span>{durationHelp}</span>
              </button>
            </div>
            <p className="reading-note-reminder">
              Bạn nhớ đọc tên nốt nhạc trước khi đàn nhé!
            </p>
            {([0, 1] as const).map(index => (
              <ReadingSystem
                key={index}
                system={index}
                current={visibleSystem === index}
                notes={notes}
                selected={selected}
                playing={playingScore ? playback.note : null}
                showFingering={showFingering}
                onChoose={chooseNote}
                hand={hand}
              />
            ))}
            <div className="reading-score-notes">
              <p className="reading-fingering-guide">
                {hand === "left"
                  ? "Tay trái: Đô4 dùng ngón 1, Si3 dùng ngón 2, La3 dùng ngón 3."
                  : "Tay phải: Đô dùng ngón 1, Rê dùng ngón 2, Mi dùng ngón 3."}
              </p>
              {exercise && (
                <span className="reading-practice-count" role="status">
                  Đã xác nhận {confirmed.length}/{exercises.length} bài
                </span>
              )}
              {(playingScore ? playback.note : selected) && (
                <span role="status">
                  {playingScore ? "Đang phát" : "Đã chọn"} ·{" "}
                  {describe(playingScore ? playback.note! : selected!)}
                </span>
              )}
            </div>
            {complete && !introduceValues && (
              <p className="reading-done" role="status">
                Đã học xong trang này.
              </p>
            )}
          </>
        )}
        {snapshot && !snapshot.saved && <UnsavedProgress />}
        {playback.error && (
          <p role="status">Chưa phát được mẫu Piano. Bạn hãy thử lại.</p>
        )}
      </div>
      <dialog
        ref={dialog}
        className="panel middle reading-dialog"
        aria-labelledby={titleId + "-help"}
        onCancel={event => {
          event.preventDefault();
          setHelp(null);
        }}
        onKeyDown={event => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          setHelp(null);
        }}
      >
        {help?.kind === "replace" ? (
          <>
            <h2 id={titleId + "-help"}>Thay bài tập bổ sung?</h2>
            <p>Bạn đã luyện bài hiện tại. Bài mới sẽ thay thế bản nhạc này.</p>
            <div className="reading-dialog-actions">
              <button ref={close} type="button" onClick={() => setHelp(null)}>
                Giữ bài hiện tại
              </button>
              <button
                type="button"
                onClick={() => {
                  store?.replaceSupplement(help.id);
                  setHelp(null);
                }}
              >
                Tạo bài mới
              </button>
            </div>
          </>
        ) : (
          <>
            <header>
              <h2 id={titleId + "-help"}>{durationHelp}</h2>
              <button ref={close} type="button" onClick={() => setHelp(null)}>
                Đóng
              </button>
            </header>
            <p>
              Nốt trắng có trường độ bằng hai nốt đen. Trong nhịp 2/4, một nốt
              trắng chiếm trọn một ô nhịp.
            </p>
          </>
        )}
      </dialog>
    </section>
  );
}

function Feedback({ correct }: { correct: boolean }) {
  return (
    <span className="reading-feedback" data-correct={correct} role="status">
      {correct ? "Đúng rồi!" : "Chưa đúng. Bạn thử lại nhé."}
    </span>
  );
}

function describe(note: ReadingNote) {
  return `Ô ${note.bar + 1} · ${note.pitch} · ${note.beats} phách`;
}
