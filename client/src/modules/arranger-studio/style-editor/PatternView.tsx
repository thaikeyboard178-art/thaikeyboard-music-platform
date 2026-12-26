/** MT-05V2.R16D · Pattern / Step Sequencer: the rhythm of every track (a Channel Rack). Drum tracks get one row per sound. */
import { memo } from "react";
import { laneLabel, type Selection, type SectionTrackView, type SectionView, type StyleView } from "./model";
import { trackColor, type Layer } from "./layout";
import { gridVars, metricsFor, Playhead, Ruler, velocityAlpha, type Metrics } from "./parts";
import type { EditCtx } from "./edit-context";
import { sortDrumLanes } from "./drum-names";
import { localize, useWords } from "./words";
import { CasmBadge } from "./casm-ui";

export interface ViewProps {
  readonly view: StyleView;
  readonly section: SectionView;
  readonly selection: Selection;
  readonly onSelect: (selection: Selection) => void;
  readonly layer: Layer;
  readonly zoom: number;
  /** Tick inside the shown section, while it is the one playing. */
  readonly playheadTick: number | undefined;
  readonly instrumentName: (instrumentId: string) => string;
  /** R16F: present while the administrator edits. Drum and percussion rows become a step sequencer; the rest stays read-only here. */
  readonly edit?: EditCtx;
}

const Notes = memo(function Notes({ track, lane, metrics, layer, color, selected, onSelect, trackId, height, stepTicks, editSelected }: {
  editSelected?: ReadonlySet<number>;
  track: SectionTrackView; lane: string | undefined; metrics: Metrics; layer: Layer; color: string; selected: string | undefined; onSelect: (trackId: string, key: string) => void; trackId: string; height: number; stepTicks: number;
}) {
  const w = useWords();
  const inLane = (value: string) => lane === undefined || value === lane;
  const minWidth = 5;
  const show = (real: boolean) => layer === "both" || layer === (real ? "real" : "source");
  return <>
    {show(false) && track.source.filter(note => inLane(note.lane)).map(note => <i key={note.key} className={`vse-note src${note.loop ? " loop" : ""}${(editSelected ? editSelected.has(note.eventIndex) && note.loop === 0 : selected === note.key) ? " sel" : ""}`} data-note-info={`${w("Nguồn")}: ${localize(w, note.label)} · velocity ${note.velocity}${note.loop ? ` · ${w("lặp lại")}` : ""}`}
      style={{ left: note.tick * metrics.ppt, width: Math.max(minWidth, Math.min(note.durationTicks, stepTicks) * metrics.ppt), height, borderColor: color, opacity: note.loop ? 0.5 : 1 }}
      onClick={() => onSelect(trackId, note.key)} />)}
    {show(true) && track.real.filter(note => inLane(note.lane)).map(note => <i key={note.key} className={`vse-note real${selected === note.key ? " sel" : ""}`} data-note-info={`${w("Thực tế")}: ${note.kind === "hit" ? localize(w, laneLabel(note.lane)) : `MIDI ${note.midi}`} · velocity ${note.velocity}`}
      style={{ left: note.startTick * metrics.ppt, width: Math.max(minWidth, Math.min(note.endTick - note.startTick, stepTicks) * metrics.ppt), height, background: color, opacity: velocityAlpha(note.velocity) }}
      onClick={() => onSelect(trackId, note.key)} />)}
  </>;
});

export function PatternView({ view, section, selection, onSelect, layer, zoom, playheadTick, instrumentName, edit }: ViewProps) {
  const w = useWords();
  const metrics = metricsFor(view, section, zoom);
  const grid = edit ? (edit.gridTicks > 0 ? edit.gridTicks : view.stepTicks) : view.stepTicks;
  const select = (trackId: string, noteKey?: string) => onSelect({ sectionType: section.type, trackId, ...(noteKey ? { noteKey } : {}) });
  return <div className="vse-canvas" style={{ width: 176 + metrics.width, ...gridVars(view, metrics.ppt, grid) }} data-testid="vse-pattern">
    <Ruler view={view} section={section} metrics={metrics} />
    {view.tracks.map((track, index) => {
      const data = section.tracks[track.id];
      const color = trackColor(index);
      const active = selection.trackId === track.id;
      const extra = edit?.extraLanes[track.id] ?? [];
      const drumLanes = [...data.lanes, ...extra.filter(lane => !data.lanes.includes(lane))];
      const lanes = track.kind === "drum" ? (extra.length ? sortDrumLanes(drumLanes) : data.lanes.length ? data.lanes : []) : [undefined];
      const steps = !!edit && track.kind === "drum";
      const patternEnd = data.patternBars * view.barTicks;
      /** The step sequencer: a click on a cell of a sound's row switches that hit on or off; Shift/Ctrl-click selects it. */
      const stepDown = (lane: string) => (event: React.PointerEvent<HTMLDivElement>) => {
        if (!edit || event.button !== 0) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const tick = Math.floor((event.clientX - rect.left) / metrics.ppt / grid) * grid;
        const at = ((tick % patternEnd) + patternEnd) % patternEnd;
        edit.setCursor(at);
        if (event.shiftKey || event.ctrlKey || event.metaKey) {
          const here = data.source.filter(note => note.loop === 0 && note.lane === lane && Math.round(note.patternTick / grid) === Math.round(at / grid)).map(note => note.eventIndex);
          edit.select(here, "toggle", at);
          return;
        }
        edit.toggleHit(track.id, lane, at);
      };
      return <div key={track.id} className={`vse-track${active ? " active" : ""}`} data-vse-track={track.id} data-testid="vse-track-row">
        <div className="vse-label" onClick={() => select(track.id)} onDoubleClick={() => select(track.id)}>
          <b style={{ background: color }} aria-hidden="true" /><span><strong>{track.label}</strong><small>{instrumentName(track.instrumentId)} · {data.source.filter(note => note.loop === 0).length} {w("nốt nguồn")} · {data.real.length} {w("thực tế")}</small><CasmBadge trackId={track.id} type={section.type} /></span>
        </div>
        <div className="vse-lanes">
          {lanes.length === 0 && <div className="vse-lane vse-lane-empty" style={{ width: metrics.width, height: 22 }}><em>{w("không có dữ liệu trong section này")}</em></div>}
          {lanes.map(lane => <div key={lane ?? "notes"} className={`vse-lane${steps ? " vse-steps" : ""}`} style={{ width: metrics.width, height: lane === undefined ? 24 : 18 }} data-lane={lane ?? "notes"}
            onPointerDown={steps && lane !== undefined ? stepDown(lane) : undefined}>
            {lane !== undefined && <span className="vse-lane-name" style={{ left: 4 }}>{localize(w, laneLabel(lane))}</span>}
            {edit && lane === undefined && <span className="vse-lane-hint">{w("Mở Piano Roll để sửa nốt của track này")}</span>}
            <Notes track={data} lane={lane} metrics={metrics} layer={layer} color={color} selected={selection.noteKey} onSelect={select} trackId={track.id} {...(steps ? { editSelected: edit!.selected } : {})} height={lane === undefined ? 16 : 12} stepTicks={view.stepTicks} />
          </div>)}
        </div>
      </div>;
    })}
    <Playhead x={playheadTick === undefined ? undefined : playheadTick * metrics.ppt} />
  </div>;
}
