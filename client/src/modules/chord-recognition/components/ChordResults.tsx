import React from "react";
import { PracticeResults } from "@/features/training/PracticeView";
import type { ChordResult } from "../types";
import { chordMethodNames } from "./ChordQuestionView";
export function ChordResults({ result, onReplay, onNew, onSetup, saved }: { result: ChordResult; onReplay: () => void; onNew: () => void; onSetup: () => void; saved: boolean | null }) {
  return <PracticeResults name={chordMethodNames[result.method]} level={result.level}
    total={result.total ?? result.presented} correct={result.correct} incorrect={result.incorrect} skipped={result.skipped}
    note={saved === false && <p className="practice-note">Trình duyệt chưa lưu được kết quả này.</p>}
    rows={result.details.map(r => ({
      prompt: r.question.chord.symbol, status: r.status, answer: r.question.correctAnswer.label,
      choice: r.question.choices.find(c => c.id === r.answerId)?.label,
      explanation: `${r.question.chord.symbol}: ${r.question.chord.tones.map(n => n.name).join(" – ")}`,
    }))} onReplay={onReplay} onNew={onNew} onSetup={onSetup} />;
}
