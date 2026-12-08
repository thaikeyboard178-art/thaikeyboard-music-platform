// @vitest-environment jsdom
import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { MasteryPanel } from "./MasteryPanel";
import { exams } from "@shared/scoring/v1.js";

it("shows Highest, Continuous, MasteryScore and LeaderboardScore as separate values", () => {
  const report = {
    version: 1,
    exams: Object.keys(exams).map((exam, index) => ({
      exam,
      highestMasteredLevel: index === 0 ? 6 : 0,
      continuousMasteredLevel: index === 0 ? 2 : 0,
      hasMasteredLevel: index === 0,
      leaderboardScore: index === 0 ? 56.95 : 0,
      levels: [
        {
          level: 1,
          count: index === 0 ? 5 : 0,
          score: index === 0 ? 90 : null,
          confidence: index === 0 ? "sufficient" : "insufficient",
          status: index === 0 ? "mastered" : null,
          trend: null,
          trendDelta: null,
          history: [],
        },
      ],
    })),
  } as any;
  render(<MasteryPanel report={report} />);
  expect(screen.getByText(/Highest Mastered Level · 6/)).not.toBeNull();
  expect(screen.getByText(/Continuous Mastered Level · 2/)).not.toBeNull();
  expect(screen.getAllByText(/LeaderboardScore · Điểm xếp hạng/).length).toBe(
    7
  );
  expect(screen.getByText(/MasteryScore/)).not.toBeNull();
  expect(screen.getAllByText(/Chưa có/).length).toBeGreaterThan(0);
});
