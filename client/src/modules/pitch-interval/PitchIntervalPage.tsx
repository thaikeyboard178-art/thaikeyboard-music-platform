import { useAutoAdvance } from "@/features/training/useAutoAdvance";
import { answerStatus } from "@/features/training/ResultDetails";
import { AudioLines, BookOpen, Eye, Headphones } from "lucide-react";
import { ActivityTabs, DEFAULT_PRACTICE_QUESTION_COUNT, isPracticeQuestionCount, levelName, MIXED_LEVEL, PracticeActions, PracticeCountSelector, PracticeFeedback, PracticeOptions, PracticeProgress, PracticeResults, type PracticeLevel } from "@/features/training/PracticeView";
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
  generateMixed,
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
  visual: "Interval Visual",
  ear: "Interval Ear",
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
// "mixed" is a setup choice only; every question still belongs to one Level.
type PageSettings = Omit<Settings, "level"> & { level: PracticeLevel };
function explain(q: Question) {
  if (q.kind === "absolute") return `Nốt vừa phát là ${noteName(q.first)}.`;
  const pair = `${noteName(q.first)} → ${noteName(q.second)}`;
  if (q.kind === "comparison")
    return `Nốt A là ${noteName(q.first)}, nốt B là ${noteName(q.second)}.`;
  const name = theory.find(([id]) => id === q.symbol)![3];
  return `${pair}: ${name}, cách nhau ${q.semitones} bán cung.`;
}

type Attempt = { choice: string | null; skipped: boolean };
type Entry = {
  id: string;
  mode: Mode;
  level: PracticeLevel | null;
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
    [configs, setConfigs] = useState<Record<Mode, PageSettings>>({
      visual: { ...defaults },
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
      setMode(practiceMode);
      return;
    }
    const cfg = saved.configuration as Partial<PageSettings>;
    if (!isPracticeQuestionCount(cfg.count)) cfg.count = DEFAULT_PRACTICE_QUESTION_COUNT;
    if ((cfg.level !== MIXED_LEVEL && (!Number.isInteger(cfg.level) || cfg.level! < 1 || cfg.level! > 6)) ||
        cfg.register !== "middle" ||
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
  function update(patch: Partial<PageSettings>) {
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
      const next = retry ? questions
        : s.level === MIXED_LEVEL && mode !== "bonus" ? generateMixed(mode, s as unknown as Settings)
        : generate(mode, s as Settings);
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
      level: bonus ? null : String(s.level), startedAt: run.startedAt, completedAt: entry.date,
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
              <LevelSelector<PracticeLevel> label="Level" value={s.level}
                options={[
                  ...levels.map((description, i) => ({ value: i + 1, label: `Level ${i + 1}`, description })),
                  { value: MIXED_LEVEL, label: "Hỗn hợp", description: "Trộn đều câu hỏi của cả 6 level" },
                ]}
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
                  label="Cách hiển thị"
                  value={s.display}
                  options={[
                    ["staff", "Khuông nhạc"],
                    ["piano", "Piano"],
                    ["both", "Cả hai"],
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
            {!bonus && s.level !== 1 && (!ear || s.playback !== "harmony") && (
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
                label="Số lần nghe lại"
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
            <PracticeCountSelector value={s.count} onChange={count => update({ count })} />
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
        <ActivityTabs label="Bài luyện cao độ và quãng" value={mode}
          options={[
            { value: "visual", name: names.visual, hint: "Nhìn khuông nhạc hoặc phím đàn", Icon: Eye },
            { value: "ear", name: names.ear, hint: "Nghe hai nốt rồi gọi tên", Icon: Headphones },
            { value: "bonus", name: names.bonus, hint: "Nghe và đoán tên nốt", Icon: AudioLines },
            { value: "reference", name: "Interval Reference", hint: "Tên quãng và số bán cung", Icon: BookOpen },
          ]}
          onChange={choice => {
            if (choice === "reference") {
              silence();
              setReference(true);
              return;
            }
            setup();
            setMode(choice);
          }} />
      )}
      {!mode && (
        <aside className="module-introduction">
          <h2>
            Hai nốt cách nhau <em>bao xa?</em>
          </h2>
          <p>
            Chọn Interval Visual để đọc quãng trên khuông hoặc piano. Chọn Interval Ear để nghe hai nốt, so sánh cao độ và luyện gọi tên quãng.
          </p>
        </aside>
      )}
      {mode && !practice && !result && (bonus
        ? setupForm({ scored: false, start: () => start(), startDisabled: false })
        : <LearningSetup resume={scoredResume} key={mode} exam={mode === "visual" ? "pitch-visual" : "pitch-ear"}
            settings={{ level: s.level === MIXED_LEVEL ? 1 : s.level, configuration: { ...s, autoAdvance: s.autoAdvance ?? true, count: 10 } }} onPracticeStart={() => start()}>
            {setupForm}
          </LearningSetup>)}
      {practice && (
        <>
        <ModeStatus mode="practice" />
        <section className="practice-panel" aria-label="Bài luyện cao độ và quãng nhạc">
          <PracticeProgress name={bonus ? pitchModeLabel : names[q.mode]} level={bonus ? null : s.level} sourceLevel={q.level ?? undefined}
            number={index + 1} total={questions.length} done={records.length}
            correct={records.filter((r, i) => r.choice === questions[i].answer).length} />
          <h2 className="practice-question">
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
            <div className="practice-stage"><PairView
              first={q.first}
              second={q.second}
              display={s.display}
              clef={s.clef}
            /></div>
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
          <PracticeOptions options={q.choices.map(value => ({ id: value, label: value }))}
            chosenId={record?.choice ?? null} correctId={q.answer} answered={!!record}
            onChoose={choice => {
              silence();
              setRecords([...records, { choice, skipped: false }]);
            }} />
          {record && <PracticeFeedback correct={record.choice === q.answer} answer={q.answer} explanation={explain(q)}
            auto={s.autoAdvance ?? true} last={index + 1 === questions.length} />}
          <PracticeActions answered={!!record} last={index + 1 === questions.length}
            onNext={() => advance()} onSkip={() => advance(true)} onFinish={() => finish()} />
        </section>
        </>
      )}
      {result && (
        <>
        <XPResultView />
        <PracticeResults name={bonus ? pitchModeLabel : names[result.mode]} level={result.level}
          total={result.total} correct={result.correct} incorrect={result.answered - result.correct} skipped={result.skipped}
          rows={result.details.map((d, i) => ({
            prompt: d.example, choice: d.choice, answer: d.answer, status: answerStatus(d.choice, d.answer, d.skipped),
            explanation: explain(questions[i]),
          }))}
          onReplay={() => start(true)} onNew={() => start()} onSetup={setup} />
        </>
      )}
      {guest && mode && !practice && (
        <details className="chord-panel">
          <summary>
            Lịch sử · {bonus ? pitchModeLabel : names[mode]} {bonus ? "" : "· " + levelName(s.level)}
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
