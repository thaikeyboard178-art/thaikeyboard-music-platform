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
import { RhythmQuizNotation } from "@/modules/rhythm-training/quiz/RhythmQuizNotation";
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
  audio?: number[];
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
const formats: Partial<Record<ExamId, string>> = {
  "note-reading": "Khóa nhạc và phạm vi nốt theo thiết lập đã chọn.",
  "rhythm-quiz":
    "10 câu từ ngân hàng hiện có. Nếu Level có ít hơn 10 câu, bài thi bổ sung câu từ các Level trước.",
  "chord-visual": "Nhận diện hợp âm theo cách hiển thị đã chọn.",
  "chord-ear": "Nghe hợp âm theo cấu hình phát đã chọn.",
  "pitch-visual": "Nhận diện quãng theo cách hiển thị đã chọn.",
  "pitch-ear": "Nghe hai nốt theo cấu hình phát đã chọn.",
};
const defaultConfig = (exam: ExamId, level: number): Config => {
  if (exam === "note-reading")
    return {
      clef: level === 1 ? "treble" : level === 2 ? "bass" : "mixed",
      ledgerAbove: Math.max(0, level - 3),
      ledgerBelow: Math.max(0, level - 3),
      answerMethod: "multiple-choice",
      exerciseMode: "challenge",
      speedLimitSeconds: null,
      autoAdvance: true,
    };
  if (exam === "rhythm-quiz")
    return { track: level, questionCount: 10, autoAdvance: true };
  if (exam.startsWith("chord-"))
    return {
      method: exam.endsWith("ear") ? "ear" : "visual",
      level,
      questionCount: 10,
      answerMode: "quality",
      inversions: false,
      display: "both",
      register: 4,
      playback: { mode: "both", direction: "ascending", spacingMs: 350 },
      replayLimit: 3,
    };
  return {
    level: exam === "pitch-visual" ? level + 1 : level,
    count: 10,
    register: "middle",
    direction: "random",
    display: "both",
    clef: "treble",
    playback: "melody",
    spacing: 450,
    replay: 3,
    directed: false,
    relative: false,
    chromatic: false,
  };
};
const savedSetup = (exam: ExamId, initialLevel: number) => {
  try {
    const saved = JSON.parse(
      sessionStorage.getItem(`thaikeyboard-scored-config:${exam}`) || "null"
    );
    if (
      saved &&
      Number.isInteger(saved.level) &&
      saved.level >= 1 &&
      saved.level <= exams[exam].levels &&
      saved.configuration &&
      typeof saved.configuration === "object"
    )
      return {
        level: saved.level,
        configuration: {
          ...defaultConfig(exam, saved.level),
          ...saved.configuration,
        },
      };
  } catch {
    /* Use the current exam defaults when storage is unavailable. */
  }
  return {
    level: initialLevel,
    configuration: defaultConfig(exam, initialLevel),
  };
};

