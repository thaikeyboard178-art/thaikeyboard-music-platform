/**
 * MT-05V2-R20B · Which audio takes the OTHER open Studio tabs of the same account are using right now.
 *
 * Every open tab writes the ids of the takes it holds (the project on screen, Undo/Redo, the clip clipboard) under its own key and
 * refreshes it while open. Before tidying, a tab adds the other tabs' ids to what it keeps, so it never deletes a take that another
 * tab recorded but has not saved yet. A tab that stopped refreshing (closed, crashed) stops protecting anything after `staleMs`;
 * the take grace period (take-storage.ts) still covers it.
 */
type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem"> & Partial<Pick<Storage, "key" | "length">>;

export const registryStaleMs = 10 * 60 * 1000;
export const registryRefreshMs = 60 * 1000;

export class LiveTakeRegistry {
  private readonly prefix: string;
  constructor(private readonly storage: KeyValue, namespace: string, private readonly tabId: string, private readonly clock: () => number = Date.now) {
    this.prefix = `thaikeyboard.arranger-studio.live-takes.${namespace}.`;
  }

  publish(ids: Iterable<string>) {
    try { this.storage.setItem(this.prefix + this.tabId, JSON.stringify({ at: this.clock(), ids: [...new Set(ids)] })); }
    catch { /* storage full: the grace period still protects fresh takes */ }
  }

  clear() {
    try { this.storage.removeItem(this.prefix + this.tabId); } catch { /* nothing to do */ }
  }

  /** Ids held by the other live tabs of this account. */
  othersInUse(): Set<string> {
    const out = new Set<string>();
    const { storage } = this;
    if (typeof storage.key !== "function" || typeof storage.length !== "number") return out;
    const now = this.clock();
    for (let at = 0; at < storage.length; at++) {
      const key = storage.key(at);
      if (!key?.startsWith(this.prefix) || key === this.prefix + this.tabId) continue;
      try {
        const entry = JSON.parse(storage.getItem(key) ?? "null") as { at?: unknown; ids?: unknown } | null;
        if (typeof entry?.at !== "number" || now - entry.at > registryStaleMs || !Array.isArray(entry.ids)) continue;
        for (const id of entry.ids) if (typeof id === "string") out.add(id);
      } catch { /* a damaged entry protects nothing */ }
    }
    return out;
  }
}
