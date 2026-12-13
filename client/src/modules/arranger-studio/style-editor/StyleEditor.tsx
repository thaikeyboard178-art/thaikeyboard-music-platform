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
import { clamp, labelWidth, modeLabel, positionLabel, trackColor, zoomRange, type EditorMode, type Layer } from "./layout";
import { buildStyleView, laneLabel, playheadIn, sectionOrderForView, selectionScope, type EditScope, type Selection, type StyleView } from "./model";
import { pitchName } from "./drum-names";
import { PatternView } from "./PatternView";
import { PianoRollView } from "./PianoRollView";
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
}

const layers: readonly { id: Layer; label: string; title: string }[] = [
  { id: "source", label: "Nguồn", title: "Pattern nguồn của Style, chưa áp dụng hợp âm" },
  { id: "real", label: "Thực tế", title: "Nốt Engine phát sau khi áp dụng hợp âm" },
  { id: "both", label: "Cả hai", title: "Nguồn (viền) chồng lên thực tế (tô màu)" },
];

export function StyleEditor({ playback, styleId, chords, tempoBpm, instrumentName, playing, busy, onPlaySection, onStop, onScopeChange, section: hostSection, focusTrackId }: StyleEditorProps) {
  // The view is rebuilt from the Engine when the Style, the instruments, the chords or the tempo change; not on every mixer move or player tick.
  const trackSignature = playback.style.tracks.map(track => `${track.id}:${track.instrumentId}:${track.label ?? ""}`).join("|");
  const view: StyleView = useMemo(() => buildStyleView(playback, { chords, tempoBpm }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playback.style.sections, trackSignature, playback.style.meter, chords, tempoBpm, playback.meta.defaultTempoBpm]);
  const firstFilled = sectionOrderForView.find(type => !view.sections[type].empty) ?? "main-a";
  const [mode, setMode] = useState<EditorMode>("pattern");
  const [layer, setLayer] = useState<Layer>("both");
  const [selection, setSelection] = useState<Selection>({ sectionType: firstFilled });
  const [zooms, setZooms] = useState<Record<EditorMode, number>>({ pattern: zoomRange.pattern[2], roll: zoomRange.roll[2], arrangement: zoomRange.arrangement[2] });
  const [rowHeight, setRowHeight] = useState(14);
  const [follow, setFollow] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);

  const type = selection.sectionType;
  const section = view.sections[type];
  const trackId = selection.trackId && view.tracks.some(track => track.id === selection.trackId) ? selection.trackId
    : view.tracks.find(track => section.tracks[track.id]?.source.length)?.id ?? view.tracks[0]?.id;
  useEffect(() => { onScopeChange?.(selectionScope(styleId, { ...selection, ...(trackId ? { trackId } : {}) }, view)); }, [onScopeChange, styleId, selection, trackId, view]);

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

  const inspector = useInspector(view, selection);

  return <section className="vse" data-testid="style-editor" data-mode={mode} data-layer-shown={layer} aria-label="Style Editor">
    <header className="vse-bar">
      <div className="vse-title"><strong>Style Editor</strong><span className="vse-badge" title="Chế độ quan sát: chưa chỉnh sửa MIDI, chưa nhờ AI sáng tác lại">Chỉ xem · dữ liệu từ Engine</span></div>
      <div className="vse-modes" role="tablist" aria-label="Chế độ hiển thị">
        {(Object.keys(modeLabel) as EditorMode[]).map(id => <button key={id} type="button" role="tab" aria-selected={mode === id} className={mode === id ? "on" : ""} data-mode-tab={id} onClick={() => setMode(id)}>{modeLabel[id]}</button>)}
      </div>
      <div className="vse-sections" role="group" aria-label="Section">
        {sectionOrderForView.map(id => { const item = view.sections[id];
          return <button key={id} type="button" className={`${type === id ? "on" : ""}${item.empty ? " empty" : ""}${head?.type === id ? " playing" : ""}`} aria-pressed={type === id} data-section-chip={id} onClick={() => pickSection(id)} title={item.empty ? `${item.label}: chưa có dữ liệu` : `${item.label} · ${item.bars} ô`}>{item.label}</button>; })}
      </div>
      <div className="vse-tools">
        {mode !== "arrangement" && <div className="vse-layers" role="group" aria-label="Lớp dữ liệu">{layers.map(item => <button key={item.id} type="button" className={layer === item.id ? "on" : ""} aria-pressed={layer === item.id} title={item.title} data-layer={item.id} onClick={() => setLayer(item.id)}>{item.label}</button>)}</div>}
        <label className="vse-zoom"><span>Zoom</span>
          <button type="button" aria-label="Thu nhỏ" onClick={() => setZoom(zoom / 1.25)}>−</button>
          <input type="range" min={zoomRange[mode][0]} max={zoomRange[mode][1]} value={zoom} aria-label="Zoom trục thời gian" onChange={event => setZoom(Number(event.target.value))} />
          <button type="button" aria-label="Phóng to" onClick={() => setZoom(zoom * 1.25)}>+</button></label>
        {mode === "roll" && <label className="vse-zoom"><span>Cao</span><input type="range" min={8} max={24} value={rowHeight} aria-label="Chiều cao hàng" onChange={event => setRowHeight(Number(event.target.value))} /></label>}
        <label className="vse-follow"><input type="checkbox" checked={follow} onChange={event => setFollow(event.target.checked)} /> Theo con trỏ</label>
        {playingHere ? <button type="button" className="vse-play on" onClick={onStop} aria-label="Dừng phát trong Style Editor">■ Dừng</button>
          : <button type="button" className="vse-play" disabled={busy || section.empty || !!section.error} onClick={() => onPlaySection(type)} aria-label={`Phát ${section.label} trong Style Editor`}>▶ Phát {section.label}</button>}
      </div>
    </header>

    {mode === "roll" && <div className="vse-trackbar" role="group" aria-label="Chọn track">
      {view.tracks.map((track, index) => <button key={track.id} type="button" className={track.id === trackId ? "on" : ""} aria-pressed={track.id === trackId} data-roll-track={track.id}
        onClick={() => select({ sectionType: type, trackId: track.id })}><b style={{ background: trackColor(index) }} aria-hidden="true" />{track.label}</button>)}
    </div>}

    {section.error && <p className="vse-warn" role="alert">Engine không dựng được nốt thực tế của {section.label} với hợp âm hiện tại: {section.error}. Vẫn hiển thị pattern nguồn.</p>}
    {section.empty && mode !== "arrangement" && <p className="vse-warn" role="status">{section.label} chưa có dữ liệu trong Style này.</p>}

    <div className="vse-scroll" ref={scroller} tabIndex={0} aria-label={`Vùng dữ liệu ${modeLabel[mode]}`} data-testid="vse-scroll">
      {mode === "pattern" && <PatternView view={view} section={section} selection={{ ...selection, ...(trackId ? { trackId } : {}) }} onSelect={select} layer={layer} zoom={zoom} playheadTick={playheadTick} instrumentName={instrumentName} />}
      {mode === "roll" && trackId && <PianoRollView view={view} section={section} selection={{ ...selection, trackId }} onSelect={select} layer={layer} zoom={zoom} playheadTick={playheadTick} instrumentName={instrumentName} trackId={trackId} rowHeight={rowHeight} />}
      {mode === "arrangement" && <ArrangementView view={view} selection={selection} onSelect={select} onOpenRoll={next => { select(next); setMode("roll"); }} zoom={zoom} playhead={head} instrumentName={instrumentName} />}
    </div>

    <footer className="vse-foot">
      <p data-testid="vse-status" role="status">{section.label} · {section.bars} ô · {view.tempoBpm} BPM · {view.meter.numerator}/{view.meter.denominator} · {chords || "—"} · {counts.source} nốt nguồn → {counts.real} nốt thực tế
        {head && head.type !== type && mode !== "arrangement" ? ` · đang phát ${view.sections[head.type].label}` : ""}</p>
      <div className="vse-inspector" data-testid="vse-inspector" aria-live="polite">{inspector ?? <span>Chọn một nốt để xem dữ liệu nguồn và nốt thực tế sau hợp âm.{mode === "roll" && rollTrack ? ` Track: ${rollTrack.label}.` : ""}</span>}</div>
    </footer>
  </section>;
}

