/**
 * MT-05V2-R20B · Data safety of the projects and audio takes kept on this device.
 * Each case reproduces a finding of the R20 User & Admin audit (or Claude's code review) at function level.
 */
import { describe, expect, it } from "vitest";
import { projectFormat, readProject, type StudioProject } from "./project";
import { DeviceProjectStore, localNamespace, projectStorageKeys } from "./project-storage";
import { collectTakes, MemoryTakeStore, takeDatabaseName } from "./take-storage";
import { LiveTakeRegistry } from "./take-registry";

/** localStorage with a quota you can trip on a chosen key, and key()/length like the real thing. */
class FakeStorage {
  readonly map = new Map<string, string>();
  failOn?: (key: string) => boolean;
  get length() { return this.map.size; }
  key(index: number) { return [...this.map.keys()][index] ?? null; }
  getItem(key: string) { return this.map.has(key) ? this.map.get(key)! : null; }
  setItem(key: string, value: string) {
    if (this.failOn?.(key)) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    this.map.set(key, String(value));
  }
  removeItem(key: string) { this.map.delete(key); }
}

const base = {
  format: projectFormat, schemaVersion: 1, createdAt: "2026-12-11T00:00:00.000Z", updatedAt: "2026-12-11T00:00:00.000Z",
  style: { styleId: "s", revision: 1, name: "Pop", categoryName: "Pop", meter: { numerator: 4, denominator: 4 } },
  tempoBpm: 100, transposeSemitones: 0, harmonyMode: "global", globalProgression: [{ chords: [{ symbol: "C", position: 1 }] }],
  sections: [{ id: "main-a", type: "main-a", bars: 4, repeat: 1, progression: [] }], loop: { mode: "off" }, metronome: false, countInBars: 0,
};
function project(id: string, title: string, asset?: string): StudioProject {
  const plain = readProject(JSON.parse(JSON.stringify({ ...base, id, title })));
  if (!asset) return plain;
  return {
    ...plain,
    recTracks: [{ id: "t-a", kind: "audio", name: "Mic", color: "#e05d5d", mix: { gainDb: 0, pan: 0, mute: false }, solo: false, inputLabel: "Mic" } as never],
    clips: [{ kind: "audio", id: `c-${id}`, trackId: "t-a", name: "Take", startTick: 0, assetId: asset, tempoBpm: 100, sampleRate: 8000, frames: 4, compensationMs: 0 }],
  } as StudioProject;
}

describe("R20B · 03 saving a project", () => {
  it("does not leave changed content behind when the list cannot be written (the error tells the truth)", () => {
    const storage = new FakeStorage();
    const store = new DeviceProjectStore(storage);
    store.save(project("p1", "Old"));
    const keys = projectStorageKeys();
    storage.failOn = key => key === keys.index;
    expect(() => store.save(project("p1", "Changed"))).toThrow(/CHƯA được lưu/);
    storage.failOn = undefined;
    expect(store.load("p1").title).toBe("Old");
    expect(store.list().map(item => item.title)).toEqual(["Old"]);
  });

  it("a new project that could not be listed is not left half-saved", () => {
    const storage = new FakeStorage();
    const store = new DeviceProjectStore(storage);
    storage.failOn = key => key === projectStorageKeys().index;
    expect(() => store.save(project("p2", "New"))).toThrow(/CHƯA được lưu/);
    storage.failOn = undefined;
    expect(store.list()).toEqual([]);
    expect(storage.getItem(projectStorageKeys().project("p2"))).toBeNull();
  });

  it("a corrupt list is rebuilt from the projects really on the device, never overwritten down to one", () => {
    const storage = new FakeStorage();
    const store = new DeviceProjectStore(storage);
    store.save(project("a", "A"));
    store.save(project("b", "B"));
    storage.setItem(projectStorageKeys().index, "{not json");
    expect(store.list().map(item => item.id).sort()).toEqual(["a", "b"]);
    store.save(project("c", "C"));
    expect(store.list().map(item => item.id).sort()).toEqual(["a", "b", "c"]);
    expect(JSON.parse(storage.getItem(projectStorageKeys().index)!).map((item: { id: string }) => item.id).sort()).toEqual(["a", "b", "c"]);
  });

  it("a project saved by another tab is listed even when this tab rewrote the list without it", () => {
    const storage = new FakeStorage();
    const tabA = new DeviceProjectStore(storage), tabB = new DeviceProjectStore(storage);
    tabA.save(project("a", "A"));
    // Tab B saves from a stale list: the real race, replayed deterministically.
    storage.setItem(projectStorageKeys().index, JSON.stringify([]));
    tabB.save(project("b", "B"));
    expect(tabA.list().map(item => item.id).sort()).toEqual(["a", "b"]);
  });

  it("reports which saved projects cannot be read, so their audio is never treated as unused", () => {
    const storage = new FakeStorage();
    const store = new DeviceProjectStore(storage);
    store.save(project("a", "A", "asset-a"));
    store.save(project("b", "B", "asset-b"));
    storage.setItem(projectStorageKeys().project("b"), "{broken");
    const refs = store.referencedAssets();
    expect(refs.complete).toBe(false);
    expect([...refs.ids]).toEqual(["asset-a"]);
  });
});

