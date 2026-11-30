import React, { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { LessonHeading } from "./lesson-heading";
import {
  getLessonCompletionStatus,
  type LessonProgress,
} from "./lesson-progress";
import { lessonOne as lesson } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { lessonOneQuiz } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/quiz";
import { useAcademyStorage } from "./academy-storage";
import { academyPath } from "./paths";
import "./review-lesson.css";

const { questions, passingScore } = lessonOneQuiz;

const sections = [
  ["goals", "Mục tiêu"],
  ["quiz", "Kiểm tra"],
  ["results", "Kết quả"],
] as const;

const objectives = [
  { title: "Phím trắng, phím đen và nhóm 2–3", pages: [1, 2] },
  { title: "Bảy tên nốt và ký hiệu quốc tế", pages: [3] },
  { title: "Vị trí nốt và âm vực C1–C8", pages: [3, 4] },
  { title: "Tư thế ngồi và đặt bàn tay", pages: [5] },
  { title: "Số ngón 1–5 và vị trí hai tay", pages: [6] },
  { title: "Luyện năm nốt theo phách và tempo", pages: [7] },
];

export function ReviewLesson({
  progress,
  onPage,
  openQuiz = false,
}: {
  progress: LessonProgress;
  onPage: (index: number) => void;
  openQuiz?: boolean;
}) {
  const [section, setSection] = useState<(typeof sections)[number][0]>(
    openQuiz ? "quiz" : "goals"
  );
  const {
    stores,
    quiz: { result },
  } = useAcademyStorage(lesson);
  const [retrying, setRetrying] = useState(false);
  const submitted = result !== null && !retrying;
  const quizTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (openQuiz) quizTitle.current?.focus();
  }, [openQuiz]);
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    questions.map(() => null)
  );
  const [current, setCurrent] = useState(0);
  const [correctionSelection, setCorrectionSelection] = useState<{
    attemptKey: string;
    index: number;
  } | null>(null);
  const page = lesson.pages[7];
  const question = questions[current];
  const answered = answers.filter(answer => answer !== null).length;
  const completion = getLessonCompletionStatus(lesson, progress, result);
  const complete = completion === "completed";
  const missed = result
    ? questions.flatMap((item, index) =>
        result.latestAnswers[index] === item.correct ? [] : [index]
      )
    : [];
  const attemptKey = result
    ? `${result.lastAttemptAt}/${result.latestAnswers.join(",")}`
    : null;
  const wrongIndex =
    correctionSelection && correctionSelection.attemptKey === attemptKey
      ? correctionSelection.index
      : null;
  const missedQuestion = wrongIndex === null ? undefined : missed[wrongIndex];
  const correction =
    missedQuestion === undefined ? undefined : questions[missedQuestion];
  const latestPassed = result !== null && result.latestScore >= passingScore;
  const scoreLabel = result ? `${result.latestScore}/${questions.length}` : "—";
  const statusLabel = result
    ? latestPassed
      ? "✓ Đạt"
      : "Chưa đạt"
    : "Chưa làm";

  function reset() {
    setRetrying(true);
    setAnswers(questions.map(() => null));
    setCurrent(0);
    setCorrectionSelection(null);
  }

  function selectWrongQuestion(index: number) {
    if (attemptKey !== null) setCorrectionSelection({ attemptKey, index });
  }

  function submit() {
    const chosen = answers.filter(answer => answer !== null);
    if (submitted || chosen.length !== questions.length) return;
    stores.quiz.submit(chosen);
    setRetrying(false);
  }

  return (
    <>
      <LessonHeading number={8} title={page.title} intro={page.text} />
      <div className="review-work" data-section={section}>
        <div
          className="review-sections"
          role="group"
          aria-label="Nội dung tổng kết"
        >
          {sections.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-controls={`review-${id}`}
              aria-pressed={section === id}
              onClick={() => setSection(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <section id="review-goals" aria-labelledby="review-goals-title">
          <h2 id="review-goals-title">Những gì bạn đã học</h2>
          <ul className="review-goals">
            {objectives.map(objective => (
              <li key={objective.title}>
                <h3>{objective.title}</h3>
                <div className="review-page-links">
                  {objective.pages.map(number => {
                    const target = lesson.pages[number - 1];
                    const status = progress.pages[target.id]?.status;
                    const label =
                      status === "completed"
                        ? "✓ Đã học"
                        : status === "skipped"
                          ? "Bỏ qua"
                          : status === "in_progress"
                            ? "Đang học"
                            : "Chưa học";
                    return (
                      <button
                        key={number}
                        type="button"
                        data-status={status}
                        onClick={() => onPage(number - 1)}
                        title={target.title}
                      >
                        Trang {String(number).padStart(2, "0")} · {label}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section id="review-quiz" aria-labelledby="review-quiz-title">
          <h2 id="review-quiz-title" ref={quizTitle} tabIndex={-1}>
            Kiểm tra kiến thức cuối bài
          </h2>
          {submitted && result ? (
            <>
              <p className="review-score" role="status">
                <strong>{scoreLabel}</strong>
                <span data-passed={latestPassed}>{statusLabel}</span>
              </p>
              <div className="review-actions">
                {missed.length > 0 && wrongIndex === null && (
                  <button type="button" onClick={() => selectWrongQuestion(0)}>
                    Xem câu sai
                  </button>
                )}
                <button type="button" onClick={reset}>
                  Làm lại bài kiểm tra
                </button>
              </div>
              {correction &&
                missedQuestion !== undefined &&
                wrongIndex !== null && (
                  <div className="review-correction" aria-live="polite">
                    <h3>
                      Câu {missedQuestion + 1}. {correction.prompt}
                    </h3>
                    <p>
                      Bạn chọn:{" "}
                      {correction.choices[result.latestAnswers[missedQuestion]]}
                    </p>
                    <p>
                      <strong>
                        Đáp án: {correction.choices[correction.correct]}
                      </strong>
                    </p>
                    <p>{correction.explanation}</p>
                    <div className="review-actions">
                      <button
                        type="button"
                        disabled={wrongIndex === 0}
                        onClick={() => selectWrongQuestion(wrongIndex - 1)}
                      >
                        Câu sai trước
                      </button>
                      <button
                        type="button"
                        disabled={wrongIndex === missed.length - 1}
                        onClick={() => selectWrongQuestion(wrongIndex + 1)}
                      >
                        Câu sai tiếp
                      </button>
                    </div>
                  </div>
                )}
            </>
          ) : (
            <>
              <div className="review-quiz-meta">
                <span role="status">
                  {answered}/{questions.length} câu đã trả lời
                </span>
                <span>
                  Đạt từ {passingScore}/{questions.length} điểm
                </span>
              </div>
              <fieldset key={current} className="review-question">
                <legend>
                  Câu {current + 1}. {question.prompt}
                </legend>
                <div className="review-choices">
                  {question.choices.map((choice, index) => (
                    <label key={choice}>
                      <input
                        type="radio"
                        name="review-answer"
                        checked={answers[current] === index}
                        onChange={() => {
                          setRetrying(true);
                          setAnswers(previous =>
                            previous.map((answer, position) =>
                              position === current ? index : answer
                            )
                          );
                        }}
                      />
                      <span>{choice}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="review-actions">
                <button
                  type="button"
                  disabled={current === 0}
                  onClick={() => setCurrent(current - 1)}
                >
                  Câu trước
                </button>
                <button
                  type="button"
                  disabled={current === questions.length - 1}
                  onClick={() => setCurrent(current + 1)}
                >
                  Câu tiếp theo
                </button>
                <button
                  type="button"
                  className="review-primary"
                  disabled={answered !== questions.length}
                  onClick={submit}
                >
                  Nộp bài
                </button>
              </div>
            </>
          )}
        </section>
        <section id="review-results" aria-labelledby="review-results-title">
          <h2 id="review-results-title">Kết quả học tập</h2>
          <dl className="review-results">
            <div>
              <dt>Trang đã học xong</dt>
              <dd>
                {stores.progress.completedCount(progress)}/{lesson.pages.length}
              </dd>
            </div>
            <div>
              <dt>Điểm lần gần nhất</dt>
              <dd>{scoreLabel}</dd>
            </div>
            <div>
              <dt>Kiểm tra lần gần nhất</dt>
              <dd data-passed={latestPassed}>{statusLabel}</dd>
            </div>
          </dl>
          {result?.passed && !latestPassed && (
            <p className="review-earlier" data-passed="true">
              ✓ Đã đạt ở lần trước ({result.bestScore}/{questions.length})
            </p>
          )}
          {complete ? (
            <>
              <p className="review-congrats">
                Chúc mừng! Bạn đã hoàn thành Bài 01 — Làm quen với đàn Piano.
              </p>
              <div className="review-actions">
                <Link href={academyPath}>Về trang khóa học</Link>
                <button type="button" onClick={() => onPage(0)}>
                  Học lại Bài 01
                </button>
              </div>
            </>
          ) : (
            <p className="review-completion-hint">
              {completion === "quiz-required"
                ? "Bạn đã học đủ 8 trang. Hãy đạt bài kiểm tra để hoàn thành Bài 01."
                : "Hoàn thành đủ 8 trang và đạt bài kiểm tra để kết thúc Bài 01."}
            </p>
          )}
        </section>
      </div>
    </>
  );
}
