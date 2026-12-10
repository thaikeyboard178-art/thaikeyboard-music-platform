import { describe, expect, it } from "vitest";
import type { SffSource } from "../sff-style";
import { planStyleRestore } from "./configuration-restore";
import type { StyleConfiguration } from "./mapping-registry";

const sha = "a".repeat(64);
const source = { sha256: sha, sections: [
  { name: "Walk", meter: [3, 4] }, { name: "Swing A", meter: [6, 8] }, { name: "Swing B", meter: [6, 8] }, { name: "Nine", meter: [9, 8] },
] } as unknown as SffSource;
const config = (over: Partial<StyleConfiguration> = {}): StyleConfiguration =>
  ({ schemaVersion: 1, sourceSha256: sha, sections: { "main-a": "Swing A" }, tracks: {}, masterGainDb: -8, ...over });
const plan = (over?: Partial<StyleConfiguration>) => planStyleRestore(config(over), source, ["0:10"]);

describe("planStyleRestore validates a whole configuration before any state changes", () => {
  it("converts version 1 quarter-note positions for 6/8 and 9/8, and leaves x/4 text unchanged", () => {
    expect(plan({ chords: "C, G@3 | Am, F@2" })).toMatchObject({ chords: "C, G@5 | Am, F@3", migrated: true });
    expect(planStyleRestore(config({ sections: { "main-a": "Nine" }, chords: "C, G@2" }), source, [])).toMatchObject({ chords: "C, G@3", migrated: true });
    expect(planStyleRestore(config({ sections: { "main-a": "Walk" }, chords: "C, G@3" }), source, [])).toMatchObject({ chords: "C, G@3", migrated: false });
    expect(plan({ chords: "C | Am" })).toMatchObject({ chords: "C | Am", migrated: false });
  });

  it("accepts version 2 text in the new unit without conversion", () => {
    expect(plan({ schemaVersion: 2, chords: "C, G@4 | Am, F@6" })).toMatchObject({ chords: "C, G@4 | Am, F@6", migrated: false });
  });

  it.each([
    ["wrong SHA", { sourceSha256: "b".repeat(64) }, /file Style khác/],
    ["marker missing", { sections: { "main-a": "Nope" } }, /không có trong Style này/],
    ["mixed meters", { sections: { "main-a": "Swing A", "main-b": "Walk" } }, /số chỉ nhịp khác nhau/],
    ["unknown track", { tracks: { "9:9": {} } }, /không thuộc Style này/],
    ["v1 @n and no mapped section", { sections: {}, chords: "C, G@3" }, /không xác định được số chỉ nhịp/],
    ["v1 legacy position beyond 6/8", { chords: "C, G@4" }, /không khớp nhịp 6\/8/],
    ["v2 position beyond numerator", { schemaVersion: 2 as const, chords: "C, G@7" }, /không hợp lệ cho nhịp 6\/8/],
    ["v2 unknown chord", { schemaVersion: 2 as const, chords: "Cmystery" }, /không hợp lệ cho nhịp 6\/8/],
  ])("rejects: %s", (_name, over, message) => {
    expect(() => plan(over as Partial<StyleConfiguration>)).toThrow(message);
  });
});
