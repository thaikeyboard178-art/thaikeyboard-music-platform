import { describe, expect, it } from "vitest";
import { clicksBetween, pulseTicks } from "../click";
import { PPQ, type StudioStyle } from "../model";
import { PlaybackSchedule } from "../schedule";
import { testDocument } from "../style-library/test-support";
import { toPlaybackDocument, type PlaybackDocument } from "../style-library/model";
import {
  applyStart, barsToText, changeMasterGain, changeTrackMix, compileProject, createProject, describePosition, describeTimeline, effectiveMixer, loopRange,
  inheritSectionChords, isStartOf, progressionIssues, readProject, sectionCapabilities, silenceTracks, storedProject, switchStyle, textToBars, toProgression, type StudioProject,
} from "./project";
import { DeviceProjectStore, projectFileText, readProjectFile } from "./project-storage";
import { fitLength, practiceSections } from "./loop-length";
import { exportMidi, inspectMidi } from "./midi-export";

const now = "2026-12-11T00:00:00.000Z";
const allSections = { "main-a": "Main A", "fill-a": "Main B", "main-b": "Main B", "fill-b": "Main A", outro: "Main B" } as const;
/** The test Style plus a drum-only Intro (the engine allows only drum hits in an Intro). */
function doc(options: Parameters<typeof testDocument>[0] = {}): PlaybackDocument {
  const document = toPlaybackDocument(testDocument({ sections: allSections, ...options }));
  if (options.sections) return document;
  const style: StudioStyle = { ...document.style, tracks: [...document.style.tracks, { id: "drums", role: "RHY", label: "Trống", instrumentId: "standard" }],
    sections: { ...document.style.sections, intro: { patternBars: 1, events: [{ kind: "hit", hit: "kick", trackId: "drums", tick: 0, durationTicks: PPQ, velocity: 90 }] } } };
  return { ...document, style };
}
const choice = (document = doc(), styleId = "style-pop", revision = 3) => ({ styleId, revision, categoryName: "Pop", document });

function memoryStorage() {
  const map = new Map<string, string>();
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value), removeItem: (key: string) => void map.delete(key), map };
}

describe("R07 chord bars and quick text", () => {
  const meter44 = { numerator: 4, denominator: 4 };
  it("reads quick text with several chords per bar, positions, slash chords and held bars", () => {
    const bars = textToBars("C | Am, F@3 | % | G/B, G7@4", meter44);
    expect(bars).toEqual([
      { chords: [{ symbol: "C", position: 1 }] },
      { chords: [{ symbol: "Am", position: 1 }, { symbol: "F", position: 3 }] },
      { chords: [] },
      { chords: [{ symbol: "G/B", position: 1 }, { symbol: "G7", position: 4 }] },
    ]);
    expect(barsToText(bars)).toBe("C | Am, F@3 | % | G/B, G7@4");
    expect(toProgression(bars, meter44)).toEqual({ bars: 4, changes: [
      { bar: 0, tickInBar: 0, symbol: "C" }, { bar: 1, tickInBar: 0, symbol: "Am" }, { bar: 1, tickInBar: 2 * PPQ, symbol: "F" },
      { bar: 3, tickInBar: 0, symbol: "G/B" }, { bar: 3, tickInBar: 3 * PPQ, symbol: "G7" },
    ] });
  });

  it("counts positions in the meter unit: eighths in 6/8, quarters in 3/4 (R02 rule)", () => {
    const six = { numerator: 6, denominator: 8 };
    expect(textToBars("Am, E7@4", six)).toEqual([{ chords: [{ symbol: "Am", position: 1 }, { symbol: "E7", position: 4 }] }]);
    expect(toProgression(textToBars("Am, E7@4", six), six).changes[1].tickInBar).toBe(3 * PPQ / 2);
    expect(() => textToBars("C, G@4", { numerator: 3, denominator: 4 })).toThrow(/Ô 1/);
    expect(() => textToBars("C, G", { numerator: 3, denominator: 4 })).toThrow(/giữa phách.*G@3/);
    expect(textToBars("C, G@3", { numerator: 3, denominator: 4 })[0].chords.map(chord => chord.position)).toEqual([1, 3]);
    expect(textToBars("C, G", { numerator: 6, denominator: 8 })[0].chords.map(chord => chord.position)).toEqual([1, 4]);
  });

  it("names the bar of an unsupported chord and accepts Major/Minor/Dom7/Maj7/Min7 and more", () => {
    expect(() => textToBars("C | Xyz", meter44)).toThrow(/Ô 2/);
    expect(progressionIssues(textToBars("C | Dm7 | G7 | Cmaj7 | Am | F#m7b5 | Bbsus4 | Eaug | Ddim7 | C/E", meter44), meter44)).toEqual([]);
    expect(progressionIssues([{ chords: [] }, { chords: [{ symbol: "C", position: 1 }] }], meter44)[0]).toMatch(/Ô 1 cần/);
    expect(progressionIssues([{ chords: [{ symbol: "C", position: 1 }, { symbol: "G", position: 1 }] }], meter44)[0]).toMatch(/cùng ở vị trí/);
  });
});

