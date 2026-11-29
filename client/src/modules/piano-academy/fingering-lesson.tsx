import React, {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { book } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { Keyboard } from "./keyboard";
import { navigateLessonTabs } from "./lesson-tabs";
import { LessonHeading } from "./lesson-heading";
import handImage from "./fingering-assets/right-hand-diagram.webp";
import playingHand from "./fingering-assets/right-hand-playing.webp";
import "./fingering-lesson.css";

const sides = ["left", "right"] as const;
type Side = (typeof sides)[number];
const sideLabels = { left: "Tay trái", right: "Tay phải" };
const fingers = ["Ngón cái", "Ngón trỏ", "Ngón giữa", "Ngón áp út", "Ngón út"];
const fingerOrder = [1, 2, 3, 4, 5];
const tabs = ["Số ngón tay", "Vị trí trên đàn", "Kiểm tra số ngón tay"];
const page = book.chapters[0].lessons[0].pages[5];

// Fingertip contact points in the transparent overhead photograph (percent).
const tips = [
  [8.3, 53.8],
  [30.9, 20.3],
  [56.4, 11.4],
  [76.7, 19.3],
  [92.9, 34.3],
];

type Finger = { side: Side; number: number };
const allQuestions = sides.flatMap(side =>
  fingerOrder.map(number => ({ side, number }))
);

function shuffledQuestions(exclude?: Finger) {
  const deck = [...allQuestions];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  // Finish all ten combinations before starting a new round.
  if (deck[0] === exclude) deck.push(deck.shift()!);
  return deck;
}

function tipStyle(side: Side, number: number): CSSProperties {
  const [x, y] = tips[number - 1];
  return { left: `${side === "right" ? x : 100 - x}%`, top: `${y}%` };
}

function HandArt({
  side,
  selected,
  onSelect,
  target,
}: {
  side: Side;
  selected?: number;
  onSelect?: (number: number) => void;
  target?: number;
}) {
  return (
    <div className="fingering-hand-art" data-side={side}>
      <img src={handImage} alt="" draggable={false} />
      {onSelect &&
        fingerOrder.map(number => (
          <button
            key={number}
            type="button"
            aria-label={fingers[number - 1]}
            aria-pressed={selected === number}
            style={tipStyle(side, number)}
            onClick={() => onSelect(number)}
          >
            {number}
          </button>
        ))}
      {target && (
        <span
          className="fingering-target"
          style={tipStyle(side, target)}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

const noteOffsets = [0, 2, 4, 5, 7];
const noteLetters = ["C", "D", "E", "F", "G"];

function HandPosition({
  side,
  volume,
  active,
}: {
  side: Side;
  volume: number;
  active: boolean;
}) {
  const right = side === "right";
  const octave = right ? 4 : 3;
  const firstNote = right ? 60 : 48;
  const notes = noteOffsets.map(offset => firstNote + offset);
  return (
    <figure className="fingering-position">
      <div className="fingering-piano-stage">
        <div className="fingering-key-labels">
          {notes.map((midi, index) => {
            const finger = right ? index + 1 : 5 - index;
            return (
              <span
                key={midi}
                className="fingering-key-label"
                data-midi={midi}
                data-finger={finger}
              >
                <b>{finger}</b> {noteLetters[index]}
                {octave}
              </span>
            );
          })}
        </div>
        <div className="fingering-piano-board">
          <Keyboard
            key={side}
            group={0}
            octave="discovery"
            octaveStart={firstNote}
            selected={notes}
            volume={volume}
            enabled={active}
          />
          <div
            className="fingering-piano-hand fingering-hand-art"
            data-side={side}
            aria-hidden="true"
          >
            <img src={playingHand} alt="" draggable={false} />
          </div>
        </div>
      </div>
    </figure>
  );
}

export function FingeringLesson({
  active,
  volume,
  quizOnly = false,
}: {
  active: boolean;
  volume: number;
  quizOnly?: boolean;
}) {
  const [mode, setMode] = useState(quizOnly ? 2 : 0);
  const [illustrated, setIllustrated] = useState<Finger | null>(null);
  const [side, setSide] = useState<Side>("right");
  const [deck, setDeck] = useState(shuffledQuestions);
  const [answer, setAnswer] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<"correct" | "incorrect" | null>(
    null
  );
  const question = deck[0];
  const promptId = useId();
  const prompt = useRef<HTMLParagraphElement>(null);
  const focusNextQuestion = useRef(false);
  useLayoutEffect(() => {
    if (!focusNextQuestion.current) return;
    focusNextQuestion.current = false;
    prompt.current?.focus();
  }, [question]);

  function retry() {
    focusNextQuestion.current = true;
    setDeck(previous =>
      previous.length > 1 ? previous.slice(1) : shuffledQuestions(previous[0])
    );
    setAnswer(null);
    setFeedback(null);
  }

  return (
    <>
      {!quizOnly && (
        <LessonHeading number={6} title={page.title} intro={page.text} />
      )}
      <section className="fingering-work">
        {!quizOnly && (
          <div
            className="fingering-modes"
            role="tablist"
            onKeyDown={navigateLessonTabs}
            aria-label="Hướng dẫn số ngón tay"
          >
            {tabs.map((label, index) => (
              <button
                key={label}
                id={`fingering-tab-${index}`}
                type="button"
                role="tab"
                aria-selected={mode === index}
                aria-controls="fingering-activity"
                tabIndex={mode === index ? 0 : -1}
                onClick={() => setMode(index)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div
          id={quizOnly ? undefined : "fingering-activity"}
          role={quizOnly ? undefined : "tabpanel"}
          aria-labelledby={quizOnly ? undefined : `fingering-tab-${mode}`}
        >
          {mode === 0 && (
            <>
              <h2>Số ngón tay trên đàn Piano</h2>
              <div className="fingering-guide">
                {sides.map(side => (
                  <figure key={side} className="fingering-guide-hand">
                    <figcaption>{sideLabels[side]}</figcaption>
                    <HandArt
                      side={side}
                      selected={
                        illustrated?.side === side
                          ? illustrated.number
                          : undefined
                      }
                      onSelect={number => setIllustrated({ side, number })}
                    />
                  </figure>
                ))}
              </div>
              <p role="status">
                {illustrated
                  ? `${sideLabels[illustrated.side]} · ${fingers[illustrated.number - 1]} · Số ${illustrated.number}`
                  : "Cả hai tay đều đánh số từ ngón cái (1) đến ngón út (5)."}
              </p>
            </>
          )}
          {mode === 1 && (
            <div className="fingering-position-layout">
              <div>
                <h2>
                  {side === "right"
                    ? "Đặt tay phải tại Đô giữa (C4)"
                    : "Đặt tay trái tại Đô (C3)"}
                </h2>
                <div
                  className="fingering-side-picker"
                  role="group"
                  aria-label="Chọn tay đặt trên đàn"
                >
                  {(["right", "left"] as const).map(hand => (
                    <button
                      type="button"
                      key={hand}
                      aria-pressed={side === hand}
                      onClick={() => setSide(hand)}
                    >
                      {sideLabels[hand]}
                    </button>
                  ))}
                </div>
              </div>
              <HandPosition side={side} volume={volume} active={active} />
            </div>
          )}
          {mode === 2 && (
            <div className="fingering-quiz">
              <figure className="fingering-quiz-hand">
                <figcaption>{sideLabels[question.side]}</figcaption>
                <HandArt side={question.side} target={question.number} />
              </figure>
              <div className="fingering-quiz-controls">
                <h2>Kiểm tra số ngón tay</h2>
                <p>Ngón được tô cam mang số mấy?</p>
                <p
                  className="fingering-question"
                  id={promptId}
                  ref={prompt}
                  tabIndex={-1}
                >
                  {sideLabels[question.side]} —{" "}
                  {fingers[question.number - 1].toLocaleLowerCase("vi")} được
                  đánh dấu.
                </p>
                <div
                  className="fingering-answers"
                  role="group"
                  aria-label="Chọn số ngón tay"
                  aria-describedby={promptId}
                >
                  {fingerOrder.map(number => (
                    <button
                      type="button"
                      key={number}
                      aria-pressed={answer === number}
                      onClick={() => {
                        setAnswer(number);
                        setFeedback(null);
                      }}
                    >
                      {number}
                    </button>
                  ))}
                </div>
                <div className="fingering-quiz-actions">
                  <button
                    type="button"
                    disabled={answer === null}
                    onClick={() =>
                      setFeedback(
                        answer === question.number ? "correct" : "incorrect"
                      )
                    }
                  >
                    Kiểm tra
                  </button>
                  <button type="button" onClick={retry}>
                    Thử lại
                  </button>
                </div>
                <p
                  className="fingering-feedback lesson-feedback"
                  data-result={feedback ?? undefined}
                  role="status"
                >
                  {feedback === "correct"
                    ? "Chính xác!"
                    : feedback === "incorrect"
                      ? "Hãy quan sát lại cách đánh số từ ngón cái."
                      : ""}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
