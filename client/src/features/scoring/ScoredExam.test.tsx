// @vitest-environment jsdom
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ScoredExam from "./ScoredExam";

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

describe("Scored setup parity", () => {
  it.each([
    ["note-reading", 6, ["Khóa nhạc", "Cách trả lời"]],
    ["rhythm-quiz", 6, []],
    ["chord-visual", 6, ["Đáp án", "Âm vực", "Cách hiển thị"]],
    ["chord-ear", 6, ["Đáp án", "Âm vực", "Cách phát", "Số lượt phát lại"]],
    ["pitch-visual", 5, ["Hiển thị", "Khóa"]],
    ["pitch-ear", 6, ["Dạng bài", "Cách phát", "Nghe lại"]],
  ] as const)(
    "shows editable setup and a fixed ten-question paper for %s",
    (exam, levels, labels) => {
      render(<ScoredExam exam={exam} onActive={() => undefined} />);
      const level = screen.getByLabelText("Level") as HTMLSelectElement;
      expect(level.options).toHaveLength(levels);
      expect(screen.getByText(/10 câu · Tối đa/)).toBeTruthy();
      for (const label of labels)
        expect(screen.getByLabelText(label)).toBeTruthy();
      fireEvent.change(level, { target: { value: String(levels) } });
      expect(level.value).toBe(String(levels));
      const stored = JSON.parse(
        sessionStorage.getItem(`thaikeyboard-scored-config:${exam}`)!
      );
      expect(stored.level).toBe(levels);
    }
  );
});

it("shares Note Reading settings in both directions without changing the Practice question count", async () => {
  const { default: NoteReadingPage } = await import(
    "@/modules/note-reading/pages/NoteReadingPage"
  );
  const { within } = await import("@testing-library/react");
  render(<NoteReadingPage />);
  fireEvent.click(screen.getByRole("button", { name: /Khóa Fa/ }));
  fireEvent.click(screen.getByRole("button", { name: /Luyện tốc độ/ }));
  fireEvent.click(screen.getByRole("button", { name: "5 giây" }));
  fireEvent.click(screen.getByRole("button", { name: "30" }));
  fireEvent.click(screen.getByRole("button", { name: "Chấm điểm" }));
  const scored = await screen.findByRole("region", {
    name: "Bài thi chấm điểm",
  });
  expect(
    (within(scored).getByLabelText("Khóa nhạc") as HTMLSelectElement).value
  ).toBe("bass");
  const time = within(scored).getByLabelText(
    "Giới hạn thời gian mỗi câu"
  ) as HTMLSelectElement;
  expect(time.value).toBe("5");
  fireEvent.change(time, { target: { value: "8" } });
  fireEvent.click(within(scored).getByLabelText("Tự động chuyển câu"));
  expect(within(scored).getByText(/10 câu · Tối đa/)).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "Luyện tập" })
  );
  expect(
    screen.getByRole("button", { name: "8 giây" }).getAttribute("aria-pressed")
  ).toBe("true");
  expect(
    screen.getByRole("button", { name: "30" }).getAttribute("aria-pressed")
  ).toBe("true");
  expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
});

it.each([false, true])(
  "advances only as configured after verified feedback (auto: %s)",
  async autoAdvance => {
    const account = await import("@/features/member/account");
    vi.spyOn(account, "accountState").mockReturnValue({
      status: "ready",
      user: null,
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          id: "test",
          level: 1,
          revision: 1,
          feedback: { status: "correct", answer: "La" },
        })
      )
      .mockResolvedValueOnce(
        Response.json({ id: "test", level: 1, revision: 1 })
      );
    vi.stubGlobal("fetch", fetchMock);
    try {
      render(<ScoredExam exam="note-reading" onActive={() => undefined} />);
      if (!autoAdvance)
        fireEvent.click(screen.getByLabelText("Tự động chuyển câu"));
      fireEvent.click(
        screen.getByRole("button", { name: "Bắt đầu chấm điểm" })
      );
      const next = await screen.findByRole("button", { name: "Câu tiếp theo" });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      if (!autoAdvance) fireEvent.click(next);
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2), {
        timeout: 1800,
      });
      expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
        action: "next",
        revision: 1,
      });
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  }
);