describe("R17C starting points", () => {
  const full = () => doc({ chords: "C | Am | F | G" });
  const shape = (project: StudioProject) => project.sections.map(section => `${section.type}${section.bars ? `:${section.bars}` : ""}`);

  it("Simple: count-in 1 bar, loop on, Main A 3 + Fill A + Main B 3 + Fill B, no Intro/Outro", () => {
    const project = createProject(choice(full()), now, undefined, "simple");
    expect(shape(project)).toEqual(["main-a:3", "fill-a", "main-b:3", "fill-b"]);
    expect(project.countInBars).toBe(1);
    expect(project.loop).toEqual({ mode: "song" });
  });

  it("Studio: count-in off, loop off, Intro, Main A 3, Fill A, Main A 3, Fill B, Main B 4, Outro", () => {
    const project = createProject(choice(full()), now, undefined, "studio");
    expect(shape(project)).toEqual(["intro", "main-a:3", "fill-a", "main-a:3", "fill-b", "main-b:4", "outro"]);
    expect(project.countInBars).toBe(0);
    expect(project.loop).toEqual({ mode: "off" });
    expect(createProject(choice(full()), now).sections.length).toBe(7);
  });

  it("only an untouched start follows the other mode; an edited project is left alone", () => {
    const document = full();
    const simple = createProject(choice(document), now, undefined, "simple");
    expect(isStartOf(simple, document.style, "simple")).toBe(true);
    expect(isStartOf(simple, document.style, "studio")).toBe(false);
    const switched = applyStart(simple, document.style, "studio");
    expect(isStartOf(switched, document.style, "studio")).toBe(true);
    expect(switched.globalProgression).toEqual(simple.globalProgression);
    const edited = { ...simple, sections: simple.sections.map((section, index) => index === 0 ? { ...section, bars: 2 } : section) };
    expect(isStartOf(edited, document.style, "simple")).toBe(false);
    expect(isStartOf({ ...simple, countInBars: 2 }, document.style, "simple")).toBe(false);
  });

  it("a saved project keeps its own sections, loop and count-in when read back", () => {
    const document = full();
    const project: StudioProject = { ...createProject(choice(document), now, undefined, "studio"), loop: { mode: "song" }, countInBars: 2 };
    const back = readProject(JSON.parse(JSON.stringify(storedProject(project))));
    expect(back.sections.map(section => section.type)).toEqual(project.sections.map(section => section.type));
    expect(back.loop.mode).toBe("song");
    expect(back.countInBars).toBe(2);
  });

  it("the Simple loop covers 8 bars; Studio runs 14 bars and ends after the Outro", () => {
    const document = full();
    const bars = (project: StudioProject) => compileProject(document, project).score.durationTicks / compileProject(document, project).score.barTicks;
    expect(bars(createProject(choice(document), now, undefined, "simple"))).toBe(8);
    expect(bars(createProject(choice(document), now, undefined, "studio"))).toBe(14);
  });
});

