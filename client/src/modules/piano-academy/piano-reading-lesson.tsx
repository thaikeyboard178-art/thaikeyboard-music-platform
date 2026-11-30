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
import type { PageRendererProps } from "./lesson-definition";
import { LessonHeading } from "./lesson-heading";
import { navigateLessonTabs } from "./lesson-tabs";
import { rotateGuideMedia } from "./lesson-screen";
import { MetronomeTransportContext } from "./tempo-metronome";
import { usePianoReadingPlayback } from "./piano-reading-playback";
import { ReadingNoteSymbol, ReadingSystem } from "./piano-reading-notation";
import {
  givenNotes,
  practiceExercises,
  readingNotes,
  scoreOne,
  scoreTwo,
  type NoteBeats,
  type ReadingNote,
} from "./piano-reading-scores";
import "./piano-reading-lesson.css";

const valuesTabs = [
  { id: "values", label: "Trường độ" },
  { id: "meter", label: "Nhịp 2/4" },
  { id: "sample", label: "Bài mẫu 01" },
] as const;
const readingTabs = [
  { id: "sample", label: "Bài mẫu 02" },
  { id: "practice", label: "Tự luyện" },
] as const;
type Tab = (typeof valuesTabs | typeof readingTabs)[number]["id"];
const durationLabel = { 1: "Nốt đen", 2: "Nốt trắng" } as const;
const durationHelp = "Vì sao nốt trắng kéo dài hai phách?";

