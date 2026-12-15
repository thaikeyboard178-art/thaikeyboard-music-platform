/**
 * R18B · The Arranger Bus: one strip for the whole backing. These tests pin the routing (Style instruments → Arranger Bus → Master;
 * the student's tracks → Master), the Solo/Mute rule shared by playback, audio export and MIDI export, and what is stored.
 */
import { describe, expect, it } from "vitest";
import { arrangerBusId, arrangerBusOf, isUserStrip, stripAudible, type MixerSettings, type TrackMix } from "../model";
import { Sampler } from "../sampler";
import type { SoundBank } from "../sound-bank";
import { neutralMix, persistentMixer, sameStoredMixer } from "../style-library/mixer-state";
import { takeGains } from "./audio-take";
import { stripId } from "./tracks";

const mix = (over: Partial<TrackMix> = {}): TrackMix => ({ ...neutralMix, ...over });
const settings = (tracks: Record<string, TrackMix>, arrangerBus?: TrackMix, masterGainDb = 0): MixerSettings => ({ masterGainDb, tracks, ...(arrangerBus ? { arrangerBus } : {}) });
const user = stripId("t1");

describe("Solo and Mute across the Arranger and the student's tracks", () => {
  const heard = (s: MixerSettings, id: string) => stripAudible(s, id, s.tracks[id] ?? neutralMix);

  it("hears everything when nothing is soloed or muted; Mute silences one strip", () => {
    const s = settings({ "0:2": mix(), "0:3": mix({ mute: true }), [user]: mix() });
    expect(heard(s, "0:2")).toBe(true);
    expect(heard(s, "0:3")).toBe(false);
    expect(heard(s, user)).toBe(true);
  });
  it("Solo on one Arranger instrument keeps only that instrument", () => {
    const s = settings({ "0:2": mix({ solo: true }), "0:3": mix(), [user]: mix() });
    expect([heard(s, "0:2"), heard(s, "0:3"), heard(s, user)]).toEqual([true, false, false]);
  });
  it("Solo on the Arranger Bus lets the whole backing through and silences the student's tracks", () => {
    const s = settings({ "0:2": mix(), "0:3": mix(), [user]: mix() }, mix({ solo: true }));
    expect([heard(s, "0:2"), heard(s, "0:3"), heard(s, user)]).toEqual([true, true, false]);
  });
  it("Solo on the Bus and on one instrument: only that instrument of the backing", () => {
    const s = settings({ "0:2": mix({ solo: true }), "0:3": mix(), [user]: mix() }, mix({ solo: true }));
    expect([heard(s, "0:2"), heard(s, "0:3"), heard(s, user)]).toEqual([true, false, false]);
  });
  it("Solo on a student's track silences the whole backing", () => {
    const s = settings({ "0:2": mix(), "0:3": mix(), [user]: mix({ solo: true }) });
    expect([heard(s, "0:2"), heard(s, "0:3"), heard(s, user)]).toEqual([false, false, true]);
  });
  it("a muted strip stays silent even when soloed; the Bus Solo is ignored while the Bus is muted", () => {
    expect(heard(settings({ "0:2": mix({ mute: true, solo: true }) }), "0:2")).toBe(false);
    const s = settings({ "0:2": mix(), [user]: mix() }, mix({ solo: true, mute: true }));
    expect([heard(s, "0:2"), heard(s, user)]).toEqual([true, true]);
  });
  it("knows which strips are the student's", () => {
    expect(isUserStrip(user)).toBe(true);
    expect(isUserStrip("0:2")).toBe(false);
  });
});

describe("the audio clip of an Audio Track in an export follows the same rule", () => {
  it("is silent while the Arranger Bus is soloed, and sounds when its own strip is soloed", () => {
    const audio = stripId("a1");
    expect(takeGains(settings({ [audio]: mix() }, mix({ solo: true })), audio)).toEqual({ left: 0, right: 0 });
    expect(takeGains(settings({ [audio]: mix({ solo: true }) }, mix({ solo: true })), audio).left).toBeGreaterThan(0);
  });
  it("is not changed by the Arranger Bus volume (the bus carries only the Style's instruments)", () => {
    const audio = stripId("a1");
    expect(takeGains(settings({ [audio]: mix() }, mix({ gainDb: -20 })), audio)).toEqual(takeGains(settings({ [audio]: mix() }), audio));
  });
});

