import { AUTO_ADVANCE_DELAY_MS } from "@/features/training/useAutoAdvance";
import { QuestionDetails } from "@/features/training/ResultDetails";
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
import type { NoteAnswer } from "@/modules/note-reading/types";
import { RhythmQuizNotation, RhythmQuizPrompt, RhythmQuizPhraseStaff } from "@/modules/rhythm-training/quiz/RhythmQuizNotation";
import type { QuizNotation } from "@/modules/rhythm-training/quiz/questionBank";
import { ChordStaff } from "@/modules/chord-recognition/notation/ChordStaff";
import { ChordAudioPlayer } from "@/modules/chord-recognition/audio/playback";
import type { ChordPitch } from "@/modules/chord-recognition/types";
import { loadPianoBuffer } from "@/modules/rhythm-training/audio/experienceAudio";
import { PairView } from "@/modules/pitch-interval/PairView";
import { VirtualPiano } from "@/modules/note-reading/components/VirtualPiano";
import { ChordPiano } from "@/modules/chord-recognition/components/ChordPiano";
import "@/modules/chord-recognition/pages/chord.css";
import "@/modules/pitch-interval/pitch.css";
import {
  ModeStatus,
  XPResultView,
  type SharedExamSettings,
} from "./LearningMode";

type Question = {
  prompt: string;
  choices: string[];
  notation?: QuizNotation;
  note?: {
    clef: Clef;
    position: number;
    letter?: string;
    octave?: number;
    pitchValue?: number;
  };
  chord?: ChordPitch[];
  pair?: [ChordPitch, ChordPitch];
  audio?: number[]; listening?:boolean; plays?:number;
  reference?: string;
  playback?: {
    mode: "melody" | "harmony" | "both";
    direction: "ascending" | "descending" | "random";
    spacingMs: number;
  };
  spacing?: number;
  replay?: number;
  display?: "staff" | "piano" | "both";
  clef?: Clef;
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
  feedback?: Answer;
  remainingMs?: number | null;
  cumulativeXP?: number | null;
};
type Config = Record<string, any>;
type Command =
  | {
      action: "start";
      id: string;
      exam: ExamId;
      level: number;
      configuration: Config;
    }
  | {
      action: "answer" | "finish" | "timeout" | "next";
      id: string;
      revision: number;
      choice?: number | null;
      pitch?: number;
    };
