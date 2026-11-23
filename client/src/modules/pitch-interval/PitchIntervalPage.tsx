import { useAutoAdvance } from "@/features/training/useAutoAdvance";
import { QuestionDetails, answerStatus } from "@/features/training/ResultDetails";
import { LevelSelector, QuestionCount, SettingsChoice, SettingsLayout, SettingsSlider, SettingsToggle, StartButton, type SetupActions } from "@/features/settings/Settings";
import { LearningSetup, ModeStatus, XPResultView } from "@/features/scoring/LearningMode";
import { capturePracticeOwner, savePractice } from "@/features/member/savePractice";
import { accountState, useAccount } from "@/features/member/account";
import { takeResume } from "@/features/member/resume";
import React, { useEffect, useRef, useState } from "react";
import { TrainingModuleFrame } from "@/app/TrainingModuleFrame";
import { ChordAudioPlayer } from "../chord-recognition/audio/playback";
import { loadPianoBuffer } from "../rhythm-training/audio/experienceAudio";
import { PairView } from "./PairView";
import {
  classes,
  defaults,
  generate,
  letters,
  noteName,
  pitch,
  theory,
  transpose,
  type Mode,
  type Question,
  type Settings,
} from "./theory";
import "../chord-recognition/pages/chord.css";
import "./pitch.css";

const names = {
  visual: "Visual Training",
  ear: "Ear Training",
  bonus: "Absolute Pitch",
};
const levels = [
  "Cao, thấp, bằng nhau",
  "Quãng 2 và 3",
  "Quãng 4, Tritone và 5",
  "Quãng 6, 7 và 8",
  "Quãng tổng hợp",
  "Quãng kép",
];
function displayLevel(mode: Mode, curriculumLevel: number) {
  return mode === "visual" ? curriculumLevel - 1 : curriculumLevel;
}