describe("R07 project → engine", () => {
  it("starts from the Style: published sections only, default chords and the Admin Style Mix", () => {
    const document = doc({ sections: { "main-a": "Main A", "main-b": "Main B" }, chords: "C | Am | F | G", mixer: { masterGainDb: -7, tracks: {} } });
    const project = createProject(choice(document), now);
    expect(sectionCapabilities(document.style).map(item => item.type)).toEqual(["main-a", "main-b"]);
    expect(project.sections.map(section => section.type)).toEqual(["main-a", "main-a", "main-b"]);
    expect(project.sections.map(section => section.bars)).toEqual([3, 3, 4]);
    expect(project.mixer).toBeUndefined();
    expect(effectiveMixer(document, project, new Set()).masterGainDb).toBe(-7);
    expect(project.style).toMatchObject({ styleId: "style-pop", revision: 3, meter: { numerator: 4, denominator: 4 } });
  });

  it("Global Mode: the harmony runs on across sections, a drum-only Intro does not use it, a Fill does", () => {
    const document = doc({ chords: "C | F | G | Am" });
    const project: StudioProject = { ...createProject(choice(document), now), sections: [
      { id: "i", type: "intro", repeat: 1, progression: [] },
      { id: "a", type: "main-a", bars: 2, repeat: 1, progression: [] },
      { id: "f", type: "fill-a", repeat: 1, progression: [] },
      { id: "b", type: "main-b", bars: 2, repeat: 1, progression: [] },
    ] };
    const { score, timeline } = compileProject(document, project);
    expect(timeline.map(entry => [entry.label, entry.startBar, entry.endBar, entry.harmony])).toEqual([
      ["Intro", 1, 1, false], ["Main A", 2, 3, true], ["Fill A", 4, 4, true], ["Main B", 5, 6, true],
    ]);
    const chordAtBar = (bar: number) => score.chords.find(span => span.startTick === (bar - 1) * score.barTicks)?.chord.rawSymbol;
    expect([2, 3, 4, 5, 6].map(chordAtBar)).toEqual(["C", "F", "G", "Am", "C"]);
    expect(describePosition(compileProject(document, project), 3 * score.barTicks, 0)).toMatchObject({ sectionLabel: "Fill A", chord: "G", bar: 4, progressionBar: 2 });
    expect(describePosition(compileProject(document, project), 0, 0)).toMatchObject({ sectionLabel: "Intro", chord: undefined, harmonic: false });
  });

  it("Section Mode: each section plays its own progression from its first bar; repeats and transpose", () => {
    const document = doc();
    const base = createProject(choice(document), now);
    const project: StudioProject = { ...base, harmonyMode: "section", transposeSemitones: 2, sections: [
      { id: "a", type: "main-a", bars: 2, repeat: 2, progression: textToBars("C | G/B", document.meta.meter) },
      { id: "b", type: "main-b", bars: 3, repeat: 1, progression: textToBars("Am, F@3", document.meta.meter) },
    ] };
    const compiled = compileProject(document, project);
    const { score } = compiled;
    expect(score.sections.map(span => span.id)).toEqual(["a", "a~2", "b"]);
    expect(score.durationTicks).toBe(7 * score.barTicks);
    const startsOfBar = (bar: number) => score.chords.filter(span => span.startTick >= (bar - 1) * score.barTicks && span.startTick < bar * score.barTicks).map(span => span.chord.symbol);
    expect([1, 2, 3, 4, 5, 6, 7].map(startsOfBar)).toEqual([["D"], ["A/C#"], ["D"], ["A/C#"], ["Bm", "G"], ["Bm", "G"], ["Bm", "G"]]);
    expect(describePosition(compiled, 4 * score.barTicks + 2 * score.beatTicks, 2)).toMatchObject({ sectionId: "b", chord: "G", progressionBar: 0 });
    expect(loopRange(compiled, { mode: "section", sectionId: "a" })).toEqual({ startTick: 0, endTick: 4 * score.barTicks });
    expect(loopRange(compiled, { mode: "song" })).toEqual({ startTick: 0, endTick: score.durationTicks });
  });

  it("refuses a section the Style lacks instead of inventing it, and says which", () => {
    const document = doc({ sections: { "main-a": "Main A", "main-b": "Main B" } });
    const project: StudioProject = { ...createProject(choice(document), now), sections: [{ id: "x", type: "fill-b", repeat: 1, progression: [] }] };
    expect(describeTimeline(document.style, project.sections)[0].available).toBe(false);
    expect(() => compileProject(document, project)).toThrow(/Fill B .*không có trong Style/);
  });

  it("works for 3/4 and 6/8 Styles", () => {
    for (const meter of [[3, 4], [6, 8]] as const) {
      const document = doc({ meter, chords: meter[0] === 6 ? "Am, E7@4 | Am" : "C | G7 | C" });
      const project = createProject(choice(document), now);
      const { score } = compileProject(document, project);
      expect(score.barTicks).toBe(PPQ * 4 * meter[0] / meter[1]);
      expect(score.events.length).toBeGreaterThan(0);
    }
  });

  it("an out-of-range track is silenced for playback only: the student's mix and the project stay as they were", () => {
    const document = doc();
    const project = createProject(choice(document), now);
    const heard = effectiveMixer(document, project, new Set());
    const [first, second] = document.style.tracks.map(track => track.id);
    const played = silenceTracks(heard, [first]);
    expect(played.tracks[first].mute).toBe(true);
    expect(played.tracks[second]).toEqual(heard.tracks[second]);
    expect(heard.tracks[first].mute).toBe(false);
    expect(project.mixer).toBeUndefined();
    expect(silenceTracks(heard, [])).toBe(heard);
  });

  it("personal mixer never writes back into the Style document and never stores Solo", () => {
    const document = doc({ mixer: { masterGainDb: -9, tracks: {} } });
    const before = JSON.stringify(document);
    let project = createProject(choice(document), now);
    const trackId = document.style.tracks[0].id;
    project = { ...project, mixer: changeTrackMix(document, project, trackId, { gainDb: -3, mute: true }) };
    project = { ...project, mixer: changeMasterGain(document, project, -2) };
    expect(JSON.stringify(document)).toBe(before);
    const heard = effectiveMixer(document, project, new Set([trackId]));
    expect(heard.tracks[trackId]).toMatchObject({ gainDb: -3, mute: true, solo: true });
    expect(heard.masterGainDb).toBe(-2);
    expect(JSON.stringify(storedProject(project))).not.toMatch(/"solo":true/);
  });

  it("switching to another revision keeps the work; another Style with another meter resets the harmony", () => {
    const document = doc();
    const project = { ...createProject(choice(document), now), globalProgression: textToBars("D | A", document.meta.meter) };
    const next = switchStyle(project, choice(document, "style-pop", 4), now);
    expect(next.style.revision).toBe(4);
    expect(barsToText(next.globalProgression)).toBe("D | A");
    const waltz = doc({ meter: [3, 4], chords: "C | G" });
    const moved = switchStyle(project, choice(waltz, "style-waltz", 1), now);
    expect(moved.style.meter).toEqual({ numerator: 3, denominator: 4 });
    expect(barsToText(moved.globalProgression)).toBe("C | G");
  });

  it("R17D · Load Style on an open project keeps the Sections, chords and name (same meter)", () => {
    const document = doc();
    const base = createProject(choice(document), now, "My Song");
    const project = { ...base, globalProgression: textToBars("D | A", document.meta.meter), tempoBpm: 120 };
    const next = switchStyle(project, choice(doc(), "style-pop-2", 1), now);
    expect(next.sections.map(section => [section.type, section.bars ?? null, section.repeat])).toEqual(project.sections.map(section => [section.type, section.bars ?? null, section.repeat]));
    expect(barsToText(next.globalProgression)).toBe("D | A");
    expect(next.title).toBe("My Song");
    expect(next.style.styleId).toBe("style-pop-2");
  });

  it("R17D · reordering Sections changes the compiled order and the exported MIDI follows the Timeline", () => {
    const document = doc();
    const base = createProject(choice(document), now, "Order", "simple");
    expect(base.sections.length).toBeGreaterThanOrEqual(3);
    const reordered = { ...base, sections: [...base.sections.slice(1), base.sections[0]] };
    const midiOf = (project: StudioProject) => {
      const compiled = compileProject(document, project);
      const result = exportMidi({ score: compiled.score, mixer: effectiveMixer(document, project, new Set()), title: "Order" });
      return inspectMidi(result.bytes);
    };
    const first = midiOf(base);
    const second = midiOf(reordered);
    const markers = (info: ReturnType<typeof inspectMidi>) => info.texts.filter(item => item.type === 6).map(item => item.text);
    expect(markers(second)).not.toEqual(markers(first));
    expect(markers(second).length).toBe(markers(first).length);
  });
});

