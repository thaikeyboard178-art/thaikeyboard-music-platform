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

vi.mock("./piano-audio", () => ({
  PianoAudio: class {
    setVolume() {}
    silence() {}
    release() {}
    dispose() {}
    async press() {
      return "playing";
    }
  },
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
});
const tab = (name: string) =>
  fireEvent.click(screen.getByRole("tab", { name }));
const panel = () => within(screen.getByRole("tabpanel"));
const feedback = () => panel().getByRole("status").textContent;
const click = (name: string | RegExp) =>
  fireEvent.click(panel().getByRole("button", { name }));
const select = (name: string, value: string) =>
  fireEvent.change(panel().getByRole("combobox", { name }), {
    target: { value },
  });
function press(name: string) {
  const key = panel().getByRole("button", { name });
  fireEvent.keyDown(key, { key: "Enter" });
  fireEvent.keyUp(key, { key: "Enter" });
}

test("reviews both black-key groups, names and unlabelled notes with retry and retained state", async () => {
  render(
    <ReviewLesson
      active
      volume={1}
      progress={progressStore.read()}
      onPage={() => {}}
    />
  );
  press("Đô♯3");
  click("Kiểm tra");
  expect(panel().getByText(/cùng một nhóm/)).toBeTruthy();
  press("Rê♯3");
  click("Kiểm tra");
  expect(feedback()).toBe("Chính xác!");
  select("Nhóm phím đen", "3");
  ["Fa♯3", "Sol♯3", "La♯3"].forEach(press);
  click("Kiểm tra");
  expect(feedback()).toBe("Chính xác!");
  select("Ôn tập", "names");
  click("B");
  click("Kiểm tra");
  expect(panel().getByText(/Ký hiệu chưa đúng/)).toBeTruthy();
  click("C");
  tab("Thực hành");
  expect(panel().getByText("Ngón được tô cam mang số mấy?")).toBeTruthy();
  tab("Kiến thức");
  click("Kiểm tra");
  expect(feedback()).toBe("Chính xác!");
  select("Ôn tập", "find");
  const keyboard = screen
    .getByRole("tabpanel")
    .querySelector(".review-quiz:not([hidden]) .pa-keys")!;
  expect(keyboard.textContent).toBe("");
  press("Phím trắng 1");
  click("Kiểm tra");
  expect(panel().getByText(/Phím chưa đúng/)).toBeTruthy();
  click("Thử lại");
  press("Phím trắng 5");
  click("Kiểm tra");
  expect(feedback()).toBe("Chính xác!");
  await Promise.resolve();
});

test("shows skipped pages until all eight are explicitly complete and preserves history on review", () => {
  const onPage = vi.fn();
  let progress = progressStore.navigate(
    progressStore.visit(progressStore.read(), "page-01"),
    "page-08"
  );
  progress = progressStore.mark(progress, "page-08", true);
  const tree = (saved: typeof progress) => (
    <ReviewLesson active volume={1} progress={saved} onPage={onPage} />
  );
  const view = render(tree(progress));
  tab("Tổng kết");
  expect(panel().getByText("2/8 trang đã học xong")).toBeTruthy();
  expect(panel().queryByText(/Chúc mừng/)).toBeNull();
  expect(panel().getAllByText("✕")).toHaveLength(6);
  click(/03\. Bảy nốt/);
  expect(onPage).toHaveBeenCalledWith(2);
  for (const page of lesson.pages)
    progress = progressStore.mark(progress, page.id, true);
  progressStore.write(progress);
  view.rerender(tree(progressStore.read()));
  expect(panel().getByText("8/8 trang đã học xong")).toBeTruthy();
  expect(panel().getByText(/Chúc mừng!/)).toBeTruthy();
  click("Học lại Bài 01");
  expect(onPage).toHaveBeenLastCalledWith(0);
  expect(progressStore.completedCount(progressStore.read())).toBe(8);
});
