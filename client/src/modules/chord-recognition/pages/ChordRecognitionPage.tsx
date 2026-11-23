import { loadPianoBuffer } from "@/modules/rhythm-training/audio/experienceAudio";
import { useAutoAdvance } from "@/features/training/useAutoAdvance";
import { LearningSetup, ModeStatus, XPResultView } from "@/features/scoring/LearningMode";
import { capturePracticeOwner, savePractice } from "@/features/member/savePractice";
import { accountState, useAccount } from "@/features/member/account";
import { takeResume } from "@/features/member/resume";
import React, { useEffect, useRef, useState } from "react";
import { BookOpen, Eye, Headphones } from "lucide-react";
import { TrainingModuleFrame } from "@/app/TrainingModuleFrame";
import type { ChordConfiguration, ChordMethod, ChordPitch, ChordSession, PlaybackConfiguration } from "../types";
import { defaultChordConfiguration } from "../configuration";
import { generateChordQuestions, validateChordConfiguration } from "../generation/generator";
import { ChordAudioPlayer, canPlay } from "../audio/playback";
import { advanceChordQuestion, answerChordQuestion, createChordSession, skipChordQuestion, stopChordSession, toChordResult } from "../practice/session";
import { historyFor, recordChordResult } from "../practice/history";
import { ChordSetup } from "../components/ChordSetup";
import { ChordQuestionView } from "../components/ChordQuestionView";
import { ChordReference } from "../components/ChordReference";
import { ChordResults } from "../components/ChordResults";
import "./chord.css";

