import React, { useEffect, useRef, useState } from "react";
import {
  EXAM_LENGTH,
  exams,
  type ExamId,
  type XPResult,
} from "@shared/scoring/v1.js";
import { accountState, refreshAccount } from "@/features/member/account";
import { VexFlowStaff } from "@/modules/note-reading/notation/VexFlowStaff";
import { noteAtDiatonicPosition } from "@/modules/note-reading/notation/musicTheory";
import type { Clef } from "@/modules/note-reading/types";
import { RhythmQuizNotation } from "@/modules/rhythm-training/quiz/RhythmQuizNotation";
import type { QuizNotation } from "@/modules/rhythm-training/quiz/questionBank";
import { ChordStaff } from "@/modules/chord-recognition/notation/ChordStaff";
import { ChordAudioPlayer } from "@/modules/chord-recognition/audio/playback";
import type { ChordPitch } from "@/modules/chord-recognition/types";
import { loadPianoBuffer } from "@/modules/rhythm-training/audio/experienceAudio";
import { PairView } from "@/modules/pitch-interval/PairView";
import { ModeStatus, XPResultView } from "./LearningMode";

type Question = {
  prompt: string;
  choices: string[];
  notation?: QuizNotation;
  note?: { clef: Clef; position: number };
  chord?: ChordPitch[];
  pair?: [ChordPitch, ChordPitch];
  audio?: number[];
};
type Answer = {
  prompt: string;
  choice: string | null;
  answer: string;
  status: string;
  explanation?: string;
};
type Result = XPResult & {
  completed: boolean;
  correct: number;
  incorrect: number;
  skipped: number;
  accuracy: number | null;
  answers: Answer[];
};
type Run = {
  id: string;
  level: number;
  revision: number;
  question?: Question;
  result?: Result;
  cumulativeXP?: number | null;
};
type Command =
  | { action: "start"; id: string; exam: ExamId; level: number }
  | {
      action: "answer" | "finish";
      id: string;
      revision: number;
      choice?: number | null;
    };
const formats: Partial<Record<ExamId, string>> = {
  "note-reading":
    "Chọn tên nốt trên khuông. Level 1 khóa Sol, Level 2 khóa Fa, Level 3 trộn hai khóa. Level 4–6 thêm lần lượt 1–3 dòng kẻ phụ mỗi phía.",
  "rhythm-quiz":
    "10 câu từ ngân hàng hiện có. Nếu Level có ít hơn 10 câu, bài thi bổ sung câu từ các Level trước.",
  "chord-visual": "Đọc hợp âm trên khuông và chọn loại hợp âm.",
  "chord-ear":
    "Nghe giai điệu rồi hòa thanh bằng piano. Tối đa 3 lượt phát mỗi câu.",
  "pitch-visual": "Đọc hai nốt trên khuông khóa Sol và chọn tên quãng.",
  "pitch-ear": "Nghe hai nốt piano phát lần lượt. Tối đa 3 lượt phát mỗi câu.",
};

