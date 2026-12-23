/** MT-05V2.R16D · Pieces every mode of the Style Editor shares: the ruler with the chord strip, the playhead and the grid background. */
import { useWords } from "./words";
import { memo, type CSSProperties } from "react";
import type { SectionView, StyleView } from "./model";
import { labelWidth, rulerHeight } from "./layout";

export interface Metrics { readonly ppt: number; readonly width: number }
export const metricsFor = (view: StyleView, section: SectionView, pxPerBeat: number): Metrics => {
  const ppt = pxPerBeat / view.beatTicks;
  return { ppt, width: Math.ceil(section.lengthTicks * ppt) };
};

/** CSS variables the lane backgrounds read to draw the step, beat and bar lines. */
export const gridVars = (view: StyleView, ppt: number, stepTicks: number = view.stepTicks): CSSProperties => ({
  "--vse-step": `${stepTicks * ppt}px`, "--vse-beat": `${view.beatTicks * ppt}px`, "--vse-bar": `${view.barTicks * ppt}px`, "--vse-label": `${labelWidth}px`,
} as CSSProperties);

export const Ruler = memo(function Ruler({ view, section, metrics }: { view: StyleView; section: SectionView; metrics: Metrics }) {
  const w = useWords();
  const bars = Array.from({ length: section.bars }, (_, bar) => bar);
  return <div className="vse-ruler" style={{ height: rulerHeight }}>
    <div className="vse-corner" style={{ width: labelWidth }}>{section.label}<small>{section.bars} {w("ô nhịp")} · {view.meter.numerator}/{view.meter.denominator}</small></div>
    <div className="vse-ruler-body" style={{ width: metrics.width }}>
      <div className="vse-chords">{section.harmonic
        ? section.chords.map(span => <span key={`${span.startTick}-${span.symbol}`} className="vse-chord" style={{ left: span.startTick * metrics.ppt, width: (span.endTick - span.startTick) * metrics.ppt }}>{span.symbol}</span>)
        : <span className="vse-chord vse-chord-none" style={{ left: 0 }}>{w("Intro chỉ có trống, không theo hợp âm")}</span>}</div>
      <div className="vse-bars">{bars.map(bar => <span key={bar} className="vse-barnum" style={{ left: bar * view.barTicks * metrics.ppt, width: view.barTicks * metrics.ppt }}>{bar + 1}</span>)}</div>
    </div>
  </div>;
});

/** The playback cursor. It is a thin absolutely positioned line; only this element changes while the music plays. */
export function Playhead({ x, label }: { x: number | undefined; label?: string }) {
  if (x === undefined) return null;
  return <div className="vse-playhead" data-testid="vse-playhead" style={{ left: labelWidth + x }} aria-hidden="true">{label && <span>{label}</span>}</div>;
}

export const velocityAlpha = (velocity: number) => 0.35 + 0.65 * (Math.max(1, Math.min(127, velocity)) / 127);
