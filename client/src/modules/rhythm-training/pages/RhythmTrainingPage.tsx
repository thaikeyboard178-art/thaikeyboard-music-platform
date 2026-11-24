import { generateScoredTap, scoredTapConfiguration, SCORED_TAP_COUNT_IN } from "../exercises/scoredTap";
import { TapTimingTrace } from "../audio/tapTimingTrace";
import { LevelSelector, SettingsChoice, StartButton } from "@/features/settings/Settings";
import { armTap, finalizeTap, issueTap, tapSubmission, type TapSubmission, type TapTicket, type VerifiedTap } from "@/features/scoring/tapVerification";
import { generateTapRhythmExercise, createTapRhythmExercise, type TapRhythmExercise } from "../exercises/tapRhythm";
import { ModePicker, ModeStatus, XPResultView } from "@/features/scoring/LearningMode";
import { scoreSession } from "@shared/scoring/v1.js";
import { capturePracticeOwner, savePractice } from "@/features/member/savePractice";
import { takeResume } from "@/features/member/resume";
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  BookOpen,
  Headphones,
  Play,
  Square,
  Volume2,
  Waves,
} from "lucide-react";
import { TrainingModuleFrame, type TrainingStage } from "@/app/TrainingModuleFrame";
import {
  getRhythmCurriculum,
} from "../curriculum/curriculum";
import { generateRhythmPattern } from "../generation/generator";
import { policyForLevel, type RhythmFocus } from "../generation/levels";
import type { TapAttemptResult } from "../exercises/tapCompletion";
import type { RhythmMeter, RhythmTrack } from "../types";
import {
  TapTrainingController,
  type TapUiConfiguration,
  type TapUiState,
} from "../ui/TapTrainingController";
import {
  defaultTapMeter,
  defaultTapFocus,
  getTapMeters,
  tapFocusLabel,
  getTapFocuses,
  getTapSections,
  getTapTempoBand,
  groupingDescription,
  LEARNER_TRACK_NOTES,
  meterKey,
  pulseDescription,
  SECTION_LABELS,
  TRACK_LABELS,
  trackName,
} from "../ui/learnerConfiguration";
import { RhythmNotation } from "../components/RhythmNotation";
import { TapResultPanel, summarizeTapResult } from "../components/TapResultPanel";
import { TapResultNotation } from "../components/TapResultNotation";
import { VisualMetronome } from "../components/VisualMetronome";
import { deriveMeter, getDefaultPulseBpm } from "../rhythm/meters";
import { TAP_COUNT_IN_BARS, DEFAULT_TAP_COUNT_IN_BARS, type TapCountInBars } from "../audio/tapPlan";
import RhythmQuizScreen, {
  type RhythmQuizScreenState,
} from "./RhythmQuizScreen";
import "./rhythm.css";

type PageScreen = "chooser" | "setup" | "practice" | "result" | "quiz";
type ReceiptChoice = "latest" | "graded";
type TapMode = "practice" | "graded";

function CountInControl({
  value,
  disabled,
  onChange,
  label,
  title = "Count-in · Đếm trước",
}: {
  value: TapCountInBars;
  disabled: boolean;
  onChange: (value: TapCountInBars) => void;
  label: string;
  title?: string;
}) {
  return (
    <label className="rhythm-count-in-control">
      <span>{title}</span>
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={event =>
          onChange(Number(event.target.value) as TapCountInBars)
        }
      >
        {TAP_COUNT_IN_BARS.map(count => (
          <option key={count} value={count}>
            {count} ô nhịp
          </option>
        ))}
      </select>
    </label>
  );
}

const ACTIVE_PHASES = new Set([
  "preparing",
  "starting",
  "count-in",
  "collecting",
  "draining",
  "reference",
]);

const PHASE_COPY: Record<string, string> = {
  setup: "Chọn cấu hình bài luyện.",
  preparing: "Đang tạo bài theo curriculum…",
  ready: "Sẵn sàng — có thể nghe mẫu hoặc bắt đầu.",
  idle: "Sẵn sàng — có thể nghe mẫu hoặc bắt đầu.",
  reference: "Đang phát mẫu — bài chưa được chấm.",
  starting: "Đang mở âm thanh…",
  "count-in": "Đang đếm trước — bài tự bắt đầu tại phách 1 sau Count-in.",
  collecting: "Đang thực hiện — chạm ở đầu mỗi nốt, giữ nhịp qua dấu lặng.",
  draining: "Đang hoàn tất bài — vui lòng chờ kết quả.",
  completed: "Đã hoàn thành — đang mở kết quả.",
  aborted: "Bài chưa được chấm — đây không phải lỗi của bạn.",
  empty: "Bài không có onset cần thực hiện.",
  error: "Chưa thể mở bài. Hãy kiểm tra cấu hình và thử lại.",
  disposed: "Đã đóng bài luyện.",
};

function defaultTempo(_track: RhythmTrack, meter: RhythmMeter): number {
  return getDefaultPulseBpm(meter);
}

function pulseUnitLabel(meter: RhythmMeter): string {
  const { pulseUnit } = deriveMeter(meter);
  const noteName =
    pulseUnit.denominator === 2
      ? "nốt trắng"
      : pulseUnit.denominator === 4
        ? "nốt đen"
        : "móc đơn";
  return pulseUnit.dots === 1 ? `${noteName} chấm dôi` : noteName;
}

function isFinalReceipt(
  receipt: TapAttemptResult | null,
  phase: string
): receipt is TapAttemptResult {
  return (
    receipt !== null &&
    (receipt.status === "completed" || receipt.status === "technical-abort") &&
    (phase === "completed" || phase === "aborted")
  );
}

