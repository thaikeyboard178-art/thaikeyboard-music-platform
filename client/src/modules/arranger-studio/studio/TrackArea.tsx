import type { InputProblem } from "./input-help";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { t, useLang } from "./i18n";
import { keyLabel } from "./key-store";
import type { MixLevels } from "../sampler";
import { LevelMeter } from "../style-manager/LevelMeter";
import { instrumentLabels } from "../style-import-lab/sound-pack";
import { clipBlocked, clipEndTick, snapTick, stripId, type Clip, type RecTrack } from "./tracks";
import { labelEvery, peaksOf } from "./waveform";
import { createPortal } from "react-dom";
import { scopeKey, type BarSource, type ChordBlock } from "./chord-lane";
import { contentX, followScroll, measureHead } from "./timeline-geometry";

/** Width of the track-list column; the lanes start right of it. */
/** R20D · The one sentence that says why this armed track cannot record, with the button or link that fixes it, right on the track. */
function InputNote(props: { id: string; problem: InputProblem; onRetry: () => void }) {
  const { problem } = props;
  return <span className="as-input-note" role="alert" data-testid={`track-input-note-${props.id}`} data-problem={problem.code} onPointerDown={event => event.stopPropagation()}>
    <span>{problem.message}</span>
    {problem.retry && <button type="button" className="as-input-retry" data-testid={`input-retry-${props.id}`} onClick={event => { event.stopPropagation(); props.onRetry(); }}>{t("Try again")}</button>}
    {problem.newTab && <a className="as-input-retry" data-testid={`input-newtab-${props.id}`} href={typeof window === "undefined" ? "#" : window.location.href} target="_blank" rel="noopener noreferrer">{t("Open in a new tab")}</a>}
  </span>;
}

export const zoomRange = [16, 480] as const;

export interface ChordLaneProps {
  readonly blocks: readonly ChordBlock[];
  readonly bars: readonly BarSource[];
  /** Meter units in a bar (4 in 4/4). */
  readonly units: number;
  readonly mode: "global" | "section";
  readonly onMode: (mode: "global" | "section") => void;
  readonly onQuick: () => void;
  /** The chord that is selected: its loop, bar of the loop and beat. */
  readonly selected?: { readonly scope: string; readonly index: number; readonly position: number };
  /** The playhead in meter units, for the sounding chord. */
  readonly playingUnit?: number;
  readonly heard: (symbol: string) => string;
  readonly onOpen: (bar: number, anchor: DOMRect, position?: number) => void;
  readonly onMove: (block: ChordBlock, bar: number, position: number) => void;
  readonly error?: string;
}

export const trackColors = ["#e05d5d", "#e0955d", "#d6c14a", "#6bbf6b", "#4ab8b0", "#5d94e0", "#8f6be0", "#d460a8"];

