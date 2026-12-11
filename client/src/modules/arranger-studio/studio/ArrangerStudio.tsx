import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import type { Arrangement } from "../arrangement";
import type { StudioSectionType } from "../model";
import type { Voice } from "../sampler";
import { secondsPerTick } from "../schedule";
import { describePlaybackRegister } from "../sff-style";
import { labSoundPack } from "../style-import-lab/sound-pack";
import { compileDocumentSection, describeSections, meterBarTicks, meterLabel, sectionLabels } from "../style-library/document";
import type { PlaybackDocument, PublishedSummary } from "../style-library/model";
import { rangePolicy } from "../style-library/rules";
import type { PinnedStyle, UserCatalogStore } from "../style-library/store";
import { describeError } from "../style-manager/catalog-instance";
import { useLevels } from "../style-manager/use-levels";
import { usePlayer } from "../style-manager/use-player";
import { ChordEditor } from "./ChordEditor";
import { download, renderWav, safeFileBase } from "./exporters";
import { exportMidi } from "./midi-export";
import { PerformancePanel } from "./PerformancePanel";
import {
  emptyPerformance, latencyRangeMs, latencyToTicks, mergeTake, mixerForPart, mixerWithPerformance, notesBefore, PerformanceRecorder, performanceTrack,
  performanceTrackId, shiftNotes, withPerformance, type MidiInputMessage, type PartChoice, type ProjectPerformance,
} from "./performance";
import {
  barsToText, changeMasterGain, changeTrackMix, compileProject, createProject, describePosition, describeTimeline, durationSeconds, effectiveMixer, formatTime, silenceTracks,
  loopRange, newId, performanceInstruments, sectionCapabilities, storedProject, switchStyle, type ChordBar, type CompiledProject, type PublishedChoice, type StudioProject, type StudioSection,
} from "./project";
import { DeviceProjectStore, projectFileName, projectFileText, readProjectFile, storageNotice, type ProjectStore, type ProjectSummary } from "./project-storage";
import { StudioLibrary } from "./StudioLibrary";
import { StudioMixer } from "./StudioMixer";
import { TimelineEditor } from "./TimelineEditor";
import { TransportBar } from "./TransportBar";
import { useMidiInputs } from "./use-midi";
import "./studio.css";

export interface ArrangerStudioProps {
  readonly catalog: UserCatalogStore;
  /** Where projects are kept. Default: this browser on this device. */
  readonly projects?: ProjectStore;
  /** Signed-in person, for the header only. */
  readonly who?: string;
  /** In the main app: where "Trang chủ" leads. Leaving asks first when the project has unsaved changes. */
  readonly homeHref?: string;
}

type StyleState =
  | { readonly status: "none" }
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly document: PlaybackDocument; readonly availability: PinnedStyle["availability"]; readonly categoryName: string; readonly contentHash: string }
  | { readonly status: "blocked"; readonly code: string; readonly message: string; readonly newer?: { readonly revision: number; readonly name: string } };

type Layout = "wide" | "medium" | "narrow";
type Pane = "library" | "harmony" | "timeline" | "mixer";

