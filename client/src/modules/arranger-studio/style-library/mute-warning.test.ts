import { describe, expect, it } from "vitest";
import { mutedTrackLabels, mutePublishWarning } from "./mixer-state";

const document = (mute: Record<string, boolean>, solo: Record<string, boolean> = {}) => ({
  style: { tracks: [{ id: "drums", label: "Trống" }, { id: "bass", label: "Bass" }, { id: "pad", label: "Pad" }] },
  mixer: { masterGainDb: 0, tracks: Object.fromEntries(["drums", "bass", "pad"].map(id => [id, { gainDb: 0, pan: 0, mute: !!mute[id], solo: !!solo[id] }])) },
}) as unknown as Parameters<typeof mutedTrackLabels>[0];

describe("Mute warning before Publish (R06B)", () => {
  it("lists exactly the muted tracks, in the order the Style lists its tracks", () => {
    expect(mutedTrackLabels(document({ pad: true, drums: true }))).toEqual(["Trống", "Pad"]);
  });
  it("says nothing when no track is muted, and Solo never counts", () => {
    expect(mutedTrackLabels(document({}, { bass: true }))).toEqual([]);
    expect(mutePublishWarning([])).toBe("");
  });
  it("the warning names the tracks and says users will not hear them", () => {
    const text = mutePublishWarning(["Bass", "Pad"]);
    expect(text).toContain("2 track đang Mute");
    expect(text).toContain("Bass, Pad");
    expect(text).toContain("TẮT");
  });
});
