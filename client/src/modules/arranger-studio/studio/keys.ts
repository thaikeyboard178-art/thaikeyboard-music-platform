/**
 * R18 · Key Commands of the Arranger Studio: one table of commands, their default keys, and the pure rules that turn a key press into a
 * command. The Studio decides which commands really exist (`available`); a key that has no working feature behind it does nothing.
 *
 * R19 editing commands are dispatched by selection and editor focus.
 */

export const commandIds = ["selectTool","rangeTool","splitTool","glueTool","eraseTool","drawTool","quantize","undo","redo","redoAlt","play", "pause", "stop", "home", "record", "loop", "metronome", "mute", "solo", "save", "copy", "cut", "paste", "duplicate", "delete", "snap", "zoomIn", "zoomOut", "mixer"] as const;
export type CommandId = (typeof commandIds)[number];

export interface CommandInfo {
  readonly id: CommandId;
  /** English name shown in the Key Commands list (translated by the dictionary). */
  readonly label: string;
  readonly group: "Transport" | "Tracks" | "Edit" | "Project" | "View";
  readonly defaultKey: string;
  /** A held key repeats; only these may fire again while held. */
  readonly repeat?: boolean;
}

/** A combo is written `Ctrl+Shift+Z`: `Ctrl` means Control on Windows and Linux and Command on a Mac. Keys: one letter or digit, or a name. */
export const commands: readonly CommandInfo[] = [
  { id: "selectTool", label: "Select clips", group: "Edit", defaultKey: "1" },
  { id: "rangeTool", label: "Range selection", group: "Edit", defaultKey: "2" },
  { id: "splitTool", label: "Split clip", group: "Edit", defaultKey: "3" },
  { id: "glueTool", label: "Glue clips", group: "Edit", defaultKey: "4" },
  { id: "eraseTool", label: "Erase clip", group: "Edit", defaultKey: "5" },
  { id: "drawTool", label: "Draw MIDI clip", group: "Edit", defaultKey: "8" },
  { id: "quantize", label: "Quantize notes", group: "Edit", defaultKey: "Q" },
  { id: "undo", label: "Undo", group: "Edit", defaultKey: "Ctrl+Z" },
  { id: "redo", label: "Redo", group: "Edit", defaultKey: "Ctrl+Shift+Z" },
  { id: "redoAlt", label: "Redo (alternate)", group: "Edit", defaultKey: "Ctrl+Y" },
  { id: "play", label: "Play / Stop", group: "Transport", defaultKey: "Space" },
  // R20J (owner 18/12): their own keys. Shift+Space pauses / resumes where it stopped; Shift+Home stops and returns to the start. Shift+Home: Home already means "go to start",
  // the browser keeps no use for it, no Studio command or typing key shares it, and it is easy to find next to Home.
  { id: "pause", label: "Pause / Resume", group: "Transport", defaultKey: "Shift+Space" },
  { id: "stop", label: "Stop and Return to Start", group: "Transport", defaultKey: "Shift+Home" },
  { id: "home", label: "Return to Start", group: "Transport", defaultKey: "Home" },
  { id: "record", label: "Record", group: "Transport", defaultKey: "R" },
  { id: "loop", label: "Loop", group: "Transport", defaultKey: "L" },
  { id: "metronome", label: "Metronome", group: "Transport", defaultKey: "C" },
  { id: "mute", label: "Mute selected track", group: "Tracks", defaultKey: "M" },
  { id: "solo", label: "Solo selected track", group: "Tracks", defaultKey: "S" },
  { id: "save", label: "Save Project", group: "Project", defaultKey: "Ctrl+S" },
  { id: "copy", label: "Copy", group: "Edit", defaultKey: "Ctrl+C" },
  { id: "cut", label: "Cut", group: "Edit", defaultKey: "Ctrl+X" },
  { id: "paste", label: "Paste", group: "Edit", defaultKey: "Ctrl+V" },
  { id: "duplicate", label: "Duplicate", group: "Edit", defaultKey: "Ctrl+D" },
  { id: "delete", label: "Delete selection", group: "Edit", defaultKey: "Delete" },
  { id: "snap", label: "Snap to Grid", group: "View", defaultKey: "G" },
  { id: "zoomIn", label: "Zoom In", group: "View", defaultKey: "Plus" },
  { id: "zoomOut", label: "Zoom Out", group: "View", defaultKey: "Minus" },
  // Cubase opens the Mixer with F3, but browsers keep F3 for "find next", so a page cannot use it: X (as in miXer) is the default.
  { id: "mixer", label: "Show / Hide Mixer", group: "View", defaultKey: "X" },
];

export type KeyMap = Readonly<Record<CommandId, string>>;
/** What the person changed: a combo, or "" for "no key". A command that is not here keeps its default. */
export type KeyOverrides = Readonly<Partial<Record<CommandId, string>>>;

