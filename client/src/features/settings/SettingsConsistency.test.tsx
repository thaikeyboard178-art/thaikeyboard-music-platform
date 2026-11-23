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
import { afterEach, expect, it, vi } from "vitest";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import NoteReadingPage from "@/modules/note-reading/pages/NoteReadingPage";
import RhythmTrainingPage from "@/modules/rhythm-training/pages/RhythmTrainingPage";
import RhythmQuizScreen from "@/modules/rhythm-training/pages/RhythmQuizScreen";
import ChordRecognitionPage from "@/modules/chord-recognition/pages/ChordRecognitionPage";
import PitchIntervalPage from "@/modules/pitch-interval/PitchIntervalPage";

vi.mock("@/features/member/account", async load => {
  const actual = await load<typeof import("@/features/member/account")>();
  const guest = { status: "ready", user: null };
  return { ...actual, accountState: () => guest, useAccount: () => guest };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

const cases = [
  {
    exam: "note-reading",
    Page: NoteReadingPage,
    levels: 6,
    field: "Cách trả lời",
    choice: "Piano ảo",
  },
  {
    exam: "rhythm-quiz",
    Page: RhythmQuizScreen,
    levels: 6,
    field: "Chọn cấp độ Quiz",
  },
  {
    exam: "chord-visual",
    Page: ChordRecognitionPage,
    entry: /Visual Recognition/,
    role: "tab",
    levels: 6,
    field: "Cách hiển thị",
    choice: "Piano",
  },
  {
    exam: "chord-ear",
    Page: ChordRecognitionPage,
    entry: /Ear Training/,
    role: "tab",
    levels: 6,
    field: "Cách phát",
    choice: "Hòa thanh",
  },
  {
    exam: "pitch-visual",
    Page: PitchIntervalPage,
    entry: /Visual Training/,
    role: "button",
    levels: 5,
    field: "Hiển thị",
    choice: "Piano",
  },
  {
    exam: "pitch-ear",
    Page: PitchIntervalPage,
    entry: /Ear Training/,
    role: "button",
    levels: 6,
    field: "Dạng bài",
    choice: "Tìm nốt từ âm tham chiếu",
  },
] as const;

it.each(cases)(
  "keeps the same controls in both modes and starts the correct Scored exam for $exam",
  async item => {
    const { exam, Page, levels, field } = item;
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ id: "test", level: levels, revision: 0 })
      );
    vi.stubGlobal("fetch", fetchMock);
    render(<Page />);
    if ("entry" in item)
      fireEvent.click(screen.getByRole(item.role, { name: item.entry }));
    const levelGroup = screen.getByRole("group", {
      name: exam === "rhythm-quiz" ? "Chọn cấp độ Quiz" : "Level",
    });
    const last = within(levelGroup).getByRole("button", {
      name: new RegExp(`^Level ${levels}\\b`),
    });
    fireEvent.click(last);
    const option =
      "choice" in item
        ? within(screen.getByRole("group", { name: field })).getByRole(
            "button",
            { name: item.choice }
          )
        : last;
    fireEvent.click(option);
    const toggle = screen.getByRole("switch", { name: "Tự động chuyển câu tiếp theo" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    const modeGroup = screen.getByRole("group", { name: "Chế độ học" });
    expect(
      within(modeGroup)
        .getByRole("button", { name: "Luyện tập" })
        .getAttribute("aria-pressed")
    ).toBe("true");
    fireEvent.click(
      within(modeGroup).getByRole("button", { name: "Chấm điểm" })
    );
    expect(within(levelGroup).getAllByRole("button")).toHaveLength(levels);
    expect(last.getAttribute("aria-pressed")).toBe("true");
    expect(option.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("10 câu · Cố định")).toBeTruthy();
    fireEvent.click(
      within(modeGroup).getByRole("button", { name: "Luyện tập" })
    );
    expect(last.getAttribute("aria-pressed")).toBe("true");
    expect(option.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(
      within(modeGroup).getByRole("button", { name: "Chấm điểm" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu chấm điểm" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/scored/start",
        expect.anything()
      )
    );
    const [, init] = fetchMock.mock.calls.find(
      ([route]) => route === "/api/scored/start"
    )!;
    const payload = JSON.parse(init.body);
    expect(payload).toMatchObject({ exam, level: levels, action: "start", configuration: { autoAdvance: false } });
    if (exam !== "note-reading")
      expect(
        payload.configuration.questionCount ?? payload.configuration.count
      ).toBe(10);
  }
);

it("keeps Tap Level, meter and count-in selected in both modes", () => {
  const location = memoryLocation({ path: "/rhythm-training" });
  render(
    <Router hook={location.hook}>
      <RhythmTrainingPage />
    </Router>
  );
  fireEvent.click(screen.getByRole("button", { name: /Tap Rhythm/ }));
  const level = within(screen.getByRole("group", { name: "Level" })).getByRole(
    "button",
    { name: /^Level 3/ }
  );
  fireEvent.click(level);
  const meter = within(screen.getByRole("group", { name: "Nhịp" })).getByRole(
    "button",
    { name: "4/4" }
  );
  const countIn = within(
    screen.getByRole("group", { name: "Count-in trong Thiết lập" })
  ).getByRole("button", { name: "4 ô nhịp" });
  fireEvent.click(meter);
  fireEvent.click(countIn);
  for (const mode of ["Chấm điểm", "Luyện tập"]) {
    fireEvent.click(screen.getByRole("button", { name: mode }));
    for (const control of [level, meter, countIn])
      expect(control.getAttribute("aria-pressed")).toBe("true");
  }
});

it.each(cases.filter(item => item.exam.startsWith("chord-") || item.exam.startsWith("pitch-")))(
  "holds feedback until 900 ms or a manual click in $exam Practice",
  item => {
    if (!("entry" in item)) throw Error("Missing setup entry");
    vi.useFakeTimers();
    try {
      for (const auto of [true,false]) {
        const { Page } = item;
        const view = render(<Page />);
        fireEvent.click(screen.getByRole(item.role, {name:item.entry}));
        if (!auto) fireEvent.click(screen.getByRole("switch", {name:"Tự động chuyển câu tiếp theo"}));
        fireEvent.click(screen.getByRole("button", {name:"Bắt đầu luyện"}));
        const answer = view.container.querySelector<HTMLButtonElement>(".chord-answer-grid button")!;
        fireEvent.click(answer);
        const next = () => screen.queryByRole("button", {name:"Câu tiếp theo"});
        expect(next()).toBeTruthy();
        act(() => vi.advanceTimersByTime(899));
        expect(next()).toBeTruthy();
        act(() => vi.advanceTimersByTime(auto ? 1 : 3000));
        if (!auto) fireEvent.click(next()!);
        expect(next()).toBeNull();
        expect(view.container.textContent).toMatch(/Câu 2\s*\/\s*10/);
        view.unmount();
      }
    } finally { vi.useRealTimers(); }
  }
);
