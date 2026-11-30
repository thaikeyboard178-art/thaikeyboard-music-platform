// @vitest-environment jsdom
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Router } from "wouter";
import PianoAcademy from "./index";
import { AcademyHomeContent } from "./academy-home";
import { createAcademyStores } from "./academy-storage";
import { lessonOneDefinition } from "./lesson-one";
import { lessonRegistry } from "./lesson-registry";
import { lessonPath, academyPath } from "./paths";
import { sampleFor } from "./piano-audio";
import { StaffNotation } from "./staff-notation";

const path = "/piano-academy/book-1/chapter-01/lesson-02";
const sample = vi.fn();
const starts = vi.fn();
const stops = vi.fn();
const gainChanges = vi.fn();

class SampleAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  close = vi.fn(async () => {});
  decodeAudioData = vi.fn(async () => ({}));

  createGain() {
    return {
      gain: {
        value: 1,
        setTargetAtTime: gainChanges,
        setValueAtTime: gainChanges,
      },
      connect: <T,>(node: T) => node,
      disconnect: vi.fn(),
    };
  }

  createBufferSource() {
    return {
      playbackRate: { value: 1 },
      start: starts,
      stop: stops,
      connect: <T,>(node: T) => node,
      disconnect: vi.fn(),
    };
  }
}

beforeEach(() => {
  localStorage.clear();
  sample.mockReset();
  starts.mockReset();
  stops.mockReset();
  gainChanges.mockReset();
  vi.stubGlobal("AudioContext", SampleAudioContext);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/api/member") return new Response(null, { status: 404 });
      sample(url);
      return new Response(new Uint8Array([1, 2, 3]));
    })
  );
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  HTMLElement.prototype.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  history.replaceState(null, "", "/");
});