export const defaultKeys: KeyMap = Object.fromEntries(commands.map(command => [command.id, command.defaultKey])) as KeyMap;

export function keyMapOf(overrides: KeyOverrides): KeyMap {
  const map = {...defaultKeys,...overrides};
  // A saved R18 shortcut takes precedence over a newly introduced default.
  for (const id of commandIds.filter(k=>k.endsWith("Tool")||k==="quantize")) {
    if (!(id in overrides) && Object.values(overrides).includes(map[id])) map[id] = "";
  }
  return map;
}

// ---- combos --------------------------------------------------------------------------------------------------------------------

export interface KeyLike {
  readonly key: string;
  readonly code?: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly isComposing?: boolean;
  readonly keyCode?: number;
  readonly repeat?: boolean;
}

const names: Readonly<Record<string, string>> = {
  " ": "Space", Spacebar: "Space", Escape: "Esc", Delete: "Delete", Backspace: "Backspace", Home: "Home", End: "End", Enter: "Enter", Tab: "Tab",
  ArrowLeft: "Left", ArrowRight: "Right", ArrowUp: "Up", ArrowDown: "Down", PageUp: "PageUp", PageDown: "PageDown",
  "+": "Plus", "=": "Plus", "-": "Minus", "_": "Minus",
};
const modifierKeys = new Set(["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock", "Dead", "Process", "Unidentified"]);

/** The combo of a key press, or undefined for a press of a modifier alone. Shift is kept only when the key is not a character that Shift makes. */
export function comboOf(event: KeyLike): string | undefined {
  if (modifierKeys.has(event.key)) return undefined;
  let key = names[event.key] ?? (event.key.length === 1 ? event.key.toUpperCase() : event.key);
  if (/^F\d{1,2}$/.test(event.key)) key = event.key;
  const plusOrMinus = key === "Plus" || key === "Minus";
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push("Ctrl");
  if (event.altKey) parts.push("Alt");
  // "+" needs Shift on most keyboards, so Shift does not count for Plus/Minus.
  if (event.shiftKey && !plusOrMinus) parts.push("Shift");
  parts.push(key);
  return parts.join("+");
}

export const comboParts = (combo: string) => combo.split("+").filter(Boolean);

/** Combos the browser or the system keeps for itself. They are refused so that a binding never fights with the browser. */
const reserved = new Set(["Ctrl+W", "Ctrl+T", "Ctrl+N", "Ctrl+Q", "Ctrl+Shift+T", "Ctrl+Shift+N", "Ctrl+Tab", "Ctrl+L", "Ctrl+R", "Ctrl+P", "Ctrl+F", "Ctrl+A", "Ctrl+Z", "Ctrl+Shift+Z", "Ctrl+Y",
  "Alt+F4", "Alt+Left", "Alt+Right", "F1", "F3", "F5", "F6", "F7", "F10", "F11", "F12", "Esc", "Tab", "Enter", "Backspace"]);
export const isReserved = (combo: string) => reserved.has(combo);

/** "Ctrl+Shift+S" for the keyboard, "⌘⇧S" on a Mac. */
export function formatCombo(combo: string, mac = false): string {
  if (!combo) return "";
  const parts = comboParts(combo).map(part => part === "Plus" ? "+" : part === "Minus" ? "−" : part);
  if (!mac) return parts.join("+");
  return parts.map(part => part === "Ctrl" ? "⌘" : part === "Alt" ? "⌥" : part === "Shift" ? "⇧" : part).join("");
}

// ---- rules ---------------------------------------------------------------------------------------------------------------------

/** Where typing happens: text boxes, text areas, selects, editable content. Keys must never be taken from there. */
export function isTypingTarget(target: unknown): boolean {
  const element = target as { tagName?: string; isContentEditable?: boolean; type?: string; closest?: (selector: string) => unknown } | null;
  if (!element || typeof element !== "object") return false;
  if (element.isContentEditable) return true;
  const tag = element.tagName?.toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") return !["checkbox", "radio", "button", "range", "submit", "reset"].includes((element.type ?? "text").toLowerCase());
  return false;
}

/**
 * R20J (owner 18/12): Space is ALWAYS a transport key, whichever button has the focus. Only a box where text is typed takes it
 * (text, search, email, password… inputs, text areas, editable content). Number boxes (Tempo, Transpose), sliders, selects and buttons do not.
 */
export function isTextTarget(target: unknown): boolean {
  const element = target as { tagName?: string; isContentEditable?: boolean; type?: string } | null;
  if (!element || typeof element !== "object") return false;
  if (element.isContentEditable) return true;
  const tag = element.tagName?.toUpperCase();
  if (tag === "TEXTAREA") return true;
  if (tag === "INPUT") return !["checkbox", "radio", "button", "range", "submit", "reset", "number", "color", "file"].includes((element.type ?? "text").toLowerCase());
  return false;
}