describe("R07 project storage on this device", () => {
  it("saves, lists, reopens and removes; Solo is never stored", () => {
    const storage = memoryStorage();
    const store = new DeviceProjectStore(storage);
    const document = doc();
    const project = createProject(choice(document), now, "Bài của em");
    store.save({ ...project, mixer: { masterGainDb: -1, tracks: { x: { gainDb: 0, pan: 0, mute: false, solo: true } } } });
    expect(store.list().map(item => item.title)).toEqual(["Bài của em"]);
    const reopened = store.load(project.id);
    expect(reopened.mixer?.tracks.x.solo).toBe(false);
    expect(reopened.globalProgression).toEqual(project.globalProgression);
    expect(reopened.style).toEqual(project.style);
    store.remove(project.id);
    expect(store.list()).toEqual([]);
    expect(() => store.load(project.id)).toThrow(/Không tìm thấy/);
  });

  it("a project file opens as a new project and bad files are refused", () => {
    const project = createProject(choice(), now, "Tệp");
    const copy = readProjectFile(projectFileText(project), "project-new", now);
    expect(copy.id).toBe("project-new");
    expect(copy.sections).toEqual(project.sections);
    expect(() => readProjectFile("{}", "x", now)).toThrow(/không phải tệp dự án/);
    expect(() => readProjectFile("not json", "x", now)).toThrow(/JSON/);
    expect(() => readProject({ ...project, tempoBpm: 9999 })).toThrow(/Tempo/);
  });
});