export default function ScoredExam({
  exam,
  initialLevel = 1,
  onActive,
}: {
  exam: ExamId;
  initialLevel?: number;
  onActive: (active: boolean) => void;
}) {
  const [level, setLevel] = useState(initialLevel);
  const [run, setRun] = useState<Run>();
  const [pending, setPending] = useState<Command>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [audioError, setAudioError] = useState("");
  const [notationError, setNotationError] = useState("");
  const [plays, setPlays] = useState(0);
  const [confirm, setConfirm] = useState<"skip" | "finish">();
  const owner = useRef<string | undefined>(undefined);
  const inflight = useRef(false);
  const player = useRef<ChordAudioPlayer | undefined>(undefined);
  const audioBusy = useRef(false);
  const audioGeneration = useRef(0);
  const audioTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  function silence() {
    ++audioGeneration.current;
    audioBusy.current = false;
    clearTimeout(audioTimer.current);
    player.current?.stop();
  }
  useEffect(() => silence, []);
  async function act(command: Command) {
    if (inflight.current) return;
    inflight.current = true;
    setBusy(true);
    setPending(command);
    setConfirm(undefined);
    setError("");
    silence();
    try {
      if (!owner.current) {
        const account =
          accountState().status === "ready"
            ? accountState()
            : await refreshAccount();
        if (account.status !== "ready")
          throw Error("Chưa xác định được tài khoản. Hãy thử lại.");
        owner.current = account.user?.id ?? "guest";
      }
      const response = await fetch(
        "/api/scored/" + (command.action === "start" ? "start" : "submit"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Member-Account": owner.current,
          },
          body: JSON.stringify(command),
        }
      );
      const data = await response.json();
      if (!response.ok) throw Error(data.error ?? "Chưa lưu được bài thi.");
      setRun(data);
      setPending(undefined);
      if (!run || data.revision !== run.revision) {
        setPlays(0);
        setNotationError("");
        setAudioError("");
      }
      onActive(true);
      if (data.result && owner.current !== "guest")
        window.dispatchEvent(new Event("member-session-saved"));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Chưa kết nối được máy chủ."
      );
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  }
  function start() {
    void act({ action: "start", id: crypto.randomUUID(), exam, level });
  }
  function reset() {
    silence();
    setRun(undefined);
    setPending(undefined);
    setError("");
    owner.current = undefined;
    onActive(false);
  }
  function answer(choice: number | null) {
    if (run)
      void act({
        action: "answer",
        id: run.id,
        revision: run.revision,
        choice,
      });
  }
  async function play(midi: number[]) {
    if (audioBusy.current || plays >= 3) return;
    audioBusy.current = true;
    const generation = ++audioGeneration.current;
    setAudioError("");
    try {
      player.current ??= new ChordAudioPlayer(undefined, loadPianoBuffer);
      const pitches = midi.map(value => ({ midi: value }) as ChordPitch);
      const plan = await player.current.play(pitches, {
        mode: exam === "chord-ear" ? "both" : "melody",
        direction: midi[0] > midi[1] ? "descending" : "ascending",
        spacingMs: exam === "chord-ear" ? 350 : 450,
      });
      if (audioGeneration.current !== generation) return;
      setPlays(count => count + 1);
      audioTimer.current = setTimeout(
        () => {
          audioBusy.current = false;
        },
        (plan.durationSeconds + 0.05) * 1000
      );
    } catch {
      if (audioGeneration.current !== generation) return;
      audioBusy.current = false;
      setAudioError("Chưa phát được âm thanh. Hãy thử lại.");
    }
  }
  const q = run?.question;
  const r = run?.result;
  const disabled = busy || !!pending;
  return (
    <section className="learning-exam" aria-label="Bài thi chấm điểm">
      <h2>{exams[exam].label}</h2>
      {!run && (
        <>
          <label>
            Level{" "}
            <select
              disabled={disabled}
              value={level}
              onChange={e => setLevel(Number(e.target.value))}
            >
              {Array.from({ length: exams[exam].levels }, (_, i) => (
                <option key={i + 1}>{i + 1}</option>
              ))}
            </select>
          </label>
          <p>
            {EXAM_LENGTH} câu · Tối đa {level * 20} XP
          </p>
          <p>
            {exam === "rhythm-quiz" && level === 5
              ? "4 câu Level 5 và 6 câu từ các Level trước."
              : formats[exam]}
          </p>
          <button
            type="button"
            className="learning-primary"
            disabled={disabled}
            onClick={start}
          >
            Bắt đầu chấm điểm
          </button>
        </>
      )}
      {run && q && (
        <>
          <ModeStatus mode="scored" />
          <p>
            Level {run.level} · Câu {run.revision + 1}/{EXAM_LENGTH}
          </p>
          <h3>{q.prompt}</h3>
          {q.note && (
            <VexFlowStaff
              note={noteAtDiatonicPosition(
                q.note.clef,
                q.note.position,
                run.id
              )}
            />
          )}
          {q.notation && (
            <RhythmQuizNotation
              notation={q.notation}
              onRenderError={setNotationError}
            />
          )}
          {q.chord && <ChordStaff pitches={q.chord} />}
          {q.pair && (
            <PairView
              first={q.pair[0]}
              second={q.pair[1]}
              display="staff"
              clef="treble"
            />
          )}
          {q.audio && (
            <p>
              <button
                type="button"
                disabled={plays >= 3 || disabled}
                onClick={() => void play(q.audio!)}
              >
                {exam === "chord-ear"
                  ? "Phát hợp âm bí ẩn"
                  : "Phát hai nốt bí ẩn"}{" "}
                ({3 - plays} lượt còn lại)
              </button>
            </p>
          )}
          {notationError && (
            <p role="alert">
              Chưa hiện được ký âm câu này. Bạn có thể kết thúc phiên.
            </p>
          )}
          {audioError && <p role="alert">{audioError}</p>}
          <div className="learning-answers">
            {q.choices.map((label, i) => (
              <button
                type="button"
                key={i}
                disabled={
                  disabled ||
                  !!confirm ||
                  !!notationError ||
                  (!!q.audio && plays === 0)
                }
                onClick={() => answer(i)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="learning-actions">
            {confirm ? (
              <>
                <span>
                  {confirm === "skip"
                    ? "Bỏ qua sẽ trừ nửa trọng số câu."
                    : "Kết thúc sớm sẽ không cộng XP."}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    confirm === "skip"
                      ? answer(null)
                      : void act({
                          action: "finish",
                          id: run.id,
                          revision: run.revision,
                        })
                  }
                >
                  Xác nhận
                </button>
                <button type="button" onClick={() => setConfirm(undefined)}>
                  Hủy
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={disabled || !!notationError}
                  onClick={() => setConfirm("skip")}
                >
                  Bỏ qua
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setConfirm("finish")}
                >
                  Kết thúc phiên
                </button>
              </>
            )}
          </div>
        </>
      )}
      {r && (
        <>
          <p>
            Chấm điểm · Level {run.level} ·{" "}
            {r.completed ? "Hoàn thành" : "Dừng sớm"}
          </p>
          <p>
            {r.correct} đúng · {r.incorrect} sai · {r.skipped} bỏ qua ·{" "}
            {EXAM_LENGTH - r.answers.length} chưa làm
          </p>
          <p>
            Accuracy:{" "}
            {r.accuracy == null
              ? "Chưa có"
              : Number(r.accuracy.toFixed(2)) + "%"}
          </p>
          {run.cumulativeXP == null && r.reason !== "guest" && (
            <p>Đăng nhập trước khi bắt đầu phiên để tích lũy XP.</p>
          )}
          <XPResultView
            result={r}
            completed={r.completed}
            cumulativeXP={run.cumulativeXP}
          />
          <details>
            <summary>Chi tiết từng câu</summary>
            <ol>
              {r.answers.map((a, index) => (
                <li key={index}>
                  <strong>
                    {a.status === "correct"
                      ? "Đúng"
                      : a.status === "skipped"
                        ? "Bỏ qua"
                        : "Sai"}
                  </strong>{" "}
                  · {a.prompt}
                  <div>
                    {a.choice && <>Bạn chọn {a.choice}. </>}Đáp án {a.answer}.
                  </div>
                  {a.explanation && <p>{a.explanation}</p>}
                </li>
              ))}
            </ol>
          </details>
          <button type="button" onClick={reset}>
            Về thiết lập
          </button>
        </>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          {pending && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void act(pending)}
            >
              Thử lại
            </button>
          )}{" "}
          {pending?.action === "start" && (
            <button type="button" onClick={reset}>
              Về thiết lập
            </button>
          )}
        </p>
      )}
    </section>
  );
}
