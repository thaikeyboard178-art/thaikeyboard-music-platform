# MT-05V2-R19 — Editing MIDI and audio recordings

Starting point: GitHub `mt-05v2-arranger-studio` at `d0e095f982293c13231ea9b9e5c61d6cd5009951`, including the Dance Kit replacement. Existing Module 5 staging V18 at `50f50117394375b6b7fd3c8a572cf36baecf6b42`. The changed files already present at both baselines compared equal. R19 code checkpoint `c82afd9626b5ad145afbad7b6cfe2a3641ff39e7`.

## Behavior and limits

- Studio recording lanes have independent selection, range, scissors, glue, erase and draw tools. Use Shift to add/remove selections, drag clip edges to resize, and double-click a clip for the resizable recording editor. The existing Style editor is a separate tab. Simple has no recording editor.
- MIDI editing uses the engine's 960 ticks per quarter, clip-relative notes, absolute song grid, strength interpolation and the track's monitor preset. The preview respects the existing player lock during playback/recording. Notes crossing a split become two playable fragments. Longer edited notes expand the clip. The song boundary still limits the rendered arrangement. Standard MIDI export rounds absolute positions at the file boundary.
- Audio uses frame offsets, source length, gain, mute and source-relative fade anchors. Playback, waveform and mixdown read the same processed samples. Drag edges to recover hidden frames. Glue requires contiguous source and timeline positions, identical asset, tempo, rate and mix/envelope parameters. No new take is rendered. Tempo mismatch retains the existing playback block. No time stretching.
- Optional fields within schema 2 preserve R18 projects. Older software will not interpret R19 edits. Import into a device containing the same audio id uses a separate asset. Saved files use the existing PCM16 transport. Clip copies and Undo/Redo entries protect asset references during collection.
- Up to 100 project states, gesture coalescing, clearing redo on a new edit. Selection, playback and editor display live outside history. History is session-local and resets when replacing projects. Save/export retains edits rather than the history stack.
- No changes to styles, instruments, database, hosting configuration, permissions, shared modules or course material.

## Checks

- First compile found an optional AudioBuffer, resolved with explicit buffer checks. Three obsolete expectations in the initial Arranger suite assumed no undo, a free Q key and no Split/Glue. Updated them for the new commands. Saved custom assignments take precedence over conflicting new defaults.
- TypeScript passed. Studio unit suite passed 134/134. Python Module 5 tools 12/12. Sites build passed with chunk size and config script warnings. Built Worker smoke 5/5.
- Full Vitest run alongside Chromium: 2,223 passed, 3 skipped, 3 failed. Two Piano Academy tests timed out and a lazy Rhythm page was not found within the wait window. The three affected files passed 12/12 with one worker and 30s test timeout, no source or assertion changes in those modules. Arranger contribution 629 passed, 3 pre-existing skips.
- Browser tests use Chromium, a local Worker and isolated temporary D1, a fixture Style, simulated Web MIDI input and Chromium's WAV-fed microphone. No physical instruments, microphones or mobile Safari tested. Early runs encountered sandbox launch restrictions, missing Zome_7 files in a stale local fixture, a stalled interaction and an Inspector sticky-header assertion. Loaded the licensed assets from the sound branch, used the available Chromium environment, and scoped the layout adjustment to the open recording editor.
- Chromium workflow passed 27/27 checks, including multitrack capture, overdub, pitch, length, velocity, quantize, split, undo/redo, audio trim, gain, fades and glue, playback, project reload, JSON round trip, MIDI event comparisons, WAV/MP3, language, mode switching, legacy import and unavailable devices. An additional browser pass checked track deletion and undo, drawing and editing a chord, group velocity, transpose, duplicate and delete.
- Example saved MIDI note was pitch 61, velocity 87, onset 8640 ticks and length 889 ticks. Trimmed take offset was 29,399 frames with 88,200 retained. Comparing mixes after changing the fades to 400 ms showed changes to the simulated 440 Hz recording near the edges, with stable center and exterior windows. Decoded lengths stayed at 1,512,630 frames for WAV and 1,514,880 for MP3. This checks edit propagation, not physical device fidelity.
- Sites worker archive SHA-256 was `bb7a843471599b8e443eccd7bf814d73fa6058dca3b1a8c6a500664fcce90d16`. Browser checks ran against local test data, without writing to live user projects.
- Second full regression with two workers had 2,224 passes, 3 skips and two failures. The Bài tập 01 playback highlight was missing (expected 0-0) and the C4–B4 preview spy received zero calls instead of one. The isolated Piano Academy suite passed 134/134 with one worker and 30 s timeout. Both affected files passed again together with two workers and the default timeout (18/18). Thus 2,226 distinct tests passed across runs, 3 skipped. A clean single parallel run remains unverified. The cause of the intermittent failures is unconfirmed. Piano Academy code and tests were untouched.

## Changed files

- client/src/modules/arranger-studio/studio/ArrangerStudio.tsx
- client/src/modules/arranger-studio/studio/RecordingEditor.tsx
- client/src/modules/arranger-studio/studio/TrackArea.tsx
- client/src/modules/arranger-studio/studio/editing.css
- client/src/modules/arranger-studio/studio/editing.test.ts
- client/src/modules/arranger-studio/studio/editing.ts
- client/src/modules/arranger-studio/studio/i18n-dictionary.ts
- client/src/modules/arranger-studio/studio/i18n-guide.ts
- client/src/modules/arranger-studio/studio/i18n.test.ts
- client/src/modules/arranger-studio/studio/keys.test.ts
- client/src/modules/arranger-studio/studio/keys.ts
- client/src/modules/arranger-studio/studio/midi-export.ts
- client/src/modules/arranger-studio/studio/project-storage.test.ts
- client/src/modules/arranger-studio/studio/project-storage.ts
- client/src/modules/arranger-studio/studio/tracks.ts
- client/src/modules/arranger-studio/tools/check-edits.mjs
- client/src/modules/arranger-studio/tools/check-r18-multitrack.mjs
- docs/arranger-studio/audits/MT-05V2-R19-AUDIT.md
- PROJECT_STATUS.md
