import { describe, expect, it } from "vitest";
import { frameBlocks, inputProblem } from "./input-help";
import { dictionary } from "./i18n-dictionary";

const base = { devices: 0 } as const;

describe("R20D input problems: one clear sentence per case", () => {
  it("says nothing while the browser is still asking or before the first ask", () => {
    for (const kind of ["midi", "audio"] as const) {
      expect(inputProblem({ ...base, kind, status: "idle" })).toBeUndefined();
      expect(inputProblem({ ...base, kind, status: "asking" })).toBeUndefined();
    }
  });
  it("says nothing when a microphone works, or a MIDI keyboard is connected", () => {
    expect(inputProblem({ kind: "audio", status: "ready", devices: 1 })).toBeUndefined();
    expect(inputProblem({ kind: "midi", status: "ready", devices: 1 })).toBeUndefined();
  });
  it("tells Safari / Firefox users to use Chrome or Edge", () => {
    expect(inputProblem({ ...base, kind: "midi", status: "unsupported" })?.code).toBe("midi-unsupported");
    expect(inputProblem({ ...base, kind: "audio", status: "unsupported" })?.code).toBe("audio-unsupported");
    expect(inputProblem({ ...base, kind: "midi", status: "unsupported" })?.message).toContain("Chrome or Edge");
  });
  it("MIDI allowed but no keyboard: plug in and Try again (with a retry button)", () => {
    const problem = inputProblem({ kind: "midi", status: "ready", devices: 0 });
    expect(problem).toMatchObject({ code: "midi-no-device", retry: true, newTab: false });
    expect(problem?.message).toContain("Plug it in by USB");
  });
  it("a refused permission explains how to allow it again, with no Try again that cannot work", () => {
    expect(inputProblem({ ...base, kind: "midi", status: "denied", errorName: "SecurityError" })).toMatchObject({ code: "midi-denied", retry: false });
    expect(inputProblem({ ...base, kind: "audio", status: "denied", errorName: "NotAllowedError" })).toMatchObject({ code: "audio-denied", retry: false });
    expect(inputProblem({ ...base, kind: "audio", status: "denied", errorName: "NotAllowedError" })?.message).toContain("lock icon");
  });
  it("no microphone and a busy microphone are told apart from a refusal and can be retried", () => {
    expect(inputProblem({ ...base, kind: "audio", status: "denied", errorName: "NotFoundError" })).toMatchObject({ code: "audio-no-mic", retry: true });
    expect(inputProblem({ ...base, kind: "audio", status: "denied", errorName: "NotReadableError" })).toMatchObject({ code: "audio-busy", retry: true });
  });
  it("a blocking frame wins over the generic refusal and offers a new tab", () => {
    for (const kind of ["midi", "audio"] as const) {
      expect(inputProblem({ ...base, kind, status: "denied", errorName: "NotAllowedError", blockedByFrame: true })).toMatchObject({ code: "frame", newTab: true, retry: false });
    }
  });
  it("every sentence goes through say() and has a Vietnamese entry in the dictionary", () => {
    const seen: string[] = [];
    const say = (text: string) => { seen.push(text); return text; };
    for (const kind of ["midi", "audio"] as const) {
      inputProblem({ ...base, kind, status: "unsupported" }, say);
      inputProblem({ ...base, kind, status: "denied", blockedByFrame: true }, say);
      inputProblem({ ...base, kind, status: "denied" }, say);
    }
    inputProblem({ kind: "midi", status: "ready", devices: 0 }, say);
    inputProblem({ ...base, kind: "audio", status: "denied", errorName: "NotFoundError" }, say);
    inputProblem({ ...base, kind: "audio", status: "denied", errorName: "NotReadableError" }, say);
    const known = new Set(dictionary.flat());
    for (const text of new Set(seen)) expect(known.has(text), `no dictionary entry for: ${text}`).toBe(true);
  });
});

describe("frameBlocks", () => {
  it("is false for a page that is not in a frame", () => {
    const top = {};
    expect(frameBlocks("audio", { self: top, top })).toBe(false);
  });
  it("is true in a frame whose policy refuses the device, false when it allows it", () => {
    expect(frameBlocks("audio", { self: {}, top: {}, document: { permissionsPolicy: { allowsFeature: (name: string) => name !== "microphone" } } })).toBe(true);
    expect(frameBlocks("midi", { self: {}, top: {}, document: { permissionsPolicy: { allowsFeature: () => true } } })).toBe(false);
  });
  it("treats a frame whose policy cannot be read as suspect", () => {
    expect(frameBlocks("midi", { self: {}, top: {} })).toBe(true);
  });
});
