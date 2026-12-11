import { useEffect, useState } from "react";
import type { ArrangerPlayer } from "../player";
import type { MixLevels } from "../sampler";

/**
 * Level meter readings of a player while it plays. About 20 readings a second; they stop when playback stops so an idle page does no work.
 * Clipping is sticky on the reading until `player.resetClipping()` (the "Xóa" button of the master meter).
 */
export function useLevels(player: ArrangerPlayer, playing: boolean): { levels: MixLevels | undefined; clear: () => void } {
  const [levels, setLevels] = useState<MixLevels | undefined>();
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setLevels(player.levels()), 50);
    return () => window.clearInterval(timer);
  }, [player, playing]);
  // After playback stops the bars fall to silence, but a clip warning stays visible until it is cleared.
  useEffect(() => {
    if (playing) return;
    const timer = window.setTimeout(() => setLevels(previous => previous && {
      tracks: Object.fromEntries(Object.entries(previous.tracks).map(([id, value]) => [id, { ...value, peakDb: -Infinity, rmsDb: -Infinity }])),
      master: { ...previous.master, peakDb: -Infinity, rmsDb: -Infinity },
    }), 400);
    return () => window.clearTimeout(timer);
  }, [playing]);
  return { levels, clear: () => { player.resetClipping(); setLevels(undefined); } };
}
