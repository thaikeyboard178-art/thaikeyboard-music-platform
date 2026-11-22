// @vitest-environment jsdom
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ScoredExam from "./ScoredExam";

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

it("shares Note Reading settings in both directions without changing the Practice question count", async () => {
  const { default: NoteReadingPage } = await import(
    "@/modules/note-reading/pages/NoteReadingPage"
  );
  render(<NoteReadingPage />);
  fireEvent.click(screen.getByRole("button", { name: /Khóa Fa/ }));
  fireEvent.click(screen.getByRole("button", { name: /Luyện tốc độ/ }));
  fireEvent.click(screen.getByRole("button", { name: "5 giây" }));
  fireEvent.click(screen.getByRole("button", { name: "30" }));
  fireEvent.click(screen.getByRole("button", { name: "Chấm điểm" }));
  const setup = screen.getByRole("region", { name: "Thiết lập đọc nốt" });
  expect(
    within(setup)
      .getByRole("button", { name: "Khóa Fa" })
      .getAttribute("aria-pressed")
  ).toBe("true");
  expect(
    within(setup)
      .getByRole("button", { name: "5 giây" })
      .getAttribute("aria-pressed")
  ).toBe("true");
  fireEvent.click(within(setup).getByRole("button", { name: "8 giây" }));
  fireEvent.click(
    within(setup).getByRole("switch", { name: "Tự động chuyển câu tiếp theo" })
  );
  expect(within(setup).getByText("10 câu · Cố định")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Luyện tập" }));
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
      render(
        <ScoredExam
          exam="note-reading"
          settings={{ level: 1, configuration: { autoAdvance } }}
        >
          {start => <button onClick={start}>Bắt đầu chấm điểm</button>}
        </ScoredExam>
      );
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
