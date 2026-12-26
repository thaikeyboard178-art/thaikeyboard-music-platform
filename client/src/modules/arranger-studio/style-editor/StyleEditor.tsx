/**
 * MT-05V2.R16D · Style Editor (observation mode). Three views of the SAME Engine data: Pattern (step sequencer), Piano Roll and Arrangement.
 * It reads the Style and the Engine's compiled notes; it changes nothing and has no audio of its own: playing a section goes through the
 * Style Manager's player, and the playback cursor follows that player's position.
 *
 * Built so editing can come later without redesign: every selection maps to an `EditScope` (style, section, track, source events), notes keep
 * stable keys and event indexes, and `onScopeChange` is the single place a host (an editor, an AI "rewrite this track / section" request) hooks in.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Arrangement } from "../arrangement";
import type { StudioSectionType } from "../model";
import type { Playback } from "../style-library/document";
import { ArrangementView, arrangementLayout } from "./ArrangementView";
import { WordsContext, localize, plainWords, type Words } from "./words";
import { CasmContext, CasmBadge, type CasmUi } from "./casm-ui";
import { foldZones, sectionTrackRules, trackCasm } from "./casm-info";
import { parseChord, type Chord } from "../chords";
import { clamp, labelWidth, modeLabel, positionLabel, trackColor, zoomRange, type EditorMode, type Layer } from "./layout";
import { buildStyleView, laneLabel, playheadIn, sectionOrderForView, selectionScope, type EditScope, type Selection, type StyleView } from "./model";
import { pitchName } from "./drum-names";
import { PatternView } from "./PatternView";
import { PianoRollView } from "./PianoRollView";
import { EditBar, TrackPanel } from "./EditPanels";
import type { EditApi, EditCtx } from "./edit-context";
import { addNote, clipFromEvents, copyBar, deleteEvents, duplicateEvents, pasteClip, quantizeEvents, subdivisionTicks, trackKind, updateEvents, type Clip, type EventPatch, type SubdivisionId } from "./edit";
import type { EditValidation } from "./validate";
import type { StudioStyle } from "../model";
import "./style-editor.css";

export interface StyleEditorProps {
  readonly playback: Playback;
  readonly styleId: string;
  readonly chords: string;
  readonly tempoBpm?: number;
  readonly instrumentName: (instrumentId: string) => string;
  /** The score being played and the player's tick, when something is playing. */
  readonly playing?: { readonly score: Arrangement; readonly tick: number };
  readonly busy: boolean;
  readonly onPlaySection: (type: StudioSectionType) => void;
  readonly onStop: () => void;
  /** Reserved for editing and AI: called with the scope the administrator is looking at. Nothing is written by this view. */
  readonly onScopeChange?: (scope: EditScope) => void;
  /** R16E: a host that owns the player (the Import Lab) can steer the editor to the section it just played and to the track chosen elsewhere. */
  readonly section?: StudioSectionType;
  readonly focusTrackId?: string;
  /** R16F: when given, the editor can write MIDI edits into the Style (through this host). Without it the editor stays read-only. */
  readonly edit?: EditApi;
  /** R24: the host switches editing on and off (the Studio's Edit switch); without it the editor keeps its own toggle. */
  readonly editMode?: boolean;
  /** R24: translates the editor's own words (the Studio passes its dictionary; the Admin keeps Vietnamese). */
  readonly tr?: Words;
}

const layers: readonly { id: Layer; label: string; title: string }[] = [
  { id: "source", label: "Nguồn", title: "Pattern nguồn của Style, chưa áp dụng hợp âm" },
  { id: "real", label: "Thực tế", title: "Nốt Engine phát sau khi áp dụng hợp âm" },
  { id: "both", label: "Cả hai", title: "Nguồn (viền) chồng lên thực tế (tô màu)" },
];

