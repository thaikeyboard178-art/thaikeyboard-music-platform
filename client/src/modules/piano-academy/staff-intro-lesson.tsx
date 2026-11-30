import React, {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Keyboard, PlayerKeyboardReleases } from "./keyboard";
import type { PageRendererProps } from "./lesson-definition";
import { LessonHeading } from "./lesson-heading";
import { navigateLessonTabs } from "./lesson-tabs";
import { rotateGuideMedia } from "./lesson-screen";
import { PianoAudio } from "./piano-audio";
import { StaffNotation, staffStepLabel } from "./staff-notation";
import { MetronomeTransportContext } from "./tempo-metronome";
import "./staff-intro-lesson.css";

const tabs = [
  { id: "staff", label: "Khuông nhạc" },
  { id: "position", label: "Vị trí nốt" },
  { id: "treble", label: "Khóa Sol & Đô giữa" },
] as const;

const staffQuestions = [
  {
    prompt: "Chọn dòng kẻ số 3.",
    step: 4,
    explanation: "Đếm từ dòng dưới cùng lên. Dòng số 3 nằm giữa năm dòng kẻ.",
  },
  {
    prompt: "Chọn khe số 2.",
    step: 3,
    explanation: "Khe số 2 nằm giữa dòng số 2 và dòng số 3, tính từ dưới lên.",
  },
  {
    prompt: "Chọn dòng kẻ trên cùng.",
    step: 8,
    explanation: "Dòng dưới cùng là dòng số 1. Dòng trên cùng là dòng số 5.",
  },
] as const;

const positionQuestions = [
  {
    step: 4,
    answer: "Trên dòng",
    explanation: "Dòng dài của khuông đi qua tâm đầu nốt này.",
  },
  {
    step: 3,
    answer: "Trong khe",
    explanation: "Tâm đầu nốt này nằm giữa hai dòng của khuông.",
  },
  {
    step: -2,
    answer: "Dòng kẻ phụ",
    explanation: "Dòng ngắn dưới khuông đi qua tâm đầu nốt này.",
  },
] as const;

type PositionAnswer = (typeof positionQuestions)[number]["answer"];
type Help = {
  title: string;
  explanation: string;
  detail?: string;
  diagram: "count" | "ledger" | "middle-c";
};

const ledgerHelp =
  "Khi nốt nhạc nằm ngoài năm dòng kẻ, ta dùng những dòng ngắn bổ sung để xác định vị trí nốt.";
const middleCHelp =
  "Đô giữa C4 nằm trên dòng kẻ phụ đầu tiên bên dưới khuông khóa Sol.";
const middleCStep = -2;
const middleCMidi = 60;

function answerFeedback(answered: boolean, correct: boolean) {
  if (!answered) return "";
  return correct ? "Đúng rồi!" : "Chưa đúng. Bạn thử lại nhé.";
}