describe("R07 MIDI export of the accompaniment", () => {
  it("writes a type-1 file with tempo, meter, markers, chord names and one track per sounding Style track", () => {
    const document = doc({ chords: "C | G/B", tempo: 96 });
    const project = createProject(choice(document), now);
    const muted = document.style.tracks[1].id;
    const withMute = { ...project, mixer: changeTrackMix(document, project, muted, { mute: true }) };
    const compiled = compileProject(document, withMute);
    const result = exportMidi({ score: compiled.score, mixer: effectiveMixer(document, withMute, new Set()), title: "Bài thử" });
    const file = inspectMidi(result.bytes);
    expect(file.format).toBe(1);
    expect(file.division).toBe(PPQ);
    expect(file.bpm).toBe(96);
    expect(file.timeSignature).toEqual([4, 4]);
    expect(file.trackCount).toBe(document.style.tracks.length);
    expect(result.leftOut).toHaveLength(1);
    expect(file.texts.filter(text => text.type === 1).map(text => text.text).slice(0, 2)).toEqual(["C", "G/B"]);
    expect(Object.values(file.noteOns).reduce((sum, count) => sum + count, 0)).toBe(result.notes);
    expect(result.notes).toBeGreaterThan(0);
  });
});

describe("R07 metronome and count-in clicks", () => {
  it("counts quarters in 4/4 and 3/4, dotted quarters in 6/8, and follows the loop", () => {
    expect(pulseTicks({ numerator: 4, denominator: 4 }, PPQ)).toBe(PPQ);
    expect(pulseTicks({ numerator: 3, denominator: 4 }, PPQ)).toBe(PPQ);
    expect(pulseTicks({ numerator: 6, denominator: 8 }, PPQ / 2)).toBe(3 * PPQ / 2);
    const document = doc();
    const { score } = compileProject(document, createProject(choice(document), now));
    const bar = score.barTicks;
    const schedule = new PlaybackSchedule(score, bar / 2, { startTick: 0, endTick: bar });
    const clicks = clicksBetween(schedule, 0, bar * 1.5, PPQ, bar);
    expect(clicks.map(click => [click.elapsed / PPQ, click.accent])).toEqual([[0, false], [1, false], [2, true], [3, false], [4, false], [5, false]]);
  });
});

