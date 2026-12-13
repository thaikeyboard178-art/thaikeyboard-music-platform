/** MT-05V2.R16F · The check made before a save: the edited Style must be valid, every section the Engine can realise must realise, and every track must stay inside its instrument. */
import { sectionTypes, styleSection } from "../model";
import { describePlaybackRegister, type PackForImport, type SffTrackSettings } from "../sff-style";
import { validateStyle } from "../style";
import { compileDocumentSection, sectionLabels, type Playback } from "../style-library/document";

export interface EditValidation {
  /** Reasons the Style must not be saved as it is. */
  readonly errors: readonly string[];
  /** Worth knowing, not blocking. */
  readonly warnings: readonly string[];
}

export function validateEditedStyle(playback: Playback, pack: PackForImport, chords: string, tempoBpm?: number, settings: Readonly<Record<string, SffTrackSettings>> = {}): EditValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  try { validateStyle(playback.style); } catch (error) { return { errors: [error instanceof Error ? error.message : "Style không hợp lệ."], warnings }; }
  let playable = 0;
  for (const type of sectionTypes) {
    const section = styleSection(playback.style, type)!;
    if (!section.events.length) { warnings.push(`${sectionLabels[type]} đang trống.`); continue; }
    try {
      const { score } = compileDocumentSection(playback, type, { chords, ...(tempoBpm ? { tempoBpm } : {}) });
      if (!score.events.length) { warnings.push(`${sectionLabels[type]} không phát ra nốt nào với hợp âm hiện tại.`); continue; }
      const check = describePlaybackRegister(score, pack, settings);
      // Register notes are the Engine's own advice (it interpolates the nearest sample and keeps the octave): they inform, like the Import warnings.
      // Only a track the Engine cannot play at all blocks the save.
      for (const message of check.warnings) warnings.push(`${sectionLabels[type]}: ${message}`);
      if (check.blockedTrackIds.length) errors.push(`${sectionLabels[type]}: track không phát được với âm sắc đã chọn (${check.blockedTrackIds.join(", ")}).`);
      playable++;
    } catch (error) {
      errors.push(`${sectionLabels[type]}: ${error instanceof Error ? error.message : "Engine không dựng được section."}`);
    }
  }
  if (!playable && !errors.length) errors.push("Style không còn section nào phát được.");
  return { errors: [...new Set(errors)], warnings };
}
