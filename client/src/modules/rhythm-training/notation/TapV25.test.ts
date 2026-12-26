// @vitest-environment jsdom
import { expect, it } from "vitest";
import { generateTapRhythmExercise } from "../exercises/tapRhythm";
import { deriveMeter } from "../rhythm/meters";
import { renderRhythmNotation } from "./VexFlowRhythm";
import { projectRhythmNotation } from "./projection";

it.each([2, 3, 4] as const)(
  "renders an actual dotted note in Level 3 %s/4",
  numerator => {
    const exercise = generateTapRhythmExercise({
      track: 3,
      meter: { numerator, denominator: 4 },
      focus: "dots",
      bars: 4,
      seed: "v25-dots",
    });
    expect(exercise.pattern.measures.some(bar => bar.segments.some(segment => segment.duration.dots === 1))).toBe(true);
    const host = document.createElement("div");
    const output = renderRhythmNotation(host, exercise.pattern, {
      width: 340,
      tapGroups: numerator === 4,
    });
    expect(
      output.projection.segments.some(
        segment => segment.kind === "note" && segment.dotCount === 1
      )
    ).toBe(true);
    expect(output.svg.textContent).toContain("\uE1E7");
    expect(output.svg.querySelector(".vf-stavetie")).toBeNull();
    expect(output.projection.tieEdges).toHaveLength(0);
    expect(output.projection.timeline.onsets).toEqual(
      exercise.targets.map(target => target.tick)
    );

    for (const bars of [1, 2, 4] as const) {
      for (let seed = 0; seed < 20; seed++) {
        const exercise = generateTapRhythmExercise({
          track: 3,
          meter: { numerator, denominator: 4 },
          focus: "dots",
          bars,
          seed: `tap-dots-${seed}`,
        });
        const notation = projectRhythmNotation(exercise.pattern, {
          tapGroups: numerator === 4,
        });
        expect(notation.tieEdges).toHaveLength(0);
        expect(notation.segments.some(segment =>
          segment.kind === "note" && segment.dotCount === 1
        )).toBe(true);
        expect(notation.timeline.onsets).toEqual(exercise.targets.map(target => target.tick));
      }
    }
  }
);

it("keeps 2–3 separate rendered rests and exact length in a dedicated Tap exercise", () => {
  const exercise = generateTapRhythmExercise({
    track: 2,
    meter: { numerator: 4, denominator: 4 },
    focus: "rests",
    bars: 4,
    seed: "v25-rests",
  });
  const result = renderRhythmNotation(
    document.createElement("div"),
    exercise.pattern,
    { width: 340 }
  );
  const count = exercise.pattern.measures
    .flatMap(bar => bar.segments)
    .filter(s => s.kind === "rest").length;
  expect([2, 3]).toContain(count);
  expect(
    result.projection.segments.filter(s => s.kind === "rest")
  ).toHaveLength(count);
  expect(result.projection.timeline.totalTicks).toBe(
    4 * deriveMeter(exercise.pattern.meter).measureTicks
  );
});