export interface TrackAreaProps {
  editing: ReturnType<typeof import("./RecordingEditor").useRecordingEditor>;
  readonly totalBars: number;
  readonly barTicks: number;
  readonly beatTicks: number;
  readonly pxPerBar: number;
  /** The playhead (song tick). */
  readonly tick: number;
  readonly playing: boolean;
  readonly loop?: { readonly startTick: number; readonly endTick: number };
  /** Simple Mode: only the Chord and Arranger lanes, no recording tools. */
  readonly simple?: boolean;
  /** R20G: the Style name and its details, drawn in the Arranger Track's name column (like the sound button of a MIDI track). */
  readonly styleHead?: React.ReactNode;
  readonly chordLane: ChordLaneProps;
  /** The Available Sections buttons (drawn above the lanes, next to the track buttons). */
  readonly sections: ReactNode;
  /** Simple Mode: quick song lengths (Loop Length). */
  readonly loopLength?: { readonly bars: number; readonly options: readonly number[]; readonly onPick: (bars: number) => void };
  readonly onSeekTick: (tick: number) => void;
  /** The Arranger lane's body (the Section strip, drawn at `pxPerBar`). */
  readonly arranger: ReactNode;
  readonly tracks: readonly RecTrack[];
  readonly clips: readonly Clip[];
  readonly secondsPerTick: number;
  readonly tempoBpm: number;
  readonly samplesOf: (clip: import("./tracks").AudioClip) => Float32Array | "missing" | undefined;
  readonly armed: ReadonlySet<string>;
  readonly solo: ReadonlySet<string>;
  readonly muted: (trackId: string) => boolean;
  readonly selectedTrack?: string;
  readonly selectedClip?: string;
  readonly levels?: MixLevels;
  /** While recording: where it started, and which tracks receive the take. */
  readonly recording?: { readonly fromTick: number; readonly trackIds: ReadonlySet<string> };
  /** Snap size in ticks, 0 = off. */
  readonly snapTicks: number;
  readonly onSelectTrack: (id: string) => void;
  readonly onSelectClip: (id: string | undefined) => void;
  readonly onArm: (id: string) => void;
  /** R20D: why an armed track cannot record yet (per kind), shown on the track itself. */
  readonly inputProblems?: Partial<Record<"midi" | "audio", InputProblem>>;
  readonly onRetryInput?: (kind: "midi" | "audio") => void;
  readonly onMute: (id: string) => void;
  readonly onSolo: (id: string) => void;
  readonly onMoveClip: (id: string, startTick: number, trackId: string) => void;
  readonly onAddTrack: (kind: "midi" | "audio") => void;
  readonly onMoveTrack: (id: string, offset: number) => void;
  /** Direct editing on the Track List (R18B): sound, name, colour, copy and removal need no Inspector. */
  readonly onPickSound: (id: string, anchor: DOMRect) => void;
  readonly onRenameTrack: (id: string, name: string) => void;
  readonly onColorTrack: (id: string, color: string) => void;
  readonly onDuplicateTrack: (id: string) => void;
  readonly onDeleteTrack: (id: string) => void;
  readonly recordingNow?: boolean;
  readonly zoom: { readonly in: () => void; readonly out: () => void; readonly fit: () => void };
  readonly snapOn: boolean;
  readonly onSnap: (on: boolean) => void;
  readonly inspectorOpen: boolean;
  readonly onInspector: (open: boolean) => void;
}

const xOf = (tick: number, props: Pick<TrackAreaProps, "barTicks" | "pxPerBar">) => tick / props.barTicks * props.pxPerBar;

