import { describe, expect, it } from "vitest";
import { PPQ, type Style } from "./model";
import { validateStyle } from "./style";

const section = {
  patternBars: 1,
  events: [{ trackId: "kit", kind: "hit", hit: "kick", tick: 0, durationTicks: 120, velocity: 90 }],
} as const;
const style: Style = {
  id: "test", revision: "1", schemaVersion: 1, title: "Fixture", ppq: PPQ,
  defaultTempoBpm: 84, meter: { numerator: 4, denominator: 4 },
  soundPack: { id: "kit", revision: "1" },
  tracks: [{ id: "kit", role: "drum", instrumentId: "kit" }],
  sections: { intro: section, "main-a": section, "main-b": section, fill: section, outro: section },
};

describe("arranger style validation", () => {
  it("resolves the shared 960 PPQ grid and track roles", () => {
    const compiled = validateStyle(style);
    expect(compiled.barTicks).toBe(3840);
    expect(compiled.beatTicks).toBe(960);
    expect(compiled.tracks.get("kit")?.role).toBe("drum");
  });

  it("rejects mismatched track roles and a duplicate track ID", () => {
    expect(() => validateStyle({ ...style, tracks: [{ id: "kit", role: "bass", instrumentId: "bass", range: [28, 55] }] })).toThrow("track kit");
    expect(() => validateStyle({ ...style, tracks: [...style.tracks, ...style.tracks] })).toThrow("trùng ID");
  });

  it("rejects events that extend beyond the pattern, rather than extending a section", () => {
    expect(() => validateStyle({
      ...style,
      sections: { ...style.sections, fill: { ...section, events: [{ ...section.events[0], tick: 3800 }] } },
    })).toThrow("nằm ngoài pattern");
  });
});
