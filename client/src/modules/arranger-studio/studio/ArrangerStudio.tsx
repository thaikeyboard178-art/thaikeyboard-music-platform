import { recoverPin } from "./revision-recovery";
import { showMenuAction, checkProjectSize } from "./live-mode";
import { frameBlocks, inputProblem } from "./input-help";
import {useRecordingEditor} from "./RecordingEditor"
import {audioData,remember,travel,type HistoryState} from "./editing"
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { resolveVariant } from "../ai-style/apply";
import type { Creativity } from "../ai-style/proposal";
import { generateVariant } from "../ai-style/variant";
import type { Arrangement } from "../arrangement";
import { arrangerBusId, type MixerSettings, type StudioSectionType } from "../model";
import type { Voice } from "../sampler";
import { secondsPerTick } from "../schedule";
import { describePlaybackRegister } from "../sff-style";
import { labSoundPack } from "../style-import-lab/sound-pack";
import { compileDocumentSection, describeSections, meterBarTicks, meterLabel, meterUnitTicks, sectionLabels } from "../style-library/document";
import type { PlaybackDocument, PublishedSummary } from "../style-library/model";
import { rangePolicy } from "../style-library/rules";
import type { PinnedStyle, UserCatalogStore } from "../style-library/store";
import { describeError } from "../style-manager/catalog-instance";
import { useLevels } from "../style-manager/use-levels";
import { usePlayer } from "../style-manager/use-player";
import { audioTrackId, maxTakeSeconds, peakOf, takeLatencyRangeMs } from "./audio-take";
import { AiStylePanel, type Candidate } from "./AiStylePanel";
import { AudioCapture, trimCapture } from "./capture";
import { ChordPopup, ChordQuickEntry } from "./ChordPopup";
import { historyTooLong, upgradeHistory } from "./harmony-upgrade";
import { barSources, barsSharing, chordBlocks, editChord as editChordAt, moveChord, nextFreeBeat, progressionOf, putChord, removeChord as removeChordAt, sameScope, scopeKey, type ChordBlock, type ChordScope } from "./chord-lane";
import { fitLength, isLoopLength, isPracticeSection, loopLengths, practiceSections } from "./loop-length";
import { MidiSettingsDialog, SectionPopup, SoundSelector } from "./Popovers";
import { download, renderMp3, renderWav, safeFileBase, type ExportClip } from "./exporters";
import { DragGhost, SectionPalette, SectionStrip, useSectionDrag } from "./TimelineEditor";
import { TrackArea, zoomRange, type ChordLaneProps } from "./TrackArea";
import { measureHead } from "./timeline-geometry";
import { TrackInspector } from "./TrackInspector";
import {
  addClip, addTrack, armTrack, clipBlocked, clipEndTick, disarmTrack, duplicateTrack, editTrack, lastClipTick, midiClipFromTake, midiExportable, mixerWithRecTracks,
  moveClip, moveTrack, recordBlocked as armBlocked, recordStopTick, removeTrack, renameClip, stripId, takeCount, usedAssets, withRecTracks,
  type AudioClip, type Clip, type RecTrack, type TrackSet,
} from "./tracks";
import { mp3Credit, mp3CreditLink, mp3Kbps } from "./mp3";
import { exportMidi } from "./midi-export";
import { latencyRangeMs, latencyToTicks, PerformanceRecorder, type MidiInputMessage } from "./performance";
import {
  barsToText, changeArrangerBus, changeMasterGain, changeTrackMix, compileProject, createProject, applyStart, isStartOf, describePosition, describeTimeline, durationSeconds, effectiveMixer, formatTime, silenceTracks,
  loopRange, newId, performanceInstruments, sectionCapabilities, storedProject, switchStyle, type ChordBar, type CompiledProject, type PublishedChoice, type StudioProject, type StudioSection,
} from "./project";
import { DeviceProjectStore, localNamespace, projectFileName, projectFileWithAssets, readProjectFileWithAssets, storageNotice, type ProjectStore, type ProjectSummary } from "./project-storage";
import { StudioLibrary } from "./StudioLibrary";
import { usePersonalEdit, type SavedRevision } from "./personal-edit";
import { collectTakes, DeviceTakeStore, MemoryTakeStore, takeDatabaseName, takeGraceMs, type TakeStore } from "./take-storage";
import { LiveTakeRegistry, registryRefreshMs } from "./take-registry";
import { StudioMixer } from "./StudioMixer";
import { heardSymbol } from "./project";
import { instrumentLabels } from "../style-import-lab/sound-pack";
import { TransportBar, type RecordButton } from "./TransportBar";
import { MenuBar, type Menu } from "./MenuBar";
import { TooltipLayer } from "../ui/Tooltip";
import { trackColor } from "../style-editor/layout";
import { useAudioInput } from "./use-audio-input";
import { EditorPane, LangButton, ModeSwitch, ThemeButton, useUiPrefs, type WorkTab } from "./workstation";
import { useMidiInputs } from "./use-midi";
import { t, useLang } from "./i18n";
import { commandForEvent, commands as keyCommands, isComposing, isTextTarget, isTypingTarget, spaceAction, type CommandId } from "./keys";
import { getOverrides, keyLabel, saveOverrides, useKeyMap } from "./key-store";
import { KeyCommandsDialog } from "./KeyCommandsDialog";
import { PreferencesDialog } from "./PreferencesDialog";
import { UserGuide } from "./UserGuide";
import "./studio.css";

export interface ArrangerStudioProps {
  readonly catalog: UserCatalogStore;
  /** Where projects are kept. Default: this browser on this device. */
  readonly projects?: ProjectStore;
  /** Signed-in person, for the header only. */
  readonly who?: string;
  /**
   * R20B · The signed-in account (server session). Projects and recordings on this device are kept per account, so classmates who
   * share one computer do not see each other's work. Without it (tests, dev pages) the store of projects saved before R20B is used.
   */
  readonly account?: string;
  /** In the main app: where "Trang chủ" leads. Leaving asks first when the project has unsaved changes. */
  readonly homeHref?: string;
}

type StyleState =
  | { readonly status: "none" }
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly document: PlaybackDocument; readonly availability: PinnedStyle["availability"]; readonly categoryName: string; readonly contentHash: string }
  | { readonly status: "blocked"; readonly code: string; readonly message: string; readonly newer?: { readonly revision: number; readonly name: string } };

type Layout = "wide" | "medium";
const mixerKey = (mode: "simple" | "studio") => "arranger.mixer." + mode;
function storedMixer(mode: "simple" | "studio") {
  try { return localStorage.getItem(mixerKey(mode)) ?? undefined; }
  catch { return undefined; }
}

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
      setLayout(width >= 1280 ? "wide" : "medium");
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
const noRecTracks: readonly RecTrack[] = [];
const noClips: readonly Clip[] = [];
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

/** One recording run: the MIDI and the Audio part (each only when a track of that kind is armed), started together from `fromTick`. */
interface Session {
  readonly fromTick: number;
  readonly tempoBpm: number;
  readonly stopTick?: number;
  readonly midi?: { readonly track: RecTrack; readonly inputId: string; readonly recorder: PerformanceRecorder; readonly inputName?: string };
  readonly audio?: { readonly track: RecTrack; readonly capture: AudioCapture; readonly manualMs: number; readonly deviceLabel: string; timing?: { readonly anchor: number; readonly secondsPerTick: number; readonly fromTick: number }; compensationSeconds: number };
  started: boolean;
  ending: boolean;
  /** Set when the run ended for a reason the student should be told (device lost, loop end). */
  note?: { kind: "ok" | "error" | "info"; text: string };
}

/** The samples of an audio asset on this device: loaded, or missing (another browser, cleared site data). */
type AssetAudio = { readonly samples: Float32Array; readonly sampleRate: number; readonly buffer?: AudioBuffer } | { readonly missing: true };
function bufferOf(samples: Float32Array, sampleRate: number): AudioBuffer | undefined {
  if (typeof AudioBuffer !== "function" || !samples.length) return undefined;
  const buffer = new AudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate });
  buffer.getChannelData(0).set(samples);
  return buffer;
}

/** WAV/MP3 exports: the backing alone (the R07 export, unchanged), or everything the student hears (backing plus every recording track). */
type WavPart = "accompaniment" | "all";
const exportSuffix: Record<WavPart, string> = { accompaniment: "", all: "-mixdown" };
/** R11: the audio format of every audio export in the dialog; WAV stays the default, as in R07. */
type AudioFormat = "wav" | "mp3";
const formatLabel: Record<AudioFormat, string> = { wav: "WAV", mp3: "MP3" };
const exportName: Record<WavPart, string> = { accompaniment: "backing track", all: "mixdown (everything you hear)" };
const zoomStep = 1.25;