export function TrackArea(props: TrackAreaProps) {
  const { pxPerBar, barTicks } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const width = Math.max(1, props.totalBars) * pxPerBar;
  const every = labelEvery(pxPerBar);
  const beats = Math.round(barTicks / props.beatTicks);
  const [dragging, setDragging] = useState<{ id: string; startTick: number; trackId: string }>();
  const [menu, setMenu] = useState<{ id: string; anchor: DOMRect }>();
  const [renaming, setRenaming] = useState<string>();
  const finishRename = (track: RecTrack, value: string) => { setRenaming(undefined); const name = value.trim(); if (name && name !== track.name) props.onRenameTrack(track.id, name); };

  // While the music plays the lanes follow the playhead, so recording and playback are always in view.
  useEffect(() => {
    const box = scroller.current;
    if (!box || !props.playing) return;
    const head = measureHead(box);
    const next = followScroll(box, head, contentX(head, props.tick, props.barTicks, props.pxPerBar));
    if (next !== undefined) box.scrollLeft = next;
  }, [props.tick, props.playing]); // eslint-disable-line react-hooks/exhaustive-deps

  function seek(event: React.MouseEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const tick = (event.clientX - box.left) / pxPerBar * barTicks;
    props.onSeekTick(Math.max(0, Math.floor(tick / props.beatTicks) * props.beatTicks));
  }

  const laneOf = (x: number, y: number, kind: Clip["kind"]) => {
    const element = (globalThis.document.elementsFromPoint(x, y).find(item => (item as HTMLElement).dataset?.laneKind === kind) as HTMLElement | undefined);
    return element?.dataset.laneTrack;
  };

  function startDrag(event: React.PointerEvent<HTMLElement>, clip: Clip) {
    props.editing.activate()
    if(props.editing.press(event,clip,props.barTicks/props.pxPerBar))return
    props.onSelectClip(clip.id);
    props.onSelectTrack(clip.trackId);
    if (event.button !== 0) return;
    const origin = { x: event.clientX, start: clip.startTick };
    let moved = false;
    const target = event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    const place = (move: PointerEvent) => {
      const dx = move.clientX - origin.x;
      if (!moved && Math.abs(dx) < 3 && Math.abs(move.clientY - event.clientY) < 6) return undefined;
      moved = true;
      const raw = Math.max(0, origin.start + dx / pxPerBar * barTicks);
      const startTick = props.snapOn && props.snapTicks > 0 ? snapTick(raw, props.snapTicks) : raw;
      const trackId = laneOf(move.clientX, move.clientY, clip.kind) ?? clip.trackId;
      return { id: clip.id, startTick, trackId };
    };
    const onMove = (move: PointerEvent) => { const next = place(move); if (next) setDragging(next); };
    const onUp = (move: PointerEvent) => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      target.removeEventListener("pointercancel", onCancel);
      const next = place(move);
      setDragging(undefined);
      if (next && moved) props.onMoveClip(next.id, next.startTick, next.trackId);
    };
    const onCancel = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      target.removeEventListener("pointercancel", onCancel);
      setDragging(undefined);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
    target.addEventListener("pointercancel", onCancel);
  }

  const anySolo = props.solo.size > 0;
  const laneStyle = { width, ["--bar" as string]: `${pxPerBar}px` };
  return <section className="as-trackarea" aria-label={t("Tracks")} data-testid="track-area">
    <div className="as-ta-tools" role="toolbar" aria-label={t("Track tools")}>
      {!props.simple && <>
        <button type="button" data-testid="add-midi-track" data-tip="Add MIDI Track" data-tip-body="Adds a track you record with a MIDI keyboard. Its sound starts as Grand Piano; click the sound name to change it." onClick={() => props.onAddTrack("midi")}>{t("＋ MIDI Track")}</button>
        <button type="button" data-testid="add-audio-track" data-tip="Add Audio Track" data-tip-body="Adds a track you record with a microphone or audio interface." onClick={() => props.onAddTrack("audio")}>{t("＋ Audio Track")}</button>
        <span className="as-ta-sep" aria-hidden="true" />
      </>}
      {props.sections}
      {props.simple && props.loopLength && <div className="as-looplen" role="group" aria-label={t("Loop Length")} data-testid="loop-length">
        <span className="as-add-label">{t("Loop Length")}</span>
        {props.loopLength.options.map(bars => <button key={bars} type="button" className="as-seg" aria-pressed={props.loopLength!.bars === bars} data-testid={`loop-length-${bars}`}
          data-tip={t("{n} bars", { n: bars })} data-tip-body={t("Makes the song {n} bars long by lengthening or shortening the Main sections. No Section or chord is removed.", { n: bars })} onClick={() => props.loopLength!.onPick(bars)}>{bars}</button>)}
      </div>}
      <span className="as-ta-spacer" />
      {!props.simple && <>
        <button type="button" className="as-toggle" aria-pressed={props.inspectorOpen} data-testid="toggle-inspector" data-tip="Inspector" data-tip-body="Shows or hides the advanced settings of the selected track and clip." onClick={() => props.onInspector(!props.inspectorOpen)}>{t("Inspector")}</button>
        <button type="button" className={`as-toggle`} aria-pressed={props.snapOn} data-testid="snap-toggle" data-tip-keys={keyLabel("snap") || undefined} data-tip="Snap to Grid" data-tip-body="Clips snap to the beat when you move them." onClick={() => props.onSnap(!props.snapOn)}>Snap {props.snapOn ? "On" : "Off"}</button>
      </>}
      <div className="as-zoom" role="group" aria-label={t("Zoom")}>
        <button type="button" aria-label={t("Zoom out")} data-testid="zoom-out" data-tip-keys={keyLabel("zoomOut") || undefined} data-tip="Zoom Out" onClick={props.zoom.out}>{t("Zoom")} −</button>
        <button type="button" aria-label={t("Fit song")} data-testid="zoom-fit" data-tip="Fit Song" data-tip-body="Shows the whole song in the window." onClick={props.zoom.fit}>{t("Fit")}</button>
        <button type="button" aria-label={t("Zoom in")} data-testid="zoom-in" data-tip-keys={keyLabel("zoomIn") || undefined} data-tip="Zoom In" onClick={props.zoom.in}>{t("Zoom")} ＋</button>
      </div>
    </div>
    <div className="as-ta-scroll" ref={scroller} data-testid="track-scroll">
      <div className="as-ta-inner" style={{ width: `calc(var(--as-head-w) + ${width}px)` }}>
        <div className="as-ta-row as-ta-rulerrow">
          <div className="as-ta-head as-ta-corner">{t("Bars")}</div>
          <div className="as-ruler" data-testid="ruler" style={{ width }} onClick={seek}>
            {props.loop && <i className="as-ruler-loop" style={{ left: xOf(props.loop.startTick, props), width: xOf(props.loop.endTick - props.loop.startTick, props) }} aria-hidden="true" />}
            {Array.from({ length: Math.max(1, props.totalBars) }, (_, bar) => <span key={bar} className="as-ruler-bar" style={{ left: bar * pxPerBar, width: pxPerBar }}>
              {bar % every === 0 && <b>{bar + 1}</b>}
              {pxPerBar >= 56 && Array.from({ length: beats - 1 }, (_, beat) => <i key={beat} className="as-ruler-beat" style={{ left: (beat + 1) / beats * pxPerBar }} />)}
            </span>)}
          </div>
        </div>

        <div className="as-ta-row" data-lane="chords" data-testid="lane-chords">
          <div className="as-ta-head as-chord-head"><b>{t("Chord Track")}</b>
            <span className="as-chord-modes" role="group" aria-label={t("Chord Mode")}>
              <button type="button" className="as-seg" aria-pressed={props.chordLane.mode === "global"} data-testid="mode-global" data-tip="Global Chords" data-tip-body="One chord loop that runs through the whole Timeline." onClick={() => props.chordLane.onMode("global")}>{t("Global")}</button>
              <button type="button" className="as-seg" aria-pressed={props.chordLane.mode === "section"} data-testid="mode-section" data-tip="Section Chords" data-tip-body="A separate chord loop for each Section." onClick={() => props.chordLane.onMode("section")}>{t("Section")}</button>
            </span>
            <button type="button" className="as-ghost as-chord-quick" data-testid="quick-open" data-tip="Quick Entry" data-tip-body="Type a whole chord loop as text." onClick={props.chordLane.onQuick}>{t("Quick Entry…")}</button>
          </div>
          <ChordLane {...props} />
        </div>

        <div className="as-ta-row" data-lane="arranger" data-testid="lane-arranger">
          <div className="as-ta-head as-arr-head"><b>{t("Arranger Track")}</b>{props.styleHead}<small className="as-total" data-testid="song-length">{t("Total:")} <b>{props.totalBars}</b> {t("bars")}</small></div>
          <div className="as-lane as-lane-arranger" style={laneStyle}>{props.arranger}</div>
        </div>

        {!props.simple && props.tracks.map(track => {
          const selected = props.selectedTrack === track.id;
          const armed = props.armed.has(track.id);
          const strip = stripId(track.id);
          const silent = props.muted(track.id) || (anySolo && !props.solo.has(strip));
          const myClips = props.clips.filter(clip => clip.trackId === track.id || dragging?.trackId === track.id && clip.id === dragging.id);
          const recordingHere = props.recording?.trackIds.has(track.id);
          return <div key={track.id} className={`as-ta-row${selected ? " is-selected" : ""}${silent ? " is-silent" : ""}`} data-lane="rec" data-track-id={track.id} data-kind={track.kind} data-testid={`lane-${track.id}`}>
            <div className="as-ta-head as-track-head" onClick={() => props.onSelectTrack(track.id)} onContextMenu={event => { event.preventDefault(); props.onSelectTrack(track.id); setMenu({ id: track.id, anchor: event.currentTarget.getBoundingClientRect() }); }} style={{ ["--trk" as string]: track.color }}>
              <span className="as-track-name"><i className="as-trk" style={{ background: track.color }} aria-hidden="true" />
                {renaming === track.id
                  ? <input className="as-track-rename" autoFocus defaultValue={track.name} maxLength={60} aria-label={t("Track name")} data-testid={`track-rename-${track.id}`}
                    onClick={event => event.stopPropagation()} onBlur={event => finishRename(track, event.currentTarget.value)}
                    onKeyDown={event => { if (event.key === "Enter") finishRename(track, event.currentTarget.value); if (event.key === "Escape") setRenaming(undefined); }} />
                  : <button type="button" className="as-track-title" aria-pressed={selected} data-testid={`track-name-${track.id}`} onClick={() => props.onSelectTrack(track.id)} onDoubleClick={() => !props.recordingNow && setRenaming(track.id)}
                    data-tip={track.name} data-tip-body={t("Click to select. Double-click to rename.")}>{track.name}</button>}
                <em className="as-kind">{track.kind === "midi" ? "MIDI" : "Audio"}</em>
                <button type="button" className="as-ghost as-track-more" aria-label={t("Track menu {name}", { name: track.name })} aria-haspopup="menu" data-testid={`track-menu-${track.id}`} data-tip="Track Menu" data-tip-body="Rename, colour, duplicate, move or delete this track."
                  onClick={event => { event.stopPropagation(); props.onSelectTrack(track.id); setMenu({ id: track.id, anchor: event.currentTarget.getBoundingClientRect() }); }}><span aria-hidden="true">⋯</span></button></span>
              {track.kind === "midi"
                ? <button type="button" className="as-track-sound" data-testid={`track-sound-${track.id}`} disabled={props.recordingNow} data-tip="Sound" data-tip-body={t("Click to choose another sound. The notes you recorded stay.")}
                  onClick={event => { event.stopPropagation(); props.onPickSound(track.id, event.currentTarget.getBoundingClientRect()); }}>♪ {instrumentLabels[track.instrumentId ?? ""] ?? track.instrumentId}</button>
                : <small className="as-track-sub">{track.inputLabel || t("Audio input")}</small>}
              <span className="as-track-btns">
                <button type="button" className={`as-arm${armed ? " is-on" : ""}`} aria-pressed={armed} aria-label={t("Record Arm {name}", { name: track.name })} data-testid={`arm-${track.id}`}
                  data-tip="Record Arm" data-tip-body={armed ? t("This track will receive the next recording. Click to disarm.") : t("Click to make this track receive the next recording.")} onClick={event => { event.stopPropagation(); props.onArm(track.id); }}>● {t("Arm")}</button>
                <button type="button" className="as-mute" aria-pressed={props.muted(track.id)} aria-label={t("Mute {name}", { name: track.name })} data-testid={`mute-${track.id}`} data-tip="Mute" data-tip-keys={keyLabel("mute") || undefined} onClick={event => { event.stopPropagation(); props.onMute(track.id); }}>{t("Mute")}</button>
                <button type="button" className="as-solo" aria-pressed={props.solo.has(strip)} aria-label={t("Solo {name}", { name: track.name })} data-testid={`solo-${track.id}`} data-tip="Solo" data-tip-keys={keyLabel("solo") || undefined} onClick={event => { event.stopPropagation(); props.onSolo(track.id); }}>{t("Solo")}</button>
              </span>
              <LevelMeter reading={props.levels?.tracks[strip]} label={t("Level {name}", { name: track.name })} />
            </div>
            <div className={`as-lane as-lane-rec${armed ? " is-armed" : ""}`} style={laneStyle} data-lane-track={track.id} data-lane-kind={track.kind} onPointerDown={e=>props.editing.lane(e,track.id,props.barTicks/props.pxPerBar)}
            onDoubleClick={e=>{if((e.target as Element).closest(".as-clip"))props.editing.open()}}
            >
              {props.editing.tool==="rangeTool"&&props.editing.range.length===2&&<b className="re-range" style={{left:xOf(props.editing.range[0],props),width:xOf(props.editing.range[1]-props.editing.range[0],props)}}/>}
              {myClips.map(clip => {
                const live = dragging?.id === clip.id ? dragging : undefined;
                const start = live?.startTick ?? clip.startTick;
                const end = start + (clipEndTick(clip, props.secondsPerTick) - clip.startTick);
                const blocked = clipBlocked(clip, props.tempoBpm, t);
                return <ClipView key={clip.id} clip={clip} left={xOf(start, props)} width={Math.max(6, xOf(end - start, props))} color={track.color}
                  selected={props.editing.ids.includes(clip.id)} lifted={!!live} blocked={blocked} samples={clip.kind === "audio" ? props.samplesOf(clip) : undefined}
                  onPointerDown={event => { if(props.editing.tool!=="rangeTool"){event.stopPropagation(); startDrag(event, clip);} }} />;
              })}
              {recordingHere && props.recording && <i className="as-rec-live-clip" data-testid="recording-clip" style={{ left: xOf(props.recording.fromTick, props), width: Math.max(4, xOf(Math.max(0, props.tick - props.recording.fromTick), props)) }} aria-hidden="true" />}
              {armed && !recordingHere && props.inputProblems?.[track.kind]
                ? <InputNote id={track.id} problem={props.inputProblems[track.kind] as InputProblem} onRetry={() => props.onRetryInput?.(track.kind)} />
                : myClips.length === 0 && !recordingHere && <span className="as-lane-empty">{armed ? t("Armed. Press Record.") : t("Arm this track, then press Record.")}</span>}
            </div>
          </div>;
        })}
        {!props.simple && props.tracks.length === 0 && <div className="as-ta-row as-ta-hint"><div className="as-ta-head" /><p className="as-lane-note">{t("Add a MIDI or Audio Track to record your own parts over the Arranger.")}</p></div>}
        <i className="as-playhead as-ta-playhead" data-testid="playhead" style={{ left: `calc(var(--as-head-w) + ${xOf(props.tick, props)}px)` }} aria-hidden="true" />
      </div>
    </div>
    {menu && <TrackMenu anchor={menu.anchor} track={props.tracks.find(track => track.id === menu.id)} index={props.tracks.findIndex(track => track.id === menu.id)} count={props.tracks.length}
      recording={!!props.recordingNow} onClose={() => setMenu(undefined)} onRename={id => setRenaming(id)} onColor={props.onColorTrack}
      onDuplicate={props.onDuplicateTrack} onDelete={props.onDeleteTrack} onMove={props.onMoveTrack} />}
  </section>;
}

