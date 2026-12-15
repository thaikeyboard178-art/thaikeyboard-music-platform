import { useEffect, useRef, useState, type ReactNode } from "react";
import { t, useLang } from "./i18n";
import { keyLabel } from "./key-store";
import type { MixLevels } from "../sampler";
import { LevelMeter } from "../style-manager/LevelMeter";
import { instrumentLabels } from "../style-import-lab/sound-pack";
import { clipBlocked, clipEndTick, snapTick, stripId, type Clip, type RecTrack } from "./tracks";
import { labelEvery, peaksOf } from "./waveform";

/** Width of the track-list column; the lanes start right of it. */
export const headWidth = 208;
export const zoomRange = [16, 480] as const;

export interface LaneChord { readonly startTick: number; readonly endTick: number; readonly label: string; readonly bar: number }

export interface TrackAreaProps {
  readonly totalBars: number;
  readonly barTicks: number;
  readonly beatTicks: number;
  readonly pxPerBar: number;
  /** The playhead (song tick). */
  readonly tick: number;
  readonly playing: boolean;
  readonly loop?: { readonly startTick: number; readonly endTick: number };
  readonly chords: readonly LaneChord[];
  readonly chordModeLabel: string;
  readonly activeChordBar?: number;
  readonly onChordBar: (bar: number) => void;
  readonly onSeekTick: (tick: number) => void;
  /** The Arranger lane's body (the Section strip, drawn at `pxPerBar`). */
  readonly arranger: ReactNode;
  readonly tracks: readonly RecTrack[];
  readonly clips: readonly Clip[];
  readonly secondsPerTick: number;
  readonly tempoBpm: number;
  readonly samplesOf: (assetId: string) => Float32Array | "missing" | undefined;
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
  readonly onMute: (id: string) => void;
  readonly onSolo: (id: string) => void;
  readonly onMoveClip: (id: string, startTick: number, trackId: string) => void;
  readonly onAddTrack: (kind: "midi" | "audio") => void;
  readonly onMoveTrack: (id: string, offset: number) => void;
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

