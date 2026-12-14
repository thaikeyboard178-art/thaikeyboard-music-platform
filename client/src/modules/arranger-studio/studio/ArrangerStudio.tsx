import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { resolveVariant } from "../ai-style/apply";
import type { Creativity } from "../ai-style/proposal";
import { generateVariant } from "../ai-style/variant";
import type { Arrangement } from "../arrangement";
import type { MixerSettings, StudioSectionType } from "../model";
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
import {
  audioTrack, audioTrackId, maxTakeSeconds, mixerOnlyTake, mixerWithTake, neutralTakeMix, peakOf, takeBlocked, takeEndTick, takeLatencyRangeMs, withTakeTrack,
  type ProjectAudioTake,
} from "./audio-take";
import { AiStylePanel, type Candidate } from "./AiStylePanel";
import { AudioTakePanel } from "./AudioTakePanel";
import { AudioCapture, trimCapture } from "./capture";
import { ChordEditor } from "./ChordEditor";
import { download, renderMp3, renderWav, safeFileBase, type ExportClip } from "./exporters";
import { mp3Credit, mp3CreditLink, mp3Kbps } from "./mp3";
import { exportMidi } from "./midi-export";
import { PerformancePanel } from "./PerformancePanel";
import {
  emptyPerformance, latencyRangeMs, latencyToTicks, mergeTake, mixerForPart, mixerWithPerformance, notesBefore, PerformanceRecorder, performanceTrack,
  performanceTrackId, shiftNotes, withPerformance, type MidiInputMessage, type PartChoice, type ProjectPerformance,
} from "./performance";
import {
  barsToText, changeMasterGain, changeTrackMix, compileProject, createProject, applyStart, isStartOf, describePosition, describeTimeline, durationSeconds, effectiveMixer, formatTime, silenceTracks,
  loopRange, newId, performanceInstruments, sectionCapabilities, storedProject, switchStyle, type ChordBar, type CompiledProject, type PublishedChoice, type StudioProject, type StudioSection,
} from "./project";
import { DeviceProjectStore, projectFileName, projectFileText, readProjectFile, storageNotice, type ProjectStore, type ProjectSummary } from "./project-storage";
import { StudioLibrary } from "./StudioLibrary";
import { collectTakes, DeviceTakeStore, MemoryTakeStore, type TakeStore } from "./take-storage";
import { StudioMixer } from "./StudioMixer";
import { heardSymbol } from "./project";
import { instrumentLabels } from "../style-import-lab/sound-pack";
import { TimelineEditor } from "./TimelineEditor";
import { TransportBar, type RecordButton } from "./TransportBar";
import { MenuBar, type Menu } from "./MenuBar";
import { TooltipLayer } from "../ui/Tooltip";
import { useAudioInput } from "./use-audio-input";
import { EditorPane, ModeSwitch, SectionPads, ThemeButton, useUiPrefs, WorkTabs, type WorkTab } from "./workstation";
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
type Pane = "library" | "harmony" | "timeline" | "mixer" | "editor";

function useLayout() {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [layout, setLayout] = useState<Layout>("wide");
  useEffect(() => {
    if (!root) return undefined;
    // The transport's real height drives the space kept free below the workstation: it can never cover the content, whatever its groups wrap to.
    const transport = root.querySelector<HTMLElement>(".as-transport");
    const fit = () => { if (transport) root.style.setProperty("--as-transport-h", `${Math.ceil(transport.getBoundingClientRect().height)}px`); };
    const watcher = transport && typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : undefined;
    if (transport) { watcher?.observe(transport); fit(); }
    const measure = () => {
      const box = root.getBoundingClientRect();
      const width = box.width;
      // Whatever the host shows above the Studio (a dev banner, a site header) is taken off the workstation's height so the page itself never scrolls.
      root.style.setProperty("--as-top", `${Math.max(0, Math.round(box.top + window.scrollY))}px`);
      setLayout(width >= 1180 ? "wide" : width >= 760 ? "medium" : "narrow");
    };
    measure();
    if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", measure); return () => { window.removeEventListener("resize", measure); watcher?.disconnect(); }; }
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => { observer.disconnect(); watcher?.disconnect(); };
  }, [root]);
  return { setRoot, layout };
}

const nowIso = () => new Date().toISOString();
const noTracks: readonly string[] = [];
const keyOf = (project: StudioProject | undefined) => project ? JSON.stringify(storedProject(project)) : "";

/** The MIDI latency adjustment belongs to the device (keyboard, interface, speakers), not to a project. */
const latencyKey = "thaikeyboard.arranger-studio.midi-latency-ms.v1";
/** The same for the microphone / audio interface (R10): a correction on top of the latency the browser reports. */
const audioLatencyKey = "thaikeyboard.arranger-studio.audio-latency-ms.v1";
function readStoredMs(key: string, range: readonly [number, number]): number {
  try {
    const value = Number(window.localStorage.getItem(key) ?? 0);
    return Number.isInteger(value) && value >= range[0] && value <= range[1] ? value : 0;
  } catch {
    return 0;
  }
}
const readLatency = () => readStoredMs(latencyKey, latencyRangeMs);

interface ActiveTake {
  readonly recorder: PerformanceRecorder;
  readonly fromTick: number;
  readonly base: ProjectPerformance;
  readonly inputName?: string;
  started: boolean;
}

interface ActiveAudioTake {
  readonly capture: AudioCapture;
  readonly fromTick: number;
  readonly tempoBpm: number;
  readonly manualMs: number;
  readonly deviceLabel: string;
  started: boolean;
  ending: boolean;
  timing?: { readonly anchor: number; readonly secondsPerTick: number; readonly fromTick: number };
  compensationSeconds: number;
}

/** The take's samples on this device: loaded, or missing (another browser, cleared site data). */
type TakeAudio = { readonly id: string; readonly samples: Float32Array; readonly sampleRate: number; readonly buffer?: AudioBuffer } | { readonly id: string; readonly missing: true };
function bufferOf(samples: Float32Array, sampleRate: number): AudioBuffer | undefined {
  if (typeof AudioBuffer !== "function" || !samples.length) return undefined;
  const buffer = new AudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate });
  buffer.getChannelData(0).set(samples);
  return buffer;
}

/** WAV exports: the three of R09 plus, with an audio take (R10), everything heard and the take alone. */
type WavPart = PartChoice | "all" | "take";
const exportSuffix: Record<WavPart, string> = { accompaniment: "", both: "-kem-bieu-dien", performance: "-bieu-dien", all: "-toan-bo", take: "-ban-thu" };
/** R11: the audio format of every audio export in the dialog; WAV stays the default, as in R07. */
type AudioFormat = "wav" | "mp3";
const formatLabel: Record<AudioFormat, string> = { wav: "WAV", mp3: "MP3" };
const exportName: Record<WavPart, string> = { accompaniment: "nhạc đệm", both: "nhạc đệm kèm phần biểu diễn", performance: "phần biểu diễn", all: "toàn bộ (như đang nghe)", take: "bản thu" };

