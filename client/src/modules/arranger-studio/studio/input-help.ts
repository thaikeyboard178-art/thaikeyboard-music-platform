/**
 * R20D · Why a recording input does not work, in words the student can act on.
 *
 * One pure function turns the state of the Web MIDI / microphone hooks into one problem (or none). The Studio shows it on the armed
 * track itself, not only in a tooltip. Every sentence is passed through `say` (the Studio's t()), so each has both languages.
 */
export type InputKind = "midi" | "audio";
export type InputStatus = "unsupported" | "idle" | "asking" | "ready" | "denied";

export interface InputSituation {
  readonly kind: InputKind;
  readonly status: InputStatus;
  /** MIDI: connected keyboards. Audio: microphones listed after access was given. */
  readonly devices: number;
  /** Name of the browser error when access failed (NotAllowedError, NotFoundError, NotReadableError, SecurityError…). */
  readonly errorName?: string;
  /** The page runs inside a frame, and the frame does not allow this device (or the browser cannot tell). */
  readonly blockedByFrame?: boolean;
}

export type ProblemCode = "midi-unsupported" | "midi-no-device" | "midi-denied" | "audio-unsupported" | "audio-no-mic" | "audio-busy" | "audio-denied" | "frame";
export interface InputProblem {
  readonly code: ProblemCode;
  readonly message: string;
  /** A "Try again" button makes sense (plug in, then ask again). */
  readonly retry: boolean;
  /** An "Open in a new tab" link makes sense. */
  readonly newTab: boolean;
}

export type Say = (text: string) => string;
const plain: Say = text => text;

/** The one problem to show for this input, or undefined when it works or the browser is still asking. */
export function inputProblem(situation: InputSituation, say: Say = plain): InputProblem | undefined {
  const { kind, status } = situation;
  if (status === "ready") {
    if (kind === "midi" && situation.devices === 0) return { code: "midi-no-device", message: say("No MIDI keyboard found. Plug it in by USB, then press Try again."), retry: true, newTab: false };
    return undefined;
  }
  if (status === "idle" || status === "asking") return undefined;
  if (status === "unsupported") {
    return kind === "midi"
      ? { code: "midi-unsupported", message: say("This browser does not support MIDI keyboards. Use Chrome or Edge on a computer."), retry: false, newTab: false }
      : { code: "audio-unsupported", message: say("This browser cannot record from a microphone. Use Chrome or Edge on a computer."), retry: false, newTab: false };
  }
  // status === "denied": access failed. A blocking frame is the first thing to rule out.
  if (situation.blockedByFrame) return { code: "frame", message: say("This page runs inside a frame that does not allow devices. Open the page directly in a new tab."), retry: false, newTab: true };
  if (kind === "audio" && (situation.errorName === "NotFoundError" || situation.errorName === "OverconstrainedError")) {
    return { code: "audio-no-mic", message: say("No microphone found. Plug in a microphone or audio interface, then press Try again."), retry: true, newTab: false };
  }
  if (kind === "audio" && (situation.errorName === "NotReadableError" || situation.errorName === "AbortError")) {
    return { code: "audio-busy", message: say("The microphone is busy in another app. Close that app, then press Try again."), retry: true, newTab: false };
  }
  return kind === "midi"
    ? { code: "midi-denied", message: say("MIDI access is blocked. Click the lock icon in the address bar, set MIDI to Allow, then reload the page."), retry: false, newTab: false }
    : { code: "audio-denied", message: say("Microphone access is blocked. Click the lock icon in the address bar, set Microphone to Allow, then reload the page."), retry: false, newTab: false };
}

/** True when the page is in a frame that the browser does not allow to use this device (or when it cannot be told: a frame is suspect). */
export function frameBlocks(kind: InputKind, win: { self: unknown; top: unknown; document?: unknown } | undefined = typeof window === "undefined" ? undefined : window): boolean {
  if (!win) return false;
  let framed = false;
  try { framed = win.self !== win.top; } catch { framed = true; }
  if (!framed) return false;
  const doc = win.document as { permissionsPolicy?: { allowsFeature?: (name: string) => boolean }; featurePolicy?: { allowsFeature?: (name: string) => boolean } } | undefined;
  const policy = doc?.permissionsPolicy ?? doc?.featurePolicy;
  if (!policy?.allowsFeature) return true;
  try { return !policy.allowsFeature(kind === "midi" ? "midi" : "microphone"); } catch { return true; }
}