/** The Chord Track lane: each chord is as wide as it lasts; a click edits right there, a drag moves the chord to another bar or beat. */
function ChordLane(props: TrackAreaProps) {
  const { chordLane: lane, pxPerBar } = props;
  const element = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ block: ChordBlock; bar: number; position: number; ok: boolean }>();
  const unitPx = pxPerBar / lane.units;
  const barOf = (clientX: number) => {
    const box = element.current!.getBoundingClientRect();
    const unit = Math.max(0, Math.floor((clientX - box.left) / unitPx));
    return { bar: Math.floor(unit / lane.units) + 1, position: unit % lane.units + 1 };
  };
  const harmonic = (bar: number) => !!lane.bars[bar - 1]?.harmonic;

  function begin(event: React.PointerEvent<HTMLButtonElement>, block: ChordBlock) {
    if (event.button !== 0) return;
    const origin = { x: event.clientX, y: event.clientY };
    let moved = false;
    const target = event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    const place = (move: PointerEvent) => {
      const at = barOf(move.clientX);
      return { block, ...at, ok: harmonic(at.bar) };
    };
    const onMove = (move: PointerEvent) => {
      if (!moved && Math.hypot(move.clientX - origin.x, move.clientY - origin.y) < 4) return;
      moved = true;
      setDrag(place(move));
    };
    const finish = (commit: boolean, move?: PointerEvent) => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      target.removeEventListener("pointercancel", onCancel);
      setDrag(undefined);
      if (moved && commit && move) {
        const next = place(move);
        if (next.ok && (next.bar !== block.bar || next.position !== block.position)) lane.onMove(block, next.bar, next.position);
      } else if (!moved && commit && move) {
        const at = barOf(move.clientX);
        // A click on the chord's own first bar edits that chord; further along (a chord held over several bars) it edits the bar clicked.
        lane.onOpen(at.bar, target.getBoundingClientRect(), at.bar === block.bar ? block.position : undefined);
      }
    };
    const onUp = (move: PointerEvent) => finish(true, move);
    const onCancel = () => finish(false);
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
    target.addEventListener("pointercancel", onCancel);
  }
  const key = (block: ChordBlock) => `${scopeKey(block.scope)}:${block.index}:${block.position}`;
  const selectedKey = lane.selected ? `${lane.selected.scope}:${lane.selected.index}:${lane.selected.position}` : undefined;
  const hasHarmony = lane.bars.some(bar => bar.harmonic);
  return <div className="as-lane as-lane-chords" ref={element} style={{ width: Math.max(1, lane.bars.length) * pxPerBar, ["--bar" as string]: `${pxPerBar}px` }} data-testid="chord-lane" data-dragging={drag ? "chord" : undefined}>
    {lane.bars.map(bar => bar.harmonic
      ? <button key={bar.bar} type="button" className="as-chord-cell" data-chord-cell data-bar={bar.bar} data-testid="chord-cell" style={{ left: (bar.bar - 1) * pxPerBar, width: pxPerBar }}
        aria-label={t("Edit chords of bar {bar}", { bar: bar.bar })} data-tip={t("Bar {bar}", { bar: bar.bar })} data-tip-body={t("Click to type or change the chords of this bar. Several chords can share a bar.")}
        onClick={event => lane.onOpen(bar.bar, event.currentTarget.getBoundingClientRect())} />
      : <i key={bar.bar} className="as-chord-none" style={{ left: (bar.bar - 1) * pxPerBar, width: pxPerBar }} aria-hidden="true" />)}
    {lane.blocks.map(block => {
      const playing = lane.playingUnit !== undefined && lane.playingUnit >= block.startUnit && lane.playingUnit < block.endUnit;
      const shown = lane.heard(block.symbol);
      return <button key={`${block.startUnit}-${key(block)}`} type="button" data-chord-block data-testid="chord-block"
        className={`as-chord-block${selectedKey === key(block) ? " is-selected" : ""}${playing ? " is-playing" : ""}${drag?.block === block ? " is-lifted" : ""}`}
        data-bar={block.bar} data-beat={block.position} data-start-unit={block.startUnit} data-end-unit={block.endUnit}
        style={{ left: block.startUnit * unitPx, width: Math.max(10, (block.endUnit - block.startUnit) * unitPx - 2) }}
        aria-label={t("Bar {bar}, beat {beat}: {chord}", { bar: block.bar, beat: block.position, chord: shown })} data-tip={shown} data-tip-body={t("Bar {bar}, beat {beat}. Click to edit. Drag to move.", { bar: block.bar, beat: block.position })}
        onPointerDown={event => { event.stopPropagation(); begin(event, block); }} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); lane.onOpen(block.bar, event.currentTarget.getBoundingClientRect(), block.position); } }}>{shown}</button>;
    })}
    {drag && <i className={`as-chord-drop${drag.ok ? "" : " is-bad"}`} data-testid="chord-drop" style={{ left: ((drag.bar - 1) * lane.units + drag.position - 1) * unitPx }} aria-hidden="true" />}
    {!hasHarmony && <span className="as-lane-empty">{t("This song has no bars with chords yet. Add a Main section.")}</span>}
    {lane.error && <span className="as-lane-empty as-error" role="alert">{lane.error}</span>}
  </div>;
}