type Attempt = { choice: string | null; skipped: boolean };
type Entry = {
  id: string;
  mode: Mode;
  level: number | null;
  relativePitch?: boolean;
  date: number;
  answered: number;
  correct: number;
  skipped: number;
  total: number;
  presented: number;
  details: {
    example: string;
    answer: string;
    choice: string | null;
    skipped: boolean;
  }[];
};
const historyKey = "thaikeyboard-pitch-interval-history-v1";
function loadHistory(): Entry[] {
  try {
    const value = JSON.parse(localStorage.getItem(historyKey) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
function Field({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | number;
  options: readonly (readonly [string | number, string, boolean?])[];
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={e => onChange(e.target.value)}>
        {options.map(([key, text, disabled]) => (
          <option key={key} value={key} disabled={disabled}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
function SetupChoice({ label, value, options, onChange }: Parameters<typeof Field>[0]) {
  return <SettingsChoice label={label} value={value}
    options={options.map(([value, label, disabled]) => ({ value, label, disabled }))}
    onChange={next => onChange(String(next))} />;
}
export default function PitchIntervalPage() {
  const account = useAccount();
  const guest = account.status === "ready" && !account.user;
  const [mode, setMode] = useState<Mode | null>(null),
    [configs, setConfigs] = useState({
      visual: { ...defaults, level: 2 },
      ear: { ...defaults },
      bonus: { ...defaults },
    });
  const memberRun = useRef<{ id: string; startedAt: number; owner: Promise<string | null> } | null>(null);
  const [scoredResume, setScoredResume] = useState<{exam: unknown; level: number}>();
  useEffect(() => {
    const saved = takeResume("pitch-interval");
    if (!saved) return;
    const practiceMode = saved.mode === "visual" ? "visual"
      : saved.mode === "ear" || saved.mode === "ear-relative" ? "ear"
      : saved.mode === "perfect-pitch" || saved.mode === "relative-pitch" ? "bonus" : null;
    if (!practiceMode) return;
    if (saved.configuration.learningMode === "scored") {
      setScoredResume({ exam: saved.configuration.exam, level: Number(saved.level) });
      if (practiceMode !== "bonus") {
        const cfg = saved.configuration.settings as Partial<Settings> | undefined;
        const level = Number(saved.level) + (practiceMode === "visual" ? 1 : 0);
        if (Number.isInteger(level) && level >= (practiceMode === "visual" ? 2 : 1) && level <= 6)
          setConfigs(previous => ({ ...previous, [practiceMode]: { ...previous[practiceMode], ...cfg, level } }));
      }
      setMode(practiceMode);
      return;
    }
    const cfg = saved.configuration as Partial<Settings>;
    if (!Number.isInteger(cfg.level) || cfg.level! < (practiceMode === "visual" ? 2 : 1) || cfg.level! > 6 ||
        ![5,10,20].includes(cfg.count!) || cfg.register !== "middle" ||
        !["up","down","random"].includes(cfg.direction!) || !["staff","piano","both"].includes(cfg.display!) ||
        !["treble","bass"].includes(cfg.clef!) || !["melody","harmony"].includes(cfg.playback!) ||
        !Number.isFinite(cfg.spacing) || cfg.spacing! < 150 || cfg.spacing! > 1000 ||
        ![0,1,3].includes(cfg.replay!) || [cfg.relative,cfg.directed,cfg.chromatic].some(value => typeof value !== "boolean") ||
        (practiceMode === "ear" && cfg.playback === "harmony" && (cfg.relative || cfg.directed || cfg.level === 1))) return;
    setConfigs(previous => ({ ...previous, [practiceMode]: { ...defaults, ...cfg } }));
    setMode(practiceMode);
  }, []);
  const s = configs[mode ?? "visual"],
    [questions, setQuestions] = useState<Question[]>([]),
    [index, setIndex] = useState(0),
    [records, setRecords] = useState<Attempt[]>([]);
  const [result, setResult] = useState<Entry | null>(null),
    [history, setHistory] = useState<Entry[]>([]),
    [plays, setPlays] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => { setHistory(guest ? loadHistory() : []); }, [guest]);
  const [reference, setReference] = useState(false),
    dialog = useRef<HTMLDialogElement>(null);
  const [root, setRoot] = useState("C"),
    [octave, setOctave] = useState(4),
    [interval, setInterval] = useState(4),
    [sign, setSign] = useState(1);
  const audio = useRef<ChordAudioPlayer | null>(null),
    generation = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    playing = useRef(false);
  function silence() {
    generation.current++;
    audio.current?.stop();
    clearTimeout(timer.current);
    playing.current = false;
    setBusy(false);
  }
  useEffect(
    () => () => {
      generation.current++;
      audio.current?.stop();
      clearTimeout(timer.current);
    },
    []
  );
  useEffect(() => {
    if (reference) dialog.current?.showModal();
  }, [reference]);
  const q = questions[index],
    record = records[index],
    practice = !!q && !result,
    bonus = mode === "bonus",
    ear = mode === "ear";
  const pitchModeLabel = s.relative ? "Relative Pitch" : "Perfect Pitch";
  function update(patch: Partial<Settings>) {
    if (!mode) return;
    const next = { ...s, ...patch };
    if ((next.level === 1 || next.relative) && next.playback === "harmony")
      next.playback = "melody";
    if (next.playback === "harmony") next.directed = false;
    setConfigs({ ...configs, [mode]: next });
  }
  function setup() {
    silence();
    setQuestions([]);
    setRecords([]);
    setIndex(0);
    setResult(null);
    setError("");
    setPlays(0);
  }
  function start(retry = false) {
    if (!mode) return;
    try {
      const next = retry ? questions : generate(mode, s);
      setup();
      memberRun.current = { id: crypto.randomUUID(), startedAt: Date.now(), owner: capturePracticeOwner() };
      setQuestions(next);
    } catch (e) {
      setError(String(e));
    }
  }
  async function play(
    notes: Question["first"][],
    playback: Settings["playback"],
    count = false
  ) {
    if (playing.current) return;
    const token = ++generation.current;
    playing.current = true;
    setBusy(true);
    setError("");
    try {
      audio.current ??= new ChordAudioPlayer(undefined, loadPianoBuffer);
      const plan = await audio.current.play(notes, {
        mode: playback,
        direction:
          notes.length > 1 && notes[1].midi < notes[0].midi
            ? "descending"
            : "ascending",
        spacingMs: s.spacing,
      });
      if (token !== generation.current) return;
      if (count) setPlays(n => n + 1);
      timer.current = setTimeout(
        () => {
          if (token === generation.current) {
            playing.current = false;
            setBusy(false);
          }
        },
        (plan.durationSeconds + 0.08) * 1000
      );
    } catch (e) {
      if (token === generation.current) {
        playing.current = false;
        setBusy(false);
        setError("Không thể phát âm thanh. " + String(e));
      }
    }
  }
  function finish(attempts = records) {
    if (!mode || result || !memberRun.current) return;
    const run = memberRun.current;
    memberRun.current = null;
    silence();
    const details = questions
      .slice(0, index + 1)
      .map((item, i) => ({
        example:
          item.kind === "absolute"
            ? noteName(item.first)
            : noteName(item.first) + " → " + noteName(item.second),
        answer: item.answer,
        choice: attempts[i]?.choice ?? null,
        skipped: attempts[i]?.skipped ?? false,
      }));
    const entry: Entry = {
      id: run.id,
      mode,
      level: bonus ? null : s.level,
      relativePitch: bonus && s.relative,
      date: Date.now(),
      total: questions.length,
      presented: details.length,
      correct: details.filter(d => d.answer === d.choice).length,
      answered: details.filter(d => d.choice !== null).length,
      skipped: details.filter(d => d.skipped).length,
      details,
    };
    void savePractice({
      id: run.id, module: "pitch-interval", mode: bonus ? (s.relative ? "relative-pitch" : "perfect-pitch") : ear && s.relative ? "ear-relative" : mode,
      level: bonus ? null : String(displayLevel(mode, s.level)), startedAt: run.startedAt, completedAt: entry.date,
      status: attempts.length === questions.length ? "completed" : "ended-early",
      total: entry.total, answered: entry.answered, correct: entry.correct, skipped: entry.skipped,
      score: accuracy(entry),
      scoringVersion: "pitch-accuracy-v1", configuration: { ...s, ...(!bonus && { learningMode: "practice" }) }, details: { presented: entry.presented, answers: entry.details },
    }, run.owner);
    setResult(entry);
    void run.owner.then(owner => {
      const current = accountState();
      if (owner || current.status !== "ready" || current.user) return;
      const updated = [entry, ...loadHistory()];
      setHistory(updated);
      try {
        localStorage.setItem(historyKey, JSON.stringify(updated));
      } catch {
        setError("Trình duyệt không lưu được lịch sử phiên này.");
      }
    });
  }
  function advance(skip = false) {
    const updated = skip
      ? [...records, { choice: null, skipped: true }]
      : records;
    setRecords(updated);
    silence();
    setPlays(0);
    if (index + 1 === questions.length) finish(updated);
    else setIndex(index + 1);
  }
  useAutoAdvance({
    sessionId: memberRun.current?.id, exerciseId: q?.id, active: practice && !reference,
    answered: !!record, enabled: s.autoAdvance ?? true,
    onAdvance: (id, exerciseId) => {
      if (memberRun.current?.id === id && q?.id === exerciseId && record) advance();
    },
  });
  const items = (values: string[]) => values.map(v => [v, v] as const);
  const first = pitch(
    octave * 7 + letters.indexOf(root[0] as (typeof letters)[number]),
    root.endsWith("♯") ? 1 : root.endsWith("♭") ? -1 : 0
  );
  const second = transpose(first, interval, sign);
  const referenceValid = second.midi >= 24 && second.midi <= 108;
  const accuracy = (r: Entry) => r.answered ? Math.round((100 * r.correct) / r.answered) : null;
  const percent = (r: Entry) => r.answered ? accuracy(r) + "%" : "Chưa trả lời";
  const setupForm = (actions: SetupActions) => mode ? (
        <SettingsLayout label="Thiết lập cao độ và quãng nhạc">
          <h2>{names[mode]}</h2>
          <div className="settings-fields">
            {!bonus && (
              <LevelSelector label="Level" value={s.level}
                options={levels.flatMap((description, i) => mode === "visual" && i === 0 ? [] :
                  [{ value: i + 1, label: `Level ${displayLevel(mode, i + 1)}`, description }])}
                onChange={level => update({ level })} />
            )}
          </div>
          {actions.scored ? (
            <p className="settings-hint">{mode === "visual"
              ? "Khóa Sol · âm vực giữa"
              : "Piano · âm vực giữa · khoảng cách nốt 800 ms · 1 lần nghe lại"}</p>
          ) : (
          <div className="settings-fields">
            {bonus && (
              <SetupChoice label="Chế độ" value={+s.relative}
                options={[[0, "Perfect Pitch"], [1, "Relative Pitch · La4 mẫu"]]}
                onChange={v => update({ relative: !!+v })} />
            )}
            {bonus && (
              <SetupChoice
                label="Bộ nốt"
                value={+s.chromatic}
                options={[
                  [0, "7 nốt tự nhiên"],
                  [1, "12 lớp cao độ"],
                ]}
                onChange={v => update({ chromatic: !!+v })}
              />
            )}
            {ear && (
              <SetupChoice
                label="Dạng bài"
                value={+s.relative}
                options={[
                  [0, "Nhận diện quan hệ / quãng"],
                  [1, "Tìm nốt từ âm tham chiếu"],
                ]}
                onChange={v => update({ relative: !!+v })}
              />
            )}
            {mode === "visual" && (
              <>
                <SetupChoice
                  label="Hiển thị"
                  value={s.display}
                  options={[
                    ["staff", "Khuông nhạc"],
                    ["piano", "Piano"],
                    ["both", "Khuông và piano"],
                  ]}
                  onChange={display => update({ display })}
                />
                {s.display !== "piano" && (
                  <SetupChoice
                    label="Khóa"
                    value={s.clef}
                    options={[
                      ["treble", "Sol"],
                      ["bass", "Fa"],
                    ]}
                    onChange={v => update({ clef: v as Settings["clef"] })}
                  />
                )}
              </>
            )}
            {ear && (
              <SetupChoice
                label="Cách phát"
                value={s.playback}
                options={[
                  ["melody", "Giai điệu"],
                  ["harmony", "Hòa thanh", s.level === 1 || s.relative],
                ]}
                onChange={v => update({ playback: v as Settings["playback"] })}
              />
            )}
            {!bonus && s.level > 1 && (!ear || s.playback !== "harmony") && (
              <>
                <SetupChoice
                  label="Hướng"
                  value={s.direction}
                  options={[
                    ["up", "Đi lên"],
                    ["down", "Đi xuống"],
                    ["random", "Ngẫu nhiên"],
                  ]}
                  onChange={direction => update({ direction })}
                />
                {(!ear || !s.relative) && (
                  <SetupChoice
                    label="Đáp án"
                    value={+s.directed}
                    options={[
                      [0, "Tên quãng"],
                      [1, "Tên quãng và hướng"],
                    ]}
                    onChange={v => update({ directed: !!+v })}
                  />
                )}
              </>
            )}
            {ear && s.playback !== "harmony" && (
              <SettingsSlider label="Khoảng cách nốt" value={s.spacing} min={150} max={1000} step={10} unit="ms"
                onChange={spacing => update({ spacing })} />
            )}
            {mode !== "visual" && (
              <SetupChoice
                label="Nghe lại sau lần phát đầu"
                value={s.replay}
                options={[
                  [0, "Không giới hạn"],
                  [3, "3 lần"],
                  [1, "1 lần"],
                ]}
                onChange={v => update({ replay: +v })}
              />
            )}
          </div>
          )}
          <SettingsToggle label="Tự động chuyển câu tiếp theo" checked={s.autoAdvance ?? true}
            onChange={autoAdvance => update({ autoAdvance })} />
          <QuestionCount scored={actions.scored}>
            <SetupChoice label="Số câu" value={s.count}
              options={[5, 10, 20].map(v => [v, String(v)])} onChange={v => update({ count: +v })} />
          </QuestionCount>
          <StartButton actions={actions} />
        </SettingsLayout>
  ) : null;
  return (
    <TrainingModuleFrame
      moduleId="pitch-interval"
      title="Luyện cao độ và quãng nhạc"
      description="So sánh hai cao độ và nhận diện khoảng cách giữa chúng."
      className="interval-app chord-app"
      mainClassName="chord-main"
      stage={result ? "result" : practice ? "practice" : "setup"}
      actions={
        practice && (
          <button className="training-secondary" onClick={setup}>
            Về thiết lập
          </button>
        )
      }
    >
      {!practice && !result && (
        <div className="chord-method-tabs">
          {(["visual", "ear"] as const).map(m => (
            <button
              key={m}
              className={mode === m ? "selected" : ""}
              onClick={() => {
                setup();
                setMode(m);
              }}
            >
              {names[m]}
            </button>
          ))}
          <button
            className={bonus ? "selected" : ""}
            onClick={() => {
              setup();
              setMode("bonus");
            }}
          >
            {names.bonus}
          </button>
          <button
            onClick={() => {
              silence();
              setReference(true);
            }}
          >
            Tra cứu quãng
          </button>
        </div>
      )}
      {!mode && (
        <aside className="module-introduction">
          <h2>
            Hai nốt cách nhau <em>bao xa?</em>
          </h2>
          <p>
            Chọn Visual để đọc quãng trên khuông hoặc piano. Chọn Ear để nghe hai nốt, so sánh cao độ và luyện gọi tên quãng.
          </p>
        </aside>
      )}
      {mode && !practice && !result && (bonus
        ? setupForm({ scored: false, start: () => start(), startDisabled: false })
        : <LearningSetup resume={scoredResume} key={mode} exam={mode === "visual" ? "pitch-visual" : "pitch-ear"}
            settings={{ level: displayLevel(mode, s.level), configuration: { ...s, autoAdvance: s.autoAdvance ?? true, count: 10 } }} onPracticeStart={() => start()}>
            {setupForm}
          </LearningSetup>)}
      {practice && (
        <section className="chord-panel">
          {!bonus && <ModeStatus mode="practice" />}
          <small>
            {bonus ? pitchModeLabel : names[q.mode]} {bonus ? "" : "· Level " + displayLevel(mode!, s.level)} · Câu{" "}
            {index + 1}/{questions.length}
          </small>
          <h2>
            {q.kind === "comparison"
              ? "Nốt B so với nốt A thế nào?"
              : q.kind === "interval"
                ? "Đây là quãng gì?"
                : "Bạn nghe thấy nốt nào?"}
          </h2>
          {q.reference && (
            <p>
              Nghe nốt mẫu <strong>{noteName(q.reference)}</strong>, rồi đoán tên nốt bí ẩn.
            </p>
          )}
          {mode === "visual" ? (
            <PairView
              first={q.first}
              second={q.second}
              display={s.display}
              clef={s.clef}
            />
          ) : (
            <div className="chord-actions">
              {q.reference && (
                <button className="chord-secondary" disabled={busy || !!record}
                  onClick={() => play([q.first], "melody")}>
                  {bonus ? "Phát La mẫu" : "Phát nốt mẫu"}
                </button>
              )}
              <button className="chord-primary"
                disabled={busy || !!record || (s.replay > 0 && plays >= 1 + s.replay)}
                onClick={() => play(
                  q.reference || q.kind === "absolute" ? [q.second] : [q.first, q.second],
                  q.reference || bonus ? "melody" : s.playback, true
                )}>
                {q.kind === "relative" || q.kind === "absolute"
                  ? "Phát nốt nhạc bí ẩn" : "Phát hai nốt bí ẩn"}
                {plays > 0 && s.replay > 0
                  ? " · còn " + Math.max(0, 1 + s.replay - plays)
                  : ""}
              </button>
            </div>
          )}
          <div className="chord-answer-grid">
            {q.choices.map(v => (
              <button
                className="chord-answer"
                key={v}
                disabled={!!record}
                onClick={() => {
                  silence();
                  setRecords([...records, { choice: v, skipped: false }]);
                }}
              >
                {v}
              </button>
            ))}
          </div>
          {record && (
            <p role="status">
              {record.choice === q.answer
                ? "Chính xác!"
                : "Đáp án đúng · " + q.answer}{" "}
              · {noteName(q.first)}
              {q.kind !== "absolute" && " → " + noteName(q.second)}
            </p>
          )}
          <div className="chord-actions">
            {record ? (
              <button className="chord-primary" onClick={() => advance()}>
                {index + 1 === questions.length
                  ? "Xem kết quả"
                  : "Câu tiếp theo"}
              </button>
            ) : (
              <button className="chord-secondary" onClick={() => advance(true)}>
                Bỏ qua
              </button>
            )}
            <button className="chord-secondary" onClick={() => finish()}>
              Kết thúc phiên
            </button>
          </div>
        </section>
      )}
      {result && (
        <section className="chord-panel chord-results">
          <h2>Kết quả luyện tập</h2>
          {!bonus && <XPResultView />}
          <p>
            {bonus ? pitchModeLabel : names[result.mode]} {result.level === null ? "" : "· Level " + displayLevel(result.mode, result.level)}
          </p>
          <div className="chord-scoreboard">
            <div className="chord-accuracy">
              <strong>{percent(result)}</strong>
              <span>Độ chính xác</span>
            </div>
            <dl>
              {[
                ["Tổng số câu", result.total],
                ["Đã đưa ra", result.presented],
                ["Đã trả lời", result.answered],
                ["Đúng", result.correct],
                ["Sai", result.answered - result.correct],
                ["Bỏ qua", result.skipped],
              ].map(([l, v]) => (
                <div key={l}>
                  <dt>{l}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <QuestionDetails rows={result.details.map(d => ({
            prompt: d.example, choice: d.choice, answer: d.answer, status: answerStatus(d.choice, d.answer, d.skipped),
          }))} />
          <div className="chord-actions">
            <button className="chord-primary" onClick={() => start(true)}>
              Luyện lại
            </button>
            <button className="chord-secondary" onClick={() => start()}>
              Tạo bài mới
            </button>
            <button className="chord-secondary" onClick={setup}>
              Về thiết lập
            </button>
          </div>
        </section>
      )}
      {guest && mode && !practice && (
        <details className="chord-panel">
          <summary>
            Lịch sử · {bonus ? pitchModeLabel : names[mode]} {bonus ? "" : "· Level " + displayLevel(mode!, s.level)}
          </summary>
          {history
            .filter(
              h => h.mode === mode && (!bonus || !!h.relativePitch === s.relative) && h.level === (bonus ? null : s.level)
            )
            .map(h => (
              <p key={h.id}>
                {new Date(h.date).toLocaleString("vi-VN")} · {h.correct}/
                {h.answered} đúng · {percent(h)}
              </p>
            ))}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      <dialog
        ref={dialog}
        className="interval-reference"
        onClose={() => {
          silence();
          setReference(false);
        }}
        aria-label="Bảng tra cứu quãng"
      >
        {reference && (
          <>
            <button
              className="chord-secondary"
              onClick={() => dialog.current?.close()}
            >
              Đóng
            </button>
            <h2>Bảng tra cứu quãng</h2>
            <div className="chord-field-grid">
              <Field
                label="Nốt bắt đầu"
                value={root}
                options={items(classes.flatMap(n => n.split("/")))}
                onChange={v => {
                  silence();
                  setRoot(v);
                }}
              />
              <Field
                label="Quãng"
                value={interval}
                options={theory.map(([id, , , vi], i) => [i, id + " · " + vi])}
                onChange={v => {
                  silence();
                  setInterval(+v);
                }}
              />
              <Field
                label="Quãng tám của nốt đầu"
                value={octave}
                options={[2, 3, 4, 5, 6].map(v => [v, String(v)])}
                onChange={v => {
                  silence();
                  setOctave(+v);
                }}
              />
              <Field
                label="Hướng"
                value={sign}
                options={[
                  [1, "Đi lên"],
                  [-1, "Đi xuống"],
                ]}
                onChange={v => {
                  silence();
                  setSign(+v);
                }}
              />
            </div>
            <h3>
              {theory[interval][2]} · {theory[interval][3]}
            </h3>
            <p>
              {theory[interval][0]} · {theory[interval][1]} bán cung ·{" "}
              {noteName(first)} → {noteName(second)}
            </p>
            {theory[interval][1] === 6 && (
              <p>Tritone có hai cách viết: C → F♯ là A4, C → G♭ là d5.</p>
            )}
            {referenceValid ? (
              <>
                <PairView
                  first={first}
                  second={second}
                  display="both"
                  clef={first.midi < 55 ? "bass" : "treble"}
                />
                <div className="chord-actions">
                  {(["melody", "harmony"] as const).map(v => (
                    <button
                      key={v}
                      className="chord-secondary"
                      disabled={busy}
                      onClick={() => play([first, second], v)}
                    >
                      Nghe {v === "melody" ? "giai điệu" : "hòa thanh"}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p>Ví dụ vượt âm vực phát. Hãy đổi quãng tám hoặc hướng.</p>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </dialog>
    </TrainingModuleFrame>
  );
}
