import { PPQ, type Progression } from "./model";

/**
 * `@n` is the n-th position counted in the unit of the time-signature denominator
 * (unitTicks = PPQ * 4 / denominator, valid n = 1..numerator). `unitTicks` defaults to a quarter note,
 * which is exact for x/4 meters; every caller with a meter must pass the real unit.
 * It is independent of main beats, beat groups, metronome accents and the stored `tickInBar`.
 */
export function readProgressionText(input: string, barTicks: number, unitTicks: number = PPQ): Progression {
  const bars = input.trim().replace(/^\|/, "").replace(/\|$/, "")
    .split(/\s*(?:\|[ \t]*\r?\n[ \t]*\||\||\r?\n)\s*/);
  return {
    bars: bars.length,
    changes: bars.flatMap((text, bar) => {
      const tokens = text.split(/,(?![^()]*\))/);
      return tokens.map((token, i) => {
        const [rawSymbol, position, extra] = token.split("@");
        const symbol = rawSymbol.trim();
        const exact = position === undefined ? i * barTicks / tokens.length : (Number(position) - 1) * unitTicks;
        const tickInBar = Math.round(exact);
        if (!symbol || extra !== undefined || !Number.isFinite(exact) || Math.abs(exact - tickInBar) > 0.0001 ||
            tickInBar < 0 || tickInBar >= barTicks) {
          throw new Error(`Ô ${bar + 1}: kiểm tra hợp âm hoặc vị trí “${token.trim()}” (hợp lệ từ @1 đến @${barTicks / unitTicks}).`);
        }
        return { bar, tickInBar, symbol };
      });
    }),
  };
}

export function progressionText(progression: Progression, unitTicks: number = PPQ): string {
  const bars = Array.from({ length: progression.bars }, () => [] as string[]);
  for (const change of progression.changes) {
    const beat = Number((1 + change.tickInBar / unitTicks).toFixed(7));
    bars[change.bar].push(change.tickInBar === 0 ? change.symbol : `${change.symbol}@${beat}`);
  }
  return bars.map(changes => changes.join(", ")).join(" | ");
}

/**
 * Style configurations saved before R02 (schemaVersion 1) counted `@n` in quarter notes whatever the meter.
 * Reads that text with the old rule and writes it back with the unit of the style's denominator.
 * Fails instead of guessing when the old text does not fit the bar.
 */
export function convertLegacyProgressionText(input: string, barTicks: number, unitTicks: number): string {
  return progressionText(readProgressionText(input, barTicks, PPQ), unitTicks);
}
