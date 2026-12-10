import { useMemo } from "react";
import { PPQ, type Progression } from "../model";
import { readProgressionText } from "../progression-text";

interface Meter { readonly numerator: number; readonly denominator: number }

/**
 * Shows where each chord sits, bar by bar, in the unit of the time signature, and which one is sounding.
 * The text is read with the same rules as playback, so a position that playback would refuse is reported here first.
 */
export function ChordTimeline({ text, meter, now }: { text: string; meter: Meter; now?: { bar: number; beat: number } }) {
  const unit = PPQ * 4 / meter.denominator;
  const parsed = useMemo((): { progression: Progression } | { error: string } => {
    if (!text.trim()) return { error: "" };
    try {
      return { progression: readProgressionText(text, unit * meter.numerator, unit) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Chuỗi hợp âm không hợp lệ." };
    }
  }, [text, unit, meter.numerator]);
  if ("error" in parsed) return parsed.error ? <p className="chord-error" role="alert" data-testid="chord-error">{parsed.error}</p> : null;
  const { progression } = parsed;
  // The phrase repeats to fill the section, so the bar that is sounding wraps around the progression.
  const playingBar = now ? (now.bar - 1) % progression.bars : -1;
  const playing = now ? progression.changes.filter(change => change.bar === playingBar && change.tickInBar / unit <= now.beat - 1 + 1e-6).at(-1) : undefined;
  return <ol className="chord-timeline" aria-label="Vị trí hợp âm" data-testid="chord-timeline">
    {Array.from({ length: progression.bars }, (_, bar) => <li key={bar} className={bar === playingBar ? "current-bar" : ""}>
      <span className="bar-number">Ô {bar + 1}</span>
      {progression.changes.filter(change => change.bar === bar).map(change => <span key={change.tickInBar}
        className={`chord-chip${change === playing ? " sounding" : ""}`} aria-current={change === playing ? "true" : undefined}>
        {change.symbol}{change.tickInBar > 0 ? <small> @{Number((1 + change.tickInBar / unit).toFixed(3))}</small> : null}</span>)}
    </li>)}
  </ol>;
}