/** The ⋯ menu of a track (also the right-click menu): everything about the track itself, right on the Track List. */
function TrackMenu({ anchor, track, index, count, recording, onClose, onRename, onColor, onDuplicate, onDelete, onMove }: {
  readonly anchor: DOMRect; readonly track?: RecTrack; readonly index: number; readonly count: number; readonly recording: boolean; readonly onClose: () => void;
  readonly onRename: (id: string) => void; readonly onColor: (id: string, color: string) => void; readonly onDuplicate: (id: string) => void;
  readonly onDelete: (id: string) => void; readonly onMove: (id: string, offset: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const host = globalThis.document.querySelector<HTMLElement>(".arranger-studio");
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) onClose(); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    globalThis.document.addEventListener("pointerdown", outside, true);
    globalThis.document.addEventListener("keydown", key, true);
    return () => { globalThis.document.removeEventListener("pointerdown", outside, true); globalThis.document.removeEventListener("keydown", key, true); };
  }, [onClose]);
  if (!track || !host) return null;
  const run = (action: () => void) => () => { action(); onClose(); };
  return createPortal(<div className="as-trackmenu" ref={box} role="menu" aria-label={t("Track menu {name}", { name: track.name })} data-testid="track-menu"
    style={{ left: Math.max(6, Math.min(anchor.left, window.innerWidth - 220)), top: Math.min(anchor.bottom + 4, window.innerHeight - 280) }}>
    <button type="button" role="menuitem" data-testid="track-rename" disabled={recording} onClick={run(() => onRename(track.id))}>{t("Rename")}</button>
    <div className="as-trackmenu-colors" role="group" aria-label={t("Track colour")}>
      {trackColors.map(color => <button key={color} type="button" className={track.color === color ? "is-on" : ""} aria-label={t("Colour {color}", { color })} aria-pressed={track.color === color}
        data-testid="track-color" style={{ background: color }} onClick={() => onColor(track.id, color)} />)}
    </div>
    <button type="button" role="menuitem" data-testid="track-duplicate" disabled={recording} onClick={run(() => onDuplicate(track.id))}>{t("Duplicate Track")}</button>
    <button type="button" role="menuitem" data-testid="track-move-up" disabled={index <= 0} onClick={run(() => onMove(track.id, -1))}>{t("Move Up")}</button>
    <button type="button" role="menuitem" data-testid="track-move-down" disabled={index >= count - 1} onClick={run(() => onMove(track.id, 1))}>{t("Move Down")}</button>
    <button type="button" role="menuitem" className="as-danger" data-testid="track-delete" disabled={recording} onClick={run(() => onDelete(track.id))}>{t("Delete Track")}</button>
  </div>, host);
}

