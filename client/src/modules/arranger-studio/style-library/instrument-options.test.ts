import { describe, expect, it } from "vitest";
import { compatibleInstrumentIds, describeTrackUsage, withTrackInstrument } from "./instrument-options";
import { testDocument, testPack } from "./test-support";

describe("instrument choices for a saved Style", () => {
  const { style } = testDocument();

  it("describes a track from its stored events alone", () => {
    expect(describeTrackUsage(style, style.tracks[0]!.id)).toMatchObject({ kind: "pitched" });
  });

  it("offers only pitched instruments for a pitched track, never a drum kit", () => {
    const options = compatibleInstrumentIds(style, style.tracks[0]!.id, testPack);
    expect(options).toContain(style.tracks[0]!.instrumentId);
    expect(options.length).toBeGreaterThan(3);
    expect(options.every(id => testPack.instruments[id]?.kind === "pitched")).toBe(true);
  });

  it("offers a drum kit only when it owns every hit the track plays", () => {
    const drums = {
      ...style,
      sections: { ...style.sections, "main-a": { ...style.sections["main-a"], events: [{ kind: "hit" as const, trackId: "d", hit: "snare", tick: 0, durationTicks: 100, velocity: 90 }] } },
      tracks: [...style.tracks, { id: "d", role: "RHY", instrumentId: "standard-kit", range: [0, 127] as const }],
    };
    const options = compatibleInstrumentIds(drums, "d", testPack);
    expect(options.length).toBeGreaterThan(0);
    expect(options.every(id => testPack.instruments[id]?.kind === "drum")).toBe(true);
    expect(options.every(id => testPack.instruments[id]!.samples.some(sample => sample.hit === "snare"))).toBe(true);
    const unknown = { ...drums, sections: { ...drums.sections, "main-a": { ...drums.sections["main-a"], events: [{ kind: "hit" as const, trackId: "d", hit: "no-such-hit", tick: 0, durationTicks: 100, velocity: 90 }] } } };
    expect(compatibleInstrumentIds(unknown, "d", testPack)).toEqual([]);
  });

  it("switches one track and leaves the others and the original alone", () => {
    const next = withTrackInstrument(style, style.tracks[0]!.id, "organ");
    expect(next.tracks[0]!.instrumentId).toBe("organ");
    expect(next.tracks[1]).toBe(style.tracks[1]);
    expect(style.tracks[0]!.instrumentId).not.toBe("organ");
  });
});