export default function ScoredExam({
  exam,
  initialLevel,
  settings,
  onActive,
}: {
  exam: ExamId;
  initialLevel?: number;
  settings?: SharedExamSettings;
  onActive: (active: boolean) => void;
}) {
  const [localLevel, setLevel] = useState(
    () => savedSetup(exam, initialLevel ?? 1).level
  );
  const [localConfiguration, setConfiguration] = useState<Config>(
    () => savedSetup(exam, initialLevel ?? 1).configuration
  );
  const [run, setRun] = useState<Run>();
  const level = settings?.level ?? localLevel;
  const configuration = run
    ? localConfiguration
    : (settings?.configuration ?? localConfiguration);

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
    void act({
      action: "start",
      id: crypto.randomUUID(),
      exam,
      level,
      configuration,
    });
  }
  function updateConfig(patch: Config) {
    if (settings) {
      settings.change(level, { ...configuration, ...patch });
      return;
    }
    setConfiguration(current => {
      const next = { ...current, ...patch };
      try {
        sessionStorage.setItem(
          `thaikeyboard-scored-config:${exam}`,
          JSON.stringify({ level, configuration: next })
        );
      } catch {
        /* Storage is optional. */
      }
      return next;
    });
  }
  function reset() {
    silence();
    setRun(undefined);
    setPending(undefined);
    setError("");
    owner.current = undefined;
    onActive(false);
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
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (!run || busy || pending) return;
    const { id, revision } = run;
    if (run.feedback && configuration.autoAdvance) {
      const next = setTimeout(
        () => void act({ action: "next", id, revision }),
        900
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
  const pitchDirectionAvailable =
    level > 1 &&
    (exam === "pitch-visual" || configuration.playback !== "harmony");
  const pitchAnswerDirectionAvailable =
    pitchDirectionAvailable && !configuration.relative;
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
              onChange={e => {
                const next = Number(e.target.value);
                setLevel(next);
                const patch =
                  exam === "rhythm-quiz"
                    ? { track: next }
                    : exam.startsWith("chord-")
                      ? { level: next }
                      : exam.startsWith("pitch-")
                        ? {
                            level: exam === "pitch-visual" ? next + 1 : next,
                          }
                        : {};
                const nextConfiguration = { ...configuration, ...patch };
                if (settings) settings.change(next, nextConfiguration);
                setConfiguration(nextConfiguration);
                try {
                  sessionStorage.setItem(
                    `thaikeyboard-scored-config:${exam}`,
                    JSON.stringify({
                      level: next,
                      configuration: nextConfiguration,
                    })
                  );
                } catch {
                  /* Storage is optional. */
                }
              }}
            >
              {level === 0 && (
                <option value={0} disabled>
                  Chọn Level 1–6
                </option>
              )}
              {Array.from({ length: exams[exam].levels }, (_, i) => (
                <option key={i + 1}>{i + 1}</option>
              ))}
            </select>
          </label>
          {exam === "rhythm-quiz" && (
            <label>
              <input
                type="checkbox"
                checked={configuration.autoAdvance}
                onChange={event =>
                  updateConfig({ autoAdvance: event.target.checked })
                }
              />{" "}
              Tự động chuyển câu
            </label>
          )}
          {exam === "note-reading" && (
            <div className="scored-config-grid">
              <label>
                Cách luyện
                <select
                  value={configuration.exerciseMode}
                  onChange={e => updateConfig({ exerciseMode: e.target.value })}
                >
                  <option value="free">Luyện tự do</option>
                  <option value="challenge">Thử thách</option>
                  <option value="speed">Luyện tốc độ</option>
                  <option value="daily">Thử thách hôm nay</option>
                </select>
              </label>
              {configuration.exerciseMode === "speed" && (
                <label>
                  Giới hạn thời gian mỗi câu
                  <select
                    value={configuration.speedLimitSeconds ?? "unlimited"}
                    onChange={e =>
                      updateConfig({
                        speedLimitSeconds:
                          e.target.value === "unlimited"
                            ? null
                            : Number(e.target.value),
                      })
                    }
                  >
                    <option value="unlimited">Không giới hạn</option>
                    {[3, 5, 8].map(value => (
                      <option key={value} value={value}>
                        {value} giây
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={configuration.autoAdvance}
                  onChange={e =>
                    updateConfig({ autoAdvance: e.target.checked })
                  }
                />{" "}
                Tự động chuyển câu
              </label>
              <label>
                Khóa nhạc
                <select
                  value={configuration.clef}
                  onChange={e => updateConfig({ clef: e.target.value })}
                >
                  <option value="treble">Khóa Sol</option>
                  <option value="bass">Khóa Fa</option>
                  <option value="mixed">Xen kẽ Sol / Fa</option>
                </select>
              </label>
              <label>
                Dòng phụ phía trên
                <select
                  value={configuration.ledgerAbove}
                  onChange={e =>
                    updateConfig({ ledgerAbove: Number(e.target.value) })
                  }
                >
                  {[0, 1, 2, 3, 4].map(n => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Dòng phụ phía dưới
                <select
                  value={configuration.ledgerBelow}
                  onChange={e =>
                    updateConfig({ ledgerBelow: Number(e.target.value) })
                  }
                >
                  {[0, 1, 2, 3, 4].map(n => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Cách trả lời
                <select
                  value={configuration.answerMethod}
                  onChange={e => updateConfig({ answerMethod: e.target.value })}
                >
                  <option value="multiple-choice">Trắc nghiệm</option>
                  <option value="piano">Piano ảo</option>
                </select>
              </label>
            </div>
          )}
          {exam.startsWith("chord-") && (
            <div className="scored-config-grid">
              <label>
                Đáp án
                <select
                  value={configuration.answerMode}
                  onChange={e => updateConfig({ answerMode: e.target.value })}
                >
                  <option value="quality">Loại hợp âm</option>
                  <option value="full">Tên hợp âm đầy đủ</option>
                </select>
              </label>
              <label>
                Âm vực
                <select
                  value={configuration.register}
                  onChange={e =>
                    updateConfig({ register: Number(e.target.value) })
                  }
                >
                  <option value="3">Thấp</option>
                  <option value="4">Trung</option>
                  <option value="5">Cao</option>
                </select>
              </label>
              {exam === "chord-visual" && (
                <label>
                  Cách hiển thị
                  <select
                    value={configuration.display}
                    onChange={e => updateConfig({ display: e.target.value })}
                  >
                    <option value="staff">Khuông nhạc</option>
                    <option value="piano">Piano</option>
                    <option value="both">Khuông và Piano</option>
                  </select>
                </label>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={configuration.inversions}
                  onChange={e => updateConfig({ inversions: e.target.checked })}
                />{" "}
                Cho phép thế đảo
              </label>
              {exam === "chord-ear" && (
                <>
                  <label>
                    Cách phát
                    <select
                      value={configuration.playback.mode}
                      onChange={e =>
                        updateConfig({
                          playback: {
                            ...configuration.playback,
                            mode: e.target.value,
                          },
                        })
                      }
                    >
                      <option value="melody">Giai điệu</option>
                      <option value="harmony">Hòa thanh</option>
                      <option value="both">Giai điệu rồi hòa thanh</option>
                    </select>
                  </label>
                  <label>
                    Hướng giai điệu
                    <select
                      disabled={configuration.playback.mode === "harmony"}
                      value={configuration.playback.direction}
                      onChange={e =>
                        updateConfig({
                          playback: {
                            ...configuration.playback,
                            direction: e.target.value,
                          },
                        })
                      }
                    >
                      <option value="ascending">Đi lên</option>
                      <option value="descending">Đi xuống</option>
                      <option value="random">Ngẫu nhiên</option>
                    </select>
                  </label>
                  <label>
                    Khoảng cách nốt · {configuration.playback.spacingMs} ms
                    <input
                      type="range"
                      min="150"
                      max="1000"
                      step="10"
                      disabled={configuration.playback.mode === "harmony"}
                      value={configuration.playback.spacingMs}
                      onChange={e =>
                        updateConfig({
                          playback: {
                            ...configuration.playback,
                            spacingMs: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </label>
                  <label>
                    Số lượt phát lại
                    <select
                      value={configuration.replayLimit ?? "unlimited"}
                      onChange={e =>
                        updateConfig({
                          replayLimit:
                            e.target.value === "unlimited"
                              ? null
                              : Number(e.target.value),
                        })
                      }
                    >
                      <option value="unlimited">Không giới hạn</option>
                      <option value="3">3 lượt</option>
                      <option value="1">1 lượt</option>
                    </select>
                  </label>
                </>
              )}
            </div>
          )}
          {exam.startsWith("pitch-") && (
            <div className="scored-config-grid">
              {pitchDirectionAvailable && (
                <label>
                  Hướng
                  <select
                    value={configuration.direction}
                    onChange={e => updateConfig({ direction: e.target.value })}
                  >
                    <option value="up">Đi lên</option>
                    <option value="down">Đi xuống</option>
                    <option value="random">Ngẫu nhiên</option>
                  </select>
                </label>
              )}
              {exam === "pitch-visual" && (
                <>
                  <label>
                    Hiển thị
                    <select
                      value={configuration.display}
                      onChange={e => updateConfig({ display: e.target.value })}
                    >
                      <option value="staff">Khuông nhạc</option>
                      <option value="piano">Piano</option>
                      <option value="both">Khuông và Piano</option>
                    </select>
                  </label>
                  {configuration.display !== "piano" && (
                    <label>
                      Khóa
                      <select
                        value={configuration.clef}
                        onChange={e => updateConfig({ clef: e.target.value })}
                      >
                        <option value="treble">Sol</option>
                        <option value="bass">Fa</option>
                      </select>
                    </label>
                  )}
                </>
              )}
              {exam === "pitch-ear" && (
                <>
                  <label>
                    Dạng bài
                    <select
                      value={configuration.relative ? "relative" : "interval"}
                      onChange={e =>
                        updateConfig({
                          relative: e.target.value === "relative",
                        })
                      }
                    >
                      <option value="interval">
                        Nhận diện quan hệ / quãng
                      </option>
                      <option value="relative">Tìm nốt từ âm tham chiếu</option>
                    </select>
                  </label>
                  <label>
                    Cách phát
                    <select
                      value={configuration.playback}
                      onChange={e =>
                        updateConfig({
                          playback: e.target.value,
                          ...(e.target.value === "harmony" && {
                            directed: false,
                          }),
                        })
                      }
                    >
                      <option value="melody">Giai điệu</option>
                      <option
                        value="harmony"
                        disabled={level === 1 || configuration.relative}
                      >
                        Hòa thanh
                      </option>
                    </select>
                  </label>
                  {configuration.playback !== "harmony" && (
                    <label>
                      Khoảng cách nốt · {configuration.spacing} ms
                      <input
                        type="range"
                        min="150"
                        max="1000"
                        step="10"
                        value={configuration.spacing}
                        onChange={e =>
                          updateConfig({ spacing: Number(e.target.value) })
                        }
                      />
                    </label>
                  )}
                  <label>
                    Nghe lại
                    <select
                      value={configuration.replay}
                      onChange={e =>
                        updateConfig({ replay: Number(e.target.value) })
                      }
                    >
                      <option value="0">Không giới hạn</option>
                      <option value="3">3 lượt</option>
                      <option value="1">1 lượt</option>
                    </select>
                  </label>
                </>
              )}
              {pitchAnswerDirectionAvailable && (
                <label>
                  <input
                    type="checkbox"
                    checked={configuration.directed}
                    onChange={e => updateConfig({ directed: e.target.checked })}
                  />{" "}
                  Yêu cầu cả hướng quãng
                </label>
              )}
            </div>
          )}
          <p>
            {EXAM_LENGTH} câu{level > 0 && ` · Tối đa ${level * 20} XP`}
          </p>
          {level === 0 && (
            <p>
              Mixed và Bonus là lượt luyện tập. Chọn một Level để bắt đầu tính
              XP.
            </p>
          )}
          <p>
            {exam === "rhythm-quiz" && level === 5
              ? "4 câu Level 5 và 6 câu từ các Level trước."
              : formats[exam]}
          </p>
          <button
            type="button"
            className="learning-primary"
            disabled={disabled || level === 0}
            onClick={start}
          >
            Bắt đầu chấm điểm
          </button>
        </>
      )}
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
              void act({ action: "next", id: run.id, revision: run.revision })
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
          <h3>{q.prompt}</h3>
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
            <VirtualPiano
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
          {q.notation && (
            <RhythmQuizNotation
              notation={q.notation}
              onRenderError={setNotationError}
            />
          )}
          {q.chord && q.display !== "piano" && <ChordStaff pitches={q.chord} />}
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
          {q.audio && (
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
                onClick={() => void play(q.audio!)}
              >
                {exam === "chord-ear"
                  ? "Phát hợp âm bí ẩn"
                  : "Phát hai nốt bí ẩn"}{" "}
                {(exam === "chord-ear" && configuration.replayLimit == null) ||
                (exam === "pitch-ear" && configuration.replay === 0)
                  ? "(không giới hạn lượt phát)"
                  : `(${Math.max(0, (exam === "pitch-ear" ? configuration.replay + 1 : configuration.replayLimit + 1) - plays)} lượt còn lại)`}
              </button>
            </p>
          )}
          {notationError && (
            <p role="alert">
              Chưa hiện được ký âm câu này. Bạn có thể kết thúc phiên.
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
                    (!!q.audio && plays === 0)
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
