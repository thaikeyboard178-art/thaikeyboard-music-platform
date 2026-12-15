/** R18 · The person's Key Commands, kept on this device (a browser profile is one user) and shared by the menus, tooltips and the key handler. */
import { useSyncExternalStore } from "react";
import { formatCombo, keyMapOf, keysStorageKey, readOverrides, type CommandId, type KeyMap, type KeyOverrides } from "./keys";

let overrides: KeyOverrides = {};
try { overrides = readOverrides(globalThis.localStorage?.getItem(keysStorageKey)); } catch { /* none saved */ }
let map: KeyMap = keyMapOf(overrides);
const listeners = new Set<() => void>();

export const getKeyMap = (): KeyMap => map;
export const getOverrides = (): KeyOverrides => overrides;
export function saveOverrides(next: KeyOverrides): void {
  overrides = next;
  map = keyMapOf(next);
  try {
    if (Object.keys(next).length) globalThis.localStorage?.setItem(keysStorageKey, JSON.stringify(next));
    else globalThis.localStorage?.removeItem(keysStorageKey);
  } catch { /* the change lasts for this visit */ }
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useKeyMap = (): KeyMap => useSyncExternalStore(subscribe, getKeyMap, getKeyMap);

export const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform ?? "");
/** The key of a command as it is written in menus and tooltips ("" when the command has no key). */
export const keyLabel = (id: CommandId): string => formatCombo(map[id], isMac());