const button = (name: string | RegExp) =>
  screen.getByRole<HTMLButtonElement>("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const tab = (name: string) =>
  screen.getByRole<HTMLButtonElement>("tab", { name });
const selectTab = (name: string) => fireEvent.click(tab(name));

async function openLesson(url = path) {
  history.replaceState(null, "", url);
  const view = render(
    <Router>
      <PianoAcademy />
    </Router>
  );
  await screen.findByRole("tab", { name: "Khuông nhạc" });
  return view;
}

test("staff geometry has five equally spaced lines, four spaces and a ledger line through middle C", () => {
  const choose = vi.fn();
  const { container } = render(
    <StaffNotation
      clef
      onSelectStep={choose}
      notes={[
        { step: 0, x: 120 },
        { step: 1, x: 150 },
        { step: -1, x: 180 },
        { step: -2, x: 210 },
      ]}
    />
  );

  const staff = container.querySelector("svg[data-staff]")!;
  const lines = [...staff.querySelectorAll("line[data-staff-line]")].sort(
    (a, b) =>
      Number(a.getAttribute("data-staff-line")) -
      Number(b.getAttribute("data-staff-line"))
  );
  expect(
    lines.map(line => Number(line.getAttribute("data-staff-line")))
  ).toEqual([1, 2, 3, 4, 5]);
  const y = (element: Element, attribute: string) =>
    Number(element.getAttribute(attribute));
  const coordinates = lines.map(line => y(line, "y1"));
  const [bottom, second] = coordinates;
  expect(bottom).toBeGreaterThan(second);
  const spacing = bottom - second;
  expect(coordinates).toEqual(
    [0, 1, 2, 3, 4].map(index => bottom - index * spacing)
  );

  const guides = [...staff.querySelectorAll("ellipse[data-staff-guide]")];
  expect(guides).toHaveLength(9);
  for (const [step, guide] of guides.entries()) {
    expect(y(guide, "cy")).toBe(bottom - (step * spacing) / 2);
    expect(guide.nextElementSibling?.textContent).toBe(
      String(Math.floor(step / 2) + 1)
    );
  }
  const hitTargets = [...container.querySelectorAll("[data-staff-step]")];
  const steps = hitTargets.map(target =>
    Number(target.getAttribute("data-staff-step"))
  );
  expect(steps.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  for (const number of [1, 2, 3, 4, 5]) {
    click(`Dòng kẻ số ${number}`);
    expect(choose).toHaveBeenLastCalledWith((number - 1) * 2);
  }
  for (const number of [1, 2, 3, 4]) {
    click(`Khe số ${number}`);
    expect(choose).toHaveBeenLastCalledWith(number * 2 - 1);
  }

  expect(staff.querySelector('[data-staff-clef="treble"]')).toBeTruthy();
  const note = (step: number) =>
    staff.querySelector(`ellipse[data-staff-note="${step}"]`)!;
  expect(y(note(0), "cy")).toBe(bottom);
  expect(y(note(1), "cy")).toBe(bottom - spacing / 2);
  expect(y(note(-1), "cy")).toBe(bottom + spacing / 2);
  expect(y(note(-2), "cy")).toBe(bottom + spacing);
  const ledgers = staff.querySelectorAll("[data-staff-ledger]");
  expect(ledgers).toHaveLength(1);
  expect(y(ledgers[0], "y1")).toBe(y(note(-2), "cy"));
  expect(y(ledgers[0], "y2")).toBe(y(note(-2), "cy"));
  expect(y(ledgers[0], "x1")).toBeLessThan(y(note(-2), "cx"));
  expect(y(ledgers[0], "x2")).toBeGreaterThan(y(note(-2), "cx"));
});

test("Bài 02 is registered, discoverable from Academy Home, and opens directly without offering future pages", async () => {
  const lesson = lessonRegistry.resolve(path);
  expect(lesson?.id).toBe("lesson-02");
  expect(
    lesson?.pages
      .filter(page => page.status === "available")
      .map(page => page.id)
  ).toEqual([
    "page-01",
    "page-02",
    "page-03",
    "page-04",
    "page-05",
    "page-06",
    "page-07",
    "page-08",
  ]);
  expect(lessonRegistry.resolve(path + "/")?.id).toBe(lesson?.id);
  expect(
    lessonRegistry.resolve(lessonPath(lessonOneDefinition))?.pages
  ).toHaveLength(8);

  history.replaceState(null, "", academyPath);
  const home = render(
    <Router>
      <AcademyHomeContent />
    </Router>
  );
  click(/Bài 02 — Đọc nốt nhạc/);
  expect(
    screen
      .getAllByRole<HTMLAnchorElement>("link")
      .map(link => link.getAttribute("href"))
  ).toContain(path + "?page=page-01");
  home.unmount();

  const view = await openLesson(path + "?page=page-01");
  expect(
    screen.getByRole("heading", { name: /làm quen với khuông nhạc/i })
  ).toBeTruthy();
  expect(button("Trang trước").disabled).toBe(false);
  expect(screen.getByText("Trang 09 / 16")).toBeTruthy();
  expect(
    screen.getByRole("heading", { level: 1 }).querySelector("em")?.textContent
  ).toBe("09.");
  expect(button("Trang sau").disabled).toBe(false);
  const select = screen.queryByRole<HTMLSelectElement>("combobox", {
    name: "Chọn trang",
  });
  if (select) expect(Array.from(select.options)).toHaveLength(16);
  view.unmount();

  const reopened = await openLesson(path);
  expect(tab("Khuông nhạc").getAttribute("aria-selected")).toBe("true");
  reopened.unmount();

  history.replaceState(null, "", path + "?page=page-09");
  render(
    <Router>
      <PianoAcademy />
    </Router>
  );
  expect(
    screen.getByRole("heading", { name: "Không tìm thấy trang học" })
  ).toBeTruthy();
});

test("staff discovery, wrong-answer retry, popup dismissal and tab changes retain question state", async () => {
  await openLesson();
  expect(screen.getAllByRole("tab")).toHaveLength(3);
  expect(screen.getAllByRole("tabpanel")).toHaveLength(1);

  click("Dòng kẻ số 1");
  expect(button("Dòng kẻ số 1").getAttribute("aria-pressed")).toBe("true");
  click("Khe số 4");
  expect(button("Khe số 4").getAttribute("aria-pressed")).toBe("true");
  click("Bắt đầu kiểm tra");

  const prompt = () => screen.getByText("Chọn dòng kẻ số 3.");
  expect(prompt()).toBeTruthy();
  expect(screen.getByText(/Khuông nhạc gồm 5 dòng kẻ và 4 khe/)).toBeTruthy();
  expect(document.querySelectorAll("[data-staff-guide]")).toHaveLength(0);
  expect(screen.queryByRole("button", { name: "Dòng kẻ số 3" })).toBeNull();
  expect(button("Vị trí trên khuông E").getAttribute("aria-pressed")).toBe(
    "false"
  );
  click("Hiện gợi ý");
  expect(document.querySelectorAll("[data-staff-guide]")).toHaveLength(9);
  expect(screen.queryByRole("button", { name: "Tiếp theo" })).toBeNull();
  click("Ẩn gợi ý");
  expect(document.querySelectorAll("[data-staff-guide]")).toHaveLength(0);
  click("Vị trí trên khuông A");
  click("Toàn màn hình");
  expect(button("Thoát chế độ tập trung")).toBeTruthy();
  const why = button("Vì sao?");
  why.focus();
  fireEvent.click(why);
  const dialog = screen.getByRole("dialog");
  expect(
    dialog.getAttribute("aria-labelledby") || dialog.getAttribute("aria-label")
  ).toBeTruthy();
  expect(dialog.contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(button("Thoát chế độ tập trung")).toBeTruthy();
  // Native dialogs receive cancel when the browser handles Escape.
  if (dialog.hasAttribute("open"))
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(why);
  expect(prompt()).toBeTruthy();
  expect(button("Vị trí trên khuông A").getAttribute("aria-pressed")).toBe(
    "true"
  );

  const staff = tab("Khuông nhạc");
  staff.focus();
  fireEvent.keyDown(staff, { key: "ArrowRight" });
  expect(tab("Vị trí nốt").getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(tab("Vị trí nốt"));
  expect(screen.queryByText("Chọn dòng kẻ số 3.")).toBeNull();
  selectTab("Khuông nhạc");
  expect(prompt()).toBeTruthy();
  expect(button("Vị trí trên khuông A").getAttribute("aria-pressed")).toBe(
    "true"
  );
  click("Vị trí trên khuông E");
  click("Tiếp theo");
  expect(screen.getByText("Chọn khe số 2.")).toBeTruthy();
});

test("clef and piano each play one sampled middle C and share a highlight while assessment hides the answer", async () => {
  await openLesson();
  selectTab("Khóa Sol & Đô giữa");
  const staff = button("Nghe nốt Đô giữa C4");
  const piano = button("Phím Đô giữa C4");
  expect(starts).not.toHaveBeenCalled();

  await act(async () => {
    fireEvent.click(staff);
  });
  await waitFor(() => expect(starts).toHaveBeenCalledTimes(1));
  expect(sample).toHaveBeenCalledTimes(1);
  expect(sample).toHaveBeenCalledWith(sampleFor(60).url);
  expect(sampleFor(60).root).toBe(60);
  expect(piano.getAttribute("aria-pressed")).toBe("true");

  // The sample voice must release before re-attacking the same MIDI note.
  await waitFor(() => expect(stops).toHaveBeenCalledTimes(1));
  await act(async () => {
    fireEvent.click(piano);
  });
  await waitFor(() => expect(starts).toHaveBeenCalledTimes(2));
  expect(sample).toHaveBeenCalledTimes(1);
  expect(staff.getAttribute("aria-pressed")).toBe("true");

  click("Tắt tiếng");
  expect(gainChanges).toHaveBeenLastCalledWith(0, 0);
  click("Bật tiếng");
  expect(gainChanges).toHaveBeenLastCalledWith(0.75 * 0.48, 0, 0.015);

  click("Kiểm tra C4");
  expect(screen.getByText("Đâu là nốt Đô giữa C4?")).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Nghe nốt Đô giữa C4" })
  ).toBeNull();
  expect(screen.queryByRole("button", { name: "Phím Đô giữa C4" })).toBeNull();
  for (const choice of ["Vị trí A", "Vị trí B", "Vị trí C"])
    expect(button(choice).getAttribute("aria-pressed")).not.toBe("true");
  click("Vị trí A");
  expect(starts).toHaveBeenCalledTimes(2);
  expect(button("Vì sao?")).toBeTruthy();
});

test("page progress persists only after all three activities and stays isolated from Lesson 01", async () => {
  const lesson = lessonRegistry.resolve(path)!;
  const progress = createAcademyStores(lesson).progress;
  const original = createAcademyStores(lessonOneDefinition).progress;
  const firstBefore = original.read();
  const view = await openLesson();
  const passed = () => progress.read().passedExercisePageIds;
  expect(passed()).toEqual([]);
  expect(
    screen.queryByRole("button", { name: "Đánh dấu đã học xong" })
  ).toBeNull();

  click("Bắt đầu kiểm tra");
  for (const [index, answer] of [
    "Vị trí trên khuông E",
    "Vị trí trên khuông D",
    "Vị trí trên khuông I",
  ].entries()) {
    click(answer);
    if (index < 2) click("Tiếp theo");
  }
  expect(passed()).toEqual([]);

  selectTab("Vị trí nốt");
  expect(screen.getByText("Nốt nằm ở đâu?")).toBeTruthy();
  click("Trong khe"); // Wrong for the initial line note. Keep the example open.
  expect(button("Vì sao?")).toBeTruthy();
  for (const [index, answer] of [
    "Trên dòng",
    "Trong khe",
    "Dòng kẻ phụ",
  ].entries()) {
    click(answer);
    if (index < 2) click("Tiếp theo");
  }
  expect(passed()).toEqual([]);

  selectTab("Khóa Sol & Đô giữa");
  click("Kiểm tra C4");
  click("Vị trí A");
  expect(passed()).toEqual([]);
  click("Vị trí B");
  await waitFor(() => expect(passed()).toEqual(["page-01"]));
  expect(progress.read().pages["page-01"]?.status).toBe("completed");
  expect(original.read()).toEqual(firstBefore);

  view.unmount();
  const reopened = await openLesson(path);
  expect(
    createAcademyStores(lesson).progress.read().passedExercisePageIds
  ).toEqual(["page-01"]);
  click("Mục lục");
  const contents = within(screen.getByRole("dialog"));
  expect(
    contents.getByRole("button", { name: /Trang 09.*đã học xong/i })
  ).toBeTruthy();
  reopened.unmount();

  render(<AcademyHomeContent />);
  const contentsHome = within(
    screen.getByRole("navigation", { name: "Mục lục sách" })
  );
  click(/Bài 02 — Đọc nốt nhạc/);
  expect(
    contentsHome.getByText(/Trang 09 — Làm quen với khuông nhạc/i).parentElement
      ?.textContent
  ).toContain("✓");
  expect(
    contentsHome
      .getByRole("link", { name: "Trang 16 — Luyện tập luân phiên hai khóa" })
      .getAttribute("href")
  ).toBe(path + "?page=page-08");
  expect(
    screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")
  ).toBe(path + "?page=page-02");
});

test("Book 1 navigates across lessons with one TOC and exactly 16 pages", async () => {
  const view = await openLesson();
  expect(screen.getByText("Trang 09 / 16")).toBeTruthy();
  click("Mục lục");
  const contents = within(screen.getByRole("dialog"));
  const second = contents
    .getByText("Bài 02 — Đọc nốt nhạc trên khuông nhạc")
    .closest("details")!;
  expect(second.open).toBe(true);
  expect(
    contents
      .getByRole("button", { name: /Trang 09/ })
      .getAttribute("aria-current")
  ).toBe("page");
  const pending = [...second.querySelectorAll('[aria-disabled="true"]')];
  expect(
    pending.map(entry => entry.textContent?.match(/Trang (\d+)/)?.[1])
  ).toEqual([]);
  click("Đóng");
  click("Trang trước");
  await waitFor(() => {
    expect(screen.getByText("Trang 08 / 16")).toBeTruthy();
    expect(window.location.pathname).toBe(lessonPath(lessonOneDefinition));
    expect(window.location.search).toBe("");
  });
  fireEvent.click(await screen.findByRole("button", { name: "Trang sau" }));
  await waitFor(() => {
    expect(screen.getByText("Trang 09 / 16")).toBeTruthy();
    expect(window.location.pathname).toBe(path);
    expect(window.location.search).toBe("");
  });
  click("Trang sau");
  expect(screen.getByText("Trang 10 / 16")).toBeTruthy();
  click("Trang sau");
  expect(screen.getByText("Trang 11 / 16")).toBeTruthy();
  click("Trang sau");
  expect(screen.getByText("Trang 12 / 16")).toBeTruthy();
  for (const pageNumber of [13, 14, 15, 16]) {
    click("Trang sau");
    expect(screen.getByText(`Trang ${pageNumber} / 16`)).toBeTruthy();
  }
  expect(button("Trang sau").disabled).toBe(true);
  for (let index = 0; index < 7; index++) click("Trang trước");
  expect(screen.getByText("Trang 09 / 16")).toBeTruthy();
  click("Mục lục");
  const first = screen
    .getByText("Bài 01 — Khám phá đàn Piano")
    .closest("details")!;
  first.open = true;
  click(/Trang 03 — Bảy nốt nhạc/);
  await screen.findByText("Trang 03 / 16");
  await waitFor(() => {
    expect(
      createAcademyStores(lessonOneDefinition).progress.read().lastVisitedPageId
    ).toBe("page-03");
  });
  expect(
    createAcademyStores(lessonRegistry.resolve(path)!).progress.read()
      .lastVisitedPageId
  ).toBe("page-01");
  view.unmount();
});
