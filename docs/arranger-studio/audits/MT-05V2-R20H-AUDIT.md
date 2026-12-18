# MT-05V2-R20H — Audit: label rule changed (only hard-to-read icons keep a word)

Source: `mt-05v2-arranger-studio` @ `3cd3ff8`. Decision: project owner, 18/12. It replaces the old rule "Transport always has words" and part of R20E ("every icon button shows a word"). Module 5 only; nothing deployed.

## Buttons: word removed / word kept

| Control | Where | Now | Accessible name |
|---|---|---|---|
| ● Record | Transport, every width | icon only (the Recording group label is gone too) | `Record` |
| ⤓ Export | Transport, every width | icon only (the Export group label is gone too) | `Export audio or MIDI` |
| ▶ ■ ❚❚ | Transport | icon only (already) | Play / Stop / Pause |
| ↶ Undo, ↷ Redo | Recording Editor; Admin style editor | icon only | `Undo` / `Redo`, `Hoàn tác` / `Làm lại` |
| ✂ Split, ✎ Draw | Recording Editor | icon only (no tooltip either) | `Split at cursor`, `Draw MIDI clip` |
| ⋯ Track menu | Track List | icon only | `Track menu {name}` |
| ↻ Refresh | Style library | icon only | `Refresh` |
| ↑ ↓ | Admin (category order, Prototype sections) | icon only | `Đưa … lên / xuống` |
| ☀ ☾ | header | icon only | `Switch to Light/Dark Mode` |
| ✕ close | dialogs, panels | icon only (already) | `Close` |
| ● Arm | Track List | **word kept** | |
| ➤ Select, ⊏⊐ Range, ⛓ Glue, ⌫ Erase | Recording Editor | **word kept** | |
| ✕ Delete bar, ＋♪ Chord, ⧉ Duplicate | Chord Track | **word kept** | |
| Mute, Solo | Track List, Mixer | **word kept** | |
| Zoom −/+ | timeline, Piano Roll | **word kept** | |
| Tempo, Transpose, Loop, Metro, Count-in | Transport setting labels | **word kept** | |

Icon-only buttons have no tooltip (R20F policy); a locked one still shows its reason ("Not available: …"). The ☀/☾ button lost its tooltip; Refresh lost its tooltip; ✂ and ✎ no longer pass a `data-tip`.

## Size and layout
- Icon-only buttons are at least 32 × 32 px on a desktop and 40 × 40 px on a phone / touch (`(pointer: coarse), (max-width: 600px)`). Measured in Chromium (`r18-multitrack`, section r20e-layout; values in the report JSON, `observations.r20hIconSizes`): 1440: all ≥ 32 (play 36); 1024: all ≥ 32; 390: all 40 × 40.
- No sideways page scroll at 1440, 1024, 390 (asserted); the Recording Editor bar does not overflow.
- The "TEMPO" label cut in R20G (1440 px) is fixed: the scroll row got 3 px padding, labels are asserted to lie inside the row at ≥ 1280 px.

## Test changes (all traced to the owner decision of 18/12)
- `labels.test.ts`: allowed symbol-only set extended with ● ⤓ ↶ ↷ ⋯ ↻ ☀ ☾ ↑ ↓; comment gives the source.
- `check-r17b-ux` 8b: same list (also ✂ ✎), plus each icon-only button must have an `aria-label`; transport labels no longer include recording/export (and must be absent).
- `check-r18-multitrack` r20e-layout: icon-only tools must have no word and a name (exactly Split, Draw, Undo, Redo); size and "label not cut" checks added.
- `check-r18b-workflow`: `Export` removed from the wanted labels; Record/Export must have no label but the aria-labels.
- No timeout raised, no assertion loosened beyond the owner list.

## Runs (foreground, final code; logs outside Git in `/tmp/claude-0/s/060944055288/scratchpad/r17b`)
| Run | Command | Log | Result |
|---|---|---|---|
| tsc | `pnpm exec tsc --noEmit -p tsconfig.json` | `regress-r20h/tsc.log` | exit 0 |
| Vitest Module 5 | `pnpm exec vitest run client/src/modules/arranger-studio` | `regress-r20h/vitest-arranger.log` | exit 0 (675 + 3 skipped) |
| Vitest full | `pnpm exec vitest run` | `regress-r20h/vitest-full.log` | exit 0 |
| build:sites | `pnpm build:sites` | `regress-r20h/build-sites.log` | exit 0 |
| test:sites | `pnpm test:sites` | `regress-r20h/test-sites.log` | exit 0 |
| check-r17b-ux ×3 | `bash run-ux.sh r20h-uxN check-r17b-ux.mjs` | `r20h-ux1.log`, `r20h-ux2.log`, `r20h-ux3.log` | 13/13 each, exit 0 |
| check-r18-multitrack | `bash run-ux.sh r20h-try3 check-r18-multitrack.mjs` | `r20h-try3.log` | 37/37, exit 0 |
| check-r18-multitrack Personal | `ARRANGER_TEST_PERSONAL=1 …` | `r20h-personal.log` | 38/38, exit 0 |
| check-r18b-workflow | `bash run-ux.sh r20h-r18b check-r18b-workflow.mjs` | `r20h-r18b.log` | 22/22, exit 0 |
| check-r20b-studio | `bash run-ux.sh r20h-r20b-studio check-r20b-studio.mjs` | `r20h-r20b-studio.log` | 7/7, exit 0 |

Env: `ARRANGER_CORE_SOUND_ASSETS=…/sound/sound-assets-r18c`.

Not counted (kept): `r20h-try1.log` (r17b-ux, passed, before the multitrack test edit — extra), `r20h-try2.log` (r18-multitrack, exit 1: my new assertion wrongly demanded a name on word buttons; test bug fixed), `r20h-r18b-attempt1-FAIL.log` (r18b exit 1: old expectation "Export label visible", replaced per owner decision; rerun from scratch passed).

## Screenshots (outside Git, `…/scratchpad/deliver/r20h/`)
`before-studio-{1440,1024,390}.png` (R20G state), `after-studio-{1440,1024,390}.png`, `after-recording-tools-{1440,1024,390}.png` (Recording Editor toolbar).

## Limits
- The 390 px Transport row still scrolls sideways inside its own strip (as in R20G); the page does not.
- The ● Record button shows the live "REC time" next to the dot while recording (not a label).
- Screenshots show no audio; nothing was listened to.