function ClipView({ clip, left, width, color, selected, lifted, blocked, samples, onPointerDown }: {
  readonly clip: Clip; readonly left: number; readonly width: number; readonly color: string; readonly selected: boolean; readonly lifted: boolean;
  readonly blocked?: string; readonly samples?: Float32Array | "missing"; readonly onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
}) {
  return <div className={`as-clip is-${clip.kind}${selected ? " is-selected" : ""}${lifted ? " is-lifted" : ""}${blocked || samples === "missing" ? " is-blocked" : ""}`} role="button" tabIndex={0}
    data-testid="clip" data-clip-id={clip.id} data-clip-kind={clip.kind} data-start={Math.round(clip.startTick * 1000) / 1000} style={{ left, width, ["--clip" as string]: color }}
    aria-label={t(clip.kind === "midi" ? "MIDI clip {name}" : "Audio clip {name}", { name: clip.name })} aria-pressed={selected} onPointerDown={onPointerDown} onClick={event => event.stopPropagation()}
    data-tip={clip.name} data-tip-body={blocked ?? (samples === "missing" ? t("The audio of this clip is not on this device.") : t("Drag to move. Press Delete to remove."))}>
    <span className="as-clip-name">{clip.name}</span>
    {clip.kind === "midi" ? <NoteView clip={clip} width={width} /> : <WaveView samples={samples} width={width} />}
  </div>;
}