export function StyleEditor({ playback, styleId, chords, tempoBpm, instrumentName, playing, busy, onPlaySection, onStop, onScopeChange, section: hostSection, focusTrackId, edit, editMode, tr = plainWords }: StyleEditorProps) {
  // The view is rebuilt from the Engine when the Style, the instruments, the chords or the tempo change; not on every mixer move or player tick.
  const trackSignature = playback.style.tracks.map(track => `${track.id}:${track.instrumentId}:${track.label ?? ""}`).join("|");
  const view: StyleView = useMemo(() => buildStyleView(playback, { chords, tempoBpm }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playback.style.sections, trackSignature, playback.style.meter, chords, tempoBpm, playback.meta.defaultTempoBpm]);
  const firstFilled = sectionOrderForView.find(type => !view.sections[type].empty) ?? "main-a";
  const [mode, setMode] = useState<EditorMode>("pattern");
  const [layer, setLayer] = useState<Layer>("both");
  const [selection, setSelection] = useState<Selection>({ sectionType: hostSection ?? firstFilled });
  const [zooms, setZooms] = useState<Record<EditorMode, number>>({ pattern: zoomRange.pattern[2], roll: zoomRange.roll[2], arrangement: zoomRange.arrangement[2] });
  const [rowHeight, setRowHeight] = useState(14);
  const [follow, setFollow] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);

  const type = selection.sectionType;
  const section = view.sections[type];
  const trackId = selection.trackId && view.tracks.some(track => track.id === selection.trackId) ? selection.trackId
    : view.tracks.find(track => section.tracks[track.id]?.source.length)?.id ?? view.tracks[0]?.id;
  const [editedSelection, setEditedSelection] = useState<readonly number[]>([]);
  useEffect(() => { onScopeChange?.({ ...selectionScope(styleId, { ...selection, ...(trackId ? { trackId } : {}) }, view), ...(editedSelection.length ? { eventIndexes: editedSelection } : {}) }); }, [onScopeChange, styleId, selection, trackId, view, editedSelection]);

  useEffect(() => { if (hostSection) setSelection(previous => previous.sectionType === hostSection ? previous : { ...previous, sectionType: hostSection }); }, [hostSection]);
  useEffect(() => { if (focusTrackId) setSelection(previous => previous.trackId === focusTrackId || !view.tracks.some(item => item.id === focusTrackId) ? previous : { ...previous, trackId: focusTrackId }); }, [focusTrackId, view]);

  const zoom = zooms[mode];
  const setZoom = useCallback((value: number) => setZooms(previous => ({ ...previous, [mode]: clamp(Math.round(value), zoomRange[mode][0], zoomRange[mode][1]) })), [mode]);
  // Ctrl / ⌘ + wheel zooms the time axis; a plain wheel scrolls.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => { if (!event.ctrlKey && !event.metaKey) return; event.preventDefault(); setZoom(zoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12)); };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [zoom, setZoom]);

  const head = playing ? playheadIn(playing.score, playing.tick) : undefined;
  const ppt = zoom / view.beatTicks;
  const playheadTick = head && head.type === type && mode !== "arrangement" ? head.localTick : undefined;
  const cursorX = head ? (mode === "arrangement" ? (arrangementLayout(view, zoom).offsets.get(head.type) ?? 0) + head.localTick * ppt : head.type === type ? head.localTick * ppt : undefined) : undefined;
  useEffect(() => {
    const element = scroller.current;
    if (!follow || cursorX === undefined || !element) return;
    const left = element.scrollLeft, visible = element.clientWidth - labelWidth;
    if (cursorX < left || cursorX > left + visible - 48) element.scrollLeft = Math.max(0, cursorX - 40);
  }, [cursorX, follow]);

  const select = (next: Selection) => setSelection(previous => ({ ...next, trackId: next.trackId ?? (next.sectionType === previous.sectionType ? previous.trackId : undefined) }));
  const pickSection = (next: StudioSectionType) => setSelection({ sectionType: next, ...(trackId ? { trackId } : {}) });
  const playingHere = !!playing;
  const counts = Object.values(section.tracks).reduce((sum, item) => ({ source: sum.source + item.source.filter(note => note.loop === 0).length, real: sum.real + item.real.length }), { source: 0, real: 0 });
  const rollTrack = view.tracks.find(track => track.id === trackId);

  // ---- R24B: chord-dependent tracks. The chord is the one under the playhead (when it is in this Section), else the first chord of the Section. -----------------------
  const chordSymbol = (head && head.type === type ? section.chords.find(span => head.localTick >= span.startTick && head.localTick < span.endTick)?.symbol : undefined) ?? section.chords[0]?.symbol ?? "";
  const currentChord: Chord | undefined = useMemo(() => { try { return chordSymbol ? parseChord(chordSymbol) : undefined; } catch { return undefined; } }, [chordSymbol]);
  const casmStyle = edit?.style ?? playback.style;
  const casmUi: CasmUi = useMemo(() => ({
    chordSymbol,
    of: (id, sectionType) => trackCasm(casmStyle, sectionType, id, currentChord),
    foldOf: (id, sectionType) => foldZones(sectionTrackRules(casmStyle, sectionType, id)[0]),
  }), [casmStyle, currentChord, chordSymbol]);

  const inspector = useInspector(view, selection, tr);

  // ---- R16F: editing -----------------------------------------------------------------------------------------------------------------------------------------
  const [editingOwn, setEditing] = useState(false);
  const editing = editMode ?? editingOwn;
  const [tool, setTool] = useState<"select" | "draw">("select");
  const [snapId, setSnapId] = useState<SubdivisionId | "off">("1/16");
  const [quantId, setQuantId] = useState<SubdivisionId>("1/16");
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [clip, setClip] = useState<Clip>();
  const [extraLanes, setExtraLanes] = useState<Readonly<Record<string, readonly string[]>>>({});
  const [message, setMessage] = useState("");
  const [validation, setValidation] = useState<EditValidation>();
  const [panelOpen, setPanelOpen] = useState(false);
  const cursor = useRef(0);
  const active = !!edit && editing;
  const gridTicks = snapId === "off" ? 0 : subdivisionTicks(snapId);
  useEffect(() => { setSelected(new Set()); }, [type]);
  useEffect(() => { setEditedSelection([...selected].sort((a, b) => a - b)); }, [selected]);
  const shownLayer: Layer = active && layer === "real" ? "both" : layer;
  const eventsOf = (style: StudioStyle) => style.sections[type].events;

  /** Every edit goes through here: one Style in, one Style out, validated; a refusal is shown, never swallowed. */
  const [casmNotice, setCasmNotice] = useState<{ readonly chord: string; readonly example: string }>();
  const noticed = useRef(new Set<string>());
  useEffect(() => { setCasmNotice(undefined); }, [type, trackId, chordSymbol]);
  /** R24B: a note added or moved on a track that stays silent with the current chord: say so once per track and chord (never blocks, never changes data). */
  const warnSilent = (before: StudioStyle, next: StudioStyle) => {
    const was = before.sections[type].events, now = next.sections[type].events;
    if (now.length < was.length) return;
    const touched = new Set<string>();
    now.forEach((event, index) => { if (event.kind === "casm-note" && was[index] !== event) touched.add(event.trackId); });
    for (const id of touched) {
      const info = trackCasm(next, type, id, currentChord);
      const key = `${id}|${chordSymbol}`;
      if (!info.silent || noticed.current.has(key)) continue;
      noticed.current.add(key);
      setCasmNotice({ chord: chordSymbol, example: info.example ?? chordSymbol + "7" });
      return;
    }
  };

  const run = (change: (style: StudioStyle) => StudioStyle | { style: StudioStyle; indexes?: number[]; note?: string }, after?: (indexes?: number[]) => void) => {
    if (!edit) return;
    try {
      const result = change(edit.style);
      const next = "style" in result ? result.style : result;
      edit.commit(next);
      warnSilent(edit.style, next);
      setMessage("style" in result && result.note ? result.note : "");
      setValidation(undefined);
      after?.("style" in result ? result.indexes : undefined);
    } catch (error) { setMessage(error instanceof Error ? error.message : tr("Không thực hiện được thao tác.")); }
  };
  const selectedList = () => [...selected].sort((a, b) => a - b);
  const clipboardCtx = {
    copy: () => { if (!edit) return; try { const c = clipFromEvents(edit.style, type, selected); if (c) { setClip(c); setMessage(`${tr("Đã sao chép")} ${c.events.length} ${tr("nốt")}.`); } } catch (error) { setMessage(error instanceof Error ? error.message : ""); } },
    cut: () => { clipboardCtx.copy(); if (selected.size) run(style => deleteEvents(style, type, selected), () => setSelected(new Set())); },
    paste: () => { if (!clip || !trackId) return; run(style => pasteClip(style, type, trackId, clip, cursor.current), indexes => indexes && setSelected(new Set(indexes))); },
    duplicate: () => run(style => duplicateEvents(style, type, selected), indexes => indexes && setSelected(new Set(indexes))),
    remove: () => run(style => deleteEvents(style, type, selected), () => setSelected(new Set())),
  };
  const editCtx: EditCtx | undefined = active ? {
    selected, tool, gridTicks, defaultVelocity: 100, extraLanes,
    select: (indexes, mode, cursorTick) => {
      setSelected(previous => { const next = new Set(mode === "replace" ? [] : previous); for (const index of indexes) { if (mode === "toggle" && next.has(index)) next.delete(index); else next.add(index); } return next; });
      if (cursorTick !== undefined) cursor.current = cursorTick;
      const first = indexes[0] === undefined ? undefined : eventsOf(edit!.style)[indexes[0]];
      if (first) setSelection(previous => ({ ...previous, trackId: first.trackId, noteKey: `${type}/${first.trackId}/${indexes[0]}@0` }));
    },
    patch: (patches: ReadonlyMap<number, EventPatch>) => run(style => updateEvents(style, type, patches)),
    add: note => run(style => addNote(style, type, { ...note, velocity: 100 }), indexes => indexes && setSelected(new Set(indexes))),
    toggleHit: (track, hit, tick) => run(style => {
      const here = eventsOf(style).flatMap((event, index) => event.trackId === track && event.kind === "hit" && event.hit === hit && Math.round(event.tick / (gridTicks || view.stepTicks)) === Math.round(tick / (gridTicks || view.stepTicks)) ? [index] : []);
      if (here.length) return { style: deleteEvents(style, type, here), note: "" };
      const sameLane = eventsOf(style).find(event => event.trackId === track && event.kind === "hit" && event.hit === hit);
      return addNote(style, type, { trackId: track, tick, durationTicks: sameLane?.durationTicks ?? Math.min(gridTicks || view.stepTicks, 240), velocity: 100, hit });
    }, () => setSelected(new Set())),
    setCursor: tick => { cursor.current = tick; },
  } : undefined;
  const firstSelected = selected.size && edit ? eventsOf(edit.style)[selectedList()[0]] : undefined;
  const drumChoices = active && rollTrack?.kind === "drum" && edit
    ? edit.drumSounds(rollTrack.instrumentId).filter(hit => !(section.tracks[trackId!]?.lanes ?? []).includes(hit) && !(extraLanes[trackId!] ?? []).includes(hit)) : undefined;
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!active || !edit) return;
    if (["INPUT", "SELECT", "TEXTAREA"].includes((event.target as HTMLElement).tagName)) return;
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    const handled = () => event.preventDefault();
    if (key === "delete" || key === "backspace") { handled(); clipboardCtx.remove(); }
    else if (mod && key === "c") { handled(); clipboardCtx.copy(); }
    else if (mod && key === "x") { handled(); clipboardCtx.cut(); }
    else if (mod && key === "v") { handled(); clipboardCtx.paste(); }
    else if (mod && key === "d") { handled(); clipboardCtx.duplicate(); }
    else if (mod && key === "a") { handled(); if (trackId) setSelected(new Set(section.tracks[trackId]?.source.filter(note => note.loop === 0).map(note => note.eventIndex))); }
    else if (mod && key === "z" && !event.shiftKey) { handled(); event.stopPropagation(); edit.undo(); setSelected(new Set()); }
    else if (mod && (key === "y" || (key === "z" && event.shiftKey))) { handled(); event.stopPropagation(); edit.redo(); setSelected(new Set()); }
    else if (key === "escape") setSelected(new Set());
  };

  return <WordsContext.Provider value={tr}><CasmContext.Provider value={casmUi}><section className="vse" data-testid="style-editor" data-mode={mode} data-layer-shown={shownLayer} data-editing={active ? "on" : "off"} aria-label="Style Editor" tabIndex={-1} onKeyDown={onKeyDown}>
    <header className="vse-bar">
      <div className="vse-title"><strong>Style Editor</strong><span className="vse-badge" data-testid="vse-badge">{edit ? (active ? tr("Đang chỉnh sửa pattern nguồn") : tr("Dữ liệu từ Engine")) : tr("Chỉ xem · dữ liệu từ Engine")}</span>
      {edit && editMode === undefined && <button type="button" className={`vse-edittoggle${active ? " on" : ""}`} aria-pressed={active} data-testid="vse-edit-toggle" onClick={() => setEditing(value => !value)}>✎ Chỉnh sửa</button>}</div>
      <div className="vse-modes" role="tablist" aria-label={tr("Chế độ hiển thị")}>
        {(Object.keys(modeLabel) as EditorMode[]).map(id => <button key={id} type="button" role="tab" aria-selected={mode === id} className={mode === id ? "on" : ""} data-mode-tab={id} onClick={() => setMode(id)}>{tr(modeLabel[id])}</button>)}
      </div>
      <div className="vse-sections" role="group" aria-label="Section">
        {sectionOrderForView.map(id => { const item = view.sections[id];
          return <button key={id} type="button" className={`${type === id ? "on" : ""}${item.empty ? " empty" : ""}${head?.type === id ? " playing" : ""}`} aria-pressed={type === id} data-section-chip={id} onClick={() => pickSection(id)}>{item.label}</button>; })}
      </div>
      <div className="vse-tools">
        {mode !== "arrangement" && <div className="vse-layers" role="group" aria-label={tr("Lớp dữ liệu")}>{layers.map(item => <button key={item.id} type="button" className={shownLayer === item.id ? "on" : ""} aria-pressed={shownLayer === item.id} data-tip-off={tr(item.title)} data-layer={item.id} disabled={active && item.id === "real"} onClick={() => setLayer(item.id)}>{tr(item.label)}</button>)}</div>}
        <label className="vse-zoom"><span>Zoom</span>
          <button type="button" aria-label={tr("Thu nhỏ")} onClick={() => setZoom(zoom / 1.25)}>−</button>
          <input type="range" min={zoomRange[mode][0]} max={zoomRange[mode][1]} value={zoom} aria-label={tr("Zoom trục thời gian")} onChange={event => setZoom(Number(event.target.value))} />
          <button type="button" aria-label={tr("Phóng to")} onClick={() => setZoom(zoom * 1.25)}>+</button></label>
        {mode === "roll" && <label className="vse-zoom"><span>{tr("Cao")}</span><input type="range" min={8} max={24} value={rowHeight} aria-label={tr("Chiều cao hàng")} onChange={event => setRowHeight(Number(event.target.value))} /></label>}
        <label className="vse-follow"><input type="checkbox" checked={follow} onChange={event => setFollow(event.target.checked)} /> {tr("Theo con trỏ")}</label>
        {playingHere ? <button type="button" className="vse-play on" onClick={onStop} aria-label={tr("Dừng phát trong Style Editor")}>■ {tr("Dừng")}</button>
          : <button type="button" className="vse-play" disabled={busy || section.empty || !!section.error} onClick={() => onPlaySection(type)} aria-label={`${tr("Phát")} ${section.label} ${tr("trong Style Editor")}`}>▶ {tr("Phát")} {section.label}</button>}
      </div>
    </header>

    {active && edit && <EditBar tr={tr} api={edit} tool={tool} onTool={setTool} snap={snapId} onSnap={setSnapId} quantize={quantId} onQuantize={setQuantId} selectedCount={selected.size}
      onRunQuantize={() => run(style => quantizeEvents(style, type, selected, subdivisionTicks(quantId)))} velocity={firstSelected?.velocity}
      onVelocity={value => run(style => updateEvents(style, type, new Map(selectedList().map(index => [index, { velocity: value }] as const))))}
      canPaste={!!clip && !!trackId} onCopy={clipboardCtx.copy} onCut={clipboardCtx.cut} onPaste={clipboardCtx.paste} onDuplicate={clipboardCtx.duplicate} onDelete={clipboardCtx.remove}
      onReset={() => { edit.reset(); setSelected(new Set()); setValidation(undefined); setMessage("Đã khôi phục dữ liệu gốc của bản đang mở."); }}
      onValidate={() => setValidation(edit.validate())} validation={validation} panelOpen={panelOpen} onPanel={() => setPanelOpen(value => !value)}
      drumChoices={mode !== "arrangement" ? drumChoices : undefined} onAddLane={hit => trackId && setExtraLanes(previous => ({ ...previous, [trackId]: [...(previous[trackId] ?? []), hit] }))}
      barCopy={mode !== "arrangement" && trackId && section.tracks[trackId] ? { bars: section.tracks[trackId].patternBars, onCopy: (from, to) => run(style => copyBar(style, type, trackId, from, to)) } : undefined} message={message} />}
    {active && edit && !edit.level1 && panelOpen && <TrackPanel api={edit} style={edit.style} section={type} trackId={trackId} onSelectTrack={id => select({ sectionType: type, trackId: id })} onMessage={setMessage}
      onAddLanes={(id, lanes) => setExtraLanes(previous => ({ ...previous, [id]: lanes }))} />}

    {mode === "roll" && <div className="vse-trackbar" role="group" aria-label={tr("Chọn track")}>
      {view.tracks.map((track, index) => <button key={track.id} type="button" className={track.id === trackId ? "on" : ""} aria-pressed={track.id === trackId} data-roll-track={track.id}
        onClick={() => select({ sectionType: type, trackId: track.id })}><b style={{ background: trackColor(index) }} aria-hidden="true" />{track.label}<CasmBadge trackId={track.id} type={type} iconOnly /></button>)}
    </div>}

    {mode === "roll" && trackId && casmUi.of(trackId, type).words && <p className="vse-casm-line" data-testid="vse-casm-line"><CasmBadge trackId={trackId} type={type} /></p>}
    {casmNotice && <p className="vse-casm-notice" role="status" data-testid="vse-casm-notice"><span>{tr("Nốt đã thêm nhưng track này không phát với hợp âm {chord}. Đổi hợp âm (vd {example}) trong Chord Track để nghe.", casmNotice)}</span><button type="button" aria-label={tr("Đóng")} onClick={() => setCasmNotice(undefined)}>×</button></p>}

    {section.error && <p className="vse-warn" role="alert">{tr("Engine không dựng được nốt thực tế của {section} với hợp âm hiện tại: {error}. Vẫn hiển thị pattern nguồn.", { section: section.label, error: section.error })}.</p>}
    {section.empty && mode !== "arrangement" && <p className="vse-warn" role="status">{section.label} {tr("chưa có dữ liệu trong Style này.")}</p>}

    <div className="vse-scroll" ref={scroller} tabIndex={0} aria-label={`${tr("Vùng dữ liệu")} ${modeLabel[mode]}`} data-testid="vse-scroll">
      {mode === "pattern" && <PatternView view={view} section={section} selection={{ ...selection, ...(trackId ? { trackId } : {}) }} onSelect={select} layer={shownLayer} {...(editCtx ? { edit: editCtx } : {})} zoom={zoom} playheadTick={playheadTick} instrumentName={instrumentName} />}
      {mode === "roll" && trackId && <PianoRollView view={view} section={section} selection={{ ...selection, trackId }} onSelect={select} layer={shownLayer} {...(editCtx ? { edit: editCtx } : {})} zoom={zoom} playheadTick={playheadTick} instrumentName={instrumentName} trackId={trackId} rowHeight={rowHeight} />}
      {mode === "arrangement" && <ArrangementView view={view} selection={selection} onSelect={select} onOpenRoll={next => { select(next); setMode("roll"); }} zoom={zoom} playhead={head} instrumentName={instrumentName} />}
    </div>

    <footer className="vse-foot">
      <p data-testid="vse-status" role="status">{section.label} · {section.bars} {tr("ô nhịp")} · {view.tempoBpm} BPM · {view.meter.numerator}/{view.meter.denominator} · {chords || "—"} · {counts.source} {tr("nốt nguồn")} → {counts.real} {tr("nốt thực tế")}
        {head && head.type !== type && mode !== "arrangement" ? ` · ${tr("đang phát")} ${view.sections[head.type].label}` : ""}</p>
      <div className="vse-inspector" data-testid="vse-inspector" aria-live="polite">{inspector ?? <span>{tr("Chọn một nốt để xem dữ liệu nguồn và nốt thực tế sau hợp âm.")}{mode === "roll" && rollTrack ? ` Track: ${rollTrack.label}.` : ""}</span>}</div>
    </footer>
  </section></CasmContext.Provider></WordsContext.Provider>;
}

