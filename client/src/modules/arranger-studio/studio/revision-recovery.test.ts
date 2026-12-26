import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { recoverPin } from "./revision-recovery";
const old = { styleId:"my_a", revision:1, name:"A", categoryName:"Pop", meter:{numerator:4,denominator:4} };
const latest = {...old, revision:53};
it("advances only a missing Personal revision of the same Style", () => {
  expect(recoverPin(old,"not-found",latest)).toEqual(latest);
  expect(recoverPin(old,"not-found")).toBeUndefined();
  expect(recoverPin(old,"not-found",{...latest,styleId:"my_b"})).toBeUndefined();
  expect(recoverPin(old,"forbidden",latest)).toBeUndefined();
});
it("keeps translated length group and accessible pressed states", () => {
  const source = (name:string) => readFileSync(new URL(name,import.meta.url),"utf8");
  // R24B (owner 25/12): the length buttons became one select "Song length" (was: group "Loop length" with pressed buttons).
  expect(source("TrackArea.tsx")).toContain('t("Song length")');
  expect(source("TrackArea.tsx")).toContain('data-testid="loop-length-select"');
  expect(source("workstation.tsx").match(/aria-pressed=/g)?.length).toBeGreaterThanOrEqual(3);
  expect(source("TransportBar.tsx")).toMatch(/Không có hợp âm.*No chord/);
});
