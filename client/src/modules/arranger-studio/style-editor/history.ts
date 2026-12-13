/** MT-05V2.R16F · Undo / Redo for the Style being edited. The original Style is kept so "restore" and "unsaved changes" are exact. */
import { useCallback, useState } from "react";
import type { StudioStyle } from "../model";
import { sameStyle } from "./edit";

interface State { readonly base: StudioStyle | undefined; readonly present: StudioStyle | undefined; readonly past: readonly StudioStyle[]; readonly future: readonly StudioStyle[] }
const limit = 200;

export interface StyleHistory {
  /** The Style as edited now (the original while nothing was edited). */
  readonly style: StudioStyle | undefined;
  readonly dirty: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly commit: (next: StudioStyle) => void;
  readonly undo: () => StudioStyle | undefined;
  readonly redo: () => StudioStyle | undefined;
  /** Back to the stored Style; the undo stack is cleared (a restore is not an edit to undo). */
  readonly reset: () => void;
}

/** `base` is the stored Style. A different `base` (another Style or revision opened, or a save that reloaded) starts a fresh history. */
export function useStyleHistory(base: StudioStyle | undefined): StyleHistory {
  const [state, setState] = useState<State>({ base, present: base, past: [], future: [] });
  let current = state;
  if (state.base !== base) { current = { base, present: base, past: [], future: [] }; setState(current); }
  const commit = useCallback((next: StudioStyle) => setState(previous => previous.present === undefined || previous.present === next ? previous
    : { ...previous, present: next, past: [...previous.past, previous.present].slice(-limit), future: [] }), []);
  const undo = useCallback(() => {
    let result: StudioStyle | undefined;
    setState(previous => {
      if (!previous.past.length || previous.present === undefined) return previous;
      result = previous.past[previous.past.length - 1];
      return { ...previous, present: result, past: previous.past.slice(0, -1), future: [previous.present, ...previous.future] };
    });
    return result;
  }, []);
  const redo = useCallback(() => {
    let result: StudioStyle | undefined;
    setState(previous => {
      if (!previous.future.length || previous.present === undefined) return previous;
      result = previous.future[0];
      return { ...previous, present: result, past: [...previous.past, previous.present], future: previous.future.slice(1) };
    });
    return result;
  }, []);
  const reset = useCallback(() => setState(previous => ({ ...previous, present: previous.base, past: [], future: [] })), []);
  return { style: current.present, dirty: !!current.base && !!current.present && !sameStyle(current.base, current.present), canUndo: current.past.length > 0, canRedo: current.future.length > 0, commit, undo, redo, reset };
}
