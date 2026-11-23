import type { RhythmMeter, RhythmPattern, RhythmSegment, WrittenDuration } from "../types";
import { createSeededRandom } from "./random";
import bank from "./tapLevelSixBank.json";

type Study = keyof typeof bank;
type Length = 1 | 2 | 4;

function tapNotationKey(signature: string): string {
  let key = 0x811c9dc5;
  for (let i = 0; i < signature.length; i++) {
    key = Math.imul(key ^ signature.charCodeAt(i), 0x01000193);
  }
  return (key >>> 0).toString(36);
}

function isStudy(focus: string): focus is Study {
  return Object.hasOwn(bank, focus);
}

export function selectTapLevelSixPattern({
  focus, meter, bars, pulseBpm, seed, previous,
}: {
  focus: string;
  meter: RhythmMeter;
  bars: Length;
  pulseBpm: number;
  seed: string;
  previous?: string;
}): RhythmPattern | undefined {
  if (!isStudy(focus) || meter.denominator !== 4 ||
      (meter.numerator !== 3 && meter.numerator !== 4)) return undefined;
  const deck = bank[focus][meter.numerator][bars];
  // Adjacent items in the stored order have contrasting attack patterns.
  // The previous score identifies the next item across Practice and Scored.
  const previousKey = previous === undefined ? undefined : tapNotationKey(previous);
  const last = deck.findIndex(item => item[0] === previousKey);
  const index = last >= 0
    ? (last + 1) % deck.length
    : Math.floor(createSeededRandom(seed)() * deck.length);
  const [key, ...measures] = deck[index];
  return {
    id: `rhythm-l6-bank-${key}-${tapNotationKey(seed)}-${meter.numerator}-4-${bars}-${focus}`,
    meter,
    tempo: { pulseBpm },
    measures: measures.map((measure, barIndex) => ({
      id: `m${barIndex + 1}`,
      segments: measure.split(" ").map((token, index): RhythmSegment => {
        // A minus marks a rest, n marks a tie group and t marks a 3:2 group.
        const [, rest, denominator, dot, tie, tuplet] =
          /^(-?)(16|8|4|2|1)(\.?)(?:n(\d+))?(?:t(\d+))?$/.exec(token)!;
        return {
          id: `m${barIndex + 1}s${index + 1}`,
          kind: rest ? "rest" : "note",
          duration: {
            denominator: Number(denominator) as WrittenDuration["denominator"],
            dots: dot ? 1 : 0,
          },
          ...(tie ? { tieGroupId: `tie-${tie}` } : {}),
          ...(tuplet ? { tupletGroup: {
            groupId: `triplet-${tuplet}`, actualNotes: 3, normalNotes: 2,
          } } : {}),
        };
      }),
    })),
  };
}