  // While the music plays the lanes follow the playhead, so recording and playback are always in view.
  useEffect(() => {
    const box = scroller.current;
    if (!box || !props.playing) return;
    const x = headWidth + xOf(props.tick, props);
    const left = box.scrollLeft + headWidth;
    const right = box.scrollLeft + box.clientWidth - 24;
    if (x > right || x < left) box.scrollLeft = Math.max(0, x - headWidth - 80);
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
      const startTick = props.snapOn && props.snapTicks > 0 ? snapTick(raw, props.snapTicks) : Math.round(raw);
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
      <button type="button" data-testid="add-midi-track" data-tip="Add MIDI Track" data-tip-body="Adds a track you record with a MIDI keyboard. Pick its sound in the Inspector." onClick={() => props.onAddTrack("midi")}>{t("＋ MIDI Track")}</button>
      <button type="button" data-testid="add-audio-track" data-tip="Add Audio Track" data-tip-body="Adds a track you record with a microphone or audio interface." onClick={() => props.onAddTrack("audio")}>{t("＋ Audio Track")}</button>
      <span className="as-ta-spacer" />
      <button type="button" className="as-toggle" aria-pressed={props.inspectorOpen} data-testid="toggle-inspector" data-tip="Inspector" data-tip-body="Shows or hides the settings of the selected track and clip." onClick={() => props.onInspector(!props.inspectorOpen)}>{t("Inspector")}</button>
      <button type="button" className={`as-toggle`} aria-pressed={props.snapOn} data-testid="snap-toggle" data-tip-keys={keyLabel("snap") || undefined} data-tip="Snap to Grid" data-tip-body="Clips snap to the beat when you move them." onClick={() => props.onSnap(!props.snapOn)}>Snap {props.snapOn ? "On" : "Off"}</button>
      <div className="as-zoom" role="group" aria-label={t("Zoom")}>
        <button type="button" aria-label={t("Zoom out")} data-testid="zoom-out" data-tip-keys={keyLabel("zoomOut") || undefined} data-tip="Zoom Out" onClick={props.zoom.out}>−</button>
        <button type="button" aria-label={t("Fit song")} data-testid="zoom-fit" data-tip="Fit Song" data-tip-body="Shows the whole song in the window." onClick={props.zoom.fit}>{t("Fit")}</button>
        <button type="button" aria-label={t("Zoom in")} data-testid="zoom-in" data-tip-keys={keyLabel("zoomIn") || undefined} data-tip="Zoom In" onClick={props.zoom.in}>＋</button>
      </div>
    </div>
    <div className="as-ta-scroll" ref={scroller} data-testid="track-scroll">
      <div className="as-ta-inner" style={{ width: headWidth + width }}>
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
          <div className="as-ta-head"><b>{t("Chord Track")}</b><small>{props.chordModeLabel}</small></div>
          <div className="as-lane as-lane-chords" style={laneStyle}>
            {props.chords.map((chord, index) => <button key={`${chord.startTick}-${index}`} type="button" data-testid="chord-block"
              className={`as-chord-block${props.activeChordBar === chord.bar ? " is-active" : ""}`} data-bar={chord.bar} data-start={chord.startTick} data-end={chord.endTick}
              style={{ left: xOf(chord.startTick, props), width: Math.max(8, xOf(chord.endTick - chord.startTick, props) - 2) }}
              aria-label={t("Bar {bar}, {chord}", { bar: chord.bar, chord: chord.label })} data-tip={chord.label} data-tip-body={t("Bar {bar}. Click to edit the chords of this bar.", { bar: chord.bar })}
              onClick={() => props.onChordBar(chord.bar)}>{chord.label}</button>)}
            {props.chords.length === 0 && <span className="as-lane-empty">{t("No chords yet. Type them in the Chords panel below.")}</span>}
          </div>
        </div>

        <div className="as-ta-row" data-lane="arranger" data-testid="lane-arranger">
          <div className="as-ta-head"><b>{t("Arranger Track")}</b><small>{t("Sections")}</small></div>
          <div className="as-lane as-lane-arranger" style={laneStyle}>{props.arranger}</div>
        </div>

        {props.tracks.map((track, index) => {
          const selected = props.selectedTrack === track.id;
          const armed = props.armed.has(track.id);
          const strip = stripId(track.id);
          const silent = props.muted(track.id) || (anySolo && !props.solo.has(strip));
          const myClips = props.clips.filter(clip => clip.trackId === track.id || dragging?.trackId === track.id && clip.id === dragging.id);
          const recordingHere = props.recording?.trackIds.has(track.id);
          return <div key={track.id} className={`as-ta-row${selected ? " is-selected" : ""}${silent ? " is-silent" : ""}`} data-lane="rec" data-track-id={track.id} data-kind={track.kind} data-testid={`lane-${track.id}`}>
            <div className="as-ta-head as-track-head" onClick={() => props.onSelectTrack(track.id)} style={{ ["--trk" as string]: track.color }}>
              <span className="as-track-name"><i className="as-trk" style={{ background: track.color }} aria-hidden="true" />
                <button type="button" className="as-track-title" aria-pressed={selected} data-testid={`track-name-${track.id}`} onClick={() => props.onSelectTrack(track.id)}>{track.name}</button>
                <em className="as-kind">{track.kind === "midi" ? "MIDI" : "Audio"}</em></span>
              <small className="as-track-sub">{track.kind === "midi" ? instrumentLabels[track.instrumentId ?? ""] ?? track.instrumentId : track.inputLabel || t("Audio input")}</small>
              <span className="as-track-btns">
                <button type="button" className={`as-arm${armed ? " is-on" : ""}`} aria-pressed={armed} aria-label={t("Record Arm {name}", { name: track.name })} data-testid={`arm-${track.id}`}
                  data-tip="Record Arm" data-tip-body={armed ? t("This track will receive the next recording. Click to disarm.") : t("Click to make this track receive the next recording.")} onClick={event => { event.stopPropagation(); props.onArm(track.id); }}>●</button>
                <button type="button" className="as-mute" aria-pressed={props.muted(track.id)} aria-label={t("Mute {name}", { name: track.name })} data-testid={`mute-${track.id}`} data-tip="Mute" data-tip-keys={keyLabel("mute") || undefined} onClick={event => { event.stopPropagation(); props.onMute(track.id); }}>M</button>
                <button type="button" className="as-solo" aria-pressed={props.solo.has(strip)} aria-label={t("Solo {name}", { name: track.name })} data-testid={`solo-${track.id}`} data-tip="Solo" data-tip-keys={keyLabel("solo") || undefined} onClick={event => { event.stopPropagation(); props.onSolo(track.id); }}>S</button>
                <button type="button" className="as-ghost as-order" aria-label={t("Move {name} up", { name: track.name })} disabled={index === 0} data-tip="Move Track Up" onClick={event => { event.stopPropagation(); props.onMoveTrack(track.id, -1); }}>↑</button>
                <button type="button" className="as-ghost as-order" aria-label={t("Move {name} down", { name: track.name })} disabled={index === props.tracks.length - 1} data-tip="Move Track Down" onClick={event => { event.stopPropagation(); props.onMoveTrack(track.id, 1); }}>↓</button>
              </span>
              <LevelMeter reading={props.levels?.tracks[strip]} label={t("Level {name}", { name: track.name })} />
            </div>
            <div className={`as-lane as-lane-rec${armed ? " is-armed" : ""}`} style={laneStyle} data-lane-track={track.id} data-lane-kind={track.kind} onClick={() => { props.onSelectTrack(track.id); props.onSelectClip(undefined); }}>
              {myClips.map(clip => {
                const live = dragging?.id === clip.id ? dragging : undefined;
                const start = live?.startTick ?? clip.startTick;
                const end = start + (clipEndTick(clip, props.secondsPerTick) - clip.startTick);
                const blocked = clipBlocked(clip, props.tempoBpm, t);
                return <ClipView key={clip.id} clip={clip} left={xOf(start, props)} width={Math.max(6, xOf(end - start, props))} color={track.color}
                  selected={props.selectedClip === clip.id} lifted={!!live} blocked={blocked} samples={clip.kind === "audio" ? props.samplesOf(clip.assetId) : undefined}
                  onPointerDown={event => { event.stopPropagation(); startDrag(event, clip); }} />;
              })}
              {recordingHere && props.recording && <i className="as-rec-live-clip" data-testid="recording-clip" style={{ left: xOf(props.recording.fromTick, props), width: Math.max(4, xOf(Math.max(0, props.tick - props.recording.fromTick), props)) }} aria-hidden="true" />}
              {myClips.length === 0 && !recordingHere && <span className="as-lane-empty">{armed ? t("Armed. Press Record.") : t("Arm this track, then press Record.")}</span>}
            </div>
          </div>;
        })}
        {props.tracks.length === 0 && <div className="as-ta-row as-ta-hint"><div className="as-ta-head" /><p className="as-lane-note">{t("Add a MIDI or Audio Track to record your own parts over the Arranger.")}</p></div>}
        <i className="as-playhead as-ta-playhead" data-testid="playhead" style={{ left: headWidth + xOf(props.tick, props) }} aria-hidden="true" />
      </div>
    </div>
  </section>;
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

function WaveView({ samples, width }: { readonly samples?: Float32Array | "missing"; readonly width: number }) {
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
