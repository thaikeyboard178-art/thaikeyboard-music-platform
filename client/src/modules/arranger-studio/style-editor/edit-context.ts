/** MT-05V2.R16F · What the Piano Roll and Pattern views need from the editor to edit: selection, tool, grid and the few things they may ask for. */
import type { StudioStyle } from "../model";
import type { EditValidation } from "./validate";
import type { EventPatch } from "./edit";

export interface EditCtx {
  /** Indexes of the selected events in the section being shown. */
  readonly selected: ReadonlySet<number>;
  readonly tool: "select" | "draw";
  /** Snap / step size in ticks; 0 = off. */
  readonly gridTicks: number;
  readonly defaultVelocity: number;
  /** Drum sounds added to a track's lanes before they have a hit. */
  readonly extraLanes: Readonly<Record<string, readonly string[]>>;
  select(indexes: readonly number[], mode: "replace" | "toggle", cursorTick?: number): void;
  patch(patches: ReadonlyMap<number, EventPatch>): void;
  add(note: { trackId: string; tick: number; durationTicks: number; midi?: number; hit?: string }): void;
  /** Pattern editor: switch the hit of a lane at a step on or off. */
  toggleHit(trackId: string, hit: string, tick: number): void;
  setCursor(tick: number): void;
}

export interface TrackChange { readonly added?: { readonly trackId: string; readonly cloneOf?: string }; readonly removed?: string }

export interface InstrumentOption { readonly id: string; readonly displayName: string; readonly family: string; readonly kind: "pitched" | "drum"; readonly keyRange?: readonly [number, number] }

/** What a host (the Style Manager's saved-style editor) gives the Style Editor to make it editable. Without it the editor stays read-only. */
export interface EditApi {
  /** R24 · Level 1 (a student's own Style): notes only. No track or section tools, no instrument choice, no restore button (the host has Discard). */
  readonly level1?: boolean;
  /** The Style as edited, before the host applies its instrument and mixer choices. Edits are made on this. */
  readonly style: StudioStyle;
  readonly dirty: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  commit(next: StudioStyle, change?: TrackChange): void;
  undo(): void;
  redo(): void;
  reset(): void;
  setInstrument(trackId: string, instrumentId: string): void;
  validate(): EditValidation;
  readonly instruments: readonly InstrumentOption[];
  drumSounds(instrumentId: string): readonly string[];
}
