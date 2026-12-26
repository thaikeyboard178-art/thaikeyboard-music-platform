/**
 * MT-05V2.R24B · What the editor shows about chord-dependent tracks: the short condition label, the "silent for this chord" icon and the octave-fold
 * bands. The facts come from `casm-info.ts` (the same rule the Engine applies); this file only draws them.
 */
import { createContext, useContext, type ReactElement } from "react";
import { VolumeX } from "lucide-react";
import type { StudioSectionType } from "../model";
import { rootName, type FoldZone, type TrackCasm } from "./casm-info";
import { useWords } from "./words";

export interface CasmUi {
  /** Chord the editor is looking at (the playing chord, else the first of the Section), as written. */
  readonly chordSymbol: string;
  readonly of: (trackId: string, type: StudioSectionType) => TrackCasm;
  readonly foldOf: (trackId: string, type: StudioSectionType) => readonly FoldZone[];
}
export const CasmContext = createContext<CasmUi | undefined>(undefined);
export const useCasm = (): CasmUi | undefined => useContext(CasmContext);

/** Tooltip of a silent track, in the Vietnamese the dictionary keys on. */
export function useSilentReason() {
  const w = useWords();
  return (info: TrackCasm, chord: string): string => {
    if (!info.restriction) return "";
    if (info.rootRefused) {
      const roots = info.restriction.roots.map(rootName).join(", ");
      return w("Track này không phát với hợp âm {chord}. Chỉ phát với hợp âm gốc: {list}", { chord, list: roots });
    }
    const list = info.examples.length > 5 ? [...info.examples.slice(0, 5), "…"].join(", ") : info.examples.join(", ");
    return w("Track này không phát với hợp âm {chord}. Chỉ phát với: {list}", { chord, list });
  };
}

/** The label and (when the current chord makes the track silent) the muted-speaker icon, at the head of a track. */
export function CasmBadge({ trackId, type, iconOnly }: { trackId: string; type: StudioSectionType; iconOnly?: boolean }): ReactElement | null {
  const casm = useCasm();
  const w = useWords();
  const reason = useSilentReason();
  if (!casm) return null;
  const info = casm.of(trackId, type);
  if (!info.words) return null;
  const label = w(info.words.label, info.words.labelParams);
  const all = w("Track này chỉ phát với hợp âm: {list}", { list: info.words.full });
  const silentText = info.silent ? reason(info, casm.chordSymbol) : "";
  return <span className={`vse-casm${info.silent ? " silent" : ""}`} data-testid="vse-casm" data-silent={info.silent ? "yes" : "no"}>
    {info.silent && <span className="vse-silent" data-testid="vse-silent" role="img" aria-label={silentText} data-tip={w("Track không phát")} data-tip-off={silentText}><VolumeX size={13} aria-hidden="true" /></span>}
    {!iconOnly && <span className="vse-casm-label" data-testid="vse-casm-label" data-tip={w("Hợp âm của track")} data-tip-off={all}>{label}</span>}
  </span>;
}
