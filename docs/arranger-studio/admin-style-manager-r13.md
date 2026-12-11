# Admin Style Manager — simplified (MT-05V2-R13)

The Style Manager is a tool for a musician, not for a programmer. The working order is:

**Upload Style → automatic processing → listen → fine-tune if wanted → Save or Publish.**

## What the administrator sees

| Area | Content |
|---|---|
| **A · Style info** | `Nhập Style…`, name, genre, tempo, meter, one line of processing status, the three actions **Lưu bản nháp · Xuất file · Xuất bản**. Name, tempo and meter are filled from the file and stay editable. |
| **B · Audition** | Six section buttons (Intro, Main A, Main B, Fill A, Fill B, Outro; only those with real data are enabled), **Phát / Dừng / Từ đầu / Lặp / Tempo** on the transport bar that stays pinned at the bottom of the page (one set of buttons, shared with the audition), a ready-made chord loop (`C | Cm | Dm | C/E`, `Fmaj7` for 3/4), **Nghe liên tục** (all available sections in order), master volume and meter. Scenario options of the continuous audition sit under “Tùy chọn nghe liên tục”, closed. |
| **C · Instruments and Mixer** | One compact row per real track (no track limit): instrument name, timbre in use, Volume, Pan, Mute, Solo, level meter. `Mix lại theo thể loại` repeats the Basic Mix for the chosen genre. |
| **Thiết lập nâng cao** (closed) | Section mapping, per-track source detail and CASM, drum mapping, sample and register handling (`Ngoài âm vực`, articulation fallback), SFF format/PPQ, Source Mix and Basic Mix measurement, Instrument Calibration, sound audition, configuration export/import, detailed compatibility report. |

Fixtures (`Dev: Fixture SFF2 / SFF1 / Lantern Waltz`) are rendered only when `import.meta.env.DEV` is true. The production build starts empty and waits for a file.

## What the system decides after the upload (`style-import-lab/auto-style.ts`, pure and unit-tested)

1. **Structure, tempo, meter** — from the parsed file (existing parser).
2. **Section mapping** — the existing `suggestSectionMapping`, now for all six sections. A section is kept only when the engine can build it (`sectionAvailability`): Intro/Outro of more than one bar, or a section CASM cannot express, stays disabled with the reason in the report. Nothing is invented for sections the file does not hold.
3. **Voice, drum and sample mapping** — existing registry and suggestions, with defaults `allowOutOfRange = true`, `allowArticulationFallback = true` (an explicit choice in Advanced still wins).
4. **Register** — the notes that really sound (after CASM, with the default chord loop) are compared with each instrument's sample range:
   - inside the range: nothing to do;
   - outside: the sampler uses the nearest sample **of the same octave** and shifts it; the note is never moved to another octave, never dropped, the track is never muted;
   - if the shift would exceed 12 semitones, another timbre of the same kind is chosen when it clearly covers the register better (same family preferred); the report says which and why.
5. **Basic Mix** — the existing `computeBasicMix` from the calibration table (no measurement needed); only Volume changes. Measuring, Keep Source Mix and Reset remain in Advanced.
6. **Playback parameters** — master −9 dB, default chord loop, repeat off.

Quality warnings (for example “CC74 not played”, “note beyond the sample range, nearest sample used”) never block Play, Save or Publish. They appear as one soft line under the audition and in full in the compatibility report. The administrator is asked to act only when a section cannot be built at all.

## Rights

Choosing a file counts as the statement “Tôi có quyền dựng và phát thử file này.” for **audition**: the box is shown ticked next to the file and can be cleared. The full rights statement (basis, note, confirmation) is still required in the Save dialog before anything enters the library, and publishing still needs it.

## Keeping the existing functions

Nothing was removed. The save dialog, library, revisions, unpublish and revoke, configuration restore, registry, drum mapping, Basic Mix measurement, Instrument Calibration, Source Mix, sound audition and the saved-Style editor are unchanged; those that were visible by default are now in Advanced settings.

## Files

`style-import-lab/auto-style.ts` (+ test), `StyleImportLab.tsx` (three areas), `ContinuousAudition.tsx` (merged, optional shared chord loop), `TrackMixer.tsx` (`compact`, `TrackAdvanced`), `style-manager/StyleHeader.tsx`, `SaveStyleDialog.tsx` (`intent`), `style-import-lab/simple.css`, wording of one register warning in `sff-style.ts`.
