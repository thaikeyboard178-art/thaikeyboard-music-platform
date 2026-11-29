import { useSyncExternalStore } from "react";
import { accountState, memberApi, refreshAccount } from "./account";
export type PracticeRecord = {
  id: string;
  module: string;
  mode: string;
  level: string | null;
  startedAt: number;
  completedAt: number;
  status: "completed" | "ended-early";
  total: number;
  answered: number | null;
  correct: number | null;
  skipped: number | null;
  score: number | null;
  scoringVersion: string;
  configuration: object;
  details: object;
};
type Pending = { owner: string; record: PracticeRecord };
const key = "thaikeyboard:member:unsent:v1";
function restore(): Pending[] {
  try {
    const rows = JSON.parse(sessionStorage.getItem(key) || "[]");
    return Array.isArray(rows)
      ? rows.filter(x => typeof x?.owner === "string" && x.record?.id)
      : [];
  } catch {
    return [];
  }
}
let queue = restore();
const running = new Set<string>();
const listeners = new Set<() => void>();
function changed() {
  try {
    sessionStorage.setItem(key, JSON.stringify(queue));
  } catch {
    /* Still available in memory for retry. */
  }
  listeners.forEach(fn => fn());
}
export async function capturePracticeOwner() {
  const cached = accountState();
  const auth =
    cached.status === "ready" || cached.user ? cached : await refreshAccount();
  return auth.user?.id ?? null;
}
async function send(item: Pending) {
  const id = JSON.stringify([item.owner, item.record.id]);
  if (running.has(id) || accountState().user?.id !== item.owner) return;
  running.add(id);
  try {
    await memberApi("/sessions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Member-Account": item.owner,
      },
      body: JSON.stringify(item.record),
    });
    queue = queue.filter(x => x !== item);
    window.dispatchEvent(new Event("member-session-saved"));
  } catch {
    /* Retain the original id and data for an explicit retry. */
  } finally {
    running.delete(id);
    changed();
  }
}
export async function savePractice(
  record: PracticeRecord,
  ownerAtStart = capturePracticeOwner()
) {
  const owner = await ownerAtStart;
  if (!owner) return;
  const item = queue.find(
    x => x.owner === owner && x.record.id === record.id
  ) || { owner, record };
  if (!queue.includes(item)) {
    queue = [...queue, item];
    changed();
  }
  await send(item);
}
export function retrySaves() {
  queue
    .filter(x => x.owner === accountState().user?.id)
    .forEach(x => void send(x));
}
export function useUnsent(owner: string | undefined) {
  return useSyncExternalStore(
    fn => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () =>
      queue.filter(
        x =>
          x.owner === owner &&
          !running.has(JSON.stringify([x.owner, x.record.id]))
      ).length
  );
}
