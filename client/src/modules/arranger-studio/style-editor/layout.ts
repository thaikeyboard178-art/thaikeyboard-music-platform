/** MT-05V2.R16D · Shared layout numbers and colours of the Style Editor. */
export const labelWidth = 176;
export const rulerHeight = 40;
export const brand = "#FF583B";
/** Track colours. The first is the brand colour; the rest are chosen to stay apart on the dark workstation background. */
export const trackColors = ["#FF583B", "#FFB347", "#4FC3C0", "#7BD389", "#6C8CFF", "#C77DFF", "#F25C9A", "#E6E15C", "#4FB0E6", "#C98B5B", "#9AA5B1", "#A3E635"] as const;
export const trackColor = (index: number) => trackColors[((index % trackColors.length) + trackColors.length) % trackColors.length];
export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
export const zoomRange = { pattern: [20, 160, 56], roll: [20, 200, 64], arrangement: [8, 60, 20] } as const;

export type Layer = "source" | "real" | "both";
export type EditorMode = "pattern" | "roll" | "arrangement";
export const modeLabel: Record<EditorMode, string> = { pattern: "Pattern", roll: "Piano Roll", arrangement: "Arrangement" };

/** Bar, beat and step (1-based) of a tick, for the inspector and the ruler. */
export function positionLabel(tick: number, barTicks: number, beatTicks: number, stepTicks: number): string {
  const bar = Math.floor(tick / barTicks) + 1;
  const inBar = tick - (bar - 1) * barTicks;
  const beat = Math.floor(inBar / beatTicks) + 1;
  const step = (inBar - (beat - 1) * beatTicks) / stepTicks + 1;
  return `Ô ${bar} · phách ${beat} · bước ${Number.isInteger(step) ? step : step.toFixed(2)}`;
}
