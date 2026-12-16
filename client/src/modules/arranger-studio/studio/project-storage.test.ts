import { describe, expect, it } from "vitest";
import { projectFormat, readProject, storedProject, type StudioProject } from "./project";
import { projectFileText, projectFileWithAssets, readProjectFile, readProjectFileWithAssets } from "./project-storage";
import type { TakeStore } from "./take-storage";

const v1 = {
  format: projectFormat, schemaVersion: 1, id: "p1", title: "Old", createdAt: "2026-12-11T00:00:00.000Z", updatedAt: "2026-12-11T00:00:00.000Z",
  style: { styleId: "s", revision: 1, name: "Pop", categoryName: "Pop", meter: { numerator: 4, denominator: 4 } },
  tempoBpm: 100, transposeSemitones: 2, harmonyMode: "global", globalProgression: [{ chords: [{ symbol: "C", position: 1 }, { symbol: "G", position: 3 }] }],
  sections: [{ id: "main-a", type: "main-a", bars: 4, repeat: 1, progression: [] }], loop: { mode: "off" }, metronome: false, countInBars: 0,
};

function memoryTakes(): TakeStore & { size(): number } {
  const map = new Map<string, { samples: Float32Array; sampleRate: number }>();
  return {
    async put(id, samples, sampleRate) { map.set(id, { samples, sampleRate }); },
    async get(id) { return map.get(id); },
    async remove(id) { map.delete(id); },
    async keys() { return [...map.keys()]; },
    size: () => map.size,
  };
}

function withAudio(): StudioProject {
  const base = readProject(JSON.parse(JSON.stringify(v1)));
  return {
    ...base,
    recTracks: [{ id: "t-a", kind: "audio", name: "Guitar", color: "#e05d5d", mix: { gainDb: -2, pan: -0.3, mute: false }, solo: false, inputLabel: "Mic" } as never],
    clips: [{ kind: "audio", id: "c-a", trackId: "t-a", name: "Take 1", startTick: 480.5, assetId: "asset-1", tempoBpm: 100, sampleRate: 8000, frames: 4, compensationMs: 0 }],
  } as StudioProject;
}

describe("project file with audio (R18)", () => {
  it("opens an older version 1 file without losing chords, tempo or transpose", () => {
    const project = readProjectFile(JSON.stringify(v1), "new-id", "2026-12-15T00:00:00.000Z");
    expect(project.schemaVersion).toBe(2);
    expect(project.tempoBpm).toBe(100);
    expect(project.transposeSemitones).toBe(2);
    expect(project.globalProgression).toEqual(readProject(JSON.parse(JSON.stringify(v1))).globalProgression);
    expect(project.recTracks).toEqual([]);
  });

  it("carries the audio samples inside the project file and puts them back on another device", async () => {
    const project = withAudio();
    const here = memoryTakes();
    const samples = new Float32Array([0, 0.5, -0.5, 1]);
    await here.put("asset-1", samples, 8000);
    const out = await projectFileWithAssets(project, here);
    expect(out.missing).toEqual([]);
    expect(out.assets).toBe(1);
    const there = memoryTakes();
    const back = await readProjectFileWithAssets(out.text, "other-id", "2026-12-15T00:00:00.000Z", there);
    expect(back.missing).toEqual([]);
    expect(back.project.clips).toEqual(project.clips);
    const normal = readProject(JSON.parse(JSON.stringify(storedProject(project))));
    expect(back.project.recTracks).toEqual(normal.recTracks);
    const kept = await there.get("asset-1");
    expect(kept?.sampleRate).toBe(8000);
    expect([...kept!.samples].map(value => Math.round(value * 100) / 100)).toEqual([0, 0.5, -0.5, 1]);
  });

  it("says which audio is missing instead of skipping it silently", async () => {
    const out = await projectFileWithAssets(withAudio(), memoryTakes());
    expect(out.missing).toEqual(["asset-1"]);
    const back = await readProjectFileWithAssets(out.text, "x", "2026-12-15T00:00:00.000Z", memoryTakes());
    expect(back.missing).toEqual(["asset-1"]);
    expect(back.project.clips).toHaveLength(1);
  });

  it("the plain project file stores only a pointer, never samples", () => {
    const text = projectFileText(withAudio());
    expect(text).toContain("asset-1");
    expect(text).not.toContain("pcm16");
    expect(storedProject(withAudio()).clips).toHaveLength(1);
  });
});

it("round-trips two edits pointing into a single untouched take",async()=>{
 const base=withAudio(),original=base.clips[0]
 if(original.kind!=="audio")throw Error()
 const clips=[{...original,sourceFrames:4,offsetFrames:1,frames:2,gainDb:-2,fadeIn:{at:1,length:1}},{...original,id:"c-b",muted:true}]
 const store=memoryTakes()
 await store.put(original.assetId,new Float32Array([0,.25,.5,.75]),8000)
 const file=await projectFileWithAssets({...base,clips},store)
 expect(file.assets).toBe(1)
 const copy=memoryTakes()
 const loaded=await readProjectFileWithAssets(file.text,"new","2026-12-15T00:00:00.000Z",copy)
 expect(loaded.project.clips).toEqual(clips)
 expect((await copy.get(original.assetId))?.samples.length).toBe(4)
 const again=await readProjectFileWithAssets(file.text,"other","2026-12-15T00:00:00.000Z",copy)
 expect(copy.size()).toBe(2)
 const ids=again.project.clips.flatMap(c=>c.kind==="audio"?[c.assetId]:[])
 expect(new Set(ids).size).toBe(1)
 expect(ids[0]).not.toBe("asset-1")
})