export default function ScoredExam({
  exam,
  settings,
  children,
}: {
  exam: ExamId;
  settings: SharedExamSettings;
  children: (start: () => void, blocked: boolean) => React.ReactNode;
}) {
  const [run, setRun] = useState<Run>();
  const [issuedConfiguration, setConfiguration] = useState<Config>();
  const { level } = settings;
  const configuration =
    issuedConfiguration ?? (settings.configuration as Config);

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
    requestId.current=undefined;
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
      const key = "mt04-active:"+owner.current+":"+exam+":"+level;
      if(command.action==="start"){
        try{
          const previous=sessionStorage.getItem(key);
          if(previous){
            const resumed=await fetch("/api/scored/resume",{method:"POST",headers:{"Content-Type":"application/json","X-Member-Account":owner.current},body:JSON.stringify({id:previous})});
            if(resumed.ok){
              const data=await resumed.json();
              if(!data.result && data.exam===exam && data.level===level){setRun(data);setConfiguration(data.configuration);setPlays(data.question?.plays??0);setPending(undefined);return;}
            }else if(![404,410].includes(resumed.status))throw Error("Chưa thể mở lại phiên.");
            sessionStorage.removeItem(key);
          }
        }catch(cause){if(!(cause instanceof DOMException))throw cause;}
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
      try{if(data.result)sessionStorage.removeItem(key);else if(data.configuration?.assessmentVersion >= 2)sessionStorage.setItem(key,data.id);}catch{}
      setRun(data);
      if (data.configuration) {
        setConfiguration(data.configuration);
        try {
          sessionStorage.setItem(
            `thaikeyboard-scored-config:${exam}`,
            JSON.stringify({
              level: data.level,
              configuration: data.configuration,
            })
          );
        } catch {
          /* Storage is optional. */
        }
      }
      setPending(undefined);
      if (!run || data.revision !== run.revision) {
        setPlays(data.question?.plays ?? 0);
        setNotationError("");
        setAudioError("");
      }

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
    void act({
      action: "start",
      id: crypto.randomUUID(),
      exam,
      level,
      configuration: { ...(exam==="note-reading"?{answerMethod:settings.configuration.answerMethod??"multiple-choice"}:{}), autoAdvance: settings.configuration.autoAdvance ?? true },
    });
  }
  function reset() {
    silence();
    setRun(undefined);
    setPending(undefined);
    setError("");
    owner.current = undefined;

    setConfiguration(undefined);
  }
  function answer(choice: number | null, pitch?: number) {
    if (run)
      void act({
        action: "answer",
        id: run.id,
        revision: run.revision,
        choice,
        pitch,
      });
  }
  const requestId=useRef<string|undefined>(undefined);
  async function play(midi: number[]) {
    const replayLimit =
      exam === "chord-ear" ? configuration.replayLimit : configuration.replay;
    const maxPlays =
      replayLimit == null || replayLimit === 0
        ? Number.POSITIVE_INFINITY
        : replayLimit + 1;
    if (audioBusy.current || plays >= maxPlays) return;
    audioBusy.current = true;
    const generation = ++audioGeneration.current;
    setAudioError("");
    try {
      let granted:number|undefined;
      if(q?.listening && run){
        requestId.current ??= crypto.randomUUID();
        const response=await fetch("/api/scored/listen",{method:"POST",headers:{"Content-Type":"application/json","X-Member-Account":owner.current??"guest"},body:JSON.stringify({id:run.id,revision:run.revision,requestId:requestId.current})});
        const data=await response.json();
        if(generation!==audioGeneration.current)return;
        if(!response.ok){if(response.status===409)setPlays(2);throw Error(data.error);}
        midi=data.audio;granted=data.plays;
        requestId.current=undefined;
        setPlays(data.plays);
      }
      player.current ??= new ChordAudioPlayer(undefined, loadPianoBuffer);
      const pitches = midi.map(value => ({ midi: value }) as ChordPitch);
      const playback = q?.playback ?? {
        mode: configuration.playback,
        direction:
          configuration.direction === "up"
            ? "ascending"
            : configuration.direction === "down"
              ? "descending"
              : configuration.direction === "random"
                ? "random"
                : midi[0] > midi[1]
                  ? "descending"
                  : "ascending",
        spacingMs: q?.spacing ?? configuration.spacing ?? 450,
      };
      const plan = await player.current.play(pitches, {
        mode: playback.mode,
        direction: playback.direction,
        spacingMs: playback.spacingMs,
      });
      if (audioGeneration.current !== generation) return;
      if(granted===undefined)setPlays(count => count + 1);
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
  useEffect(()=>{
    if (!q?.note || configuration.answerMethod!=="multiple-choice" || pending || busy || confirm) return;
    function keydown(event:KeyboardEvent){
      if(event.repeat || !/^[1-7]$/.test(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
      if(event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT","TEXTAREA","SELECT"].includes(event.target.tagName)))return;
      const label=["Đô","Rê","Mi","Fa","Sol","La","Si"][Number(event.key)-1];
      const index=q!.choices.indexOf(label);
      if(index>=0){event.preventDefault();answer(index);}
    }
    window.addEventListener("keydown",keydown);return ()=>window.removeEventListener("keydown",keydown);
  },[q,pending,busy,confirm,configuration.answerMethod]);
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (!run || busy || pending) return;
    const { id, revision } = run;
    if (run.feedback && (configuration.autoAdvance || (exam === "note-reading" && run.feedback.choice === "Hết giờ"))) {
      const next = setTimeout(
        () => void act({ action: "next", id, revision }),
        AUTO_ADVANCE_DELAY_MS
      );
      return () => clearTimeout(next);
    }
    if (!run.question || run.remainingMs == null) {
      setSeconds(null);
      return;
    }
    const end = performance.now() + run.remainingMs;
    const tick = () =>
      setSeconds(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    tick();
    const clock = setInterval(tick, 100);
    const timeout = setTimeout(
      () => void act({ action: "timeout", id, revision }),
      run.remainingMs
    );
    return () => {
      clearInterval(clock);
      clearTimeout(timeout);
    };
  }, [run, busy, pending]);
  const r = run?.result;
  const disabled = busy || !!pending;
  return (
    <>
      {!run && children(start, disabled)}
      {(run || error) && (
        <section className="learning-exam" aria-label="Bài thi chấm điểm">
          {run && <h2>{exams[exam].label}</h2>}
          {run?.feedback && (
            <div>
              <ModeStatus mode="scored" />
              <p role="status">
                {run.feedback.choice === "Hết giờ"
                  ? "Hết giờ"
                  : run.feedback.status === "correct"
                    ? "Đúng"
                    : run.feedback.status === "skipped"
                      ? "Đã bỏ qua"
                      : "Sai"}{" "}
                · Đáp án: {run.feedback.answer}
              </p>
              <button
                disabled={disabled}
                onClick={() =>
                  void act({
                    action: "next",
                    id: run.id,
                    revision: run.revision,
                  })
                }
              >
                Câu tiếp theo
              </button>
            </div>
          )}
          {run && q && (
            <>
              <ModeStatus mode="scored" />
              <p>
                Level {run.level} · Câu {run.revision + 1}/{EXAM_LENGTH}
              </p>
              <h3><RhythmQuizPrompt prompt={q.prompt} /></h3>
              {run.remainingMs != null && seconds != null && (
                <p>Còn {seconds} giây</p>
              )}
              {q.reference && <p>Âm tham chiếu: {q.reference}</p>}
              {q.note && (
                <VexFlowStaff
                  note={noteAtDiatonicPosition(
                    q.note.clef,
                    q.note.position,
                    run.id
                  )}
                />
              )}
              {q.note && configuration.answerMethod === "piano" && (
                <VirtualPiano nameOnly={configuration.assessmentVersion >= 2}
                  target={noteAtDiatonicPosition(
                    q.note.clef,
                    q.note.position,
                    run.id
                  )}
                  disabled={disabled || !!confirm}
                  revealWhenDisabled={false}
                  lastAnswer={null}
                  lastAnswerCorrect={null}
                  onAnswer={(note: NoteAnswer) => answer(0, note.pitchValue)}
                />
              )}
              {!q.notation && <RhythmQuizPhraseStaff prompt={q.prompt} onRenderError={setNotationError} />}
              {q.notation && (
                <RhythmQuizNotation
                  notation={q.notation}
                  onRenderError={setNotationError}
                />
              )}
              {q.chord && q.display !== "piano" && (
                <ChordStaff pitches={q.chord} />
              )}
              {q.chord && q.display !== "staff" && (
                <ChordPiano pitches={q.chord} showLabels={false} />
              )}
              {q.pair && (
                <PairView
                  first={q.pair[0]}
                  second={q.pair[1]}
                  display={q.display ?? "staff"}
                  clef={q.clef ?? "treble"}
                />
              )}
              {(q.audio || q.listening) && (
                <p>
                  <button
                    type="button"
                    disabled={
                      !!pending ||
                      (exam === "chord-ear"
                        ? configuration.replayLimit != null &&
                          plays >= configuration.replayLimit + 1
                        : exam === "pitch-ear"
                          ? configuration.replay !== 0 &&
                            plays >= configuration.replay + 1
                          : false)
                    }
                    onClick={() => void play(q.audio ?? [])}
                  >
                    {exam === "chord-ear"
                      ? "Phát hợp âm bí ẩn"
                      : "Phát hai nốt bí ẩn"}{" "}
                    {(exam === "chord-ear" &&
                      configuration.replayLimit == null) ||
                    (exam === "pitch-ear" && configuration.replay === 0)
                      ? "(không giới hạn lượt phát)"
                      : `(${Math.max(0, (exam === "pitch-ear" ? configuration.replay + 1 : configuration.replayLimit + 1) - plays)} lượt còn lại)`}
                  </button>
                </p>
              )}
              {notationError && (
                <p role="alert">
                  Chưa hiện được ký âm câu này. Bạn có thể kết thúc lượt.
                </p>
              )}
              {audioError && <p role="alert">{audioError}</p>}
              {(!q.note || configuration.answerMethod !== "piano") && (
                <div className="learning-answers">
                  {q.choices.map((label, i) => (
                    <button
                      type="button"
                      key={i}
                      disabled={
                        disabled ||
                        !!confirm ||
                        !!notationError ||
                        ((!!q.audio || q.listening) && plays === 0)
                      }
                      onClick={() => answer(i)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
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
                      Bỏ qua câu
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => setConfirm("finish")}
                    >
                      Kết thúc lượt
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
              <QuestionDetails rows={r.answers.map(a => ({...a, status: a.status === "correct" || a.status === "incorrect" || a.status === "skipped" ? a.status : "unknown"}))} />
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
      )}
    </>
  );
}