function NoteView({ clip, width }: { readonly clip: Extract<Clip, { kind: "midi" }>; readonly width: number }) {
  if (!clip.notes.length) return null;
  const low = Math.min(...clip.notes.map(note => note.key));
  const high = Math.max(...clip.notes.map(note => note.key));
  const span = Math.max(11, high - low + 1);
  const shown = clip.notes.length > 800 ? clip.notes.filter((_, index) => index % Math.ceil(clip.notes.length / 800) === 0) : clip.notes;
  return <svg className="as-notes" viewBox={`0 0 ${clip.lengthTicks} ${span}`} preserveAspectRatio="none" width={width} aria-hidden="true" data-notes={clip.notes.length}>
    {shown.map((note, index) => <rect key={index} x={note.startTick} y={high - note.key} width={Math.max(note.endTick - note.startTick, clip.lengthTicks / 400)} height={0.82} />)}
  </svg>;
}

export function WaveView({ samples, width }: { readonly samples?: Float32Array | "missing"; readonly width: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = Math.max(8, Math.min(2400, Math.round(width)));
  useEffect(() => {
    const element = canvas.current;
    if (!element || !samples || samples === "missing") return;
    const context = element.getContext("2d");
    if (!context) return;
    const { min, max } = peaksOf(samples, drawn);
    element.width = min.length;
    element.height = 64;
    context.clearRect(0, 0, element.width, element.height);
    context.fillStyle = getComputedStyle(element).color || "#fff";
    for (let column = 0; column < min.length; column++) {
      const top = 32 - Math.max(1, max[column] * 30);
      const bottom = 32 - Math.min(-1, min[column] * 30) ;
      context.fillRect(column, top, 1, Math.max(1, bottom - top));
    }
    element.dataset.peak = String(Math.max(...Array.from(max)).toFixed(3));
  }, [samples, drawn]);
  if (samples === "missing") return <span className="as-clip-missing">{t("Audio missing on this device")}</span>;
  if (!samples) return <span className="as-clip-missing">{t("Loading audio…")}</span>;
  return <canvas ref={canvas} className="as-wave" data-testid="waveform" aria-hidden="true" />;
}
