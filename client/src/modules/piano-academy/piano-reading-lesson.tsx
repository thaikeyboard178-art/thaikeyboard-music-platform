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
const practiceQuestions = [
  { prompt: "Chạm nốt Mi giữ hai phách ở hệ thứ nhất.", answer: "1-0" },
  { prompt: "Chạm nốt Đô giữ hai phách ở hệ thứ hai.", answer: "7-0" },
] as const;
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
  const score = introduceValues ? scoreOne : scoreTwo;
  const notes = useMemo(() => readingNotes(score), [score]);
  const tabs = introduceValues ? valuesTabs : readingTabs;
  const [tab, setTab] = useState<Tab>(tabs[0].id);
  const [bpm, setBpm] = useState(60);
  const [system, setSystem] = useState<0 | 1>(0);
  const [showFingering, setShowFingering] = useState(true);
  const [selected, setSelected] = useState<ReadingNote | null>(null);
  const [listened, setListened] = useState<NoteBeats[]>([]);
  const [durationAnswer, setDurationAnswer] = useState<NoteBeats | null>(null);
  const [meterAnswer, setMeterAnswer] = useState<NoteBeats | null>(null);
  const [explored, setExplored] = useState(false);
  const [checkpoint, setCheckpoint] = useState<0 | 1>(0);
  const [readingAnswer, setReadingAnswer] = useState<string | null>(null);
  const [read, setRead] = useState(false);
  const [help, setHelp] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const prompt = useRef<HTMLParagraphElement>(null);
  const metronome = useContext(MetronomeTransportContext);
  const playback = usePianoReadingPlayback(active && !help, volume);

  const complete = progress.passedExercisePageIds.includes(page.id);
  const qualified =
    explored &&
    (introduceValues
      ? listened.length === 2 && durationAnswer === 2 && meterAnswer === 1
      : read);
  const playingScore = playback.kind === "score";
  const visibleSystem =
    playingScore && playback.note ? Math.floor(playback.note.bar / 4) : system;
  const practice = practiceQuestions[checkpoint];
  const correctReading = readingAnswer === practice.answer;
  const showingScore = tab === "sample" || tab === "practice";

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
    if (next === "practice") setSystem(checkpoint);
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
      setExplored(true);
      setSystem(tab === "practice" ? checkpoint : 1);
    });
  }

  function chooseNote(note: ReadingNote) {
    setSelected(note);
    setSystem(note.bar < 4 ? 0 : 1);
    void playback.play("audition", [note], bpm);
    if (tab === "sample") setExplored(true);
    if (tab === "practice" && !correctReading) {
      setReadingAnswer(note.id);
      if (checkpoint === 1 && note.id === practice.answer) setRead(true);
    }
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
        {complete && (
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
            {tab === "practice" && (
              <div className="reading-practice">
                <p ref={prompt} tabIndex={-1}>
                  <strong>{practice.prompt}</strong>
                </p>
                {readingAnswer && <Feedback correct={correctReading} />}
                {correctReading && checkpoint === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      playback.stop();
                      setCheckpoint(1);
                      setSystem(1);
                      setReadingAnswer(null);
                      prompt.current?.focus({ preventScroll: true });
                    }}
                  >
                    Câu tiếp theo
                  </button>
                )}
              </div>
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
              {(playingScore ? playback.note : selected) && (
                <span role="status">
                  {playingScore ? "Đang phát" : "Đã chọn"} ·{" "}
                  {describe(playingScore ? playback.note! : selected!)}
                </span>
              )}
            </div>
            {tab === "practice" && (
              <p className="reading-intro">
                Nhìn khuông, đọc tên nốt và đếm hai phách mỗi ô. Nghe mẫu khi
                cần rồi tập đàn theo công cụ Metronome.
              </p>
            )}
          </>
        )}
        {playback.error && (
          <p role="status">Chưa phát được mẫu Piano. Em hãy thử lại.</p>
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
      {correct ? "Đúng rồi!" : "Chưa đúng. Em thử lại nhé."}
    </span>
  );
}

function describe(note: ReadingNote) {
  return `Ô ${note.bar + 1} · ${note.pitch} · ${note.beats} phách`;
}
