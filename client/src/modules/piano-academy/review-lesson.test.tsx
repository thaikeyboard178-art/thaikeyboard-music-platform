// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, test, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { lesson, progressStore } from "./lesson-progress";
import { ReviewLesson } from "./review-lesson";
import { readReviewResult } from "./review-quiz";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const key = [1, 2, 0, 2, 1, 2, 0, 1];
const quiz = () =>
  within(screen.getByRole("region", { name: "Kiểm tra kiến thức cuối bài" }));
const courseResult = () =>
  within(screen.getByRole("region", { name: "Kết quả học tập" }));
const submit = () =>
  quiz().getByRole("button", { name: "Nộp bài" }) as HTMLButtonElement;

function answer(correct: number) {
  key.forEach((index, question) => {
    const radios = quiz().getAllByRole("radio");
    fireEvent.click(
      radios[question < correct ? index : (index + 1) % radios.length]
    );
    if (question < 7)
      fireEvent.click(quiz().getByRole("button", { name: "Câu tiếp theo" }));
  });
}

test.each([6, 7, 8])(
  "scores %i/8 at the correct threshold and leaves progress independent",
  points => {
    const progress = progressStore.navigate(
      progressStore.visit(progressStore.read(), "page-01"),
      "page-08"
    );
    progressStore.write(progress);
    const onPage = vi.fn();
    render(<ReviewLesson progress={progress} onPage={onPage} />);
    const goals = within(
      screen.getByRole("region", { name: "Những gì em đã học" })
    );
    expect(goals.getAllByRole("heading", { level: 3 })).toHaveLength(6);
    fireEvent.click(goals.getByRole("button", { name: "Trang 02 · Bỏ qua" }));
    expect(onPage).toHaveBeenCalledWith(1);

    expect(submit().disabled).toBe(true);
    expect(quiz().queryByText(/Đáp án:/)).toBeNull();
    fireEvent.click(quiz().getAllByRole("radio")[0]);
    fireEvent.click(quiz().getByRole("button", { name: "Câu tiếp theo" }));
    fireEvent.click(quiz().getByRole("button", { name: "Câu trước" }));
    expect((quiz().getAllByRole("radio")[0] as HTMLInputElement).checked).toBe(
      true
    );
    answer(points);
    expect(quiz().getByText("8/8 câu đã trả lời")).toBeTruthy();
    expect(quiz().queryByText(/Đáp án:/)).toBeNull();
    expect(submit().disabled).toBe(false);
    fireEvent.click(submit());
    expect(quiz().getByText(`${points}/8`)).toBeTruthy();
    expect(quiz().getByText(points >= 7 ? "✓ Đạt" : "Chưa đạt")).toBeTruthy();
    expect(courseResult().queryByText(/Chúc mừng!/)).toBeNull();
    expect(progressStore.read()).toEqual(progress);
    if (points < 8) {
      fireEvent.click(quiz().getByRole("button", { name: "Xem câu sai" }));
      expect(quiz().getByText(/Đáp án:/)).toBeTruthy();
    }
    expect(readReviewResult()?.passed).toBe(points >= 7);
  }
);

test("restores the most recent quiz, retains the earlier pass, and congratulates only with all pages complete", () => {
  let progress = progressStore.read();
  for (const page of lesson.pages.slice(0, -1))
    progress = progressStore.mark(progress, page.id, true);
  const onPage = vi.fn();
  const view = render(<ReviewLesson progress={progress} onPage={onPage} />);
  expect(courseResult().getByText("Chưa làm")).toBeTruthy();
  const complete = progressStore.mark(progress, "page-08", true);
  view.rerender(<ReviewLesson progress={complete} onPage={onPage} />);
  expect(courseResult().queryByText(/Chúc mừng!/)).toBeNull();
  view.rerender(<ReviewLesson progress={progress} onPage={onPage} />);
  answer(7);
  fireEvent.click(submit());
  expect(courseResult().queryByText(/Chúc mừng!/)).toBeNull();
  view.rerender(<ReviewLesson progress={complete} onPage={onPage} />);
  expect(courseResult().getByText(/Chúc mừng!/)).toBeTruthy();
  fireEvent.click(quiz().getByRole("button", { name: "Làm lại bài kiểm tra" }));
  expect(quiz().getByText("0/8 câu đã trả lời")).toBeTruthy();
  expect(submit().disabled).toBe(true);
  answer(6);
  fireEvent.click(submit());
  view.unmount();
  render(<ReviewLesson progress={complete} onPage={onPage} />);
  expect(quiz().getByText("6/8")).toBeTruthy();
  expect(courseResult().getByText("Chưa đạt")).toBeTruthy();
  expect(courseResult().getByText(/Đã đạt ở lần trước/)).toBeTruthy();
  expect(courseResult().getByText(/Chúc mừng!/)).toBeTruthy();
  fireEvent.click(
    courseResult().getByRole("button", { name: "Học lại Bài 01" })
  );
  expect(onPage).toHaveBeenCalledWith(0);
  expect(readReviewResult()).toMatchObject({
    quizVersion: 1,
    latestScore: 6,
    bestScore: 7,
    passed: true,
  });
});