describe("R20B · 04 one shared classroom computer", () => {
  it("keeps each account's projects apart and leaves the older unowned projects where they were", () => {
    const storage = new FakeStorage();
    const legacy = new DeviceProjectStore(storage);
    legacy.save(project("old", "Before accounts"));
    const lan = new DeviceProjectStore(storage, localNamespace("acct-lan"));
    const mai = new DeviceProjectStore(storage, localNamespace("acct-mai"));
    lan.save(project("l1", "Lan's song"));
    mai.save(project("m1", "Mai's song"));
    expect(lan.list().map(item => item.title)).toEqual(["Lan's song"]);
    expect(mai.list().map(item => item.title)).toEqual(["Mai's song"]);
    expect(legacy.list().map(item => item.title)).toEqual(["Before accounts"]);
    expect(() => mai.load("l1")).toThrow();
  });

  it("the namespace is stable, distinct per account and does not spell out the account", () => {
    expect(localNamespace("acct-lan")).toBe(localNamespace("acct-lan"));
    expect(localNamespace("acct-lan")).not.toBe(localNamespace("acct-mai"));
    expect(localNamespace("lan@example.com")).toMatch(/^[0-9a-f]{16}$/);
    expect(projectStorageKeys(localNamespace("x")).index).not.toBe(projectStorageKeys().index);
    expect(takeDatabaseName(localNamespace("x"))).not.toBe(takeDatabaseName());
    expect(takeDatabaseName()).toBe("thaikeyboard-arranger-takes");
  });
});

describe("R20B · 01 tidying audio takes", () => {
  const day = 24 * 60 * 60 * 1000;

  it("never deletes a take younger than the grace period, even when nothing refers to it yet", async () => {
    let clock = 0;
    const store = new MemoryTakeStore(() => clock);
    await store.put("fresh", new Float32Array(4), 8000);
    clock = day - 1;
    expect(await collectTakes(store, [], [], { now: clock, graceMs: day })).toEqual([]);
    clock = day + 1;
    expect(await collectTakes(store, [], [], { now: clock, graceMs: day })).toEqual(["fresh"]);
  });

  it("the two-tab case from the audit: tab B's tidy keeps tab A's unsaved take because tab A registered it", async () => {
    const storage = new FakeStorage();
    let clock = 10 * day;
    const takes = new MemoryTakeStore(() => 0); // old enough that only the registry protects it
    await takes.put("asset-1", new Float32Array(4), 8000);
    const tabA = new LiveTakeRegistry(storage, "ns", "tab-a", () => clock);
    const tabB = new LiveTakeRegistry(storage, "ns", "tab-b", () => clock);
    tabA.publish(["asset-1"]);
    const removed = await collectTakes(takes, [...tabB.othersInUse()], [], { now: clock, graceMs: day });
    expect(removed).toEqual([]);
    expect(await takes.get("asset-1")).toBeDefined();
    // A tab that has gone silent for longer than the stale limit no longer protects anything.
    clock += 60 * 60 * 1000;
    expect([...tabB.othersInUse()]).toEqual([]);
    tabA.publish(["asset-1"]);
    tabA.clear();
    expect([...tabB.othersInUse()]).toEqual([]);
  });

  it("registries of different accounts do not see each other", () => {
    const storage = new FakeStorage();
    new LiveTakeRegistry(storage, "ns-lan", "t1", () => 0).publish(["x"]);
    expect([...new LiveTakeRegistry(storage, "ns-mai", "t2", () => 0).othersInUse()]).toEqual([]);
  });
});
