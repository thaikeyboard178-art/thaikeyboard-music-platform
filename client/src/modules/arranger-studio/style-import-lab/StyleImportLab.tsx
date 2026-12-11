import React, { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { compileArrangement, positionAt, type Arrangement } from "../arrangement";
import { PPQ, mixForTrack, type MixerSettings, type StudioSectionType, type TrackMix } from "../model";
import { ArrangerPlayer } from "../player";
import { readProgressionText } from "../progression-text";
import { planStyleRestore } from "./configuration-restore";
import { compileSffStyle, describePlaybackRegister, describeSffTracks, describeSffWarnings, suggestSectionMapping, type SectionMapping, type SffSource, type SffTrackSettings } from "../sff-style";
import { labApi, labSoundPack, resolveLabSoundPack } from "./sound-pack";
import { instrumentAudition } from "./instrument-audition";
import { MappingControls, downloadConfiguration } from "./MappingControls";
import { SoundAuditionPanel, type AuditionRequest } from "./SoundAuditionPanel";
import { TrackMixer } from "./TrackMixer";
import { loadMappingRegistry, saveMappingRegistry, parseMappingRegistry, resolveTrackSettings, withVoiceDefault,
  withDrumDefault, withStyleDefaults, parseStyleConfiguration, type MappingRegistry } from "./mapping-registry";
import type { Fixture } from "./browser-import";
import { buildStyleDocument } from "../style-library/document";
import type { RightsInfo, StyleDocument } from "../style-library/model";
import type { StyleCatalogStore } from "../style-library/store";
import { coreInstrumentRevision } from "../style-library/sound-view";
import { ChordTimeline } from "../style-manager/ChordTimeline";
import { EditorToolbar } from "../style-manager/EditorToolbar";
import { SaveStyleDialog, type SavedResult, type SaveForm } from "../style-manager/SaveStyleDialog";
import { TransportDock } from "../style-manager/TransportDock";
import { planAudition, type AuditionSectionType } from "./audition-scenarios";
import { ContinuousAudition, type ContinuousRequest } from "./ContinuousAudition";
import { BasicMixPanel, type MixListening } from "../style-manager/BasicMixPanel";
import { LevelMeter } from "../style-manager/LevelMeter";
import { infoFromRows } from "../style-manager/mix-input";
import { measureStems, stemSampleCache } from "../style-manager/measure-stems";
import { useLevels } from "../style-manager/use-levels";
import { classifyRoles, genreGroupFor, type BasicMixResult, type GenreGroup } from "../style-library/basic-mix";
import { mixerNotes, persistentTrackMixes } from "../style-library/mixer-state";

const sections = [
  { id: "intro", label: "Intro" }, { id: "main-a", label: "Main A" }, { id: "main-b", label: "Main B" },
  { id: "fill-a", label: "Fill A" }, { id: "fill-b", label: "Fill B" }, { id: "outro", label: "Outro" },
] as const;
type SectionId = typeof sections[number]["id"];
/** Suggested automatically. Intro and Outro stay unassigned until an administrator chooses them: the engine plays them as one bar. */
const autoSections: readonly SectionId[] = ["main-a", "main-b", "fill-a", "fill-b"];
const sectionLabel = (id: SectionId) => sections.find(item => item.id === id)!.label;
const statusWords = { draft: "Bản nháp", published: "Đang xuất bản", unpublished: "Đã gỡ xuất bản" } as const;

export interface StyleImportLabProps {
  /** The Style Library store. Without it the Lab behaves as the stand-alone import lab. */
  readonly catalog?: StyleCatalogStore;
  /** False while another screen is shown: playback stops. */
  readonly active?: boolean;
  readonly refreshKey?: number;
  readonly onSaved?: (result: SavedResult) => void;
  readonly onOpenLibrary?: () => void;
  /** After a data conflict the administrator asks for the newest data of that Style. */
  readonly onReopen?: (styleId: string) => void;
  /** Shown inside another page (the Admin Dashboard): no second `main` landmark, no second page title. */
  readonly embedded?: boolean;
}
type SourceSelection = { fixture: Fixture } | { file: File; authorized: boolean };
type Row = ReturnType<typeof describeSffTracks>[number];

const defaultChords = "C | Cm | Dm | C/E";
const waltzChords = "Fmaj7";
const phaseLabels = { stopped: "Đã dừng", loading: "Đang nạp âm sắc…", playing: "Đang phát", paused: "Tạm dừng" };

/** The message that explains the refusal: the first warning of a track that blocks playback, not one of a track already allowed. */
function blockingMessage(check: { warnings: readonly string[]; blockedTrackIds: readonly string[] }): string {
  return check.warnings.find(message => check.blockedTrackIds.some(id => message.startsWith(`${id} →`))) ?? check.warnings[0];
}

function describeMix(rows: readonly Row[], settings: Readonly<Record<string, SffTrackSettings>>, edits: Record<string, Partial<TrackMix>>, masterGainDb: number, score?: Arrangement): MixerSettings {
  const byId = new Map(score?.style.tracks.map(track => [track.id, track.defaultMix]));
  const tracks = Object.fromEntries(rows.map(row => [row.id, { ...row.mix, ...byId.get(row.id), ...settings[row.id]?.mix, ...edits[row.id] }]));
  return { masterGainDb, tracks };
}

async function loadSource(selection: SourceSelection, signal: AbortSignal): Promise<SffSource> {
  if ("file" in selection && (selection.file.size <= 0 || selection.file.size > 4 * 1024 * 1024)) {
    throw new Error("Chọn file có dung lượng từ 1 byte đến 4 MiB.");
  }
  if (import.meta.env.PROD) {
    const { requestFixture, requestImport } = await import("./browser-import");
    return "fixture" in selection
      ? requestFixture(selection.fixture, signal)
      : requestImport(await selection.file.arrayBuffer(), selection.authorized, signal);
  }
  const response = "fixture" in selection
    ? await fetch(`${labApi}/fixture?format=${selection.fixture}`, { signal })
    : await fetch(`${labApi}/analyze?authorized=${selection.authorized ? "1" : "0"}`, {
      method: "POST", body: await selection.file.arrayBuffer(), signal, headers: { "Content-Type": "application/octet-stream" },
    });
  const result = await response.json().catch(() => { throw new Error("Không đọc được phản hồi từ Style Import Lab."); }) as SffSource & { error?: string };
  if (!response.ok || result.error) throw new Error(result.error || "Không đọc được file SFF.");
  if (!Array.isArray(result.sections) || !Array.isArray(result.warnings)) throw new Error("Báo cáo phân tích không hợp lệ.");
  return result;
}

export function StyleImportLab({ catalog, active: visible = true, refreshKey = 0, onSaved, onOpenLibrary, onReopen, embedded = false }: StyleImportLabProps = {}) {
  const [selection, setSelection] = useState<SourceSelection>({ fixture: "sff2" });
  const [source, setSource] = useState<SffSource>();
  const [sourceError, setSourceError] = useState("");
  const [loading, setLoading] = useState(true);
  const [mapping, setMapping] = useState<SectionMapping>({});
  const [registry, setRegistry] = useState(loadMappingRegistry);
  const [workingRegistry, setWorkingRegistry] = useState(registry);
  const [trackEdits, setTrackEdits] = useState<Readonly<Record<string, SffTrackSettings>>>({});
  const [mixEdits, setMixEdits] = useState<Record<string, Partial<TrackMix>>>({});
  const [kitEdits, setKitEdits] = useState<Record<string, Record<string, Record<string, string | null>>>>({});
  const [configurationStatus, setConfigurationStatus] = useState<{ message: string; error?: boolean }>({ message: "" });
  const [masterGainDb, setMasterGainDb] = useState(-9);
  const [genre, setGenre] = useState<GenreGroup>(() => genreGroupFor(undefined));
  const [beforeMix, setBeforeMix] = useState<MixerSettings>();
  const [listening, setListening] = useState<MixListening>("after");
  /** Master volume the Style had when it was opened or restored: "Reset về mixer trước khi chỉnh" returns here. */
  const baselineMaster = useRef(-9);
  const [repeat, setRepeat] = useState(false);
  const [probe, setProbe] = useState<{ request: AuditionRequest; mix: MixerSettings }>();
  const [chords, setChords] = useState(defaultChords);
  const [playError, setPlayError] = useState("");
  const [warnings, setWarnings] = useState<readonly string[]>([]);
  const [rangeBlocked, setRangeBlocked] = useState<readonly string[]>([]);
  const [active, setActive] = useState<{ id: SectionId | "sequence"; score: Arrangement }>();
  const [lastSequence, setLastSequence] = useState<ContinuousRequest>();
  const [styleName, setStyleName] = useState("");
  const [tempoEdit, setTempoEdit] = useState<number>();
  const [libraryLink, setLibraryLink] = useState<{ styleId: string; revision: number; version: number }>();
  const [libraryStatus, setLibraryStatus] = useState("");
  const [savedSignature, setSavedSignature] = useState("");
  const [saving, setSaving] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [dockSection, setDockSection] = useState<SectionId>();
  const [snapshot, setSnapshot] = useState<ReturnType<ArrangerPlayer["snapshot"]>>({ phase: "stopped", tick: 0, error: "" });
  const [player] = useState(() => {
    const session = new ArrangerPlayer(() => setSnapshot(session.snapshot()), resolveLabSoundPack, undefined, 32 * 1024 * 1024);
    return session;
  });
  const fileInput = useRef<HTMLInputElement>(null);
  const rememberedSource = useRef<Fixture | File | undefined>(undefined);

  useEffect(() => {
    const abort = new AbortController();
    const prior = "fixture" in selection ? selection.fixture : selection.file;
    const changedFile = prior !== rememberedSource.current;
    player.stop();
    setActive(undefined);
    setProbe(undefined);
    setPlayError("");
    setWarnings([]);
    setLoading(true);
    setSourceError("");
    if (changedFile) {
      setSource(undefined);
      setMapping({});
      setTrackEdits({});
      setMixEdits({});
      setKitEdits({});
      setConfigurationStatus({ message: "" });
      setTempoEdit(undefined);
      setLibraryLink(undefined);
      setSavedSignature("");
      setDockSection(undefined);
    }
    void loadSource(selection, abort.signal).then(result => {
      if (abort.signal.aborted) return;
      rememberedSource.current = prior;
      setSource(result);
      if (changedFile) {
        setWorkingRegistry(loadMappingRegistry());
        const suggestions = suggestSectionMapping(result);
        setMapping(Object.fromEntries(autoSections.map(id => [id, suggestions[id]])));
      }
    }).catch(error => {
      if (abort.signal.aborted) return;
      setSourceError(error instanceof Error ? error.message : "Không đọc được file SFF.");
    }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [selection, player]);

  useEffect(() => {
    if (snapshot.phase !== "playing") return;
    const clock = window.setInterval(() => setSnapshot(player.snapshot()), 80);
    return () => window.clearInterval(clock);
  }, [player, snapshot.phase]);

  useEffect(() => {
    const suspend = () => { if (document.hidden) player.pause(); };
    document.addEventListener("visibilitychange", suspend);
    return () => {
      document.removeEventListener("visibilitychange", suspend);
      player.dispose();
    };
  }, [player]);

  const { rows, mappingError } = useMemo(() => {
    if (!source) return { rows: [], mappingError: "" };
    try {
      return { rows: describeSffTracks(source, Object.values(mapping).some(Boolean) ? mapping : undefined, labSoundPack), mappingError: "" };
    } catch (error) {
      return { rows: describeSffTracks(source, undefined, labSoundPack), mappingError: error instanceof Error ? error.message : "Ánh xạ section không hợp lệ." };
    }
  }, [source, mapping]);
  // Freeze defaults for a loaded Style. Registry changes should only affect subsequently loaded Styles.
  const settings = useMemo((): Record<string, SffTrackSettings> => {
    if (!source) return {};
    return Object.fromEntries(rows.map(row => {
      const resolved = resolveTrackSettings(row, workingRegistry, source.sha256, trackEdits[row.id]);
      const drumMap = resolved.instrumentId ? kitEdits[row.id]?.[resolved.instrumentId] : undefined;
      return [row.id, drumMap ? { ...resolved, drumMap } : resolved];
    }));
  }, [rows, source, trackEdits, kitEdits, workingRegistry]);
  const preflightWarnings = useMemo(() => !source || mappingError ? source?.warnings ?? [] :
    describeSffWarnings(source, Object.values(mapping).some(Boolean) ? mapping : undefined, { soundPack: labSoundPack, tracks: settings }),
    [source, mapping, settings, mappingError]);
  const mix = useMemo(() => describeMix(rows, settings, mixEdits, masterGainDb, active?.score), [rows, settings, mixEdits, masterGainDb, active]);
  /** While the administrator listens to the "before" side of a Basic Mix comparison, the engine plays that mixer. The edited mixer is untouched. */
  const audible = (value: MixerSettings): MixerSettings => listening === "before" && beforeMix ? { masterGainDb: beforeMix.masterGainDb, tracks: { ...value.tracks, ...beforeMix.tracks } } : value;
  useEffect(() => { player.setMix(probe ? { ...probe.mix, masterGainDb } : audible(mix)); }, [player, mix, probe, masterGainDb, listening, beforeMix]);
  const { levels, clear: clearClipping } = useLevels(player, snapshot.phase === "playing");

  const now = active && snapshot.phase !== "stopped" ? positionAt(active.score, snapshot.tick) : undefined;
  const sourceSections = source?.sections ?? [];
  const firstMapped = sections.find(({ id }) => mapping[id])?.id;
  const mappedSource = sourceSections.find(section => section.name === (mapping["main-a"] ?? (firstMapped && mapping[firstMapped])));
  const tempo = tempoEdit ?? active?.score.tempoBpm ?? mappedSource?.bpm;
  const locked = snapshot.phase === "playing" || snapshot.phase === "loading";
  const problem = mappingError || playError || snapshot.error;
  const notes = [...new Set([...preflightWarnings, ...warnings])];
  const file = "file" in selection ? selection.file : undefined;
  const sourceName = "fixture" in selection
    ? selection.fixture === "lantern-waltz" ? "Lantern Waltz · fixture 3/4" : `Fixture nguyên bản ${selection.fixture.toUpperCase()}`
    : selection.file.name;
  const ready = !loading && !sourceError && !mappingError && source?.playbackAuthorized === true && ("fixture" in selection || selection.authorized);
  // Solo is a listening aid and is never stored, so it does not make the Style "changed".
  const signature = JSON.stringify([mapping, trackEdits, Object.fromEntries(Object.entries(mixEdits).map(([id, edit]) => [id, { ...edit, solo: undefined }])), kitEdits, chords, styleName, tempoEdit, masterGainDb]);
  const meterText = mappedSource ? mappedSource.meter.join("/") : undefined;

  useEffect(() => { setStyleName(sourceName.replace(/\.(sty|prs|sst|bcs|mid|sff2?)$/i, "")); }, [sourceName]);
  useEffect(() => { if (!visible) resetPlay(); }, [visible]);
  useEffect(() => { if (active && tempoEdit) player.setTempo(tempoEdit); }, [player, tempoEdit, active]);
  useEffect(() => {
    if (!catalog || !libraryLink) { setLibraryStatus(""); return; }
    let current = true;
    void catalog.getStyle(libraryLink.styleId).then(detail => { if (current) setLibraryStatus(`Trong kho: ${statusWords[detail.status]} · đang sửa bản ${libraryLink.revision}`); }, () => { if (current) setLibraryStatus(""); });
    return () => { current = false; };
  }, [catalog, libraryLink, refreshKey]);

  function resetPlay() {
    player.stop();
    setActive(undefined);
    setProbe(undefined);
    setPlayError("");
    setWarnings([]);
    setRangeBlocked([]);
  }

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const newFile = input.files?.[0];
    if (newFile) {
      resetPlay();
      setSelection({ file: newFile, authorized: false });
      input.value = "";
    }
  }

  function chooseFixture(fixture: Fixture) {
    setSelection({ fixture });
    setChords(previous => previous === defaultChords || previous === waltzChords
      ? fixture === "lantern-waltz" ? waltzChords : defaultChords
      : previous);
  }

  function setOptions(id: string, edit: SffTrackSettings) {
    setTrackEdits(previous => ({ ...previous, [id]: { ...previous[id], ...edit } }));
  }

  function setTrackMix(id: string, edit: Partial<TrackMix>) {
    setListening("after");
    setMixEdits(previous => ({ ...previous, [id]: { ...previous[id], ...edit } }));
  }

  function chooseInstrument(id: string, instrumentId: string) {
    resetPlay();
    setOptions(id, { instrumentId, drumMap: undefined, allowArticulationFallback: false, allowOutOfRange: false });
  }

  function setDrum(id: string, midi: number, replacement?: string | null) {
    const selected = settings[id];
    if (!selected?.instrumentId) return;
    const drumMap = { ...selected.drumMap };
    if (replacement === undefined) delete drumMap[String(midi)];
    else drumMap[String(midi)] = replacement;
    const instrumentId = selected.instrumentId;
    setKitEdits(previous => ({ ...previous, [id]: { ...previous[id], [instrumentId]: drumMap } }));
    setPlayError("");
    setWarnings([]);
  }

  function registryAction(next: MappingRegistry, message: string) {
    try {
      saveMappingRegistry(next);
      setRegistry(next);
      setConfigurationStatus({ message });
    } catch {
      setConfigurationStatus({ message: "Không lưu được registry trong trình duyệt.", error: true });
    }
  }

  function updateVoice(bank: string, instrument?: string) {
    registryAction(withVoiceDefault(registry, bank, instrument), instrument ? `Đã lưu mặc định cho bank ${bank}.` : `Đã gỡ mặc định cho bank ${bank}.`);
  }

  function saveDrum(row: Row) {
    const selected = settings[row.id];
    if (selected?.instrumentId && selected.drumMap) registryAction(
      withDrumDefault(registry, row.sourceKitKey, selected.instrumentId, selected.drumMap), "Đã lưu ánh xạ kit để dùng lại.",
    );
  }

  function configuration() {
    if (!source) throw new Error("Chọn Style trước khi xuất cấu hình.");
    return { schemaVersion: 2 as const, sourceSha256: source.sha256, sections: Object.fromEntries(Object.entries(mapping).filter(([, marker]) => !!marker)),
      tracks: Object.fromEntries(rows.map(row => [row.id, { ...settings[row.id], mix: { ...mix.tracks[row.id], solo: false } }])),
      masterGainDb, ...(chords.trim() ? { chords } : {}) };
  }

  function restoreStyle(value: unknown) {
    if (!source) throw new Error("Chọn Style trước khi nhập cấu hình.");
    // Validate everything first. Nothing below the plan runs when validation throws.
    const plan = planStyleRestore(parseStyleConfiguration(value), source, rows.map(row => row.id));
    const saved = plan.configuration;
    resetPlay();
    setMapping(saved.sections);
    setTrackEdits(saved.tracks);
    setMixEdits({});
    setKitEdits(Object.fromEntries(Object.entries(saved.tracks).flatMap(([id, setting]) =>
      setting.instrumentId && setting.drumMap ? [[id, { [setting.instrumentId]: { ...setting.drumMap } }]] : [])));
    setMasterGainDb(saved.masterGainDb);
    baselineMaster.current = saved.masterGainDb;
    setBeforeMix(undefined);
    setListening("after");
    if (plan.chords !== undefined) setChords(plan.chords);
    setConfigurationStatus({ message: plan.migrated ? "Đã khôi phục cấu hình. Vị trí hợp âm @n của cấu hình cũ đã đổi sang đơn vị của số chỉ nhịp." : "Đã khôi phục cấu hình của Style." });
  }

  function resetMapping() {
    if (!source) return;
    resetPlay();
    const suggestions = suggestSectionMapping(source);
    setMapping(Object.fromEntries(autoSections.map(id => [id, suggestions[id]])));
    setWorkingRegistry(registry);
    setTrackEdits({});
    setKitEdits({});
    setConfigurationStatus({ message: "Đã khôi phục mapping từ cấu hình đã lưu và gợi ý nguồn." });
  }

  function audition(request: AuditionRequest) {
    resetPlay();
    setProbe({ request, mix: { masterGainDb, tracks: {} } });
    try {
      const { score, mix } = instrumentAudition(labSoundPack, request.instrumentId, request);
      const sampleMix = { ...mix, masterGainDb };
      setProbe({ request, mix: sampleMix });
      void player.play(score, score.tempoBpm, sampleMix);
    } catch (error) {
      setPlayError(error instanceof Error ? error.message : "Không phát được âm sắc.");
    }
  }

  function play(id: SectionId) {
    if (!source || !ready || !mapping[id]) return;
    resetPlay();
    setDockSection(id);
    try {
      const { style, warnings: messages } = compileSffStyle(source, { sections: { [id]: mapping[id] }, tracks: settings, soundPack: labSoundPack, title: sourceName });
      setWarnings(messages);
      const progression = readProgressionText(chords, PPQ * 4 * style.meter.numerator / style.meter.denominator, PPQ * 4 / style.meter.denominator);
      const sectionMix: MixerSettings = { masterGainDb, tracks: Object.fromEntries(style.tracks.map(track => [track.id, {
        ...mixForTrack({ masterGainDb, tracks: {} }, track), ...settings[track.id]?.mix, ...mixEdits[track.id],
      }])) };
      const score = compileArrangement(style, {
        schemaVersion: 1, id: "style-import-lab", revision: 1, title: sourceName, style, tempoBpm: tempoEdit ?? style.defaultTempoBpm, transposeSemitones: 0,
        sections: [{ id, type: id }], harmony: { mode: "global", progression }, mixer: sectionMix,
      });
      const check = describePlaybackRegister(score, labSoundPack, settings);
      setWarnings([...messages, ...check.warnings]);
      setRangeBlocked(check.blockedTrackIds);
      if (check.blockedTrackIds.length) throw new Error(blockingMessage(check));
      if (!score.events.length) throw new Error("Không có nốt phát cho section và hợp âm đã chọn. Kiểm tra điều kiện CASM.");
      setActive({ id, score });
      void player.play(score, score.tempoBpm, audible(sectionMix), repeat ? { startTick: 0, endTick: score.durationTicks } : undefined);
    } catch (error) {
      setPlayError(error instanceof Error ? error.message : "Không phát được section.");
    }
  }

  /** R05: several mapped sections one after another, with Global or Section Mode harmony. Same compiler, same sampler. */
  function playSequence(request: ContinuousRequest) {
    if (!source || !ready) return;
    resetPlay();
    setLastSequence(request);
    try {
      const kinds = [...new Set(request.sequence)];
      const plan = { sections: Object.fromEntries(kinds.map(kind => [kind, mapping[kind]])), tracks: settings, soundPack: labSoundPack, title: sourceName };
      const { style, warnings: messages } = compileSffStyle(source, plan);
      const sequenceMix: MixerSettings = { masterGainDb, tracks: Object.fromEntries(style.tracks.map(track => [track.id, {
        ...mixForTrack({ masterGainDb, tracks: {} }, track), ...settings[track.id]?.mix, ...mixEdits[track.id],
      }])) };
      const { score } = planAudition(style, { ...request, tempoBpm: tempoEdit ?? style.defaultTempoBpm, mixer: sequenceMix });
      const check = describePlaybackRegister(score, labSoundPack, settings);
      setWarnings([...messages, ...check.warnings]);
      setRangeBlocked(check.blockedTrackIds);
      if (check.blockedTrackIds.length) throw new Error(blockingMessage(check));
      if (!score.events.length) throw new Error("Không có nốt phát cho chuỗi và hợp âm đã chọn. Kiểm tra điều kiện CASM.");
      setActive({ id: "sequence", score });
      void player.play(score, score.tempoBpm, audible(sequenceMix), repeat ? { startTick: 0, endTick: score.durationTicks } : undefined);
    } catch (error) {
      setPlayError(error instanceof Error ? error.message : "Không phát được chuỗi section.");
    }
  }

  const mixInfos = useMemo(() => infoFromRows(rows, id => settings[id]?.instrumentId ?? ""), [rows, settings]);
  const roles = useMemo(() => classifyRoles(mixInfos.map(info => info.evidence)), [mixInfos]);
  const sourceMixer = useMemo((): MixerSettings => ({ masterGainDb, tracks: Object.fromEntries(rows.map(row => [row.id, { ...row.mix, solo: false }])) }), [rows, masterGainDb]);
  const baselineMixer = useMemo((): MixerSettings => describeMix(rows, settings, {}, baselineMaster.current), [rows, settings]);

  function applyBasicMix(gains: Readonly<Record<string, number>>, _result: BasicMixResult) {
    setBeforeMix(mix);
    setListening("after");
    setMixEdits(previous => ({ ...previous, ...Object.fromEntries(Object.entries(gains).map(([id, gainDb]) => [id, { ...previous[id], gainDb }])) }));
  }
  function keepSourceMix() {
    setBeforeMix(undefined);
    setListening("after");
    setMixEdits(Object.fromEntries(rows.map(row => [row.id, { ...row.mix }])));
  }
  function resetMix() {
    setBeforeMix(undefined);
    setListening("after");
    setMixEdits({});
    setMasterGainDb(baselineMaster.current);
  }
  /** Renders every track alone, through the same engine and the same sections the administrator hears, and measures it. */
  async function measureTracks(onProgress: (done: number, total: number) => void, signal: AbortSignal) {
    if (!source || !ready) throw new Error("Mở Style và xác nhận quyền phát trước khi đo.");
    const kinds = (["main-a", "fill-a", "main-b", "fill-b"] as const).filter(id => mapping[id]);
    if (!kinds.length) throw new Error("Gán ít nhất một section Main hoặc Fill trước khi đo.");
    const { style } = compileSffStyle(source, { sections: Object.fromEntries(kinds.map(id => [id, mapping[id]])), tracks: settings, soundPack: labSoundPack, title: sourceName });
    const { score } = planAudition(style, { sequence: kinds, harmony: "global", progressionText: chords, tempoBpm: tempoEdit ?? style.defaultTempoBpm, mixer: mix });
    return measureStems(score, labSoundPack, mix, { cache: stemSampleCache(), onProgress, signal });
  }
  const mixNotes = mixerNotes(mix, id => rows.find(row => row.id === id)?.sourceVoice ?? id);

  /** Compile every assigned section into one self-contained Style. A section that cannot be compiled is reported, never dropped silently. */
  function buildDocument(form: SaveForm): StyleDocument {
    if (!source || !ready) throw new Error("Mở Style và xác nhận quyền dựng trước khi lưu.");
    const assigned = sections.filter(({ id }) => mapping[id]);
    if (!assigned.length) throw new Error("Gán ít nhất một section nguồn trước khi lưu.");
    const notes: string[] = [];
    const usable: Partial<Record<StudioSectionType, string>> = {};
    for (const { id, label } of assigned) {
      try {
        compileSffStyle(source, { sections: { [id]: mapping[id] }, tracks: settings, soundPack: labSoundPack, title: form.name });
        usable[id] = mapping[id];
      } catch (error) {
        notes.push(`${label} (“${mapping[id]}”) không được lưu: ${error instanceof Error ? error.message : "không dựng được section."}`);
      }
    }
    if (!Object.keys(usable).length) throw new Error(notes[0] ?? "Không có section nào dựng được.");
    const { style, warnings: compileWarnings } = compileSffStyle(source, { sections: usable, tracks: settings, soundPack: labSoundPack, title: form.name.trim() || sourceName });
    const tracks = Object.fromEntries(style.tracks.map(track => [track.id, { ...mixForTrack({ masterGainDb, tracks: {} }, track), ...settings[track.id]?.mix, ...mixEdits[track.id] }]));
    return buildStyleDocument({
      style, name: form.name.trim(), description: form.description, tags: form.tags, defaultTempoBpm: form.tempoBpm ?? tempoEdit ?? style.defaultTempoBpm,
      mixer: { masterGainDb, tracks: persistentTrackMixes(tracks) }, chords, rights: form.rights, warnings: [...new Set([...compileWarnings, ...notes])], revisionOf: coreInstrumentRevision,
      source: { kind: "yamaha-sff", format: source.format, fileName: file?.name ?? sourceName, sha256: source.sha256, importedAt: new Date().toISOString() },
      authoring: { sourceSha256: source.sha256, sections: usable, tracks: settings },
    });
  }

  const initialRights: RightsInfo = "fixture" in selection
    ? { basis: "original", statement: `Fixture nguyên bản do dự án tự tạo: ${sourceName}.`, confirmed: false }
    : { basis: null, statement: "", confirmed: false };

  const Page = embedded ? "div" : "main";
  return <Page className="lab">
    <header className="lab-heading">
      {embedded ? <h2 className="lab-title">Nhập và chỉnh Style</h2> : <>
        <p className="brand">THAIKEYBOARD <span>ARRANGER STUDIO</span></p>
        <h1>Style Import Lab</h1></>}
      <nav className="lab-nav" aria-label="Đi tới khu vực Lab"><a href="#sound-library" onClick={() => setAdvancedOpen(true)}>Kho âm sắc</a><a href="#style-configuration" onClick={() => setAdvancedOpen(true)}>Cấu hình</a></nav>
    </header>

    <EditorToolbar name={styleName} onName={setStyleName} tempo={tempo} onTempo={value => { setTempoEdit(value); }} meter={meterText}
      libraryStatus={libraryLink ? libraryStatus : catalog ? "Chưa lưu vào kho" : "Không có kho Style"} dirty={!!libraryLink && signature !== savedSignature}
      disabled={!catalog || !ready} advancedOpen={advancedOpen} onAdvanced={() => setAdvancedOpen(value => !value)} onSave={() => setSaving(true)}
      onOpenFile={() => fileInput.current?.click()} onOpenLibrary={() => onOpenLibrary?.()} />

    <section className="panel source-panel" aria-labelledby="source-heading">
      <div className="source-information"><h2 id="source-heading">Style nguồn</h2><strong>{sourceName}</strong>
        <p role="status">{loading ? "Đang đọc file…" : sourceError ? "Đọc file thất bại" : source ? `${source.format} · ${source.ppq} PPQ · ${sourceSections.length} section` : "Chọn một file hoặc fixture."}{file && import.meta.env.PROD ? " · Xử lý trong trình duyệt" : ""}</p>
      </div>
      <div className="source-actions">
        <button type="button" disabled={loading && "fixture" in selection && selection.fixture === "sff2"} className="subtle" onClick={() => chooseFixture("sff2")}>Fixture SFF2</button>
        <button type="button" disabled={loading && "fixture" in selection && selection.fixture === "sff1"} className="subtle" onClick={() => chooseFixture("sff1")}>Fixture SFF1</button>
        <button type="button" disabled={loading && "fixture" in selection && selection.fixture === "lantern-waltz"} className="subtle" onClick={() => chooseFixture("lantern-waltz")}>Lantern Waltz</button>
        <button type="button" className="primary upload" onClick={() => fileInput.current?.click()}>Mở file style</button>
        <input ref={fileInput} type="file" accept=".sty,.prs,.sst,.bcs,.mid,.sff,.sff2,application/octet-stream" onChange={selectFile} aria-label="Tải lên file style" hidden />
      </div>
      {file && <label className="authorization"><input type="checkbox" checked={"authorized" in selection && selection.authorized} onChange={event => {
        resetPlay();
        setSelection({ file, authorized: event.target.checked });
      }} /><span>Tôi có quyền dựng và phát thử file này.</span></label>}
      {sourceSections.length > 0 && <details className="discovered-sections"><summary>Danh sách section</summary>
        <ul>{sourceSections.map((section, index) => <li key={`${index}-${section.name}`}>{section.name} <small>{section.bars} ô · {section.bpm} BPM</small></li>)}</ul></details>}
      {sourceError && <p role="alert" className="error">{sourceError}</p>}
    </section>

    <div className="workbench">
      <div className="wb-main">
        <section className="panel sections-panel" aria-labelledby="sections-heading">
        <header className="panel-heading"><div><h2 id="sections-heading">Ánh xạ section</h2><p>{sourceSections.length > 0 ? `Đã phát hiện ${sourceSections.length} section nguồn` : "Mở file style để đọc các section."}</p></div></header>
        <div className="section-options" data-testid="section-mapping">
          {sections.map(({ id, label }) => <label className="section-choice" key={id}>
            <span>{label}</span><select aria-label={`Section nguồn cho ${label}`} value={mapping[id] ?? ""} disabled={loading || locked || !sourceSections.length} onChange={event => {
              resetPlay();
              setMapping(previous => ({ ...previous, [id]: event.target.value || undefined }));
            }}>
              <option value="">Chưa gán</option>
              {sourceSections.map((section, index) => <option key={`${index}-${section.name}`} value={section.name}>{section.name} · {section.bars} ô</option>)}
            </select>
            {sourceSections.length > 0 && !mapping[id] && <small className="section-flag" data-testid={`empty-${id}`}>Trống · chưa gán section nguồn</small>}
          </label>)}
        </div>
      </section>

        <details id="advanced-settings" className="panel advanced-settings" open={advancedOpen} onToggle={event => setAdvancedOpen(event.currentTarget.open)}>
          <summary>Thiết lập nâng cao <small>kho âm sắc · cấu hình file nguồn · mapping mặc định</small></summary>
        <SoundAuditionPanel play={audition} sounding={probe && snapshot.phase !== "stopped" ? probe.request : undefined} stop={resetPlay}
          error={probe ? (playError || snapshot.error) : undefined} />

        <MappingControls registry={registry} hasStyle={!!source} disabled={loading || locked || !!mappingError} status={configurationStatus}
          saveStyle={() => { const data = configuration(); registryAction(withStyleDefaults(registry, data.sourceSha256, data.tracks), "Đã lưu mapping riêng của Style."); }}
          exportRegistry={() => downloadConfiguration("thaikeyboard-voice-registry.json", registry)}
          importRegistry={value => registryAction(parseMappingRegistry(value), "Đã nhập registry. Mapping của Style hiện tại được giữ nguyên.")}
          exportStyle={() => downloadConfiguration(`${sourceName.replace(/[^a-zA-Z0-9_.-]/g, "-")}-config.json`, configuration())}
          importStyle={restoreStyle} reset={resetMapping} updateVoice={updateVoice} reportError={message => setConfigurationStatus({ message, error: true })} />
        </details>

        {notes.length > 0 && <details className="panel warnings">
          <summary>Cảnh báo tương thích <span>{notes.length}</span></summary>
          <ul>{notes.map(note => <li key={note}>{note}</li>)}</ul>
        </details>}

      </div>
      <aside className="wb-studio" aria-label="Nghe thử và mixer">
      <section className="transport" aria-labelledby="audition-heading">
        <header className="transport-heading"><div><h2 id="audition-heading">Nghe thử</h2><p>{tempo ? `${tempo} BPM · ` : ""}{now ? `${now.chord?.symbol ?? "—"} · Ô ${now.bar} · Vị trí ${now.beat}` : "Chọn section để phát"}</p></div>
          <button type="button" className="stop" disabled={snapshot.phase === "stopped"} onClick={resetPlay}>Dừng</button>
        </header>
        <div className="progress" aria-hidden="true"><div style={{ width: active ? `${Math.min(100, snapshot.tick / active.score.durationTicks * 100)}%` : "0%" }} /></div>
        <div className="play-grid" aria-label="Phát section">
          {sections.map(({ id, label }) => <button key={id} type="button" aria-label={`Phát ${label}`} className={active?.id === id && locked ? "playing" : ""} disabled={!ready || !mapping[id] || (active?.id === id && locked)} onClick={() => play(id)}>
            <span className="play-icon" aria-hidden="true" /> {label}
          </button>)}
        </div>
        <label className="chord-input"><span>Hợp âm</span><input type="text" inputMode="text" spellCheck={false} placeholder={defaultChords} value={chords} disabled={locked}
          onChange={event => { setChords(event.target.value); setPlayError(""); }} aria-describedby="chord-help" /></label>
        <p className="chord-help" id="chord-help">Tách ô bằng dấu |. Viết C/E để thử bass đảo.</p>
        <ChordTimeline text={chords} meter={{ numerator: mappedSource?.meter[0] ?? 4, denominator: mappedSource?.meter[1] ?? 4 }} now={now} />
        <div className="transport-foot"><p role="status" data-testid="playback-status">{!ready && file && !loading && !sourceError ? "Đang ở chế độ phân tích." : phaseLabels[snapshot.phase]}</p>
          <label className="loop-control"><input type="checkbox" checked={repeat} onChange={event => {
            setRepeat(event.target.checked);
            if (active) player.setLoop(event.target.checked ? { startTick: 0, endTick: active.score.durationTicks } : undefined);
          }} /> Lặp section</label>
          <label className="master-volume"><span>Master</span><input type="range" min="-32" max="0" step="1" value={masterGainDb} aria-label="Master volume" onChange={event => { setListening("after"); setMasterGainDb(Number(event.target.value)); }}/><output>{masterGainDb} dB</output></label>
          <div className="master-meter-row"><LevelMeter master reading={levels?.master} label="Mức Master" />
            {levels?.master.clipped && <button type="button" className="clear-clip" onClick={clearClipping}>Clip! Xóa cảnh báo</button>}</div></div>
        {problem && <p className="error" role="alert">{problem}</p>}
      </section>
    <ContinuousAudition mapped={autoSections.filter(id => mapping[id]) as AuditionSectionType[]} ready={ready} playing={locked && active?.id === "sequence"}
      onPlay={playSequence} onStop={resetPlay} position={active?.id === "sequence" && now ? `${now.chord?.symbol ?? "—"} · Ô ${now.bar} · Vị trí ${now.beat}` : undefined} />

        <BasicMixPanel tracks={mixInfos} mixer={mix} baseline={baselineMixer} sourceMixer={sourceMixer} genre={genre} onGenre={setGenre}
          measure={ready && !mappingError ? measureTracks : undefined} unavailable={ready ? undefined : "Mở Style và xác nhận quyền phát để đo."} locked={locked || loading}
          before={beforeMix} listening={listening} onListening={setListening} onApply={applyBasicMix} onKeepSource={keepSourceMix} onReset={resetMix} />
    <TrackMixer rows={rows} source={source} mapping={mappingError ? undefined : mapping} settings={settings} mix={mix} locked={locked || loading || !!mappingError}
      setInstrument={chooseInstrument} setTrackMix={setTrackMix} setOptions={setOptions} setDrum={setDrum} saveDrum={saveDrum}
      saveVoice={row => updateVoice(row.sourceBank, settings[row.id]?.instrumentId)} audition={audition} rangeBlocked={rangeBlocked} savedVoices={registry.voices} levels={levels} roles={roles} />

        {mixNotes.length > 0 && <div className="panel pad mixer-notes" role="note">{mixNotes.map(note => <p key={note}>{note}</p>)}</div>}
      </aside>
    </div>

    {visible && <TransportDock phase={snapshot.phase} sectionLabel={dockSection ? sectionLabel(dockSection) : undefined} canPlay={ready && !!(dockSection ?? firstMapped)}
      onPlay={() => { const id = dockSection ?? firstMapped; if (id) play(id); }} onStop={resetPlay}
      onRestart={() => { const id = active?.id ?? dockSection ?? firstMapped; if (id === "sequence") { if (lastSequence) playSequence(lastSequence); } else if (id) play(id); }}
      repeat={repeat} onRepeat={value => { setRepeat(value); if (active) player.setLoop(value ? { startTick: 0, endTick: active.score.durationTicks } : undefined); }}
      tempo={tempo} onTempo={setTempoEdit} progress={active ? snapshot.tick / active.score.durationTicks : 0}
      position={now ? `${now.chord?.symbol ?? "—"} · Ô ${now.bar} · Vị trí ${now.beat}` : undefined} />}

    {saving && catalog && <SaveStyleDialog catalog={catalog} buildDocument={buildDocument} meter={meterText ?? "—"} sourceLabel={sourceName}
      initial={{ name: styleName, tempoBpm: tempo, rights: initialRights }} link={libraryLink} {...(onReopen ? { onReopen: (styleId: string) => { setSaving(false); onReopen(styleId); } } : {})}
      onSaved={result => {
        setLibraryLink({ styleId: result.styleId, revision: result.revision, version: result.version });
        setSavedSignature(signature);
        onSaved?.(result);
      }} onClose={() => setSaving(false)} />}
  </Page>;
}
