/**
 * MT-05V2.R16D · Arrangement: every track against every section, in bars (a Playlist). Each clip is the track's pattern in that section with a
 * miniature of its real notes; a track whose pattern is shorter than the section is marked as repeating. The order Intro, Main A, Fill A, Main B,
 * Fill B, Outro is a fixed order for observation, not a song: the Style has no song order.
 */
import { memo } from "react";
import { laneLabel, sectionOrderForView, type SectionTrackView, type SectionView, type Selection, type StyleView } from "./model";
import { labelWidth, trackColor } from "./layout";
import { Playhead } from "./parts";
import { localize, useWords } from "./words";
import { CasmBadge } from "./casm-ui";
import type { StudioSectionType } from "../model";

const gap = 12;
const rowHeight = 38;

const Mini = memo(function Mini({ data, section, ppt, color, laneIndex, range }: { data: SectionTrackView; section: SectionView; ppt: number; color: string; laneIndex: Map<string, number>; range: readonly [number, number] | undefined }) {
  const notes = data.real.length ? data.real.map(note => ({ x: note.startTick, w: note.endTick - note.startTick, lane: note.lane, midi: note.midi, v: note.velocity })) : data.source.map(note => ({ x: note.tick, w: note.durationTicks, lane: note.lane, midi: note.sourceMidi, v: note.velocity }));
  const height = rowHeight - 10;
  return <>{notes.map((note, i) => {
    let y = height / 2;
    if (note.midi !== undefined && range && range[1] > range[0]) y = (1 - (note.midi - range[0]) / (range[1] - range[0])) * (height - 3);
    else if (laneIndex.size) y = ((laneIndex.get(note.lane) ?? 0) / Math.max(1, laneIndex.size - 1)) * (height - 3);
    return <i key={i} className="vse-mini" style={{ left: note.x * ppt, top: y, width: Math.max(2, Math.min(note.w, 480) * ppt), background: color, opacity: 0.35 + 0.65 * note.v / 127 }} />;
  })}{section.lengthTicks > 0 && null}</>;
});

export interface ArrangementProps {
  readonly view: StyleView;
  readonly selection: Selection;
  readonly onSelect: (selection: Selection) => void;
  readonly onOpenRoll: (selection: Selection) => void;
  readonly zoom: number;
  /** The playing section and the tick inside it. */
  readonly playhead: { readonly type: StudioSectionType; readonly localTick: number } | undefined;
  readonly instrumentName: (instrumentId: string) => string;
}

/** Where each section starts (px, after the label column) at a zoom of `zoom` px per beat, and the total width. */
export function arrangementLayout(view: StyleView, zoom: number) {
  const ppt = zoom / view.beatTicks;
  const offsets = new Map<StudioSectionType, number>();
  let cursor = 0;
  for (const type of sectionOrderForView) { offsets.set(type, cursor); cursor += view.sections[type].lengthTicks * ppt + gap; }
  return { ppt, offsets, total: cursor };
}

export function ArrangementView({ view, selection, onSelect, onOpenRoll, zoom, playhead, instrumentName }: ArrangementProps) {
  const w0 = useWords();
  const { ppt, offsets, total } = arrangementLayout(view, zoom);
  const x = playhead ? (offsets.get(playhead.type) ?? 0) + playhead.localTick * ppt : undefined;
  return <div className="vse-canvas vse-arr" style={{ width: labelWidth + total }} data-testid="vse-arrangement">
    <div className="vse-ruler vse-arr-ruler" style={{ height: 40 }}>
      <div className="vse-corner" style={{ width: labelWidth }}>Track<small>{view.tracks.length} track · {view.tempoBpm} BPM</small></div>
      <div className="vse-ruler-body" style={{ width: total }}>
        {sectionOrderForView.map(type => { const section = view.sections[type]; const w = section.lengthTicks * ppt;
          return <button type="button" key={type} className={`vse-sec-head${selection.sectionType === type ? " active" : ""}${section.empty ? " empty" : ""}`} data-section={type}
            style={{ left: offsets.get(type), width: w }} onClick={() => onSelect({ sectionType: type })}>
            <strong>{section.label}</strong><small>{section.empty ? w0("trống") : `${section.bars} ${w0("ô nhịp")}`}</small>
            {Array.from({ length: section.bars }, (_, bar) => bar > 0 && <i key={bar} className="vse-tick" style={{ left: bar * view.barTicks * ppt }} />)}
          </button>; })}
      </div>
    </div>
    {view.tracks.map((track, index) => {
      const color = trackColor(index);
      const laneIndex = new Map(track.lanes.map((lane, i) => [lane, i]));
      const ranges = sectionOrderForView.flatMap(type => view.sections[type].tracks[track.id]?.pitchRange ? [view.sections[type].tracks[track.id].pitchRange!] : []);
      const range = ranges.length ? [Math.min(...ranges.map(r => r[0])), Math.max(...ranges.map(r => r[1]))] as const : undefined;
      return <div key={track.id} className={`vse-track${selection.trackId === track.id ? " active" : ""}`} data-vse-track={track.id} data-testid="vse-track-row">
        <div className="vse-label" onClick={() => onSelect({ sectionType: selection.sectionType, trackId: track.id })}>
          <b style={{ background: color }} aria-hidden="true" /><span><strong>{track.label}</strong><small>{instrumentName(track.instrumentId)}</small><CasmBadge trackId={track.id} type={selection.sectionType} /></span></div>
        <div className="vse-lanes vse-arr-row" style={{ width: total, height: rowHeight }}>
          {sectionOrderForView.map(type => {
            const section = view.sections[type];
            const data = section.tracks[track.id];
            const empty = !data || (data.source.length === 0 && data.real.length === 0);
            const loops = data ? Math.round(section.lengthTicks / (data.patternBars * view.barTicks)) : 1;
            return <div key={type} className={`vse-clip${empty ? " empty" : ""}${selection.sectionType === type && selection.trackId === track.id ? " active" : ""}`} data-clip={`${type}/${track.id}`}
              style={{ left: offsets.get(type), width: section.lengthTicks * ppt, borderColor: empty ? undefined : color }}
              data-note-info={empty ? `${section.label}: ${w0("track không có dữ liệu")}` : `${section.label} · ${data.source.filter(note => note.loop === 0).length} ${w0("nốt nguồn")} · ${data.real.length} ${w0("nốt thực tế")} · pattern ${data.patternBars} ${w0("ô nhịp")}`}
              onClick={() => onSelect({ sectionType: type, trackId: track.id })} onDoubleClick={() => onOpenRoll({ sectionType: type, trackId: track.id })}>
              {empty ? <span className="vse-clip-empty">—</span> : <>
                <Mini data={data} section={section} ppt={ppt} color={color} laneIndex={laneIndex} range={range} />
                {loops > 1 && Array.from({ length: loops - 1 }, (_, i) => <i key={i} className="vse-loopmark" style={{ left: (i + 1) * data.patternBars * view.barTicks * ppt }} />)}
                {loops > 1 && <span className="vse-loop-tag">↻ pattern {data.patternBars} {w0("ô nhịp")} × {loops}</span>}
                {track.kind === "drum" && <span className="vse-clip-lanes">{data.lanes.slice(0, 3).map(lane => localize(w0, laneLabel(lane))).join(" · ")}</span>}
              </>}
            </div>;
          })}
        </div>
      </div>;
    })}
    <Playhead x={x} />
  </div>;
}