function editorChordsOf(project: { readonly globalProgression: Parameters<typeof barsToText>[0]; readonly transposeSemitones: number } | null | undefined): string {
  if (!project) return "";
  return barsToText(project.globalProgression.map(bar => ({ chords: bar.chords.map(chord => ({ ...chord, symbol: heardSymbol(chord.symbol, project.transposeSemitones) })) })));
}
export function ArrangerStudio({ catalog, projects: projectStore, who, account, homeHref }: ArrangerStudioProps) {
  const [namespace] = useState(() => account ? localNamespace(account) : undefined);
  const [projects] = useState<ProjectStore>(() => projectStore ?? new DeviceProjectStore(window.localStorage, namespace));
  /** R20B · projects saved on this device before R20B, linked to no account. Read only: they can be copied into the account, never changed here. */
  const [legacyProjects] = useState(() => namespace && !projectStore ? new DeviceProjectStore(window.localStorage) : undefined);
  const [legacyList, setLegacyList] = useState<ProjectSummary[]>([]);
  const lang = useLang();
  const keyMap = useKeyMap();
  const { setRoot, layout } = useLayout();
  const ui = useUiPrefs(typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches);
  const [workTab, setWorkTab] = useState<WorkTab>("song");
  const [history,setHistory]=useState<HistoryState<StudioProject|undefined>>({past:[],present:undefined,future:[]})
  const project=history.present
  const setProject=(next?:StudioProject)=>setHistory({past:[],present:next,future:[]})
  const gesture=useRef<number>(0)
  useEffect(()=>{
    const start=()=>{gesture.current++}
    const key=(e:KeyboardEvent)=>{if(!e.repeat&&!(e.target instanceof HTMLInputElement&&["text","number"].includes(e.target.type)))start()}
    window.addEventListener("focusin",start,true)
    window.addEventListener("pointerdown",start,true)
    window.addEventListener("keydown",key,true)
    return ()=>{window.removeEventListener("focusin",start,true);window.removeEventListener("pointerdown",start,true);window.removeEventListener("keydown",key,true)}
  },[])
  const [savedKey, setSavedKey] = useState<string>();
  const studioReturn = useRef<{ practiceId: string; studio: StudioProject }>(undefined);
  const [sectionIssue, setSectionIssue] = useState<string>();
  const [styleState, setStyleState] = useState<StyleState>({ status: "none" });
  const [solo, setSolo] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string>();
  const [notice, setNotice] = useState<{ kind: "ok" | "error" | "info"; text: string }>();
  // R24B: a notice is a sentence written in the language of that moment; when the language changes it is closed instead of staying in the wrong one.
  const noticeLang = useRef<string>(lang);
  useEffect(() => { if (noticeLang.current !== lang) { noticeLang.current = lang; setNotice(undefined); } }, [lang]);
  const [busy, setBusy] = useState("");
  const [audioFormat, setAudioFormat] = useState<AudioFormat>("wav");
  const [mixerByMode, setMixerByMode] = useState(() => ({ simple: storedMixer("simple"), studio: storedMixer("studio") }));
  /** R24 · set only by "Edit as My Style": the new Personal Style then opens in note-edit mode. The menu item "Save as My Style" keeps the old behaviour. */
  const editAfterCreate = useRef(false);
  const [dialog, setDialog] = useState<"open" | "export" | "help" | "styles" | "mySave" | "keys" | "prefs" | "midi">();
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
  const [rec, setRec] = useState<{ readonly fromTick: number; readonly notes: number; readonly seconds: number; readonly level: number }>();
  const session = useRef<Session | undefined>(undefined);
  const [latencyMs, setLatencyMs] = useState(readLatency);
  const audioInput = useAudioInput();
  const [takeStore] = useState<TakeStore>(() => typeof indexedDB !== "undefined" ? new DeviceTakeStore(indexedDB, takeDatabaseName(namespace)) : new MemoryTakeStore());
  const [registry] = useState(() => new LiveTakeRegistry(window.localStorage, namespace ?? "device", newId("tab")));
  const [assets, setAssets] = useState<ReadonlyMap<string, AssetAudio>>(new Map());
  const [audioLatencyMs, setAudioLatencyMs] = useState(() => readStoredMs(audioLatencyKey, takeLatencyRangeMs));
  // R18 · the student's tracks: which are armed, which is selected, the clip clipboard, zoom and snap. None of this is stored in the project.
  const [armed, setArmed] = useState<ReadonlySet<string>>(new Set());
  const [selectedTrack, setSelectedTrack] = useState<string>();
  const [selectedClip, setSelectedClip] = useState<string>();
  const [inspectorOpen, setInspectorOpen] = useState(false);
  // R18B · what is open right where the person clicked: a bar of the Chord Track, a Section, a track's sound.
  const [chordPop, setChordPop] = useState<{ bar: number; anchor: { left: number; top: number; bottom: number }; position?: number }>();
  const [chordSel, setChordSel] = useState<{ scope: ChordScope; index: number; position: number }>();
  const [chordClip, setChordClip] = useState<string>();
  const [quickOpen, setQuickOpen] = useState(false);
  const [sectionPop, setSectionPop] = useState<{ id: string; anchor: DOMRect }>();
  const [soundPick, setSoundPick] = useState<{ trackId: string; anchor: DOMRect }>();
  const listening = useRef(false);
  const [pxPerBar, setPxPerBar] = useState(96);
  const [snapOn, setSnapOn] = useState(true);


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
  // R24 · A student's own Personal Style can be edited note by note here (Level 1). The draft lives only in memory; while editing,
  // it is what the Studio plays. Saving makes a new revision on the server and the project moves to it.
  const studioProtectedRevisions = (id: string) => [...projects.list().map(x => projects.load(x.id)), project].flatMap(p => p?.style.styleId === id ? [p.style.revision] : []);
  const personalEdit = usePersonalEdit({
    catalog, baseDocument, styleId: project?.style.styleId, revision: project?.style.revision, chords: editorChordsOf(project), tempoBpm: project?.tempoBpm ?? 100,
    blocked: candidate || savedVariant.status !== "none" ? t("Turn off the AI variant first: notes cannot be edited on an AI variant.") : undefined,
    protectedRevisions: studioProtectedRevisions, onSaved: saved => adoptSavedRevision(saved),
  });
  const document = useMemo((): PlaybackDocument | undefined => {
    if (!baseDocument) return undefined;
    if (personalEdit.draft) return { ...baseDocument, style: personalEdit.draft };
    if (candidate) return hearOriginal || candidateStyle?.status !== "active" ? baseDocument : { ...baseDocument, style: candidateStyle.style };
    return savedVariant.status === "active" ? { ...baseDocument, style: savedVariant.style } : baseDocument;
  }, [baseDocument, candidate, candidateStyle, hearOriginal, savedVariant, personalEdit.draft]);
  const dirty = !!project && keyOf(project) !== savedKey;
  // R20M · an old project that still keeps its chords per Section moves, in memory, to the one harmony mode as soon as its Style is loaded
  // (the Style tells which bars play). Undo/Redo steps move with it. This is not an edit: it adds no step and does not make the project
  // "unsaved"; the stored copy is rewritten only when the person presses Save.
  useEffect(() => {
    if (!document || candidate) return;
    const next = upgradeHistory(history, document.style);
    if (next === history) return;
    if (historyTooLong(next)) {
      // R20M1 · beyond every limit the app allows (only a hand-edited file): read-only, never saved, never shown with other chords than it plays.
      setStyleState({ status: "blocked", code: "too-long", message: t("This project's chords are longer than the app allows. It is shown read-only and cannot be played or saved.") });
      return;
    }
    const before = history.present;
    setSavedKey(key => before && key === keyOf(before) ? keyOf(next.present) : key);
    setHistory(next);
  }, [document, candidate, history]);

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
        const recovered = recoverPin(project.style, code, {
          ...project.style, revision: current.revision, name: current.document.meta.name, contentHash: current.contentHash,
        });
        if (live && recovered) {
          setHistory(h => h.present?.style.styleId === styleId && h.present.style.revision === revision
            ? { ...h, present: { ...h.present, style: recovered } } : h);
          setNotice({kind:"info", text:lang==="vi"?"Phiên bản Style trong Project này đã bị dọn, đang dùng phiên bản mới nhất.":"The saved Style revision was removed. This project is using the latest version."});
          return;
        }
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
  // R18 · The student's tracks are added to the compiled accompaniment, never compiled with it: the harmony comes only from the
  // written chords. Simple Mode is the backing track player: it plays the accompaniment alone (the tracks stay in the
  // project untouched). `score`/`played` are the accompaniment; `fullScore`/`fullPlayed` are what Studio Mode hears.
  const simpleMode = ui.mode === "simple";
  const trackSet = useMemo((): TrackSet => ({ recTracks: project?.recTracks ?? [], clips: project?.clips ?? [] }), [project?.recTracks, project?.clips]);
  const armedMidi = useMemo(() => new Set(trackSet.recTracks.filter(track => track.kind === "midi" && armed.has(track.id)).map(track => track.id)), [trackSet, armed]);
  const fullScore = useMemo(() => score && (simpleMode ? score : withRecTracks(score, trackSet, armedMidi)), [score, trackSet, armedMidi, simpleMode]);
  const fullPlayed = useMemo(() => played && (simpleMode ? played : mixerWithRecTracks(played, trackSet, solo)), [played, trackSet, solo, simpleMode]);
  // Audio clips are heard only at the tempo they were recorded at and when their samples are on this device.
  const audioClips = useMemo(() => trackSet.clips.filter((clip): clip is AudioClip => clip.kind === "audio"), [trackSet]);
  const clipSamples=useMemo(()=>{
    const result=new Map<string,Float32Array>()
    for(const clip of audioClips){
      const asset=assets.get(clip.assetId)
      if(asset&&"samples" in asset) result.set(clip.id,audioData(clip,asset.samples))
    }
    return result
  },[audioClips,assets])
  const playableClips = useMemo(() => project && !simpleMode ? audioClips.filter(clip => {
    const asset = assets.get(clip.assetId);
    return !!asset && "buffer" in asset && !!asset.buffer && !clipBlocked(clip, project.tempoBpm);
  }) : [], [audioClips, assets, project?.tempoBpm, simpleMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const blockedNotes = useMemo(() => project && !simpleMode ? audioClips.flatMap(clip => clipBlocked(clip, project.tempoBpm, t) ?? []) : [], [audioClips, project?.tempoBpm, simpleMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const heardScore = fullScore;
  const heardMixer = fullPlayed;
  const clipsKey = JSON.stringify(playableClips);
  const playerClips = useMemo(() => project ? playableClips.flatMap(clip => {
    const asset = assets.get(clip.assetId);
    const samples=clipSamples.get(clip.id)
    if(!asset||!("samples" in asset)||!samples)return []
    const buffer=samples===asset.samples?asset.buffer:bufferOf(samples,asset.sampleRate)
    return buffer
      ? [{ trackId: stripId(clip.trackId), buffer, startTick: clip.startTick, endTick: clipEndTick(clip, secondsPerTick(project.tempoBpm)) }] : [];
  }) : [], [clipsKey, assets, project?.tempoBpm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { player.setClips(playerClips); }, [player, playerClips]);
  // The samples of every audio clip come from this browser's storage when the project (or its clips) change.
  const assetKey = [...usedAssets(trackSet.clips)].sort().join("|");
  useEffect(() => {
    const wanted = assetKey ? assetKey.split("|") : [];
    let live = true;
    for (const id of wanted) {
      if (assets.has(id)) continue;
      takeStore.get(id).then(found => {
        if (live) setAssets(current => new Map(current).set(id, found ? { ...found, buffer: bufferOf(found.samples, found.sampleRate) } : { missing: true }));
      }, () => { if (live) setAssets(current => new Map(current).set(id, { missing: true })); });
    }
    return () => { live = false; };
  }, [assetKey, takeStore]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- player follows the project ------------------------------------------------------------------------------------------
  useEffect(() => { player.setClick({ metronome: !!project?.metronome, countInBars: project?.countInBars ?? 0 }); }, [player, project?.metronome, project?.countInBars]);
  useEffect(() => { if (heardMixer && source.current === "project") player.setMix(heardMixer); }, [player, heardMixer]);
  useEffect(() => { if (project && source.current === "project") player.setTempo(project.tempoBpm); }, [player, project?.tempoBpm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (source.current === "project" && !session.current) player.setLoop(loop); }, [player, loop]);
  // An edit while the music plays: the new score takes over at the same position, without a count-in.
  useEffect(() => {
    if (source.current !== "project" || !playing.current || session.current) return;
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
    if (!dirty && !personalEdit.dirty) return undefined;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, personalEdit.dirty]);

  // ---- editing -------------------------------------------------------------------------------------------------------------
  // The id of a project that was just created and not edited since: only such a project follows the Simple/Studio starting point.
  const freshProject = useRef<string>(undefined);
  const edit = useCallback((change: (current: StudioProject) => StudioProject) => {
    freshProject.current = undefined;
    const group=gesture.current||undefined
    setHistory(h=>h.present?remember(h,change(h.present),group):h);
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
      setAiError(t("Could not create the variant: {error}", { error: (error as Error).message }));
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
  const position = compiled && project && source.current === "project" && snapshot.phase !== "stopped"
    ? describePosition(compiled, snapshot.tick, project.transposeSemitones) : undefined;

  // The readouts of the transport always say something real: while playing, the sounding position; otherwise where the cursor is (the start, when stopped).
  const shown = compiled && project && !compilation.error
    ? describePosition(compiled, source.current === "project" ? snapshot.tick : 0, project.transposeSemitones) : undefined;

  function setSections(sections: StudioSection[], practiceLength?: number): boolean {
    if (!project || !document) return false;
    const proposed = describeTimeline(document.style, sections);
    if (simpleMode) {
      const length = practiceLength ?? timeline.at(-1)?.endBar ?? 8;
      const changedBars = practiceLength === undefined && sections.find(section => project.sections.some(before => before.id === section.id && before.bars !== section.bars));
      const fit = proposed.length && proposed.every(entry => entry.available && isPracticeSection(entry.section.type))
        ? fitLength(proposed, capabilities, length, changedBars ? changedBars.id : undefined)
        : { error: "Simple Mode needs an arrangement using available Mains and Fills." };
      if (fit.error !== undefined) { setSectionIssue(fit.error); return false; }
      sections = fit.sections;
    }
    setSectionIssue(undefined);
    edit(current => ({ ...current, sections,
      loop: current.loop.mode === "section" && !sections.some(section => section.id === current.loop.sectionId) ? { mode: simpleMode ? "song" : "off" } : current.loop }));
    return true;
  }
  function addSection(type: StudioSectionType, index?: number) {
    const capability = capabilities.find(item => item.type === type);
    if (!project || !capability || (simpleMode && !isPracticeSection(type))) return;
    const id = newId(type);
    const bars = simpleMode ? 1 : Math.max(1, Math.min(64, project.globalProgression.length));
    const created: StudioSection = { id, type, ...(capability.flexible ? { bars } : {}), repeat: 1, progression: [] };
    const at = index === undefined ? project.sections.length : Math.max(0, Math.min(project.sections.length, index));
    if (setSections([...project.sections.slice(0, at), created, ...project.sections.slice(at)], undefined)) setSelected(id);
  }
  /** Simple Mode · Loop Length: the Timeline itself becomes N bars (the loop that plays is the Timeline). Nothing is removed. */
  function setLoopLength(bars: number) {
    if (!project || !document || session.current || !isLoopLength(bars) || timeline.at(-1)?.endBar === bars) return;
    setSections([...project.sections], bars);
  }
  // ---- transport -------------------------------------------------------------------------------------------------------------
  function play() {
    if (!heardScore || !project || !heardMixer || session.current) return;
    if (source.current === "preview") {
      player.stop();
      setPreview(undefined);
    }
    source.current = "project";
    playing.current = heardScore;
    void player.play(heardScore, project.tempoBpm, heardMixer, loop);
  }
  function pause() {
    if (session.current) void finishRecording(player.currentTick);
    player.pause();
  }
  function stop() {
    if (session.current) void finishRecording(player.currentTick);
    player.stop();
    playing.current = undefined;
    source.current = "project";
    setPreview(undefined);
  }
  function seek(fraction: number) {
    if (!score || source.current !== "project") return;
    if (session.current) pause();
    player.seek(Math.floor(fraction * score.durationTicks / (score.beatTicks)) * score.beatTicks);
  }
  function seekTick(tick: number) {
    if (!score || source.current !== "project") return;
    if (session.current) pause();
    player.seek(Math.max(0, Math.min(score.durationTicks - 1, Math.round(tick))));
  }
  function seekSection(id: string) {
    const span = score?.sections.find(item => compiled?.owner.get(item.id) === id);
    if (!span) return;
    if (session.current) pause();
    player.seek(span.startTick);
  }

  // ---- recording tracks (R18) -------------------------------------------------------------------------------------------------
  const latestSet = useRef(trackSet);
  latestSet.current = trackSet;
  const reason = !project ? "Choose a Style to begin." : styleState.status === "blocked" ? "The project's Style cannot play." : !document ? "Loading the Style…" : compilation.error ? `Cannot play yet — ${compilation.error}` : undefined;
  const midiReady = midi.status === "ready" && !!midi.inputId;
  const audioReady = audioInput.status === "ready" && !!audioInput.stream;
  const armedTracks = trackSet.recTracks.filter(track => armed.has(track.id));
  const recordReason = reason ?? (!score ? "There is no backing track to record over." : armBlocked(trackSet, armed, { midi: midiReady, audio: audioReady }));
  // R20D: a missing input is not a reason to lock Record: the click itself asks the browser for the device (it needs a user gesture).
  const inputsMissing = armedTracks.some(track => track.kind === "midi" ? !midiReady : !audioReady);
  const recordLocked = reason ?? (!score ? "There is no backing track to record over." : armBlocked(trackSet, armed, { midi: true, audio: true }));
  const inputProblems = {
    midi: inputProblem({ kind: "midi", status: midi.status, devices: midi.inputs.length, errorName: midi.errorName, blockedByFrame: midi.status === "denied" && frameBlocks("midi") }, t),
    audio: inputProblem({ kind: "audio", status: audioInput.status, devices: audioInput.devices.length, errorName: audioInput.errorName, blockedByFrame: audioInput.status === "denied" && frameBlocks("audio") }, t),
  };
  /** Asks the browser for the device of a kind. Called inside a click, so the permission box can open. */
  const askInput = (kind: "midi" | "audio") => {
    if (kind === "midi") { if (midi.status !== "asking") void midi.connect(); }
    else if (audioInput.status !== "asking") void audioInput.connect();
  };
  const editTracks = useCallback((change: (set: TrackSet) => TrackSet) => {
    edit(current => ({ ...current, ...change({ recTracks: current.recTracks, clips: current.clips }) }));
  }, [edit]);

  /** Starts a recording run from the current position (after the count-in when it is on). Every armed track receives its own new clip. */
  async function startRecording() {
    if (session.current || !score || !project || !fullScore || !fullPlayed || recordReason) return;
    const midiTrack = armedTracks.find(track => track.kind === "midi");
    const audioTrack = armedTracks.find(track => track.kind === "audio");
    if (source.current === "preview") {
      player.stop();
      setPreview(undefined);
    }
    source.current = "project";
    player.pause();
    const fromTick = player.currentTick >= score.durationTicks ? 0 : player.currentTick;
    if (fromTick !== player.currentTick) player.seek(fromTick);
    let audio: Session["audio"];
    if (audioTrack) {
      let stream = audioInput.getStream();
      if (audioTrack.inputId && audioInput.deviceId !== audioTrack.inputId) stream = (await audioInput.setDeviceId(audioTrack.inputId)) ?? stream;
      if (!stream || stream.getAudioTracks()[0]?.readyState !== "live") {
        setNotice({ kind: "error", text: t("The audio input of \"{name}\" is not available. Check the device and press Allow microphone again.", { name: audioTrack.name }) });
        return;
      }
      let capture: AudioCapture;
      try {
        capture = await AudioCapture.start(await player.audioContext(), stream, maxTakeSeconds);
      } catch (error) {
        setNotice({ kind: "error", text: t("Could not start recording: {error}", { error: (error as Error).message }) });
        return;
      }
      stream.getAudioTracks()[0]?.addEventListener("ended", () => {
        const active = session.current;
        if (active?.audio) { active.note = { kind: "error", text: t("The audio input was disconnected. Recording stopped and what was recorded so far was kept.") }; pause(); }
      }, { once: true });
      audio = { track: audioTrack, capture, manualMs: audioLatencyMs, deviceLabel: audioInput.deviceName, compensationSeconds: 0 };
    }
    const stopTick = recordStopTick(loop, fromTick);
    session.current = {
      fromTick, tempoBpm: project.tempoBpm, ...(stopTick !== undefined ? { stopTick } : {}), started: false, ending: false,
      ...(midiTrack ? { midi: { track: midiTrack, inputId: midi.inputId, recorder: new PerformanceRecorder(stamp => player.tickAtPerformanceTime(stamp), latencyToTicks(latencyMs, secondsPerTick(project.tempoBpm))), inputName: midi.inputName } } : {}),
      ...(audio ? { audio } : {}),
    };
    setRec({ fromTick, notes: 0, seconds: 0, level: 0 });
    // Overdub: the backing and every clip recorded so far play while the new take is recorded. The take is heard live; nothing is replaced.
    const live = withRecTracks(score, trackSet, armedMidi);
    playing.current = live;
    if (stopTick !== undefined) setNotice({ kind: "info", text: t("Loop is on: recording stops at the end of the loop (bar {bar}). Earlier clips are never replaced.", { bar: Math.floor(stopTick / score.barTicks) + 1 }) });
    void player.play(live, project.tempoBpm, fullPlayed, undefined);
  }

  /** Ends the run: MIDI notes become a MIDI clip, the microphone take becomes an Audio clip. New clips only; earlier clips are never touched. */
  async function finishRecording(endTickRaw: number, limitTick?: number) {
    const active = session.current;
    if (!active || active.ending || !project) return;
    active.ending = true;
    session.current = undefined;
    setRec(undefined);
    releaseMonitors();
    const endTick = limitTick ?? (active.stopTick !== undefined ? Math.min(endTickRaw, active.stopTick) : endTickRaw);
    const added: Clip[] = [];
    const parts: string[] = [];
    const at = nowIso();
    if (active.midi) {
      const notes = active.midi.recorder.finish(endTick).filter(note => note.startTick < endTick);
      const clip = midiClipFromTake(active.midi.track, notes, endTick, { index: takeCount(latestSet.current, active.midi.track.id), recordedAt: at, ...(active.midi.inputName ? { inputName: active.midi.inputName } : {}) });
      if (clip) { added.push(clip); parts.push(t("{n} notes on \"{name}\"", { n: notes.length, name: active.midi.track.name })); }
      else parts.push(t("no notes played on \"{name}\"", { name: active.midi.track.name }));
    }
    if (active.audio) {
      const part = active.audio;
      const timing = part.timing;
      const nowSeconds = player.contextTime() ?? 0;
      const endSeconds = limitTick !== undefined && timing ? timing.anchor + (limitTick - timing.fromTick) * timing.secondsPerTick + part.compensationSeconds : nowSeconds;
      const captured = await part.capture.stop();
      const trimmed = timing ? trimCapture(captured, timing, part.compensationSeconds, endSeconds) : undefined;
      if (!trimmed) parts.push(`audio take on "${part.track.name}" too short to keep`);
      else {
        const id = newId("take");
        try {
          await takeStore.put(id, trimmed.samples, captured.sampleRate);
          setAssets(current => new Map(current).set(id, { samples: trimmed.samples, sampleRate: captured.sampleRate, buffer: bufferOf(trimmed.samples, captured.sampleRate) }));
          const compensationMs = Math.round(part.compensationSeconds * 1000);
          added.push({ kind: "audio", id: newId("clip"), trackId: part.track.id, name: `${part.track.name} · take ${takeCount(latestSet.current, part.track.id)}`, startTick: trimmed.startTick, assetId: id,
            tempoBpm: active.tempoBpm, sampleRate: captured.sampleRate, frames: trimmed.samples.length, compensationMs, recordedAt: at, ...(part.deviceLabel ? { deviceLabel: part.deviceLabel.slice(0, 120) } : {}) });
          const silent = peakOf(trimmed.samples) < 0.0005;
          parts.push(`${formatTime(trimmed.samples.length / captured.sampleRate)} of audio on "${part.track.name}" (offset ${compensationMs} ms compensated)${silent ? " — almost silent: check the microphone and input level" : ""}`);
        } catch (error) {
          setNotice({ kind: "error", text: t("Could not keep the audio take in this browser: {error}", { error: (error as Error).message }) });
          return;
        }
      }
    }
    if (added.length) {
      edit(current => {
        let next = { recTracks: current.recTracks, clips: current.clips } as TrackSet;
        for (const clip of added) if (next.recTracks.some(track => track.id === clip.trackId)) { try { next = addClip(next, clip); } catch { /* clip limit: reported below */ } }
        return { ...current, ...next };
      });
      setSelectedClip(added[0].id);
      setSelectedTrack(added[0].trackId);
    }
    const bar = Math.floor(active.fromTick / score!.barTicks) + 1;
    setNotice(active.note && !added.length ? active.note : { kind: active.note?.kind === "error" ? "error" : "ok", text: [parts.length ? t("Recorded {parts}", { parts: parts.join(", ") }) + (added.length ? " " + t("from bar {bar}", { bar }) : "") + "." : t("Nothing was recorded."), active.note?.text, added.length ? t("Press Save to keep them in the project.") : ""].filter(Boolean).join(" ") });
  }
  function cancelSession() {
    const active = session.current;
    session.current = undefined;
    setRec(undefined);
    releaseMonitors();
    if (active?.audio) void active.audio.capture.stop();
  }
  function toggleRecord() {
    if (session.current) pause();
    else if (recordReason && inputsMissing && !recordLocked) { for (const kind of new Set(armedTracks.map(track => track.kind))) if (kind === "midi" ? !midiReady : !audioReady) askInput(kind); }
    else void startRecording();
  }
  // The run ends with the music: at the end of the song, or when playback stops for any other reason.
  useEffect(() => {
    const active = session.current;
    if (!active) return;
    if (snapshot.phase === "playing" && !active.started) {
      active.started = true;
      if (active.audio) {
        const timing = player.runTiming();
        active.audio.timing = timing && { anchor: timing.anchor, secondsPerTick: timing.secondsPerTick, fromTick: timing.fromTick };
        active.audio.compensationSeconds = player.outputLatencySeconds() + audioInput.inputLatency() + active.audio.manualMs / 1000;
      }
    } else if (snapshot.phase === "stopped" || snapshot.phase === "paused") {
      if (active.started && !snapshot.error) void finishRecording(snapshot.phase === "stopped" && score ? score.durationTicks : player.currentTick, snapshot.phase === "stopped" && score ? score.durationTicks : undefined);
      else cancelSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.phase]);
  // Loop recording rule: one pass. Recording stops where the loop ends and says so; later passes can never replace a take.
  useEffect(() => {
    const active = session.current;
    if (!active || !active.started || active.stopTick === undefined || snapshot.tick < active.stopTick) return;
    active.note = { kind: "info", text: t("Recording stopped at the end of the loop; a new take never replaces an earlier one.") };
    const stopAt = active.stopTick;
    void finishRecording(stopAt, stopAt);
    player.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.tick]);
  // A device that disappears while recording stops the run safely; what was captured so far is kept.
  useEffect(() => {
    const active = session.current;
    if (active?.midi && !(midi.status === "ready" && midi.inputId === active.midi.inputId)) {
      active.note = { kind: "error", text: t("The MIDI keyboard was disconnected. Recording stopped and what you played was kept.") };
      pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [midi.status, midi.inputId]);
  // While it runs the level and the length are shown, and it stops at the length limit.
  useEffect(() => {
    if (!rec) return undefined;
    const meter = window.setInterval(() => {
      const active = session.current;
      if (!active) return;
      const seconds = active.audio ? active.audio.capture.seconds : Math.max(0, player.currentTick - active.fromTick) * secondsPerTick(active.tempoBpm);
      setRec(current => current && { ...current, notes: active.midi?.recorder.noteCount ?? 0, seconds, level: active.audio?.capture.takePeak() ?? 0 });
      if (active.audio && active.audio.capture.seconds >= maxTakeSeconds) pause();
    }, 100);
    return () => window.clearInterval(meter);
  }, [!!rec]); // eslint-disable-line react-hooks/exhaustive-deps
  // A tempo change would move the music under an audio recording: the run ends first.
  useEffect(() => { if (session.current?.audio) pause(); }, [project?.tempoBpm]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keys pressed on the MIDI keyboard: recorded while a run is going, and always heard through the first armed MIDI track.
  const monitors = useRef(new Map<number, Voice | undefined>());
  const pedal = useRef({ down: false, held: new Set<number>() });
  function releaseMonitors() {
    for (const voice of monitors.current.values()) player.monitorRelease(voice);
    monitors.current.clear();
    pedal.current = { down: false, held: new Set() };
  }
  const monitorStrip = armedTracks.find(track => track.kind === "midi");
  const monitorId = useRef<string | undefined>(undefined);
  monitorId.current = monitorStrip ? stripId(monitorStrip.id) : undefined;
  const onMidi = useRef<(message: MidiInputMessage) => void>(() => undefined);
  onMidi.current = (message: MidiInputMessage) => {
    const active = session.current?.midi;
    if (active) {
      active.recorder.receive(message);
      setRec(current => current && current.notes !== active.recorder.noteCount ? { ...current, notes: active.recorder.noteCount } : current);
    }
    const strip = monitorId.current;
    if (!strip) return;
    const [status = 0, key = 0, value = 0] = Array.from(message.data);
    const kind = status & 0xf0;
    if (kind === 0xb0 && key === 64) {
      const down = value >= 64;
      if (!down) for (const held of pedal.current.held) { player.monitorRelease(monitors.current.get(held)); monitors.current.delete(held); }
      pedal.current = { down, held: down ? pedal.current.held : new Set() };
    } else if (kind === 0x90 && value > 0) {
      player.monitorRelease(monitors.current.get(key));
      pedal.current.held.delete(key);
      monitors.current.set(key, player.monitor(strip, key, value));
    } else if (kind === 0x80 || kind === 0x90) {
      if (pedal.current.down) pedal.current.held.add(key);
      else { player.monitorRelease(monitors.current.get(key)); monitors.current.delete(key); }
    }
  };
  useEffect(() => {
    midi.listen(message => onMidi.current(message));
    return () => midi.listen(undefined);
  }, [midi.listen]); // eslint-disable-line react-hooks/exhaustive-deps
  // An armed MIDI track is loaded into the player as soon as it is armed, so its sound is heard on the first key (no need to press Play first).
  useEffect(() => {
    if (!armedMidi.size || !fullScore || !fullPlayed || !project || session.current || snapshot.phase === "playing" || snapshot.phase === "loading") return;
    void player.prepare(withRecTracks(fullScore, trackSet, armedMidi), project.tempoBpm, fullPlayed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armedMidi, fullScore]);

  function changeAudioLatency(ms: number) {
    setAudioLatencyMs(ms);
    try { window.localStorage.setItem(audioLatencyKey, String(ms)); } catch { /* the value still applies to this session */ }
  }
  function changeLatency(ms: number) {
    setLatencyMs(ms);
    try { window.localStorage.setItem(latencyKey, String(ms)); } catch { /* the value still applies to this session */ }
  }
  /**
   * Deletes the stored audio that no saved project uses any more (kept: the audio of the project on screen).
   * R20B · Nothing is deleted when a saved project cannot be read. The takes other open tabs hold are kept, and so is every take
   * written in the last 24 hours, so a recording another tab has not saved yet is never lost.
   */
  function tidyTakes(current: StudioProject | undefined) {
    let referenced: string[];
    if (projects.referencedAssets) {
      const saved = projects.referencedAssets();
      if (!saved.complete) return;
      referenced = [...saved.ids];
    } else {
      try { referenced = projects.list().flatMap(summary => [...usedAssets(projects.load(summary.id).clips)]); } catch { return; }
    }
    referenced.push(...heldTakes(), ...registry.othersInUse());
    void collectTakes(takeStore, referenced, current ? [...usedAssets(current.clips)] : [], { now: Date.now(), graceMs: takeGraceMs }).catch(() => undefined);
  }
  /** The takes this tab holds: Undo/Redo and the clip clipboard. */
  function heldTakes(): string[] {
    const held: string[] = [];
    for (const p of [...history.past, ...history.future, history.present]) if (p) held.push(...usedAssets(p.clips));
    held.push(...usedAssets(editor.copies));
    return held;
  }

  // ---- track and clip operations ------------------------------------------------------------------------------------------------
  function addRecTrack(kind: "midi" | "audio") {
    if (!project) return;
    try {
      const made = addTrack(trackSet, kind, kind === "audio" && audioInput.deviceId ? { inputId: audioInput.deviceId, inputLabel: audioInput.deviceName } : {});
      editTracks(() => made.set);
      setSelectedTrack(made.track.id);
      setSelectedClip(undefined);
    } catch (error) {
      setNotice({ kind: "error", text: (error as Error).message });
    }
  }
  const selectedRec = trackSet.recTracks.find(track => track.id === selectedTrack);
  const selectedClipData = trackSet.clips.find(clip => clip.id === selectedClip);
  function deleteTrack(id: string) {
    const track = trackSet.recTracks.find(item => item.id === id);
    if (!track || session.current) return;
    const count = trackSet.clips.filter(clip => clip.trackId === id).length;
    if (count && !window.confirm(`Delete track "${track.name}" and its ${count} clip${count === 1 ? "" : "s"}?`)) return;
    editTracks(set => removeTrack(set, id));
    setArmed(current => disarmTrack(current, id));
    setSolo(current => { const strip = stripId(id); if (!current.has(strip)) return current; const next = new Set(current); next.delete(strip); return next; });
    if (selectedTrack === id) { setSelectedTrack(undefined); setSelectedClip(undefined); }
  }
  function duplicateTrackById(id: string) {
    if (session.current) return;
    const made = duplicateTrack(trackSet, id);
    editTracks(() => made.set);
    if (made.track) setSelectedTrack(made.track.id);
  }
  /** R18B · the sound of a MIDI track is changed from its name on the Track List; the notes already recorded are kept. */
  function chooseSound(trackId: string, instrumentId: string) {
    editTracks(set => editTrack(set, trackId, { instrumentId }));
    setSoundPick(undefined);
  }
  /** Plays a short chord with the sound, only while nothing else plays (the engine has one set of loaded sounds at a time). */
  async function listenSound(trackId: string, instrumentId: string, note?:number,v=92) {
    if (!fullScore || !played || !project || busyPlayer || session.current || listening.current) return;
    listening.current = true;
    try {
      const probe = editTrack(trackSet, trackId, { instrumentId });
      await player.prepare(withRecTracks(score!, probe, new Set([trackId])), project.tempoBpm, mixerWithRecTracks(played, probe, solo));
      const voices = (note===undefined?[60,64,67]:[note]).map(key=>player.monitor(stripId(trackId),key,v));
      await new Promise(done => window.setTimeout(done, note===undefined?1300:260));
      for (const voice of voices) player.monitorRelease(voice);
    } catch (error) {
      setNotice({ kind: "error", text: (error as Error).message });
    } finally {
      listening.current = false;
    }
  }
  function toggleArm(id: string) {
    if (session.current) return;
    const turningOn = !armed.has(id);
    setArmed(current => current.has(id) ? disarmTrack(current, id) : armTrack(trackSet, current, id));
    setSelectedTrack(id);
    // R20D: the first Arm is the click that asks the browser for the device. Already allowed (even with no device yet): nothing to ask.
    const kind = trackSet.recTracks.find(track => track.id === id)?.kind;
    if (turningOn && kind) {
      const status = kind === "midi" ? midi.status : audioInput.status;
      if (status === "idle" || status === "denied") askInput(kind);
    }
  }
  function toggleTrackMute(id: string) { editTracks(set => ({ ...set, recTracks: set.recTracks.map(track => track.id === id ? { ...track, mix: { ...track.mix, mute: !track.mix.mute } } : track) })); }
  function toggleTrackSolo(id: string) {
    const strip = stripId(id);
    setSolo(current => { const next = new Set(current); if (next.has(strip)) next.delete(strip); else next.add(strip); return next; });
  }
  function nudgeClip(ms: number) {
    if (!selectedClipData || !project) return;
    editTracks(set => moveClip(set, selectedClipData.id, selectedClipData.startTick + ms / 1000 / secondsPerTick(project.tempoBpm)));
  }
  const zoom = useMemo(() => ({
    in: () => setPxPerBar(value => Math.min(zoomRange[1], Math.round(value * zoomStep))),
    out: () => setPxPerBar(value => Math.max(zoomRange[0], Math.round(value / zoomStep))),
    fit: () => {
      const scroller = globalThis.document.querySelector<HTMLElement>('[data-testid="track-scroll"]');
      const bars = Math.max(1, timeline.reduce((sum, entry) => sum + entry.bars, 0));
      if (scroller) setPxPerBar(Math.max(zoomRange[0], Math.min(zoomRange[1], Math.floor((scroller.clientWidth - measureHead(scroller) - 24) / bars))));
    },
  }), [timeline]);

  // ---- library -----------------------------------------------------------------------------------------------------------------
  async function previewStyle(summary: PublishedSummary) {
    try {
      const published = await catalog.getPublished(summary.styleId);
      const section = describeSections(published.document.style).find(item => !item.empty && item.id.startsWith("main"));
      if (!section) throw new Error(t("Style này chưa có đoạn Main để nghe thử."));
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
  function prepareSimple(next: StudioProject, style: PlaybackDocument["style"], reset: boolean, length = 8): StudioProject {
    const entries = describeTimeline(style, next.sections);
    const result = reset ? practiceSections(style)
      : entries.every(entry => entry.available && isPracticeSection(entry.section.type))
        ? fitLength(entries, sectionCapabilities(style), length)
        : { error: "Open Studio Mode to keep sections unavailable in Simple Mode." };
    if (result.error !== undefined) throw new Error(result.error);
    return { ...next, sections: result.sections, loop: next.loop.mode === "section" ? { mode: "song" } : next.loop };
  }
  async function chooseStyle(summary: PublishedSummary, silent = false) {
    if (!silent && project && personalEdit.dirty && !window.confirm(t("Unsaved note changes will be lost. Continue?"))) return;
    try {
      const published = await catalog.getPublished(summary.styleId);
      const choice: PublishedChoice = { styleId: published.styleId, revision: published.revision, categoryName: published.categoryName, contentHash: published.contentHash, document: published.document };
      if (!project) {
        const created = createProject(choice, nowIso(), undefined, ui.mode);
        const next = simpleMode ? prepareSimple(created, published.document.style, true) : created;
        freshProject.current = next.id;
        setProject(next);
        setSavedKey(undefined);
        setSelected(undefined);
      } else if (project.style.styleId === published.styleId && project.style.revision === published.revision) {
        // The project already uses exactly this Style: nothing to change, nothing to announce.
      } else {
        const sameMeter = project.style.meter.numerator === published.document.meta.meter.numerator && project.style.meter.denominator === published.document.meta.meter.denominator;
        const question = project.style.styleId === published.styleId
          ? t("Move the project to revision {revision} of the Style “{name}”? Chords, structure and mixer are kept.", { revision: published.revision, name: published.document.meta.name })
          : t("Change the project's Style to “{name}”?", { name: published.document.meta.name }) + " " + (sameMeter ? t("Chords and structure are kept; the mixer goes back to the new Style's mix.") : t("The new Style has another time signature: chords and structure follow the new Style."));
        if (!silent && !window.confirm(question)) return;
        stopPreview();
        stop();
        const next = switchStyle(project, choice, nowIso());
        setProject(simpleMode ? prepareSimple(next, published.document.style, !sameMeter, timeline.at(-1)?.endBar) : next);
        setSolo(new Set());
      }
      if (preview) stopPreview();
      setDialog(undefined);
    } catch (error) {
      setNotice({ kind: "error", text: describeError(error).message });
    }
  }
  /** R24 · A new revision of the student's own Style was saved: the project moves to it (like "Use latest revision", without asking). */
  async function adoptSavedRevision(saved: SavedRevision) {
    if (!project) return;
    const published = await catalog.getPublished(saved.styleId);
    stop();
    const next = switchStyle(project, { styleId: published.styleId, revision: published.revision, categoryName: published.categoryName, contentHash: published.contentHash, document: published.document }, nowIso());
    setProject(next);
    setNotice({ kind: "ok", text: t("Saved version r{revision} of your Style. Press Save to keep the project on it.", { revision: published.revision }) });
  }
  /** R24 · "Edit as My Style": the copy was made, the project moves to it and note editing opens. */
  async function personalCreated(styleId: string) {
    editAfterCreate.current = false;
    personalEdit.startFor(styleId);
    await chooseStyle({ styleId } as PublishedSummary, true);
  }
  async function useNewestRevision() {
    if (!project) return;
    try {
      const published = await catalog.getPublished(project.style.styleId);
      stop();
      const next = switchStyle(project, { styleId: published.styleId, revision: published.revision, categoryName: published.categoryName, contentHash: published.contentHash, document: published.document }, nowIso());
      setProject(simpleMode ? prepareSimple(next, published.document.style, false, timeline.at(-1)?.endBar) : next);
      setNotice({ kind: "info", text: t("The project now uses revision {revision}. Press Save to keep the change.", { revision: published.revision }) });
    } catch (error) {
      setNotice({ kind: "error", text: describeError(error).message });
    }
  }

  // ---- projects --------------------------------------------------------------------------------------------------------------
  const confirmLeave = () => {
    if (personalEdit.dirty && !window.confirm(t("Unsaved note changes will be lost. Continue?"))) return false;
    if (dirty && !window.confirm(t("The current project has unsaved changes. Discard them?"))) return false;
    if (personalEdit.dirty) personalEdit.drop();
    return true;
  };
  function save(copy = false) {
    if (!project) return;
    try {
      const at = nowIso();
      const next: StudioProject = copy ? { ...project, id: newId("project"), title: `${project.title} (copy)`, createdAt: at, updatedAt: at } : { ...project, updatedAt: at };
      projects.save(next);
      freshProject.current = undefined;
      if(copy)setProject(next);else setHistory(h=>({...h,present:next}));
      setSavedKey(keyOf(next));
      tidyTakes(next);
      setNotice({ kind: "ok", text: t(copy ? "Saved a copy “{title}” on this device (not on the server)." : "Saved “{title}” on this device (not on the server).", { title: next.title }) });
    } catch (error) {
      setNotice({ kind: "error", text: (error as Error).message });
    }
  }
  /** An audio asset cached as "missing" may have been written since (an import): ask the store again. */
  function forgetAssets(loaded: StudioProject) {
    const ids = usedAssets(loaded.clips);
    setAssets(current => { const next = new Map(current); for (const id of ids) next.delete(id); return next; });
    setArmed(new Set());
    setSelectedTrack(undefined);
    setSelectedClip(undefined);
  }
  function openList() {
    setList(projects.list());
    setLegacyList(legacyProjects?.list() ?? []);
    setDialog("open");
  }
  /**
   * R20B · Copies a project saved before R20B (no account) into this account, with its recordings. The original stays where it is,
   * untouched, so whoever made it can still copy it into their own account.
   */
  async function copyLegacy(summary: ProjectSummary) {
    if (!legacyProjects) return;
    try {
      const original = legacyProjects.load(summary.id);
      const legacyTakes = typeof indexedDB !== "undefined" ? new DeviceTakeStore(indexedDB, takeDatabaseName()) : undefined;
      const { text } = await projectFileWithAssets(original, legacyTakes);
      const at = nowIso();
      const { project: copy, missing } = await readProjectFileWithAssets(text, newId("project"), at, takeStore);
      projects.save({ ...copy, createdAt: original.createdAt });
      setList(projects.list());
      setNotice({ kind: missing.length ? "error" : "ok", text: [t("Copied “{title}” into your projects.", { title: summary.title }),
        missing.length ? t("{n} audio recordings are missing from the file and from this device.", { n: missing.length }) : ""].filter(Boolean).join(" ") });
    } catch (error) {
      setNotice({ kind: "error", text: (error as Error).message });
    }
  }
  function checkOpenedMode(loaded: StudioProject) {
    setSectionIssue(undefined);
    if (!simpleMode) return;
    const sameStyle = project?.style.styleId === loaded.style.styleId && project?.style.revision === loaded.style.revision;
    const entries = sameStyle && document ? describeTimeline(document.style, loaded.sections) : [];
    if (loaded.loop.mode === "section" || !isLoopLength(entries.at(-1)?.endBar ?? 0) ||
        entries.some(entry => !entry.available || !isPracticeSection(entry.section.type))) {
      ui.setMode("studio");
    }
  }
  function openProject(id: string) {
    if (!confirmLeave()) return;
    try {
      const loaded = projects.load(id);
      stop();
      forgetAssets(loaded);
      checkOpenedMode(loaded);
      setProject(loaded);
      setRecheck(value => value + 1);
      setSavedKey(keyOf(loaded));
      setSolo(new Set());
      setSelected(undefined);
      setDialog(undefined);
      setNotice({ kind: "info", text: t("Opened “{title}”.", { title: loaded.title }) });
    } catch (error) {
      setNotice({ kind: "error", text: (error as Error).message });
    }
  }
  function removeProject(summary: ProjectSummary) {
    if (!window.confirm(t("Delete the project “{title}” from this device? This cannot be undone.", { title: summary.title }))) return;
    projects.remove(summary.id);
    setList(projects.list());
    tidyTakes(project);
    if (project?.id === summary.id) setSavedKey(undefined);
  }
  function newProject() {
    if (!confirmLeave()) return;
    stop();
    if (project && document && styleState.status === "ready") {
      const created = createProject({ styleId: project.style.styleId, revision: project.style.revision, categoryName: styleState.categoryName, contentHash: styleState.contentHash, document }, nowIso(), undefined, ui.mode);
      let next = created;
      try { if (simpleMode) next = prepareSimple(created, document.style, true); }
      catch (error) { setSectionIssue((error as Error).message); return; }
      freshProject.current = next.id;
      setProject(next);
    } else setProject(undefined);
    setSavedKey(undefined);
    setSolo(new Set());
    setSelected(undefined);
  }
  async function importFile(file: File) {
    if (!confirmLeave()) return;
    try {
      checkProjectSize(file.size);
      const { project: loaded, missing } = await readProjectFileWithAssets(await file.text(), newId("project"), nowIso(), takeStore);
      stop();
      forgetAssets(loaded);
      checkOpenedMode(loaded);
      setProject(loaded);
      setRecheck(value => value + 1);
      setSavedKey(undefined);
      setSolo(new Set());
      setNotice({ kind: missing.length ? "error" : "info", text: [t("Opened the file \"{name}\".", { name: file.name }) + (usedAssets(loaded.clips).size - missing.length > 0 ? " " + t("{n} audio recordings are inside.", { n: usedAssets(loaded.clips).size - missing.length }) : ""), t("Press Save to keep the project on this device."), missing.length ? t("{n} audio recordings are missing from the file and from this device.", { n: missing.length }) : ""].filter(Boolean).join(" ") });
    } catch (error) {
      setNotice({ kind: "error", text: (error as Error).message === "pcm-size"
        ? (lang === "vi" ? "Âm thanh vượt 96 MiB." : "PCM audio exceeds 96 MiB.")
        : (error as Error).message === "project-size"
          ? (lang === "vi" ? "Tệp dự án vượt 200 MB." : "Project file exceeds 200 MB.")
          : (error as Error).message });
    }
  }

  // ---- exports ---------------------------------------------------------------------------------------------------------------
  /** The backing alone is exactly the R07 export. "all" is what Studio Mode hears: the backing and every recording track, with the mixer. */
  function partOf(part: WavPart) {
    return part === "accompaniment" ? { target: score, mixer: played, clips: undefined } : { target: fullScore, mixer: fullPlayed, clips: mixClips };
  }
  const mixClips = useMemo((): ExportClip[] => project ? playableClips.flatMap(clip => {
    const asset = assets.get(clip.assetId);
    return asset && "samples" in asset ? [{ samples: clipSamples.get(clip.id)!, sampleRate: asset.sampleRate, startSeconds: clip.startTick * secondsPerTick(project.tempoBpm), trackId: stripId(clip.trackId) }] : [];
  }) : [], [playableClips, assets, project?.tempoBpm]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasTracks = !simpleMode && trackSet.clips.length > 0;
  /** Audio clips that cannot be in a mixdown: wrong tempo, or their samples are not on this device. */
  const unheardClips = !simpleMode ? audioClips.filter(clip => !playableClips.includes(clip)) : [];
  async function exportWav(part: WavPart = "accompaniment") {
    const { target, mixer, clips } = partOf(part);
    if (!target || !project || !mixer) return;
    const format = audioFormat;
    const name = formatLabel[format];
    setBusy(t("Exporting {name}…", { name }));
    try {
      const song = { ...target, tempoBpm: project.tempoBpm };
      const skipped = part === "all" && unheardClips.length ? ` ${t("Not in the mix: {names}.", { names: unheardClips.map(clip => `"${clip.name}"`).join(", ") })}` : "";
      if (format === "mp3") {
        const { blob, seconds, kbps } = await renderMp3(song, mixer, clips, done => setBusy(t("Encoding MP3… {percent}%", { percent: Math.round(done * 100) })), simpleMode);
        download(blob, `${safeFileBase(project.title)}${exportSuffix[part]}.mp3`);
        setNotice({ kind: "ok", text: t("Exported MP3 {what} ({time}, 44.1 kHz, {kbps} kbps stereo, {size} MB).", { what: t(exportName[part]), time: formatTime(seconds), kbps, size: (blob.size / 1048576).toFixed(1) }) + skipped });
      } else {
        const { blob, seconds } = await renderWav(song, mixer, clips, simpleMode);
        download(blob, `${safeFileBase(project.title)}${exportSuffix[part]}.wav`);
        setNotice({ kind: "ok", text: t("Exported WAV {what} ({time}, 44.1 kHz, 16-bit stereo).", { what: t(exportName[part]), time: formatTime(seconds) }) + skipped });
      }
    } catch (error) {
      setNotice({ kind: "error", text: t("Could not export {name}: {error}", { name, error: (error as Error).message }) });
    } finally {
      setBusy("");
      setDialog(undefined);
    }
  }
  function exportMid(part: WavPart = "accompaniment") {
    const { target, mixer } = partOf(part);
    if (!target || !project || !mixer || !compiled) return;
    const labels = new Map(timeline.map(entry => [entry.section.id, entry.label]));
    const result = exportMidi({ score: { ...target, tempoBpm: project.tempoBpm }, mixer, title: project.title, exactLength: simpleMode,
      sectionName: id => labels.get(compiled.owner.get(id) ?? id) ?? id });
    download(new Blob([new Uint8Array(result.bytes)], { type: "audio/midi" }), `${safeFileBase(project.title)}${exportSuffix[part]}.mid`);
    const audioNames = part === "all" ? trackSet.recTracks.filter(track => track.kind === "audio").map(track => track.name) : [];
    const silenced = result.leftOut.filter(item => !item.includes("Audio cannot be exported as MIDI"));
    setNotice({ kind: "ok", text: [t("Exported MIDI {what}: {tracks} tracks, {notes} notes.", { what: t(exportName[part]), tracks: result.tracks - 1, notes: result.notes }), silenced.length ? t("Left out (muted): {names}.", { names: silenced.join(", ") }) : "",
      audioNames.length ? t("Audio tracks are not in the MIDI file (audio cannot be exported as MIDI): {names}.", { names: audioNames.join(", ") }) : "", result.skippedHits.length ? t("Sounds without a GM key: {names}.", { names: result.skippedHits.join(", ") }) : ""].filter(Boolean).join(" ") });
    setDialog(undefined);
  }
  async function exportProjectFile() {
    if (!project) return;
    try {
      const { text, missing, assets: count } = await projectFileWithAssets(project, takeStore);
      download(new Blob([text], { type: "application/json" }), projectFileName(project));
      setNotice({ kind: missing.length ? "error" : "ok", text: [t("Exported the project file (.tkarranger.json) with {n} audio recordings inside.", { n: count }), missing.length ? t("{n} recordings are not on this device and could not be included.", { n: missing.length }) : t("Open it on any device with Import Project.")].join(" ") });
    } catch (error) {
      setNotice({ kind: "error", text: t("Could not export the project: {error}", { error: (error as Error).message }) });
    }
    setDialog(undefined);
  }

  // ---- panels ----------------------------------------------------------------------------------------------------------------
  const libraryPanel = <StudioLibrary protectedRevisions={studioProtectedRevisions} onCreated={editAfterCreate.current ? id => void personalCreated(id) : undefined} live={simpleMode} catalog={catalog} project={project??undefined} saveCurrent={dialog==="mySave"} browse={()=>setDialog("styles")} currentStyleId={project?.style.styleId} previewing={preview && busyPlayer ? preview.styleId : undefined}
    onPreview={summary => void previewStyle(summary)} onStopPreview={stopPreview} onChoose={summary => void chooseStyle(summary)} />;

  const simple = ui.mode === "simple";
  const mixerOpen = (mixerByMode[ui.mode] ?? (!simple && layout === "wide" ? "open" : "closed")) === "open";
  const toggleMixer = () => {
    const next = mixerOpen ? "closed" : "open";
    setMixerByMode(current => ({ ...current, [ui.mode]: next }));
    try { localStorage.setItem(mixerKey(ui.mode), next); } catch { /* session only */ }
  };
  // R20G: the Style name lives in the Arranger Track's name column (a button, like the sound button of a MIDI track); only warnings need a strip.
  const styleBanner = project && <div className="as-style-banner as-style-head" data-testid="style-banner" data-availability={styleState.status === "ready" ? styleState.availability : styleState.status}>
    <button type="button" className="as-style-btn" data-testid="style-name" aria-label={t("Style: {name}. Press to load another Style.", { name: project.style.name })} onClick={() => setDialog("styles")}>♪ {project.style.name}</button>
    <small className="as-style-info">{t("Rev {revision}", { revision: project.style.revision })} · {project.style.categoryName} · {meterLabel(project.style.meter)}{savedVariant.status === "active" && ` · ${t("AI variant")}`}</small>
    {styleState.status === "loading" && <small className="as-muted">{t("Loading…")}</small>}
  </div>;
  // R20N (owner 19–21/12): the Arranger Track name column shows only the Style name (a button that opens Load Style); revision, category and meter live elsewhere (meter in the Transport).
  const styleHeadInTrack = project && <div className="as-style-banner as-style-head" data-testid="style-banner" data-availability={styleState.status === "ready" ? styleState.availability : styleState.status} data-ai-variant={savedVariant.status === "active" ? "active" : undefined}>
    <button type="button" className="as-style-btn" data-testid="style-name" aria-label={savedVariant.status === "active" ? `${project.style.name} · ${t("AI variant")}` : project.style.name} onClick={() => setDialog("styles")}>♪ {project.style.name}</button>
  </div>;
  const styleNotices = project && ((styleState.status === "ready" && (styleState.availability === "superseded" || styleState.availability === "withdrawn")) || styleState.status === "blocked") ? <div className="as-style-notices" data-testid="style-notices">
    {styleState.status === "ready" && styleState.availability === "superseded" && <span className="as-warn" data-testid="style-superseded">{t("A newer revision exists; the project still uses the pinned revision {revision}.", { revision: project.style.revision })}
      <button type="button" className="as-ghost" onClick={() => void useNewestRevision()}>{t("Use latest revision")}</button></span>}
    {styleState.status === "ready" && styleState.availability === "withdrawn" && <span className="as-warn" data-testid="style-withdrawn">{t("The Style was removed from the library; the project still plays with the pinned revision {revision}.", { revision: project.style.revision })}</span>}
    {styleState.status === "blocked" && <span className="as-error" role="alert" data-testid="style-blocked">{styleState.code === "revoked"
      ? t("Revision {revision} of this Style was revoked and cannot be played.", { revision: project.style.revision }) : styleState.message}
      {styleState.newer ? <button type="button" className="as-ghost" onClick={() => void useNewestRevision()}>{t("Switch to revision {revision}", { revision: styleState.newer.revision })}</button> : " " + t("Choose another Style with File ▸ Load Style; your chords and structure are kept.")}</span>}
  </div> : null;

  const totalBars = timeline.reduce((sum, entry) => sum + entry.bars, 0);
  // The Section blocks are drawn in the Arranger lane; the Available Sections buttons add to it (click, or drag to a place).
  const sectionDrag = useSectionDrag({ entries: timeline, capabilities: simpleMode ? capabilities.filter(item => isPracticeSection(item.type)) : capabilities, selected, onSelect: setSelected, onChange: setSections, onAdd: addSection, totalBars,
    totalSeconds, playingSection: position?.sectionId, onSeekSection: seekSection,
    onOpen: (id, anchor) => { setChordPop(undefined); setSoundPick(undefined); setSectionPop({ id, anchor }); } });

  // ---- R18B · the Chord Track is edited where it is drawn ------------------------------------------------------------------------
  const meter = project?.style.meter;
  const units = meter?.numerator ?? 4;
  const barSrc = useMemo(() => project ? barSources(timeline, project) : [], [timeline, project]);
  const blocks = useMemo(() => project ? chordBlocks(barSrc, project, units) : [], [barSrc, project, units]);
  const applyScope = (_scope: ChordScope, bars: ChordBar[]) => edit(current => ({ ...current, globalProgression: bars }));
  const chordAt = (selection: { scope: ChordScope; index: number; position: number } | undefined) =>
    project && selection ? progressionOf(project, selection.scope)[selection.index]?.chords.find(chord => chord.position === selection.position) : undefined;
  const selectedChord = chordAt(chordSel);
  function openChordBar(bar: number, anchor: DOMRect, position?: number) {
    const src = barSrc[bar - 1];
    if (!src?.harmonic || rec) return;
    setSectionPop(undefined); setSoundPick(undefined);
    setChordPop({ bar, anchor: { left: anchor.left, top: anchor.top, bottom: anchor.bottom }, ...(position !== undefined ? { position } : {}) });
    setChordSel(position !== undefined ? { scope: src.scope, index: src.index, position } : undefined);
    setSelectedClip(undefined);
  }
  function moveChordBlock(block: ChordBlock, bar: number, position: number) {
    const src = barSrc[bar - 1];
    if (!project || !meter || !src?.harmonic) return;
    if (!sameScope(src.scope, block.scope)) {
      setNotice({ kind: "info", text: t("A chord moves inside its own chord loop. To put it in another Section, Copy it and Paste it there.") });
      return;
    }
    const done = moveChord(progressionOf(project, block.scope), { index: block.index, position: block.position }, { index: src.index, position }, meter);
    if (done.error !== undefined) { setNotice({ kind: "error", text: done.error }); return; }
    applyScope(block.scope, done.bars);
    setChordSel({ scope: block.scope, index: src.index, position });
    setChordPop(undefined);
  }
  function chordCopy(cut = false) {
    if (!selectedChord || !chordSel || !project || !meter) return;
    setChordClip(selectedChord.symbol);
    setNotice({ kind: "info", text: t(cut ? "Cut {chord}. Move the playhead and press Paste." : "Copied {chord}. Move the playhead and press Paste.", { chord: selectedChord.symbol }) });
    if (cut) chordDelete();
  }
  function chordDelete() {
    if (!selectedChord || !chordSel || !project || !meter) return;
    const done = removeChordAt(progressionOf(project, chordSel.scope), chordSel.index, chordSel.position, meter);
    if (done.error !== undefined) { setNotice({ kind: "error", text: done.error }); return; }
    applyScope(chordSel.scope, done.bars);
    setChordSel(undefined);
  }
  function chordDuplicate() {
    if (!selectedChord || !chordSel || !project || !meter) return;
    const bars = progressionOf(project, chordSel.scope);
    const free = nextFreeBeat(bars[chordSel.index], chordSel.position, units);
    if (free === undefined) { setNotice({ kind: "error", text: t("Every beat of this bar already has a chord.") }); return; }
    const done = putChord(bars, chordSel.index, free, selectedChord.symbol, meter);
    if (done.error !== undefined) { setNotice({ kind: "error", text: done.error }); return; }
    applyScope(chordSel.scope, done.bars);
    setChordSel({ ...chordSel, position: free });
  }
  /** Paste puts the copied chord at the playhead: the bar and beat where it is now (the next free beat when that one is taken). */
  function chordPaste() {
    if (!chordClip || !project || !meter || !score) return;
    const tick = Math.max(0, Math.min(score.durationTicks - 1, Math.round(player.currentTick)));
    const bar = Math.floor(tick / score.barTicks) + 1;
    const src = barSrc[bar - 1];
    if (!src?.harmonic) { setNotice({ kind: "error", text: t("Bar {bar} has no chords (it is a drum-only Section). Move the playhead to another bar.", { bar }) }); return; }
    const bars = progressionOf(project, src.scope);
    const beat = Math.min(units, Math.floor(tick % score.barTicks / meterUnitTicks(meter)) + 1);
    const taken = bars[src.index]?.chords.some(chord => chord.position === beat);
    const position = taken ? nextFreeBeat(bars[src.index], beat, units) : beat;
    if (position === undefined) { setNotice({ kind: "error", text: t("Every beat of this bar already has a chord.") }); return; }
    const done = putChord(bars, src.index, position, chordClip, meter);
    if (done.error !== undefined) { setNotice({ kind: "error", text: done.error }); return; }
    applyScope(src.scope, done.bars);
    setChordSel({ scope: src.scope, index: src.index, position });
  }
  const popSource = chordPop ? barSrc[chordPop.bar - 1] : undefined;
  const popBars = popSource && project ? progressionOf(project, popSource.scope) : [];
  const quickBars = project ? progressionOf(project) : [];

  const chordLane: ChordLaneProps | undefined = project && meter ? {
    blocks, bars: barSrc, units, onQuick: () => { setChordPop(undefined); setQuickOpen(true); },
    ...(chordSel ? { selected: { scope: scopeKey(chordSel.scope), index: chordSel.index, position: chordSel.position } } : {}),
    ...(score && source.current === "project" && snapshot.phase !== "stopped" ? { playingUnit: snapshot.tick / meterUnitTicks(meter) } : {}),
    heard: symbol => heardSymbol(symbol, project.transposeSemitones), onOpen: openChordBar, onMove: moveChordBlock,
  } : undefined;

  const kindOfStrip = (trackId: string) => {
    const owner = trackSet.recTracks.find(track => stripId(track.id) === trackId);
    return owner ? owner.kind : "arranger" as const;
  };
  const recStyleTracks = useMemo(() => simpleMode ? [] : trackSet.recTracks.map(track => ({ id: stripId(track.id), role: track.kind === "midi" ? "live" : "audio", label: track.name,
    instrumentId: track.kind === "midi" ? track.instrumentId ?? "piano" : "audio-take" })), [trackSet, simpleMode]);
  const stripTracks = document ? [...document.style.tracks, ...recStyleTracks] : [];
  const stripMixer = heard ? (simpleMode ? heard : mixerWithRecTracks(heard, trackSet, solo)) : undefined;
  const mixerPanel = project && document && stripMixer ? <StudioMixer
    tracks={stripTracks} mixer={stripMixer} outOfRange={outOfRange} customized={!!project.mixer} levels={levels}
    kindOf={simpleMode ? undefined : kindOfStrip} colorOf={(id, index) => trackSet.recTracks.find(track => stripId(track.id) === id)?.color ?? trackColor(index)}
    onTrack={(trackId, change) => { const owner = trackSet.recTracks.find(track => stripId(track.id) === trackId);
      if (owner) editTracks(set => editTrack(set, owner.id, { mix: { ...owner.mix, ...change } }));
      else edit(current => ({ ...current, mixer: changeTrackMix(document, current, trackId, change) })); }}
    onSolo={trackId => setSolo(current => { const next = new Set(current); if (next.has(trackId)) next.delete(trackId); else next.add(trackId); return next; })}
    onMaster={gainDb => edit(current => ({ ...current, mixer: changeMasterGain(document, current, gainDb) }))}
    tabs={!simpleMode} onBus={change => edit(current => ({ ...current, mixer: changeArrangerBus(document, current, change) }))}
    onBusSolo={() => setSolo(current => { const next = new Set(current); if (next.has(arrangerBusId)) next.delete(arrangerBusId); else next.add(arrangerBusId); return next; })}
    onReset={() => edit(current => { const { mixer: _dropped, ...rest } = current; return rest; })} onClearClip={clear} />
    : <div className="as-mixer"><div className="as-panel-head"><h2>{t("Mixer")}</h2></div><p className="as-empty">{t("Choose a Style to see its tracks.")}</p></div>;

  const barSize=score?.barTicks??(project?meterBarTicks(project.style.meter):1920)
  const goHistory=(redo:boolean)=>{if(rec)return;if(busyPlayer)stop();setHistory(h=>travel(h,redo))}
  const editor=useRecordingEditor({
    set:trackSet,selected:selectedClip,track:selectedTrack,projectId:project?.id,bar:barSize,spt:secondsPerTick(project?.tempoBpm??100),
    tick:snapshot.tick,snapOn,locked:!!rec,edit:editTracks,select:id=>{setSelectedClip(id);if(id)setChordSel(undefined)},selectTrack:setSelectedTrack,
    sample:c=>clipSamples.get(c.id),
    audition:(key,v)=>{if(selectedRec?.instrumentId)void listenSound(selectedRec.id,selectedRec.instrumentId,key,v)},seek:seekTick,
    undo:personalEdit.on?(personalEdit.canUndo&&!rec?personalEdit.undo:undefined):history.past.length&&!rec?()=>goHistory(false):undefined,redo:personalEdit.on?(personalEdit.canRedo&&!rec?personalEdit.redo:undefined):history.future.length&&!rec?()=>goHistory(true):undefined,toggleSnap:()=>setSnapOn(!snapOn)
  })
  // R20B · tells the other open tabs of this account which recordings this tab holds (refreshed while open, cleared on close).
  const heldKey = [...new Set(heldTakes())].sort().join("|");
  useEffect(() => {
    const ids = heldKey ? heldKey.split("|") : [];
    registry.publish(ids);
    const timer = window.setInterval(() => registry.publish(ids), registryRefreshMs);
    return () => window.clearInterval(timer);
  }, [heldKey, registry]);
  useEffect(() => {
    const gone = () => registry.clear();
    window.addEventListener("pagehide", gone);
    return () => { window.removeEventListener("pagehide", gone); registry.clear(); };
  }, [registry]);
  const trackAreaPanel = project && document && chordLane && <TrackArea editing={editor} simple={simple} styleHead={styleHeadInTrack} chordLane={chordLane} sections={<><SectionPalette ctl={sectionDrag} />
    {sectionIssue && <span role="status" tabIndex={0} className="as-warn" data-tip="Loop Length" data-tip-body={sectionIssue} aria-label={sectionIssue}>⚠</span>}</>}
    loopLength={{ bars: totalBars, options: loopLengths, onPick: setLoopLength }}
    totalBars={totalBars} barTicks={score?.barTicks ?? meterBarTicks(project.style.meter)} beatTicks={score?.beatTicks ?? meterUnitTicks(project.style.meter)} pxPerBar={pxPerBar}
    tick={source.current === "project" ? snapshot.tick : 0} playing={snapshot.phase === "playing"} loop={loop}
    onSeekTick={seekTick} arranger={<SectionStrip ctl={sectionDrag} pxPerBar={pxPerBar} />}
    tracks={simple ? noRecTracks : trackSet.recTracks} clips={simple ? noClips : trackSet.clips} secondsPerTick={secondsPerTick(project.tempoBpm)} tempoBpm={project.tempoBpm}
    samplesOf={clip => { const asset = assets.get(clip.assetId); return !asset ? undefined : "samples" in asset ? clipSamples.get(clip.id) : "missing"; }}
    armed={armed} solo={solo} muted={id => !!trackSet.recTracks.find(track => track.id === id)?.mix.mute} selectedTrack={selectedTrack} selectedClip={selectedClip} levels={levels}
    recording={rec && score ? { fromTick: rec.fromTick, trackIds: new Set(armedTracks.map(track => track.id)) } : undefined} recordingNow={!!rec}
    snapTicks={editor.step} snapOn={snapOn} onSnap={setSnapOn} inspectorOpen={inspectorOpen} onInspector={setInspectorOpen}
    onSelectTrack={id => { setSelectedTrack(id); }} onSelectClip={id => { setSelectedClip(id); if (id) setChordSel(undefined); }} onArm={toggleArm} inputProblems={inputProblems} onRetryInput={askInput} onMute={toggleTrackMute} onSolo={toggleTrackSolo}
    onMoveClip={editor.move} onAddTrack={addRecTrack}
    onMoveTrack={(id, offset) => editTracks(set => moveTrack(set, id, set.recTracks.findIndex(track => track.id === id) + offset))} zoom={zoom}
    onPickSound={(trackId, anchor) => { setChordPop(undefined); setSectionPop(undefined); setSoundPick({ trackId, anchor }); }}
    onRenameTrack={(id, name) => editTracks(set => editTrack(set, id, { name }))} onColorTrack={(id, color) => editTracks(set => editTrack(set, id, { color }))}
    onDuplicateTrack={duplicateTrackById} onDeleteTrack={deleteTrack} />;
  const inspectorPanel = project && !simple && inspectorOpen && <TrackInspector track={selectedRec} clip={selectedClipData} onMidiSettings={() => setDialog("midi")} midiConnected={midi.status === "ready" && !!midi.inputId} audio={audioInput}
    armed={!!selectedRec && armed.has(selectedRec.id)} recording={!!rec} barTicks={score?.barTicks ?? meterBarTicks(project.style.meter)} beatTicks={score?.beatTicks ?? 480}
    secondsPerTick={secondsPerTick(project.tempoBpm)} tempoBpm={project.tempoBpm} audioOffsetMs={audioLatencyMs} onAudioOffset={changeAudioLatency}
    onEditTrack={edits => selectedRec && editTracks(set => editTrack(set, selectedRec.id, edits))} onArm={() => selectedRec && toggleArm(selectedRec.id)}
    onRenameClip={name => selectedClipData && editTracks(set => renameClip(set, selectedClipData.id, name))}
    onNudgeClip={nudgeClip} onDuplicateClip={()=>editor.action("duplicate")} onDeleteClip={()=>editor.action("delete")} onClose={() => setInspectorOpen(false)} />;

  // ---- R17 · workstation pieces: all of them read and write the one project state above --------------------------------------------
  /** Changing mode never rewrites a project; only a brand-new, untouched one moves to the other mode's starting point. */
  function changeMode(mode: "simple" | "studio") {
    if (mode === ui.mode || rec || busy) return;
    if (mode === "simple" && personalEdit.on) {
      if (personalEdit.dirty && !window.confirm(t("Unsaved note changes will be lost. Continue?"))) return;
      personalEdit.drop();
    }
    if (mode === "simple" && busyPlayer && trackSet.clips.length) stop();
    setSectionIssue(undefined);
    const original = studioReturn.current;
    if (mode === "studio" && project?.id === original?.practiceId && original) {
      if (!confirmLeave()) return;
      stop();
      setProject(original.studio);
      setSavedKey(keyOf(original.studio));
      setSelected(undefined);
      studioReturn.current = undefined;
    } else if (project && document) {
      try {
        if (!busyPlayer && freshProject.current === project.id && isStartOf(project, document.style, ui.mode)) {
          const next = applyStart(project, document.style, mode);
          setProject(mode === "simple" ? prepareSimple(next, document.style, true) : next);
        } else if (mode === "simple" && (!isLoopLength(totalBars) || timeline.some(entry => !isPracticeSection(entry.section.type) || !entry.available))) {
          const next = prepareSimple(applyStart(project, document.style, "simple"), document.style, true);
          if (!window.confirm(t("Save the Studio project and open a separate eight-bar practice copy?"))) return;
          projects.save(project);
          stop();
          const id = newId("project");
          studioReturn.current = { practiceId: id, studio: project };
          setProject({ ...next, id, title: `${project.title.slice(0, 100)} (practice)`, harmonyMode: "global" });
          setSavedKey(undefined);
          setSelected(undefined);
        } else if (mode === "simple" && project.loop.mode === "section") {
          setProject({ ...project, loop: { mode: "song" } });
        }
      } catch (error) { setNotice({ kind: "error", text: (error as Error).message }); return; }
    } else if (project && mode === "simple") {
      return;
    }
    if (mode === "simple") {
      setAiOpen(false);
      setCandidate(undefined);
      setDialog(undefined);
      setWorkTab("song");
    }
    ui.setMode(mode);
  }
  const editorChords = useMemo(() => editorChordsOf(project), [project]);
  const playingType = position ? timeline.find(entry => entry.section.id === position.sectionId)?.section.type : undefined;
  const editorPlay = (type: StudioSectionType) => {
    const entry = timeline.find(item => item.section.type === type);
    if (entry) { seekSection(entry.section.id); setSelected(entry.section.id); if (!busyPlayer) play(); }
    else if (capabilities.some(item => item.type === type)) addSection(type);
  };
  const studioEditorOpen = ui.mode === "studio" && workTab === "editor";
  const editorPane = project && document && studioEditorOpen ? <EditorPane playback={document} styleId={project.style.styleId} chords={editorChords} tempoBpm={project.tempoBpm}
    busy={snapshot.phase === "loading"} instrumentName={id => instrumentLabels[id] ?? id} section={playingType ?? timeline.find(entry => entry.section.id === selected)?.section.type}
    playing={score && source.current === "project" && snapshot.phase !== "stopped" ? { score, tick: snapshot.tick } : undefined} onPlaySection={editorPlay} onStop={stop} personalEdit={personalEdit} styleRevision={project.style.revision} recording={!!rec} onEditAsMine={() => { editAfterCreate.current = true; setDialog("mySave"); }} /> : null;
  /** Tools ▸ MIDI Setup / Audio Setup: selects (or creates) a track of that kind and opens its Inspector, where the device is chosen. */
  const openDeviceSetup = (kind: "midi" | "audio") => {
    if (!project) return;
    const existing = trackSet.recTracks.find(track => track.id === selectedTrack && track.kind === kind) ?? trackSet.recTracks.find(track => track.kind === kind);
    if (existing) { setSelectedTrack(existing.id); setInspectorOpen(true); }
    else addRecTrack(kind);
    setNotice({ kind: "info", text: t(kind === "midi" ? "Connect your MIDI keyboard in Tools ▸ MIDI Settings, then arm the track and press Record." : "Allow the microphone in the Inspector, then arm the track and press Record.") });
  };
  const armedText = armedTracks.length ? t("Armed: {names}", { names: armedTracks.map(track => track.name).join(", ") }) : undefined;
  const record: RecordButton | undefined = simpleMode ? undefined : {
    status: rec ? "recording" : armedTracks.length && !recordReason ? "ready" : "offline", elapsed: formatTime(rec?.seconds ?? 0), ...(armedText ? { armedText } : {}),
    disabled: !project || !document || (!rec && !!recordLocked), off: rec ? undefined : recordReason,
    note: armedTracks.length ? t("Records into: {names}. The backing and your other tracks play while you record.", { names: armedTracks.map(track => track.name).join(", ") }) : t("Arm a track first."),
    onClick: toggleRecord,
  };

  // View → Mixer: the same panels the collapse buttons control, whichever layout the window is in.
  // ---- R18 · Key Commands ---------------------------------------------------------------------------------------------------------
  // A command is available only when the feature behind it works right now; a key with no working feature does nothing.
  const keyActions: Partial<Record<CommandId, () => void>> = {};
  if (project) {
    if (busyPlayer || (!!score && !reason && !rec)) {
      keyActions.play = () => { if (spaceAction(snapshot.phase) === "pause") pause(); else play(); };
      keyActions.stop = () => stop();
    }
    if (!rec) keyActions.home = () => seek(0);
    keyActions.metronome = () => edit(current => ({ ...current, metronome: !current.metronome }));
    keyActions.loop = () => edit(current => ({ ...current, loop: current.loop.mode === "off" ? { mode: "song" } : { mode: "off" } }));
    if (document) keyActions.save = () => save();
    if (!simple && document) {
      keyActions.record = toggleRecord;
      keyActions.snap = () => setSnapOn(on => !on);
      keyActions.zoomIn = zoom.in;
      keyActions.zoomOut = zoom.out;
      if (selectedRec) { keyActions.mute = () => toggleTrackMute(selectedRec.id); keyActions.solo = () => toggleTrackSolo(selectedRec.id); }
    }
    // R18B · Copy, Cut, Paste, Duplicate and Delete act on what is selected: a chord of the Chord Track, or a clip.
    if (selectedChord) { keyActions.copy = () => chordCopy(); keyActions.cut = () => chordCopy(true); keyActions.duplicate = chordDuplicate; keyActions.delete = chordDelete; }
    if (chordClip && !selectedClipData) keyActions.paste = chordPaste;
    if(!simple&&document&&!rec&&workTab==="song"){
      for(const [id,fn] of Object.entries(editor.keys))if(fn && (!selectedChord || id.endsWith("Tool")) && !(id==="paste" && chordClip&&!selectedClipData))keyActions[id as CommandId]=fn
    }
    if(!simple&&!rec){
      if(editor.keys.undo)keyActions.undo=editor.keys.undo
      if(editor.keys.redo)keyActions.redo=keyActions.redoAlt=editor.keys.redo
    }
    keyActions.mixer = toggleMixer;
  }
  const keyState = useRef({ keyMap, keyActions, dialogOpen: false });
  keyState.current = { keyMap, keyActions, dialogOpen: dialog !== undefined || quickOpen };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const state = keyState.current;
      const target = event.target as HTMLElement | null;
      if (event.key === " ") return; // handled in capture, ahead of focused controls
      const typing = isTypingTarget(target);
      // A focused button, link or menu item is already activated by Enter: the Studio does not take it from it.
      const activating = event.key === "Enter" && !!target?.closest?.("button, a[href], summary, [role='menuitem'], [role='menuitemradio'], [role='option'], [role='tab'], [role='slider'], input[type='range'], input[type='checkbox'], input[type='radio']");
      const id = commandForEvent(event, state.keyMap, new Set(Object.keys(state.keyActions) as CommandId[]), { typing: typing || activating, dialogOpen: state.dialogOpen });
      if (!id) return;
      event.preventDefault();
      state.keyActions[id]?.();
    };
    let swallowSpaceUp = false;
    // Capture Space before a menu, slider or button can consume it. A shortcut
    // assignment is handled by the Key Commands recorder itself.
    const onSpace = (event: KeyboardEvent) => {
      if (event.key !== " " || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (isTextTarget(target) || isComposing(event) || target?.closest?.(".as-key-set.is-listening")) return;
      event.preventDefault();
      event.stopPropagation();
      swallowSpaceUp = true;
      const state = keyState.current;
      const id = commandForEvent(event, state.keyMap, new Set(Object.keys(state.keyActions) as CommandId[]),
        { typing: false, dialogOpen: state.dialogOpen });
      if (id) state.keyActions[id]?.();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== " " || !swallowSpaceUp) return;
      swallowSpaceUp = false;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", onSpace, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onSpace, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const needProject = "Chưa có dự án. Chọn File ▸ Load Style để bắt đầu.";
  const menus: Menu[] = [
    { id: "file", label: "File", items: [
      { id: "new", label: "New Project", testId: "new-project", onSelect: newProject, tip: "Tạo dự án mới. Nếu có thay đổi chưa lưu, bạn được hỏi trước." },
      { id: "open", label: "Open Project…", testId: "open-project", onSelect: openList, tip: "Mở một dự án đã lưu trên thiết bị này." },
      "separator",
      { id: "save", label: "Save Project", testId: "menu-save-project", onSelect: () => save(), keys: keyLabel("save"), disabled: !project || !document, off: needProject, tip: "Lưu dự án vào thiết bị này." },
      { id: "saveas", label: "Save Project As…", testId: "save-copy", onSelect: () => save(true), disabled: !project || !document, off: needProject, tip: "Lưu thành một bản sao mới, giữ nguyên bản hiện có." },
      "separator",
      { id: "savepersonal", label: lang==="vi"?"Lưu vào Style của tôi…":"Save as My Style…", testId:"save-my-style", disabled: !project||!document||!!candidate||savedVariant.status==="invalid", onSelect:()=>{ editAfterCreate.current = false; setDialog("mySave"); },tip:"Lưu Style, âm sắc và mix, không lưu bản thu hoặc hợp âm." },
      { id: "loadstyle", label: "Load Style…", testId: "menu-load-style", onSelect: () => setDialog("styles"), tip: "Mở thư viện Style để tìm, nghe thử và chọn Style. Hòa âm, cấu trúc, mixer và bản thu của dự án được giữ." },
      "separator",
      { id: "import", label: "Import Project…", testId: "import-file", onSelect: () => fileInput.current?.click(), tip: "Mở tệp dự án (.tkarranger.json) đã xuất trước đó." },
      { id: "exportproject", label: "Export Project", testId: "export-project-menu", onSelect: () => void exportProjectFile(), disabled: !project, off: needProject, tip: "Tải về tệp dự án (.tkarranger.json) để sao lưu hoặc chuyển máy." },
      "separator",
      { id: "exportaudio", label: "Export Audio (WAV / MP3)…", testId: "export-menu", onSelect: () => setDialog("export"), disabled: !project, off: needProject, tip: "Mở hộp xuất âm thanh WAV hoặc MP3." },
      { id: "exportmidi", label: "Export MIDI…", testId: "export-midi-menu", onSelect: () => setDialog("export"), disabled: !project, off: needProject, tip: "Mở hộp xuất MIDI (nhạc đệm và phần biểu diễn)." },
    ] },
    { id: "edit", label: "Edit", items: [
      { id: "rename", label: "Rename Project", testId: "menu-rename", onSelect: () => { titleInput.current?.focus(); titleInput.current?.select(); }, disabled: !project, off: needProject, tip: "Đưa con trỏ vào ô tên dự án để gõ tên mới." },
      { id: "resetkey", label: "Reset Transpose", testId: "menu-reset-transpose", onSelect: () => edit(current => ({ ...current, transposeSemitones: 0 })), disabled: !project || project.transposeSemitones === 0, off: !project ? needProject : "Giọng đang ở gốc (0).", tip: "Đưa giọng về gốc, không dịch." },
      "separator",
      { id: "resetmix", label: "Reset Mixer", testId: "menu-reset-mixer", onSelect: () => edit(current => { const { mixer: _dropped, ...rest } = current; return rest; }), disabled: !project?.mixer, off: !project ? needProject : "Mixer đang theo mix của Style.", tip: "Đưa Volume, Pan, Mute, Solo về mix của Style." },
      "separator",
      { id: "copyclip", label: "Copy", testId: "menu-copy", onSelect: () => (selectedChord ? chordCopy() : editor.action("copy")), keys: keyLabel("copy"), disabled: !selectedChord && !(selectedClipData && !simple), off: "Select a chord or a clip first.", tip: "Copies the selected chord or clip." },
      { id: "cutclip", label: "Cut", testId: "menu-cut", onSelect: () => (selectedChord ? chordCopy(true) : editor.action("cut")), keys: keyLabel("cut"), disabled: !selectedChord && !(selectedClipData && !simple), off: "Select a chord or a clip first.", tip: "Cuts the selected chord or clip." },
      { id: "pasteclip", label: "Paste", testId: "menu-paste", onSelect: () => (chordClip && !selectedClipData ? chordPaste() : editor.action("paste")), keys: keyLabel("paste"), disabled: !chordClip && !(editor.keys.paste && !simple), off: "Copy or cut a chord or a clip first.", tip: "Pastes at the playhead." },
      { id: "dupclip", label: "Duplicate", testId: "menu-duplicate", onSelect: () => (selectedChord ? chordDuplicate() : editor.action("duplicate")), keys: keyLabel("duplicate"), disabled: !selectedChord && !(selectedClipData && !simple), off: "Select a chord or a clip first.", tip: "Puts a copy of the selected chord or clip right after it." },
      { id: "delclip", label: "Delete", testId: "menu-delete", onSelect: () => (selectedChord ? chordDelete() : editor.action("delete")), keys: keyLabel("delete"), disabled: !selectedChord && !(selectedClipData && !simple), off: "Select a chord or a clip first.", tip: "Deletes the selected chord or clip." },
      { id: "deltrack", label: "Delete Track", testId: "menu-delete-track", onSelect: () => selectedRec && deleteTrack(selectedRec.id), disabled: simple || !selectedRec || !!rec, off: rec ? "Recording is running." : "Select a track first.", tip: "Deletes the selected track and its clips." },
      "separator",
      { id: "keycommands", label: "Key Commands…", testId: "menu-key-commands", onSelect: () => setDialog("keys"), tip: "See and change the keyboard shortcuts of the Studio." },
      { id: "prefs", label: "Preferences…", testId: "menu-preferences", onSelect: () => setDialog("prefs"), tip: "Language and other settings of the Studio." },
    ] },
    { id: "view", label: "View", items: [
      { id: "simple", label: "Simple Mode", testId: "menu-view-simple", checked: simple, onSelect: () => changeMode("simple"), tip: "Giao diện gọn cho người mới." },
      { id: "studio", label: "Studio Mode", testId: "menu-view-studio", checked: !simple, onSelect: () => changeMode("studio"), tip: "Giao diện đầy đủ: Timeline, Pattern, Piano Roll, Mixer." },
      "separator",
      { id: "view-song", label: "Chords & Timeline", testId: "menu-view-song", checked: workTab === "song", onSelect: () => setWorkTab("song"), disabled: simple, off: "These views belong to Studio Mode." },
      { id: "view-editor", label: "Pattern · Piano Roll · Arrangement", testId: "menu-view-editor", checked: workTab === "editor", onSelect: () => setWorkTab("editor"), disabled: simple, off: "These views belong to Studio Mode." },
      "separator",
      { id: "inspector", label: inspectorOpen ? "Hide Inspector" : "Show Inspector", testId: "menu-view-inspector", onSelect: () => setInspectorOpen(open => !open), disabled: simple, off: "The Inspector belongs to Studio Mode.", tip: "Shows or hides the settings of the selected track and clip." },
      { id: "mixer", label: mixerOpen ? "Hide Mixer" : "Show Mixer", testId: "menu-view-mixer", onSelect: toggleMixer, keys: keyLabel("mixer"), tipTitle: "Mixer", tip: "Hiện hoặc ẩn Mixer." },
      "separator",
      { id: "light", label: "Light Mode", testId: "menu-view-light", checked: ui.theme === "light", onSelect: () => ui.setTheme("light"), tip: "Giao diện sáng." },
      { id: "dark", label: "Dark Mode", testId: "menu-view-dark", checked: ui.theme === "dark", onSelect: () => ui.setTheme("dark"), tip: "Giao diện tối, dịu mắt khi dùng buổi tối." },
    ] },
    { id: "tools", label: "Tools", items: [
      { id: "midisetup", label: "MIDI Settings…", testId: "menu-midi-settings", onSelect: () => setDialog("midi"), tip: "Connect your MIDI keyboard, choose the input and correct the delay. Shared by every MIDI track." },
      { id: "ai", label: "AI Style…", testId: "menu-ai", onSelect: () => setAiOpen(open => !open), disabled: !project || styleState.status !== "ready" || personalEdit.on, off: personalEdit.on ? "Turn editing off first: AI variants and note editing do not mix." : "Load a Style first.", tip: "Ask the AI for a richer variant of this Style.", tipTitle: "AI Style" },
      { id: "audiosetup", label: "Audio Setup…", testId: "menu-audio-setup", onSelect: () => openDeviceSetup("audio"), disabled: simple, off: "Switch to Studio Mode to record.", tip: "Allow the microphone and choose the audio input." },
    ] },
    { id: "help", label: "Help", items: [
      { id: "guide", label: "User Guide", testId: "menu-help-guide", onSelect: () => setDialog("help"), tipTitle: "User Guide", tip: "How to use the Studio, step by step." },
    ] },
  ];

  const welcome = <div className="as-welcome" data-testid="studio-welcome">
    <h2>{t("Start a project")}</h2>
    <p className="as-hint">{t("Chọn một Style để bắt đầu, hoặc mở dự án đã lưu.")}</p>
    <div className="as-row"><button type="button" className="as-primary" data-testid="welcome-load-style" onClick={() => setDialog("styles")}>{t("Load Style…")}</button>
      <button type="button" className="as-ghost" data-testid="welcome-open" onClick={openList}>{t("Open Project…")}</button></div>
  </div>;

  // When the pinned revision cannot be loaded the editors have no Style to work with; the student's own work is still shown, read-only.
  const keptWork = project && <div className="as-kept" data-testid="kept-work">
    <h2>{t("Your project (read-only)")}</h2>
    <p className="as-hint">{t("Time signature")} {meterLabel(project.style.meter)} · {project.tempoBpm} BPM · {t("Transpose")} {project.transposeSemitones > 0 ? "+" : ""}{project.transposeSemitones}</p>
    {project.harmonyMode === "global" && <p className="as-kept-chords"><b>{t("Vòng hợp âm:")}</b> <code>{barsToText(project.globalProgression) || "—"}</code></p>}
    <ol className="as-kept-sections">{project.sections.map((section, index) => <li key={section.id}>
      <b>{sectionLabels[section.type]}</b> · {t("{n} bars", { n: section.bars ?? 1 })}{section.repeat > 1 ? ` ×${section.repeat}` : ""}
      {project.harmonyMode === "section" && section.progression.length > 0 && <> · <code>{barsToText(section.progression)}</code></>}
      <span className="as-sr"> ({t("part {n}", { n: index + 1 })})</span></li>)}</ol>
    <p className="as-hint">{t("Chọn Style qua File ▸ Load Style để tiếp tục: vòng hợp âm được giữ khi nhịp giống nhau.")}</p>
  </div>;

  const timelineBody = <>{trackAreaPanel}{!simple&&editor.zone}{inspectorPanel}</>;
  const workspace = simple ? timelineBody
      : <>
        {workTab === "song" && timelineBody}
        {workTab === "editor" && editorPane}
      </>;
  const center = !project ? welcome : <>
    {!trackAreaPanel && styleBanner}
    {styleNotices}
    {!simple && project && (aiOpen || candidate || savedVariant.status === "invalid") && <AiStylePanel ready={styleState.status === "ready"} level={aiLevel} busy={aiBusy} error={aiError} candidate={candidate}
      hearOriginal={hearOriginal} saved={savedVariant} savedProposal={project.variant} onLevel={setAiLevel} onGenerate={() => void generateCandidate()}
      onHearOriginal={setHearOriginal} onUse={useCandidate} onCancel={() => { setCandidate(undefined); setHearOriginal(false); }} onRevert={revertVariant} />}
    {compilation.error && <p className="as-error as-compile" role="alert" data-testid="compile-error">{compilation.error}</p>}
    {document && outOfRange.length > 0 && <p className="as-hint as-compile-note as-range-note" data-testid="range-note" role="status">
      {t("Temporarily muted: {names}. With these chords the notes go beyond the sound's range and the Style does not allow stretching the sample for that track. The rest plays normally; change the chords, the bass note or Transpose to hear this track again.", { names: [...new Set(outOfRange.map(id => document.style.tracks.find(track => track.id === id)?.label ?? id))].join(", ") })}</p>}
    {document ? workspace
      : styleState.status === "loading" ? <p className="as-muted">{t("Đang tải Style của dự án…")}</p>
        : styleState.status === "blocked" ? keptWork : null}
  </>;

  const loopEntry = project?.loop.sectionId ? timeline.find(entry => entry.section.id === project.loop.sectionId) : undefined;
  const selectedEntry = timeline.find(entry => entry.section.id === selected);
  const previewing = preview && busyPlayer && source.current === "preview";

  return <div className={`arranger-studio as-${layout}`} ref={setRoot} data-layout={layout} data-theme={ui.theme} data-ui-mode={ui.mode} data-testid="arranger-studio">
    <TooltipLayer />
    <DragGhost ctl={sectionDrag} />
    <header className="as-toolbar" data-testid="toolbar">
      <div className="as-head-left">
        {homeHref && <Link href={homeHref} className="as-home" data-testid="studio-home" aria-label={t("Home")} data-tip="Home" data-tip-body="Về trang chủ THAIKEYBOARD."
          onClick={event => { if (!confirmLeave()) event.preventDefault(); }}><span className="as-logo" aria-hidden="true">♪</span></Link>}
        <MenuBar menus={simple ? menus.map(menu => ({
          ...menu, items: menu.items.filter(item => item !== "separator" && showMenuAction(simple, item.id)),
        })).filter(menu => menu.items.length > 0) : menus} />
      </div>
      <div className="as-head-center">
        {project ? <input ref={titleInput} className="as-title" aria-label={t("Project name")} data-testid="project-title" value={project.title} maxLength={120}
          onChange={event => edit(current => ({ ...current, title: event.target.value }))} /> : <span className="as-title as-muted" data-testid="project-title-empty">{t("Untitled")}</span>}
        <span className={`as-save-state${dirty ? " is-dirty" : ""}`} data-testid="save-state" data-state={!project ? "none" : dirty ? "unsaved" : "saved"} data-tip={!project ? undefined : dirty ? "Unsaved" : "Saved"}
          data-tip-body={!project ? undefined : dirty ? t("Có thay đổi chưa lưu. Bấm Save để lưu vào thiết bị này.") : storageNotice}>{!project ? "" : dirty ? t("● Unsaved") : t("✓ Saved")}</span>
      </div>
      <div className="as-head-right">
        <button type="button" className="as-primary as-save" data-testid="save-project" aria-label={t("Save")} disabled={!project || !document} data-tip="Save" data-tip-off={needProject} data-tip-body="Lưu dự án vào thiết bị này." onClick={() => save()}>{t("Save")}</button>
        <ModeSwitch mode={ui.mode} onMode={changeMode} />
        <span className="as-head-prefs"><LangButton /><ThemeButton theme={ui.theme} onTheme={ui.setTheme} /></span>
      </div>
      {!simple && <input ref={fileInput} type="file" accept=".json,application/json" hidden data-testid="import-input" onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file); }} />}
    </header>
    {notice && <div className={`as-notice is-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"} data-testid="studio-notice">
      <span>{notice.text}</span><button type="button" className="as-ghost" aria-label={t("Close")} onClick={() => setNotice(undefined)}>✕</button></div>}
    <div className="as-rotate" role="status" data-testid="rotate-device">
      <span aria-hidden="true">⟳</span>
      {lang === "vi" ? "Xoay ngang thiết bị để dùng Arranger Studio" : "Rotate your device to landscape to use Arranger Studio"}
    </div>
    <div className="as-body" data-ui-mode={ui.mode} data-collapsed-mixer={!mixerOpen}>
      <main className="as-center" aria-label={t("Chords and timeline")}>{center}</main>
      <button type="button" className="as-mixer-tab" data-testid="toggle-mixer" aria-expanded={mixerOpen}
        aria-label={t(mixerOpen ? "Hide Mixer" : "Show Mixer")} onClick={toggleMixer}>{t("Mixer")}</button>
      {mixerOpen && <aside className="as-mixer-panel" aria-label={t("Mixer")}>
        {layout === "medium" && <button type="button" data-testid="close-mixer" aria-label={t("Close")} onClick={toggleMixer}>✕</button>}
        {mixerPanel}
      </aside>}
    </div>
    <TransportBar hasProject={!!project} meter={project ? meterLabel(project.style.meter) : undefined} phase={source.current === "project" ? snapshot.phase : "stopped"} countingIn={!!snapshot.countingIn} canPlay={!!score && !reason && !rec} reason={rec ? "Recording is running." : reason}
      onPlay={play} onPause={pause} onStop={stop}
      loop={project?.loop.mode ?? "off"} loopSectionLabel={simpleMode ? undefined : loopEntry && project?.loop.mode === "section" ? loopEntry.label : selectedEntry?.label}
      onLoop={mode => { if (simpleMode && mode === "section") return; edit(current => ({ ...current, loop: mode === "section" ? { mode, ...(selected ? { sectionId: selected } : current.loop.sectionId ? { sectionId: current.loop.sectionId } : {}) } : { mode } })); }}
      tempo={project?.tempoBpm ?? 0} onTempo={bpm => edit(current => ({ ...current, tempoBpm: bpm }))}
      metronome={!!project?.metronome} onMetronome={on => edit(current => ({ ...current, metronome: on }))}
      countIn={project?.countInBars ?? 0} onCountIn={bars => edit(current => ({ ...current, countInBars: bars }))}
      section={shown ? `${shown.sectionLabel}${shown.pass > 1 ? ` (pass ${shown.pass})` : ""}` : undefined} chord={shown?.harmonic ? shown.chord : shown ? "Empty" : undefined}
      bar={shown?.bar} beat={shown?.beat} idleReadout={!position}
      seconds={score && project && source.current === "project" ? snapshot.tick * durationSeconds(score, project.tempoBpm) / score.durationTicks : 0} totalSeconds={totalSeconds}
      progress={score && source.current === "project" ? Math.min(1, snapshot.tick / score.durationTicks) : 0} onSeek={seek}
      workstation={{ transpose: project?.transposeSemitones ?? 0, onTranspose: value => edit(current => ({ ...current, transposeSemitones: value })), ...(record ? { record } : {}), onExport: simple ? undefined : () => setDialog("export") }} />
    {snapshot.error && source.current === "project" && <p className="as-error as-player-error" role="alert" data-testid="player-error">{snapshot.error}</p>}
    {(dialog === "styles"||dialog==="mySave") && <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-styles-title" data-testid="styles-dialog">
      <div className="as-dialog-card as-style-dialog">
        <div className="as-panel-head"><h2 id="as-styles-title">{dialog==="mySave"?"My Styles":t("Load Style")}</h2>
          <button type="button" className="as-ghost" data-testid="styles-close" aria-label={t("Close")} onClick={() => { if (preview) stopPreview(); setDialog(undefined); }}>✕</button></div>
        {previewing && <p className="as-preview-line" role="status" data-testid="preview-status"><span>{t("Previewing “{name}”", { name: preview.name })}</span>
          <button type="button" className="as-ghost" onClick={stopPreview}>{t("Stop")}</button></p>}
        {libraryPanel}
      </div>
    </div>}
    {chordPop && popSource && project && meter && globalThis.document.querySelector<HTMLElement>(".arranger-studio") && <ChordPopup container={globalThis.document.querySelector<HTMLElement>(".arranger-studio")!} anchor={chordPop.anchor}
      source={popSource} sharing={barsSharing(barSrc, popSource)} bars={popBars} meter={meter} transpose={project.transposeSemitones}
      {...(chordPop.position !== undefined ? { initialPosition: chordPop.position } : {})} {...(chordClip ? { clipboard: chordClip } : {})} onClipboard={setChordClip}
      onApply={bars => applyScope(popSource.scope, bars)} onSelect={position => setChordSel(position === undefined ? undefined : { scope: popSource.scope, index: popSource.index, position })} onClose={() => setChordPop(undefined)} />}
    {sectionPop && (() => {
      const entry = timeline.find(item => item.section.id === sectionPop.id);
      return entry ? <SectionPopup entry={entry} capability={capabilities.find(item => item.type === entry.section.type)} anchor={sectionPop.anchor}
        onChange={patch => sectionDrag.update(entry.section.id, patch)} onDuplicate={() => sectionDrag.duplicate(entry.index)}
        onDelete={() => setSections(sectionDrag.sections.filter(section => section.id !== entry.section.id))} onClose={() => setSectionPop(undefined)} /> : null;
    })()}
    {soundPick && (() => {
      const track = trackSet.recTracks.find(item => item.id === soundPick.trackId);
      return track?.kind === "midi" ? <SoundSelector anchor={soundPick.anchor} {...(track.instrumentId ? { current: track.instrumentId } : {})} canListen={!busyPlayer && !rec && !!played} listenOff={busyPlayer ? "Stop playback to listen to a sound." : undefined}
        onChoose={id => chooseSound(track.id, id)} onListen={id => void listenSound(track.id, id)} onClose={() => setSoundPick(undefined)} /> : null;
    })()}
    {quickOpen && project && meter && <ChordQuickEntry meter={meter} bars={quickBars} title={t("Chords · {n} bars", { n: project.globalProgression.length })}
      onApply={bars => applyScope({ kind: "global" }, bars)} onClose={() => setQuickOpen(false)} />}
    {dialog === "midi" && <MidiSettingsDialog midi={midi} offsetMs={latencyMs} onOffset={changeLatency} recording={!!rec} onClose={() => setDialog(undefined)} />}
    {dialog === "help" && <UserGuide onClose={() => setDialog(undefined)} />}
    {dialog === "keys" && <KeyCommandsDialog overrides={getOverrides()} onChange={saveOverrides} onClose={() => setDialog(undefined)} />}
    {dialog === "prefs" && <PreferencesDialog onClose={() => setDialog(undefined)} onKeys={() => setDialog("keys")} />}
    {dialog === "open" && <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-open-title" data-testid="open-dialog">
      <div className="as-dialog-card">
        <div className="as-panel-head"><h2 id="as-open-title">{t("Open Project")}</h2><button type="button" className="as-ghost" aria-label={t("Close")} onClick={() => setDialog(undefined)}>✕</button></div>
        <p className="as-hint">{storageNotice}</p>
        {list.length === 0 ? <p className="as-empty">{t("Chưa có dự án nào trên thiết bị này.")}</p> : <ul className="as-project-list">
          {list.map(item => <li key={item.id} data-project-id={item.id}>
            <span><b>{item.title}</b><small>{item.styleName} · Rev {item.styleRevision} · {new Date(item.updatedAt).toLocaleString("vi-VN")}</small></span>
            <button type="button" className="as-primary" aria-label={`Open ${item.title}`} onClick={() => openProject(item.id)}>{t("Open")}</button>
            {!simple && <button type="button" className="as-ghost" aria-label={`Delete ${item.title}`} onClick={() => removeProject(item)}>{t("Delete")}</button>}
          </li>)}
        </ul>}
        {!simple && legacyList.length > 0 && <section className="as-legacy" data-testid="legacy-projects">
          <h3>{t("Older projects on this device")}</h3>
          <p className="as-hint">{t("Saved before projects were kept per account, so they belong to no account. Copy one into your projects to open it; the original stays here.")}</p>
          <ul className="as-project-list">
            {legacyList.map(item => <li key={item.id} data-legacy-id={item.id}>
              <span><b>{item.title}</b><small>{item.styleName} · Rev {item.styleRevision} · {new Date(item.updatedAt).toLocaleString("vi-VN")}</small></span>
              <button type="button" className="as-primary" aria-label={`Copy ${item.title}`} onClick={() => void copyLegacy(item)}>{t("Copy to my projects")}</button>
            </li>)}
          </ul>
        </section>}
      </div>
    </div>}
    {!simple && dialog === "export" && project && <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-export-title" data-testid="export-dialog">
      <div className="as-dialog-card">
        <div className="as-panel-head"><h2 id="as-export-title">{t("Export")}</h2><button type="button" className="as-ghost" aria-label={t("Close")} onClick={() => setDialog(undefined)}>✕</button></div>
        <p className="as-hint">{simple ? t("Exports the backing track with the chords, Sections, tempo and mixer you have now.")
          : t("Backing exports only the Arranger. Mixdown also includes every MIDI and Audio track, with each track's Volume, Pan, Mute and Solo.")}</p>
        <fieldset className="as-export-format" data-testid="export-format" disabled={!!busy}>
          <legend>{t("Audio format")}</legend>
          <label><input type="radio" name="as-export-format" value="wav" data-testid="export-format-wav" checked={audioFormat === "wav"} onChange={() => setAudioFormat("wav")} /> WAV <small>({t("lossless, 16-bit")})</small></label>
          <label><input type="radio" name="as-export-format" value="mp3" data-testid="export-format-mp3" checked={audioFormat === "mp3"} onChange={() => setAudioFormat("mp3")} /> MP3 <small>({t("{kbps} kbps, about 7 times smaller", { kbps: mp3Kbps })})</small></label>
        </fieldset>
        <div className="as-export-list">
          <button type="button" data-testid="export-wav" disabled={!score || !!busy} onClick={() => void exportWav()}>{busy || `${formatLabel[audioFormat]} · ${t("backing")}`}</button>
          <button type="button" data-testid="export-midi" disabled={!score} onClick={() => exportMid()}>{t("MIDI · backing (.mid)")}</button>
          {!simple && <>
            <button type="button" data-testid="export-wav-all" disabled={!fullScore || !!busy} onClick={() => void exportWav("all")}>{busy || `${formatLabel[audioFormat]} · ${t("mixdown (all tracks)")}`}</button>
            <button type="button" data-testid="export-midi-all" disabled={!fullScore} onClick={() => exportMid("all")}>{t("MIDI · all MIDI tracks (.mid)")}</button>
          </>}
          <button type="button" data-testid="export-project" onClick={() => void exportProjectFile()}>{t("Project file (.tkarranger.json)")}</button>
        </div>
        {!simple && trackSet.recTracks.some(track => track.kind === "audio") && <p className="as-hint" data-testid="export-midi-note">{t("Audio tracks are in the WAV/MP3 mixdown but cannot be exported as MIDI.")}</p>}
        {unheardClips.length > 0 && <p className="as-warn" data-testid="export-take-note">{t("Not in the mixdown: {names}.", { names: unheardClips.map(clip => `"${clip.name}"`).join(", ") })} {blockedNotes[0] ?? t("Its audio is not on this device.")}</p>}
        <p className="as-hint">{t("The format above applies to every audio button. The project file carries your recordings, so it opens complete on another device.")}</p>
        <p className="as-hint as-credit" data-testid="mp3-credit">{mp3Credit} <a href={mp3CreditLink} target="_blank" rel="noopener noreferrer">lame.sourceforge.net</a></p>
        {!score && <p className="as-error">{t("Fix the chord or Section error before exporting audio.")}</p>}
      </div>
    </div>}
  </div>;
}
