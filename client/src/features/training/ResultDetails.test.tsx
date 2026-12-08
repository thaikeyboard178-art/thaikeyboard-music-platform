// @vitest-environment jsdom
import React from "react";
import { render, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PracticeDetail } from "../member/PracticeDetail";
import type { PracticeRecord } from "../member/savePractice";
import { QuestionDetails, answerStatus } from "./ResultDetails";

describe("per-question result tables", () => {
  it("separates choice, answer and outcome for the interval example", () => {
    const rows = [
      {prompt:"D♯4 → A♯3",choice:"P4",answer:"P4"},
      {prompt:"B4 → E♯5",choice:"P5",answer:"Tritone"},
      {prompt:"C4 → G4",choice:null,answer:"P5",skipped:true},
      {prompt:"C4 → E4",choice:null,answer:"M3"}
    ].map(r => ({...r,status:answerStatus(r.choice,r.answer,r.skipped)}));
    const {container}=render(<QuestionDetails rows={rows} />);
    const details=container.querySelector("details")!;
    expect(details.open).toBe(false);
    details.open=true;
    expect([...container.querySelectorAll("tbody tr")].map(row=>[...row.querySelectorAll("td")].map(cell=>cell.textContent))).toEqual([
      ["Đúng","P4","P4"],["Sai","P5","Tritone"],["Bỏ qua","—","P5"],["Chưa trả lời","—","M3"]
    ]);
  });
  it("reads verified answers nested in saved XP and keeps the server verdict", () => {
    const session={mode:"visual",details:{xp:{answers:[{status:"correct",choice:"MIDI 60",answer:"C",prompt:"Đọc nốt"}]}}} as unknown as PracticeRecord;
    const {container}=render(<PracticeDetail session={session}/>);
    const row=within(container.querySelector("tbody tr") as HTMLElement);
    expect(row.getByText("Đúng")).toBeTruthy();
    expect(row.getByText("MIDI 60")).toBeTruthy();
  });
});