/** Edit ▸ Preferences ▸ Space key: (a) stop and return to the start (the old behaviour, default); (b) pause where it is, then resume from there. */
export type SpaceMode = "stop" | "pause";
export const spaceModeStorageKey = "thaikeyboard.arranger-studio.space-mode.v1";
export const readSpaceMode = (raw: string | null | undefined): SpaceMode => (raw === "pause" ? "pause" : "stop");
/** What the Space key does for a given player phase. */
export function spaceAction(mode: SpaceMode, phase: "stopped" | "loading" | "playing" | "paused"): "play" | "stop" | "pause" {
  if (phase === "playing" || phase === "loading") return mode === "pause" ? "pause" : "stop";
  return "play";
}
/** What Shift+Space (Pause / Resume) does: pause while playing, play (resume from the pause point) otherwise. */
export const pauseAction = (phase: "stopped" | "loading" | "playing" | "paused"): "play" | "pause" => (phase === "playing" || phase === "loading" ? "pause" : "play");

/** A press while an input method (IME) is composing text, or an auto-repeat that is not allowed. */
export const isComposing = (event: KeyLike) => event.isComposing === true || event.keyCode === 229;

/** The commands whose key is this combo (more than one means a conflict). */
export const commandsFor = (map: KeyMap, combo: string): CommandId[] => commandIds.filter(id => map[id] === combo);

/** Pairs of commands that share a key. */
export function conflictsOf(map: KeyMap): ReadonlyArray<readonly [CommandId, CommandId, string]> {
  const seen = new Map<string, CommandId>();
  const found: Array<readonly [CommandId, CommandId, string]> = [];
  for (const id of commandIds) {
    const combo = map[id];
    if (!combo) continue;
    const other = seen.get(combo);
    if (other) found.push([other, id, combo]); else seen.set(combo, id);
  }
  return found;
}

export type AssignResult = { readonly ok: true; readonly overrides: KeyOverrides } | { readonly ok: false; readonly reason: "reserved" | "conflict"; readonly with?: CommandId };

/** Gives `id` the key `combo`. Refused when the browser keeps that key, or when another command already uses it. */
export function assign(overrides: KeyOverrides, id: CommandId, combo: string): AssignResult {
  if (combo && isReserved(combo) && combo!==defaultKeys[id]) return { ok: false, reason: "reserved" };
  const map = keyMapOf(overrides);
  const other = combo ? commandsFor(map, combo).find(item => item !== id) : undefined;
  if (other) return { ok: false, reason: "conflict", with: other };
  return { ok: true, overrides: tidy({ ...overrides, [id]: combo }) };
}

/** Moves the key from the command that holds it to `id` (the other command is left with no key). */
export function steal(overrides: KeyOverrides, id: CommandId, combo: string): KeyOverrides {
  const map = keyMapOf(overrides);
  const next: Record<string, string> = { ...overrides };
  for (const other of commandsFor(map, combo)) if (other !== id) next[other] = "";
  next[id] = combo;
  return tidy(next);
}

export const resetOne = (overrides: KeyOverrides, id: CommandId): KeyOverrides => { const { [id]: _gone, ...rest } = overrides; return rest; };

/** Drops overrides equal to the default so that saved data holds only real changes. */
function tidy(overrides: Record<string, string | undefined>): KeyOverrides {
  const clean: Record<string, string> = {};
  for (const id of commandIds) {
    const value = overrides[id];
    if (value !== undefined && value !== defaultKeys[id]) clean[id] = value;
  }
  return clean as KeyOverrides;
}

/** Which command a key press runs; undefined when nothing should happen. `available` lists the commands that have a working feature now. */
export function commandForEvent(event: KeyLike, map: KeyMap, available: ReadonlySet<CommandId>, context: { readonly typing: boolean; readonly dialogOpen: boolean }): CommandId | undefined {
  if (context.typing || context.dialogOpen || isComposing(event)) return undefined;
  const combo = comboOf(event);
  if (!combo) return undefined;
  const id = commandsFor(map, combo).find(item => available.has(item));
  if (!id) return undefined;
  if (event.repeat && !commands.find(command => command.id === id)?.repeat) return undefined;
  return id;
}

// ---- storage -------------------------------------------------------------------------------------------------------------------

export const keysStorageKey = "thaikeyboard.arranger-studio.keys.v1";

export function readOverrides(raw: string | null | undefined): KeyOverrides {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const clean: Record<string, string> = {};
    for (const id of commandIds) {
      const combo = (value as Record<string, unknown>)[id];
      if (typeof combo === "string" && combo.length <= 40 && (combo === "" || combo===defaultKeys[id] || !isReserved(combo))) clean[id] = combo;
    }
    return tidy(clean);
  } catch { return {}; }
}
