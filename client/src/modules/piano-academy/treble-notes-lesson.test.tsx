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
import { createAcademyStores } from "./academy-storage";
import { lessonOneDefinition } from "./lesson-one";
import { lessonTwoDefinition } from "./lesson-two";
import { lessonPath } from "./paths";
import { sampleFor } from "./piano-audio";

const path = lessonPath(lessonTwoDefinition);
const expected = [
  ["Đô", "C4", 60, -2],
  ["Rê", "D4", 62, -1],
  ["Mi", "E4", 64, 0],
  ["Fa", "F4", 65, 1],
  ["Sol", "G4", 67, 2],
  ["La", "A4", 69, 3],
  ["Si", "B4", 71, 4],
] as const;
const start = vi.fn<(rate: number) => void>();
const stop = vi.fn();
const gain = vi.fn();

class AudioTestContext {
  state = "running";
  currentTime = 0;
  destination = {};
  close = vi.fn(async () => {});
  decodeAudioData = vi.fn(async () => ({}));

  createGain() {
    return {
      gain: { value: 1, setTargetAtTime: gain, setValueAtTime: gain },
      connect: <T,>(target: T) => target,
      disconnect: vi.fn(),
    };
  }

  createBufferSource() {
    const playbackRate = { value: 1 };
    return {
      playbackRate,
      start: () => start(playbackRate.value),
      stop,
      connect: <T,>(target: T) => target,
      disconnect: vi.fn(),
    };
  }
}

beforeEach(() => {
  localStorage.clear();
  start.mockClear();
  stop.mockClear();
  gain.mockClear();
  vi.stubGlobal("AudioContext", AudioTestContext);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/member"
        ? new Response(null, { status: 404 })
        : new Response(new Uint8Array([1, 2, 3]))
    )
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
  localStorage.clear();
  history.replaceState(null, "", "/");
});

const group = () => within(screen.getByRole("tabpanel"));
const button = (name: string) => group().getByRole("button", { name });
const choose = (name: string) => fireEvent.click(button(name));
const tab = (name: string) => screen.getByRole("tab", { name });
const switchTo = (name: string) => fireEvent.click(tab(name));
const diagram = () =>
  screen.getByRole("tabpanel").querySelector("svg[data-staff]")!;
const heads = () => [...diagram().querySelectorAll("ellipse[data-staff-note]")];
const noteButtonNames = expected.map(([name, pitch]) => name + " · " + pitch);

async function open(url = path + "?page=page-02") {
  history.replaceState(null, "", url);
  const view = render(
    <Router>
      <PianoAcademy />
    </Router>
  );
  await screen.findByRole("tab", { name: "Khám phá 7 nốt" });
  expect(screen.getByText("Trang 10 / 16")).toBeTruthy();
  return view;
}