describe("R18C practice harmony and exact length", () => {
  const document = doc();
  const practice = createProject(choice(document), now, "Practice", "simple");

  it("partitions an eight-bar Global progression into each actual section", () => {
    const progression = textToBars("C | Dm | Em | F | G | Am | Bdim | C/E", document.meta.meter);
    const project = { ...practice, globalProgression: progression };
    const sections = inheritSectionChords(project, describeTimeline(document.style, project.sections));
    expect(sections.map(section => barsToText(section.progression))).toEqual(["C | Dm | Em", "F", "G | Am | Bdim", "C/E"]);
    expect(inheritSectionChords({ ...project, sections }, describeTimeline(document.style, sections))).toEqual(sections);
  });

  it("preserves actual sounding harmony, slash chords and holds across an Intro, wraps and repeats", () => {
    const global = { ...createProject(choice(document), now),
      globalProgression: textToBars("C/E, F@3 |  | G/B, Am@2", document.meta.meter),
      sections: [
        { id: "intro", type: "intro" as const, repeat: 1, progression: [] },
        { id: "main", type: "main-a" as const, bars: 2, repeat: 2, progression: [] },
        { id: "fill", type: "fill-a" as const, repeat: 1, progression: [] },
        { id: "b", type: "main-b" as const, bars: 3, repeat: 1, progression: [] },
      ] };
    const sections = inheritSectionChords(global, describeTimeline(document.style, global.sections));
    expect(sections[0].progression).toEqual([]);
    expect(barsToText(sections[2].progression)).toBe("F");
    const local = readProject(storedProject({ ...global, harmonyMode: "section", sections }));
    const before = compileProject(document, global).score;
    const after = compileProject(document, local).score;
    for (let at = 0; at < before.durationTicks; at += before.beatTicks) {
      const symbolAt = (score: typeof before) => score.chords.find(span => span.startTick <= at && at < span.endTick)?.chord.symbol;
      expect(symbolAt(after), `tick ${at}`).toBe(symbolAt(before));
    }
    expect(after.events).toEqual(before.events);
    const edited = { ...sections[2], progression: textToBars("Fmaj7", document.meta.meter) };
    const current = { ...global, sections: [sections[0], sections[1], edited, sections[3]] };
    expect(inheritSectionChords(current, describeTimeline(document.style, current.sections))[2]).toBe(edited);
  });

  it.each([4, 8, 12, 16])("keeps %i bars after add, delete, reorder or duplicate and compiles the same export duration", bars => {
    const progress = textToBars("C | F | C | C | F | F | C | C | G | F | C | G", document.meta.meter);
    const capabilities = sectionCapabilities(document.style);
    const adjust = (sections: StudioProject["sections"]) => fitLength(describeTimeline(document.style, sections), capabilities, bars);
    const start = adjust(practice.sections).sections!;
    const fill = { id: "another-fill", type: "fill-a" as const, repeat: 1, progression: [] };
    const main = { ...start[0], id: "duplicate-main" };
    for (const operation of [[fill, ...start], start.slice(1), [...start.slice(1), start[0]], [...start, main]]) {
      const result = adjust(operation);
      if (bars === 4 && operation.length === 5) {
        expect(result.error).toBeTruthy();
        continue;
      }
      const project = { ...practice, sections: result.sections!, globalProgression: progress };
      expect(project.sections.map(section => section.id)).toEqual(operation.map(section => section.id));
      const compiled = compileProject(document, project);
      expect(describeTimeline(document.style, project.sections).at(-1)?.endBar).toBe(bars);
      expect(compiled.score.durationTicks).toBe(bars * compiled.score.barTicks);
      expect(loopRange(compiled, practice.loop)?.endTick).toBe(compiled.score.durationTicks);
      const midi = exportMidi({ score: compiled.score, mixer: effectiveMixer(document, project, new Set()), title: "Blues", exactLength: true });
      expect(inspectMidi(midi.bytes).endTicks).toEqual(Array(midi.tracks).fill(compiled.score.durationTicks));
      expect(project.globalProgression).toBe(progress);
    }
  });

  it("finds an exact solution with unequal repeat counts and rejects impossible edits without touching chords", () => {
    const entries = practice.sections.filter(section => section.type.startsWith("main")).map((section, index) =>
      ({ ...section, repeat: index ? 3 : 2, progression: textToBars("C/E | Am", document.meta.meter) }));
    const fit = (bars: number) => fitLength(describeTimeline(document.style, entries), sectionCapabilities(document.style), bars);
    expect(fit(12).sections?.map(section => section.bars)).toEqual([3, 2]);
    expect(fit(4).error).toBeTruthy();
    expect(entries.map(section => barsToText(section.progression))).toEqual(["C/E | Am", "C/E | Am"]);
    expect(practiceSections(doc({ sections: { "main-a": "Main A" } }).style).sections?.[0].bars).toBe(8);
  });
});
