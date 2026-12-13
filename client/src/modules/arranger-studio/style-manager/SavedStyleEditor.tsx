import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { positionAt } from "../arrangement";
import type { MixerSettings, StudioSectionType, TrackMix } from "../model";
import { describePlaybackRegister } from "../sff-style";
import { planAudition, type AuditionSectionType } from "../style-import-lab/audition-scenarios";
import { ContinuousAudition, type ContinuousRequest } from "../style-import-lab/ContinuousAudition";
import { instrumentAudition } from "../style-import-lab/instrument-audition";
import { familyName } from "../style-import-lab/SoundAuditionPanel";
import { labInstrumentCatalog, labSoundPack } from "../style-import-lab/sound-pack";
import { classifyRoles, genreGroupFor, roleLabels, type BasicMixResult, type GenreGroup } from "../style-library/basic-mix";
import { mixerNotes, neutralMix, persistentMixer, sameStoredMixer } from "../style-library/mixer-state";
import { compileDocumentSection, describeSections, describeSoundRefs, meterLabel, type Playable } from "../style-library/document";
import { compatibleInstrumentIds, withTrackInstrument } from "../style-library/instrument-options";
import type { StyleDocument, StyleRevision } from "../style-library/model";
import type { StyleCatalogStore, StyleDetail } from "../style-library/store";
import { coreInstrumentRevision } from "../style-library/sound-view";
import { BasicMixPanel, type MixListening } from "./BasicMixPanel";
import { StyleEditor } from "../style-editor/StyleEditor";
import { StyleEditorPanel } from "../style-editor/StyleEditorPanel";
import { useStyleHistory } from "../style-editor/history";
import { validateEditedStyle } from "../style-editor/validate";
import type { EditApi, InstrumentOption } from "../style-editor/edit-context";
import { describeDrumSounds } from "../sff-style";
import { ChordTimeline } from "./ChordTimeline";
import { EditorToolbar } from "./EditorToolbar";
import { LevelMeter } from "./LevelMeter";
import { infoFromStyle } from "./mix-input";
import { measureStems, stemSampleCache } from "./measure-stems";
import { SaveStyleDialog, type SavedResult, type SaveForm } from "./SaveStyleDialog";
import { TransportDock } from "./TransportDock";
import { useLevels } from "./use-levels";
import { usePlayer } from "./use-player";
import { stateText } from "./labels";

/** The 126 presets the track panel offers, in the shape the Style Editor wants. */
const editorInstruments: readonly InstrumentOption[] = labInstrumentCatalog.map(item => ({ id: item.id, displayName: item.displayName, family: item.family, kind: item.kind, ...(item.keyRange ? { keyRange: item.keyRange as readonly [number, number] } : {}) }));

const panDisplay = (value: number) => value === 0 ? "Giữa" : `${value < 0 ? "T" : "P"} ${Math.round(Math.abs(value) * 100)}`;

export interface SavedStyleEditorProps {
  readonly catalog: StyleCatalogStore;
  readonly target: { readonly styleId: string; readonly revision: number };
  readonly active: boolean;
  readonly onSaved: (result: SavedResult) => void;
  readonly onOpenLibrary: () => void;
  /** Go back to the Yamaha import view. */
  readonly onOpenSource: () => void;
  /** Bumped when the catalog changed elsewhere, so the status shown here stays true. */
  readonly refreshKey: number;
  /** Open another Style once the Save dialog is closed, for example after Save As New. */
  readonly onSwitch: (target: { styleId: string; revision: number }) => void;
}

/** Edits a Style from the library. It needs no Yamaha file: the stored document is the whole Style. */
/** What a save would overwrite: the revision's content and category. Publication state is deliberately not part of it. */
const contentOf = (revision: StyleRevision) => `${revision.categoryId}\n${JSON.stringify(revision.document)}`;