function useMiddleCSample(active: boolean, volume: number) {
  const [sample] = useState(() => new PianoAudio());
  const [lit, setLit] = useState(false);
  const [status, setStatus] = useState("");
  const requests = useRef(0);
  const releaseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  const releases = useContext(PlayerKeyboardReleases);

  const silence = useCallback(() => {
    requests.current++;
    clearTimeout(releaseTimer.current);
    sample.silence();
    setLit(false);
    setStatus("");
  }, [sample]);

  useLayoutEffect(() => sample.setVolume(volume), [sample, volume]);
  useLayoutEffect(() => {
    releases?.add(silence);
    return () => {
      releases?.delete(silence);
      requests.current++;
      clearTimeout(releaseTimer.current);
      sample.dispose();
    };
  }, [releases, sample, silence]);
  useLayoutEffect(() => {
    if (!active) silence();
  }, [active, silence]);
  useEffect(() => {
    function visibility() {
      if (document.hidden) silence();
    }
    window.addEventListener("blur", silence);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("blur", silence);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [silence]);

  function play() {
    if (!active) return;
    silence();
    const request = requests.current;
    setLit(true);
    void sample
      .press(middleCMidi, () => setStatus("Đang tải mẫu Piano…"))
      .then(result => {
        if (requests.current !== request) return;
        setStatus("");
        if (result !== "playing") {
          setLit(false);
          return;
        }
        releaseTimer.current = setTimeout(() => {
          if (requests.current !== request) return;
          sample.release(middleCMidi);
          setLit(false);
        }, 650);
      })
      .catch(() => {
        if (requests.current !== request) return;
        setLit(false);
        setStatus("Chưa phát được mẫu Piano. Hãy chạm lại.");
      });
  }

  return { play, lit, status };
}

export function StaffIntroLesson({
  page,
  bookPageNumber = page.pageNumber,
  active,
  progress,
  volume,
  onPass,
}: PageRendererProps) {
  const titleId = useId();
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("staff");
  const [exploredStep, setExploredStep] = useState<number | null>(null);
  const [staffQuiz, setStaffQuiz] = useState(false);
  const [hints, setHints] = useState(false);
  const [staffIndex, setStaffIndex] = useState(0);
  const [staffChoice, setStaffChoice] = useState<number | null>(null);
  const [positionIndex, setPositionIndex] = useState(0);
  const [positionChoice, setPositionChoice] = useState<PositionAnswer | null>(
    null
  );
  const [middleCQuiz, setMiddleCQuiz] = useState(false);
  const [middleCChoice, setMiddleCChoice] = useState<string | null>(null);
  const [help, setHelp] = useState<Help | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dialogClose = useRef<HTMLButtonElement>(null);
  const dialogOpener = useRef<HTMLButtonElement | null>(null);
  const questionHeading = useRef<HTMLHeadingElement>(null);
  const reported = useRef(false);
  const metronome = useContext(MetronomeTransportContext);
  const releases = useContext(PlayerKeyboardReleases);
  const sample = useMiddleCSample(
    active && tab === "treble" && !middleCQuiz,
    volume
  );

  const staffQuestion = staffQuestions[staffIndex];
  const staffCorrect = staffChoice === staffQuestion.step;
  const staffFinal = staffIndex === staffQuestions.length - 1;
  const positionQuestion = positionQuestions[positionIndex];
  const positionCorrect = positionChoice === positionQuestion.answer;
  const positionFinal = positionIndex === positionQuestions.length - 1;
  const middleCCorrect = middleCChoice === "B";
  const mastered =
    staffFinal &&
    staffCorrect &&
    positionFinal &&
    positionCorrect &&
    middleCCorrect;
  const complete = progress.passedExercisePageIds.includes(page.id) || mastered;

  useEffect(() => {
    if (
      active &&
      mastered &&
      !reported.current &&
      !progress.passedExercisePageIds.includes(page.id)
    ) {
      reported.current = true;
      onPass();
    }
  }, [active, mastered, onPass, page.id, progress.passedExercisePageIds]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (help && active) {
      if (!element.open) element.showModal();
      dialogClose.current?.focus({ preventScroll: true });
      return;
    }
    if (element.open) element.close();
    const opener = dialogOpener.current;
    dialogOpener.current = null;
    if (active && opener?.isConnected) opener.focus({ preventScroll: true });
  }, [help, active]);

  useEffect(() => {
    if (!help) return;
    if (!active) {
      setHelp(null);
      return;
    }
    const media = window.matchMedia?.(rotateGuideMedia);
    function dismissOnPortrait() {
      if (media?.matches) setHelp(null);
    }
    const dismiss = () => setHelp(null);
    media?.addEventListener?.("change", dismissOnPortrait);
    window.addEventListener("pagehide", dismiss);
    return () => {
      media?.removeEventListener?.("change", dismissOnPortrait);
      window.removeEventListener("pagehide", dismiss);
    };
  }, [active, help]);

  function showHelp(content: Help, opener: HTMLButtonElement) {
    for (const release of releases ?? []) release();
    metronome?.stop();
    dialogOpener.current = opener;
    setHelp(content);
  }

  function chooseStaffStep(step: number) {
    if (!staffQuiz) setExploredStep(step);
    else if (!staffCorrect) setStaffChoice(step);
  }

  function moveQuestion(change: () => void) {
    change();
    questionHeading.current?.focus({ preventScroll: true });
  }

  return (
    <section className="staff-intro">
      <div className="staff-intro-heading">
        <LessonHeading
          number={bookPageNumber}
          title={page.title}
          intro={page.text}
        />
      </div>
      <div
        className="staff-intro-tabs"
        role="tablist"
        aria-label="Nội dung làm quen với khuông nhạc"
        onKeyDown={navigateLessonTabs}
      >
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            id={titleId + "-" + id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={titleId + "-panel"}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        id={titleId + "-panel"}
        className="staff-intro-panel"
        role="tabpanel"
        aria-labelledby={titleId + "-" + tab}
        data-tab={tab}
      >
        {tab === "staff" && (
          <div className="staff-intro-content">
            <p className="staff-intro-knowledge">
              Khuông nhạc gồm 5 dòng kẻ và 4 khe. Các dòng kẻ và khe được đánh
              số thứ tự từ dưới lên trên.
            </p>
            <div className="staff-intro-visual">
              <StaffNotation
                notationLabel="Khuông nhạc năm dòng và bốn khe"
                selectedStep={staffQuiz ? staffChoice : exploredStep}
                onSelectStep={chooseStaffStep}
                showGuides={!staffQuiz || hints}
              />
            </div>
            <div className="staff-intro-controls">
              <h2 ref={questionHeading} tabIndex={-1}>
                {staffQuiz ? staffQuestion.prompt : "Khuông nhạc"}
              </h2>
              <p
                className="staff-intro-feedback"
                role="status"
                data-correct={
                  staffQuiz && staffChoice !== null ? staffCorrect : undefined
                }
              >
                {!staffQuiz
                  ? exploredStep === null
                    ? "Chạm vào một dòng hoặc khe."
                    : staffStepLabel(exploredStep)
                  : answerFeedback(staffChoice !== null, staffCorrect)}
              </p>
              <div className="staff-intro-actions">
                <button
                  type="button"
                  onClick={() =>
                    moveQuestion(() => {
                      setHints(false);
                      setStaffQuiz(!staffQuiz);
                    })
                  }
                >
                  {staffQuiz ? "Khám phá" : "Bắt đầu kiểm tra"}
                </button>
                {staffQuiz && (
                  <button
                    type="button"
                    onClick={() => setHints(!hints)}
                    aria-pressed={hints}
                  >
                    {hints ? "Ẩn gợi ý" : "Hiện gợi ý"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={event =>
                    showHelp(
                      {
                        title: "Cách đếm dòng và khe",
                        explanation:
                          "Khuông nhạc có 5 dòng kẻ và 4 khe. Ta đếm các dòng và khe từ dưới lên. Dòng dưới cùng là dòng số 1, khe dưới cùng là khe số 1.",
                        detail:
                          staffQuiz && staffChoice !== null
                            ? staffQuestion.explanation
                            : undefined,
                        diagram: "count",
                      },
                      event.currentTarget
                    )
                  }
                >
                  Vì sao?
                </button>
                {staffQuiz && staffCorrect && !staffFinal && (
                  <button
                    type="button"
                    onClick={() =>
                      moveQuestion(() => {
                        setStaffChoice(null);
                        setHints(false);
                        setStaffIndex(staffIndex + 1);
                      })
                    }
                  >
                    Tiếp theo
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "position" && (
          <div className="staff-intro-content">
            <div className="staff-intro-visual">
              <StaffNotation
                notationLabel="Một nốt trên khuông nhạc"
                notes={[{ step: positionQuestion.step }]}
              />
            </div>
            <div className="staff-intro-controls">
              <h2 ref={questionHeading} tabIndex={-1}>
                Nốt nằm ở đâu?
              </h2>
              <div
                className="staff-intro-actions staff-intro-answers"
                aria-label="Vị trí của nốt"
                role="group"
              >
                {positionQuestions.map(({ answer }) => (
                  <button
                    key={answer}
                    type="button"
                    aria-pressed={positionChoice === answer}
                    onClick={() => {
                      if (!positionCorrect) setPositionChoice(answer);
                    }}
                  >
                    {answer}
                  </button>
                ))}
              </div>
              <p
                className="staff-intro-feedback"
                role="status"
                data-correct={
                  positionChoice !== null ? positionCorrect : undefined
                }
              >
                {answerFeedback(positionChoice !== null, positionCorrect)}
              </p>
              <div className="staff-intro-actions">
                <button
                  type="button"
                  onClick={event =>
                    showHelp(
                      {
                        title: "Dòng kẻ phụ",
                        explanation: ledgerHelp,
                        diagram: "ledger",
                        detail:
                          positionChoice === null
                            ? undefined
                            : positionQuestion.explanation,
                      },
                      event.currentTarget
                    )
                  }
                >
                  Vì sao?
                </button>
                {positionCorrect && !positionFinal && (
                  <button
                    type="button"
                    onClick={() =>
                      moveQuestion(() => {
                        setPositionChoice(null);
                        setPositionIndex(positionIndex + 1);
                      })
                    }
                  >
                    Tiếp theo
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "treble" && (
          <div className="staff-intro-content">
            <div className="staff-intro-visual">
              {middleCQuiz ? (
                <StaffNotation
                  clef
                  notationLabel="Khuông khóa Sol với ba vị trí A, B và C"
                  notes={[
                    { symbol: "A", step: 1, x: 110 },
                    { symbol: "B", step: middleCStep, x: 204 },
                    { symbol: "C", step: -1, x: 296 },
                  ].map(note => ({
                    ...note,
                    label: "Vị trí " + note.symbol,
                    active: middleCChoice === note.symbol,
                    onSelect: () => {
                      if (!middleCCorrect) setMiddleCChoice(note.symbol);
                    },
                  }))}
                />
              ) : (
                <>
                  <StaffNotation
                    clef
                    notationLabel="Khuông khóa Sol và nốt Đô giữa C4"
                    notes={[
                      {
                        step: middleCStep,
                        label: "Nghe nốt Đô giữa C4",
                        active: sample.lit,
                        onSelect: sample.play,
                      },
                    ]}
                  />
                  <div
                    className="staff-intro-keyboard"
                    role="group"
                    aria-label="Bàn phím minh họa"
                  >
                    <div aria-hidden="true">
                      <Keyboard
                        group={0}
                        silent
                        octave="discovery"
                        octaveStart={55}
                        concealNoteNames
                        selected={sample.lit ? [middleCMidi] : []}
                      />
                    </div>
                    <button
                      type="button"
                      className="staff-intro-key"
                      aria-label="Phím Đô giữa C4"
                      aria-pressed={sample.lit}
                      data-active={sample.lit || undefined}
                      onClick={sample.play}
                    >
                      C4
                    </button>
                  </div>
                </>
              )}
            </div>
            <div className="staff-intro-controls">
              <h2 ref={questionHeading} tabIndex={-1}>
                {middleCQuiz
                  ? "Đâu là nốt Đô giữa C4?"
                  : "Khóa Sol và nốt Đô giữa"}
              </h2>
              {!middleCQuiz && (
                <>
                  <p>
                    Khóa Sol được đặt ở đầu khuông nhạc để xác định cao độ của
                    các nốt.
                  </p>
                  <p>Đô giữa C4 là nốt bạn đã học ở Bài 01.</p>
                </>
              )}
              <p
                className="staff-intro-feedback"
                role="status"
                data-correct={
                  middleCQuiz && middleCChoice !== null
                    ? middleCCorrect
                    : undefined
                }
              >
                {middleCQuiz
                  ? answerFeedback(middleCChoice !== null, middleCCorrect)
                  : sample.status}
              </p>
              <div className="staff-intro-actions">
                <button
                  type="button"
                  onClick={() =>
                    moveQuestion(() => setMiddleCQuiz(!middleCQuiz))
                  }
                >
                  {middleCQuiz ? "Nghe và quan sát" : "Kiểm tra C4"}
                </button>
                {middleCQuiz && (
                  <button
                    type="button"
                    onClick={event =>
                      showHelp(
                        {
                          title: "Đô giữa",
                          explanation: middleCHelp,
                          diagram: "middle-c",
                        },
                        event.currentTarget
                      )
                    }
                  >
                    Vì sao?
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      {complete && (
        <p className="staff-intro-complete" role="status">
          Bạn đã hoàn thành trang này.
        </p>
      )}

      <dialog
        ref={dialog}
        className="panel middle staff-intro-dialog"
        aria-labelledby={titleId + "-help"}
        onCancel={event => {
          event.preventDefault();
          setHelp(null);
        }}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setHelp(null);
          }
        }}
      >
        <header>
          <h2 id={titleId + "-help"}>{help?.title}</h2>
          <div className="panel-actions">
            <button
              type="button"
              ref={dialogClose}
              onClick={() => setHelp(null)}
            >
              Đóng
            </button>
          </div>
        </header>
        <div className="panel-body">
          <p>{help?.explanation}</p>
          {help?.detail && <p>{help.detail}</p>}
          {help && (
            <StaffNotation
              showGuides={help.diagram === "count"}
              clef={help.diagram === "middle-c"}
              notes={help.diagram === "count" ? [] : [{ step: middleCStep }]}
            />
          )}
        </div>
      </dialog>
    </section>
  );
}