test("discovers C4–B4 with the shared staff geometry and one pitched sample per staff or piano activation", async () => {
  await open();
  const svg = diagram();
  const staffLines = [...svg.querySelectorAll("line[data-staff-line]")];
  expect(staffLines).toHaveLength(5);
  const base = Number(staffLines[0].getAttribute("y1"));
  const space = base - Number(staffLines[1].getAttribute("y1"));
  expect(staffLines.map(line => Number(line.getAttribute("y1")))).toEqual(
    [0, 1, 2, 3, 4].map(step => base - step * space)
  );
  expect(heads().map(el => Number(el.getAttribute("cy")))).toEqual(
    expected.map(([, , , step]) => base - (step * space) / 2)
  );
  expect(
    svg.querySelector("[data-staff-clef]")?.getAttribute("transform")
  ).toContain(`translate(0 ${base - space})`);
  const ledger = svg.querySelectorAll("line[data-staff-ledger]");
  expect(ledger).toHaveLength(1);
  expect(ledger[0].getAttribute("y1")).toBe(heads()[0].getAttribute("cy"));
  expect(
    [...svg.querySelectorAll(".pa-staff-caption")].map(el => el.textContent)
  ).toEqual(noteButtonNames);

  for (const [index, [name, pitch, midi]] of expected.entries()) {
    await act(async () => choose(name + " · " + pitch));
    expect(start).toHaveBeenCalledTimes(index + 1);
    expect(start).toHaveBeenLastCalledWith(sampleFor(midi).rate);
    expect(button(name + "4").getAttribute("aria-pressed")).toBe("true");
  }
  choose("Tên trên khuông");
  expect(svg.querySelectorAll(".pa-staff-caption")).toHaveLength(0);
  expect(group().queryByRole("button", { name: "Đô · C4" })).toBeNull();

  await act(async () => {
    fireEvent.keyDown(button("Mi4"), { key: "Enter" });
    fireEvent.keyUp(button("Mi4"), { key: "Enter" });
  });
  expect(start).toHaveBeenCalledTimes(8);
  expect(start).toHaveBeenLastCalledWith(sampleFor(64).rate);
  expect(
    heads()
      .find(el => el.closest(".pa-staff-note-active"))
      ?.getAttribute("data-staff-note")
  ).toBe("0");
  expect(group().queryByRole("button", { name: "Đô5" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Tắt tiếng" }));
  expect(gain).toHaveBeenLastCalledWith(0, 0);
  fireEvent.click(screen.getByRole("button", { name: "Bật tiếng" }));
  expect(gain).toHaveBeenLastCalledWith(0.75 * 0.48, 0, 0.015);

  switchTo("Tìm tên nốt");
  expect(stop).toHaveBeenCalledTimes(8);
  switchTo("Khám phá 7 nốt");
  await act(async () => choose("Nốt trên khuông 1"));
  const help = button("Vì sao các nốt nằm xen kẽ trên dòng và khe?");
  help.focus();
  fireEvent.click(help);
  const dialog = screen.getByRole("dialog");
  expect(
    within(dialog).getByText(/từ dòng sang khe, hoặc từ khe sang dòng/)
  ).toBeTruthy();
  expect(dialog.querySelectorAll("ellipse[data-staff-note]")).toHaveLength(3);
  expect(dialog.contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(help);
});

test("practises the two seven-question rounds without revealing answers, persists only full completion, and leaves earlier pages intact", async () => {
  const { progress } = createAcademyStores(lessonTwoDefinition);
  const firstLesson = createAcademyStores(lessonOneDefinition).progress;
  firstLesson.mark("page-04", true);
  progress.passExercise("page-01");
  progress.mark("page-01", true);
  const initialFirst = firstLesson.read();
  const view = await open();
  expect(progress.read().passedExercisePageIds).toEqual(["page-01"]);
  await act(async () => {
    for (const name of noteButtonNames.slice(0, -1)) choose(name);
  });

  switchTo("Tìm tên nốt");
  expect(diagram().getAttribute("aria-label")).toBe(
    "Khuông khóa Sol có một nốt"
  );
  expect(diagram().querySelectorAll(".pa-staff-caption")).toHaveLength(0);
  expect(
    group().queryByRole("button", { name: /C4|D4|E4|F4|G4|A4|B4/ })
  ).toBeNull();
  choose("Si");
  expect(group().getByText("Chưa đúng. Bạn thử lại nhé.")).toBeTruthy();
  const why = button("Vì sao?");
  why.focus();
  fireEvent.click(why);
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText(/dòng kẻ phụ đầu tiên/)).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
  expect(document.activeElement).toBe(why);
  expect(group().getByRole("heading").textContent).toContain("Câu 1/7");
  switchTo("Tìm vị trí nốt");
  switchTo("Tìm tên nốt");
  expect(group().getByText("Chưa đúng. Bạn thử lại nhé.")).toBeTruthy();

  const base = Number(
    diagram().querySelector("[data-staff-line='1']")?.getAttribute("y1")
  );
  const seenNames = new Set<number>();
  for (let index = 0; index < 7; index++) {
    expect(heads()).toHaveLength(1);
    const step = (base - Number(heads()[0].getAttribute("cy"))) / 8;
    const answer = expected.find(([, , , position]) => position === step)!;
    seenNames.add(step);
    await act(async () => choose(answer[0]));
    if (index < 6) choose("Câu tiếp theo");
  }
  expect(seenNames.size).toBe(7);
  expect(group().getByText("Đã trả lời đúng cả 7 câu.")).toBeTruthy();
  expect(progress.read().passedExercisePageIds).toEqual(["page-01"]);

  switchTo("Tìm vị trí nốt");
  expect(heads()).toHaveLength(0);
  const targets = group().getAllByRole("button", {
    name: /Vị trí trên khuông [A-G]/,
  });
  expect(targets).toHaveLength(7);
  expect(
    targets.every(target => target.getAttribute("aria-pressed") === "false")
  ).toBe(true);
  choose("Vị trí trên khuông A");
  expect(heads()).toHaveLength(0);
  expect(group().getByText("Chưa đúng. Bạn thử lại nhé.")).toBeTruthy();
  const seenPositions = new Set<string>();
  for (let index = 0; index < 7; index++) {
    const question = group().getByRole("heading").textContent!;
    const offset = expected.findIndex(([, pitch]) => question.includes(pitch));
    const [name, pitch, midi, step] = expected[offset];
    seenPositions.add(pitch);
    await act(async () => choose("Vị trí trên khuông " + "ABCDEFG"[offset]));
    expect(heads()[0].getAttribute("data-staff-note")).toBe(String(step));
    expect(start).toHaveBeenLastCalledWith(sampleFor(midi).rate);
    expect(
      group().getByRole("img", { name: `Phím ${name} · ${pitch} đang sáng` })
    ).toBeTruthy();
    if (index < 6) choose("Câu tiếp theo");
  }
  expect(seenPositions.size).toBe(7);
  expect(progress.read().passedExercisePageIds).toEqual(["page-01"]);
  switchTo("Khám phá 7 nốt");
  await act(async () => choose("Si · B4"));
  await waitFor(() =>
    expect(progress.read().passedExercisePageIds).toEqual([
      "page-01",
      "page-02",
    ])
  );
  expect(progress.read().pages["page-02"]?.status).toBe("completed");
  expect(firstLesson.read()).toEqual(initialFirst);
  view.unmount();
  await open(path);
  expect(
    within(screen.getByRole("tabpanel").closest("section")!).getByText(
      "Bạn đã hoàn thành trang này."
    )
  ).toBeTruthy();
});