function useInspector(view: StyleView, selection: Selection) {
  return useMemo(() => {
    if (!selection.noteKey || !selection.trackId) return undefined;
    const data = view.sections[selection.sectionType].tracks[selection.trackId];
    if (!data) return undefined;
    const real = data.real.find(note => note.key === selection.noteKey);
    const source = data.source.find(note => note.key === (real?.sourceKey ?? selection.noteKey));
    if (!real && !source) return undefined;
    const when = (tick: number) => positionLabel(tick, view.barTicks, view.beatTicks, view.stepTicks);
    const realized = source && !real ? data.real.filter(note => note.sourceKey === source.key) : [];
    return <>
      <dl>
        {source && <><dt>Nguồn (pattern)</dt><dd>{source.label}{source.sourceMidi === undefined ? " · theo hợp âm" : ` · nốt nguồn ${pitchName(source.sourceMidi)}`} · {when(source.tick)} · dài {source.durationTicks} tick · velocity {source.velocity}{source.loop ? " · bản lặp của pattern ngắn" : ""}</dd></>}
        {real && <><dt>Thực tế (Engine)</dt><dd>{real.kind === "hit" ? laneLabel(real.lane) : `${pitchName(real.midi!)} (MIDI ${real.midi})`}{real.chord ? ` · hợp âm ${real.chord}` : ""} · {when(real.startTick)} · dài {real.endTick - real.startTick} tick · velocity {real.velocity}{real.articulation ? ` · ${real.articulation}` : ""}</dd></>}
        {realized.length > 0 && <><dt>Thực tế (Engine)</dt><dd>{realized.map(note => note.kind === "hit" ? laneLabel(note.lane) : pitchName(note.midi!)).join(" · ")}{realized[0].chord ? ` · hợp âm ${realized[0].chord}` : ""}</dd></>}
      </dl>
    </>;
  }, [view, selection]);
}
