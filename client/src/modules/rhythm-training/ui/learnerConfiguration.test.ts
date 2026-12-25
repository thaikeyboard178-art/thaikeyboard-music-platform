import { describe, expect, it } from "vitest";
import { getCurriculumUnit } from "../curriculum/curriculum";
import { policyForLevel } from "../generation/levels";
import { generateTapRhythmExercise } from "../exercises/tapRhythm";
import {
  defaultTapMeter,
  getTapBars,
  getTapFocuses,
  getTapSections,
  getTapMeters,
  defaultTapFocus,
  FOCUS_LABELS,
  getTapTempoBand,
  groupingDescription,
  LEARNER_TRACK_NOTES,
  meterKey,
  pulseDescription,
  TRACK_LABELS,
} from "./learnerConfiguration";

describe("Phase5 learner configuration reads approved runtime gates", () => {
  it("offers Tap Practice/Assessment in Levels1/2, approved sections in3–6", () => {
    expect(getTapSections(1)).toEqual(["practice", "assessment"]);
    expect(getTapSections(2)).toEqual(["practice", "assessment"]);
    expect(getCurriculumUnit(1).exerciseKinds.lessons).not.toContain(
      "tap-rhythm"
    );
    expect(getCurriculumUnit(2).exerciseKinds.lessons).not.toContain(
      "tap-rhythm"
    );
    for (const track of [3, 4, 5, 6] as const)
      expect(getTapSections(track)).toEqual([
        "lessons",
        "practice",
        "assessment",
      ]);
    expect(getCurriculumUnit(5).assessmentAllocation).toBe(
      "pending-technical-specification"
    );
  });
  it("describes all seven meter pulses accurately without confusing3/8 with compound6/8/9/8", () => {
    expect(pulseDescription({ numerator: 3, denominator: 8 })).toContain(
      "3 phách mỗi ô · mỗi phách = nốt móc đơn"
    );
    expect(pulseDescription({ numerator: 6, denominator: 8 })).toContain(
      "6 phách mỗi ô · mỗi phách = nốt móc đơn"
    );
    expect(pulseDescription({ numerator: 9, denominator: 8 })).toContain(
      "9 phách mỗi ô · mỗi phách = nốt móc đơn"
    );
    expect(pulseDescription({ numerator: 2, denominator: 2 })).toContain(
      "nốt trắng"
    );
    expect(groupingDescription({ numerator: 3, denominator: 8 })).toContain(
      "độc lập"
    );
    expect(groupingDescription({ numerator: 6, denominator: 8 })).toContain(
      "3 + 3"
    );
    expect(groupingDescription({ numerator: 9, denominator: 8 })).toContain(
      "3 + 3 + 3"
    );
    for (const numerator of [2, 3, 4] as const)
      expect(pulseDescription({ numerator, denominator: 4 })).toContain(
        `${numerator} phách mỗi ô`
      );
    expect(groupingDescription({ numerator: 2, denominator: 4 })).toContain("1 | 2");
    expect(groupingDescription({ numerator: 3, denominator: 4 })).toContain("1 | 2 | 3");
    expect(groupingDescription({ numerator: 4, denominator: 4 })).toContain("2 + 2: 1 – 2 | 3 – 4");
    expect(groupingDescription({ numerator: 2, denominator: 2 })).toContain("mỗi phách là nốt trắng");
  });
  it("offers only existing tempo-band endpoints and excludes already invalid3/8 compound/combined focus", () => {
    expect(getTapFocuses(5, { numerator: 3, denominator: 8 })).not.toContain(
      "compound"
    );
    expect(getTapFocuses(5, { numerator: 3, denominator: 8 })).not.toContain(
      "combined"
    );
    expect(getTapFocuses(5, { numerator: 6, denominator: 8 })).toContain(
      "combined"
    );
    expect(getTapTempoBand(5, { numerator: 6, denominator: 8 })).toEqual({
      min: 30,
      max: 300,
      pulse: "eighth",
    });
  });
  it("shows the remapped Level 3–5 learner scope and available Tap focuses", () => {
    expect(TRACK_LABELS[3]).toContain("chấm dôi");
    expect(TRACK_LABELS[3]).toContain("nối");
    expect(TRACK_LABELS[4]).toContain("Móc kép");
    expect(TRACK_LABELS[6]).toContain("Liên ba");
    expect(LEARNER_TRACK_NOTES[3]).toContain("2/4, 3/4 và 4/4");
    expect(LEARNER_TRACK_NOTES[4]).toContain("móc kép");
    expect(LEARNER_TRACK_NOTES[6]).toContain("đảo phách");
    expect(getTapFocuses(3, { numerator: 4, denominator: 4 })).toEqual([
      "dots",
      "ties",
      "combined",
    ]);
    expect(getTapFocuses(4, { numerator: 4, denominator: 4 })).toEqual([
      "dots",
      "ties",
      "sixteenths",
      "snap",
      "sandwich",
      "integrated",
    ]);
    expect(getTapFocuses(4, { numerator: 4, denominator: 4 })).not.toContain(
      "syncopation"
    );
  });
  it("offers the three ordered Level 6 studies in 3/4 and 4/4", () => {
    expect(getTapMeters(6).map(meterKey)).toEqual(["3/4", "4/4"]);
    for (const meter of getTapMeters(6)) {
      expect(getTapFocuses(6, meter)).toEqual([
        "eighth-triplets", "quarter-triplets", "integrated",
      ]);
    }
    expect(defaultTapFocus(6)).toBe("eighth-triplets");
    expect(getTapFocuses(6, { numerator: 2, denominator: 4 })).toEqual([]);
    expect(FOCUS_LABELS.ties).toBe("Dấu nối - tie");
    expect(LEARNER_TRACK_NOTES[6]).toMatch(/liên 3 đơn và liên 3 đen/);
    expect(getTapFocuses(3, { numerator: 2, denominator: 4 })).not.toContain(
      "combined"
    );
    expect(getTapFocuses(3, { numerator: 3, denominator: 4 })).toContain(
      "combined"
    );
    expect(getTapFocuses(4, { numerator: 2, denominator: 4 })).not.toContain(
      "combined"
    );
    expect(LEARNER_TRACK_NOTES[3]).toContain("dấu lặng");
    expect(getTapFocuses(5, { numerator: 3, denominator: 8 })).toEqual([
      "basic",
      "ties",
    ]);
    expect(getTapFocuses(5, { numerator: 6, denominator: 8 })).toContain(
      "dots"
    );
    expect(getTapFocuses(5, { numerator: 9, denominator: 8 })).toContain(
      "combined"
    );
  });
  it("offers 3/8 ties only from two bars, where a tie has a barline to cross", () => {
    expect(getTapBars(5, { numerator: 3, denominator: 8 }, "ties")).toEqual([2, 4]);
    expect(getTapBars(5, { numerator: 3, denominator: 8 }, "basic")).toEqual([1, 2, 4]);
    expect(getTapBars(3, { numerator: 4, denominator: 4 }, "ties")).toEqual([1, 2, 4]);
  });
  it("executes the real generator for every exposed track/meter/focus/bar endpoint combination", () => {
    for (const track of [3, 4, 5, 6] as const)
      for (const meter of getTapMeters(track))
        for (const focus of getTapFocuses(track, meter))
          for (const bars of getTapBars(track, meter, focus))
            for (const pulseBpm of [
              getTapTempoBand(track, meter).min,
              getTapTempoBand(track, meter).max,
            ]) {
              const exercise = generateTapRhythmExercise({
                track,
                section: "practice",
                seed: `ui-${track}-${meterKey(meter)}-${focus}-${bars}-${pulseBpm}`,
                meter,
                focus,
                bars,
                pulseBpm,
              });
              expect(exercise.track).toBe(track);
              expect(exercise.section).toBe("practice");
              expect(exercise.pattern.meter).toEqual(meter);
              expect(exercise.pattern.measures).toHaveLength(bars);
            }
  });
});
