import { acousticPop } from "./acoustic-pop";
import { PPQ, type PatternEvent, type StudioStyle } from "./model";

const drum = (beat: number, hit: string, velocity: number): PatternEvent =>
  ({ trackId: "drums", kind: "hit", hit, tick: beat * PPQ, velocity, durationTicks: 120 });

export const acousticPopSections: StudioStyle = {
  ...acousticPop,
  schemaVersion: 2,
  revision: "sections-2",
  sections: {
    intro: { patternBars: 1, events: [drum(0, "hi-hat-closed", 58), drum(1, "hi-hat-closed", 47),
      drum(2, "hi-hat-closed", 47), drum(3, "hi-hat-closed", 50)] },
    "main-a": acousticPop.sections["main-a"],
    "main-b": acousticPop.sections["main-b"],
    "fill-a": acousticPop.sections.fill,
    "fill-b": { patternBars: 1, events: [
      drum(0, "kick", 95), drum(1, "snare", 84), drum(1.75, "tom", 71), drum(2.25, "kick", 86),
      drum(2.5, "tom", 89), drum(3, "snare", 102), drum(3.5, "tom", 94), drum(3.75, "snare", 104),
      { trackId: "bass", kind: "bass", choice: "root-or-slash", tick: 0, durationTicks: 1440, velocity: 76 },
      { trackId: "piano", kind: "voicing", shape: "open", tick: PPQ, durationTicks: 840, velocity: 70 },
    ] },
    outro: { patternBars: 1, events: acousticPop.sections.outro.events
      .filter(event => event.tick >= 4 * PPQ)
      .map(event => ({ ...event, tick: event.tick - 4 * PPQ })) },
  },
};
