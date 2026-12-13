/**
 * MT-05V2.R16D · Piano Roll: pitch (or drum sound), position, length and velocity of every note of ONE track.
 * Two layers: SOURCE (the Style's pattern: dashed outline; a payload without a pitch sits in the strip on top as a labelled marker) and REAL
 * (the notes the Engine schedules after the chords: filled). Drum and percussion tracks list sounds by name instead of piano keys.
 */
import { memo, useMemo } from "react";
import { isBlackKey, pitchName } from "./drum-names";
import { laneLabel, type SectionTrackView, type SectionView, type SourceNote, type StyleView } from "./model";
import { labelWidth, trackColor, type Layer } from "./layout";
import { gridVars, metricsFor, Playhead, Ruler, velocityAlpha, type Metrics } from "./parts";
import type { ViewProps } from "./PatternView";

export interface RollProps extends ViewProps {
  readonly trackId: string;
  readonly rowHeight: number;
}

const short = (note: SourceNote): string => {
  if (note.kind === "bass") return note.label.replace("Bass · ", "");
  if (note.kind === "voicing") return note.label.includes("rộng") ? "rộng" : "gần";
  if (note.kind === "degree") return note.label.replace("Nốt · bậc ", "bậc ");
  if (note.kind === "strum") return note.label.includes("xuống") ? "↓" : "↑";
  return note.label;
};

const Notes = memo(function Notes({ data, rows, rowOf, metrics, layer, color, selected, onSelect, rowHeight, drum }: {
  data: SectionTrackView; rows: number; rowOf: (note: { lane: string; midi?: number; sourceMidi?: number }) => number | undefined; metrics: Metrics; layer: Layer; color: string; selected: string | undefined;
  onSelect: (key: string) => void; rowHeight: number; drum: boolean;
}) {
  const showSource = layer !== "real", showReal = layer !== "source";
  const h = rowHeight - 2;
  return <>
    {showSource && data.source.map(note => {
      const row = drum ? rowOf({ lane: note.lane }) : note.sourceMidi === undefined ? undefined : rowOf({ lane: "", sourceMidi: note.sourceMidi });
      if (row === undefined) return null;
      return <i key={note.key} className={`vse-note src${note.loop ? " loop" : ""}${selected === note.key ? " sel" : ""}`} title={`Nguồn: ${note.label}${note.sourceMidi === undefined ? "" : ` · ${pitchName(note.sourceMidi)}`} · velocity ${note.velocity}`}
        style={{ left: note.tick * metrics.ppt, top: row * rowHeight + 1, width: Math.max(5, note.durationTicks * metrics.ppt), height: h, borderColor: color, opacity: note.loop ? 0.5 : 1 }} onClick={() => onSelect(note.key)} />;
    })}
    {showReal && data.real.map(note => {
      const row = rowOf({ lane: note.lane, ...(note.midi === undefined ? {} : { midi: note.midi }) });
      if (row === undefined) return null;
      const width = Math.max(5, (note.endTick - note.startTick) * metrics.ppt);
      return <i key={note.key} className={`vse-note real${selected === note.key ? " sel" : ""}`} title={`Thực tế: ${note.kind === "hit" ? laneLabel(note.lane) : pitchName(note.midi!)} · velocity ${note.velocity}${note.chord ? ` · hợp âm ${note.chord}` : ""}`}
        style={{ left: note.startTick * metrics.ppt, top: row * rowHeight + 1, width, height: h, background: color, opacity: velocityAlpha(note.velocity) }} onClick={() => onSelect(note.key)}>
        {!drum && width > 30 && rowHeight >= 12 && <small>{pitchName(note.midi!)}</small>}</i>;
    })}
  </>;
});

const Markers = memo(function Markers({ notes, metrics, color, selected, onSelect }: { notes: readonly SourceNote[]; metrics: Metrics; color: string; selected: string | undefined; onSelect: (key: string) => void }) {
  return <>{notes.map(note => <b key={note.key} className={`vse-marker${selected === note.key ? " sel" : ""}${note.loop ? " loop" : ""}`} title={`Nguồn: ${note.label} · velocity ${note.velocity}`}
    style={{ left: note.tick * metrics.ppt, width: Math.max(18, note.durationTicks * metrics.ppt), borderColor: color, color }} onClick={() => onSelect(note.key)}>{short(note)}</b>)}</>;
});

const Velocity = memo(function Velocity({ data, metrics, layer, color, selected, onSelect }: { data: SectionTrackView; metrics: Metrics; layer: Layer; color: string; selected: string | undefined; onSelect: (key: string) => void }) {
  const useReal = layer !== "source";
  const items = useReal ? data.real.map(note => ({ key: note.key, x: note.startTick, v: note.velocity })) : data.source.map(note => ({ key: note.key, x: note.tick, v: note.velocity }));
  return <>{items.map(item => <i key={item.key} className={`vse-vel${selected === item.key ? " sel" : ""}`} title={`velocity ${item.v}`} onClick={() => onSelect(item.key)}
    style={{ left: item.x * metrics.ppt, height: `${Math.max(4, item.v / 127 * 100)}%`, background: color, opacity: velocityAlpha(item.v) }} />)}</>;
});