describe("what is stored", () => {
  it("keeps the Bus volume, pan and mute but never its Solo", () => {
    const stored = persistentMixer(settings({}, mix({ gainDb: -4, pan: 0.2, mute: true, solo: true })));
    expect(stored.arrangerBus).toEqual({ gainDb: -4, pan: 0.2, mute: true, solo: false });
    expect(persistentMixer(settings({})).arrangerBus).toBeUndefined();
  });
  it("a project without a Bus is the same as a neutral Bus (old projects open unchanged)", () => {
    expect(arrangerBusOf(settings({}))).toEqual(neutralMix);
    expect(sameStoredMixer(settings({}), settings({}, mix()))).toBe(true);
    expect(sameStoredMixer(settings({}), settings({}, mix({ gainDb: -1 })))).toBe(false);
    expect(arrangerBusId).toBe("@arranger-bus");
  });
});

/** An audio graph that records its connections and the values set on its parameters. */
function graph() {
  const param = () => ({ value: 0, setValueAtTime(value: number) { this.value = value; }, setTargetAtTime(value: number) { this.value = value; }, cancelScheduledValues() {} });
  const edges: [string, string][] = [];
  let counter = 0;
  const node = (kind: string, extra: object = {}) => {
    const item: Record<string, unknown> = { name: `${kind}${++counter}`, ...extra };
    item.connect = (next: { name: string }) => { edges.push([item.name as string, next.name]); return next; };
    item.disconnect = () => undefined;
    return item as { name: string; gain?: { value: number }; pan?: { value: number } };
  };
  const gains: ReturnType<typeof node>[] = [];
  const pans: ReturnType<typeof node>[] = [];
  const context = {
    currentTime: 0,
    destination: node("destination"),
    createGain() { const gain = node("gain", { gain: param() }); gains.push(gain); return gain; },
    createStereoPanner() { const pan = node("pan", { pan: param() }); pans.push(pan); return pan; },
    createAnalyser() { return node("analyser", { fftSize: 0, smoothingTimeConstant: 0, getFloatTimeDomainData(buffer: Float32Array) { buffer.fill(0); } }); },
  };
  return { context: context as unknown as BaseAudioContext, edges, gains, pans };
}
const strip = (id: string) => ({ id, instrumentId: "grand-piano", role: "chord", label: id, defaultMix: neutralMix }) as never;

describe("the audio graph has one Arranger Bus", () => {
  it("routes the Style's instruments through the Bus and the student's tracks straight to the Master", () => {
    const { context, edges, gains, pans } = graph();
    new Sampler(context, {} as SoundBank, [strip("0:2"), strip(user)], settings({}));
    const [master, busGain, backingGain, userGain] = gains;
    const [busPan, backingPan, userPan] = pans;
    expect(edges).toContainEqual([master.name, "destination1"]);
    expect(edges).toContainEqual([busGain.name, busPan.name]);
    expect(edges).toContainEqual([busPan.name, master.name]);
    expect(edges).toContainEqual([backingGain.name, backingPan.name]);
    expect(edges).toContainEqual([backingPan.name, busGain.name]);
    expect(edges).toContainEqual([userGain.name, userPan.name]);
    expect(edges).toContainEqual([userPan.name, master.name]);
    expect(edges.filter(([from, to]) => from === backingPan.name && to === master.name)).toHaveLength(0); // the instrument reaches the Master only through the Bus
  });

  it("applies the Bus volume, pan and mute once, and the Solo rule to every strip", () => {
    const { context, gains, pans } = graph();
    const sampler = new Sampler(context, {} as SoundBank, [strip("0:2"), strip("0:3"), strip(user)], settings({}));
    const [master, busGain, a, b, u] = gains;
    const [busPan] = pans;
    sampler.setMix(settings({ "0:2": mix({ gainDb: -6 }) }, mix({ gainDb: -3, pan: 0.5 }), -2));
    expect(master.gain!.value).toBeCloseTo(10 ** (-2 / 20), 6);
    expect(busGain.gain!.value).toBeCloseTo(10 ** (-3 / 20), 6);
    expect(busPan.pan!.value).toBe(0.5);
    expect(a.gain!.value).toBeCloseTo(10 ** (-6 / 20), 6); // the instrument's own volume is not multiplied by the Bus here
    sampler.setMix(settings({ "0:2": mix(), "0:3": mix(), [user]: mix() }, mix({ mute: true })));
    expect(busGain.gain!.value).toBe(0);
    expect([a.gain!.value, b.gain!.value, u.gain!.value]).toEqual([1, 1, 1]); // muting the Bus does not touch the strips: the student's track still sounds
    sampler.setMix(settings({ "0:2": mix(), "0:3": mix(), [user]: mix({ solo: true }) }));
    expect([a.gain!.value, b.gain!.value, u.gain!.value]).toEqual([0, 0, 1]);
    sampler.setMix(settings({ "0:2": mix(), "0:3": mix(), [user]: mix() }, mix({ solo: true })));
    expect([a.gain!.value, b.gain!.value, u.gain!.value, busGain.gain!.value]).toEqual([1, 1, 0, 1]);
  });
});