export function SavedStyleEditor({ catalog, target, active: visible, onSaved, onOpenLibrary, onOpenSource, refreshKey, onSwitch }: SavedStyleEditorProps) {
  const [stored, setStored] = useState<StyleRevision>();
  const [detail, setDetail] = useState<StyleDetail>();
  /** The content and newest revision number this editor was loaded with, to tell a publication change from an edit made elsewhere. */
  const loaded = useRef<{ latest: number; content: string } | undefined>(undefined);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [tempo, setTempo] = useState<number | undefined>();
  const [chords, setChords] = useState("");
  const [instruments, setInstruments] = useState<Readonly<Record<string, string>>>({});
  const [mixer, setMixer] = useState<MixerSettings>({ masterGainDb: -9, tracks: {} });
  const [touched, setTouched] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [switchTo, setSwitchTo] = useState<{ styleId: string; revision: number }>();
  const [repeat, setRepeat] = useState(false);
  const [playError, setPlayError] = useState("");
  const [warnings, setWarnings] = useState<readonly string[]>([]);
  const [current, setCurrent] = useState<{ id: StudioSectionType | "sequence"; playable: Playable }>();
  const [lastSequence, setLastSequence] = useState<ContinuousRequest>();
  const [genre, setGenre] = useState<GenreGroup>("generic");
  /** Mixer from before the latest Basic Mix was applied, so the administrator can hear Before / After. */
  const [beforeMix, setBeforeMix] = useState<MixerSettings>();
  const [listening, setListening] = useState<MixListening>("after");
  const [lastSection, setLastSection] = useState<StudioSectionType>();
  const { player, snapshot } = usePlayer();
  const baseline = useRef<MixerSettings>({ masterGainDb: -9, tracks: {} });

  const load = useCallback(() => {
    setLoadError("");
    void Promise.all([catalog.getRevision(target.styleId, target.revision), catalog.getStyle(target.styleId)]).then(([revision, style]) => {
      const { document } = revision;
      setStored(revision);
      setDetail(style);
      loaded.current = { latest: style.record.latestRevision, content: contentOf(revision) };
      setName(document.meta.name);
      setTempo(document.meta.defaultTempoBpm);
      setChords(document.defaultChords);
      setInstruments(Object.fromEntries(document.style.tracks.map(track => [track.id, track.instrumentId])));
      // Solo is never stored; a document written before R06 may still carry one, and it must not come back.
      const restored = persistentMixer({ masterGainDb: document.mixer.masterGainDb, tracks: document.mixer.tracks });
      baseline.current = restored;
      setMixer(restored);
      setBeforeMix(undefined);
      setListening("after");
      setLastSequence(undefined);
      setTouched(false);
      void catalog.listCategories({ includeArchived: true }).then(categories => setGenre(genreGroupFor(categories.find(item => item.id === revision.categoryId)?.name ?? "")), () => undefined);
      setLastSection(describeSections(document.style).find(section => !section.empty && section.id.startsWith("main"))?.id);
    }, error => setLoadError(error instanceof Error ? error.message : "Không mở được Style."));
  }, [catalog, target.styleId, target.revision]);
  useEffect(() => { player.stop(); setCurrent(undefined); load(); }, [load, player]);
  // Another screen may publish or unpublish this Style. Refresh its status without touching the edits in progress.
  useEffect(() => {
    if (!refreshKey) return;
    void Promise.all([catalog.getRevision(target.styleId, target.revision), catalog.getStyle(target.styleId)]).then(([revision, style]) => {
      // Publishing or unpublishing from the catalog list moves the Style's version token. When that is ALL that happened (same newest revision,
      // same stored content) this editor adopts the new token, so the administrator's own publish does not turn their next save into a false
      // conflict. If anyone saved new content or a newer revision, the old token stays and the save is refused as a real conflict.
      const onlyPublicationChanged = loaded.current?.latest === style.record.latestRevision && loaded.current.content === contentOf(revision);
      setStored(previous => previous && previous.revision === revision.revision
        ? { ...previous, state: revision.state, contentHash: revision.contentHash, publishedAt: revision.publishedAt, ...(onlyPublicationChanged ? { styleVersion: revision.styleVersion } : {}) } : previous);
      setDetail(style);
    }, () => undefined);
  }, [catalog, target.styleId, target.revision, refreshKey]);
  useEffect(() => { if (!visible) { player.stop(); setCurrent(undefined); } }, [visible, player]);

  const document = stored?.document;
  /** R16F: MIDI edits live here until saved; the stored revision is never touched. */
  const history = useStyleHistory(document?.style);
  const styleNow = history.style ?? document?.style;
  const working = useMemo((): StyleDocument | undefined => {
    if (!document) return undefined;
    let style = history.style ?? document.style;
    for (const [trackId, instrumentId] of Object.entries(instruments)) {
      if (style.tracks.find(track => track.id === trackId)?.instrumentId !== instrumentId) style = withTrackInstrument(style, trackId, instrumentId);
    }
    style = { ...style, title: name, tracks: style.tracks.map(track => ({ ...track, defaultMix: mixer.tracks[track.id] ?? track.defaultMix })) };
    return { ...document, meta: { ...document.meta, name, defaultTempoBpm: tempo ?? document.meta.defaultTempoBpm }, style, mixer: { masterGainDb: mixer.masterGainDb, tracks: mixer.tracks }, defaultChords: chords };
  }, [document, history.style, instruments, mixer, name, tempo, chords]);

  /** While the administrator compares, the player hears the mixer from before the Basic Mix; the editor state is never swapped. */
  const audible = useCallback((value: MixerSettings) => listening === "before" && beforeMix ? beforeMix : value, [listening, beforeMix]);
  useEffect(() => { player.setMix(audible(mixer)); }, [player, mixer, audible]);
  useEffect(() => { if (tempo && current) player.setTempo(tempo); }, [player, tempo, current]);

  const options = useMemo(() => styleNow ? Object.fromEntries(styleNow.tracks.map(track => [track.id, compatibleInstrumentIds(styleNow, track.id, labSoundPack)])) : {}, [styleNow]);
  const sections = useMemo(() => styleNow ? describeSections(styleNow) : [], [styleNow]);
  const now = current && snapshot.phase !== "stopped" ? positionAt(current.playable.score, snapshot.tick) : undefined;
  const busy = snapshot.phase === "playing" || snapshot.phase === "loading";

  function stop() { player.stop(); setCurrent(undefined); setPlayError(""); }

  function play(id: StudioSectionType) {
    if (!working) return;
    stop();
    try {
      const playable = compileDocumentSection(working, id, { chords, tempoBpm: tempo, mixer });
      const check = describePlaybackRegister(playable.score, labSoundPack, working.authoring?.tracks ?? {});
      setWarnings(check.warnings);
      if (check.blockedTrackIds.length) throw new Error(check.warnings[0]);
      if (!playable.score.events.length) throw new Error("Không có nốt phát cho section và hợp âm đã chọn.");
      setCurrent({ id, playable });
      setLastSection(id);
      void player.play(playable.score, playable.score.tempoBpm, audible(mixer), repeat ? { startTick: 0, endTick: playable.score.durationTicks } : undefined);
    } catch (error) {
      setPlayError(error instanceof Error ? error.message : "Không phát được section.");
    }
  }

  /** R05 continuous audition on a stored Style: the same planner and engine as the import lab, fed by the stored sections. */
  function playSequence(request: ContinuousRequest) {
    if (!working) return;
    stop();
    setLastSequence(request);
    try {
      const { score } = planAudition(working.style, { ...request, tempoBpm: tempo ?? working.meta.defaultTempoBpm, mixer });
      const check = describePlaybackRegister(score, labSoundPack, working.authoring?.tracks ?? {});
      setWarnings(check.warnings);
      if (check.blockedTrackIds.length) throw new Error(check.warnings[0]);
      if (!score.events.length) throw new Error("Không có nốt phát cho chuỗi và hợp âm đã chọn.");
      setCurrent({ id: "sequence", playable: { score, mixer, style: working.style } });
      void player.play(score, score.tempoBpm, audible(mixer), repeat ? { startTick: 0, endTick: score.durationTicks } : undefined);
    } catch (error) {
      setPlayError(error instanceof Error ? error.message : "Không phát được chuỗi section.");
    }
  }

  function edit<T>(setter: (value: T) => void) { return (value: T) => { setter(value); setTouched(true); }; }
  function setTrackMix(trackId: string, change: Partial<TrackMix>) {
    setMixer(previous => ({ ...previous, tracks: { ...previous.tracks, [trackId]: { ...(previous.tracks[trackId] ?? neutralMix), ...change } } }));
    // Solo is only a listening aid: switching it never counts as an unsaved edit and is never stored.
    if (Object.keys(change).some(key => key !== "solo")) { setTouched(true); setListening("after"); }
  }
  const infos = useMemo(() => styleNow ? infoFromStyle(styleNow.tracks, baseline.current.tracks, id => instruments[id] ?? styleNow.tracks.find(track => track.id === id)?.instrumentId ?? "") : [], [styleNow, instruments]);
  const roles = useMemo(() => classifyRoles(infos.map(info => info.evidence)), [infos]);
  const sourceMixer = baseline.current;
  function applyBasicMix(gains: Readonly<Record<string, number>>, _result: BasicMixResult) {
    setBeforeMix(mixer);
    setListening("after");
    setMixer(previous => ({ ...previous, tracks: { ...previous.tracks, ...Object.fromEntries(Object.entries(gains).map(([id, gainDb]) => [id, { ...(previous.tracks[id] ?? neutralMix), gainDb }])) } }));
    setTouched(true);
  }
  function keepSourceMix() { setBeforeMix(undefined); setListening("after"); setMixer(sourceMixer); setTouched(!sameStoredMixer(sourceMixer, baseline.current)); }
  function resetMix() { setBeforeMix(undefined); setListening("after"); setMixer(baseline.current); setTouched(false); }
  /** Renders every track alone through the real engine, with the stored Style's main sections, and measures it. */
  async function measureTracks(onProgress: (done: number, total: number) => void, signal: AbortSignal) {
    if (!working) throw new Error("Style chưa được nạp.");
    const kinds = (["main-a", "fill-a", "main-b", "fill-b"] as const).filter(id => sections.find(section => section.id === id && !section.empty)) as AuditionSectionType[];
    if (!kinds.length) throw new Error("Style không có section Main hoặc Fill để đo.");
    const { score } = planAudition(working.style, { sequence: kinds, harmony: "global", progressionText: chords, tempoBpm: tempo ?? working.meta.defaultTempoBpm, mixer });
    return measureStems(score, labSoundPack, mixer, { cache: stemSampleCache(), onProgress, signal });
  }
  const { levels, clear: clearClip } = useLevels(player, snapshot.phase === "playing");
  function auditionInstrument(instrumentId: string) {
    stop();
    try {
      const probe = instrumentAudition(labSoundPack, instrumentId);
      void player.play(probe.score, probe.score.tempoBpm, { ...probe.mix, masterGainDb: mixer.masterGainDb });
    } catch (error) {
      setPlayError(error instanceof Error ? error.message : "Không nghe thử được âm sắc.");
    }
  }

  function buildDocument(form: SaveForm): StyleDocument {
    if (!working) throw new Error("Style chưa được nạp.");
    if (history.dirty) {
      // R16F: a Style whose MIDI was edited is checked before it is stored; an invalid one is never written.
      const check = validateEditedStyle(working, labSoundPack, chords, tempo, working.authoring?.tracks ?? {});
      if (check.errors.length) throw new Error(`Style đã sửa chưa hợp lệ, chưa lưu: ${check.errors.join(" ")}`);
    }
    const title = form.name.trim();
    const stored = persistentMixer(working.mixer);
    return { ...working, meta: { ...working.meta, name: title, description: form.description, tags: form.tags, defaultTempoBpm: form.tempoBpm ?? working.meta.defaultTempoBpm },
      mixer: stored, style: { ...working.style, title, tracks: working.style.tracks.map(track => ({ ...track, defaultMix: stored.tracks[track.id] ?? track.defaultMix })) }, soundRefs: describeSoundRefs(working.style, coreInstrumentRevision), rights: form.rights };
  }

  if (loadError) return <p className="error" role="alert">{loadError}</p>;
  if (!stored || !working || !document) return <p className="panel pad" role="status">Đang mở Style…</p>;
  const mixerNotesList = mixerNotes(mixer, id => styleNow?.tracks.find(track => track.id === id)?.label ?? id);
  const soloActive = Object.values(mixer.tracks).some(item => item.solo && !item.mute);
  const library = new Map<string, typeof labInstrumentCatalog[number][]>();
  for (const item of labInstrumentCatalog) library.set(item.family, [...library.get(item.family) ?? [], item]);
  const status = `${stateText[stored.state]} · bản ${stored.revision}${detail?.record.publishedRevision !== undefined && stored.state !== "published" ? ` (đang xuất bản: bản ${detail.record.publishedRevision})` : ""}`;

  const editApi: EditApi = {
    style: styleNow ?? document.style, dirty: history.dirty, canUndo: history.canUndo, canRedo: history.canRedo,
    commit: (next, change) => {
      history.commit(next);
      if (change?.added) {
        const { trackId, cloneOf } = change.added;
        const created = next.tracks.find(track => track.id === trackId);
        setInstruments(previous => ({ ...previous, [trackId]: (cloneOf ? previous[cloneOf] : undefined) ?? created?.instrumentId ?? "" }));
        setMixer(previous => ({ ...previous, tracks: { ...previous.tracks, [trackId]: cloneOf ? { ...(previous.tracks[cloneOf] ?? neutralMix) } : { ...neutralMix, gainDb: -3 } } }));
        stop();
      }
      if (change?.removed) {
        const gone = change.removed;
        setInstruments(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => id !== gone)));
        setMixer(previous => ({ ...previous, tracks: Object.fromEntries(Object.entries(previous.tracks).filter(([id]) => id !== gone)) }));
        stop();
      }
    },
    undo: () => { history.undo(); }, redo: () => { history.redo(); }, reset: () => { history.reset(); stop(); },
    setInstrument: (trackId, instrumentId) => { setInstruments(previous => ({ ...previous, [trackId]: instrumentId })); setTouched(true); stop(); },
    validate: () => validateEditedStyle(working, labSoundPack, chords, tempo, working.authoring?.tracks ?? {}),
    instruments: editorInstruments,
    drumSounds: instrumentId => [...new Set(describeDrumSounds(labSoundPack, instrumentId).flatMap(sound => sound.hit ? [sound.hit] : []))],
  };

  return <div className="saved-editor" data-testid="saved-style-editor">
    <EditorToolbar name={name} onName={edit(setName)} tempo={tempo} onTempo={edit(setTempo)} meter={meterLabel(document.meta.meter)}
      libraryStatus={status} dirty={touched || history.dirty} onSave={() => setSaving(true)} onOpenLibrary={onOpenLibrary} onOpenFile={onOpenSource}
      advancedOpen={advanced} onAdvanced={() => setAdvanced(value => !value)} />
    <p className="panel pad source-free" role="note">Đang mở từ kho Style, không cần file Yamaha. Nguồn gốc: {document.source.fileName ?? document.source.kind}.</p>

    <div className="workbench"><div className="wb-main">
    <section className="panel section-strip" aria-labelledby="saved-sections-heading">
      <header className="panel-heading"><div><h2 id="saved-sections-heading">Section</h2><p>Section trống được đánh dấu và không phát được.</p></div></header>
      <div className="section-cards">
        {sections.map(section => <button key={section.id} type="button" className={`section-card${current?.id === section.id ? " playing" : ""}${section.empty ? " empty" : ""}`}
          disabled={section.empty || busy && current?.id === section.id} aria-label={section.empty ? `${section.label} (trống)` : `Phát ${section.label} từ kho`} onClick={() => play(section.id)}>
          <strong>{section.label}</strong><small>{section.empty ? "Trống · chưa có dữ liệu" : `${section.bars} ô · ${section.events} sự kiện`}</small></button>)}
      </div>
    </section>

    <section className="panel pad chord-panel" aria-labelledby="saved-chords-heading">
      <h2 id="saved-chords-heading">Hợp âm</h2>
      <label className="chord-field"><span>Chuỗi hợp âm</span><input type="text" spellCheck={false} aria-label="Chuỗi hợp âm của Style" value={chords} disabled={busy}
        onChange={event => { setChords(event.target.value); setTouched(true); setPlayError(""); }} /></label>
      <p className="hint">Tách ô bằng dấu |. Dùng C/E cho bass đảo; <code>@n</code> tính theo đơn vị mẫu số của số chỉ nhịp {meterLabel(document.meta.meter)}.</p>
      <ChordTimeline text={chords} meter={document.meta.meter} now={now} />
      <p className="now-chord" role="status" data-testid="current-chord">{now ? `Đang phát: ${now.chord?.symbol ?? "—"} · Ô ${now.bar} · Vị trí ${now.beat}` : "Chưa phát"}</p>
    </section>

    {advanced && <section className="panel pad advanced-data" aria-labelledby="saved-advanced-heading" data-testid="saved-advanced">
      <h2 id="saved-advanced-heading">Thiết lập nâng cao</h2>
      <dl>
        <dt>Style ID</dt><dd>{stored.styleId}</dd>
        <dt>Bản (revision)</dt><dd>{stored.revision} · {stateText[stored.state]}{stored.contentHash ? ` · SHA-256 ${stored.contentHash.slice(0, 16)}…` : ""}</dd>
        <dt>Phiên bản schema</dt><dd>tài liệu {document.schemaVersion} · engine Style {document.style.schemaVersion}</dd>
        <dt>Nguồn</dt><dd>{document.source.kind}{document.source.format ? ` · ${document.source.format}` : ""}{document.source.sha256 ? ` · ${document.source.sha256.slice(0, 16)}…` : ""}</dd>
        <dt>Quyền sử dụng</dt><dd>{document.rights.basis ?? "Chưa nêu"}{document.rights.confirmed ? " · đã xác nhận" : " · chưa xác nhận"} — {document.rights.statement || "không có ghi chú"}</dd>
        <dt>Tham chiếu âm sắc</dt><dd>{document.soundRefs.map(ref => `${ref.instrumentId}@${ref.instrumentRevision} (${ref.trackIds.length} track)`).join(", ")}</dd>
        <dt>Sound Library</dt><dd>{document.style.soundPack.id}@{document.style.soundPack.revision}</dd>
      </dl>
      {document.warnings.length > 0 && <details open><summary>{document.warnings.length} cảnh báo được lưu cùng Style</summary><ul>{document.warnings.map(item => <li key={item}>{item}</li>)}</ul></details>}
      <p className="hint">CASM, Bank Select, Program Change, kênh nguồn/đích, ánh xạ phím trống và articulation chỉ xem được khi mở file nguồn trong Style Import Lab. Style đã lưu chứa kết quả đã chuẩn hóa của chúng.</p>
    </section>}
    </div>
    <aside className="wb-studio" aria-label="Nghe thử và mixer">
    <ContinuousAudition mapped={sections.filter(section => !section.empty).map(section => section.id).filter((id): id is AuditionSectionType => ["main-a", "main-b", "fill-a", "fill-b"].includes(id))}
      ready={!busy || current?.id === "sequence"} playing={current?.id === "sequence" && snapshot.phase !== "stopped"} onPlay={playSequence} onStop={stop}
      position={current?.id === "sequence" && now ? `${now.chord?.symbol ?? "—"} · Ô ${now.bar} · Vị trí ${now.beat}` : undefined} />
    <BasicMixPanel tracks={infos} mixer={mixer} baseline={baseline.current} sourceMixer={sourceMixer} genre={genre} onGenre={setGenre} measure={measureTracks}
      locked={busy} before={beforeMix} listening={listening} onListening={setListening} onApply={applyBasicMix} onKeepSource={keepSourceMix} onReset={resetMix} />
    <section className="panel pad saved-mixer" aria-labelledby="saved-mixer-heading">
      <header className="panel-heading"><div><h2 id="saved-mixer-heading">Track và âm sắc</h2></div>
        <label className="master-field"><span>Master</span><input type="range" min="-32" max="0" step="1" aria-label="Master volume của Style" value={mixer.masterGainDb}
          onChange={event => { setMixer(previous => ({ ...previous, masterGainDb: Number(event.target.value) })); setTouched(true); }} /><output>{mixer.masterGainDb} dB</output></label>
        <div className="master-meter-row"><LevelMeter master reading={levels?.master} label="Mức Master của Style" />
          {levels?.master.clipped && <button type="button" className="clear-clip" onClick={clearClip}>Clip! Xóa cảnh báo</button>}</div></header>
      <div className="saved-tracks">
        {(styleNow ?? document.style).tracks.map(track => {
          const state = mixer.tracks[track.id] ?? { gainDb: 0, pan: 0, mute: false, solo: false };
          const chosen = instruments[track.id] ?? track.instrumentId;
          const allowed = new Set(options[track.id] ?? []);
          return <div key={track.id} className={`saved-track${state.mute || soloActive && !state.solo ? " muted" : ""}`} data-track-id={track.id}>
            <div className="track-identity"><strong>{track.label ?? track.id}</strong>{roles[track.id] && <span className="role-badge" data-role={roles[track.id]}>{roleLabels[roles[track.id]]}</span>}<small>{track.role} · {track.id}</small></div>
            <div className="track-instrument-cell"><select aria-label={`Âm sắc của track ${track.label ?? track.id}`} value={chosen} disabled={busy}
              onChange={event => { setInstruments(previous => ({ ...previous, [track.id]: event.target.value })); setTouched(true); stop(); }}>
              {Array.from(library, ([family, items]) => {
                const shown = items.filter(item => allowed.has(item.id) || item.id === chosen);
                return shown.length ? <optgroup key={family} label={familyName(family)}>{shown.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}</optgroup> : null;
              })}
            </select>
              <button type="button" className="audition-track" aria-label={`Nghe thử âm sắc track ${track.label ?? track.id}`} onClick={() => auditionInstrument(chosen)}>Nghe thử</button></div>
            <label className="track-volume"><span className="mobile-mixer-label">Volume</span><input type="range" min="-60" max="6" step="0.1" aria-label={`Volume track ${track.label ?? track.id}`} value={state.gainDb}
              onChange={event => setTrackMix(track.id, { gainDb: Number(event.target.value) })} /><output>{Number(state.gainDb.toFixed(1))} dB</output></label>
            <div className="track-meter"><LevelMeter reading={levels?.tracks[track.id]} label={`Mức track ${track.label ?? track.id}`} />
              {levels?.tracks[track.id]?.clipped && <small className="track-warning" role="status">Clip ở {track.label ?? track.id}: hạ Volume.</small>}</div>
            <label className="track-volume track-pan"><span className="mobile-mixer-label">Pan</span><input type="range" min="-1" max="1" step="0.01" aria-label={`Pan track ${track.label ?? track.id}`} value={state.pan}
              onChange={event => setTrackMix(track.id, { pan: Number(event.target.value) })} /><output>{panDisplay(state.pan)}</output></label>
            <div className="mix-toggles"><button type="button" className="toggle" aria-pressed={state.solo} aria-label={`Solo track ${track.label ?? track.id}`} onClick={() => setTrackMix(track.id, { solo: !state.solo })}>Solo</button>
              <button type="button" className="toggle" aria-pressed={state.mute} aria-label={`Mute track ${track.label ?? track.id}`} onClick={() => setTrackMix(track.id, { mute: !state.mute })}>Mute</button></div>
          </div>;
        })}
      </div>
      <p className="hint">Chỉ hiện âm sắc tương thích với dữ liệu đã lưu của track (trống: cùng bộ tiếng; nhạc cụ giai điệu: đủ articulation). Đổi ánh xạ phím trống cần mở file nguồn.</p>
    </section>

    {mixerNotesList.length > 0 && <div className="panel pad mixer-notes" role="note">{mixerNotesList.map(note => <p key={note}>{note}</p>)}</div>}
    </aside></div>

    <StyleEditorPanel defaultOpen>{() => <StyleEditor playback={working} styleId={stored.styleId} chords={chords} tempoBpm={tempo} busy={busy} instrumentName={id => labInstrumentCatalog.find(item => item.id === id)?.displayName ?? id}
      playing={current && snapshot.phase !== "stopped" ? { score: current.playable.score, tick: snapshot.tick } : undefined} onPlaySection={play} onStop={stop} edit={editApi} />}</StyleEditorPanel>

    {(playError || snapshot.error) && <p className="error" role="alert">{playError || snapshot.error}</p>}
    {warnings.length > 0 && <details className="panel warnings"><summary>Cảnh báo phát <span>{warnings.length}</span></summary><ul>{warnings.map(item => <li key={item}>{item}</li>)}</ul></details>}

    <TransportDock phase={snapshot.phase} sectionLabel={lastSection ? sections.find(section => section.id === lastSection)?.label : undefined}
      canPlay={!!lastSection} onPlay={() => lastSection && play(lastSection)} onStop={stop} onRestart={() => { const id = current?.id ?? lastSection; if (id === "sequence") { if (lastSequence) playSequence(lastSequence); } else if (id) play(id); }}
      repeat={repeat} onRepeat={value => { setRepeat(value); if (current) player.setLoop(value ? { startTick: 0, endTick: current.playable.score.durationTicks } : undefined); }}
      tempo={tempo} onTempo={edit(setTempo)} progress={current ? snapshot.tick / current.playable.score.durationTicks : 0}
      position={now ? `${now.chord?.symbol ?? "—"} · Ô ${now.bar} · Vị trí ${now.beat}` : undefined} />

    {saving && <SaveStyleDialog catalog={catalog} buildDocument={buildDocument} meter={meterLabel(document.meta.meter)} sourceLabel={document.source.fileName ?? document.source.kind}
      initial={{ name, categoryId: stored.categoryId, description: document.meta.description, tags: document.meta.tags, tempoBpm: tempo, rights: document.rights }}
      link={{ styleId: stored.styleId, revision: stored.revision, version: stored.styleVersion }}
      onReopen={() => {
        setSaving(false);
        // "Newest data" means the newest revision of the Style: another administrator's save may have opened revision N+1 since this editor loaded.
        void catalog.getStyle(target.styleId).then(style => {
          if (style.record.latestRevision !== target.revision) onSwitch({ styleId: target.styleId, revision: style.record.latestRevision });
          else load();
        }, () => load());
      }}
      onSaved={result => {
        onSaved(result);
        if (result.action === "save-as-new") setSwitchTo({ styleId: result.styleId, revision: result.revision });
        else load();
      }} onClose={() => { setSaving(false); if (switchTo) { setSwitchTo(undefined); onSwitch(switchTo); } }} />}
  </div>;
}