function useLayout() {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [layout, setLayout] = useState<Layout>("wide");
  useEffect(() => {
    if (!root) return undefined;
    const measure = () => {
      const width = root.getBoundingClientRect().width;
      setLayout(width >= 1180 ? "wide" : width >= 760 ? "medium" : "narrow");
    };
    measure();
    if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [root]);
  return { setRoot, layout };
}

const nowIso = () => new Date().toISOString();
const noTracks: readonly string[] = [];
const keyOf = (project: StudioProject | undefined) => project ? JSON.stringify(storedProject(project)) : "";

/** The MIDI latency adjustment belongs to the device (keyboard, interface, speakers), not to a project. */
const latencyKey = "thaikeyboard.arranger-studio.midi-latency-ms.v1";
function readLatency(): number {
  try {
    const value = Number(window.localStorage.getItem(latencyKey) ?? 0);
    return Number.isInteger(value) && value >= latencyRangeMs[0] && value <= latencyRangeMs[1] ? value : 0;
  } catch {
    return 0;
  }
}

interface ActiveTake {
  readonly recorder: PerformanceRecorder;
  readonly fromTick: number;
  readonly base: ProjectPerformance;
  readonly inputName?: string;
  started: boolean;
}

const exportSuffix: Record<PartChoice, string> = { accompaniment: "", both: "-kem-bieu-dien", performance: "-bieu-dien" };
const exportName: Record<PartChoice, string> = { accompaniment: "nhạc đệm", both: "nhạc đệm kèm phần biểu diễn", performance: "phần biểu diễn" };

export function ArrangerStudio({ catalog, projects: projectStore, who, homeHref }: ArrangerStudioProps) {
  const [projects] = useState<ProjectStore>(() => projectStore ?? new DeviceProjectStore(window.localStorage));
  const { setRoot, layout } = useLayout();
  const [project, setProject] = useState<StudioProject>();
  const [savedKey, setSavedKey] = useState<string>();
  const [styleState, setStyleState] = useState<StyleState>({ status: "none" });
  const [solo, setSolo] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string>();
  const [notice, setNotice] = useState<{ kind: "ok" | "error" | "info"; text: string }>();
  const [busy, setBusy] = useState("");
  const [collapsed, setCollapsed] = useState({ library: false, mixer: false });
  const [drawer, setDrawer] = useState<"library" | "mixer">();
  const [pane, setPane] = useState<Pane>("library");
  const [dialog, setDialog] = useState<"open" | "export">();
  const [list, setList] = useState<ProjectSummary[]>([]);
  const [preview, setPreview] = useState<{ styleId: string; name: string; score: Arrangement }>();
  const source = useRef<"project" | "preview">("project");
  const playing = useRef<Arrangement | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  const { player, snapshot } = usePlayer();
  const busyPlayer = snapshot.phase === "playing" || snapshot.phase === "loading";
  const { levels, clear } = useLevels(player, snapshot.phase === "playing" && source.current === "project");
  const midi = useMidiInputs();
  const [take, setTake] = useState<{ readonly fromTick: number; readonly notes: number }>();
  const recording = useRef<ActiveTake | undefined>(undefined);
  const [latencyMs, setLatencyMs] = useState(readLatency);

  const document = styleState.status === "ready" ? styleState.document : undefined;
  const dirty = !!project && keyOf(project) !== savedKey;

  // ---- loading the pinned revision -------------------------------------------------------------------------------------
  const pinnedId = project ? `${project.style.styleId}@${project.style.revision}` : "";
  // Bumped when a project is opened and when the student comes back to the page: the Admin may have published a newer revision,
  // unpublished the Style or revoked the pinned revision meanwhile, so its availability is asked again.
  const [recheck, setRecheck] = useState(0);
  const loadedId = useRef("");
  useEffect(() => {
    const again = () => { if (globalThis.document.visibilityState !== "hidden") setRecheck(value => value + 1); };
    window.addEventListener("focus", again);
    globalThis.document.addEventListener("visibilitychange", again);
    return () => { window.removeEventListener("focus", again); globalThis.document.removeEventListener("visibilitychange", again); };
  }, []);
  useEffect(() => {
    if (!project) { loadedId.current = ""; setStyleState({ status: "none" }); return undefined; }
    let live = true;
    const { styleId, revision } = project.style;
    // A recheck of the revision already loaded keeps it on screen (and playing) while the server answers.
    const same = loadedId.current === pinnedId;
    if (!same) setStyleState({ status: "loading" });
    catalog.resolvePinned(styleId, revision).then(async pinned => {
      // The server reports the pinned revision's own state. A replaced revision of a Style that has since been unpublished as a
      // whole is still "superseded" there: ask for the published revision to tell the two apart (no newer one → withdrawn).
      let found: PinnedStyle = pinned;
      if (pinned.availability === "superseded") {
        try {
          await catalog.getPublished(styleId);
        } catch (error) {
          if (describeError(error).code === "not-found") found = { ...pinned, availability: "withdrawn" };
        }
      }
      if (!live) return;
      loadedId.current = pinnedId;
      setStyleState(current => same && current.status === "ready"
        ? (current.availability === found.availability ? current : { ...current, availability: found.availability })
        : { status: "ready", document: found.revision.document, availability: found.availability, categoryName: found.revision.categoryName, contentHash: found.revision.contentHash });
    }, async error => {
      loadedId.current = "";
      const { message, code } = describeError(error);
      let newer: { revision: number; name: string } | undefined;
      try {
        const current = await catalog.getPublished(styleId);
        if (current.revision !== revision) newer = { revision: current.revision, name: current.document.meta.name };
      } catch {
        // no published revision left
      }
      if (live) setStyleState({ status: "blocked", code: code ?? "unavailable", message, ...(newer ? { newer } : {}) });
    });
    return () => { live = false; };
    // Only the pinned revision (and a recheck) decides what is loaded; other project edits must not reload the Style.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, pinnedId, recheck]);

  // ---- compile -----------------------------------------------------------------------------------------------------------
  const structureKey = project ? JSON.stringify([project.style, project.harmonyMode, project.globalProgression, project.sections, project.transposeSemitones]) : "";
  const compilation = useMemo((): { compiled?: CompiledProject; error?: string; sectionId?: string; outOfRange?: readonly string[] } => {
    if (!project || !document) return {};
    try {
      const compiled = compileProject(document, project);
      // The Admin's range policy stays in force: a blocked track is left out of playback, the rest of the song still plays.
      const check = describePlaybackRegister(compiled.score, labSoundPack, rangePolicy(document));
      return { compiled, outOfRange: check.blockedTrackIds };
    } catch (error) {
      return { error: (error as Error).message, sectionId: (error as { where?: { sectionId?: string } }).where?.sectionId };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document, structureKey]);
  const compiled = compilation.compiled;
  const score = compiled?.score;
  const timeline = useMemo(() => project && document ? describeTimeline(document.style, project.sections) : [], [project, document]);
  const capabilities = useMemo(() => document ? sectionCapabilities(document.style) : [], [document]);
  const heard = useMemo(() => project && document ? effectiveMixer(document, project, solo) : undefined, [project, document, solo]);
  const outOfRange = compilation.outOfRange ?? noTracks;
  /** What the player and the exports use: the heard mix minus the tracks whose notes leave their sound's range. */
  const played = useMemo(() => heard ? silenceTracks(heard, outOfRange) : undefined, [heard, outOfRange]);
  const loop = useMemo(() => compiled && project ? loopRange(compiled, project.loop) : undefined, [compiled, project]);
  const totalSeconds = score && project ? durationSeconds(score, project.tempoBpm) : undefined;
  // The student's MIDI performance (R09) is added to the compiled accompaniment, never compiled with it: the harmony comes only
  // from the written chords. `score`/`played` stay the accompaniment alone; `fullScore`/`fullPlayed` are what is heard.
  const performance = project?.performance;
  const fullScore = useMemo(() => score && withPerformance(score, performance), [score, performance]);
  const fullPlayed = useMemo(() => played && mixerWithPerformance(played, performance, solo), [played, performance, solo]);

  // ---- player follows the project ------------------------------------------------------------------------------------------
  useEffect(() => { player.setClick({ metronome: !!project?.metronome, countInBars: project?.countInBars ?? 0 }); }, [player, project?.metronome, project?.countInBars]);
  useEffect(() => { if (fullPlayed && source.current === "project") player.setMix(fullPlayed); }, [player, fullPlayed]);
  useEffect(() => { if (project && source.current === "project") player.setTempo(project.tempoBpm); }, [player, project?.tempoBpm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (source.current === "project" && !recording.current) player.setLoop(loop); }, [player, loop]);
  // An edit while the music plays: the new score takes over at the same position, without a count-in.
  useEffect(() => {
    if (source.current !== "project" || !playing.current || recording.current) return;
    if (!fullScore) { player.stop(); playing.current = undefined; return; }
    if (playing.current !== fullScore && (snapshot.phase === "playing" || snapshot.phase === "loading") && project && fullPlayed) {
      playing.current = fullScore;
      player.pause();
      void player.play(fullScore, project.tempoBpm, fullPlayed, loop, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullScore]);
  useEffect(() => {
    if (snapshot.phase === "stopped" && source.current === "preview") setPreview(undefined);
  }, [snapshot.phase]);
  useEffect(() => {
    if (!dirty) return undefined;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);

  // ---- editing -------------------------------------------------------------------------------------------------------------
  const edit = useCallback((change: (current: StudioProject) => StudioProject) => {
    setProject(current => current ? change(current) : current);
  }, []);
  const harmonicEntries = timeline.filter(entry => entry.harmony && entry.available);
  const target = project?.harmonyMode === "section" ? (harmonicEntries.find(entry => entry.section.id === selected) ?? harmonicEntries[0])?.section : undefined;
  const position = compiled && project && source.current === "project" && snapshot.phase !== "stopped"
    ? describePosition(compiled, snapshot.tick, project.transposeSemitones) : undefined;

  function setSections(sections: StudioSection[]) {
    edit(current => ({ ...current, sections, loop: current.loop.mode === "section" && !sections.some(section => section.id === current.loop.sectionId) ? { mode: "off" } : current.loop }));
  }
  function addSection(type: StudioSectionType) {
    const capability = capabilities.find(item => item.type === type);
    const id = newId(type);
    const bars = project?.globalProgression.length ?? 4;
    edit(current => ({ ...current, sections: [...current.sections, { id, type, ...(capability?.flexible ? { bars: Math.max(1, Math.min(64, bars)) } : {}), repeat: 1,
      progression: current.harmonyMode === "section" && capability?.harmony ? current.globalProgression.map(bar => ({ chords: bar.chords.map(chord => ({ ...chord })) })) : [] }] }));
    setSelected(id);
  }
  function setMode(mode: "global" | "section") {
    edit(current => mode === "section"
      // A section with no progression of its own starts from a copy of the global one, so Section Mode plays at once.
      ? { ...current, harmonyMode: mode, sections: current.sections.map(section => section.progression.length || section.type === "intro" ? section : { ...section, progression: current.globalProgression.map(bar => ({ chords: bar.chords.map(chord => ({ ...chord })) })) }) }
      : { ...current, harmonyMode: mode });
  }
  function setBars(bars: ChordBar[]) {
    if (!project) return;
    if (project.harmonyMode === "global") edit(current => ({ ...current, globalProgression: bars }));
    else if (target) edit(current => ({ ...current, sections: current.sections.map(section => section.id === target.id ? { ...section, progression: bars } : section) }));
  }

  // ---- transport -------------------------------------------------------------------------------------------------------------
  function play() {
    if (!fullScore || !project || !fullPlayed || recording.current) return;
    if (source.current === "preview") {
      player.stop();
      setPreview(undefined);
    }
    source.current = "project";
    playing.current = fullScore;
    void player.play(fullScore, project.tempoBpm, fullPlayed, loop);
  }
  function pause() {
    if (recording.current) finishTake(player.currentTick);
    player.pause();
  }
  function stop() {
    if (recording.current) finishTake(player.currentTick);
    player.stop();
    playing.current = undefined;
    source.current = "project";
    setPreview(undefined);
  }
  function seek(fraction: number) {
    if (!score || source.current !== "project") return;
    if (recording.current) pause();
    player.seek(Math.floor(fraction * score.durationTicks / (score.beatTicks)) * score.beatTicks);
  }
  function seekSection(id: string) {
    const span = score?.sections.find(item => compiled?.owner.get(item.id) === id);
    if (!span) return;
    if (recording.current) pause();
    player.seek(span.startTick);
  }

  // ---- MIDI performance (R09) -------------------------------------------------------------------------------------------------
  const reason = !project ? "Chọn Style để bắt đầu." : styleState.status === "blocked" ? "Style của dự án không phát được." : !document ? "Đang tải Style…" : compilation.error ? `Chưa phát được — ${compilation.error}` : undefined;
  const recordBlocked = reason ?? (!score ? "Chưa có nhạc đệm để ghi cùng." : undefined);
  /** Starts recording from the current position (after the count-in when it is on). Loop is off while recording. */
  function startTake() {
    if (!score || !project || !played || recordBlocked || recording.current || midi.status !== "ready" || !midi.inputId) return;
    if (source.current === "preview") {
      player.stop();
      setPreview(undefined);
    }
    source.current = "project";
    player.pause();
    const fromTick = player.currentTick >= score.durationTicks ? 0 : player.currentTick;
    if (fromTick !== player.currentTick) player.seek(fromTick);
    const base = project.performance ?? emptyPerformance();
    const offset = latencyToTicks(latencyMs, secondsPerTick(project.tempoBpm));
    recording.current = { recorder: new PerformanceRecorder(stamp => player.tickAtPerformanceTime(stamp), offset), fromTick, base, inputName: midi.inputName, started: false };
    setTake({ fromTick, notes: 0 });
    // What plays while recording: the accompaniment and the notes kept before the punch-in point. The new take is heard live.
    const live = withPerformance(score, base, true, notesBefore(base.notes, fromTick));
    playing.current = live;
    void player.play(live, project.tempoBpm, mixerWithPerformance(played, base, solo), undefined);
  }
  /** Ends the take at `endTick` and puts it into the performance (punch-in from where recording started). */
  function finishTake(endTick: number) {
    const active = recording.current;
    if (!active) return;
    recording.current = undefined;
    releaseMonitors();
    setTake(undefined);
    const notes = active.recorder.finish(endTick);
    if (!notes.length) {
      setNotice({ kind: "info", text: "Không có nốt nào được ghi; phần biểu diễn giữ nguyên." });
      return;
    }
    const recordedAt = nowIso();
    edit(current => {
      const base = current.performance ?? active.base;
      return { ...current, performance: { ...base, notes: mergeTake(base.notes, notes, active.fromTick, Math.max(endTick, active.fromTick + 1)),
        ...(active.inputName ? { inputName: active.inputName } : {}), recordedAt } };
    });
    const bar = score ? Math.floor(active.fromTick / score.barTicks) + 1 : 1;
    setNotice({ kind: "ok", text: `Đã ghi ${notes.length} nốt từ ô ${bar}. Bấm Lưu để giữ phần biểu diễn trong dự án.` });
  }
  function cancelTake() {
    recording.current = undefined;
    releaseMonitors();
    setTake(undefined);
  }
  function toggleRecord() {
    if (recording.current) pause();
    else startTake();
  }
  // The take ends with the music: at the end of the song, or when playback stops for any other reason.
  useEffect(() => {
    const active = recording.current;
    if (!active) return;
    if (snapshot.phase === "playing") active.started = true;
    else if (snapshot.phase === "stopped" || snapshot.phase === "paused") {
      if (active.started && !snapshot.error) finishTake(snapshot.phase === "stopped" && score ? score.durationTicks : player.currentTick);
      else cancelTake();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.phase]);

  // Keys pressed on the MIDI keyboard: recorded while a take runs, and always heard through the performance track when it can sound.
  const monitors = useRef(new Map<number, Voice | undefined>());
  const pedal = useRef({ down: false, held: new Set<number>() });
  function releaseMonitors() {
    for (const voice of monitors.current.values()) player.monitorRelease(voice);
    monitors.current.clear();
    pedal.current = { down: false, held: new Set() };
  }
  const onMidi = useRef<(message: MidiInputMessage) => void>(() => undefined);
  onMidi.current = (message: MidiInputMessage) => {
    const active = recording.current;
    if (active) {
      active.recorder.receive(message);
      setTake(current => current && current.notes !== active.recorder.noteCount ? { ...current, notes: active.recorder.noteCount } : current);
    }
    const [status = 0, key = 0, value = 0] = Array.from(message.data);
    const kind = status & 0xf0;
    if (kind === 0xb0 && key === 64) {
      const down = value >= 64;
      if (!down) for (const held of pedal.current.held) { player.monitorRelease(monitors.current.get(held)); monitors.current.delete(held); }
      pedal.current = { down, held: down ? pedal.current.held : new Set() };
    } else if (kind === 0x90 && value > 0) {
      player.monitorRelease(monitors.current.get(key));
      pedal.current.held.delete(key);
      monitors.current.set(key, player.monitor(performanceTrackId, key, value));
    } else if (kind === 0x80 || kind === 0x90) {
      if (pedal.current.down) pedal.current.held.add(key);
      else { player.monitorRelease(monitors.current.get(key)); monitors.current.delete(key); }
    }
  };
  useEffect(() => {
    midi.listen(message => onMidi.current(message));
    return () => midi.listen(undefined);
  }, [midi.listen]); // eslint-disable-line react-hooks/exhaustive-deps

  function editPerformance(change: (performance: ProjectPerformance) => ProjectPerformance) {
    edit(current => ({ ...current, performance: change(current.performance ?? emptyPerformance()) }));
  }
  function nudge(ms: number) {
    if (!project) return;
    const ticks = Math.round(ms / 1000 / secondsPerTick(project.tempoBpm));
    if (ticks) editPerformance(current => ({ ...current, notes: shiftNotes(current.notes, ticks) }));
  }
  function clearPerformance() {
    if (!window.confirm("Xóa toàn bộ phần biểu diễn MIDI của dự án này? Nhạc đệm và hợp âm không thay đổi.")) return;
    editPerformance(current => ({ ...current, notes: [] }));
    setSolo(current => { if (!current.has(performanceTrackId)) return current; const next = new Set(current); next.delete(performanceTrackId); return next; });
  }
  function changeLatency(ms: number) {
    setLatencyMs(ms);
    try { window.localStorage.setItem(latencyKey, String(ms)); } catch { /* the value still applies to this session */ }
  }

  // ---- library -----------------------------------------------------------------------------------------------------------------
  async function previewStyle(summary: PublishedSummary) {
    try {
      const published = await catalog.getPublished(summary.styleId);
      const section = describeSections(published.document.style).find(item => !item.empty && item.id.startsWith("main"));
      if (!section) throw new Error("Style này chưa có đoạn Main để nghe thử.");
      const playable = compileDocumentSection(published.document, section.id);
      player.stop();
      playing.current = undefined;
      source.current = "preview";
      setPreview({ styleId: summary.styleId, name: summary.name, score: playable.score });
      void player.play(playable.score, playable.score.tempoBpm, playable.mixer, { startTick: 0, endTick: playable.score.durationTicks }, false);
    } catch (error) {
      setNotice({ kind: "error", text: describeError(error).message });
    }
  }
  function stopPreview() {
    player.stop();
    source.current = "project";
    setPreview(undefined);
  }
  async function chooseStyle(summary: PublishedSummary) {
    try {
      const published = await catalog.getPublished(summary.styleId);
      const choice: PublishedChoice = { styleId: published.styleId, revision: published.revision, categoryName: published.categoryName, contentHash: published.contentHash, document: published.document };
      if (!project) {
        setProject(createProject(choice, nowIso()));
        setSavedKey(undefined);
        setSelected(undefined);
        setNotice({ kind: "info", text: `Dự án mới với Style “${published.document.meta.name}”. Nhập hợp âm, sắp đoạn rồi bấm Phát.` });
      } else if (project.style.styleId === published.styleId && project.style.revision === published.revision) {
        setNotice({ kind: "info", text: "Dự án đang dùng đúng bản này của Style." });
      } else {
        const sameMeter = project.style.meter.numerator === published.document.meta.meter.numerator && project.style.meter.denominator === published.document.meta.meter.denominator;
        const question = project.style.styleId === published.styleId
          ? `Chuyển dự án sang bản ${published.revision} của Style “${published.document.meta.name}”? Hòa âm, cấu trúc và mixer được giữ.`
          : `Đổi Style của dự án sang “${published.document.meta.name}”?${sameMeter ? " Hòa âm và cấu trúc được giữ; mixer quay về mix của Style mới." : " Style mới có nhịp khác: hòa âm và cấu trúc sẽ lấy theo Style mới."}`;
        if (!window.confirm(question)) return;
        stop();
        setProject(switchStyle(project, choice, nowIso()));
        setSolo(new Set());
      }
      if (layout !== "wide") { setDrawer(undefined); setPane("harmony"); }
    } catch (error) {
      setNotice({ kind: "error", text: describeError(error).message });
    }
  }
  async function useNewestRevision() {
    if (!project) return;
    try {
      const published = await catalog.getPublished(project.style.styleId);
      stop();
      setProject(switchStyle(project, { styleId: published.styleId, revision: published.revision, categoryName: published.categoryName, contentHash: published.contentHash, document: published.document }, nowIso()));
      setNotice({ kind: "info", text: `Dự án đã chuyển sang bản ${published.revision}. Bấm Lưu để giữ thay đổi.` });
    } catch (error) {
      setNotice({ kind: "error", text: describeError(error).message });
    }
  }

  // ---- projects --------------------------------------------------------------------------------------------------------------
  const confirmLeave = () => !dirty || window.confirm("Dự án hiện tại có thay đổi chưa lưu. Bỏ các thay đổi đó?");
  function save(copy = false) {
    if (!project) return;
    try {
      const at = nowIso();
      const next: StudioProject = copy ? { ...project, id: newId("project"), title: `${project.title} (bản sao)`, createdAt: at, updatedAt: at } : { ...project, updatedAt: at };
      projects.save(next);
      setProject(next);
      setSavedKey(keyOf(next));
      setNotice({ kind: "ok", text: `${copy ? "Đã lưu bản sao" : "Đã lưu"} “${next.title}” trên thiết bị này (chưa lưu lên máy chủ).` });
    } catch (error) {
      setNotice({ kind: "error", text: (error as Error).message });
    }
  }
  function openList() {
    setList(projects.list());
    setDialog("open");
  }
  function openProject(id: string) {
    if (!confirmLeave()) return;
    try {
      const loaded = projects.load(id);
      stop();
      setProject(loaded);
      setRecheck(value => value + 1);
      setSavedKey(keyOf(loaded));
      setSolo(new Set());
      setSelected(undefined);
      setDialog(undefined);
      setNotice({ kind: "info", text: `Đã mở “${loaded.title}”.` });
      if (layout === "narrow") setPane("harmony");
    } catch (error) {
      setNotice({ kind: "error", text: (error as Error).message });
    }
  }
  function removeProject(summary: ProjectSummary) {
    if (!window.confirm(`Xóa dự án “${summary.title}” khỏi thiết bị này? Không thể hoàn tác.`)) return;
    projects.remove(summary.id);
    setList(projects.list());
    if (project?.id === summary.id) setSavedKey(undefined);
  }
  function newProject() {
    if (!confirmLeave()) return;
    stop();
    if (project && document && styleState.status === "ready") {
      const next = createProject({ styleId: project.style.styleId, revision: project.style.revision, categoryName: styleState.categoryName, contentHash: styleState.contentHash, document }, nowIso());
      setProject(next);
    } else setProject(undefined);
    setSavedKey(undefined);
    setSolo(new Set());
    setSelected(undefined);
    setNotice({ kind: "info", text: "Dự án mới (chưa lưu)." });
  }
  async function importFile(file: File) {
    if (!confirmLeave()) return;
    try {
      const loaded = readProjectFile(await file.text(), newId("project"), nowIso());
      stop();
      setProject(loaded);
      setRecheck(value => value + 1);
      setSavedKey(undefined);
      setSolo(new Set());
      setNotice({ kind: "info", text: `Đã mở tệp “${file.name}”. Bấm Lưu để giữ dự án trên thiết bị này.` });
    } catch (error) {
      setNotice({ kind: "error", text: (error as Error).message });
    }
  }

  // ---- exports ---------------------------------------------------------------------------------------------------------------
  /** The score and mixer of one export choice. The accompaniment alone is exactly the R07 export. */
  function partOf(part: PartChoice) {
    return part === "accompaniment" ? { target: score, mixer: played } : { target: fullScore, mixer: fullPlayed && mixerForPart(fullPlayed, part) };
  }
  async function exportWav(part: PartChoice = "accompaniment") {
    const { target, mixer } = partOf(part);
    if (!target || !project || !mixer) return;
    setBusy("Đang xuất WAV…");
    try {
      const { blob, seconds } = await renderWav({ ...target, tempoBpm: project.tempoBpm }, mixer);
      download(blob, `${safeFileBase(project.title)}${exportSuffix[part]}.wav`);
      setNotice({ kind: "ok", text: `Đã xuất WAV ${exportName[part]} (${formatTime(seconds)}, 44.1 kHz, 16-bit stereo).` });
    } catch (error) {
      setNotice({ kind: "error", text: `Không xuất được WAV: ${(error as Error).message}` });
    } finally {
      setBusy("");
      setDialog(undefined);
    }
  }
  function exportMid(part: PartChoice = "accompaniment") {
    const { target, mixer } = partOf(part);
    if (!target || !project || !mixer || !compiled) return;
    const labels = new Map(timeline.map(entry => [entry.section.id, entry.label]));
    const result = exportMidi({ score: { ...target, tempoBpm: project.tempoBpm }, mixer, title: project.title,
      sectionName: id => labels.get(compiled.owner.get(id) ?? id) ?? id });
    download(new Blob([new Uint8Array(result.bytes)], { type: "audio/midi" }), `${safeFileBase(project.title)}${exportSuffix[part]}.mid`);
    const leftOut = part === "performance" ? [] : result.leftOut;
    setNotice({ kind: "ok", text: `Đã xuất MIDI ${exportName[part]}: ${result.tracks - 1} track, ${result.notes} nốt.${leftOut.length ? ` Bỏ qua track đang tắt: ${leftOut.join(", ")}.` : ""}${result.skippedHits.length ? ` Âm không có mã GM: ${result.skippedHits.join(", ")}.` : ""}` });
    setDialog(undefined);
  }
  function exportProjectFile() {
    if (!project) return;
    download(new Blob([projectFileText(project)], { type: "application/json" }), projectFileName(project));
    setNotice({ kind: "ok", text: "Đã xuất tệp dự án (.tkarranger.json). Mở tệp này trên máy khác bằng “Mở tệp”." });
    setDialog(undefined);
  }

  // ---- panels ----------------------------------------------------------------------------------------------------------------
  const libraryPanel = <StudioLibrary catalog={catalog} currentStyleId={project?.style.styleId} previewing={preview && busyPlayer ? preview.styleId : undefined}
    onPreview={summary => void previewStyle(summary)} onStopPreview={stopPreview} onChoose={summary => void chooseStyle(summary)} />;

  const styleBanner = project && <div className="as-style-banner" data-testid="style-banner" data-availability={styleState.status === "ready" ? styleState.availability : styleState.status}>
    <span><b>{project.style.name}</b> · bản {project.style.revision} · {project.style.categoryName} · {meterLabel(project.style.meter)}<small>Style chính thức do Admin xuất bản — dự án chỉ dùng, không sửa Style.</small></span>
    {styleState.status === "loading" && <span className="as-muted">Đang tải Style…</span>}
    {styleState.status === "ready" && styleState.availability === "superseded" && <span className="as-warn" data-testid="style-superseded">Đã có bản mới hơn; dự án vẫn dùng bản {project.style.revision} đã ghim.
      <button type="button" className="as-ghost" onClick={() => void useNewestRevision()}>Dùng bản mới nhất</button></span>}
    {styleState.status === "ready" && styleState.availability === "withdrawn" && <span className="as-warn" data-testid="style-withdrawn">Style đã được gỡ khỏi thư viện; dự án vẫn phát bằng bản {project.style.revision} đã ghim.</span>}
    {styleState.status === "blocked" && <span className="as-error" role="alert" data-testid="style-blocked">{styleState.code === "revoked"
      ? `Bản ${project.style.revision} của Style này đã bị thu hồi và không thể phát.` : styleState.message}
      {styleState.newer ? <button type="button" className="as-ghost" onClick={() => void useNewestRevision()}>Chuyển sang bản {styleState.newer.revision}</button> : " Chọn Style khác trong thư viện; hòa âm và cấu trúc của bạn vẫn được giữ."}</span>}
  </div>;

  const sectionBars = target ? timeline.find(entry => entry.section.id === target.id) : undefined;
  const editingBars = project ? (project.harmonyMode === "global" ? project.globalProgression : target?.progression ?? []) : [];
  const activeBar = position?.progressionBar === undefined || !project ? undefined
    : project.harmonyMode === "global" ? position.progressionBar % Math.max(1, project.globalProgression.length)
      : position.sectionId === target?.id ? position.progressionBar % Math.max(1, editingBars.length) : undefined;
  const harmonyPanel = project && document && <ChordEditor meter={project.style.meter} mode={project.harmonyMode} onMode={setMode}
    targets={harmonicEntries.map(entry => ({ id: entry.section.id, label: `${entry.label} · ${entry.index + 1}` }))} target={target?.id} onTarget={setSelected}
    onCopyGlobal={() => setBars(project.globalProgression.map(bar => ({ chords: bar.chords.map(chord => ({ ...chord })) })))}
    bars={editingBars} onChange={setBars} transpose={project.transposeSemitones} onTranspose={value => edit(current => ({ ...current, transposeSemitones: value }))}
    activeBar={activeBar} activeChord={position?.chord} sectionBars={sectionBars ? sectionBars.bars / sectionBars.section.repeat : undefined}
    hasHarmony={timeline.some(entry => entry.harmony)} />;

  const timelinePanel = project && document && <TimelineEditor entries={timeline} capabilities={capabilities} selected={selected} onSelect={setSelected}
    onChange={setSections} onAdd={addSection} totalBars={timeline.reduce((sum, entry) => sum + entry.bars, 0)} totalSeconds={totalSeconds}
    progress={score && source.current === "project" && snapshot.phase !== "stopped" ? snapshot.tick / score.durationTicks : undefined}
    playingSection={position?.sectionId} onSeekSection={seekSection} />;

  const showPerformanceStrip = !!take || !!performance?.notes.length;
  const stripPerformance = performance ?? emptyPerformance();
  const mixerPanel = project && document && heard ? <StudioMixer
    tracks={showPerformanceStrip ? [...document.style.tracks, performanceTrack(stripPerformance.instrumentId)] : document.style.tracks}
    mixer={showPerformanceStrip ? mixerWithPerformance(heard, stripPerformance, solo) : heard} outOfRange={outOfRange} customized={!!project.mixer} levels={levels}
    onTrack={(trackId, change) => trackId === performanceTrackId
      ? editPerformance(current => ({ ...current, mix: { ...current.mix, ...change } }))
      : edit(current => ({ ...current, mixer: changeTrackMix(document, current, trackId, change) }))}
    onSolo={trackId => setSolo(current => { const next = new Set(current); if (next.has(trackId)) next.delete(trackId); else next.add(trackId); return next; })}
    onMaster={gainDb => edit(current => ({ ...current, mixer: changeMasterGain(document, current, gainDb) }))}
    onReset={() => edit(current => { const { mixer: _dropped, ...rest } = current; return rest; })} onClearClip={clear} />
    : <div className="as-mixer"><div className="as-panel-head"><h2>Mixer</h2></div><p className="as-empty">Chọn Style để thấy các track của Style.</p></div>;

  const performancePanel = project && document && <PerformancePanel midi={midi} performance={performance} barTicks={score?.barTicks ?? meterBarTicks(project.style.meter)}
    instruments={performanceInstruments} recording={!!take} liveNotes={take?.notes ?? 0} blocked={recordBlocked}
    latencyMs={latencyMs} onLatency={changeLatency} onRecord={toggleRecord}
    onInstrument={instrumentId => editPerformance(current => ({ ...current, instrumentId }))} onNudge={nudge} onClear={clearPerformance} />;

  const welcome = <div className="as-welcome" data-testid="studio-welcome">
    <h2>Bắt đầu một bài đệm</h2>
    <ol><li>Chọn một Style trong <b>Thư viện Style</b> (nghe thử bằng ▶).</li><li>Nhập vòng hợp âm theo từng ô.</li><li>Sắp các đoạn Intro, Main, Fill, Outro.</li><li>Bấm <b>Phát</b>, chỉnh Mixer, rồi <b>Lưu</b>.</li></ol>
    <p className="as-hint">{storageNotice}</p>
    <div className="as-row"><button type="button" className="as-ghost" onClick={openList}>Mở dự án đã lưu…</button>
      {layout !== "wide" && <button type="button" className="as-primary" onClick={() => layout === "narrow" ? setPane("library") : setDrawer("library")}>Mở Thư viện Style</button>}</div>
  </div>;

  // When the pinned revision cannot be loaded the editors have no Style to work with; the student's own work is still shown, read-only.
  const keptWork = project && <div className="as-kept" data-testid="kept-work">
    <h2>Bài của bạn (chỉ xem)</h2>
    <p className="as-hint">Nhịp {meterLabel(project.style.meter)} · {project.tempoBpm} BPM · Dịch giọng {project.transposeSemitones > 0 ? "+" : ""}{project.transposeSemitones} ·
      {project.harmonyMode === "global" ? " Vòng chung (Global)" : " Theo đoạn (Section)"}</p>
    {project.harmonyMode === "global"
      ? <p className="as-kept-chords"><b>Vòng hợp âm:</b> <code>{barsToText(project.globalProgression) || "—"}</code></p>
      : null}
    <ol className="as-kept-sections">{project.sections.map((section, index) => <li key={section.id}>
      <b>{sectionLabels[section.type]}</b> · {section.bars !== undefined ? `${section.bars} ô` : "1 ô"}{section.repeat > 1 ? ` ×${section.repeat}` : ""}
      {project.harmonyMode === "section" && section.progression.length > 0 && <> · <code>{barsToText(section.progression)}</code></>}
      <span className="as-sr"> (đoạn {index + 1})</span></li>)}</ol>
    <p className="as-hint">Chọn một Style trong thư viện để tiếp tục: vòng hợp âm được giữ khi nhịp giống nhau.</p>
  </div>;

  const center = !project ? welcome : <>
    {styleBanner}
    {compilation.error && <p className="as-error as-compile" role="alert" data-testid="compile-error">{compilation.error}</p>}
    {compiled?.notes.map(note => <p key={note} className="as-hint as-compile-note">{note}</p>)}
    {document && outOfRange.length > 0 && <p className="as-hint as-compile-note as-range-note" data-testid="range-note" role="status">
      Tạm tắt {[...new Set(outOfRange.map(id => document.style.tracks.find(track => track.id === id)?.label ?? id))].join(", ")}: với các hợp âm này, nốt nhạc vượt âm vực của âm sắc
      và Style chưa cho phép kéo giãn mẫu cho track đó. Phần còn lại vẫn phát bình thường; đổi hợp âm, nốt bass hoặc Dịch giọng để nghe lại track này.</p>}
    {document ? (layout === "narrow"
      ? (pane === "harmony" ? <>{harmonyPanel}{performancePanel}</> : pane === "timeline" ? timelinePanel : null)
      : <>{harmonyPanel}{timelinePanel}{performancePanel}</>)
      : styleState.status === "loading" ? <p className="as-muted">Đang tải Style của dự án…</p>
        : styleState.status === "blocked" ? keptWork : null}
  </>;

  const loopEntry = project?.loop.sectionId ? timeline.find(entry => entry.section.id === project.loop.sectionId) : undefined;
  const selectedEntry = timeline.find(entry => entry.section.id === selected);
  const previewing = preview && busyPlayer && source.current === "preview";

  return <div className={`arranger-studio as-${layout}`} ref={setRoot} data-layout={layout} data-testid="arranger-studio">
    <header className="as-toolbar">
      {homeHref && <Link href={homeHref} className="as-home" data-testid="studio-home" title="Về trang chủ THAIKEYBOARD"
        onClick={event => { if (!confirmLeave()) event.preventDefault(); }}>← Trang chủ</Link>}
      <div className="as-brand"><span className="as-logo" aria-hidden="true">♪</span><span><b>Arranger Studio</b><small>THAIKEYBOARD</small></span></div>
      {project ? <input className="as-title" aria-label="Tên dự án" data-testid="project-title" value={project.title} maxLength={120}
        onChange={event => edit(current => ({ ...current, title: event.target.value }))} /> : <span className="as-title as-muted">Chưa có dự án</span>}
      <span className={`as-save-state${dirty ? " is-dirty" : ""}`} data-testid="save-state" title={storageNotice}>{!project ? "" : dirty ? "● Chưa lưu" : "Đã lưu trên thiết bị này"}</span>
      <nav className="as-actions" aria-label="Dự án">
        <button type="button" data-testid="new-project" onClick={newProject}>Mới</button>
        <button type="button" data-testid="open-project" onClick={openList}>Mở</button>
        <button type="button" className="as-primary" data-testid="save-project" disabled={!project || !document} onClick={() => save()}>Lưu</button>
        <button type="button" data-testid="save-copy" disabled={!project || !document} onClick={() => save(true)}>Lưu bản sao</button>
        <button type="button" data-testid="export-menu" disabled={!project} onClick={() => setDialog("export")}>Xuất…</button>
        <button type="button" data-testid="import-file" onClick={() => fileInput.current?.click()}>Mở tệp</button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden data-testid="import-input" onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file); }} />
        {layout === "medium" && <>
          <button type="button" aria-pressed={drawer === "library"} onClick={() => setDrawer(drawer === "library" ? undefined : "library")}>Thư viện</button>
          <button type="button" aria-pressed={drawer === "mixer"} onClick={() => setDrawer(drawer === "mixer" ? undefined : "mixer")}>Mixer</button>
        </>}
      </nav>
      {who && <span className="as-who">{who}</span>}
    </header>
    {notice && <div className={`as-notice is-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"} data-testid="studio-notice">
      <span>{notice.text}</span><button type="button" className="as-ghost" aria-label="Đóng thông báo" onClick={() => setNotice(undefined)}>✕</button></div>}
    {previewing && <div className="as-notice is-info" role="status" data-testid="preview-status"><span>Đang nghe thử “{preview.name}” (Main, mix của Style).</span>
      <button type="button" className="as-ghost" onClick={stopPreview}>Dừng nghe thử</button></div>}
    {layout === "narrow" && <div className="as-tabs" role="tablist" aria-label="Khu vực">
      {(["library", "harmony", "timeline", "mixer"] as const).map(item => <button key={item} type="button" role="tab" aria-selected={pane === item} data-testid={`tab-${item}`}
        onClick={() => setPane(item)}>{{ library: "Style", harmony: "Hòa âm", timeline: "Cấu trúc", mixer: "Mixer" }[item]}</button>)}
    </div>}
    <div className="as-body" data-collapsed-library={collapsed.library} data-collapsed-mixer={collapsed.mixer}>
      {layout === "wide" && <aside className={`as-side as-left${collapsed.library ? " is-collapsed" : ""}`} aria-label="Thư viện Style">
        <button type="button" className="as-collapse" data-testid="toggle-library" aria-expanded={!collapsed.library} aria-label={collapsed.library ? "Mở cột Thư viện" : "Thu gọn cột Thư viện"}
          onClick={() => setCollapsed(current => ({ ...current, library: !current.library }))}>{collapsed.library ? "Thư viện ›" : "‹"}</button>
        {!collapsed.library && libraryPanel}
      </aside>}
      <main className="as-center" aria-label="Hòa âm và cấu trúc">
        {layout === "narrow" && pane === "library" ? libraryPanel : layout === "narrow" && pane === "mixer" ? mixerPanel : center}
      </main>
      {layout === "wide" && <aside className={`as-side as-right${collapsed.mixer ? " is-collapsed" : ""}`} aria-label="Mixer">
        <button type="button" className="as-collapse" data-testid="toggle-mixer" aria-expanded={!collapsed.mixer} aria-label={collapsed.mixer ? "Mở cột Mixer" : "Thu gọn cột Mixer"}
          onClick={() => setCollapsed(current => ({ ...current, mixer: !current.mixer }))}>{collapsed.mixer ? "‹ Mixer" : "›"}</button>
        {!collapsed.mixer && mixerPanel}
      </aside>}
      {layout === "medium" && drawer && <div className="as-drawer-backdrop" onClick={() => setDrawer(undefined)} aria-hidden="true" />}
      {layout === "medium" && drawer && <aside className={`as-drawer as-drawer-${drawer}`} aria-label={drawer === "library" ? "Thư viện Style" : "Mixer"}>
        <button type="button" className="as-ghost as-drawer-close" aria-label="Đóng" onClick={() => setDrawer(undefined)}>✕</button>
        {drawer === "library" ? libraryPanel : mixerPanel}
      </aside>}
    </div>
    <TransportBar hasProject={!!project} phase={source.current === "project" ? snapshot.phase : "stopped"} countingIn={!!snapshot.countingIn} canPlay={!!score && !reason && !take} reason={take ? "Đang ghi phần biểu diễn." : reason}
      onPlay={play} onPause={pause} onStop={stop}
      loop={project?.loop.mode ?? "off"} loopSectionLabel={loopEntry && project?.loop.mode === "section" ? loopEntry.label : selectedEntry?.label}
      onLoop={mode => edit(current => ({ ...current, loop: mode === "section" ? { mode, ...(selected ? { sectionId: selected } : current.loop.sectionId ? { sectionId: current.loop.sectionId } : {}) } : { mode } }))}
      tempo={project?.tempoBpm ?? 0} onTempo={bpm => edit(current => ({ ...current, tempoBpm: bpm }))}
      metronome={!!project?.metronome} onMetronome={on => edit(current => ({ ...current, metronome: on }))}
      countIn={project?.countInBars ?? 0} onCountIn={bars => edit(current => ({ ...current, countInBars: bars }))}
      section={position ? `${position.sectionLabel}${position.pass > 1 ? ` (lần ${position.pass})` : ""}` : undefined} chord={position?.harmonic ? position.chord : position ? "Trống" : undefined}
      bar={position?.bar} beat={position?.beat}
      seconds={score && project && source.current === "project" ? snapshot.tick * durationSeconds(score, project.tempoBpm) / score.durationTicks : 0} totalSeconds={totalSeconds}
      progress={score && source.current === "project" ? Math.min(1, snapshot.tick / score.durationTicks) : 0} onSeek={seek} />
    {snapshot.error && source.current === "project" && <p className="as-error as-player-error" role="alert" data-testid="player-error">{snapshot.error}</p>}
    {dialog === "open" && <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-open-title" data-testid="open-dialog">
      <div className="as-dialog-card">
        <div className="as-panel-head"><h2 id="as-open-title">Dự án của bạn</h2><button type="button" className="as-ghost" aria-label="Đóng" onClick={() => setDialog(undefined)}>✕</button></div>
        <p className="as-hint">{storageNotice}</p>
        {list.length === 0 ? <p className="as-empty">Chưa có dự án nào trên thiết bị này.</p> : <ul className="as-project-list">
          {list.map(item => <li key={item.id} data-project-id={item.id}>
            <span><b>{item.title}</b><small>{item.styleName} · bản {item.styleRevision} · {new Date(item.updatedAt).toLocaleString("vi-VN")}</small></span>
            <button type="button" className="as-primary" aria-label={`Mở ${item.title}`} onClick={() => openProject(item.id)}>Mở</button>
            <button type="button" className="as-ghost" aria-label={`Xóa ${item.title}`} onClick={() => removeProject(item)}>Xóa</button>
          </li>)}
        </ul>}
      </div>
    </div>}
    {dialog === "export" && project && <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-export-title" data-testid="export-dialog">
      <div className="as-dialog-card">
        <div className="as-panel-head"><h2 id="as-export-title">Xuất</h2><button type="button" className="as-ghost" aria-label="Đóng" onClick={() => setDialog(undefined)}>✕</button></div>
        <p className="as-hint">Xuất <b>nhạc đệm</b> của dự án theo hòa âm, cấu trúc, tempo và mixer hiện tại. Nhạc đệm không chứa phần bạn chơi; phần biểu diễn MIDI có nút xuất riêng bên dưới.</p>
        <div className="as-export-list">
          <button type="button" data-testid="export-wav" disabled={!score || !!busy} onClick={() => void exportWav()}>{busy || "Âm thanh WAV (nhạc đệm)"}</button>
          <button type="button" data-testid="export-midi" disabled={!score} onClick={() => exportMid()}>MIDI (nhạc đệm, .mid)</button>
          {performance?.notes.length ? <>
            <button type="button" data-testid="export-wav-both" disabled={!fullScore || !!busy} onClick={() => void exportWav("both")}>{busy || "WAV nhạc đệm + biểu diễn"}</button>
            <button type="button" data-testid="export-wav-performance" disabled={!fullScore || !!busy} onClick={() => void exportWav("performance")}>{busy || "WAV chỉ phần biểu diễn"}</button>
            <button type="button" data-testid="export-midi-both" disabled={!fullScore} onClick={() => exportMid("both")}>MIDI nhạc đệm + biểu diễn</button>
            <button type="button" data-testid="export-midi-performance" disabled={!fullScore} onClick={() => exportMid("performance")}>MIDI chỉ phần biểu diễn</button>
          </> : null}
          <button type="button" data-testid="export-project" onClick={exportProjectFile}>Tệp dự án (.tkarranger.json)</button>
        </div>
        <p className="as-hint">MP3 và thu âm micro chưa có trong phiên bản này.</p>
        {!score && <p className="as-error">Cần sửa lỗi hòa âm hoặc cấu trúc trước khi xuất âm thanh.</p>}
      </div>
    </div>}
  </div>;
}
