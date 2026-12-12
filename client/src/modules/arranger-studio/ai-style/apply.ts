/**
 * MT-05V2.R16 · Putting a variant under a project: the Style the engine plays is the pinned Style, or its rebuilt variant.
 * Nothing here writes to the library; the original Style is never touched.
 */
import type { StudioStyle } from "../model";
import type { Playback } from "../style-library/document";
import { analyzeStyle } from "./analysis";
import { buildVariant } from "./variant";
import type { StyleVariantProposal } from "./proposal";

export type VariantState =
  | { readonly status: "none" }
  | { readonly status: "active"; readonly style: StudioStyle }
  | { readonly status: "invalid"; readonly reason: string };

/** Rebuilds and validates the stored variant against the pinned base Style. */
export function resolveVariant(base: StudioStyle, proposal: StyleVariantProposal | undefined): VariantState {
  if (!proposal) return { status: "none" };
  try {
    return { status: "active", style: buildVariant(base, proposal, analyzeStyle(base)).style };
  } catch (error) {
    return { status: "invalid", reason: (error as Error).message };
  }
}

/** The document the engine plays: the same meta and mixer, the variant's Style. */
export function withStyle(document: Playback, style: StudioStyle | undefined): Playback {
  return style ? { ...document, style } : document;
}
