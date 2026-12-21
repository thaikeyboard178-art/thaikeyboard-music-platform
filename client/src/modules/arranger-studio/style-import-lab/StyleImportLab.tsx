import React, { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { compileArrangement, positionAt, type Arrangement } from "../arrangement";
import { PPQ, mixForTrack, type MixerSettings, type StudioSectionType, type TrackMix } from "../model";
import { ArrangerPlayer } from "../player";
import { readProgressionText } from "../progression-text";
import { planStyleRestore } from "./configuration-restore";
import { CoverageReport } from "./CoverageReport";
import { compileSffStyle, describePlaybackRegister, describeSffTracks, describeSffWarnings, suggestSectionMapping, withDerivedSections, type SectionMapping, type SffSource, type SffTrackSettings } from "../sff-style";
import { labApi, labInstrumentCatalog, labSoundPack, resolveLabSoundPack } from "./sound-pack";
import { instrumentAudition } from "./instrument-audition";
import { MappingControls, downloadConfiguration } from "./MappingControls";
import { SoundAuditionPanel, type AuditionRequest } from "./SoundAuditionPanel";
import { TrackAdvanced, TrackMixer } from "./TrackMixer";
import { autoMixEdits, autoProcess, chordsFor, defaultChords, sectionAvailability, waltzChords, withAutoDefaults, type AutoStyle, type SectionAvailability } from "./auto-style";
import "./simple.css";
import { loadMappingRegistry, saveMappingRegistry, parseMappingRegistry, resolveTrackSettings, withVoiceDefault,
  withDrumDefault, withStyleDefaults, parseStyleConfiguration, type MappingRegistry } from "./mapping-registry";
import type { Fixture } from "./browser-import";
import { buildStyleDocument } from "../style-library/document";
import type { RightsInfo, StyleDocument } from "../style-library/model";
import type { StyleCatalogStore } from "../style-library/store";
import { coreInstrumentRevision } from "../style-library/sound-view";
import { ChordTimeline } from "../style-manager/ChordTimeline";
import { StyleHeader } from "../style-manager/StyleHeader";
import { StyleEditor } from "../style-editor/StyleEditor";
import { StyleEditorPanel } from "../style-editor/StyleEditorPanel";
import type { Playback } from "../style-library/document";
import { TransportDock } from "../style-manager/TransportDock";
import { SaveStyleDialog, type SavedResult, type SaveForm } from "../style-manager/SaveStyleDialog";
import { planAudition, type AuditionSectionType } from "./audition-scenarios";
import { ContinuousAudition, type ContinuousRequest } from "./ContinuousAudition";
import { BasicMixPanel, type MixListening } from "../style-manager/BasicMixPanel";
import { LevelMeter } from "../style-manager/LevelMeter";
import { infoFromRows } from "../style-manager/mix-input";
import { measureStems, stemSampleCache } from "../style-manager/measure-stems";
import { useLevels } from "../style-manager/use-levels";
import { classifyRoles, genreGroupFor, genreLabels, type BasicMixResult, type GenreGroup } from "../style-library/basic-mix";
import { mixerNotes, persistentTrackMixes } from "../style-library/mixer-state";
import { TooltipLayer } from "../ui/Tooltip";

const sections = [
  { id: "intro", label: "Intro" }, { id: "main-a", label: "Main A" }, { id: "main-b", label: "Main B" },
  { id: "fill-a", label: "Fill A" }, { id: "fill-b", label: "Fill B" }, { id: "outro", label: "Outro" },
] as const;
type SectionId = typeof sections[number]["id"];
/** The sections the continuous audition can chain. Intro and Outro play on their own buttons. */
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

const phaseLabels = { stopped: "Đã dừng", loading: "Đang nạp âm sắc…", playing: "Đang phát", paused: "Tạm dừng" };
const dev = import.meta.env.DEV;
const stripExtension = (name: string) => name.replace(/\.(sty|prs|sst|bcs|mid|sff2?)$/i, "");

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

const fixtureName = (fixture: Fixture) => fixture === "lantern-waltz" ? "Lantern Waltz" : `Fixture nguyên bản ${fixture.toUpperCase()}`;

export function StyleImportLab({ catalog, active: visible = true, refreshKey = 0, onSaved, onOpenLibrary, onReopen, embedded = false }: StyleImportLabProps = {}) {
  // The fixture is a developer convenience. In the real admin UI the page starts empty and waits for the administrator's file.
  const [selection, setSelection] = useState<SourceSelection | undefined>(() => dev ? { fixture: "sff2" } : undefined);
  const [auto, setAuto] = useState<AutoStyle>();
  const [autoFor, setAutoFor] = useState("");
  const [source, setSource] = useState<SffSource>();
  const [sourceError, setSourceError] = useState("");
  const [loading, setLoading] = useState(dev);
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
  const [saving, setSaving] = useState<"draft" | "publish" | "export">();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [dockSection, setDockSection] = useState<SectionId>();
  /** R16E: the track the Style Editor and the mixer both point at. */
  const [focusTrack, setFocusTrack] = useState<string>();
  const [editorOpen, setEditorOpen] = useState(false);
  const onEditorScope = useCallback((scope: { readonly trackId?: string }) => { if (scope.trackId) setFocusTrack(scope.trackId); }, []);
  const [snapshot, setSnapshot] = useState<ReturnType<ArrangerPlayer["snapshot"]>>({ phase: "stopped", tick: 0, error: "" });
  const [player] = useState(() => {
    const session = new ArrangerPlayer(() => setSnapshot(session.snapshot()), resolveLabSoundPack, undefined, 32 * 1024 * 1024);
    return session;
  });
  const fileInput = useRef<HTMLInputElement>(null);
  const rememberedSource = useRef<Fixture | File | undefined>(undefined);
  const processedKey = useRef("");

  useEffect(() => {
    if (!selection) { setLoading(false); return; }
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
      setAuto(undefined);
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
    void loadSource(selection, abort.signal).then(loaded => {
      if (abort.signal.aborted) return;
      const result = withDerivedSections(loaded);
      rememberedSource.current = prior;
      setSource(result);
      // R13: opening a file IS the configuration. Sections, timbres, registers and the starting mix are decided here, once per file
      // (and once more when the rights box is ticked after the fact), so Play works at once.
      const key = `${result.sha256}:${result.playbackAuthorized === true}`;
      if (changedFile || processedKey.current !== key) {
        processedKey.current = key;
        const fresh = loadMappingRegistry();
        setWorkingRegistry(fresh);
        const name = stripExtension("fixture" in selection ? fixtureName(selection.fixture) : selection.file.name);
        const processed = autoProcess(result, labSoundPack, fresh, name);
        setAuto(processed);
        setAutoFor(key);
        setMapping(processed.mapping);
        setTrackEdits(processed.trackEdits);
        setMixEdits(processed.mixEdits);
        setGenre(processed.genre);
        setTempoEdit(undefined);
        setChords(previous => previous === defaultChords || previous === waltzChords ? chordsFor(processed.meter) : previous);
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
      const resolved = withAutoDefaults(resolveTrackSettings(row, workingRegistry, source.sha256, trackEdits[row.id]));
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
  const file = selection && "file" in selection ? selection.file : undefined;
  const sourceName = !selection ? "" : "fixture" in selection
    ? selection.fixture === "lantern-waltz" ? "Lantern Waltz · fixture 3/4" : fixtureName(selection.fixture)
    : selection.file.name;
  const ready = !loading && !sourceError && !mappingError && !!selection && source?.playbackAuthorized === true && ("fixture" in selection || selection.authorized);
  // Solo is a listening aid and is never stored, so it does not make the Style "changed".
  const signature = JSON.stringify([mapping, trackEdits, Object.fromEntries(Object.entries(mixEdits).map(([id, edit]) => [id, { ...edit, solo: undefined }])), kitEdits, chords, styleName, tempoEdit, masterGainDb]);
  const meterText = mappedSource ? mappedSource.meter.join("/") : undefined;

  useEffect(() => { setStyleName(stripExtension(sourceName)); }, [sourceName]);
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
      // Choosing the file is the statement of rights for audition (the box in the header shows it and can be cleared). The full rights
      // statement is still required when the Style is saved.
      setSelection({ file: newFile, authorized: true });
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
    // An explicit "no" is only ever the administrator's own choice in Advanced settings; a new timbre starts from the automatic defaults.
    setOptions(id, { instrumentId, drumMap: undefined, allowArticulationFallback: undefined, allowOutOfRange: undefined });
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
    const processed = autoProcess(source, labSoundPack, registry, styleName);
    setAuto(processed);
    setMapping(processed.mapping);
    setWorkingRegistry(registry);
    setTrackEdits(processed.trackEdits);
    setMixEdits(processed.mixEdits);
    setKitEdits({});
    setConfigurationStatus({ message: "Đã khôi phục mapping từ cấu hình đã lưu và xử lý tự động lại." });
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

  const initialRights: RightsInfo = selection && "fixture" in selection
    ? { basis: "original", statement: `Fixture nguyên bản do dự án tự tạo: ${sourceName}.`, confirmed: false }
    : { basis: null, statement: "", confirmed: false };

  /** Each button is live: a section is playable when the file holds it AND the engine builds it with the current settings. */
  const sectionStatus = useMemo((): Record<SectionId, SectionAvailability> => Object.fromEntries(sections.map(({ id }) => {
    const name = mapping[id];
    if (!source) return [id, { ok: false }];
    if (!name) return [id, auto && !auto.availability[id].ok ? auto.availability[id] : { ok: false }];
    return [id, source.playbackAuthorized ? sectionAvailability(source, id, name, settings, labSoundPack) : { ok: false, reason: "Chưa được phép dựng file này." }];
  })) as Record<SectionId, SectionAvailability>, [source, mapping, settings, auto]);
  const playable = sections.filter(({ id }) => sectionStatus[id].ok);
  /** R16E: the Style as it is being edited right now (current mapping, instruments, mixer, chords, tempo), compiled by the same compiler the player uses. Only while the editor is open. */
  const editorPlayback = useMemo((): Playback | undefined => {
    if (!editorOpen || !source || !ready || mappingError) return undefined;
    const usable = Object.fromEntries(sections.filter(({ id }) => mapping[id] && sectionStatus[id].ok).map(({ id }) => [id, mapping[id]]));
    if (!Object.keys(usable).length) return undefined;
    try {
      const { style } = compileSffStyle(source, { sections: usable, tracks: settings, soundPack: labSoundPack, title: styleName || sourceName });
      return { meta: { name: styleName || sourceName, meter: style.meter, defaultTempoBpm: tempoEdit ?? style.defaultTempoBpm } as Playback["meta"], style, mixer: { masterGainDb, tracks: mix.tracks }, defaultChords: chords };
    } catch { return undefined; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorOpen, source, ready, mappingError, mapping, sectionStatus, settings, styleName, sourceName, tempoEdit, masterGainDb, mix, chords]);
  const firstPlayable = playable[0]?.id;
  const report = [...new Set([...(auto?.notices ?? []), ...notes])];
  const status = (): { kind: "idle" | "working" | "ready" | "error"; text: string } => {
    if (!selection) return { kind: "idle", text: "Chọn file Style (.sty) để bắt đầu. Hệ thống sẽ tự xử lý để bạn nghe thử ngay." };
    if (loading) return { kind: "working", text: "Đang đọc và xử lý tự động…" };
    if (sourceError) return { kind: "error", text: sourceError };
    if (mappingError) return { kind: "error", text: mappingError };
    if (!ready) return { kind: "idle", text: "Đang ở chế độ phân tích. Đánh dấu quyền sử dụng để nghe thử." };
    if (!playable.length) return { kind: "error", text: "Chưa có section nào dựng được. Mở Thiết lập nâng cao để xem lý do." };
    return { kind: "ready", text: `Đã xử lý tự động · ${playable.length} section · ${rows.length} track · đã mix cơ bản. Nhấn Phát để nghe.` };
  };
  const state = status();
  const canSave = !!catalog && ready && playable.length > 0;
  const showReport = () => { setAdvancedOpen(true); window.setTimeout(() => document.getElementById("compat-report")?.scrollIntoView?.({ block: "nearest" }), 30); };

  /** Basic Mix again from the Sound Library calibration with the current genre: only Volume changes, Pan, Mute and Solo stay. */
  function remix() {
    setBeforeMix(undefined);
    setListening("after");
    const gains = autoMixEdits(rows, settings, genre);
    setMixEdits(previous => ({ ...previous, ...Object.fromEntries(Object.entries(gains).map(([id, edit]) => [id, { ...previous[id], ...edit }])) }));
  }
  function startPlayback() {
    const id = dockSection && sectionStatus[dockSection].ok ? dockSection : firstPlayable;
    if (id) play(id);
  }
  const dockLabel = dockSection ? sectionLabel(dockSection) : undefined;
  const position = now ? `${now.chord?.symbol ?? "—"} · Ô ${now.bar} · Vị trí ${now.beat}` : undefined;
  const fixtures = dev ? ([["sff2", "Fixture SFF2"], ["sff1", "Fixture SFF1"], ["lantern-waltz", "Lantern Waltz"]] as const).map(([id, label]) => ({
    id, label, disabled: loading && !!selection && "fixture" in selection && selection.fixture === id, onChoose: () => chooseFixture(id) })) : undefined;

  const Page = embedded ? "div" : "main";
  return <Page className="lab lab-simple">
    <TooltipLayer />
    {!embedded && <header className="lab-heading"><p className="brand">THAIKEYBOARD <span>ARRANGER STUDIO</span></p><h1>Style Import Lab</h1></header>}

    <input ref={fileInput} type="file" accept=".sty,.prs,.sst,.bcs,.mid,.sff,.sff2,application/octet-stream" onChange={selectFile} aria-label="Tải lên file style" hidden />
    <StyleHeader name={styleName} onName={setStyleName} genre={genre} onGenre={value => { setListening("after"); setGenre(value); }} tempo={tempo} onTempo={setTempoEdit}
      meter={meterText} status={state.text} statusKind={state.kind} sourceName={sourceName || undefined} notices={report.length} onShowNotices={showReport} advancedOpen={advancedOpen} onAdvanced={() => setAdvancedOpen(value => !value)}
      libraryStatus={libraryLink ? libraryStatus : catalog ? "Chưa lưu vào kho" : "Không có kho Style"} dirty={!!libraryLink && signature !== savedSignature}
      fixtures={fixtures} onImport={() => fileInput.current?.click()} importing={loading}
      rights={file && selection && "file" in selection ? { checked: selection.authorized, onChange: checked => { resetPlay(); setSelection({ file, authorized: checked }); } } : undefined}
      canSave={canSave} onSave={intent => setSaving(intent)} onOpenLibrary={() => onOpenLibrary?.()} />

    <div className="workbench">
      <div className="wb-main">
        <section className="panel transport simple-audition" aria-labelledby="audition-heading" data-testid="audition-area">
          <header className="transport-heading"><div><h2 id="audition-heading">Nghe thử</h2><p>{tempo ? `${tempo} BPM · ` : ""}{position ?? "Chọn section để phát"}</p></div></header>
          <div className="play-grid" aria-label="Phát section">
            {sections.map(({ id, label }) => <button key={id} type="button" aria-label={`Phát ${label}`} className={active?.id === id && locked ? "playing" : ""}
              disabled={!ready || !sectionStatus[id].ok || (active?.id === id && locked)} data-tip-off={sectionStatus[id].reason ?? (mapping[id] ? undefined : "File không có section này")} onClick={() => play(id)}>
              <span className="play-icon" aria-hidden="true" /> {label}
            </button>)}
          </div>
          <div className="progress" aria-hidden="true"><div style={{ width: active ? `${Math.min(100, snapshot.tick / active.score.durationTicks * 100)}%` : "0%" }} /></div>
          <label className="chord-input"><span>Vòng hợp âm</span><input type="text" inputMode="text" spellCheck={false} placeholder={defaultChords} value={chords} disabled={locked}
            onChange={event => { setChords(event.target.value); setPlayError(""); }} aria-describedby="chord-help" /></label>
          <p className="chord-help" id="chord-help">Có sẵn một vòng hợp âm để nghe ngay. Tách ô bằng dấu |, viết C/E để thử bass đảo.</p>
          <ChordTimeline text={chords} meter={{ numerator: mappedSource?.meter[0] ?? 4, denominator: mappedSource?.meter[1] ?? 4 }} now={now} />
          <ContinuousAudition mapped={autoSections.filter(id => sectionStatus[id].ok) as AuditionSectionType[]} ready={ready} playing={locked && active?.id === "sequence"}
            onPlay={playSequence} onStop={resetPlay} text={chords} onText={setChords} position={active?.id === "sequence" && now ? position : undefined} />
          <div className="transport-foot"><p role="status" data-testid="playback-status">{!ready && file && !loading && !sourceError ? "Đang ở chế độ phân tích." : phaseLabels[snapshot.phase]}</p>
            <label className="master-volume"><span>Master</span><input type="range" min="-32" max="0" step="1" value={masterGainDb} aria-label="Master volume" onChange={event => { setListening("after"); setMasterGainDb(Number(event.target.value)); }}/><output>{masterGainDb} dB</output></label>
            <div className="master-meter-row"><LevelMeter master reading={levels?.master} label="Mức Master" />
              {levels?.master.clipped && <button type="button" className="clear-clip" onClick={clearClipping}>Clip! Xóa cảnh báo</button>}</div></div>
          {problem && <p className="error" role="alert">{problem}</p>}
          {warnings.length > 0 && !problem && <p className="soft-note" role="status" data-testid="quality-note">Có {warnings.length} lưu ý về chất lượng, không ảnh hưởng việc nghe, lưu hay xuất bản. <button type="button" className="link" onClick={showReport}>Xem chi tiết</button></p>}
        </section>
      </div>

      <aside className="wb-studio" aria-label="Nhạc cụ và mixer">
        <TrackMixer compact heading="Nhạc cụ và Mixer" actions={<button type="button" className="subtle remix" disabled={locked || !rows.length} onClick={remix} data-tip="Basic Mix" data-tip-body="Chỉnh Volume theo thể loại đang chọn. Pan, Mute và Solo giữ nguyên.">Mix lại theo thể loại</button>}
          rows={rows} source={source} mapping={mappingError ? undefined : mapping} settings={settings} mix={mix} locked={locked || loading || !!mappingError}
          setInstrument={chooseInstrument} setTrackMix={setTrackMix} setOptions={setOptions} setDrum={setDrum} saveDrum={saveDrum}
          saveVoice={row => updateVoice(row.sourceBank, settings[row.id]?.instrumentId)} audition={audition} rangeBlocked={rangeBlocked} savedVoices={registry.voices} levels={levels} roles={roles} focusTrackId={focusTrack} onFocusTrack={setFocusTrack} />
      </aside>
    </div>

    {ready && playable.length > 0 && <StyleEditorPanel defaultOpen={false} onOpenChange={setEditorOpen}>{() => editorPlayback
      ? <StyleEditor playback={editorPlayback} styleId="style-import-lab" chords={chords} tempoBpm={tempo} busy={loading || snapshot.phase === "loading"}
        instrumentName={id => labInstrumentCatalog.find(item => item.id === id)?.displayName ?? id} section={(active?.id !== "sequence" ? active?.id : undefined) ?? dockSection} focusTrackId={focusTrack}
        playing={active && snapshot.phase !== "stopped" ? { score: active.score, tick: snapshot.tick } : undefined}
        onPlaySection={play} onStop={resetPlay} onScopeChange={onEditorScope} />
      : <p className="soft-note" role="status">Chưa dựng được Style để quan sát. Kiểm tra ánh xạ section và hợp âm.</p>}</StyleEditorPanel>}

    <details id="advanced-settings" className="panel advanced-settings" open={advancedOpen} onToggle={event => setAdvancedOpen(event.currentTarget.open)}>
      <summary>Thiết lập nâng cao <small>chỉ để tinh chỉnh · mọi mục đã có giá trị mặc định</small></summary>
      <div className="advanced-body">
        <section className="adv-block" aria-labelledby="sections-heading">
          <h3 id="sections-heading">Ánh xạ section</h3>
          <p className="hint">{source ? `${source.format} · ${source.ppq} PPQ · ${sourceSections.length} section trong file` : "Chưa có file."}{file && import.meta.env.PROD ? " · Xử lý trong trình duyệt" : ""}</p>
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
              {mapping[id] && !sectionStatus[id].ok && sectionStatus[id].reason && <small className="section-flag">{sectionStatus[id].reason}</small>}
            </label>)}
          </div>
          {sourceSections.length > 0 && <details className="discovered-sections"><summary>Danh sách section trong file</summary>
            <ul>{sourceSections.map((section, index) => <li key={`${index}-${section.name}`}>{section.name} <small>{section.bars} ô · {section.bpm} BPM</small></li>)}</ul></details>}
        </section>

        <section className="adv-block" aria-labelledby="tracks-advanced-heading">
          <h3 id="tracks-advanced-heading">Chi tiết từng track · drum mapping · mẫu và âm vực</h3>
          <TrackAdvanced rows={rows} source={source} mapping={mappingError ? undefined : mapping} settings={settings} locked={locked || loading || !!mappingError}
            setOptions={setOptions} setDrum={setDrum} saveDrum={saveDrum} saveVoice={row => updateVoice(row.sourceBank, settings[row.id]?.instrumentId)}
            audition={audition} rangeBlocked={rangeBlocked} savedVoices={registry.voices} />
        </section>

        <BasicMixPanel tracks={mixInfos} mixer={mix} baseline={baselineMixer} sourceMixer={sourceMixer} genre={genre} onGenre={setGenre}
          measure={ready && !mappingError ? measureTracks : undefined} unavailable={ready ? undefined : "Mở Style và xác nhận quyền phát để đo."} locked={locked || loading}
          before={beforeMix} listening={listening} onListening={setListening} onApply={applyBasicMix} onKeepSource={keepSourceMix} onReset={resetMix} />

        <SoundAuditionPanel play={audition} sounding={probe && snapshot.phase !== "stopped" ? probe.request : undefined} stop={resetPlay}
          error={probe ? (playError || snapshot.error) : undefined} />

        <MappingControls registry={registry} hasStyle={!!source} disabled={loading || locked || !!mappingError} status={configurationStatus}
          saveStyle={() => { const data = configuration(); registryAction(withStyleDefaults(registry, data.sourceSha256, data.tracks), "Đã lưu mapping riêng của Style."); }}
          exportRegistry={() => downloadConfiguration("thaikeyboard-voice-registry.json", registry)}
          importRegistry={value => registryAction(parseMappingRegistry(value), "Đã nhập registry. Mapping của Style hiện tại được giữ nguyên.")}
          exportStyle={() => downloadConfiguration(`${sourceName.replace(/[^a-zA-Z0-9_.-]/g, "-")}-config.json`, configuration())}
          importStyle={restoreStyle} reset={resetMapping} updateVoice={updateVoice} reportError={message => setConfigurationStatus({ message, error: true })} />

        <section className="adv-block compat-report" id="compat-report" aria-labelledby="compat-heading">
          <h3 id="compat-heading">Báo cáo tương thích chi tiết <span className="count">{report.length + mixNotes.length}</span></h3>
          {report.length + mixNotes.length === 0 ? <p className="hint">Không có lưu ý.</p> : <ul>{[...report, ...mixNotes].map(note => <li key={note}>{note}</li>)}</ul>}
          {source && <CoverageReport source={source} mapping={Object.values(mapping).some(Boolean) ? mapping : undefined} settings={settings} pack={labSoundPack} />}
        </section>
      </div>
    </details>

    <TransportDock phase={snapshot.phase} sectionLabel={dockLabel} canPlay={ready && !!firstPlayable}
      onPlay={startPlayback} onStop={resetPlay}
      onRestart={() => { const id = active?.id ?? dockSection ?? firstPlayable; if (id === "sequence") { if (lastSequence) playSequence(lastSequence); } else if (id) play(id); }}
      repeat={repeat} onRepeat={value => { setRepeat(value); if (active) player.setLoop(value ? { startTick: 0, endTick: active.score.durationTicks } : undefined); }}
      tempo={tempo} onTempo={setTempoEdit} progress={active ? snapshot.tick / active.score.durationTicks : 0} position={position} />

    {saving && catalog && <SaveStyleDialog catalog={catalog} buildDocument={buildDocument} meter={meterText ?? "—"} sourceLabel={sourceName} intent={saving}
      initial={{ name: styleName, tempoBpm: tempo, rights: initialRights }} link={libraryLink} {...(onReopen ? { onReopen: (styleId: string) => { setSaving(undefined); onReopen(styleId); } } : {})}
      onSaved={result => {
        setLibraryLink({ styleId: result.styleId, revision: result.revision, version: result.version });
        setSavedSignature(signature);
        onSaved?.(result);
      }} onClose={() => setSaving(undefined)} />}
  </Page>;
}