export function PianoRollView({ view, section, selection, onSelect, layer, zoom, playheadTick, trackId, rowHeight }: RollProps) {
  const metrics = metricsFor(view, section, zoom);
  const index = view.tracks.findIndex(track => track.id === trackId);
  const track = view.tracks[index];
  const data: SectionTrackView | undefined = section.tracks[trackId];
  const color = trackColor(index);
  const drum = track?.kind === "drum";
  const rows = useMemo(() => {
    if (!data || !track) return { count: 0, labels: [] as { text: string; black: boolean; octave: boolean }[], rowOf: () => undefined as number | undefined };
    if (drum) {
      const lanes = data.lanes.length ? data.lanes : track.lanes;
      return { count: lanes.length, labels: lanes.map(lane => ({ text: laneLabel(lane), black: false, octave: false })), rowOf: (note: { lane: string }) => { const row = lanes.indexOf(note.lane); return row < 0 ? undefined : row; } };
    }
    const [lo, hi] = data.pitchRange ?? [60, 72];
    let low = lo - 2, high = hi + 2;
    if (high - low < 23) { const extra = 23 - (high - low); low -= Math.floor(extra / 2); high += Math.ceil(extra / 2); }
    low = Math.max(0, low); high = Math.min(127, high);
    const labels = Array.from({ length: high - low + 1 }, (_, i) => { const midi = high - i; return { text: pitchName(midi), black: isBlackKey(midi), octave: midi % 12 === 0 }; });
    return { count: labels.length, labels, rowOf: (note: { midi?: number; sourceMidi?: number }) => { const midi = note.midi ?? note.sourceMidi; return midi === undefined || midi < low || midi > high ? undefined : high - midi; } };
  }, [data, track, drum]);
  if (!track || !data) return <p className="vse-empty" role="status">Chọn một track để xem Piano Roll.</p>;
  const select = (key: string) => onSelect({ sectionType: section.type, trackId, noteKey: key });
  const strip = layer !== "real" ? data.source.filter(note => !drum && note.sourceMidi === undefined) : [];
  const nothing = data.source.length === 0 && data.real.length === 0;
  return <div className="vse-canvas vse-roll" style={{ width: labelWidth + metrics.width, ...gridVars(view, metrics.ppt) }} data-testid="vse-roll" data-drum={drum}>
    <Ruler view={view} section={section} metrics={metrics} />
    {strip.length > 0 && <div className="vse-strip"><div className="vse-label vse-keys-label"><span><strong>Pattern nguồn</strong><small>quy tắc theo hợp âm, chưa có cao độ</small></span></div>
      <div className="vse-lane vse-strip-lane" style={{ width: metrics.width }}><Markers notes={strip} metrics={metrics} color={color} selected={selection.noteKey} onSelect={select} /></div></div>}
    <div className="vse-roll-body">
      <div className="vse-keys" style={{ width: labelWidth }}>{rows.labels.map((row, i) => <div key={i} className={`vse-key${row.black ? " black" : ""}${row.octave ? " octave" : ""}`} style={{ height: rowHeight }}>{drum || row.octave || rowHeight >= 14 ? row.text : ""}</div>)}</div>
      <div className="vse-lane vse-roll-lane" style={{ width: metrics.width, height: rows.count * rowHeight, ["--vse-row" as string]: `${rowHeight}px` }}>
        {!drum && rows.labels.map((row, i) => row.black ? <span key={i} className="vse-blackrow" style={{ top: i * rowHeight, height: rowHeight }} /> : null)}
        {nothing && <em className="vse-lane-note">Track này không có nốt trong section {section.label}.</em>}
        {section.error && <em className="vse-lane-note">Engine chưa dựng được nốt thực tế: {section.error}</em>}
        <Notes data={data} rows={rows.count} rowOf={rows.rowOf} metrics={metrics} layer={layer} color={color} selected={selection.noteKey} onSelect={select} rowHeight={rowHeight} drum={drum} />
      </div>
    </div>
    <div className="vse-velocity"><div className="vse-label vse-keys-label"><span><strong>Velocity</strong><small>{layer === "source" ? "pattern nguồn" : "nốt thực tế"}</small></span></div>
      <div className="vse-lane vse-vel-lane" style={{ width: metrics.width }}><Velocity data={data} metrics={metrics} layer={layer} color={color} selected={selection.noteKey} onSelect={select} /></div></div>
    <Playhead x={playheadTick === undefined ? undefined : playheadTick * metrics.ppt} />
  </div>;
}
