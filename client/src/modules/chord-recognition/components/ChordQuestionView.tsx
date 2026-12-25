import React from "react";
import { Headphones, Play, Square } from "lucide-react";
import { PracticeActions, PracticeFeedback, PracticeOptions, PracticeProgress } from "@/features/training/PracticeView";
import type { ChordSession, PlaybackConfiguration } from "../types";
import { ChordStaff } from "../notation/ChordStaff";
import { ChordPiano } from "./ChordPiano";
import { PlaybackControls } from "./ChordSetup";
import { replayRemaining } from "../audio/playback";

export const chordMethodNames = { visual: "Nhìn hợp âm", ear: "Nghe hợp âm" } as const;

export function ChordQuestionView({ session, onAnswer, onNext, onSkip, onFinish, onPlay, onStopAudio, plays, busy, playback, setPlayback }: {
  session: ChordSession; onAnswer: (answer: string) => void; onNext: () => void; onSkip: () => void; onFinish: () => void;
  onPlay: () => void; onStopAudio: () => void; plays: number; busy: boolean; playback: PlaybackConfiguration; setPlayback: (p: PlaybackConfiguration) => void;
}) {
  const record = session.records[session.index];
  const question = record.question;
  const revealed = record.status !== "unanswered";
  const remaining = replayRemaining(plays, session.config.replayLimit);
  const visual = session.config.method === "visual";
  const total = session.questions.length;
  const last = session.index + 1 >= total;
  return <section className="practice-panel" aria-label="Bài luyện hợp âm">
    <PracticeProgress name={chordMethodNames[session.config.method]} level={session.config.level} sourceLevel={question.level}
      number={session.index + 1} total={total} done={session.index + (revealed ? 1 : 0)}
      correct={session.records.filter(r => r.status === "correct").length} />
    <h2 className="practice-question">{visual ? "Bạn nhận ra hợp âm nào?" : "Bạn nghe thấy hợp âm nào?"}</h2>
    {visual ? <div className="practice-stage chord-visual-stage">
      {session.config.display !== "piano" && <ChordStaff pitches={question.chord.pitches} reveal={revealed} />}
      {session.config.display !== "staff" && <ChordPiano pitches={question.chord.pitches} showLabels={revealed} />}
    </div> : <div className="practice-stage chord-ear-stage">
      <div className="chord-listen-mark"><Headphones size={40} /></div>
      <div className="chord-actions"><button className="chord-primary" disabled={busy || plays > 0 && remaining === 0} onClick={onPlay}><Play size={16} />Phát hợp âm bí ẩn</button><button className="chord-secondary" disabled={!busy} onClick={onStopAudio}><Square size={14} />Dừng phát</button></div>
      <p className="chord-muted" aria-live="polite">{plays === 0 ? "Lượt phát đầu tiên không tính vào số lần nghe lại." : remaining === null ? "Nghe lại không giới hạn." : `Còn ${remaining} lần nghe lại.`}</p>
      <details className="chord-playback-details"><summary>Tùy chỉnh cách nghe</summary><PlaybackControls value={playback} onChange={setPlayback} disabled={busy} /></details>
    </div>}
    <PracticeOptions options={question.choices} chosenId={record.answerId} correctId={question.correctAnswer.id} answered={revealed} onChoose={onAnswer} />
    {revealed && <PracticeFeedback correct={record.status === "correct"} answer={question.correctAnswer.label}
      explanation={`${question.chord.symbol} gồm các nốt ${question.chord.tones.map(n => n.name).join(" – ")}.`}
      auto={session.config.autoAdvance ?? true} last={last} />}
    <PracticeActions answered={revealed} last={last} onNext={onNext} onSkip={onSkip} onFinish={onFinish} />
  </section>;
}
