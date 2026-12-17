import type { LevelReading } from "../sampler";

const floorDb = -60;
const percent = (db: number) => !Number.isFinite(db) ? 0 : Math.max(0, Math.min(100, (db - floorDb) / -floorDb * 100));

/** Peak bar for one track or the master, in dBFS. Red when the signal reached -0.1 dBFS (sticky), amber above -3 dBFS. */
export function LevelMeter({ reading, label, master = false }: { readonly reading?: LevelReading; readonly label: string; readonly master?: boolean }) {
  const peak = reading?.peakDb ?? -Infinity;
  const state = reading?.clipped ? "clip" : peak > -3 ? "hot" : "ok";
  return <span className={`level-meter${master ? " master-meter" : ""}`} role="meter" aria-label={label} aria-valuemin={floorDb} aria-valuemax={0}
    aria-valuenow={Number.isFinite(peak) ? Math.round(peak * 10) / 10 : floorDb} aria-valuetext={Number.isFinite(peak) ? `${peak.toFixed(1)} dBFS` : "silent"} data-state={state}>
    <i style={{ width: `${percent(peak)}%` }} />
    {state === "clip" && <b className="clip-flag" data-tip="Clip" data-tip-off="The signal reached 0 dBFS (clip)">CLIP</b>}
  </span>;
}
