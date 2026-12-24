// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import RhythmQuizScreen from "./RhythmQuizScreen";
import { RhythmQuizNotation, RhythmQuizPrompt, RhythmQuizPhraseStaff } from "../quiz/RhythmQuizNotation";
import { drawQuizPhrase } from "../quiz/drawQuizPhrase";
import { readQuizPhrase } from "../quiz/phraseNotation";
import type { RhythmPattern } from "../types";
import {
  createQuizRun,
  DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT,
  QUIZ_QUESTION_BANK,
  type QuizQuestion,
  type QuizTrack,
} from "../quiz/questionBank";
import {
  advanceRhythmQuizSession,
  createRhythmQuizSession,
  submitRhythmQuizAnswer,
} from "../quiz/session";

beforeAll(() => {
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value: () => ({
      measureText: (text: string) => ({ width: text.length * 7 }),
    }),
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function bank(track: QuizTrack): readonly QuizQuestion[] {
  return QUIZ_QUESTION_BANK[String(track)];
}

describe("Rhythm Quiz tiered visual question bank", () => {
  it("keeps the exact concepts inside each Level 1–6 boundary", () => {
    const concepts = (track: QuizTrack) =>
      new Set(bank(track).map(question => question.concept));
    expect(concepts(1)).toEqual(
      new Set([
        "4-4-scaffold",
        "quarter-note",
        "half-note",
        "whole-note",
        "quarter-rest",
      ])
    );
    expect(concepts(2)).toEqual(
      new Set([
        "quarter-eighth-equivalence",
        "eighth-rest",
        "binary-subdivision",
      ])
    );
    expect(concepts(3)).toEqual(
      new Set([
        "simple-meter-pulses",
        "meter-identification",
        "dot-arithmetic",
        "tie-continuation",
      ])
    );
    expect(concepts(4)).toEqual(
      new Set([
        "sixteenth-subdivision",
        "sixteenth-rest",
        "snap",
        "sandwich",
      ])
    );
    expect(concepts(6)).toEqual(new Set(["complex-rhythm-combinations"]));
    expect(concepts(5)).toEqual(
      new Set([
        "eighth-metronome-count",
        "grouping-in-threes",
        "compound-group-accent",
        "meter-identification",
        "incomplete-bar-fill",
      ])
    );
    expect(
      bank(1).every(
        question =>
          !/móc đơn|móc kép|chấm dôi|nối trường độ|6\/8|9\/8|3\/8/i.test(
            question.prompt + question.explanation
          )
      )
    ).toBe(true);
    expect(
      bank(2).every(
        question =>
          !/chấm dôi|nối trường độ|móc kép|6\/8|9\/8/i.test(
            question.prompt + question.explanation
          )
      )
    ).toBe(true);
  });

  it("derives all seven meter/pulse counts, compound groupings, and medium-group positions canonically", () => {
    const l3 = bank(3);
    for (const [meter, pulses] of [
      ["2/4", 2],
      ["3/4", 3],
      ["4/4", 4],
    ] as const) {
      expect(
        l3.find(
          question =>
            question.id === `l3-${meter.replace("/", "-")}-pulse-count`
        )?.correctOptionId
      ).toBe(`simple-pulses-${pulses}`);
    }
    expect(
      bank(5).find(question => question.id === "l6-3-8-eighth-beats")
        ?.correctOptionId
    ).toBe("eighth-count-3");
    expect(
      bank(5).find(question => question.id === "l6-6-8-eighth-beats")
        ?.correctOptionId
    ).toBe("eighth-count-6");
    expect(
      bank(5).find(question => question.id === "l6-9-8-eighth-beats")
        ?.correctOptionId
    ).toBe("eighth-count-9");
    expect(
      bank(5).find(question => question.id === "l6-6-8-grouping")
        ?.correctOptionId
    ).toBe("groups-3-3");
    expect(
      bank(5).find(question => question.id === "l6-9-8-grouping")
        ?.correctOptionId
    ).toBe("groups-3-3-3");
    expect(
      bank(5).find(question => question.id === "l6-six-eight-medium")
        ?.correctOptionId
    ).toBe("medium-eighth-4");
    expect(
      bank(5).find(question => question.id === "l6-nine-eight-medium")
        ?.correctOptionId
    ).toBe("medium-eighths-4-7");
  });

  it("uses stable question/option identities and deterministic seeded shuffles; labels and positions are not keys", () => {
    for (const track of [1, 2, 3, 4, 5, 6] as const) {
      for (const question of bank(track)) {
        expect(
          new Set(question.options.map(candidate => candidate.id)).size
        ).toBe(question.options.length);
        expect(
          question.options.some(
            candidate => candidate.id === question.correctOptionId
          )
        ).toBe(true);
      }
      expect(bank(track).length).toBeGreaterThan(0);
      const requestedCount = Math.min(
        DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT,
        bank(track).length
      );
      const first = createQuizRun(track, "repro-seed", requestedCount);
      const again = createQuizRun(track, "repro-seed", requestedCount);
      expect(
        first.map(question => [
          question.id,
          question.options.map(candidate => candidate.id),
        ])
      ).toEqual(
        again.map(question => [
          question.id,
          question.options.map(candidate => candidate.id),
        ])
      );
      expect(first).toHaveLength(requestedCount);
      expect(new Set(first.map(question => question.id)).size).toBe(
        first.length
      );
    }
    const session = createRhythmQuizSession(1, [bank(1)[0]], 1, 10);
    const wrongLabel = submitRhythmQuizAnswer(
      session,
      {
        questionId: session.currentExercise.id,
        optionId: bank(1)[0].options.find(
          option => option.id !== bank(1)[0].correctOptionId
        )!.label,
      },
      100,
      20
    );
    expect(wrongLabel).toBe(session);
    expect(wrongLabel.questionsAnswered).toBe(0);
    expect(wrongLabel.totalScore).toBe(0);
    const wrongOption = submitRhythmQuizAnswer(
      session,
      {
        questionId: session.currentExercise.id,
        optionId: session.currentExercise.options.find(
          option => option.id !== session.currentExercise.correctOptionId
        )!.id,
      },
      100,
      20
    );
    expect(wrongOption.incorrectAnswers).toBe(1);
    expect(wrongOption.totalScore).toBe(0);
  });

  it("draws the unfinished bar for every question about what a bar still needs", () => {
    const host = document.createElement("div");
    let missing = 0;
    for (const question of Object.values(QUIZ_QUESTION_BANK).flat()) {
      expect(question.prompt).not.toMatch(/lấp đầy (một )?ô|để đủ ô|vạch nhịp kế tiếp/);
      const phrase = readQuizPhrase(question.prompt);
      if (!/Ô nhịp (này|cuối) còn/.test(question.prompt)) {
        if (!phrase) continue;
        expect(phrase.missing).toBe(false);
        continue;
      }
      expect(phrase, question.id).not.toBeNull();
      for (const width of [272, 620]) {
        drawQuizPhrase(host, phrase!, width);
        expect(host.querySelectorAll("[data-quiz-gap]"), question.id).toHaveLength(1);
      }
      missing++;
    }
    expect(missing).toBeGreaterThan(60);
    // A bar the learner has to check shows no hint about being full.
    drawQuizPhrase(host, readQuizPhrase("Nhịp 4/4, đọc từ đầu ô nhịp: đen → trắng. Ô nhịp này đã đủ phách chưa?")!, 620);
    expect(host.querySelector("[data-quiz-gap]")).toBeNull();
    const complete = "Nhịp 4/4, đọc từ đầu ô nhịp: đen → trắng. Cần gõ bao nhiêu lần để chơi hết mẫu?";
    drawQuizPhrase(host, readQuizPhrase(complete)!, 620);
    expect(host.querySelector("[data-quiz-gap]")).toBeNull();
  }, 30000);
});

describe("shared in-memory Rhythm Quiz session", () => {
  it("uses moduleId rhythm-quiz, +10/+0 exactly once, and canonical option IDs only", () => {
    const questions = [bank(1)[0], bank(1)[1]];
    const start = createRhythmQuizSession(1, questions, 2, 1_000);
    expect(start.moduleId).toBe("rhythm-quiz");
    const right = submitRhythmQuizAnswer(
      start,
      {
        questionId: start.currentExercise.id,
        optionId: start.currentExercise.correctOptionId,
      },
      200,
      1_200
    );
    expect(right.totalScore).toBe(10);
    expect(right.correctAnswers).toBe(1);
    expect(
      submitRhythmQuizAnswer(
        right,
        {
          questionId: right.currentExercise.id,
          optionId: right.currentExercise.correctOptionId,
        },
        20,
        1_300
      )
    ).toBe(right);
    const advanced = advanceRhythmQuizSession(right, questions[1]);
    const wrongId = questions[1].options.find(
      option => option.id !== questions[1].correctOptionId
    )!.id;
    const wrong = submitRhythmQuizAnswer(
      advanced,
      { questionId: questions[1].id, optionId: wrongId },
      300,
      1_500
    );
    expect(wrong.totalScore).toBe(10);
    expect(wrong.correctAnswers).toBe(1);
    expect(wrong.incorrectAnswers).toBe(1);
    expect(wrong.completedAt).toBe(1_500);
    expect(
      submitRhythmQuizAnswer(
        wrong,
        { questionId: questions[1].id, optionId: questions[1].correctOptionId },
        1,
        1_600
      )
    ).toBe(wrong);
  });

  it("rejects a stale question identity even when its option ID is correct for the new question", () => {
    const questions = [bank(1)[0], bank(1)[1]];
    const start = createRhythmQuizSession(1, questions, 3, 1000);
    const answered = submitRhythmQuizAnswer(
      start,
      { questionId: questions[0].id, optionId: questions[0].correctOptionId },
      20,
      1020
    );
    const advanced = advanceRhythmQuizSession(answered, questions[1]);
    const stale = submitRhythmQuizAnswer(
      advanced,
      { questionId: questions[0].id, optionId: questions[1].correctOptionId },
      20,
      1040
    );
    expect(stale).toBe(advanced);
    expect(stale.hasAnsweredCurrent).toBe(false);
    expect(stale.questionsAnswered).toBe(1);
    expect(stale.totalScore).toBe(10);
    const current = submitRhythmQuizAnswer(
      stale,
      { questionId: questions[1].id, optionId: questions[1].correctOptionId },
      20,
      1060
    );
    expect(current.questionsAnswered).toBe(2);
    expect(current.totalScore).toBe(20);
  });

  it("leaves a technical rendering failure unanswered rather than submitting it as wrong", () => {
    const question = bank(3).find(item => item.id === "l3-2-4-identify-meter")!;
    const notation = question.notation!;
    if (notation.kind !== "canonical")
      throw new Error("Expected canonical meter staff fixture");
    const malformedPattern: RhythmPattern = {
      ...notation.pattern,
      measures: [
        {
          ...notation.pattern.measures[0],
          segments: notation.pattern.measures[0].segments.slice(0, -1),
        },
      ],
    };
    const errors = vi.fn();
    render(
      <RhythmQuizNotation
        notation={{ ...notation, pattern: malformedPattern }}
        onRenderError={errors}
      />
    );
    expect(errors).toHaveBeenCalledWith(
      expect.stringContaining("MEASURE_UNDERFILLED")
    );
    const session = createRhythmQuizSession(3, [question], 1, 10);
    expect(session.questionsAnswered).toBe(0);
    expect(session.incorrectAnswers).toBe(0);
    expect(session.completedAt).toBeNull();
  });
});

describe("RhythmQuizScreen visual-only flow", () => {
  it("engraves every bank phrase at a phone width, including ties and groups of three", () => {
    const host = document.createElement("div");
    let rendered = 0;
    for (const q of Object.values(QUIZ_QUESTION_BANK).flat()) {
      if (!q.id.startsWith("rq-")) continue;
      const phrase = readQuizPhrase(q.prompt)!;
      drawQuizPhrase(host, phrase, 272);
      expect(host.querySelectorAll(".vf-tuplet").length).toBe(phrase.codes.filter(c => c === "a" || c === "b").length);
      expect(host.querySelectorAll(".vf-stavetie").length).toBe(phrase.codes.filter(c => c === "T" || c === "t").length);
      expect(host.querySelectorAll(".vf-stavenote").length).toBeGreaterThan(0);
      rendered++;
    }
    expect(rendered).toBe(536);
  }, 30000);

  it("draws real barlines and beams eighths by beat, three together in 3/8", () => {
    const host = document.createElement("div");
    const count = (prompt: string, selector: string) => {
      drawQuizPhrase(host, readQuizPhrase(prompt)!, 620);
      return host.querySelectorAll(selector).length;
    };
    const threeEight = "Nhịp 3/8, đọc từ đầu ô nhịp: móc đơn → móc đơn → móc đơn → đen chấm dôi. Cần gõ bao nhiêu lần để chơi hết mẫu?";
    expect(count(threeEight, ".vf-beam")).toBe(1);
    expect(host.querySelector("svg")!.getAttribute("data-barlines")).toBe("2");
    const fourFour = "Nhịp 4/4, đọc từ đầu ô nhịp: móc đơn → móc đơn → móc đơn → móc đơn → trắng → đen. Cần gõ bao nhiêu lần để chơi hết mẫu?";
    expect(count(fourFour, ".vf-beam")).toBe(2);
    expect(host.querySelector("svg")!.getAttribute("data-barlines")).toBe("1");
  });

  it("numbers the beats and marks the last note when the question points at them", () => {
    const host = document.createElement("div");
    const figures = "Nhịp 4/4, đọc từ đầu ô nhịp: đen → móc đơn → móc đơn → trắng → đen.";
    drawQuizPhrase(host, readQuizPhrase(`${figures} Các số bên dưới là số phách. Có mấy nốt gõ đúng vào đầu phách?`)!, 620);
    const beats = [...host.querySelectorAll("text")].map(node => node.textContent).filter(text => /^[1-4]$/.test(text ?? ""));
    expect(beats).toEqual(["1", "2", "3", "4", "1"]);
    expect(host.innerHTML).not.toContain("#c2410c");
    drawQuizPhrase(host, readQuizPhrase("Nhịp 4/4, đọc từ đầu ô nhịp: đen → trắng (màu cam) → đen. Nốt màu cam rơi vào phách thứ mấy?")!, 620);
    expect(host.innerHTML).toContain("#c2410c");
  });

  it("draws both triplets in the dotted Level 6 example with a short instruction", () => {
    const prompt = "Nhịp 4/4, đọc từ đầu ô nhịp: (liên ba nốt đen) → móc đơn chấm dôi → móc đơn chấm dôi → đen chấm dôi → (liên ba móc đơn). Nếu metronome gõ theo nốt đen, có bao nhiêu lần bắt đầu âm trùng với tiếng click?";
    const onError = vi.fn();
    const { container } = render(<><h1><RhythmQuizPrompt prompt={prompt} /></h1><RhythmQuizPhraseStaff prompt={prompt} onRenderError={onError} /></>);
    expect(onError).not.toHaveBeenCalled();
    expect(container.querySelector("h1")?.textContent).toBe(prompt.split(". ")[1]);
    expect(container.querySelectorAll("svg .vf-tuplet")).toHaveLength(2);
    expect(container.querySelectorAll("svg .vf-stavenote")).toHaveLength(9);
    expect(container.querySelector("svg")?.textContent).toContain("Ô 2");
  });

  it("works without AudioContext and exposes no Listen, Tap, Lesson, or audio control", () => {
    vi.stubGlobal("AudioContext", undefined);
    const { container } = render(<RhythmQuizScreen />);
    expect(
      screen.getByRole("heading", { name: "Trắc nghiệm kiến thức nhịp điệu" })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Level 1/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Bonus · 2\/2/ })).toBeNull();
    expect(
      container.querySelector(
        "audio, audio + *, button[aria-label*='nghe' i], button[aria-label*='tap' i]"
      )
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: /nghe|listen|tap|lesson|bài học/i })
    ).toBeNull();
  });

  it("renders actual VexFlow SVG for complete staff questions and for the partial-bar illustration", () => {
    let renderedStaffQuestions = 0;
    for (const track of [1, 2, 3, 4, 5, 6] as const) {
      for (const question of bank(track)) {
        if (question.notation?.kind !== "canonical") continue;
        const errors = vi.fn();
        const { container, unmount } = render(
          <RhythmQuizNotation
            notation={question.notation}
            onRenderError={errors}
          />
        );
        expect(
          container.querySelector(
            "svg[data-quiz-notation='canonical-complete-bar']"
          )
        ).toBeTruthy();
        expect(errors).not.toHaveBeenCalled();
        if (question.concept === "meter-identification") {
          const svg = container.querySelector("svg")!;
          expect(svg.outerHTML).not.toMatch(/data-rhythm-(?:meter|pattern-id)/);
          expect(svg.outerHTML).not.toMatch(/vf-timesignature/i);
          expect(svg.getAttribute("aria-label")).not.toMatch(/\d+\/\d+/);
          expect(question.notation.caption).not.toMatch(/\d+\/\d+/);
          expect(question.prompt + question.explanation).not.toMatch(/\d+\/\d+/);
        }
        renderedStaffQuestions += 1;
        unmount();
      }
    }
    expect(renderedStaffQuestions).toBeGreaterThanOrEqual(8);
    const complete = bank(3).find(
      question => question.notation?.kind === "canonical"
    )!;
    const errors = vi.fn();
    const { container, rerender } = render(
      <RhythmQuizNotation
        notation={complete.notation!}
        onRenderError={errors}
      />
    );
    expect(
      container.querySelector(
        "svg[data-quiz-notation='canonical-complete-bar']"
      )
    ).toBeTruthy();
    expect(container.querySelector("svg .vf-stave")).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
    // Scored decks issued earlier still carry this illustration.
    const partial = { kind: "illustrative-3-8-partial", caption: "" } as const;
    rerender(<RhythmQuizNotation notation={partial!} onRenderError={errors} />);
    expect(
      container.querySelector(
        "svg[data-quiz-notation='illustrative-incomplete-3-8']"
      )
    ).toBeTruthy();
    expect(container.textContent).toContain("còn thiếu");
    expect(errors).not.toHaveBeenCalled();
  });

  it("keeps the time signature visible for a non-identification question that needs it", () => {
    const question = bank(1).find(
      item => item.notation?.kind === "canonical"
    );
    expect(question?.notation?.kind).toBe("canonical");
    const { container } = render(
      <RhythmQuizNotation
        notation={question!.notation!}
        onRenderError={vi.fn()}
      />
    );
    const svg = container.querySelector("svg")!;
    expect(svg.querySelector(".vf-timesignature")).not.toBeNull();
    expect(svg.getAttribute("data-rhythm-meter")).toBe("4/4");
  });

  it("completes a finite run with unique question IDs, visible A–D labels, canonical option mapping, and a fresh retry", () => {
    const { container } = render(<RhythmQuizScreen />);
    fireEvent.click(
      screen.getByRole("switch", {
        name: "Tự động chuyển câu tiếp theo",
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /^Level 1/ }));
    fireEvent.click(screen.getByRole("button", { name: "5 câu" }));
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu Quiz" }));
    const plannedCount = 5;
    const seenQuestionIds = new Set<string>();
    for (let index = 0; index < plannedCount; index += 1) {
      const prompt =
        container.querySelector("[data-question-id]")?.getAttribute("data-question-id") ?? "";
      const question = bank(1).find(candidate => candidate.id === prompt);
      expect(question).toBeTruthy();
      expect(seenQuestionIds.has(question!.id)).toBe(false);
      seenQuestionIds.add(question!.id);
      const answerButtons = Array.from(
        container.querySelectorAll<HTMLButtonElement>(".rhythm-quiz-option")
      );
      expect(answerButtons).toHaveLength(4);
      expect(question!.options).toHaveLength(4);
      answerButtons.forEach((button, optionIndex) => {
        const letter = ["A", "B", "C", "D"][optionIndex];
        const optionId = button.getAttribute("data-option-id");
        const option = question!.options.find(
          candidate => candidate.id === optionId
        );
        expect(option).toBeTruthy();
        expect(
          button.querySelector(".rhythm-quiz-option-letter")?.textContent
        ).toBe(letter);
        expect(button.getAttribute("aria-label")).toBe(
          `${letter}. ${option!.label}`
        );
      });
      const correctIndex = answerButtons.findIndex(
        button =>
          button.getAttribute("data-option-id") === question!.correctOptionId
      );
      const correctOption = question!.options.find(
        option => option.id === question!.correctOptionId
      )!;
      const correctLabel = `${["A", "B", "C", "D"][correctIndex]}. ${correctOption.label}`;
      expect(
        screen.getByText(`Câu ${index + 1} / ${plannedCount}`)
      ).toBeTruthy();
      fireEvent.click(answerButtons[correctIndex]);
      expect(screen.getByRole("status").textContent).toContain("+10 điểm");
      expect(
        screen.getByText(`Câu ${index + 1} / ${plannedCount}`)
      ).toBeTruthy();
      expect(
        screen.getByRole("progressbar").getAttribute("aria-valuenow")
      ).toBe(String(index + 1));
      fireEvent.click(screen.getByRole("button", { name: correctLabel }));
      expect(
        screen.getByRole("progressbar").getAttribute("aria-valuenow")
      ).toBe(String(index + 1));
      const nextName =
        index === plannedCount - 1 ? "Xem tổng kết" : "Câu tiếp theo";
      fireEvent.click(screen.getByRole("button", { name: nextName }));
    }
    expect(screen.getByRole("heading", { name: "Tổng kết Quiz" })).toBeTruthy();
    expect(
      Array.from(container.querySelectorAll(".rhythm-quiz-stat")).some(
        stat => stat.textContent === `${plannedCount * 10}Tổng điểm cuối`
      )
    ).toBe(true);
    expect(screen.getByText("Lượt làm bài")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /Quay (về|lại) Rhythm Training/ })
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Làm lại lượt này" }));
    const secondPrompt =
      container.querySelector("[data-question-id]")?.getAttribute("data-question-id") ?? "";
    expect(bank(1).some(candidate => candidate.id === secondPrompt)).toBe(
      true
    );
    expect(screen.getByText(/Lượt 2/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Về thiết lập" }));
    expect(
      screen.getByRole("heading", { name: "Trắc nghiệm kiến thức nhịp điệu" })
    ).toBeTruthy();
  });

  it("reports the correct displayed letter and canonical answer after an incorrect selection", () => {
    render(<RhythmQuizScreen />);
    fireEvent.click(
      screen.getByRole("switch", {
        name: "Tự động chuyển câu tiếp theo",
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu Quiz" }));
    const prompt =
      document.querySelector("[data-question-id]")?.getAttribute("data-question-id") ?? "";
    const question = bank(1).find(candidate => candidate.id === prompt)!;
    const answerButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>(".rhythm-quiz-option")
    );
    const correctIndex = answerButtons.findIndex(
      button =>
        button.getAttribute("data-option-id") === question.correctOptionId
    );
    const correctLetter = ["A", "B", "C", "D"][correctIndex];
    const wrongButton =
      answerButtons[(correctIndex + 1) % answerButtons.length];
    fireEvent.click(wrongButton);
    expect(screen.getByRole("status").textContent).toContain("+0 điểm");
    expect(screen.getByRole("status").textContent).toContain(
      `Đáp án đúng: ${correctLetter}. ${question.options.find(option => option.id === question.correctOptionId)!.label}`
    );
    expect(wrongButton.getAttribute("aria-pressed")).toBe("true");
    expect(wrongButton.disabled).toBe(true);
  });

  it("keeps correct feedback for 900 milliseconds, advances once, and opens final results automatically", () => {
    const { container } = render(<RhythmQuizScreen />);
    expect(
      screen
        .getByRole("switch", {
          name: "Tự động chuyển câu tiếp theo",
        })
        .getAttribute("aria-checked")
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "5 câu" }));
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu Quiz" }));
    vi.useFakeTimers();
    const plannedCount = 5;
    const seen = new Set<string>();
    for (let index = 0; index < plannedCount; index += 1) {
      const prompt =
        container.querySelector("[data-question-id]")?.getAttribute("data-question-id") ?? "";
      const question = bank(1).find(candidate => candidate.id === prompt)!;
      expect(seen.has(question.id)).toBe(false);
      seen.add(question.id);
      const incorrectOptionId = question.options.find(
        option => option.id !== question.correctOptionId
      )!.id;
      const chosenOptionId = index === 0 ? incorrectOptionId : question.correctOptionId;
      const option = container.querySelector<HTMLButtonElement>(
        `.rhythm-quiz-option[data-option-id="${chosenOptionId}"]`
      )!;
      fireEvent.click(option);
      expect(screen.getByRole("status").textContent).toContain(
        index === 0 ? "+0 điểm" : "+10 điểm"
      );
      expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
        String(index + 1)
      );
      if (index === 0) {
        act(() => vi.advanceTimersByTime(899));
        expect(
          container.querySelector(".rhythm-quiz-runline")?.textContent
        ).toContain("Câu 1 / 5");
        expect(screen.getByRole("status").textContent).toContain("+0 điểm");
        act(() => vi.advanceTimersByTime(1));
        expect(
          container.querySelector(".rhythm-quiz-runline")?.textContent
        ).toContain("Câu 2 / 5");
      } else if (index === plannedCount - 1) {
        act(() => vi.advanceTimersByTime(899));
        expect(
          screen.queryByRole("heading", { name: "Tổng kết Quiz" })
        ).toBeNull();
        expect(screen.getByText("Tổng kết sẽ tự mở sau 0,9 giây.")).toBeTruthy();
        act(() => vi.advanceTimersByTime(1));
        expect(
          screen.getByRole("heading", { name: "Tổng kết Quiz" })
        ).toBeTruthy();
      } else {
        act(() => vi.advanceTimersByTime(900));
        expect(
          container.querySelector(".rhythm-quiz-runline")?.textContent
        ).toContain(`Câu ${index + 2} / ${plannedCount}`);
      }
    }
    expect(
      Array.from(container.querySelectorAll(".rhythm-quiz-stat")).some(
        stat => stat.textContent === "40Tổng điểm cuối"
      )
    ).toBe(true);
  });

  it("keeps the answered question and feedback available when Auto Next is off", () => {
    const { container } = render(<RhythmQuizScreen />);
    fireEvent.click(
      screen.getByRole("switch", {
        name: "Tự động chuyển câu tiếp theo",
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "5 câu" }));
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu Quiz" }));
    vi.useFakeTimers();
    const prompt = container.querySelector("[data-question-id]")?.getAttribute("data-question-id") ?? "";
    const question = bank(1).find(candidate => candidate.id === prompt)!;
    fireEvent.click(
      container.querySelector<HTMLButtonElement>(
        `.rhythm-quiz-option[data-option-id="${question.correctOptionId}"]`
      )!
    );
    act(() => vi.advanceTimersByTime(5000));
    expect(
      container.querySelector(".rhythm-quiz-runline")?.textContent
    ).toContain("Câu 1 / 5");
    expect(screen.getByRole("button", { name: "Câu tiếp theo" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Câu tiếp theo" }));
    expect(
      container.querySelector(".rhythm-quiz-runline")?.textContent
    ).toContain("Câu 2 / 5");
  });

  it("does not auto-advance a confirmed Skip when Auto Next is on", () => {
    const { container } = render(<RhythmQuizScreen />);
    fireEvent.click(screen.getByRole("button", { name: "5 câu" }));
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu Quiz" }));
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Bỏ qua câu hỏi" }));
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận bỏ qua/ }));
    expect(
      container.querySelector(".rhythm-quiz-runline")?.textContent
    ).toContain("Câu 2 / 5");
    act(() => vi.advanceTimersByTime(5000));
    expect(
      container.querySelector(".rhythm-quiz-runline")?.textContent
    ).toContain("Câu 2 / 5");
    expect(screen.getByRole("button", { name: "Bỏ qua câu hỏi" })).toBeTruthy();
  });

  it("shows Mixed origin and creates a full 30-question run with no repeated source question", () => {
    render(<RhythmQuizScreen />);
    fireEvent.click(screen.getByRole("button", { name: /Hỗn hợp.*All Levels/i }));
    fireEvent.click(screen.getByRole("button", { name: "30 câu" }));
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu Quiz" }));
    expect(screen.getByText(/Câu này thuộc/)).toBeTruthy();
    expect(screen.getByText("Câu 1 / 30")).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuemax")).toBe("30");
  });

  it("confirms Skip once, keeps cancelled skips untouched, and reports all result score fields", () => {
    const { container } = render(<RhythmQuizScreen />);
    fireEvent.click(
      screen.getByRole("switch", {
        name: "Tự động chuyển câu tiếp theo",
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /^Level 1/ }));
    fireEvent.click(screen.getByRole("button", { name: "5 câu" }));
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu Quiz" }));
    const initialPrompt = document.querySelector(".rhythm-quiz-question")?.textContent;
    fireEvent.click(screen.getByRole("button", { name: "Bỏ qua câu hỏi" }));
    expect(screen.getByRole("dialog").textContent).toContain("trừ 5 điểm");
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục làm" }));
    expect(document.querySelector(".rhythm-quiz-question")?.textContent).toBe(initialPrompt);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "Bỏ qua câu hỏi" }));
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận bỏ qua/ }));
    expect(screen.getByText("Câu 2 / 5")).toBeTruthy();
    const secondPrompt = document.querySelector("[data-question-id]")?.getAttribute("data-question-id") ?? "";
    const secondQuestion = bank(1).find(question => question.id === secondPrompt)!;
    fireEvent.click(
      document.querySelector<HTMLButtonElement>(
        `.rhythm-quiz-option[data-option-id="${secondQuestion.correctOptionId}"]`
      )!
    );
    fireEvent.click(screen.getByRole("button", { name: "Câu tiếp theo" }));
    for (let skippedCount = 1; skippedCount <= 3; skippedCount += 1) {
      fireEvent.click(screen.getByRole("button", { name: "Bỏ qua câu hỏi" }));
      fireEvent.click(screen.getByRole("button", { name: /Xác nhận bỏ qua/ }));
    }
    expect(screen.getByRole("heading", { name: "Tổng kết Quiz" })).toBeTruthy();
    const summaryStats = Array.from(
      container.querySelectorAll(".rhythm-quiz-stat")
    ).map(stat => stat.textContent ?? "");
    expect(summaryStats).toContain("4Câu đã bỏ qua");
    expect(summaryStats).toContain("10Điểm cộng từ câu đúng");
    expect(summaryStats).toContain("10Điểm thực tế bị trừ khi bỏ qua");
    expect(summaryStats).toContain("0Tổng điểm cuối");
    expect(
      screen.queryByRole("button", { name: /Quay (về|lại) Rhythm Training/ })
    ).toBeNull();
  });

  it("offers the full 50-question practice run at Level 6", () => {
    render(<RhythmQuizScreen />);
    fireEvent.click(screen.getByRole("button", { name: /^Level 6/ }));
    expect(screen.getByRole("status").textContent).toContain(
      `Ngân hàng có ${bank(6).length} câu`
    );
    expect(
      screen.getByRole("button", { name: "50 câu" })
    ).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Bắt đầu Quiz" }) as HTMLButtonElement)
        .disabled
    ).toBe(false);
  });
});