export default function ChordRecognitionPage() {
  const account = useAccount();
  const guest = account.status === "ready" && !account.user;
  const [method, setMethod] = useState<ChordMethod>("visual");
  const [configs, setConfigs] = useState<Record<ChordMethod, ChordConfiguration>>({ visual: defaultChordConfiguration("visual"), ear: defaultChordConfiguration("ear") });
  const [sessions, setSessions] = useState<Record<ChordMethod, ChordSession | null>>({ visual: null, ear: null });
  const memberOwners = useRef<Partial<Record<ChordMethod, Promise<string | null>>>>({});
  const [scoredResume, setScoredResume] = useState<{exam: unknown; level: number}>();
  useEffect(() => {
    const saved = takeResume("chord-recognition");
    if (!saved) return;
    if (saved.configuration.learningMode === "scored") {
      setScoredResume({ exam: saved.configuration.exam, level: Number(saved.level) });
      if (saved.mode === "visual" || saved.mode === "ear") {
        const method: ChordMethod = saved.mode;
        const restored = { ...defaultChordConfiguration(method), ...(saved.configuration.settings as Partial<ChordConfiguration>), method, level: Number(saved.level) as ChordConfiguration["level"] };
        try { validateChordConfiguration(restored); setConfigs(previous => ({ ...previous, [method]: restored })); } catch { /* Legacy configuration can be absent. */ }
        setMethod(method); setHasChosen(true);
      }
      return;
    }
    try {
      const config = saved.configuration as unknown as ChordConfiguration;
      validateChordConfiguration(config);
      setConfigs(previous => ({ ...previous, [config.method]: config }));
      setMethod(config.method);
      setHasChosen(true);
    } catch { /* Invalid or legacy configuration: retain the normal setup. */ }
  }, []);
  const sessionsRef = useRef(sessions);
  const [hasChosen, setHasChosen] = useState(false);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<ReadonlySet<string>>(new Set());
  const [historyVersion, setHistoryVersion] = useState(0);
  const [plays, setPlays] = useState(0);
  const playsRef = useRef(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [playback, setPlayback] = useState<PlaybackConfiguration>(configs.ear.playback);
  const player = useRef<ChordAudioPlayer | null>(null);
  if (player.current === null) player.current = new ChordAudioPlayer(undefined, loadPianoBuffer);
  const audioEpoch = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seedSequence = useRef(Date.now() >>> 0);
  const session = sessions[method];
  const config = configs[method];
  const questionId = session?.status === "active" ? session.records[session.index].question.id : null;

  function stopAudio() {
    audioEpoch.current++;
    player.current?.stop();
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    busyRef.current = false;
    setBusy(false);
  }
  useEffect(() => {
    stopAudio();
    playsRef.current = 0;
    setPlays(0);
    if (session) setPlayback(session.config.playback);
    // A new question or method owns a new replay budget, never a new AudioContext.
  }, [questionId, method]);
  useEffect(() => () => { audioEpoch.current++; player.current?.stop(); if (timer.current !== null) clearTimeout(timer.current); }, []);

  function store(next: ChordSession | null) {
    if (next && next.status !== "active") {
      const result = toChordResult(next)!;
      const ownerAtStart = memberOwners.current[method] ?? Promise.resolve(null);
      void savePractice({
        id: next.id, module: "chord-recognition", mode: result.method, level: String(result.level),
        startedAt: next.startedAt, completedAt: result.completedAt,
        status: result.status === "stopped" ? "ended-early" : "completed",
        total: next.config.questionCount ?? result.presented, answered: result.answered,
        correct: result.correct, skipped: result.skipped, score: result.accuracy,
        scoringVersion: "chord-accuracy-v1", configuration: { ...next.config, learningMode: "practice" },
        details: { presented: result.presented, recentAnswers: result.details.slice(-100).map(({ question, answerId, status }) => ({
          id: question.id, example: question.chord.symbol, answer: question.correctAnswer.label,
          choice: question.choices.find(choice => choice.id === answerId)?.label ?? null, status,
        })) },
      }, ownerAtStart);
      void ownerAtStart.then(owner => {
        const current = accountState();
        if (!owner && current.status === "ready" && !current.user && recordChordResult(result)) {
          setSavedIds(ids => new Set([...ids, next.id]));
          setHistoryVersion(v => v + 1);
        }
      });
    }
    const updated = { ...sessionsRef.current, [method]: next };
    sessionsRef.current = updated;
    setSessions(updated);
  }
  function start(replay = false) {
    stopAudio(); setError(null);
    try {
      const previous = sessionsRef.current[method];
      const settings = replay && previous ? previous.config : configs[method];
      const seed = replay && previous ? previous.seed : ++seedSequence.current;
      const questions = replay && previous ? previous.questions : generateChordQuestions(settings, seed);
      memberOwners.current[method] = capturePracticeOwner();
      store(createChordSession(settings, questions, seed));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể tạo phiên luyện."); }
  }
  function extraQuestions(current: ChordSession) {
    return current.config.questionCount === null && current.index + 1 >= current.questions.length
      ? generateChordQuestions(current.config, (current.seed + current.questions.length) >>> 0, 30)
      : [];
  }
  function answer(answerId: string) {
    const current = sessionsRef.current[method];
    if (!current || !questionId) return;
    const next = answerChordQuestion(current, questionId, answerId);
    if (next !== current) { stopAudio(); store(next); }
  }
  function advance(skip: boolean) {
    const current = sessionsRef.current[method];
    if (!current || !questionId) return;
    try {
      const next = skip ? skipChordQuestion(current, questionId, extraQuestions(current)) : advanceChordQuestion(current, questionId, extraQuestions(current));
      if (next !== current) { stopAudio(); store(next); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể chuyển câu."); }
  }
  useAutoAdvance({
    sessionId: session?.id, exerciseId: questionId ?? undefined,
    active: session?.status === "active" && !referenceOpen,
    answered: !!session?.records[session.index]?.answerId,
    enabled: session?.config.autoAdvance ?? true,
    onAdvance: (id, exerciseId) => {
      const current = sessionsRef.current[method];
      if (current?.id === id && current.records[current.index]?.question.id === exerciseId) advance(false);
    },
  });
  async function runAudio(pitches: readonly ChordPitch[], settings: PlaybackConfiguration, onStarted?: () => void) {
    stopAudio();
    const epoch = audioEpoch.current;
    busyRef.current = true; setBusy(true); setError(null);
    try {
      const played = await player.current!.play(pitches, settings);
      if (epoch !== audioEpoch.current) return;
      onStarted?.();
      timer.current = setTimeout(() => { if (audioEpoch.current === epoch) { busyRef.current = false; setBusy(false); timer.current = null; } }, (played.durationSeconds + 0.1) * 1000);
    } catch (cause) {
      if (epoch !== audioEpoch.current) return;
      busyRef.current = false; setBusy(false);
      setError(cause instanceof Error ? cause.message : "Không thể phát âm thanh. Hãy thử lại.");
    }
  }
  function playQuestion() {
    const current = sessionsRef.current.ear;
    if (method !== "ear" || !current || current.status !== "active" || busyRef.current || !canPlay(playsRef.current, current.config.replayLimit)) return;
    void runAudio(current.records[current.index].question.chord.pitches, playback, () => { playsRef.current++; setPlays(playsRef.current); });
  }
  const result = session ? toChordResult(session) : null;
  const history = guest ? historyFor(method, config.level) : []; // each method/Level is independently filtered
  void historyVersion;

  function returnToSetup() {
    stopAudio();
    store(null);
    setError(null);
  }

  return <TrainingModuleFrame
    moduleId="chord-recognition"
    title="Nhận diện hợp âm"
    description="Nhìn khuông nhạc hoặc nghe âm thanh để nhận ra hợp âm."
    stage={!session ? "setup" : result ? "result" : "practice"}
    className="chord-app"
    mainClassName="chord-main"
    actions={<div className="training-heading-actions">{!referenceOpen && session && !result && <button type="button" className="training-secondary" onClick={returnToSetup}>Về thiết lập</button>}</div>}
  >
      <div className="chord-method-tabs" role="tablist" aria-label="Phương thức luyện hợp âm">{(["visual", "ear"] as const).map(m => <button key={m} role="tab" id={`chord-tab-${m}`} aria-controls="chord-method-panel" aria-selected={hasChosen && !referenceOpen && method === m} className={hasChosen && !referenceOpen && method === m ? "selected" : ""} onClick={() => { stopAudio(); setHasChosen(true); setReferenceOpen(false); setError(null); setMethod(m); }}>{m === "visual" ? <Eye size={20} /> : <Headphones size={20} />}<span><strong>{m === "visual" ? "Visual Recognition" : "Ear Training"}</strong><small>{m === "visual" ? "Nhìn và nhận biết" : "Nghe và nhận biết"}</small></span></button>)}
        <button role="tab" id="chord-tab-reference" aria-controls="chord-reference-panel" aria-selected={referenceOpen} className={referenceOpen ? "selected" : ""} onClick={() => { stopAudio(); setHasChosen(true); setReferenceOpen(true); }}><BookOpen size={20}/><span><strong>Tra cứu hợp âm</strong><small>Cấu tạo và cách chơi</small></span></button></div>
      {!hasChosen && <aside className="module-introduction"><h2>Từ hình nốt đến <em>âm thanh hợp âm.</em></h2><p>Trong Visual Recognition, hãy nhìn các nốt trên khuông hoặc bàn phím để gọi tên hợp âm. Với Ear Training, hãy lắng nghe màu sắc của hợp âm rồi chọn đáp án.</p><p>Muốn khám phá một hợp âm trước khi luyện? Mở bảng tra cứu để xem các nốt cấu thành, nghe thử và tìm cách chơi trên piano.</p></aside>}
      <div role="tabpanel" hidden={!hasChosen || referenceOpen} id="chord-method-panel" aria-labelledby={`chord-tab-${method}`}>
        {!session ? <LearningSetup resume={scoredResume} key={method} exam={method === "visual" ? "chord-visual" : "chord-ear"}
          settings={{ level: config.level, configuration: { ...config, autoAdvance: config.autoAdvance ?? true, questionCount: 10 } }} onPracticeStart={() => start()}>
          {actions => <ChordSetup config={config} onChange={c => setConfigs(all => ({ ...all, [method]: c }))} actions={actions} error={error} />}
        </LearningSetup> : result ? <><XPResultView /><ChordResults result={result} saved={guest ? savedIds.has(session.id) : null} onReplay={() => start(true)} onNew={() => start()} onSetup={returnToSetup} /></> : <><ModeStatus mode="practice" /><ChordQuestionView session={session} onAnswer={answer} onNext={() => advance(false)} onSkip={() => advance(true)} onStop={() => { stopAudio(); store(stopChordSession(sessionsRef.current[method]!)); }} onPlay={playQuestion} onStopAudio={stopAudio} plays={plays} busy={busy} playback={playback} setPlayback={setPlayback} />{error && <p role="alert" className="chord-error">{error}</p>}</>}
      </div>
      <div role="tabpanel" aria-labelledby="chord-tab-reference" id="chord-reference-panel" hidden={!referenceOpen}><ChordReference onPlay={p => { void runAudio(p, { mode: "harmony", direction: "ascending", spacingMs: 350 }); }} onStop={stopAudio} /></div>
      {guest && <details hidden={!hasChosen || referenceOpen} className="chord-panel chord-history"><summary>Kết quả đã lưu · {method === "visual" ? "Visual" : "Ear"} · Level {config.level} ({history.length})</summary><p className="chord-muted">Chỉ lưu trên trình duyệt này. Không gộp kết quả giữa phương thức hoặc Level.</p>{history.length ? history.map(r => <div className="chord-history-row" key={r.sessionId}><span>{new Date(r.completedAt).toLocaleString("vi-VN")}</span><strong>{r.accuracy === null ? "Chưa có độ chính xác" : `${r.accuracy}%`}</strong><span>{r.correct}/{r.answered} đúng · {r.skipped} bỏ qua</span></div>) : <p className="chord-muted">Chưa có kết quả cho phương thức và Level này.</p>}</details>}
  </TrainingModuleFrame>;
}