export function ArrangerStudio({ catalog, projects: projectStore, who, homeHref }: ArrangerStudioProps) {
  const [projects] = useState<ProjectStore>(() => projectStore ?? new DeviceProjectStore(window.localStorage));
  const { setRoot, layout } = useLayout();
  const ui = useUiPrefs(layout === "narrow");
  const [workTab, setWorkTab] = useState<WorkTab>("song");
  const [leftTab, setLeftTab] = useState<"styles" | "projects">("styles");
  const [project, setProject] = useState<StudioProject>();
  const [savedKey, setSavedKey] = useState<string>();
  const [styleState, setStyleState] = useState<StyleState>({ status: "none" });
  const [solo, setSolo] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string>();
  const [notice, setNotice] = useState<{ kind: "ok" | "error" | "info"; text: string }>();
  const [busy, setBusy] = useState("");
  const [audioFormat, setAudioFormat] = useState<AudioFormat>("wav");
  const [collapsed, setCollapsed] = useState({ library: false, mixer: false });
  const [drawer, setDrawer] = useState<"library" | "mixer">();
  const [pane, setPane] = useState<Pane>("library");
  const [dialog, setDialog] = useState<"open" | "export" | "help">();
  const [simpleMixer, setSimpleMixer] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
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
  const audioInput = useAudioInput();
  const [takeStore] = useState<TakeStore>(() => typeof indexedDB !== "undefined" ? new DeviceTakeStore() : new MemoryTakeStore());
  const [takeAudio, setTakeAudio] = useState<TakeAudio>();
  const audioRecording = useRef<ActiveAudioTake | undefined>(undefined);
  const [audioRec, setAudioRec] = useState<{ readonly seconds: number; readonly level: number }>();
  const [audioLatencyMs, setAudioLatencyMs] = useState(() => readStoredMs(audioLatencyKey, takeLatencyRangeMs));

  const baseDocument = styleState.status === "ready" ? styleState.document : undefined;
  // R16 · The Style the engine plays: the pinned Style, or its AI variant (the project's, or a candidate being auditioned).
  // The pinned Style and the library are never changed; the variant is rebuilt from the compact proposal.
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLevel, setAiLevel] = useState<Creativity>("medium");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string>();
  const [candidate, setCandidate] = useState<Candidate>();
  const [hearOriginal, setHearOriginal] = useState(false);
  const savedVariant = useMemo(() => baseDocument ? resolveVariant(baseDocument.style, project?.variant) : { status: "none" as const }, [baseDocument, project?.variant]);
  const candidateStyle = useMemo(() => candidate && baseDocument ? resolveVariant(baseDocument.style, candidate.proposal) : undefined, [candidate, baseDocument]);
  const document = useMemo((): PlaybackDocument | undefined => {
    if (!baseDocument) return undefined;
    if (candidate) return hearOriginal || candidateStyle?.status !== "active" ? baseDocument : { ...baseDocument, style: candidateStyle.style };
    return savedVariant.status === "active" ? { ...baseDocument, style: savedVariant.style } : baseDocument;
  }, [baseDocument, candidate, candidateStyle, hearOriginal, savedVariant]);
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
  const structureKey = project ? JSON.stringify([project.style, project.harmonyMode, project.globalProgression, project.sections, project.transposeSemitones, document?.style.id]) : "";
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
  // The audio take (R10) is a clip on its own track. It is heard only at the tempo it was recorded at and when its samples are here.
  // `heardScore`/`heardMixer` are what the player plays; MIDI exports never contain the take.
  const audioTake = project?.audioTake;
  const takeReady = takeAudio && "samples" in takeAudio && takeAudio.id === audioTake?.id ? takeAudio : undefined;
  const tempoNote = project ? takeBlocked(audioTake, project.tempoBpm) : undefined;
  const takePlayable = !!takeReady?.buffer && !tempoNote;
  const heardScore = useMemo(() => fullScore && withTakeTrack(fullScore, takePlayable), [fullScore, takePlayable]);
  const heardMixer = useMemo(() => fullPlayed && mixerWithTake(fullPlayed, audioTake, solo, takePlayable), [fullPlayed, audioTake, solo, takePlayable]);
  const takeTicks = useMemo(() => audioTake && project ? { start: audioTake.startTick, end: takeEndTick(audioTake, secondsPerTick(project.tempoBpm)) } : undefined,
    [audioTake, project?.tempoBpm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    player.setClip(takePlayable && takeReady?.buffer && takeTicks ? { trackId: audioTrackId, buffer: takeReady.buffer, startTick: takeTicks.start, endTick: takeTicks.end } : undefined);
  }, [player, takePlayable, takeReady, takeTicks]);
  // The take's samples come from this browser's storage when the project (or its take) changes.
  useEffect(() => {
    const id = audioTake?.id;
    if (!id) { setTakeAudio(undefined); return undefined; }
    if (takeAudio?.id === id) return undefined;
    let live = true;
    takeStore.get(id).then(found => {
      if (live) setTakeAudio(found ? { id, ...found, buffer: bufferOf(found.samples, found.sampleRate) } : { id, missing: true });
    }, () => { if (live) setTakeAudio({ id, missing: true }); });
    return () => { live = false; };
  }, [audioTake?.id, takeStore]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- player follows the project ------------------------------------------------------------------------------------------
  useEffect(() => { player.setClick({ metronome: !!project?.metronome, countInBars: project?.countInBars ?? 0 }); }, [player, project?.metronome, project?.countInBars]);
  useEffect(() => { if (heardMixer && source.current === "project") player.setMix(heardMixer); }, [player, heardMixer]);
  useEffect(() => { if (project && source.current === "project") player.setTempo(project.tempoBpm); }, [player, project?.tempoBpm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (source.current === "project" && !recording.current && !audioRecording.current) player.setLoop(loop); }, [player, loop]);
  // An edit while the music plays: the new score takes over at the same position, without a count-in.
  useEffect(() => {
    if (source.current !== "project" || !playing.current || recording.current || audioRecording.current) return;
    if (!heardScore) { player.stop(); playing.current = undefined; return; }
    if (playing.current !== heardScore && (snapshot.phase === "playing" || snapshot.phase === "loading") && project && heardMixer) {
      playing.current = heardScore;
      player.pause();
      void player.play(heardScore, project.tempoBpm, heardMixer, loop, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heardScore]);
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
  // The id of a project that was just created and not edited since: only such a project follows the Simple/Studio starting point.
  const freshProject = useRef<string>(undefined);
  const edit = useCallback((change: (current: StudioProject) => StudioProject) => {
    freshProject.current = undefined;
    setProject(current => current ? change(current) : current);
  }, []);
  // A candidate belongs to one project and one pinned Style.
  useEffect(() => { setCandidate(undefined); setHearOriginal(false); setAiError(undefined); }, [project?.id, pinnedId]);
  async function generateCandidate() {
    if (!baseDocument || aiBusy) return;
    setAiBusy(true);
    setAiError(undefined);
    try {
      const made = await generateVariant(baseDocument.style, { level: aiLevel, seed: Math.floor(Math.random() * 0x7fffffff) + 1 });
      setCandidate({ proposal: made.proposal, report: made.report });
      setHearOriginal(false);
    } catch (error) {
      setAiError(`Không tạo được biến thể: ${(error as Error).message}`);
    } finally {
      setAiBusy(false);
    }
  }
  function useCandidate() {
    if (!candidate) return;
    const { proposal } = candidate;
    edit(current => ({ ...current, variant: proposal, updatedAt: nowIso() }));
    setCandidate(undefined);
    setHearOriginal(false);
  }
  function revertVariant() {
    setCandidate(undefined);
    setHearOriginal(false);
    edit(current => { const { variant: _dropped, ...rest } = current; return { ...rest, updatedAt: nowIso() }; });
  }
  const harmonicEntries = timeline.filter(entry => entry.harmony && entry.available);
  const target = project?.harmonyMode === "section" ? (harmonicEntries.find(entry => entry.section.id === selected) ?? harmonicEntries[0])?.section : undefined;
  const position = compiled && project && source.current === "project" && snapshot.phase !== "stopped"
    ? describePosition(compiled, snapshot.tick, project.transposeSemitones) : undefined;

  // The readouts of the transport always say something real: while playing, the sounding position; otherwise where the cursor is (the start, when stopped).
  const shown = compiled && project && !compilation.error
    ? describePosition(compiled, source.current === "project" ? snapshot.tick : 0, project.transposeSemitones) : undefined;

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
    if (!heardScore || !project || !heardMixer || recording.current || audioRecording.current) return;
    if (source.current === "preview") {
      player.stop();
      setPreview(undefined);
    }
    source.current = "project";
    playing.current = heardScore;
    void player.play(heardScore, project.tempoBpm, heardMixer, loop);
  }
  function pause() {
    if (recording.current) finishTake(player.currentTick);
    if (audioRecording.current) void finishAudioTake(false);
    player.pause();
  }
  function stop() {
    if (recording.current) finishTake(player.currentTick);
    if (audioRecording.current) void finishAudioTake(false);
    player.stop();
    playing.current = undefined;
    source.current = "project";
    setPreview(undefined);
  }
  function seek(fraction: number) {
    if (!score || source.current !== "project") return;
    if (recording.current || audioRecording.current) pause();
    player.seek(Math.floor(fraction * score.durationTicks / (score.beatTicks)) * score.beatTicks);
  }
  function seekSection(id: string) {
    const span = score?.sections.find(item => compiled?.owner.get(item.id) === id);
    if (!span) return;
    if (recording.current || audioRecording.current) pause();
    player.seek(span.startTick);
  }

  // ---- MIDI performance (R09) -------------------------------------------------------------------------------------------------
  const reason = !project ? "Chọn Style để bắt đầu." : styleState.status === "blocked" ? "Style của dự án không phát được." : !document ? "Đang tải Style…" : compilation.error ? `Chưa phát được — ${compilation.error}` : undefined;
  const recordBlocked = reason ?? (!score ? "Chưa có nhạc đệm để ghi cùng." : undefined);
  /** Starts recording from the current position (after the count-in when it is on). Loop is off while recording. */
  function startTake() {
    if (!score || !project || !played || recordBlocked || recording.current || audioRecording.current || midi.status !== "ready" || !midi.inputId) return;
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

  // ---- audio take (R10) -----------------------------------------------------------------------------------------------------
  /** Records the microphone / audio interface from the current position, over the accompaniment and the MIDI performance. */
  async function startAudioTake() {
    const stream = audioInput.stream;
    if (!score || !project || !fullScore || !fullPlayed || recordBlocked || recording.current || audioRecording.current || !stream) return;
    if (source.current === "preview") {
      player.stop();
      setPreview(undefined);
    }
    source.current = "project";
    player.pause();
    const fromTick = player.currentTick >= score.durationTicks ? 0 : player.currentTick;
    if (fromTick !== player.currentTick) player.seek(fromTick);
    let capture: AudioCapture;
    try {
      capture = await AudioCapture.start(await player.audioContext(), stream, maxTakeSeconds);
    } catch (error) {
      setNotice({ kind: "error", text: `Không bắt đầu thu được: ${(error as Error).message}` });
      return;
    }
    audioRecording.current = { capture, fromTick, tempoBpm: project.tempoBpm, manualMs: audioLatencyMs, deviceLabel: audioInput.deviceName, started: false, ending: false, compensationSeconds: 0 };
    setAudioRec({ seconds: 0, level: 0 });
    // The take being replaced is not heard while its replacement is recorded.
    playing.current = fullScore;
    void player.play(fullScore, project.tempoBpm, fullPlayed, undefined);
  }
  /** Ends the recording. `atSongEnd`: the music reached the end of the song (the take ends where the song ends). */
  async function finishAudioTake(atSongEnd: boolean) {
    const active = audioRecording.current;
    if (!active || active.ending) return;
    active.ending = true;
    const timing = active.timing;
    const now = player.contextTime() ?? 0;
    const endSeconds = atSongEnd && timing && score ? timing.anchor + (score.durationTicks - timing.fromTick) * timing.secondsPerTick + active.compensationSeconds : now;
    audioRecording.current = undefined;
    setAudioRec(undefined);
    const captured = await active.capture.stop();
    const trimmed = timing ? trimCapture(captured, timing, active.compensationSeconds, endSeconds) : undefined;
    if (!trimmed) {
      setNotice({ kind: "info", text: "Bản thu quá ngắn; không có gì thay đổi." });
      return;
    }
    const id = newId("take");
    try {
      await takeStore.put(id, trimmed.samples, captured.sampleRate);
    } catch (error) {
      setNotice({ kind: "error", text: `Không lưu được bản thu vào trình duyệt: ${(error as Error).message}` });
      return;
    }
    setTakeAudio({ id, samples: trimmed.samples, sampleRate: captured.sampleRate, buffer: bufferOf(trimmed.samples, captured.sampleRate) });
    const compensationMs = Math.round(active.compensationSeconds * 1000);
    edit(current => ({ ...current, audioTake: {
      id, startTick: trimmed.startTick, tempoBpm: active.tempoBpm, sampleRate: captured.sampleRate, frames: trimmed.samples.length,
      mix: current.audioTake?.mix ?? neutralTakeMix, ...(active.deviceLabel ? { deviceLabel: active.deviceLabel.slice(0, 120) } : {}), recordedAt: nowIso(), compensationMs,
    } }));
    const seconds = trimmed.samples.length / captured.sampleRate;
    const silent = peakOf(trimmed.samples) < 0.0005;
    const bar = Math.floor(Math.max(0, trimmed.startTick) / score!.barTicks) + 1;
    setNotice({ kind: silent ? "error" : "ok", text: silent
      ? `Bản thu ${formatTime(seconds)} gần như im lặng: kiểm tra micro, thiết bị thu và mức vào rồi thu lại.`
      : `Đã thu ${formatTime(seconds)} từ ô ${bar} (đã bù trễ ${compensationMs} ms). Bấm Lưu để giữ bản thu trong dự án.` });
  }
  function toggleAudioRecord() {
    if (audioRecording.current) pause();
    else void startAudioTake();
  }
  // The recording ends with the music; while it runs the level and the length are shown, and it stops at the length limit.
  useEffect(() => {
    const active = audioRecording.current;
    if (!active) return;
    if (snapshot.phase === "playing" && !active.started) {
      active.started = true;
      const timing = player.runTiming();
      active.timing = timing && { anchor: timing.anchor, secondsPerTick: timing.secondsPerTick, fromTick: timing.fromTick };
      active.compensationSeconds = player.outputLatencySeconds() + audioInput.inputLatency() + active.manualMs / 1000;
    } else if (snapshot.phase === "stopped" || snapshot.phase === "paused") {
      if (active.started && !snapshot.error) void finishAudioTake(snapshot.phase === "stopped");
      else {
        audioRecording.current = undefined;
        setAudioRec(undefined);
        void active.capture.stop();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.phase]);
  useEffect(() => {
    if (!audioRec) return undefined;
    const meter = window.setInterval(() => {
      const active = audioRecording.current;
      if (!active) return;
      setAudioRec({ seconds: active.capture.seconds, level: active.capture.takePeak() });
      if (active.capture.seconds >= maxTakeSeconds) pause();
    }, 100);
    return () => window.clearInterval(meter);
  }, [!!audioRec]); // eslint-disable-line react-hooks/exhaustive-deps
  // A tempo change would move the music under the recording: the take ends first.
  useEffect(() => { if (audioRecording.current) pause(); }, [project?.tempoBpm]); // eslint-disable-line react-hooks/exhaustive-deps

  function editAudioTake(change: (take: ProjectAudioTake) => ProjectAudioTake) {
    edit(current => current.audioTake ? { ...current, audioTake: change(current.audioTake) } : current);
  }
  function nudgeAudio(ms: number) {
    editAudioTake(take => ({ ...take, startTick: take.startTick + ms / 1000 / secondsPerTick(take.tempoBpm) }));
  }
  function clearAudioTake() {
    if (!window.confirm("Xóa bản thu của dự án này? Nhạc đệm, hợp âm và phần biểu diễn MIDI không thay đổi.")) return;
    edit(current => { const { audioTake: _dropped, ...rest } = current; return rest; });
    setSolo(current => { if (!current.has(audioTrackId)) return current; const next = new Set(current); next.delete(audioTrackId); return next; });
  }
  function changeAudioLatency(ms: number) {
    setAudioLatencyMs(ms);
    try { window.localStorage.setItem(audioLatencyKey, String(ms)); } catch { /* the value still applies to this session */ }
  }
  /** Deletes the stored takes that no saved project uses any more (kept: the take of the project on screen). */
  function tidyTakes(current: StudioProject | undefined) {
    const referenced = projects.list().flatMap(summary => {
      try { return [projects.load(summary.id).audioTake?.id ?? ""]; } catch { return []; }
    }).filter(Boolean);
    void collectTakes(takeStore, referenced, current?.audioTake ? [current.audioTake.id] : []).catch(() => undefined);
  }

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
        { const created = createProject(choice, nowIso(), undefined, ui.mode); freshProject.current = created.id; setProject(created); }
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
      tidyTakes(next);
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
    tidyTakes(project);
    if (project?.id === summary.id) setSavedKey(undefined);
  }
  function newProject() {
    if (!confirmLeave()) return;
    stop();
    if (project && document && styleState.status === "ready") {
      const next = createProject({ styleId: project.style.styleId, revision: project.style.revision, categoryName: styleState.categoryName, contentHash: styleState.contentHash, document }, nowIso(), undefined, ui.mode);
      freshProject.current = next.id;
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
  const takeClip: ExportClip | undefined = takePlayable && takeReady && audioTake && project
    ? { samples: takeReady.samples, sampleRate: takeReady.sampleRate, startSeconds: audioTake.startTick * secondsPerTick(project.tempoBpm) } : undefined;
  function wavPartOf(part: WavPart): { target?: Arrangement; mixer?: MixerSettings; clip?: ExportClip } {
    if (part === "all") return { target: heardScore, mixer: heardMixer, clip: takeClip };
    if (part === "take") return { target: heardScore, mixer: heardMixer && mixerOnlyTake(heardMixer), clip: takeClip };
    return partOf(part);
  }
  async function exportWav(part: WavPart = "accompaniment") {
    const { target, mixer, clip } = wavPartOf(part);
    if (!target || !project || !mixer) return;
    const format = audioFormat;
    const name = formatLabel[format];
    setBusy(`Đang xuất ${name}…`);
    try {
      const song = { ...target, tempoBpm: project.tempoBpm };
      if (format === "mp3") {
        const { blob, seconds, kbps } = await renderMp3(song, mixer, clip, done => setBusy(`Đang mã hóa MP3… ${Math.round(done * 100)}%`));
        download(blob, `${safeFileBase(project.title)}${exportSuffix[part]}.mp3`);
        setNotice({ kind: "ok", text: `Đã xuất MP3 ${exportName[part]} (${formatTime(seconds)}, 44.1 kHz, ${kbps} kbps stereo, ${(blob.size / 1048576).toFixed(1)} MB).` });
      } else {
        const { blob, seconds } = await renderWav(song, mixer, clip);
        download(blob, `${safeFileBase(project.title)}${exportSuffix[part]}.wav`);
        setNotice({ kind: "ok", text: `Đã xuất WAV ${exportName[part]} (${formatTime(seconds)}, 44.1 kHz, 16-bit stereo).` });
      }
    } catch (error) {
      setNotice({ kind: "error", text: `Không xuất được ${name}: ${(error as Error).message}` });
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
    <span><b>{project.style.name}</b> · bản {project.style.revision} · {project.style.categoryName} · {meterLabel(project.style.meter)}<small>Style chính thức do Admin xuất bản — dự án chỉ dùng, không sửa Style.{savedVariant.status === "active" && " Đang phát biến thể AI của bạn."}</small></span>
    <button type="button" data-testid="ai-open" aria-expanded={aiOpen} disabled={styleState.status !== "ready"} onClick={() => setAiOpen(open => !open)}>AI</button>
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
  const harmonyPanel = project && document && <ChordEditor meter={project.style.meter} mode={project.harmonyMode} onMode={setMode} targetLabel={target ? timeline.find(entry => entry.section.id === target.id)?.label : undefined} globalBars={project.globalProgression.length}
    targets={harmonicEntries.map(entry => ({ id: entry.section.id, label: `${entry.label} · ${entry.index + 1}` }))} target={target?.id} onTarget={setSelected}
    onCopyGlobal={() => setBars(project.globalProgression.map(bar => ({ chords: bar.chords.map(chord => ({ ...chord })) })))}
    bars={editingBars} onChange={setBars} transpose={project.transposeSemitones}
    activeBar={activeBar} activeChord={position?.chord} sectionBars={sectionBars ? sectionBars.bars / sectionBars.section.repeat : undefined}
    hasHarmony={timeline.some(entry => entry.harmony)} />;

  const timelinePanel = project && document && <TimelineEditor entries={timeline} capabilities={capabilities} selected={selected} onSelect={setSelected}
    onChange={setSections} onAdd={addSection} totalBars={timeline.reduce((sum, entry) => sum + entry.bars, 0)} totalSeconds={totalSeconds}
    progress={score && source.current === "project" && snapshot.phase !== "stopped" ? snapshot.tick / score.durationTicks : undefined}
    playingSection={position?.sectionId} onSeekSection={seekSection} />;

  const showPerformanceStrip = !!take || !!performance?.notes.length;
  const stripPerformance = performance ?? emptyPerformance();
  const stripTracks = document ? [...document.style.tracks, ...(showPerformanceStrip ? [performanceTrack(stripPerformance.instrumentId)] : []), ...(audioTake ? [audioTrack] : [])] : [];
  const stripMixer = heard ? mixerWithTake(showPerformanceStrip ? mixerWithPerformance(heard, stripPerformance, solo) : heard, audioTake, solo) : undefined;
  const mixerPanel = project && document && stripMixer ? <StudioMixer
    tracks={stripTracks} mixer={stripMixer} outOfRange={outOfRange} customized={!!project.mixer} levels={levels}
    onTrack={(trackId, change) => trackId === performanceTrackId
      ? editPerformance(current => ({ ...current, mix: { ...current.mix, ...change } }))
      : trackId === audioTrackId ? editAudioTake(take => ({ ...take, mix: { ...take.mix, ...change } }))
      : edit(current => ({ ...current, mixer: changeTrackMix(document, current, trackId, change) }))}
    onSolo={trackId => setSolo(current => { const next = new Set(current); if (next.has(trackId)) next.delete(trackId); else next.add(trackId); return next; })}
    onMaster={gainDb => edit(current => ({ ...current, mixer: changeMasterGain(document, current, gainDb) }))}
    onReset={() => edit(current => { const { mixer: _dropped, ...rest } = current; return rest; })} onClearClip={clear} />
    : <div className="as-mixer"><div className="as-panel-head"><h2>Mixer</h2></div><p className="as-empty">Chọn Style để thấy các track của Style.</p></div>;

  const performancePanel = project && document && <PerformancePanel midi={midi} performance={performance} barTicks={score?.barTicks ?? meterBarTicks(project.style.meter)}
    instruments={performanceInstruments} recording={!!take} liveNotes={take?.notes ?? 0} blocked={recordBlocked ?? (audioRec ? "Đang thu âm." : undefined)}
    latencyMs={latencyMs} onLatency={changeLatency} onRecord={toggleRecord}
    onInstrument={instrumentId => editPerformance(current => ({ ...current, instrumentId }))} onNudge={nudge} onClear={clearPerformance} />;

  const audioPanel = project && document && <AudioTakePanel input={audioInput} take={audioTake}
    audio={!audioTake ? "none" : takeReady ? "ready" : takeAudio?.id === audioTake.id ? "missing" : "loading"} barTicks={score?.barTicks ?? meterBarTicks(project.style.meter)}
    recording={!!audioRec} recordedSeconds={audioRec?.seconds ?? 0} level={audioRec?.level ?? 0} blocked={recordBlocked ?? (take ? "Đang ghi MIDI." : undefined)}
    tempoNote={tempoNote} onResetTempo={() => audioTake && edit(current => ({ ...current, tempoBpm: audioTake.tempoBpm }))}
    latencyMs={audioLatencyMs} onLatency={changeAudioLatency} onRecord={toggleAudioRecord} onNudge={nudgeAudio} onClear={clearAudioTake} />;

  // ---- R17 · workstation pieces: all of them read and write the one project state above --------------------------------------------
  const simple = ui.mode === "simple";
  /** Changing mode never rewrites a project; only a brand-new, untouched one moves to the other mode's starting point. */
  function changeMode(mode: "simple" | "studio") {
    if (mode !== ui.mode && project && document && !busyPlayer && freshProject.current === project.id && isStartOf(project, document.style, ui.mode)) {
      setProject(applyStart(project, document.style, mode));
    }
    ui.setMode(mode);
  }
  const editorChords = useMemo(() => {
    if (!project) return "";
    const bars = project.harmonyMode === "section" && target?.progression.length ? target.progression : project.globalProgression;
    return barsToText(bars.map(bar => ({ chords: bar.chords.map(chord => ({ ...chord, symbol: heardSymbol(chord.symbol, project.transposeSemitones) })) })));
  }, [project, target]);
  const playingType = position ? timeline.find(entry => entry.section.id === position.sectionId)?.section.type : undefined;
  const editorPlay = (type: StudioSectionType) => {
    const entry = timeline.find(item => item.section.type === type);
    if (entry) { seekSection(entry.section.id); setSelected(entry.section.id); if (!busyPlayer) play(); }
    else if (capabilities.some(item => item.type === type)) addSection(type);
  };
  const studioEditorOpen = ui.mode === "studio" && (layout === "narrow" ? pane === "editor" : workTab === "editor");
  const editorPane = project && document && studioEditorOpen ? <EditorPane playback={document} styleId={project.style.styleId} chords={editorChords} tempoBpm={project.tempoBpm}
    busy={snapshot.phase === "loading"} instrumentName={id => instrumentLabels[id] ?? id} section={playingType ?? timeline.find(entry => entry.section.id === selected)?.section.type}
    playing={score && source.current === "project" && snapshot.phase !== "stopped" ? { score, tick: snapshot.tick } : undefined} onPlaySection={editorPlay} onStop={stop} /> : null;
  const pads = project && document && <SectionPads entries={timeline} capabilities={capabilities} selected={selected} playingSection={position?.sectionId}
    onPick={(type, existing) => { if (existing) { setSelected(existing); seekSection(existing); } else addSection(type); }} />;
  const projectsPanel = <div className="as-projects" data-testid="projects-panel">
    <div className="as-panel-head"><h2>Dự án của bạn</h2>
      <button type="button" className="as-ghost" aria-label="Làm mới danh sách dự án" title="Làm mới" onClick={() => setList(projects.list())}>↻</button></div>
    <p className="as-hint">{storageNotice}</p>
    {list.length === 0 ? <p className="as-empty" data-testid="projects-empty">Chưa có dự án nào trên thiết bị này.</p> : <ul className="as-project-list">
      {list.map(item => <li key={item.id} data-project-id={item.id} className={project?.id === item.id ? "is-current" : ""}>
        <span><b>{item.title}</b><small>{item.styleName} · bản {item.styleRevision} · {new Date(item.updatedAt).toLocaleDateString("vi-VN")}</small></span>
        <button type="button" className="as-ghost" aria-label={`Dự án: mở ${item.title}`} onClick={() => openProject(item.id)}>Mở</button>
      </li>)}
    </ul>}
  </div>;
  const leftPanel = <>
    <div className="as-left-tabs" role="tablist" aria-label="Thư viện và dự án" data-testid="left-tabs">
      <button type="button" role="tab" aria-selected={leftTab === "styles"} data-testid="lefttab-styles" onClick={() => setLeftTab("styles")}>Style</button>
      <button type="button" role="tab" aria-selected={leftTab === "projects"} data-testid="lefttab-projects" onClick={() => { setList(projects.list()); setLeftTab("projects"); }}>Dự án</button>
    </div>
    {leftTab === "styles" ? libraryPanel : projectsPanel}
  </>;
  const midiReady = midi.status === "ready" && !!midi.inputId;
  const audioReady = audioInput.status === "ready" && !!audioInput.stream;
  /** Brings the panel that holds a device setup or a take into view (the panels are the same ones as before R17B). */
  const showPanel = (which: "midi" | "audio") => {
    setWorkTab("song"); if (layout === "narrow") setPane("harmony");
    window.setTimeout(() => globalThis.document.querySelector(`[data-testid="${which === "midi" ? "performance-panel" : "audio-panel"}"]`)?.scrollIntoView({ block: "nearest" }), 60);
  };
  const openRecordSetup = (which: "midi" | "audio" = "midi") => {
    showPanel(which);
    setNotice({ kind: "info", text: which === "midi" ? "Kết nối đàn MIDI trong phần Biểu diễn (MIDI), rồi bấm ● REC MIDI lại." : "Cho phép micro trong phần Thu âm, rồi bấm ● REC AUDIO lại." });
  };
  const midiSeconds = take ? Math.max(0, snapshot.tick - take.fromTick) * secondsPerTick(project?.tempoBpm ?? 120) : 0;
  const midiHasTake = !!project?.performance?.notes.length;
  const recMidi: RecordButton = { kind: "midi", status: take ? "recording" : midiHasTake ? "has-take" : midiReady ? "ready" : "offline", elapsed: formatTime(midiSeconds),
    disabled: !project || !document || !!audioRec, off: !project ? "Chưa có dự án." : audioRec ? "Đang thu âm bằng micro. Dừng thu âm trước." : undefined,
    note: !midiReady ? "Chưa kết nối đàn MIDI: bấm để mở phần kết nối." : recordBlocked ?? (midiHasTake ? "Thu lại: các nốt cũ từ vị trí hiện tại được thay bằng bản mới." : "Ghi phần chơi MIDI cùng nhạc đệm."),
    onClick: () => { if (take || (midiReady && !recordBlocked)) toggleRecord(); else if (!midiReady) openRecordSetup("midi"); else setNotice({ kind: "info", text: recordBlocked ?? "" }); },
    onShowTake: () => showPanel("midi") };
  const recAudio: RecordButton = { kind: "audio", status: audioRec ? "recording" : audioTake ? "has-take" : audioReady ? "ready" : "offline", elapsed: formatTime(audioRec?.seconds ?? 0),
    disabled: !project || !document || !!take, off: !project ? "Chưa có dự án." : take ? "Đang ghi MIDI. Dừng ghi MIDI trước." : undefined,
    note: !audioReady ? "Chưa có micro: bấm để cho phép micro." : recordBlocked ?? (audioTake ? "Thu lại: bản thu mới thay bản thu hiện có." : "Thu giọng hát hoặc nhạc cụ cùng nhạc đệm."),
    onClick: () => { if (audioRec || (audioReady && !recordBlocked)) toggleAudioRecord(); else if (!audioReady) openRecordSetup("audio"); else setNotice({ kind: "info", text: recordBlocked ?? "" }); },
    onShowTake: () => showPanel("audio") };

  // View → Style Browser / Mixer: the same panels the collapse buttons control, whichever layout the window is in.
  const browserOpen = layout === "wide" ? !collapsed.library : layout === "medium" ? drawer === "library" : pane === "library";
  const mixerOpen = simple ? (layout === "narrow" ? pane === "mixer" : simpleMixer) : layout === "wide" ? !collapsed.mixer : layout === "medium" ? drawer === "mixer" : pane === "mixer";
  const toggleBrowser = () => { if (layout === "wide") setCollapsed(current => ({ ...current, library: !current.library })); else if (layout === "medium") setDrawer(drawer === "library" ? undefined : "library"); else setPane(pane === "library" ? "harmony" : "library"); };
  const toggleMixer = () => {
    if (simple && layout !== "narrow") setSimpleMixer(open => !open);
    else if (layout === "wide") setCollapsed(current => ({ ...current, mixer: !current.mixer }));
    else if (layout === "medium") setDrawer(drawer === "mixer" ? undefined : "mixer");
    else setPane(pane === "mixer" ? "harmony" : "mixer");
  };
  const needProject = "Chưa có dự án. Chọn một Style trong thư viện để bắt đầu.";
  const sectionTarget = project?.harmonyMode === "section" && !!target;
  const menus: Menu[] = [
    { id: "file", label: "File", items: [
      { id: "new", label: "New Project", testId: "new-project", onSelect: newProject, tip: "Tạo dự án trống mới. Nếu có thay đổi chưa lưu, bạn được hỏi trước." },
      { id: "open", label: "Open Project…", testId: "open-project", onSelect: openList, tip: "Mở một dự án đã lưu trên thiết bị này." },
      "separator",
      { id: "save", label: "Save Project", testId: "menu-save-project", onSelect: () => save(), disabled: !project || !document, off: needProject, tip: "Lưu dự án vào thiết bị này." },
      { id: "saveas", label: "Save Project As…", testId: "save-copy", onSelect: () => save(true), disabled: !project || !document, off: needProject, tip: "Lưu thành một bản sao mới, giữ nguyên bản hiện có." },
      "separator",
      { id: "import", label: "Import Project File…", testId: "import-file", onSelect: () => fileInput.current?.click(), tip: "Mở tệp dự án (.tkarranger.json) đã xuất trước đó." },
      { id: "exportproject", label: "Export Project File", testId: "export-project-menu", onSelect: exportProjectFile, disabled: !project, off: needProject, tip: "Tải về tệp dự án (.tkarranger.json) để sao lưu hoặc chuyển máy." },
      "separator",
      { id: "exportaudio", label: "Export Audio (WAV / MP3)…", testId: "export-menu", onSelect: () => setDialog("export"), disabled: !project, off: needProject, tip: "Mở hộp xuất âm thanh WAV hoặc MP3." },
      { id: "exportmidi", label: "Export MIDI…", testId: "export-midi-menu", onSelect: () => setDialog("export"), disabled: !project, off: needProject, tip: "Mở hộp xuất MIDI (nhạc đệm và phần biểu diễn)." },
    ] },
    { id: "edit", label: "Edit", items: [
      { id: "rename", label: "Rename Project", testId: "menu-rename", onSelect: () => { titleInput.current?.focus(); titleInput.current?.select(); }, disabled: !project, off: needProject, tip: "Đưa con trỏ vào ô tên dự án để gõ tên mới." },
      { id: "resetkey", label: "Reset Transpose", testId: "menu-reset-transpose", onSelect: () => edit(current => ({ ...current, transposeSemitones: 0 })), disabled: !project || project.transposeSemitones === 0, off: !project ? needProject : "Giọng đang ở gốc (0).", tip: "Đưa giọng về gốc, không dịch." },
      { id: "copyglobal", label: "Copy Global Chords to Section", testId: "menu-copy-global", onSelect: () => project && setBars(project.globalProgression.map(bar => ({ chords: bar.chords.map(chord => ({ ...chord })) }))),
        disabled: !sectionTarget, off: "Chỉ dùng khi đang ở Section Chords và có một Section đang chọn.", tip: "Chép vòng Global Chords vào Section đang chỉnh." },
      "separator",
      { id: "resetmix", label: "Reset Mixer", testId: "menu-reset-mixer", onSelect: () => edit(current => { const { mixer: _dropped, ...rest } = current; return rest; }), disabled: !project?.mixer, off: !project ? needProject : "Mixer đang theo mix của Style.", tip: "Đưa Volume, Pan, Mute, Solo về mix của Style." },
      { id: "delmidi", label: "Delete MIDI Take", testId: "menu-clear-midi", onSelect: clearPerformance, disabled: !midiHasTake || !!take, off: take ? "Đang ghi MIDI." : "Chưa có bản ghi MIDI.", tip: "Xóa phần biểu diễn MIDI đã ghi." },
      { id: "delaudio", label: "Delete Audio Take", testId: "menu-clear-audio", onSelect: clearAudioTake, disabled: !audioTake || !!audioRec, off: audioRec ? "Đang thu âm." : "Chưa có bản thu âm.", tip: "Xóa bản thu âm đã có." },
    ] },
    { id: "view", label: "View", items: [
      { id: "simple", label: "Simple Mode", testId: "menu-view-simple", checked: simple, onSelect: () => changeMode("simple"), tip: "Giao diện gọn cho người mới." },
      { id: "studio", label: "Studio Mode", testId: "menu-view-studio", checked: !simple, onSelect: () => changeMode("studio"), tip: "Giao diện đầy đủ: Timeline, Pattern, Piano Roll, Mixer." },
      "separator",
      { id: "browser", label: browserOpen ? "Hide Style Browser" : "Show Style Browser", testId: "menu-view-browser", onSelect: toggleBrowser, tipTitle: "Style Browser", tip: "Hiện hoặc ẩn thư viện Style và danh sách dự án." },
      { id: "mixer", label: mixerOpen ? "Hide Mixer" : "Show Mixer", testId: "menu-view-mixer", onSelect: toggleMixer, tipTitle: "Mixer", tip: "Hiện hoặc ẩn Mixer." },
      "separator",
      { id: "light", label: "Light Mode", testId: "menu-view-light", checked: ui.theme === "light", onSelect: () => ui.setTheme("light"), tip: "Giao diện sáng." },
      { id: "dark", label: "Dark Mode", testId: "menu-view-dark", checked: ui.theme === "dark", onSelect: () => ui.setTheme("dark"), tip: "Giao diện tối, dịu mắt khi dùng buổi tối." },
    ] },
    { id: "tools", label: "Tools", items: [
      { id: "midisetup", label: "MIDI Setup…", testId: "menu-midi-setup", onSelect: () => openRecordSetup("midi"), tip: "Kết nối và chọn đàn MIDI để ghi." },
      { id: "audiosetup", label: "Audio Setup…", testId: "menu-audio-setup", onSelect: () => openRecordSetup("audio"), tip: "Cho phép micro và chọn thiết bị thu âm." },
    ] },
    { id: "help", label: "Help", items: [
      { id: "guide", label: "Hướng dẫn nhanh", testId: "menu-help-guide", onSelect: () => setDialog("help"), tipTitle: "Quick Guide", tip: "Các bước dùng Studio và ý nghĩa các nút chính." },
    ] },
  ];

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

  const activePane: Pane = simple && (pane === "timeline" || pane === "editor") ? "harmony" : pane;
  const workspace = simple
    ? <>{harmonyPanel}{pads}{layout === "narrow" && activePane !== "harmony" ? null : <>{performancePanel}{audioPanel}</>}
      {layout !== "narrow" && <details className="as-simple-mixer" data-testid="simple-mixer" open={simpleMixer} onToggle={event => setSimpleMixer(event.currentTarget.open)}><summary>Mixer <small>thu gọn · bấm để mở</small></summary>{mixerPanel}</details>}</>
    : layout === "narrow"
      ? (activePane === "harmony" ? <>{harmonyPanel}{performancePanel}{audioPanel}</> : activePane === "timeline" ? timelinePanel : activePane === "editor" ? editorPane : null)
      : <>
        <WorkTabs tab={workTab} onTab={setWorkTab} />
        {workTab === "song" && <>{harmonyPanel}{timelinePanel}{performancePanel}{audioPanel}</>}
        {workTab === "editor" && editorPane}
      </>;
  const center = !project ? welcome : <>
    {styleBanner}
    {project && (aiOpen || candidate || savedVariant.status === "invalid") && <AiStylePanel ready={styleState.status === "ready"} level={aiLevel} busy={aiBusy} error={aiError} candidate={candidate}
      hearOriginal={hearOriginal} saved={savedVariant} savedProposal={project.variant} onLevel={setAiLevel} onGenerate={() => void generateCandidate()}
      onHearOriginal={setHearOriginal} onUse={useCandidate} onCancel={() => { setCandidate(undefined); setHearOriginal(false); }} onRevert={revertVariant} />}
    {compilation.error && <p className="as-error as-compile" role="alert" data-testid="compile-error">{compilation.error}</p>}
    {compiled?.notes.map(note => <p key={note} className="as-hint as-compile-note">{note}</p>)}
    {document && outOfRange.length > 0 && <p className="as-hint as-compile-note as-range-note" data-testid="range-note" role="status">
      Tạm tắt {[...new Set(outOfRange.map(id => document.style.tracks.find(track => track.id === id)?.label ?? id))].join(", ")}: với các hợp âm này, nốt nhạc vượt âm vực của âm sắc
      và Style chưa cho phép kéo giãn mẫu cho track đó. Phần còn lại vẫn phát bình thường; đổi hợp âm, nốt bass hoặc Dịch giọng để nghe lại track này.</p>}
    {document ? workspace
      : styleState.status === "loading" ? <p className="as-muted">Đang tải Style của dự án…</p>
        : styleState.status === "blocked" ? keptWork : null}
  </>;

  const loopEntry = project?.loop.sectionId ? timeline.find(entry => entry.section.id === project.loop.sectionId) : undefined;
  const selectedEntry = timeline.find(entry => entry.section.id === selected);
  const previewing = preview && busyPlayer && source.current === "preview";

  return <div className={`arranger-studio as-${layout}`} ref={setRoot} data-layout={layout} data-theme={ui.theme} data-ui-mode={ui.mode} data-testid="arranger-studio">
    <TooltipLayer />
    <header className="as-toolbar">
      {homeHref && <Link href={homeHref} className="as-home" data-testid="studio-home" title="Về trang chủ THAIKEYBOARD"
        onClick={event => { if (!confirmLeave()) event.preventDefault(); }}>← Trang chủ</Link>}
      <div className="as-brand"><span className="as-logo" aria-hidden="true">♪</span><span><b>Arranger Studio</b><small>THAIKEYBOARD</small></span></div>
      {project ? <input ref={titleInput} className="as-title" aria-label="Tên dự án" data-testid="project-title" value={project.title} maxLength={120}
        onChange={event => edit(current => ({ ...current, title: event.target.value }))} /> : <span className="as-title as-muted">Chưa có dự án</span>}
      <MenuBar menus={menus} />
      <span className={`as-save-state${dirty ? " is-dirty" : ""}`} data-testid="save-state" data-state={!project ? "none" : dirty ? "unsaved" : "saved"} data-tip={!project ? undefined : dirty ? "Unsaved" : "Saved"}
        data-tip-body={!project ? undefined : dirty ? "Có thay đổi chưa lưu. Bấm Save để lưu vào thiết bị này." : storageNotice}>{!project ? "" : dirty ? "● Unsaved" : "✓ Saved"}</span>
      <button type="button" className="as-primary as-save" data-testid="save-project" aria-label="Lưu dự án" disabled={!project || !document} data-tip="Save" data-tip-off={needProject} data-tip-body="Lưu dự án vào thiết bị này." onClick={() => save()}>Save</button>
      <ModeSwitch mode={ui.mode} onMode={changeMode} />
      <ThemeButton theme={ui.theme} onTheme={ui.setTheme} />
      <input ref={fileInput} type="file" accept=".json,application/json" hidden data-testid="import-input" onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file); }} />
      {layout === "medium" && <nav className="as-actions" aria-label="Khu vực">
        <button type="button" aria-pressed={drawer === "library"} onClick={() => setDrawer(drawer === "library" ? undefined : "library")}>Thư viện</button>
        {!simple && <button type="button" aria-pressed={drawer === "mixer"} onClick={() => setDrawer(drawer === "mixer" ? undefined : "mixer")}>Mixer</button>}
      </nav>}
      {who && <span className="as-who">{who}</span>}
    </header>
    {notice && <div className={`as-notice is-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"} data-testid="studio-notice">
      <span>{notice.text}</span><button type="button" className="as-ghost" aria-label="Đóng thông báo" onClick={() => setNotice(undefined)}>✕</button></div>}
    {previewing && <div className="as-notice is-info" role="status" data-testid="preview-status"><span>Đang nghe thử “{preview.name}” (Main, mix của Style).</span>
      <button type="button" className="as-ghost" onClick={stopPreview}>Dừng nghe thử</button></div>}
    {layout === "narrow" && <div className="as-tabs" role="tablist" aria-label="Khu vực" style={{ gridTemplateColumns: `repeat(${simple ? 3 : 5}, 1fr)` }}>
      {(simple ? ["library", "harmony", "mixer"] as const : ["library", "harmony", "timeline", "editor", "mixer"] as const).map(item => <button key={item} type="button" role="tab" aria-selected={activePane === item} data-testid={`tab-${item}`}
        onClick={() => setPane(item)}>{{ library: "Style", harmony: "Hòa âm", timeline: "Cấu trúc", editor: "Pattern", mixer: "Mixer" }[item]}</button>)}
    </div>}
    <div className="as-body" data-ui-mode={ui.mode} data-collapsed-library={collapsed.library} data-collapsed-mixer={collapsed.mixer}>
      {layout === "wide" && <aside className={`as-side as-left${collapsed.library ? " is-collapsed" : ""}`} aria-label="Thư viện Style">
        <button type="button" className="as-collapse" data-testid="toggle-library" aria-expanded={!collapsed.library} aria-label={collapsed.library ? "Mở cột Thư viện" : "Thu gọn cột Thư viện"}
          onClick={() => setCollapsed(current => ({ ...current, library: !current.library }))}>{collapsed.library ? "Thư viện ›" : "‹"}</button>
        {!collapsed.library && leftPanel}
      </aside>}
      <main className="as-center" aria-label="Hòa âm và cấu trúc">
        {layout === "narrow" && activePane === "library" ? leftPanel : layout === "narrow" && activePane === "mixer" ? mixerPanel : center}
      </main>
      {layout === "wide" && !simple && <aside className={`as-side as-right${collapsed.mixer ? " is-collapsed" : ""}`} aria-label="Mixer">
        <button type="button" className="as-collapse" data-testid="toggle-mixer" aria-expanded={!collapsed.mixer} aria-label={collapsed.mixer ? "Mở cột Mixer" : "Thu gọn cột Mixer"}
          onClick={() => setCollapsed(current => ({ ...current, mixer: !current.mixer }))}>{collapsed.mixer ? "‹ Mixer" : "›"}</button>
        {!collapsed.mixer && mixerPanel}
      </aside>}
      {layout === "medium" && drawer && <div className="as-drawer-backdrop" onClick={() => setDrawer(undefined)} aria-hidden="true" />}
      {layout === "medium" && drawer && <aside className={`as-drawer as-drawer-${drawer}`} aria-label={drawer === "library" ? "Thư viện Style" : "Mixer"}>
        <button type="button" className="as-ghost as-drawer-close" aria-label="Đóng" onClick={() => setDrawer(undefined)}>✕</button>
        {drawer === "library" ? leftPanel : mixerPanel}
      </aside>}
    </div>
    <TransportBar hasProject={!!project} phase={source.current === "project" ? snapshot.phase : "stopped"} countingIn={!!snapshot.countingIn} canPlay={!!score && !reason && !take && !audioRec} reason={take ? "Đang ghi phần biểu diễn." : audioRec ? "Đang thu âm." : reason}
      onPlay={play} onPause={pause} onStop={stop}
      loop={project?.loop.mode ?? "off"} loopSectionLabel={loopEntry && project?.loop.mode === "section" ? loopEntry.label : selectedEntry?.label}
      onLoop={mode => edit(current => ({ ...current, loop: mode === "section" ? { mode, ...(selected ? { sectionId: selected } : current.loop.sectionId ? { sectionId: current.loop.sectionId } : {}) } : { mode } }))}
      tempo={project?.tempoBpm ?? 0} onTempo={bpm => edit(current => ({ ...current, tempoBpm: bpm }))}
      metronome={!!project?.metronome} onMetronome={on => edit(current => ({ ...current, metronome: on }))}
      countIn={project?.countInBars ?? 0} onCountIn={bars => edit(current => ({ ...current, countInBars: bars }))}
      section={shown ? `${shown.sectionLabel}${shown.pass > 1 ? ` (lần ${shown.pass})` : ""}` : undefined} chord={shown?.harmonic ? shown.chord : shown ? "Empty" : undefined}
      bar={shown?.bar} beat={shown?.beat} idleReadout={!position}
      seconds={score && project && source.current === "project" ? snapshot.tick * durationSeconds(score, project.tempoBpm) / score.durationTicks : 0} totalSeconds={totalSeconds}
      progress={score && source.current === "project" ? Math.min(1, snapshot.tick / score.durationTicks) : 0} onSeek={seek}
      workstation={{ transpose: project?.transposeSemitones ?? 0, onTranspose: value => edit(current => ({ ...current, transposeSemitones: value })), recMidi, recAudio, onExport: () => setDialog("export") }} />
    {snapshot.error && source.current === "project" && <p className="as-error as-player-error" role="alert" data-testid="player-error">{snapshot.error}</p>}
    {dialog === "help" && <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-help-title" data-testid="help-dialog">
      <div className="as-dialog-card as-help">
        <h2 id="as-help-title">Hướng dẫn nhanh</h2>
        <ol>
          <li><b>Chọn Style</b> ở cột trái (View → Style Browser). Bấm ▶ trong danh sách để nghe thử.</li>
          <li><b>Nhập hợp âm</b> cho từng ô nhịp, hoặc gõ cả vòng bằng Quick Entry, ví dụ <code>C | Am | F | G7</code>.</li>
          <li><b>Chọn Section</b>: Intro, Main A, Fill A, Main B, Fill B, Outro. Bấm một Section để nghe và chỉnh đoạn đó.</li>
          <li>Bấm <b>▶ Play</b>. Chỉnh <b>Tempo</b> (tốc độ), <b>Transpose</b> (dịch giọng theo nửa cung), bật <b>Metronome</b> hoặc <b>Count-in</b> nếu cần.</li>
          <li><b>REC MIDI</b> ghi phần chơi trên đàn MIDI; <b>REC AUDIO</b> thu giọng hát hoặc nhạc cụ qua micro. Cả hai ghi cùng lúc với nhạc đệm. Cài đặt thiết bị ở menu Tools.</li>
          <li><b>Save</b> lưu dự án vào thiết bị này. <b>File → Export</b> xuất WAV, MP3, MIDI hoặc tệp dự án.</li>
        </ol>
        <h3>Global Chords và Section Chords</h3>
        <p><b>Global Chords</b>: một vòng hợp âm chạy liên tục xuyên suốt các Section có dùng hòa âm.<br /><b>Section Chords</b>: mỗi Section dùng vòng hợp âm riêng.</p>
        <h3>Simple Mode và Studio Mode</h3>
        <p><b>Simple Mode</b> chỉ giữ những gì cần để chọn Style, nhập hợp âm, phát và thu. <b>Studio Mode</b> thêm Timeline, Pattern, Piano Roll và Mixer. Đổi chế độ không làm mất dữ liệu hay dừng nhạc.</p>
        <p className="as-hint">Rê chuột vào một nút (hoặc nhấn giữ trên màn hình cảm ứng) để xem giải thích.</p>
        <div className="as-dialog-actions"><button type="button" className="as-primary" data-testid="help-close" onClick={() => setDialog(undefined)}>Đã hiểu</button></div>
      </div>
    </div>}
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
        <fieldset className="as-export-format" data-testid="export-format" disabled={!!busy}>
          <legend>Định dạng âm thanh</legend>
          <label><input type="radio" name="as-export-format" value="wav" data-testid="export-format-wav" checked={audioFormat === "wav"} onChange={() => setAudioFormat("wav")} /> WAV <small>(không nén, 16-bit)</small></label>
          <label><input type="radio" name="as-export-format" value="mp3" data-testid="export-format-mp3" checked={audioFormat === "mp3"} onChange={() => setAudioFormat("mp3")} /> MP3 <small>({mp3Kbps} kbps, nhỏ hơn khoảng 7 lần)</small></label>
        </fieldset>
        <div className="as-export-list">
          <button type="button" data-testid="export-wav" disabled={!score || !!busy} onClick={() => void exportWav()}>{busy || `Âm thanh ${formatLabel[audioFormat]} (nhạc đệm)`}</button>
          <button type="button" data-testid="export-midi" disabled={!score} onClick={() => exportMid()}>MIDI (nhạc đệm, .mid)</button>
          {performance?.notes.length ? <>
            <button type="button" data-testid="export-wav-both" disabled={!fullScore || !!busy} onClick={() => void exportWav("both")}>{busy || `${formatLabel[audioFormat]} nhạc đệm + biểu diễn`}</button>
            <button type="button" data-testid="export-wav-performance" disabled={!fullScore || !!busy} onClick={() => void exportWav("performance")}>{busy || `${formatLabel[audioFormat]} chỉ phần biểu diễn`}</button>
            <button type="button" data-testid="export-midi-both" disabled={!fullScore} onClick={() => exportMid("both")}>MIDI nhạc đệm + biểu diễn</button>
            <button type="button" data-testid="export-midi-performance" disabled={!fullScore} onClick={() => exportMid("performance")}>MIDI chỉ phần biểu diễn</button>
          </> : null}
          {audioTake && takeClip ? <>
            <button type="button" data-testid="export-wav-all" disabled={!heardScore || !!busy} onClick={() => void exportWav("all")}>{busy || `${formatLabel[audioFormat]} ${performance?.notes.length ? "toàn bộ (nhạc đệm + biểu diễn + bản thu)" : "nhạc đệm + bản thu"}`}</button>
            <button type="button" data-testid="export-wav-take" disabled={!heardScore || !!busy} onClick={() => void exportWav("take")}>{busy || `${formatLabel[audioFormat]} chỉ bản thu`}</button>
          </> : null}
          <button type="button" data-testid="export-project" onClick={exportProjectFile}>Tệp dự án (.tkarranger.json)</button>
        </div>
        {audioTake && !takeClip && <p className="as-warn" data-testid="export-take-note">Bản thu chưa xuất được: {tempoNote ?? (takeReady ? "" : "âm thanh của bản thu không có trên thiết bị này.")}</p>}
        <p className="as-hint">Định dạng chọn ở trên áp dụng cho mọi nút âm thanh; MIDI và tệp dự án không đổi. MIDI không chứa bản thu âm thanh.</p>
        <p className="as-hint as-credit" data-testid="mp3-credit">{mp3Credit} <a href={mp3CreditLink} target="_blank" rel="noopener noreferrer">lame.sourceforge.net</a></p>
        {!score && <p className="as-error">Cần sửa lỗi hòa âm hoặc cấu trúc trước khi xuất âm thanh.</p>}
      </div>
    </div>}
  </div>;
}