export function PianoReadingLesson({
  page,
  bookPageNumber = page.pageNumber,
  active,
  volume,
  progress,
  onPass,
  introduceValues = false,
}: PageRendererProps & { introduceValues?: boolean }) {
  const titleId = useId();
  const tabs = introduceValues ? valuesTabs : readingTabs;
  const [tab, setTab] = useState<Tab>(tabs[0].id);
  const [exercise, setExercise] = useState(0);
  const [practiced, setPracticed] = useState<number[]>([]);
  const practice = tab === "practice";
  const score = introduceValues
    ? scoreOne
    : practice
      ? practiceExercises[exercise].score
      : scoreTwo;
  const notes = useMemo(() => readingNotes(score), [score]);
  const [bpm, setBpm] = useState(60);
  const [system, setSystem] = useState<0 | 1>(0);
  const [showFingering, setShowFingering] = useState(true);
  const [selected, setSelected] = useState<ReadingNote | null>(null);
  const [listened, setListened] = useState<NoteBeats[]>([]);
  const [durationAnswer, setDurationAnswer] = useState<NoteBeats | null>(null);
  const [meterAnswer, setMeterAnswer] = useState<NoteBeats | null>(null);
  const [explored, setExplored] = useState(false);
  const [help, setHelp] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const metronome = useContext(MetronomeTransportContext);
  const playback = usePianoReadingPlayback(active && !help, volume);

  const complete = progress.passedExercisePageIds.includes(page.id);
  const qualified =
    explored &&
    (introduceValues
      ? listened.length === 2 && durationAnswer === 2 && meterAnswer === 1
      : practiced.length === practiceExercises.length);
  const playingScore = playback.kind === "score";
  const visibleSystem =
    playingScore && playback.note ? Math.floor(playback.note.bar / 4) : system;
  const confirmedExercise = practiced.includes(exercise);
  const showingScore = tab === "sample" || practice;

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
      setHelp(false);
      return;
    }
    const portrait = window.matchMedia?.(rotateGuideMedia);
    const rotate = () => {
      if (portrait?.matches) setHelp(false);
    };
    portrait?.addEventListener?.("change", rotate);
    return () => portrait?.removeEventListener?.("change", rotate);
  }, [active, help]);

  function changeTab(next: Tab) {
    if (next === tab) return;
    playback.stop();
    setTab(next);
    if (!introduceValues) {
      setSystem(0);
      setSelected(null);
    }
  }

  function changeExercise(next: number) {
    if (next === exercise) return;
    playback.stop();
    setExercise(next);
    setSystem(0);
    setSelected(null);
  }

  function explain(button: HTMLButtonElement) {
    playback.stop();
    // Match the existing lesson dialogs: a floating Stop control is covered.
    metronome?.stop();
    opener.current = button;
    setHelp(true);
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
      if (introduceValues || score === scoreTwo) setExplored(true);
      setSystem(1);
    });
  }

  function chooseNote(note: ReadingNote) {
    setSelected(note);
    setSystem(note.bar < 4 ? 0 : 1);
    void playback.play("audition", [note], bpm);
    if (tab === "sample") setExplored(true);
  }

  const clearPlayback = () => {
    setSystem(visibleSystem === 1 ? 1 : 0);
    playback.stop();
  };

  return (
    <section className="piano-reading">
      <LessonHeading
        number={bookPageNumber}
        title={page.title}
        intro={page.text}
      />
      <div className="reading-navigation">
        <div
          role="tablist"
          className="reading-tabs"
          aria-label="Nội dung luyện đọc Piano"
          onKeyDown={navigateLessonTabs}
        >
          {tabs.map(item => (
            <button
              key={item.id}
              id={titleId + item.id}
              type="button"
              role="tab"
              aria-controls={titleId + "-panel"}
              aria-selected={tab === item.id}
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => changeTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        {practice && (
          <div
            className="reading-practice-controls"
            role="group"
            aria-label="Chọn và xác nhận bài tập"
          >
            {practiceExercises.map((item, index) => (
              <button
                key={item.label}
                type="button"
                aria-pressed={exercise === index}
                aria-description={
                  practiced.includes(index)
                    ? "Đã xác nhận luyện tập"
                    : undefined
                }
                onClick={() => changeExercise(index)}
              >
                {item.label}
                {practiced.includes(index) && (
                  <span aria-hidden="true"> ✓</span>
                )}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={confirmedExercise}
              disabled={confirmedExercise}
              onClick={() =>
                setPracticed(previous =>
                  previous.includes(exercise)
                    ? previous
                    : [...previous, exercise]
                )
              }
            >
              Tôi đã luyện tập
            </button>
          </div>
        )}
        {complete && !practice && (
          <span className="reading-done" role="status">
            Đã học xong trang này.
          </span>
        )}
      </div>
      <div
        id={titleId + "-panel"}
        role="tabpanel"
        aria-labelledby={titleId + tab}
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
        {showingScore && (
          <>
            <div className="reading-score-controls">
              <h2>{score.title}</h2>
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
                onClick={event => explain(event.currentTarget)}
              >
                <CircleHelp aria-hidden="true" />
                <span>{durationHelp}</span>
              </button>
            </div>
            {!introduceValues && (
              <p className="reading-note-reminder">
                Bạn nhớ đọc tên nốt nhạc trước khi đàn nhé!
              </p>
            )}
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
              />
            ))}
            <div className="reading-score-notes">
              <p className="reading-fingering-guide">
                Tay phải: Đô dùng ngón 1, Rê dùng ngón 2, Mi dùng ngón 3.
              </p>
              {practice && (
                <span className="reading-practice-count" role="status">
                  Đã xác nhận {practiced.length}/{practiceExercises.length} bài
                </span>
              )}
              {(playingScore ? playback.note : selected) && (
                <span role="status">
                  {playingScore ? "Đang phát" : "Đã chọn"} ·{" "}
                  {describe(playingScore ? playback.note! : selected!)}
                </span>
              )}
            </div>
            {practice &&
              (complete ? (
                <p className="reading-done" role="status">
                  Đã học xong trang này.
                </p>
              ) : (
                practiced.length === practiceExercises.length && (
                  <p className="reading-intro">
                    Bạn đã xác nhận đủ ba bài. Hãy khám phá Bài mẫu 02 để hoàn
                    thành trang.
                  </p>
                )
              ))}
          </>
        )}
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
          setHelp(false);
        }}
        onKeyDown={event => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          setHelp(false);
        }}
      >
        <header>
          <h2 id={titleId + "-help"}>{durationHelp}</h2>
          <button ref={close} type="button" onClick={() => setHelp(false)}>
            Đóng
          </button>
        </header>
        <p>
          Nốt trắng có trường độ bằng hai nốt đen. Trong nhịp 2/4, một nốt trắng
          chiếm trọn một ô nhịp.
        </p>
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
