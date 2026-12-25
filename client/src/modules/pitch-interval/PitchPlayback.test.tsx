// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import PitchIntervalPage from "./PitchIntervalPage";

const { play } = vi.hoisted(() => ({
  play: vi.fn().mockResolvedValue({ durationSeconds: 0 }),
}));
vi.mock("../chord-recognition/audio/playback", () => ({
  ChordAudioPlayer: class { play = play; stop() {} },
}));

it("plays La4 and the hidden target independently and counts only target plays", async () => {
  render(<PitchIntervalPage />);
  const button = (name: string | RegExp) => screen.getByRole("button", { name });
  fireEvent.click(screen.getByRole("button", { name: /^Absolute Pitch/ }));
  fireEvent.click(button("Relative Pitch · La4 mẫu"));
  fireEvent.click(button("Bắt đầu luyện"));
  fireEvent.click(button("Phát La mẫu"));
  expect(play.mock.calls[0][0].map((n: { midi: number }) => n.midi)).toEqual([69]);
  await waitFor(() => expect(button("Phát nốt nhạc bí ẩn").hasAttribute("disabled")).toBe(false));
  fireEvent.click(button("Phát nốt nhạc bí ẩn"));
  expect(play.mock.calls[1][0]).toHaveLength(1);
  await waitFor(() => expect(button(/Phát nốt nhạc bí ẩn · còn 3/).hasAttribute("disabled")).toBe(false));
  fireEvent.click(button(/Phát nốt nhạc bí ẩn · còn 3/));
  expect(play.mock.calls[2][0]).toEqual(play.mock.calls[1][0]);
});
