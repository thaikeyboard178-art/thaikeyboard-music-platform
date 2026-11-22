// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import ScoredExam from "./ScoredExam";

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

describe("Scored setup parity", () => {
  it.each([
    ["note-reading", 6, ["Khóa nhạc", "Cách trả lời"]],
    ["rhythm-quiz", 6, []],
    ["chord-visual", 6, ["Đáp án", "Âm vực", "Cách hiển thị"]],
    ["chord-ear", 6, ["Đáp án", "Âm vực", "Cách phát", "Số lượt phát lại"]],
    ["pitch-visual", 5, ["Âm vực", "Hiển thị", "Khóa"]],
    ["pitch-ear", 6, ["Âm vực", "Dạng bài", "Cách phát", "Nghe lại"]],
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
