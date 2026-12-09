import { PPQ, type Progression } from "./model";

export function readProgressionText(input: string, barTicks: number): Progression {
  const bars = input.trim().replace(/^\|/, "").replace(/\|$/, "")
    .split(/\s*(?:\|[ \t]*\r?\n[ \t]*\||\||\r?\n)\s*/);
  return {
    bars: bars.length,
    changes: bars.flatMap((text, bar) => {
      const tokens = text.split(/,(?![^()]*\))/);
      return tokens.map((token, i) => {
        const [rawSymbol, position, extra] = token.split("@");
        const symbol = rawSymbol.trim();
        const exact = position === undefined ? i * barTicks / tokens.length : (Number(position) - 1) * PPQ;
        const tickInBar = Math.round(exact);
        if (!symbol || extra !== undefined || !Number.isFinite(exact) || Math.abs(exact - tickInBar) > 0.0001 ||
            tickInBar < 0 || tickInBar >= barTicks) {
          throw new Error(`Ô ${bar + 1}: kiểm tra hợp âm hoặc vị trí phách “${token.trim()}”.`);
        }
        return { bar, tickInBar, symbol };
      });
    }),
  };
}

export function progressionText(progression: Progression): string {
  const bars = Array.from({ length: progression.bars }, () => [] as string[]);
  for (const change of progression.changes) {
    const beat = Number((1 + change.tickInBar / PPQ).toFixed(7));
    bars[change.bar].push(change.tickInBar === 0 ? change.symbol : `${change.symbol}@${beat}`);
  }
  return bars.map(changes => changes.join(", ")).join(" | ");
}
