import { describe, expect, it } from "vitest";
import { MemoryBackend } from "./backends";
import { StyleCatalog } from "./catalog";
import { compileDocumentSection } from "./document";
import { mixForTrack, type MixerSettings, type TrackMix } from "../model";
import { admin, testDocument, testLibrary } from "./test-support";

/** R05A: the Style Mixer travels with the Style and its revisions; a user's mixer is a per-session layer on top and never writes back. */
const trackIds = testDocument().style.tracks.map(track => track.id);
const mixerOf = (gains: readonly number[], masterGainDb = -9): MixerSettings => ({ masterGainDb,
  tracks: Object.fromEntries(trackIds.map((id, index) => [id, { gainDb: gains[index], pan: index ? 0.3 : -0.2, mute: false, solo: false }])) });

function setup() {
  const backend = new MemoryBackend();
  let tick = 0;
  const catalog = new StyleCatalog(backend, testLibrary, { now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)).toISOString() });
  return { backend, catalog };
}

describe("Style Mixer is stored with the Style and with each revision", () => {
  it("keeps the saved gain, pan and master exactly, in the mixer and in every track default", async () => {
    const { catalog } = setup();
    const mixer = mixerOf([-19, 3.4], -7);
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ mixer }) }, admin);
    expect(saved.document.mixer).toEqual(mixer);
    for (const track of saved.document.style.tracks) expect(track.defaultMix).toEqual(mixer.tracks[track.id]);
    expect(compileDocumentSection(saved.document, "main-a").mixer).toEqual(mixer);
  });

  it("reopens a fresh catalog on the same storage at the same mixer", async () => {
    const { catalog, backend } = setup();
    const mixer = mixerOf([-12.5, -4.5]);
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ mixer }) }, admin);
    const reopened = await new StyleCatalog(backend, testLibrary).getRevision(saved.styleId, 1);
    expect(reopened.document.mixer).toEqual(mixer);
    expect(compileDocumentSection(reopened.document, "main-b").mixer).toEqual(mixer);
  });

  it("gives each revision its own mixer: a later revision does not rewrite an earlier one", async () => {
    const { catalog } = setup();
    const original = mixerOf([-12.5, -4.5]), balanced = mixerOf([-19, 3.4]);
    const first = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ mixer: original }) }, admin);
    await catalog.publish(first.styleId, 1, admin, { acknowledgedWarnings: true });
    await catalog.saveDraft({ styleId: first.styleId, expectedRevision: 1, categoryId: "cat_pop", document: testDocument({ mixer: balanced }) }, admin);
    await catalog.publish(first.styleId, 2, admin, { acknowledgedWarnings: true });
    expect((await catalog.getRevision(first.styleId, 1)).document.mixer).toEqual(original);
    expect((await catalog.getRevision(first.styleId, 2)).document.mixer).toEqual(balanced);
  });
});

describe("Style Mixer and User Mixer are separate layers", () => {
  it("lets a user's mixer change one playback without touching the stored Style", async () => {
    const { catalog } = setup();
    const stored = mixerOf([-12.5, -4.5]);
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ mixer: stored }) }, admin);
    const before = JSON.stringify((await catalog.getRevision(saved.styleId, 1)).document);
    const user = mixerOf([-30, 6], -20);
    const played = compileDocumentSection(saved.document, "main-a", { mixer: user });
    expect(played.mixer).toEqual(user);
    expect(compileDocumentSection(saved.document, "main-a").mixer).toEqual(stored);
    expect(JSON.stringify((await catalog.getRevision(saved.styleId, 1)).document)).toBe(before);
    expect(saved.document.mixer).toEqual(stored);
  });

  it("falls back to the Style's own default for any track the user did not touch", () => {
    const document = testDocument({ mixer: mixerOf([-19, 3.4]) });
    const [first, second] = document.style.tracks;
    const untouched: MixerSettings = { masterGainDb: -9, tracks: {} };
    expect(mixForTrack(untouched, first)).toEqual(first.defaultMix);
    const edited: TrackMix = { gainDb: -3, pan: 0, mute: false, solo: false };
    const user: MixerSettings = { masterGainDb: -9, tracks: { [first.id]: edited } };
    expect(mixForTrack(user, first)).toEqual(edited);
    expect(mixForTrack(user, second)).toEqual(second.defaultMix);
  });
});
