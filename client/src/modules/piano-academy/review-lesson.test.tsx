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
import { createAcademyStores } from "./academy-storage";
import { lessonOne as lesson } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { ReviewLesson } from "./review-lesson";
const { progress: progressStore, quiz: quizStore } =
  createAcademyStores(lesson);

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
    progressStore.visit("page-01");
    progressStore.navigate("page-01", "page-08");
    const progress = progressStore.read();
    const onPage = vi.fn();
    render(<ReviewLesson progress={progress} onPage={onPage} />);
    const goals = within(
      screen.getByRole("region", { name: "Những gì bạn đã học" })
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
    expect(quizStore.read().result?.passed).toBe(points >= 7);
  }
);

test("restores the most recent quiz, retains the earlier pass, and congratulates only with all pages complete", () => {
  for (const page of lesson.pages.slice(0, -1))
    progressStore.mark(page.id, true);
  const progress = progressStore.read();
  const onPage = vi.fn();
  const view = render(<ReviewLesson progress={progress} onPage={onPage} />);
  expect(courseResult().getByText("Chưa làm")).toBeTruthy();
  progressStore.mark("page-08", true);
  const complete = progressStore.read();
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
  expect(quizStore.read().result).toMatchObject({
    quizVersion: 1,
    latestScore: 6,
    bestScore: 7,
    passed: true,
  });
});

test("reopens correction navigation when another tab submits a newer attempt", () => {
  quizStore.submit(
    key.map((answer, index) => (index < 5 ? answer : answer === 0 ? 1 : 0))
  );
  render(<ReviewLesson progress={progressStore.read()} onPage={vi.fn()} />);
  fireEvent.click(quiz().getByRole("button", { name: "Xem câu sai" }));
  for (let index = 0; index < 2; index++)
    fireEvent.click(quiz().getByRole("button", { name: "Câu sai tiếp" }));
  expect(quiz().getByRole("heading", { name: /^Câu 8\./ })).toBeTruthy();

  const otherTab = createAcademyStores(lesson).quiz;
  const existingKeys = new Set(Object.keys(localStorage));
  // Suppress the writer's same-tab notification so the reader sees a storage event.
  const dispatch = vi.spyOn(window, "dispatchEvent").mockReturnValueOnce(true);
  try {
    otherTab.submit(key.map((answer, index) => (index === 0 ? 0 : answer)));
  } finally {
    dispatch.mockRestore();
  }
  const updatedKey = Object.keys(localStorage).find(
    key => !existingKeys.has(key)
  );
  expect(updatedKey).toBeDefined();
  fireEvent(window, new StorageEvent("storage", { key: updatedKey }));

  expect(quiz().getByText("7/8")).toBeTruthy();
  expect(quiz().queryByText(/Đáp án:/)).toBeNull();
  fireEvent.click(quiz().getByRole("button", { name: "Xem câu sai" }));
  expect(quiz().getByRole("heading", { name: /^Câu 1\./ })).toBeTruthy();
});