export default function RhythmTrainingPage() {
  const tapRef = useRef<HTMLDivElement>(null);
  const [timingTrace] = useState(() =>
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("tapTimingDebug") === "1"
      ? new TapTimingTrace()
      : undefined
  );
  const preferredMode = useRef<TapMode>("practice");
  const guestPreviews = useRef(new WeakSet<TapRhythmExercise>());
  const tapTickets = useRef(new WeakMap<TapRhythmExercise, TapTicket>());
  const [verification, setVerification] = useState<{
    receipt: TapAttemptResult; submission: TapSubmission; pending: boolean;
    value?: VerifiedTap; error?: string;
  }>();
  const [controller] = useState(
    () => new TapTrainingController({
      getInputTarget: () => tapRef.current,
      timingTrace,
      async createExercise(configuration, seed, avoidCanonicalSignature) {
        if (preferredMode.current === "graded" && typeof configuration.track === "number") {
          const owner = await capturePracticeOwner();
          if (owner) {
            const ticket = await issueTap(owner, configuration, avoidCanonicalSignature);
            const exercise = createTapRhythmExercise(ticket.exercise);
            tapTickets.current.set(exercise, ticket);
            return exercise;
          }
          const preview = generateScoredTap(configuration.track, String(seed), avoidCanonicalSignature);
          guestPreviews.current.add(preview);
          return preview;
        }
        return generateTapRhythmExercise({ ...configuration, seed, avoidCanonicalSignature });
      },
    })
  );
  const subscribe = useCallback(
    (notify: () => void) => controller.subscribe(notify),
    [controller]
  );
  const getSnapshot = useCallback(() => controller.getSnapshot(), [controller]);
  const view = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const [tapMode, setTapMode] = useState<"practice" | "graded">("practice");
  const [track, setTrack] = useState<RhythmTrack>(3);
  const [selectedMeter, setSelectedMeter] = useState(() =>
    meterKey(defaultTapMeter(3))
  );
  const [bars, setBars] = useState<1 | 2 | 4>(2);
  const [countInBars, setCountInBars] = useState<TapCountInBars>(DEFAULT_TAP_COUNT_IN_BARS);
  const [focus, setFocus] = useState<RhythmFocus>(
    policyForLevel(3).defaultFocus
  );
  const [tempo, setTempo] = useState(() => defaultTempo(3, defaultTapMeter(3)));
  const [tempoInput, setTempoInput] = useState(() =>
    String(defaultTempo(3, defaultTapMeter(3)))
  );
  const [screen, setScreen] = useState<PageScreen>("chooser");
  const [guideOpen, setGuideOpen] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<
    "tap" | "quiz" | null
  >(null);
  const [quizScreen, setQuizScreen] = useState<RhythmQuizScreenState>("select");
  const [notationReady, setNotationReady] = useState(false);
  const [gradedAttemptConsumed, setGradedAttemptConsumed] = useState(false);
  const [tapFlash, setTapFlash] = useState(false);
  const [metronomeVolume, setMetronomeVolume] = useState(() =>
    controller.getMetronomeVolume()
  );
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [practiceTempoEdit, setPracticeTempoEdit] = useState<{
    exerciseId: string;
    value: string;
  } | null>(null);
  const [bpmRetiming, setBpmRetiming] = useState(false);
  const [skipInFlight, setSkipInFlight] = useState(false);
  const [skipDialogOpen, setSkipDialogOpen] = useState(false);
  const [receiptChoice, setReceiptChoice] = useState<ReceiptChoice>("latest");
  const screenRef = useRef<PageScreen>(screen);
  const guideTriggerRef = useRef<HTMLButtonElement>(null);
  const selectedActivityRef = useRef<"tap" | "quiz" | null>(selectedActivity);
  const quizScreenRef = useRef<RhythmQuizScreenState>(quizScreen);
  const phaseRef = useRef(view.phase);
  const memberAttempt = useRef<{
    id: string; startedAt: number; owner: Promise<string | null>;
    ticket?: TapTicket; countInBars: number; armed?: Promise<unknown>;
  } | null>(null);
  const [quizResume, setQuizResume] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    const saved = takeResume("rhythm-training");
    if (!saved) return;
    if (saved.mode === "rhythm-quiz") {
      setQuizResume({ ...saved.configuration, level: saved.level });
      selectQuiz();
      return;
    }
    if (saved.mode !== "tap-graded" && saved.mode !== "tap-practice") return;
    const cfg = saved.configuration as Partial<TapUiConfiguration>;
    const unit = getRhythmCurriculum().find(u => u.track === cfg.track);
    if (!unit) return;
    if(saved.mode==="tap-graded"){
      setScoredTrack(unit.track);
      preferredMode.current="graded";
      setTapMode("graded");
      selectTap();
      return;
    }
    const meter = getTapMeters(unit.track).find(
      m => m.numerator === cfg.meter?.numerator && m.denominator === cfg.meter?.denominator
    ) ?? (unit.track === 6 ? defaultTapMeter(6) : undefined);
    if (!meter) return;
    const savedFocus = getTapFocuses(unit.track, meter).find(f => f === cfg.focus);
    const focus = savedFocus ?? (unit.track === 6 ? "integrated" : undefined);
    if (!focus || ![1, 2, 4].some(n => n === cfg.bars) ||
        !TAP_COUNT_IN_BARS.some(n => n === cfg.countInBars)) return;
    const band = getTapTempoBand(unit.track, meter);
    if (!Number.isInteger(cfg.pulseBpm) || cfg.pulseBpm! < band.min || cfg.pulseBpm! > band.max) return;
    setTrack(unit.track);
    setSelectedMeter(meterKey(meter));
    setBars(cfg.bars!);
    setCountInBars(cfg.countInBars!);
    setFocus(focus);
    setTempo(cfg.pulseBpm!);
    setTempoInput(String(cfg.pulseBpm));
    preferredMode.current = "practice";
    setTapMode(preferredMode.current);
    selectTap();
  }, []);
  const latestAutoReceipt = useRef<TapAttemptResult | null>(null);
  const bpmRetimingRef = useRef(false);
  const skipInFlightRef = useRef(false);
  const skipTriggerRef = useRef<HTMLButtonElement>(null);
  const skipCancelRef = useRef<HTMLButtonElement>(null);
  const skipConfirmRef = useRef<HTMLButtonElement>(null);
  const mountToken = useRef(0);
  const preparationToken = useRef(0);
  const openingRef = useRef(false);
  const startingTap = useRef(false);
  const mountedRef = useRef(false);
  const historyKey = useRef(
    `rhythm-training-${Math.random().toString(36).slice(2)}`
  );

  screenRef.current = screen;
  selectedActivityRef.current = selectedActivity;
  quizScreenRef.current = quizScreen;
  phaseRef.current = view.phase;

  const tapMeters = getTapMeters(track);
  const meter = tapMeters.find(item => meterKey(item) === selectedMeter) ?? tapMeters[0];
  const band = getTapTempoBand(track, meter);
  const pulseName = pulseUnitLabel(meter);
  const focuses = getTapFocuses(track, meter);
  const tempoInputValid =
    /^\d+$/.test(tempoInput) &&
    Number(tempoInput) === tempo &&
    tempo >= band.min &&
    tempo <= band.max;
  const active = ACTIVE_PHASES.has(view.phase);
  const activeCountInBars = view.configuration?.countInBars ?? countInBars;
  const locked = active || view.busy;
  const hasExercise = view.exercise !== null;
  const practiceTempoInput =
    view.exercise && practiceTempoEdit?.exerciseId === view.exercise.id
      ? practiceTempoEdit.value
      : String(view.exercise?.pattern.tempo.pulseBpm ?? "");
  const practiceTempoInputValid =
    /^\d+$/.test(practiceTempoInput) &&
    Number.isInteger(Number(practiceTempoInput)) &&
    Number(practiceTempoInput) >= 30 &&
    Number(practiceTempoInput) <= 300;
  const canEditPracticeBpm =
    controller.canAdjustPracticeBpm && !active && !view.busy && !bpmRetiming;
  const cumulativeTotalScore = view.session?.totalScore ?? null;
  const showOfficialSessionScore =
    cumulativeTotalScore !== null &&
    Number.isInteger(cumulativeTotalScore) &&
    (view.selectedMode === "graded" || view.gradedResult !== null);
  const skipIsPracticeOnly =
    view.replayOnly || view.practice || view.selectedMode === "practice";
  const skipConfirmationCopy = skipIsPracticeOnly
    ? `Bỏ qua bài ${view.replayOnly ? "luyện tập tham khảo" : "Chơi thử"}? Không bị trừ điểm (0 điểm phạt). Bài tiếp theo sẽ mở ở trạng thái sẵn sàng, không tự phát.`
    : "Bỏ qua bài Chấm điểm chưa nộp? Sẽ trừ 5 điểm; tổng điểm mới = max(0, tổng điểm hiện tại − 5), không thấp hơn 0. Bài tiếp theo sẽ mở ở trạng thái sẵn sàng, không tự phát.";
  const configuration: TapUiConfiguration = {
    track,
    section: "practice",
    meter,
    bars,
    countInBars,
    focus,
    pulseBpm: tempo,
  };
  // Preserve written dotted notes in these studies. In 4/4 their
  // dotted-note phrases fit within the existing two-beat groups.
  const tapGroups = !(
    view.exercise?.pattern.meter.denominator === 4 &&
    view.exercise.pattern.meter.numerator !== 4 &&
    ((view.configuration?.track === 3 && view.configuration.focus === "dots") ||
      (view.configuration?.track === 6 && view.configuration.focus === "integrated"))
  );
  const finalLatestReceipt = isFinalReceipt(view.result, view.phase)
    ? view.result
    : null;
  const selectedReceipt =
    receiptChoice === "graded" && view.gradedResult
      ? view.gradedResult
      : finalLatestReceipt;
  const practiceReturnReceipt =
    finalLatestReceipt ?? (view.replayOnly ? view.gradedResult : null);
  const showResult = screen === "result" && selectedReceipt !== null;
  const selectedVerification = verification?.receipt === selectedReceipt ? verification : undefined;
  const canStart =
    hasExercise &&
    notationReady &&
    controller.canStart &&
    practiceTempoInputValid &&
    !bpmRetiming;
  const screenTransitionBlocked = active;
  const progressStep: TrainingStage | null =
    screen === "chooser"
      ? null
      : screen === "quiz"
        ? quizScreen === "select"
          ? "setup"
          : quizScreen === "summary"
            ? "result"
            : "practice"
        : screen;

  const pushScreenHistory = useCallback(
    (nextScreen: PageScreen, nextQuizScreen = quizScreenRef.current) => {
      const current = window.history.state ?? {};
      window.history.pushState(
        {
          ...current,
          rhythmTrainingKey: historyKey.current,
          rhythmTrainingScreen: nextScreen,
          rhythmTrainingActivity:
            nextScreen === "chooser"
              ? null
              : nextScreen === "quiz"
                ? "quiz"
                : "tap",
          ...(nextScreen === "quiz"
            ? { rhythmTrainingQuizScreen: nextQuizScreen }
            : {}),
        },
        "",
        window.location.href
      );
    },
    []
  );

  const handleQuizScreenChange = useCallback(
    (nextQuizScreen: RhythmQuizScreenState) => {
      if (
        screenRef.current !== "quiz" ||
        selectedActivityRef.current !== "quiz" ||
        quizScreenRef.current === nextQuizScreen
      )
        return;
      quizScreenRef.current = nextQuizScreen;
      setQuizScreen(nextQuizScreen);
      pushScreenHistory("quiz", nextQuizScreen);
    },
    [pushScreenHistory]
  );

  useEffect(() => {
    const token = ++mountToken.current;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      ++preparationToken.current;
      openingRef.current = false;
      // Effect replay in React StrictMode must not dispose a remounted controller.
      queueMicrotask(() => {
        if (mountToken.current === token) void controller.dispose();
      });
    };
  }, [controller]);

  useEffect(() => {
    if (view.tapVisualSequence === 0) return;
    setTapFlash(true);
    const id = globalThis.setTimeout(() => setTapFlash(false), 140);
    return () => globalThis.clearTimeout(id);
  }, [view.tapVisualSequence]);

  async function submitTap(receipt: TapAttemptResult, submission: TapSubmission, armed: Promise<unknown> | null) {
    setVerification({ receipt, submission, pending: true });
    try {
      const value = await finalizeTap(submission, armed);
      setVerification(current => current?.receipt === receipt ? { receipt, submission, pending: false, value } : current);
    } catch (error) {
      setVerification(current => current?.receipt === receipt ? {
        receipt, submission, pending: false,
        error: error instanceof Error ? error.message : "Chưa xác minh được phiên.",
      } : current);
    }
  }

  useEffect(() => {
    if (skipInFlightRef.current) return;
    if (!view.result || !isFinalReceipt(view.result, view.phase)) return;
    if (latestAutoReceipt.current === view.result) return;
    latestAutoReceipt.current = view.result;
    const receipt = view.result;
    const attempt = memberAttempt.current;
    const cfg = view.configuration;
    if (attempt?.ticket && receipt.mode === "graded" && attempt.ticket.exercise.id === receipt.exerciseId) {
      memberAttempt.current = null;
      void submitTap(receipt, tapSubmission(attempt.ticket, attempt.countInBars, receipt), attempt.armed ?? null);
    } else if (attempt && cfg && (receipt.status === "completed" || receipt.reason === "stopped")) {
      memberAttempt.current = null;
      const summary = summarizeTapResult(receipt);
      void savePractice({
        id: attempt.id, module: "rhythm-training", mode: "tap-" + receipt.mode, level: String(cfg.track),
        startedAt: attempt.startedAt, completedAt: Date.now(),
        status: receipt.status === "completed" ? "completed" : "ended-early",
        total: 2, answered: null, correct: null, skipped: null,
        score: summary.roundsPlayed ? receipt.accuracyPercent : null, scoringVersion: "tap-onset-two-rounds-v1",
        configuration: { ...cfg, rhythmLevelOrder: 2, learningMode: receipt.mode === "practice" ? "practice" : "tap-preview", meter: view.exercise?.pattern.meter ?? cfg.meter, pulseBpm: view.exercise?.pattern.tempo.pulseBpm ?? cfg.pulseBpm },
        details: { exerciseId: receipt.exerciseId, ...summary, awardedPoints: view.points, officialSessionTotal: view.session?.totalScore ?? null,
          reason: receipt.reason, rounds: receipt.rounds?.map(r => ({
            round: r.roundNumber, status: r.status, accuracy: r.accuracyPercent, missed: r.missedTargetCount, extra: r.extraTapCount,
          })) ?? [],
        },
      }, attempt.owner);
    }
    setReceiptChoice("latest");
    setScreen("result");
    screenRef.current = "result";
    pushScreenHistory("result");
  }, [pushScreenHistory, view.phase, view.result]);

  useEffect(() => {
    const current = window.history.state ?? {};
    if (current.rhythmTrainingKey !== historyKey.current) {
      window.history.replaceState(
        {
          ...current,
          rhythmTrainingKey: historyKey.current,
          rhythmTrainingScreen: "chooser",
          rhythmTrainingActivity: null,
        },
        "",
        window.location.href
      );
    }

    const handlePopState = (event: PopStateEvent) => {
      if (ACTIVE_PHASES.has(phaseRef.current)) {
        pushScreenHistory(screenRef.current);
        return;
      }
      const nextScreen =
        event.state?.rhythmTrainingKey === historyKey.current &&
        ["chooser", "setup", "practice", "result", "quiz"].includes(
          event.state.rhythmTrainingScreen
        )
          ? (event.state.rhythmTrainingScreen as PageScreen)
          : "chooser";
      if (
        nextScreen === "result" &&
        !isFinalReceipt(view.result, phaseRef.current)
      ) {
        const safeScreen = view.exercise ? "practice" : "setup";
        screenRef.current = safeScreen;
        setScreen(safeScreen);
        selectedActivityRef.current = "tap";
        setSelectedActivity("tap");
        return;
      }
      screenRef.current = nextScreen;
      setScreen(nextScreen);
      const nextActivity =
        nextScreen === "chooser"
          ? null
          : nextScreen === "quiz"
            ? "quiz"
            : "tap";
      selectedActivityRef.current = nextActivity;
      setSelectedActivity(nextActivity);
      if (nextScreen === "quiz") {
        const restoredQuizScreen = [
          "select",
          "quiz",
          "summary",
          "technical-error",
        ].includes(event.state?.rhythmTrainingQuizScreen)
          ? (event.state.rhythmTrainingQuizScreen as RhythmQuizScreenState)
          : "select";
        quizScreenRef.current = restoredQuizScreen;
        setQuizScreen(restoredQuizScreen);
      }
      if (nextScreen === "result") setReceiptChoice("latest");
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [pushScreenHistory, view.exercise, view.result]);

  useEffect(() => {
    if (!previewing) return;
    return () => controller.stopPreview();
  }, [controller, previewing]);

  useEffect(() => {
    if (skipDialogOpen) skipCancelRef.current?.focus({ preventScroll: true });
  }, [skipDialogOpen]);

  function transitionTo(next: PageScreen) {
    if (screenTransitionBlocked) return;
    const nextActivity =
      next === "chooser" ? null : next === "quiz" ? "quiz" : "tap";
    selectedActivityRef.current = nextActivity;
    setSelectedActivity(nextActivity);
    screenRef.current = next;
    setScreen(next);
    pushScreenHistory(next);
  }

  function selectTap() {
    transitionTo("setup");
  }

  function selectQuiz() {
    quizScreenRef.current = "select";
    setQuizScreen("select");
    transitionTo("quiz");
  }

  const [scoredTrack,setScoredTrack]=useState<RhythmTrack>(1);
  function selectTrack(next: RhythmTrack) {
    if (locked || getTapSections(next).length === 0) return;
    const nextMeter = defaultTapMeter(next);
    setTrack(next);
    setSelectedMeter(meterKey(nextMeter));
    setFocus(defaultTapFocus(next));
    const nextTempo = defaultTempo(next, nextMeter);
    setTempo(nextTempo);
    setTempoInput(String(nextTempo));
  }

  function selectMeter(key: string) {
    const next = tapMeters.find(item => meterKey(item) === key);
    if (!next || locked) return;
    setSelectedMeter(key);
    const nextTempo = defaultTempo(track, next);
    setTempo(nextTempo);
    setTempoInput(String(nextTempo));
    if (!getTapFocuses(track, next).includes(focus))
      setFocus(defaultTapFocus(track));
  }

  function setTempoWithinBand(nextTempo: number) {
    if (
      !Number.isInteger(nextTempo) ||
      nextTempo < band.min ||
      nextTempo > band.max
    )
      return;
    setTempo(nextTempo);
    setTempoInput(String(nextTempo));
  }

  function changeTempoInput(raw: string) {
    setTempoInput(raw);
    if (!/^\d+$/.test(raw)) return;
    const nextTempo = Number(raw);
    if (
      Number.isInteger(nextTempo) &&
      nextTempo >= band.min &&
      nextTempo <= band.max
    )
      setTempo(nextTempo);
  }

  async function authorizeScoredStart(exercise: TapRhythmExercise, countInBars: number) {
    if (guestPreviews.current.has(exercise)) return;
    const attempt = memberAttempt.current;
    const ticket = tapTickets.current.get(exercise);
    if (!attempt || !ticket || attempt.ticket !== ticket) throw Error("Phiếu thi không khớp.");
    attempt.armed = armTap(ticket, countInBars);
    await attempt.armed;
  }

  async function openExercise(mode: TapMode) {
    if (
      locked ||
      (mode === "practice" && !tempoInputValid) ||
      openingRef.current ||
      getTapSections(track).length === 0
    )
      return;
    const selectedConfiguration: TapUiConfiguration = mode === "graded"
      ? { ...scoredTapConfiguration(scoredTrack), countInBars: SCORED_TAP_COUNT_IN }
      : configuration;
    const request = ++preparationToken.current;
    const mountedAt = mountToken.current;
    openingRef.current = true;
    preferredMode.current = mode;
    setGradedAttemptConsumed(false);
    setNotationReady(false);
    transitionTo("practice");
    try {
      await controller.prepare(selectedConfiguration, mode === "graded" ? authorizeScoredStart : undefined);
      if (
        !mountedRef.current ||
        mountToken.current !== mountedAt ||
        preparationToken.current !== request
      )
        return;
      controller.chooseMode(mode);
    } finally {
      if (preparationToken.current === request) openingRef.current = false;
    }
  }

  async function reopenExercise() {
    if (locked || openingRef.current) return;

    const request = ++preparationToken.current;
    const mountedAt = mountToken.current;
    const mode = preferredMode.current;
    const selectedConfiguration: TapUiConfiguration = mode === "graded"
      ? { ...scoredTapConfiguration(scoredTrack), countInBars: SCORED_TAP_COUNT_IN }
      : configuration;
    openingRef.current = true;
    setGradedAttemptConsumed(false);
    setNotationReady(false);
    try {
      await controller.prepare(selectedConfiguration, mode === "graded" ? authorizeScoredStart : undefined);
      if (
        !mountedRef.current ||
        mountToken.current !== mountedAt ||
        preparationToken.current !== request
      )
        return;
      if (controller.getSnapshot().exercise) controller.chooseMode(mode);
    } finally {
      if (preparationToken.current === request) openingRef.current = false;
    }
  }

  async function start() {
    if (!canStart || startingTap.current) return;
    if (view.selectedMode === "graded") setGradedAttemptConsumed(true);
    tapRef.current?.focus({ preventScroll: true });
    const ticket = view.exercise && view.selectedMode === "graded" && !view.replayOnly
      ? tapTickets.current.get(view.exercise) : undefined;
    const countInBars = view.configuration?.countInBars ?? DEFAULT_TAP_COUNT_IN_BARS;
    startingTap.current = true;
    memberAttempt.current = { id: crypto.randomUUID(), startedAt: Date.now(), owner: capturePracticeOwner(), ticket, countInBars };
    try {
      await controller.start();
      if (controller.getSnapshot().phase === "ready") memberAttempt.current = null;
    } finally { startingTap.current = false; }
    tapRef.current?.focus({ preventScroll: true });
  }

  async function retry() {
    if (locked || !notationReady) return;
    transitionTo("practice");
    tapRef.current?.focus({ preventScroll: true });
    await controller.retry();
    tapRef.current?.focus({ preventScroll: true });
  }

  async function nextExercise() {
    if (locked || openingRef.current) return;
    const mode = preferredMode.current;
    const request = ++preparationToken.current;
    const mountedAt = mountToken.current;
    openingRef.current = true;
    preferredMode.current = mode;
    setGradedAttemptConsumed(false);
    setNotationReady(false);
    transitionTo("practice");
    try {
      await controller.continue();
      if (
        !mountedRef.current ||
        mountToken.current !== mountedAt ||
        preparationToken.current !== request
      )
        return;
      if (controller.getSnapshot().exercise) controller.chooseMode(mode);
    } finally {
      if (preparationToken.current === request) openingRef.current = false;
    }
  }

  async function applyPracticeBpm(nextBpm: number) {
    const exercise = view.exercise;
    if (
      !exercise ||
      !Number.isInteger(nextBpm) ||
      nextBpm < 30 ||
      nextBpm > 300 ||
      bpmRetimingRef.current ||
      !controller.canAdjustPracticeBpm
    )
      return;
    if (nextBpm === exercise.pattern.tempo.pulseBpm) {
      setPracticeTempoEdit(null);
      return;
    }

    bpmRetimingRef.current = true;
    setBpmRetiming(true);
    setNotationReady(false);
    try {
      const retimed = await controller.setPracticeBpm(nextBpm);
      if (retimed) {
        // Continue/nextExercise reads the Page configuration, so keep it aligned
        // with the controller's newly retimed written pattern.
        setTempo(nextBpm);
        setTempoInput(String(nextBpm));
        setPracticeTempoEdit(null);
      } else {
        const currentExercise = controller.getSnapshot().exercise;
        setPracticeTempoEdit(
          currentExercise
            ? {
                exerciseId: currentExercise.id,
                value: String(currentExercise.pattern.tempo.pulseBpm),
              }
            : null
        );
        setNotationReady(true);
      }
    } finally {
      bpmRetimingRef.current = false;
      setBpmRetiming(false);
    }
  }

  function changePracticeBpmInput(raw: string) {
    const exercise = view.exercise;
    if (!exercise) return;
    setPracticeTempoEdit({ exerciseId: exercise.id, value: raw });
    if (!/^\d+$/.test(raw)) return;
    const nextBpm = Number(raw);
    if (Number.isInteger(nextBpm) && nextBpm >= 30 && nextBpm <= 300)
      void applyPracticeBpm(nextBpm);
  }

  function requestSkip() {
    if (
      !view.exercise ||
      skipDialogOpen ||
      skipInFlightRef.current ||
      !controller.canSkipCurrentExercise
    )
      return;
    setSkipDialogOpen(true);
  }

  function cancelSkipDialog() {
    setSkipDialogOpen(false);
    queueMicrotask(() =>
      skipTriggerRef.current?.focus({ preventScroll: true })
    );
  }

  async function confirmSkip() {
    if (
      !skipDialogOpen ||
      !view.exercise ||
      skipInFlightRef.current ||
      !controller.canSkipCurrentExercise
    ) {
      setSkipDialogOpen(false);
      return;
    }

    skipInFlightRef.current = true;
    setSkipInFlight(true);
    setSkipDialogOpen(false);
    latestAutoReceipt.current = null;
    setReceiptChoice("latest");
    setGradedAttemptConsumed(false);
    setNotationReady(false);
    try {
      const skipped = await controller.skipCurrentExercise();
      if (!skipped) setNotationReady(true);
      else {
        const attempt = memberAttempt.current;
        memberAttempt.current = null;
        if (attempt?.ticket) {
          void finalizeTap(tapSubmission(attempt.ticket, attempt.countInBars, null), attempt.armed ?? null).catch(() => {});
        }
      }
    } finally {
      skipInFlightRef.current = false;
      setSkipInFlight(false);
    }
  }

  async function playPreview() {
    if (previewing) {
      controller.stopPreview();
      setPreviewing(false);
      return;
    }
    if (!tempoInputValid) return;
    setPreviewError(null);
    setPreviewing(true);
    try {
      await controller.previewMetronome(configuration);
    } catch {
      setPreviewError("Không thể phát metronome thử trên thiết bị này.");
    } finally {
      setPreviewing(false);
    }
  }

  function showReceipt(choice: ReceiptChoice) {
    if (choice === "graded" && !view.gradedResult) return;
    setReceiptChoice(choice);
    transitionTo("result");
  }

  function returnToPractice() {
    if (screenTransitionBlocked) return;
    transitionTo("practice");
  }

  return (
    <TrainingModuleFrame
      moduleId="rhythm-training"
      title="Luyện tiết tấu"
      description={screen === "quiz"
        ? "Quan sát khuông nhạc và chọn đáp án."
        : "Đọc ký âm và luyện gõ theo metronome."}
      stage={progressStep}
      className="rhythm-page"
      mainClassName="rhythm-main"
      actions={
        <div className="rhythm-heading-actions" data-testid="rhythm-heading-actions">
          {timingTrace && (
            <button
              type="button"
              className="training-secondary"
              disabled={!view.result}
              onClick={() => timingTrace.download()}
            >
              Tải log Tap Rhythm
            </button>
          )}
          <button
              ref={guideTriggerRef}
              type="button"
              className="training-secondary"
              aria-label="Hướng dẫn Rhythm Training"
              aria-controls="rhythm-user-guide"
              aria-expanded={guideOpen}
              onClick={() => setGuideOpen(open => !open)}
            >
              Hướng dẫn
            </button>
        </div>
      }
    >
        <section
          id="rhythm-user-guide"
          className="rhythm-user-guide"
          aria-label="Hướng dẫn sử dụng Rhythm Training"
          data-testid="rhythm-user-guide"
          hidden={!guideOpen}
        >
          <div className="rhythm-guide-heading">
            <div>
              <span className="module-kicker">HƯỚNG DẪN</span>
              <h2>Hướng dẫn cách chơi</h2>
            </div>
            <button
              type="button"
              className="rhythm-tertiary rhythm-guide-close"
              aria-label="Đóng hướng dẫn"
              onClick={() => {
                setGuideOpen(false);
                guideTriggerRef.current?.focus();
              }}
            >
              Đóng
            </button>
          </div>
          <div className="rhythm-guide-grid">
            <section className="rhythm-guide-card" aria-labelledby="guide-play-title">
              <h3 id="guide-play-title">Bài tập và cách chơi</h3>
              <p>
                Ở màn thiết lập, chọn cấp độ, nhịp, nội dung luyện, số ô nhịp và tempo; sau đó chọn Chơi thử hoặc Chấm điểm.
              </p>
              <p>
                Quan sát bản nhạc và gõ theo nhịp, tập trung vào thời điểm các nốt bắt đầu.
              </p>
              <ol>
                <li>Nghe metronome và quan sát bản nhạc để nắm nhịp.</li>
                <li>
                  Sau {activeCountInBars} ô nhịp đếm trước, bài tập sẽ tự động bắt đầu.
                </li>
                <li>Chạm vào vùng Tap theo đúng thời điểm của từng nốt nhạc.</li>
                <li>Bài tập gồm 2 vòng liên tiếp. Hãy cố gắng hoàn thành cả hai vòng.</li>
                <li>Nếu không muốn chơi vòng hiện tại, chọn “Bỏ qua vòng”.</li>
                <li>Khi kết thúc, xem độ chính xác và kết quả của từng vòng.</li>
              </ol>
              <p>
                “Bỏ qua vòng” bỏ qua vòng đang chơi, không trừ điểm. “Bỏ qua bài” chuyển sang bài mới; ở Chấm điểm trừ 5 điểm (tối thiểu 0), còn Chơi thử không trừ.
              </p>
              <p>
                Gặp dấu lặng thì không gõ. Nốt dài không cần gõ liên tục; hãy giữ đúng khoảng cách giữa các lần chạm.
              </p>
            </section>
            <section className="rhythm-guide-card" aria-labelledby="guide-controls-title">
              <h3 id="guide-controls-title">Điều khiển và Count-in</h3>
              <ul>
                <li><strong>Tempo/BPM:</strong> điều chỉnh tốc độ bài tập trước khi bắt đầu; giá trị sẽ khóa trong lượt đang chạy.</li>
                <li><strong>Metronome:</strong> ở Thiết lập chọn “Nghe thử metronome”; khi luyện chọn “Nghe metronome”. Nhấn lại để dừng.</li>
                <li><strong>Âm lượng:</strong> điều chỉnh mức âm thanh; 0% sẽ tắt tiếng tick.</li>
                <li><strong>Count-in:</strong> chọn 1, 2, 4, 6 hoặc 8 ô nhịp đếm trước; có thể đổi trước khi bắt đầu.</li>
                <li><strong>Nghe mẫu:</strong> nghe mẫu một lần trước lượt; không phát lại giữa lượt đang chấm điểm.</li>
              </ul>
              <p>
                Count-in không được tính vào kết quả. Ví dụ chọn 2 ô nhịp: ứng dụng đếm đủ 2 ô rồi mới bắt đầu Vòng 1.
              </p>
            </section>
            <section className="rhythm-guide-card" aria-labelledby="guide-results-title">
              <h3 id="guide-results-title">Hiểu kết quả</h3>
              <ul>
                <li><strong>Khớp:</strong> chạm đúng thời điểm mục tiêu.</li>
                <li><strong>Sớm:</strong> chạm trước thời điểm mục tiêu.</li>
                <li><strong>Trễ:</strong> chạm sau thời điểm mục tiêu.</li>
                <li><strong>Thừa:</strong> chạm thêm ngoài các thời điểm cần gõ.</li>
                <li><strong>Thiếu:</strong> bỏ lỡ một thời điểm cần gõ.</li>
              </ul>
              <p>
                Độ chính xác Vòng 1 và Vòng 2 được hiển thị riêng. Điểm trung bình chỉ tính các vòng đã chơi; vòng chưa có lượt chạm được ghi là “Chưa chơi”. Điểm tham khảo được quy đổi theo thang 10.
              </p>
            </section>
          </div>
        </section>

        <section
          className="rhythm-screen rhythm-chooser-screen"
          data-testid="screen-chooser"
          data-screen="chooser"
          aria-labelledby="rhythm-chooser-title"
          hidden={screen !== "chooser" && screen !== "setup" && !(screen === "quiz" && quizScreen === "select")}
        >
          <div className="rhythm-screen-heading">
            <div>
              <span className="module-kicker">RHYTHM TRAINING</span>
              <h2 id="rhythm-chooser-title">Chọn hình thức luyện tập</h2>
            </div>
          </div>
          <div
            className="rhythm-activity-selector"
            role="group"
            aria-label="Hình thức luyện tập"
          >
            <button
              type="button"
              className="rhythm-activity-card"
              aria-pressed={screen === "setup"}
              data-activity-choice="tap"
              onClick={selectTap}
            >
              <Waves size={20} aria-hidden="true" />
              <strong>Tap Rhythm</strong>
              <span>Luyện gõ tiết tấu theo ký âm.</span>
            </button>
            <button
              type="button"
              className="rhythm-activity-card"
              aria-pressed={screen === "quiz"}
              data-activity-choice="quiz"
              onClick={selectQuiz}
            >
              <BookOpen size={20} aria-hidden="true" />
              <strong>Rhythm Quiz</strong>
              <span>Trắc nghiệm kiến thức nhịp điệu.</span>
            </button>
          </div>
        </section>

        {screen === "chooser" && <aside className="module-introduction">
          <h2>Đọc tiết tấu, <em>gõ đúng nhịp.</em></h2>
          <p>Trong Tap Rhythm, hãy theo tiếng metronome và chạm vào lúc mỗi nốt bắt đầu. Sau lượt luyện, xem những chỗ mình gõ sớm, muộn hoặc bỏ sót.</p>
          <p>Muốn tập đọc trước khi gõ? Chọn Rhythm Quiz để quan sát khuông nhạc và trả lời câu hỏi về nhịp và trường độ.</p>
        </aside>}

        <section
          className="rhythm-screen rhythm-setup-screen settings-layout"
          data-testid="screen-setup"
          data-screen="setup"
          aria-labelledby="rhythm-setup-title"
          hidden={screen !== "setup"}
        >
          <div className="rhythm-screen-heading">
            <div className="rhythm-setup-heading-copy">
              <span className="module-kicker">MÀN HÌNH 1 · THIẾT LẬP</span>
              <h2 id="rhythm-setup-title">Thiết lập Tap Rhythm</h2>
              <p>{tapMode==="graded"?"Chọn Level để thi theo điều kiện cố định.":"Chọn cấp độ, nhịp, nội dung luyện, số ô nhịp và tempo."}</p>
              <span className="rhythm-note">
                Level 1–6
              </span>
            </div>
          </div>

          <ModePicker mode={tapMode === "graded" ? "scored" : "practice"} change={m => setTapMode(m === "scored" ? "graded" : "practice")} />
          {tapMode === "graded" && <p>Cần đăng nhập và chơi đủ hai vòng để máy chủ xác minh XP.</p>}
          <LevelSelector label="Level" value={tapMode==="graded"?scoredTrack:track} disabled={locked} onChange={tapMode==="graded"?setScoredTrack:selectTrack}
            options={getRhythmCurriculum().map(item => ({
              value: item.track,
              label: trackName(item.track),
              accessibleLabel: `${trackName(item.track)} — ${TRACK_LABELS[item.track]}`,
              description: TRACK_LABELS[item.track],
              disabled: getTapSections(item.track).length === 0,
            }))} />
          {tapMode === "graded" ? (
            <p>{meterKey(scoredTapConfiguration(scoredTrack).meter)} · {scoredTapConfiguration(scoredTrack).pulseBpm} BPM · 2 ô nhịp · 2 vòng · count-in 2 ô</p>
          ) : <>
          <div className="settings-fields">
            <SettingsChoice label="Nội dung luyện" value={focus} disabled={locked} onChange={setFocus}
              options={focuses.map(value => ({ value, label: tapFocusLabel(track, value) }))} />
            <SettingsChoice label="Nhịp" value={selectedMeter} disabled={locked} onChange={selectMeter}
              options={tapMeters.map(item => ({ value: meterKey(item), label: meterKey(item) }))} />
            <SettingsChoice label="Độ dài" value={bars} disabled={locked} onChange={setBars}
              options={[1, 2, 4].map(value => ({ value: value as 1 | 2 | 4, label: `${value} ô nhịp` }))} />
          </div>

          <section
            className="rhythm-tempo-control"
            aria-labelledby="tempo-heading"
          >
            <div className="rhythm-tempo-heading">
              <div>
                <span className="module-kicker">
                  TEMPO · {band.min}–{band.max} BPM
                </span>
                <h3 id="tempo-heading">Tốc độ theo {pulseName}</h3>
                <p>
                  {pulseDescription(meter)} · {groupingDescription(meter)}
                </p>
              </div>
              <output
                className="rhythm-tempo-value"
                htmlFor="rhythm-tempo-range"
              >
                <strong>{tempo}</strong>
                <span>BPM · {pulseName}/phút</span>
              </output>
            </div>
            <div className="rhythm-tempo-row">
              <button
                type="button"
                className="rhythm-stepper"
                aria-label="Giảm tempo"
                disabled={locked || tempo <= band.min}
                onClick={() => setTempoWithinBand(tempo - 1)}
              >
                −
              </button>
              <input
                id="rhythm-tempo-range"
                aria-label="Tempo (BPM)"
                type="range"
                min={band.min}
                max={band.max}
                step={1}
                value={tempo}
                disabled={locked}
                onChange={event =>
                  setTempoWithinBand(Number(event.target.value))
                }
              />
              <button
                type="button"
                className="rhythm-stepper"
                aria-label="Tăng tempo"
                disabled={locked || tempo >= band.max}
                onClick={() => setTempoWithinBand(tempo + 1)}
              >
                +
              </button>
              <label className="rhythm-bpm-input-label">
                BPM
                <input
                  aria-label="Nhập tempo BPM"
                  type="number"
                  inputMode="numeric"
                  min={band.min}
                  max={band.max}
                  step={1}
                  value={tempoInput}
                  disabled={locked}
                  aria-invalid={!tempoInputValid}
                  onChange={event => changeTempoInput(event.target.value)}
                />
              </label>
            </div>
            <SettingsChoice label="Count-in trong Thiết lập" value={countInBars} disabled={locked || previewing}
              onChange={setCountInBars} options={TAP_COUNT_IN_BARS.map(value => ({ value, label: `${value} ô nhịp` }))} />
            <p className="rhythm-tempo-hint">
              Tempo dùng cùng một giá trị cho ký âm, reference, metronome và bài
              tập.
            </p>
            {!tempoInputValid && (
              <p className="rhythm-error" role="alert">
                Nhập số nguyên từ {band.min} đến {band.max} BPM trước khi mở bài
                hoặc nghe thử.
              </p>
            )}
          </section>

          </>}

          <div className="rhythm-setup-actions">
            {tapMode === "practice" && (
            <button
              type="button"
              className="rhythm-secondary"
              onClick={() => void playPreview()}
              disabled={locked || (!previewing && !tempoInputValid)}
              aria-pressed={previewing}
            >
              <Headphones size={16} />
              {previewing ? "Dừng nghe thử" : "Nghe thử metronome"}
            </button>
            )}
            <StartButton actions={{ scored: tapMode === "graded", start: () => void openExercise(tapMode),
              startDisabled: locked || (tapMode === "practice" && !tempoInputValid) || getTapSections(track).length === 0 }}>Chơi thử</StartButton>
          </div>
          {previewError && (
            <p className="rhythm-error" role="alert">
              {previewError}
            </p>
          )}
          <p className="rhythm-note">
            {track === 1 || track === 2
              ? "Bài chỉ sử dụng trường độ và dấu lặng đã được mở trong vocabulary của cấp độ này."
              : LEARNER_TRACK_NOTES[track]}
          </p>
        </section>

        <section
          className="rhythm-screen rhythm-quiz-screen"
          data-testid="screen-quiz"
          data-screen="quiz"
          aria-label="Rhythm Quiz"
          hidden={screen !== "quiz"}
        >
          <RhythmQuizScreen
            resumeConfiguration={quizResume}
            screen={quizScreen}
            onScreenChange={handleQuizScreenChange}
          />
        </section>

        <section
          className="rhythm-screen rhythm-practice-screen"
          data-testid="screen-practice"
          data-screen="practice"
          aria-labelledby="rhythm-practice-title"
          hidden={screen !== "practice"}
        >
          <ModeStatus mode={view.selectedMode === "graded" ? "scored" : "practice"} preview={!view.exercise || !tapTickets.current.has(view.exercise)} />
          <div className="rhythm-screen-heading">
            <div>
              <span className="module-kicker">MÀN HÌNH 2 · THỰC HÀNH</span>
              <h2 id="rhythm-practice-title">
                {hasExercise ? "Bài tập tiết tấu" : "Đang mở bài tập"}
              </h2>
            </div>
            {hasExercise && (
              <button
                type="button"
                className="training-secondary"
                onClick={() => transitionTo("setup")}
                disabled={locked}
              >
                Về thiết lập
              </button>
            )}
          </div>

          {view.phase === "preparing" && (
            <div className="rhythm-loading" role="status">
              Đang tạo bài và mở ký âm…
            </div>
          )}
          {view.error && view.phase === "ready" && <p role="alert">{view.error}</p>}
          {view.error && view.phase !== "ready" && (
            <div className="rhythm-error-card" role="alert">
              <strong>
                {view.phase === "aborted"
                  ? "Bài chưa được chấm"
                  : "Chưa thể mở bài"}
              </strong>
              <p>{view.error}</p>
              <button
                className="rhythm-secondary"
                type="button"
                disabled={locked}
                onClick={() => void reopenExercise()}
              >
                {hasExercise ? "Mở bài mới" : "Thử mở lại"}
              </button>
            </div>
          )}
          {!hasExercise && view.phase !== "preparing" && !view.error && (
            <div className="rhythm-intro">
              <Headphones size={22} />
              <h3>Chuẩn bị trước khi chạm</h3>
              <p>
                Chọn Chơi thử để luyện không ghi điểm, hoặc Chấm điểm để thực
                hiện một lượt được chấm theo chính sách hiện hành.
              </p>
            </div>
          )}

          {view.exercise && (
            <section
              className="rhythm-workspace-shell"
              aria-label="Bài tập Tap Rhythm"
              data-exercise-id={view.exercise.id}
              data-track={view.exercise.track}
              data-section={view.exercise.section}
              data-testid="rhythm-workspace"
              data-count-in-bars={view.configuration?.countInBars ?? DEFAULT_TAP_COUNT_IN_BARS}
            >
              <section
                className="rhythm-practice-zone rhythm-info-zone"
                aria-labelledby="rhythm-info-zone-title"
              >
                <h3 id="rhythm-info-zone-title" className="rhythm-zone-title">
                  Thông tin bài luyện
                </h3>
                <ExerciseMetadata view={view} />
                <span className="rhythm-mode-badge" aria-disabled="true">
                  Chế độ:{" "}
                  {view.selectedMode === "practice" ? "Chơi thử" : "Chấm điểm"}
                </span>
                {view.previousCompletedResult && (
                  <details
                    className="rhythm-previous-result"
                    data-testid="rhythm-previous-result"
                  >
                    <summary>
                      Bài vừa hoàn thành · Accuracy Vòng 1{" "}
                      {view.previousCompletedResult.result.rounds?.[0]?.status === "played"
                        ? `${view.previousCompletedResult.result.rounds[0].accuracyPercent ?? "Không khả dụng"}%`
                        : view.previousCompletedResult.result.rounds?.[0]?.status === "skipped"
                          ? "Đã bỏ qua"
                          : "Chưa chơi"}
                      {" · Accuracy Vòng 2 "}
                      {view.previousCompletedResult.result.rounds?.[1]?.status === "played"
                        ? `${view.previousCompletedResult.result.rounds[1].accuracyPercent ?? "Không khả dụng"}%`
                        : view.previousCompletedResult.result.rounds?.[1]?.status === "skipped"
                          ? "Đã bỏ qua"
                          : "Chưa chơi"}
                      {" · Điểm tham khảo "}
                      {view.previousCompletedResult.result.scoreOutOfTen == null
                        ? "Chưa có"
                        : `${view.previousCompletedResult.result.scoreOutOfTen}/10`}
                    </summary>
                    <p>
                      Điểm trung bình chỉ tính các vòng đã chơi; vòng chưa có lượt
                      chạm được ghi là “Chưa chơi”.
                    </p>
                  </details>
                )}
              </section>

              <section
                className="rhythm-practice-zone rhythm-metronome-zone"
                aria-labelledby="rhythm-metronome-zone-title"
              >
                <h3 id="rhythm-metronome-zone-title" className="rhythm-zone-title">
                  2 · METRONOME
                </h3>
                <div className="rhythm-metronome-layout" data-testid="rhythm-metronome-layout">
                <section
                  className="rhythm-metronome-volume"
                  aria-labelledby="practice-volume-heading"
                  data-testid="rhythm-metronome-volume-column"
                >
                  <h4 id="practice-volume-heading">Âm lượng</h4>
                  <label className="rhythm-volume-control rhythm-volume-vertical">
                    <div className="rhythm-volume-summary">
                      <Volume2 size={22} aria-hidden="true" />
                      <output aria-label="Âm lượng hiện tại">
                        <strong>{Math.round(metronomeVolume * 100)}</strong>
                        <span>%</span>
                      </output>
                    </div>
                    <input
                      type="range"
                      aria-label="Âm lượng metronome"
                      aria-orientation="vertical"
                      min="0"
                      max="1"
                      step="0.01"
                      value={metronomeVolume}
                      onChange={event => {
                        const next = Number(event.target.value);
                        setMetronomeVolume(next);
                        controller.setMetronomeVolume(next);
                      }}
                    />
                  </label>
                </section>
                  <section
                    className="rhythm-tempo-control rhythm-practice-tempo rhythm-metronome-tempo"
                    aria-labelledby="practice-tempo-heading"
                    data-testid="rhythm-metronome-tempo-column"
                  >
                  <div className="rhythm-tempo-heading">
                    <h4 id="practice-tempo-heading">Tempo</h4>
                    <output
                      className="rhythm-tempo-value"
                      aria-label="Tempo hiện tại"
                    >
                      <strong>{view.exercise.pattern.tempo.pulseBpm}</strong>
                      <span>BPM</span>
                    </output>
                  </div>
                  {!controller.scoredConfigurationLocked && <div className="rhythm-tempo-row">
                    <button
                      type="button"
                      className="rhythm-stepper"
                      aria-label="Giảm BPM trong Practice"
                      disabled={
                        !canEditPracticeBpm ||
                        view.exercise.pattern.tempo.pulseBpm <= 30
                      }
                      onClick={() =>
                        void applyPracticeBpm(
                          view.exercise!.pattern.tempo.pulseBpm - 1
                        )
                      }
                    >
                      −
                    </button>
                    <input
                      type="range"
                      aria-label="Tempo Practice (BPM)"
                      min="30"
                      max="300"
                      step="1"
                      value={view.exercise.pattern.tempo.pulseBpm}
                      disabled={!canEditPracticeBpm}
                      aria-orientation="vertical"
                      onChange={event =>
                        void applyPracticeBpm(Number(event.target.value))
                      }
                    />
                    <button
                      type="button"
                      className="rhythm-stepper"
                      aria-label="Tăng BPM trong Practice"
                      disabled={
                        !canEditPracticeBpm ||
                        view.exercise.pattern.tempo.pulseBpm >= 300
                      }
                      onClick={() =>
                        void applyPracticeBpm(
                          view.exercise!.pattern.tempo.pulseBpm + 1
                        )
                      }
                    >
                      +
                    </button>
                    <label className="rhythm-bpm-input-label">
                      Nhập BPM
                      <input
                        aria-label="BPM trong Practice"
                        type="number"
                        inputMode="numeric"
                        min="30"
                        max="300"
                        step="1"
                        value={practiceTempoInput}
                        disabled={!canEditPracticeBpm}
                        aria-invalid={!practiceTempoInputValid}
                        onChange={event =>
                          changePracticeBpmInput(event.target.value)
                        }
                      />
                    </label>
                  </div>}
                  {!controller.scoredConfigurationLocked && !practiceTempoInputValid && (
                    <p className="rhythm-error" role="alert">
                      BPM trong Practice phải là số nguyên từ 30 đến 300. Giá trị
                      không hợp lệ sẽ không được tự điều chỉnh.
                    </p>
                  )}
                </section>
                <div className="rhythm-metronome-center" data-testid="rhythm-metronome-center-column">
                {controller.scoredConfigurationLocked ? <p>Count-in · {activeCountInBars} ô nhịp</p> : <CountInControl
                  value={view.configuration?.countInBars ?? DEFAULT_TAP_COUNT_IN_BARS}
                  disabled={!controller.canAdjustCountIn || locked || bpmRetiming}
                  label="Count-in trong Practice"
                  title="Count-in"
                  onChange={value => {
                    if (controller.setCountInBars(value)) setCountInBars(value);
                  }}
                />}
                <div
                  className={`rhythm-status phase-${view.phase}`}
                  role="status"
                  aria-live="polite"
                  data-testid="rhythm-status"
                  data-phase={view.phase}
                >
                  {PHASE_COPY[view.phase] ?? "Đang chuẩn bị bài luyện…"}
                  {view.practice && <span> · Lượt này không ghi thêm điểm</span>}
                </div>
                {active && (
                  <p
                    className="rhythm-current-round-status"
                    role="status"
                    aria-live="polite"
                    data-testid="rhythm-current-round-status"
                  >
                    {view.currentRound !== null
                      ? `Đang ở vòng ${view.currentRound}/2.`
                      : view.phase === "count-in" || view.phase === "starting"
                        ? `Đang đếm trước ${view.configuration?.countInBars ?? DEFAULT_TAP_COUNT_IN_BARS} ô nhịp; chưa tính vòng.`
                        : "Đang tổng kết kết quả."}
                    {view.skippedRounds.length > 0 &&
                      ` Đã bỏ qua vòng ${view.skippedRounds.join(", ")} theo lựa chọn; không trừ điểm.`}
                  </p>
                )}
                <VisualMetronome
                  meter={view.exercise.pattern.meter}
                  pulseBpm={view.exercise.pattern.tempo.pulseBpm}
                  countInBars={
                    view.phase === "reference"
                      ? 1
                      : active
                        ? view.configuration?.countInBars ?? DEFAULT_TAP_COUNT_IN_BARS
                        : 0
                  }
                  readPlayback={() => controller.getAudioPlayback()}
                />
                {!controller.scoredConfigurationLocked && <button
                  type="button"
                  className="rhythm-primary rhythm-metronome-preview-button"
                  data-testid="practice-metronome-preview"
                  aria-pressed={previewing}
                  disabled={
                    (locked && !previewing) ||
                    (!previewing && !practiceTempoInputValid)
                  }
                  onClick={() => void playPreview()}
                >
                  <Headphones size={18} />
                  {previewing ? "Dừng metronome" : "Nghe metronome"}
                </button>}
                {previewError && (
                  <p className="rhythm-error rhythm-preview-error" role="alert">
                    {previewError}
                  </p>
                )}
                </div>
                </div>
              </section>

              <section
                className="rhythm-practice-zone rhythm-staff-tap-zone"
                aria-labelledby="rhythm-staff-tap-zone-title"
              >
                <h3 id="rhythm-staff-tap-zone-title" className="rhythm-zone-title">
                  3 · STAFF AND TAP
                </h3>
                {active ? (
                  <TapResultNotation
                    exercise={view.exercise}
                    result={null}
                    liveRounds={view.roundResults}
                    currentRound={view.currentRound}
                    tapGroups={tapGroups}
                    isLive
                  />
                ) : (
                  <RhythmNotation
                    pattern={view.exercise.pattern}
                    tapGroups={tapGroups}
                    onReady={setNotationReady}
                  />
                )}
                <div
                  ref={tapRef}
                  role="button"
                  tabIndex={0}
                  aria-label="Vùng chạm tiết tấu — chạm hoặc ấn Space"
                  aria-disabled={
                    !["count-in", "collecting", "draining"].includes(view.phase)
                  }
                  aria-describedby="rhythm-tap-help"
                  className={`rhythm-tap-surface ${["collecting", "draining"].includes(view.phase) ? "is-active" : ""} ${tapFlash ? "is-tapped" : ""}`}
                  data-testid="rhythm-tap-surface"
                  onPointerDown={event => {
                    if (event.isPrimary && event.button === 0) controller.acknowledgeTap();
                  }}
                  onKeyDown={event => {
                    if (event.code === "Space" || event.key === " ") {
                      event.preventDefault();
                      if (!event.repeat) controller.acknowledgeTap();
                    }
                  }}
                >
                  <Waves size={35} aria-hidden="true" />
                  <strong>{tapFlash ? "Vừa chạm" : "Chạm ở đây"}</strong>
                  <span>Hoặc ấn Space khi vùng chạm được chọn</span>
                  <small>
                    {view.tapVisualSequence > 0
                      ? `Tín hiệu chạm hiển thị: ${view.tapVisualSequence} · chấm sau khi hoàn tất`
                      : "Chạm một lần ở đầu mỗi nốt · không cần giữ"}
                  </small>
                </div>
                <p id="rhythm-tap-help" className="rhythm-tap-help">
                  Chạm vào vùng Tap đúng thời điểm bắt đầu của mỗi nốt nhạc.
                </p>
              </section>
              <section
                className="rhythm-practice-zone rhythm-controls-zone"
                aria-labelledby="rhythm-controls-zone-title"
              >
                <h3 id="rhythm-controls-zone-title" className="rhythm-zone-title">
                  4 · EXERCISE CONTROLS
                </h3>
                {showOfficialSessionScore && cumulativeTotalScore !== null && (
                  <SessionScore score={cumulativeTotalScore} />
                )}
                <div className="rhythm-controls">
                  <button
                    type="button"
                    className="rhythm-primary"
                    onClick={() => void start()}
                    disabled={!canStart || locked}
                  >
                    <Play size={16} /> Bắt đầu
                  </button>
                  <button
                    type="button"
                    className="rhythm-secondary"
                    onClick={() => void controller.reference()}
                    disabled={!controller.canReference || locked}
                  >
                    <Headphones size={16} />
                    {view.referenceUsed
                      ? "Đã nghe mẫu (1/1)"
                      : "Nghe mẫu (1 lần)"}
                  </button>
                  <button
                    type="button"
                    className="rhythm-tertiary"
                    ref={skipTriggerRef}
                    onClick={requestSkip}
                    disabled={!controller.canSkipCurrentExercise || skipInFlight}
                  >
                    {skipInFlight ? "Đang bỏ qua…" : "Bỏ qua bài"}
                  </button>
                  {active && view.currentRound !== null && (
                    <button
                      type="button"
                      className="rhythm-tertiary rhythm-round-skip"
                      data-testid="rhythm-skip-current-round"
                      aria-label={`Bỏ qua vòng ${view.currentRound}; không trừ điểm`}
                      onClick={() => controller.skipCurrentRound()}
                      disabled={
                        !controller.canSkipCurrentRound ||
                        view.skippedRounds.includes(view.currentRound)
                      }
                    >
                      {view.skippedRounds.includes(view.currentRound)
                        ? `Đã bỏ qua vòng ${view.currentRound}`
                        : `Bỏ qua vòng ${view.currentRound} — không trừ điểm`}
                    </button>
                  )}
                  {active && (
                    <button
                      type="button"
                      className="rhythm-secondary"
                      onClick={() => controller.stop()}
                    >
                      <Square size={14} /> Dừng — không chấm
                    </button>
                  )}
                </div>
                {view.phase === "empty" && (
                  <div className="rhythm-error-card" role="status">
                    <strong>Không có onset cần chạm</strong>
                    <p>
                      Timing Accuracy không áp dụng. Bài này không tạo câu trả lời
                      hoặc điểm.
                    </p>
                    <button
                      className="rhythm-secondary"
                      type="button"
                      onClick={() => void nextExercise()}
                      disabled={locked}
                    >
                      Mở bài khác
                    </button>
                  </div>
                )}
                {practiceReturnReceipt && (
                  <div className="rhythm-receipt-return" role="note">
                    <button
                      type="button"
                      className="rhythm-tertiary"
                      onClick={() =>
                        showReceipt(
                          view.replayOnly && view.gradedResult ? "graded" : "latest"
                        )
                      }
                    >
                      {view.replayOnly && view.gradedResult
                        ? "Xem kết quả chấm"
                        : "Xem kết quả"}
                    </button>
                    {view.gradedResult &&
                      view.gradedResult !== practiceReturnReceipt && (
                        <button
                          type="button"
                          className="rhythm-tertiary"
                          onClick={() => showReceipt("graded")}
                        >
                          Xem kết quả chấm
                        </button>
                      )}
                  </div>
                )}
              </section>

            </section>
          )}
          {skipDialogOpen && (
            <div className="rhythm-skip-dialog-backdrop">
              <div
                className="rhythm-skip-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="rhythm-skip-dialog-title"
                aria-describedby="rhythm-skip-dialog-copy"
                onKeyDown={event => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    cancelSkipDialog();
                  } else if (event.key === "Tab") {
                    if (
                      event.shiftKey &&
                      document.activeElement === skipCancelRef.current
                    ) {
                      event.preventDefault();
                      skipConfirmRef.current?.focus();
                    } else if (
                      !event.shiftKey &&
                      document.activeElement === skipConfirmRef.current
                    ) {
                      event.preventDefault();
                      skipCancelRef.current?.focus();
                    }
                  }
                }}
              >
                <h3 id="rhythm-skip-dialog-title">Xác nhận bỏ qua bài</h3>
                <p id="rhythm-skip-dialog-copy">{skipConfirmationCopy}</p>
                <div className="rhythm-skip-dialog-actions">
                  <button
                    ref={skipCancelRef}
                    type="button"
                    className="rhythm-secondary"
                    onClick={cancelSkipDialog}
                  >
                    Hủy
                  </button>
                  <button
                    ref={skipConfirmRef}
                    type="button"
                    className="rhythm-primary"
                    onClick={() => void confirmSkip()}
                  >
                    Xác nhận bỏ qua
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        <section
          className="rhythm-screen rhythm-result-screen"
          data-testid="screen-result"
          data-screen="result"
          aria-labelledby="rhythm-result-screen-title"
          hidden={!showResult}
        >
          {selectedReceipt && view.exercise && (
            <>
              <div className="rhythm-screen-heading">
                <div>
                  <span className="module-kicker">MÀN HÌNH 3 · KẾT QUẢ</span>
                  <h2 id="rhythm-result-screen-title">
                    {selectedReceipt.status === "technical-abort"
                      ? "Lượt chưa được chấm"
                      : "Kết quả lượt gõ nhịp"}
                  </h2>
                  <span className="rhythm-mode-badge" aria-disabled="true">
                    Chế độ:{" "}
                    {view.selectedMode === "practice"
                      ? "Chơi thử"
                      : "Chấm điểm"}
                  </span>
                </div>
              </div>
                {selectedVerification?.pending && <p role="status">Đang xác minh XP Tap Rhythm…</p>}
              {selectedVerification?.error && <p role="alert">{selectedVerification.error} <button type="button"
                onClick={() => void submitTap(selectedReceipt, selectedVerification.submission, null)}>Thử lưu lại</button></p>}
              {selectedReceipt.mode === "practice" ? <XPResultView /> : selectedVerification?.value ? (
                <XPResultView result={selectedVerification.value.result} completed={selectedVerification.value.result.completed}
                  cumulativeXP={selectedVerification.value.cumulativeXP} />
              ) : <XPResultView
                completed={selectedReceipt.status === "completed" && summarizeTapResult(selectedReceipt).roundsPlayed === 2}
                result={scoreSession({
                  level: Number(view.configuration?.track), mode: "scored", verified: false,
                  completed: selectedReceipt.status === "completed" && summarizeTapResult(selectedReceipt).roundsPlayed === 2,
                  rawAccuracy: summarizeTapResult(selectedReceipt).roundsPlayed ? selectedReceipt.accuracyPercent : null,
                })}
              />}
              {showOfficialSessionScore && cumulativeTotalScore !== null && (
                <SessionScore score={cumulativeTotalScore} />
              )}
              <TapResultNotation
                exercise={view.exercise}
                result={selectedReceipt}
                tapGroups={tapGroups}
              />
              <TapResultPanel
                result={selectedReceipt}
                exercise={view.exercise}
                points={
                  selectedReceipt.mode === "graded"
                    ? (view.originalPoints ?? view.points)
                    : view.points
                }
                originalPoints={view.originalPoints}
                onRetry={() => void retry()}
                onContinue={() => void nextExercise()}
                busy={locked || !notationReady}
                retryLabel="Chơi lại"
                continueLabel="Bài tiếp theo"
                practiceLabel="Đây là kết quả luyện tập tham khảo, không được tính vào tổng điểm chính thức."
              />
              {view.gradedResult && selectedReceipt !== view.gradedResult && (
                <button
                  type="button"
                  className="rhythm-secondary"
                  onClick={() => showReceipt("graded")}
                >
                  Xem kết quả chấm
                </button>
              )}
              {view.result &&
                selectedReceipt === view.gradedResult &&
                view.result !== view.gradedResult && (
                  <button
                    type="button"
                    className="rhythm-secondary"
                    onClick={() => showReceipt("latest")}
                  >
                    Xem lượt gần nhất
                  </button>
                )}
              <div className="rhythm-result-navigation">
                <button
                  type="button"
                  className="rhythm-secondary"
                  onClick={returnToPractice}
                >
                  Về bài luyện
                </button>
                <button
                  type="button"
                  className="rhythm-tertiary"
                  onClick={() => transitionTo("setup")}
                >
                  Thiết lập lại
                </button>
                <button
                  type="button"
                  className="rhythm-tertiary"
                  onClick={() => transitionTo("chooser")}
                >
                  Chọn hoạt động
                </button>
              </div>
            </>
          )}
        </section>

    </TrainingModuleFrame>
  );
}

function ExerciseMetadata({ view }: { view: TapUiState }) {
  const exercise = view.exercise;
  if (!exercise) return null;
  return (
    <dl className="rhythm-exercise-facts">
      <div><dt>Level</dt><dd>{trackName(exercise.track)}</dd></div>
      {view.configuration?.focus && <div><dt>Nội dung</dt><dd>{tapFocusLabel(view.configuration.track, view.configuration.focus)}</dd></div>}
      <div><dt>Nhịp</dt><dd>{meterKey(exercise.pattern.meter)}</dd></div>
      <div><dt>Độ dài</dt><dd>{exercise.pattern.measures.length} ô nhịp</dd></div>
      <div><dt>Tempo</dt><dd>{exercise.pattern.tempo.pulseBpm} BPM</dd></div>
      {view.configuration?.countInBars != null && <div><dt>Count-in</dt><dd>{view.configuration.countInBars} ô nhịp</dd></div>}
      <div><dt>Vòng</dt><dd>{view.currentRound == null ? "2 vòng" : `${view.currentRound}/2`}</dd></div>
      <div><dt>Lượt</dt><dd>{view.trialNumber}</dd></div>
    </dl>
  );
}

function SessionScore({ score }: { score: number }) {
  return (
    <div className="rhythm-session-score" aria-label="Điểm tích lũy chính thức">
      <span>Tổng điểm chính thức của lượt</span>
      <strong data-testid="rhythm-total-points">{score}</strong>
      <span>điểm</span>
    </div>
  );
}