function useInspector(view: StyleView, selection: Selection, tr: Words) {
  return useMemo(() => {
    if (!selection.noteKey || !selection.trackId) return undefined;
    const data = view.sections[selection.sectionType].tracks[selection.trackId];
    if (!data) return undefined;
    const real = data.real.find(note => note.key === selection.noteKey);
    const source = data.source.find(note => note.key === (real?.sourceKey ?? selection.noteKey));
    if (!real && !source) return undefined;
    const when = (tick: number) => localize(tr, positionLabel(tick, view.barTicks, view.beatTicks, view.stepTicks));
    const realized = source && !real ? data.real.filter(note => note.sourceKey === source.key) : [];
    return <>
      <dl>
        {source && <><dt>{tr("Nguồn (pattern)")}</dt><dd>{localize(tr, source.label)}{source.sourceMidi === undefined ? ` · ${tr("theo hợp âm")}` : ` · ${tr("nốt nguồn")} ${pitchName(source.sourceMidi)}`} · {when(source.tick)} · {tr("dài")} {source.durationTicks} tick · velocity {source.velocity}{source.loop ? ` · ${tr("bản lặp của pattern ngắn")}` : ""}</dd></>}
        {real && <><dt>{tr("Thực tế (Engine)")}</dt><dd>{real.kind === "hit" ? localize(tr, laneLabel(real.lane)) : `${pitchName(real.midi!)} (MIDI ${real.midi})`}{real.chord ? ` · ${tr("hợp âm")} ${real.chord}` : ""} · {when(real.startTick)} · {tr("dài")} {real.endTick - real.startTick} tick · velocity {real.velocity}{real.articulation ? ` · ${real.articulation}` : ""}</dd></>}
        {realized.length > 0 && <><dt>{tr("Thực tế (Engine)")}</dt><dd>{realized.map(note => note.kind === "hit" ? localize(tr, laneLabel(note.lane)) : pitchName(note.midi!)).join(" · ")}{realized[0].chord ? ` · ${tr("hợp âm")} ${realized[0].chord}` : ""}</dd></>}
      </dl>
    </>;
  }, [view, selection, tr]);
}
