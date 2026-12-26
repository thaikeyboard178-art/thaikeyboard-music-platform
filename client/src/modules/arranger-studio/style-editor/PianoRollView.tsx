/**
 * MT-05V2.R16D/R16F · Piano Roll: pitch (or drum sound), position, length and velocity of every note of ONE track.
 * Two layers: SOURCE (the Style's pattern: dashed outline; a payload without a pitch sits in the strip on top as a labelled marker) and REAL
 * (the notes the Engine schedules after the chords: filled). Drum and percussion tracks list sounds by name instead of piano keys.
 *
 * R16F: with `edit`, the SOURCE notes can be selected (click, Shift/Ctrl-click, rubber band), dragged (position and pitch or drum sound), resized
 * from their right edge, drawn (double-click or the Draw tool) and given a velocity on the velocity lane. The realised notes follow the chords on
 * their own; they are never edited.
 */
import { memo, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { isBlackKey, pitchName, sortDrumLanes as sortLanes } from "./drum-names";
import { laneLabel, type SectionTrackView, type SectionView, type SourceNote } from "./model";
import { labelWidth, trackColor, type Layer } from "./layout";
import { gridVars, metricsFor, Playhead, Ruler, velocityAlpha, type Metrics } from "./parts";
import type { ViewProps } from "./PatternView";
import type { EditCtx } from "./edit-context";
import { localize, useWords } from "./words";
import { useCasm } from "./casm-ui";
import { zoneRange } from "./casm-info";
import { snapTick, type EventPatch } from "./edit";

export interface RollProps extends ViewProps {
  readonly trackId: string;
  readonly rowHeight: number;
  readonly edit?: EditCtx;
}

const short = (note: SourceNote, w: (text: string) => string): string => {
  if (note.kind === "bass") return localize(w, note.label.replace("Bass · ", ""));
  if (note.kind === "voicing") return w(note.label.includes("rộng") ? "rộng" : "gần");
  if (note.kind === "degree") return localize(w, note.label.replace("Nốt · bậc ", "bậc "));
  if (note.kind === "strum") return note.label.includes("xuống") ? "↓" : "↑";
  return localize(w, note.label);
};

interface Drag { readonly mode: "move" | "resize"; readonly indexes: ReadonlySet<number>; readonly dTick: number; readonly dRow: number; readonly dDur: number }
interface VelDrag { readonly indexes: ReadonlySet<number>; readonly delta: number }
type Rows = { count: number; labels: { text: string; black: boolean; octave: boolean }[]; rowOf: (note: { lane: string; midi?: number; sourceMidi?: number }) => number | undefined;
  /** What a row stands for: a drum sound or a source pitch. */
  valueAt: (row: number) => { hit?: string; midi?: number }; lanes?: readonly string[]; high: number };

const Notes = memo(function Notes({ data, rowOf, metrics, layer, color, selected, onSelect, rowHeight, drum, edit, drag, onStart }: {
  data: SectionTrackView; rowOf: Rows["rowOf"]; metrics: Metrics; layer: Layer; color: string; selected: string | undefined;
  onSelect: (key: string) => void; rowHeight: number; drum: boolean; edit?: EditCtx; drag?: Drag; onStart: (event: ReactPointerEvent, note: SourceNote, resizable: boolean) => void;
}) {
  const w = useWords();
  const showSource = layer !== "real", showReal = layer !== "source";
  const h = rowHeight - 2;
  return <>
    {showSource && data.source.map(note => {
      const row = drum ? rowOf({ lane: note.lane }) : note.sourceMidi === undefined ? undefined : rowOf({ lane: "", sourceMidi: note.sourceMidi });
      if (row === undefined) return null;
      const moving = !!drag && note.loop === 0 && drag.indexes.has(note.eventIndex);
      const dTick = moving && drag.mode === "move" ? drag.dTick : 0;
      const dRow = moving && drag.mode === "move" ? drag.dRow : 0;
      const dDur = moving && drag.mode === "resize" ? drag.dDur : 0;
      const isSel = edit ? edit.selected.has(note.eventIndex) && note.loop === 0 : selected === note.key;
      return <i key={note.key} className={`vse-note src${note.loop ? " loop" : ""}${isSel ? " sel" : ""}${moving ? " drag" : ""}`} data-event={note.eventIndex} data-loop={note.loop}
        data-note-info={`${w("Nguồn")}: ${localize(w, note.label)}${note.sourceMidi === undefined ? "" : ` · ${pitchName(note.sourceMidi)}`} · velocity ${note.velocity}`}
        style={{ left: (note.tick + dTick) * metrics.ppt, top: (row + dRow) * rowHeight + 1, width: Math.max(5, (note.durationTicks + dDur) * metrics.ppt), height: h, borderColor: color, opacity: note.loop ? 0.5 : 1 }}
        onClick={() => onSelect(note.key)} onPointerDown={edit && note.loop === 0 ? event => onStart(event, note, true) : undefined} />;
    })}
    {showReal && data.real.map(note => {
      const row = rowOf({ lane: note.lane, ...(note.midi === undefined ? {} : { midi: note.midi }) });
      if (row === undefined) return null;
      const width = Math.max(5, (note.endTick - note.startTick) * metrics.ppt);
      return <i key={note.key} className={`vse-note real${selected === note.key ? " sel" : ""}`} data-note-info={`${w("Thực tế")}: ${note.kind === "hit" ? localize(w, laneLabel(note.lane)) : pitchName(note.midi!)} · velocity ${note.velocity}${note.chord ? ` · ${w("hợp âm")} ${note.chord}` : ""}`}
        style={{ left: note.startTick * metrics.ppt, top: row * rowHeight + 1, width, height: h, background: color, opacity: velocityAlpha(note.velocity) }} onClick={() => onSelect(note.key)}>
        {!drum && width > 30 && rowHeight >= 12 && <small>{pitchName(note.midi!)}</small>}</i>;
    })}
  </>;
});

const Markers = memo(function Markers({ notes, metrics, color, selected, onSelect, edit, drag, onStart }: { notes: readonly SourceNote[]; metrics: Metrics; color: string; selected: string | undefined; onSelect: (key: string) => void;
  edit?: EditCtx; drag?: Drag; onStart: (event: ReactPointerEvent, note: SourceNote, resizable: boolean) => void }) {
  const w = useWords();
  return <>{notes.map(note => {
    const moving = !!drag && note.loop === 0 && drag.indexes.has(note.eventIndex);
    const dTick = moving && drag.mode === "move" ? drag.dTick : 0;
    const dDur = moving && drag.mode === "resize" ? drag.dDur : 0;
    const isSel = edit ? edit.selected.has(note.eventIndex) && note.loop === 0 : selected === note.key;
    return <b key={note.key} className={`vse-marker${isSel ? " sel" : ""}${note.loop ? " loop" : ""}`} data-event={note.eventIndex} data-note-info={`${w("Nguồn")}: ${localize(w, note.label)} · velocity ${note.velocity}`}
      style={{ left: (note.tick + dTick) * metrics.ppt, width: Math.max(18, (note.durationTicks + dDur) * metrics.ppt), borderColor: color, color }} onClick={() => onSelect(note.key)}
      onPointerDown={edit && note.loop === 0 ? event => onStart(event, note, true) : undefined}>{short(note, w)}</b>;
  })}</>;
});

export function PianoRollView({ view, section, selection, onSelect, layer, zoom, playheadTick, trackId, rowHeight, edit }: RollProps) {
  const w = useWords();
  const casm = useCasm();
  const metrics = metricsFor(view, section, zoom);
  const index = view.tracks.findIndex(track => track.id === trackId);
  const track = view.tracks[index];
  const data: SectionTrackView | undefined = section.tracks[trackId];
  const color = trackColor(index);
  const drum = track?.kind === "drum";
  const rows: Rows = useMemo(() => {
    if (!data || !track) return { count: 0, labels: [], rowOf: () => undefined, valueAt: () => ({}), high: 0 };
    if (drum) {
      const extra = edit?.extraLanes[trackId] ?? [];
      const base = data.lanes.length ? data.lanes : track.lanes;
      const lanes = [...base, ...extra.filter(lane => !base.includes(lane))];
      const ordered = lanes.length > base.length ? sortLanes(lanes) : lanes;
      return { count: ordered.length, labels: ordered.map(lane => ({ text: localize(w, laneLabel(lane)), black: false, octave: false })), lanes: ordered, high: 0,
        rowOf: note => { const row = ordered.indexOf(note.lane); return row < 0 ? undefined : row; }, valueAt: row => ({ hit: ordered[Math.max(0, Math.min(ordered.length - 1, row))] }) };
    }
    const [lo, hi] = data.pitchRange ?? [60, 72];
    let low = lo - 2, high = hi + 2;
    if (high - low < 23) { const extra = 23 - (high - low); low -= Math.floor(extra / 2); high += Math.ceil(extra / 2); }
    low = Math.max(0, low); high = Math.min(127, high);
    const labels = Array.from({ length: high - low + 1 }, (_, i) => { const midi = high - i; return { text: pitchName(midi), black: isBlackKey(midi), octave: midi % 12 === 0 }; });
    return { count: labels.length, labels, high, rowOf: note => { const midi = note.midi ?? note.sourceMidi; return midi === undefined || midi < low || midi > high ? undefined : high - midi; },
      valueAt: row => ({ midi: high - Math.max(0, Math.min(labels.length - 1, row)) }) };
  }, [data, track, drum, edit?.extraLanes, trackId, w]);

  const [drag, setDrag] = useState<Drag>();
  const [velDrag, setVelDrag] = useState<VelDrag>();
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number }>();
  const lane = useRef<HTMLDivElement>(null);
  const velLane = useRef<HTMLDivElement>(null);
  const lastDuration = useRef(0);

  if (!track || !data) return <p className="vse-empty" role="status">{w("Chọn một track để xem Piano Roll.")}</p>;
  const select = (key: string) => onSelect({ sectionType: section.type, trackId, noteKey: key });
  const strip = layer !== "real" ? data.source.filter(note => !drum && note.sourceMidi === undefined) : [];
  const nothing = data.source.length === 0 && data.real.length === 0;
  const patternEnd = data.patternBars * view.barTicks;
  const grid = edit?.gridTicks ?? 0;
  const snap = (tick: number) => grid > 0 ? snapTick(tick, grid) : Math.round(tick);
  const writable = new Map(data.source.filter(note => note.loop === 0).map(note => [note.eventIndex, note] as const));

  /** Move or resize: the pointer is followed on `window`, the Style is written once, when the pointer is released. */
  function start(event: ReactPointerEvent, note: SourceNote, resizable: boolean) {
    if (!edit || event.button !== 0) return;
    event.stopPropagation();
    const idx = note.eventIndex;
    if (event.shiftKey || event.ctrlKey || event.metaKey) { edit.select([idx], "toggle", note.patternTick); return; }
    if (!edit.selected.has(idx)) edit.select([idx], "replace", note.patternTick);
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const mode = resizable && event.clientX > rect.right - 6 && rect.width > 10 ? "resize" : "move";
    const indexes = new Set(edit.selected.has(idx) ? [...edit.selected] : [idx]);
    const row = note.sourceMidi !== undefined || drum ? rows.rowOf(drum ? { lane: note.lane } : { lane: "", sourceMidi: note.sourceMidi }) : undefined;
    const startX = event.clientX, startY = event.clientY;
    let moved = false;
    let last: Drag = { mode, indexes, dTick: 0, dRow: 0, dDur: 0 };
    const move = (e: PointerEvent) => {
      const dx = (e.clientX - startX) / metrics.ppt;
      if (Math.abs(e.clientX - startX) > 3 || Math.abs(e.clientY - startY) > 3) moved = true;
      if (!moved) return;
      if (mode === "resize") {
        const end = snap(note.patternTick + note.durationTicks + dx);
        last = { ...last, dDur: Math.max(grid > 0 ? grid : 30, end - note.patternTick) - note.durationTicks };
      } else {
        const first = Math.min(...[...indexes].map(i => writable.get(i)?.patternTick ?? 0));
        const dTick = Math.max(-first, snap(note.patternTick + dx) - note.patternTick);
        const dRow = row === undefined || (!drum && note.sourceMidi === undefined) ? 0 : Math.round((e.clientY - startY) / rowHeight);
        last = { ...last, dTick, dRow };
      }
      setDrag(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      setDrag(undefined);
      if (!moved) return;
      const patches = new Map<number, EventPatch>();
      for (const i of indexes) {
        const n = writable.get(i);
        if (!n) continue;
        if (last.mode === "resize") { patches.set(i, { durationTicks: Math.max(1, n.durationTicks + last.dDur) }); continue; }
        const patch: { tick: number; sourceMidi?: number; hit?: string } = { tick: n.patternTick + last.dTick };
        if (last.dRow !== 0) {
          if (drum) { const r = rows.rowOf({ lane: n.lane }); if (r !== undefined) patch.hit = rows.valueAt(r + last.dRow).hit!; }
          else if (n.kind === "casm-note" && n.sourceMidi !== undefined) patch.sourceMidi = n.sourceMidi - last.dRow;
        }
        patches.set(i, patch);
      }
      edit.patch(patches);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  const laneCoords = (e: { clientX: number; clientY: number }) => {
    const rect = lane.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const addAt = (x: number, y: number) => {
    if (!edit) return;
    const tick = Math.max(0, Math.min(patternEnd - 1, grid > 0 ? Math.floor(x / metrics.ppt / grid) * grid : Math.round(x / metrics.ppt)));
    const value = rows.valueAt(Math.floor(y / rowHeight));
    const duration = grid > 0 ? grid : lastDuration.current || view.stepTicks;
    lastDuration.current = duration;
    edit.add({ trackId, tick, durationTicks: duration, ...value });
  };
  /** The lane itself or a fold band over it (R24B) counts as empty space. */
  const onEmptyLane = (target: EventTarget) => target === lane.current || (target as HTMLElement).classList?.contains("vse-fold");
  /** Empty space: the Draw tool adds a note; the Select tool starts a rubber band. */
  function laneDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!edit || event.button !== 0 || !onEmptyLane(event.target)) return;
    const { x, y } = laneCoords(event);
    edit.setCursor(Math.round(x / metrics.ppt));
    if (edit.tool === "draw") { addAt(x, y); return; }
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    if (!additive) edit.select([], "replace", Math.round(x / metrics.ppt));
    let current = { x0: x, y0: y, x1: x, y1: y };
    const move = (e: PointerEvent) => { const p = laneCoords(e); current = { ...current, x1: p.x, y1: p.y }; setBox(current); };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      setBox(undefined);
      if (Math.abs(current.x1 - current.x0) < 4 && Math.abs(current.y1 - current.y0) < 4) return;
      const [x0, x1] = [Math.min(current.x0, current.x1), Math.max(current.x0, current.x1)];
      const [y0, y1] = [Math.min(current.y0, current.y1), Math.max(current.y0, current.y1)];
      const hits = data!.source.filter(n => {
        if (n.loop !== 0) return false;
        const r = drum ? rows.rowOf({ lane: n.lane }) : n.sourceMidi === undefined ? undefined : rows.rowOf({ lane: "", sourceMidi: n.sourceMidi });
        if (r === undefined) return false;
        const left = n.tick * metrics.ppt, right = left + Math.max(5, n.durationTicks * metrics.ppt);
        return right >= x0 && left <= x1 && (r + 1) * rowHeight >= y0 && r * rowHeight <= y1;
      }).map(n => n.eventIndex);
      edit.select(hits, additive ? "toggle" : "replace");
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  /** Velocity lane: drag a bar up or down; a selected bar moves the whole selection by the same amount. */
  function velDown(event: ReactPointerEvent, note: SourceNote) {
    if (!edit || event.button !== 0 || note.loop !== 0) return;
    event.stopPropagation();
    if (!edit.selected.has(note.eventIndex)) edit.select([note.eventIndex], "replace", note.patternTick);
    const indexes = new Set(edit.selected.has(note.eventIndex) ? [...edit.selected] : [note.eventIndex]);
    const rect = velLane.current!.getBoundingClientRect();
    let last = 0;
    const valueAt = (e: { clientY: number }) => Math.max(1, Math.min(127, Math.round((rect.bottom - e.clientY) / rect.height * 127)));
    const move = (e: PointerEvent) => { last = valueAt(e) - note.velocity; setVelDrag({ indexes, delta: last }); };
    const up = (e: PointerEvent) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      setVelDrag(undefined);
      last = valueAt(e) - note.velocity;
      if (!last) return;
      edit.patch(new Map([...indexes].map(i => [i, { velocity: Math.max(1, Math.min(127, (writable.get(i)?.velocity ?? note.velocity) + last)) }] as const)));
    };
    move(event.nativeEvent); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  return <div className="vse-canvas vse-roll" style={{ width: labelWidth + metrics.width, ...gridVars(view, metrics.ppt, grid > 0 ? grid : undefined) }} data-testid="vse-roll" data-drum={drum}>
    <Ruler view={view} section={section} metrics={metrics} />
    {strip.length > 0 && <div className="vse-strip"><div className="vse-label vse-keys-label"><span><strong>{w("Pattern nguồn")}</strong><small>{w("quy tắc theo hợp âm")}{edit ? " · " + w("kéo để đổi vị trí") : ", " + w("chưa có cao độ")}</small></span></div>
      <div className="vse-lane vse-strip-lane" style={{ width: metrics.width }}><Markers notes={strip} metrics={metrics} color={color} selected={selection.noteKey} onSelect={select} edit={edit} {...(drag ? { drag } : {})} onStart={start} /></div></div>}
    <div className="vse-roll-body">
      <div className="vse-keys" style={{ width: labelWidth }}>{rows.labels.map((row, i) => <div key={i} className={`vse-key${row.black ? " black" : ""}${row.octave ? " octave" : ""}`} style={{ height: rowHeight }}>{drum || row.octave || rowHeight >= 14 ? row.text : ""}</div>)}</div>
      <div className="vse-lane vse-roll-lane" ref={lane} style={{ width: metrics.width, height: rows.count * rowHeight, ["--vse-row" as string]: `${rowHeight}px` }} data-testid="vse-roll-lane"
        onPointerDown={laneDown} onDoubleClick={edit ? event => { if (!onEmptyLane(event.target)) return; const { x, y } = laneCoords(event); addAt(x, y); } : undefined}>
        {!drum && rows.labels.map((row, i) => row.black ? <span key={i} className="vse-blackrow" style={{ top: i * rowHeight, height: rowHeight }} /> : null)}
        {!drum && casm && casm.foldOf(trackId, section.type).map(zone => {
          const low = rows.high - rows.count + 1;
          const from = Math.max(zone.from, low), to = Math.min(zone.to, rows.high);
          if (from > to) return null;
          const tip = w("Nốt ở vùng này sẽ được dịch quãng tám vào khoảng {range} khi phát.", { range: zoneRange(zone) });
          return <div key={zone.from} className="vse-fold" data-testid="vse-fold-zone" data-tip-off={tip} style={{ top: (rows.high - to) * rowHeight, height: (to - from + 1) * rowHeight }} />;
        })}
        {nothing && <em className="vse-lane-note">{w("Track này không có nốt trong section")} {section.label}.{edit ? " " + w("Bấm đúp hoặc chọn công cụ Vẽ để thêm nốt.") : ""}</em>}
        {section.error && <em className="vse-lane-note">{w("Engine chưa dựng được nốt thực tế: {error}", { error: section.error })}</em>}
        <Notes data={data} rowOf={rows.rowOf} metrics={metrics} layer={layer} color={color} selected={selection.noteKey} onSelect={select} rowHeight={rowHeight} drum={drum} edit={edit} {...(drag ? { drag } : {})} onStart={start} />
        {box && <div className="vse-box" style={{ left: Math.min(box.x0, box.x1), top: Math.min(box.y0, box.y1), width: Math.abs(box.x1 - box.x0), height: Math.abs(box.y1 - box.y0) }} />}
      </div>
    </div>
    <div className="vse-velocity"><div className="vse-label vse-keys-label"><span><strong>Velocity</strong><small>{edit ? w("pattern nguồn · kéo thanh để sửa") : layer === "source" ? w("pattern nguồn") : w("nốt thực tế")}</small></span></div>
      <div className="vse-lane vse-vel-lane" ref={velLane} style={{ width: metrics.width }}>
        {edit || layer === "source"
          ? data.source.filter(note => note.loop === 0).map(note => {
            const v = velDrag?.indexes.has(note.eventIndex) ? Math.max(1, Math.min(127, note.velocity + velDrag.delta)) : note.velocity;
            return <i key={note.key} className={`vse-vel${(edit ? edit.selected.has(note.eventIndex) : selection.noteKey === note.key) ? " sel" : ""}`} data-event={note.eventIndex} data-note-info={`velocity ${v}`}
              onClick={() => select(note.key)} onPointerDown={edit ? event => velDown(event, note) : undefined}
              style={{ left: (note.tick + (drag?.indexes.has(note.eventIndex) && drag.mode === "move" ? drag.dTick : 0)) * metrics.ppt, height: `${Math.max(4, v / 127 * 100)}%`, background: color, opacity: velocityAlpha(v) }} />;
          })
          : <Velocity data={data} metrics={metrics} color={color} selected={selection.noteKey} onSelect={select} />}
      </div></div>
    <Playhead x={playheadTick === undefined ? undefined : playheadTick * metrics.ppt} />
  </div>;
}

const Velocity = memo(function Velocity({ data, metrics, color, selected, onSelect }: { data: SectionTrackView; metrics: Metrics; color: string; selected: string | undefined; onSelect: (key: string) => void }) {
  return <>{data.real.map(note => ({ key: note.key, x: note.startTick, v: note.velocity })).map(item => <i key={item.key} className={`vse-vel${selected === item.key ? " sel" : ""}`} data-note-info={`velocity ${item.v}`} onClick={() => onSelect(item.key)}
    style={{ left: item.x * metrics.ppt, height: `${Math.max(4, item.v / 127 * 100)}%`, background: color, opacity: velocityAlpha(item.v) }} />)}</>;
});

