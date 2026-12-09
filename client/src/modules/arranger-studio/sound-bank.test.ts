import { afterEach, describe, expect, it, vi } from "vitest";
import type { ScoreEvent } from "./arrangement";
import { loadSoundBank, type SoundPackDefinition } from "./sound-bank";

const velocity = { lowVelocity: 1, highVelocity: 127 };
const pack: SoundPackDefinition = {
  id: "library", revision: "2", instruments: {
    "mallet-kit": { samples: [{ id: "tap", url: "/tap.wav", hit: "wood-edge", ...velocity }] },
    keys: { releaseSeconds: 0.31, samples: [
      { id: "sustain", url: "/sustain.wav", rootMidi: 60, ...velocity },
      { id: "short", url: "/short.wav", rootMidi: 60, articulation: "staccato", ...velocity },
    ] },
    unused: { samples: [{ id: "missing", url: undefined, rootMidi: 60, ...velocity }] },
  },
};
const note: ScoreEvent = {
  id: 0, trackId: "phrase", sectionId: "a", startTick: 0, endTick: 300, velocity: 70,
  kind: "note", midi: 60, chordSymbol: "C",
};

function audioFixture() {
  const fetch = vi.fn(async () => new Response(new Uint8Array(16)));
  vi.stubGlobal("fetch", fetch);
  const decodeAudioData = vi.fn(async () => ({ length: 240, numberOfChannels: 1 }) as AudioBuffer);
  return { fetch, decodeAudioData, context: { decodeAudioData } as unknown as BaseAudioContext };
}

afterEach(() => vi.unstubAllGlobals());

describe("sound pack instrument selection", () => {
  it("loads and decodes only the requested instruments once even when multiple tracks share them", async () => {
    const { context, fetch, decodeAudioData } = audioFixture();
    const bank = await loadSoundBank(context, pack, ["keys", "keys"]);
    expect(fetch.mock.calls).toEqual([["/sustain.wav"], ["/short.wav"]]);
    expect(decodeAudioData).toHaveBeenCalledTimes(2);
    expect(bank.stats).toMatchObject({ sampleCount: 2, downloadBytes: 32, decodedBytes: 1920 });
    expect(bank.select("keys", note, 0)).toMatchObject({ sample: { id: "sustain", releaseSeconds: 0.31 }, rate: 1 });
    expect(bank.select("keys", { ...note, trackId: "answer", articulation: "staccato" }, 0).sample.id).toBe("short");
    expect(() => bank.select("keys", { ...note, articulation: "pizzicato" }, 0)).toThrow("pizzicato");
  });

  it("uses the declared hit identifier and names missing instruments with their pack revision", async () => {
    const { context } = audioFixture();
    const bank = await loadSoundBank(context, pack, ["mallet-kit"]);
    const hit: ScoreEvent = {
      id: 0, trackId: "rhythm-2", sectionId: "b", startTick: 0, endTick: 90, velocity: 80,
      kind: "hit", hit: "wood-edge",
    };
    expect(bank.select("mallet-kit", hit, 0).sample.id).toBe("tap");
    await expect(loadSoundBank(context, pack, ["organ"])).rejects.toThrow("organ trong sound pack library@2");
  });
});
