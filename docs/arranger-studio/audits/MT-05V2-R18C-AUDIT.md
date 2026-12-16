# MT-05V2-R18C — Simple Mode Refinement & Sound Quality

Baseline GitHub `13aa96b1dbbc39c196cafde84c774d48371086da` on `mt-05v2-arranger-studio`. Baseline Sites V14, source `4918bdb6800fe30012b795cd50ad80424de7733f`.

## Arrangement

- On the first Global → Sections conversion, each section takes its own harmonic window. A held chord crossing the boundary is written at the new section’s first beat. Changes inside a bar and slash chords are preserved. Intro does not consume harmony. Repeated sections inherit the sequence across passes. An existing section progression takes precedence.
- Simple defaults to 8 bars, Global Chords, Loop and a one-bar count-in. The four-section starting pattern is Main A 3, Fill A 1, Main B 3, Fill B 1 for a Style with those one-bar fills. Main lengths absorb changes to reach exactly 4, 8, 12 or 16 bars. The solver preserves Style fill length and existing chord data. An edit with no exact solution leaves the arrangement intact and shows a tooltip.
- Simple does not offer Intro or Outro. Opening a Studio project with an incompatible timeline preserves its structure. Entering Simple from that project offers an explicitly confirmed eight-bar practice copy. The original remains saved and its tracks and clips remain available on return.
- A section progression longer than the section is still cut at playback time. That behavior no longer displays a long banner. Errors that prevent compilation are still shown.

- Simple WAV and MP3 exports use the exact song duration without the preview tail. Simple MIDI sets each end-of-track marker at the selected loop boundary. Studio keeps its existing release tail and export behavior.

## Dance Kit

The previous pack lacked Kick samples for GM 35/36. Legacy Dance note 32 used a single probe under `dance-snare`, also selected when mapping GM 38/40. The catalog data explained missing Kick coverage and the limited snare response. The reproduction did not identify a scheduler or sample-rate error. The replacement uses three original electronic Kick layers and three electronic Snare layers. The source generator produces mono 44.1 kHz with short fades, distinct transients and headroom. The old scratch, vinyl and hat entries remain at their original keys. Legacy `dance-snare` and standard `snare` events resolve to the same new Snare files.

The actual Chromium Sampler rendered both hits at nine velocities spanning the layer boundaries. Kick peaks ranged from −28.55 to −6.68 dBFS and snare from −29.15 to −7.86 dBFS. Every test hit rendered above silence with no clipping. The owner’s listening assessment remains open.

## Brass and saxophone

The 126-preset baseline Brass inventory comprised Trumpet, Trumpet — Vibrato, Trumpet — Harmon Mute, French Horn — Sustained, French Horn — Muted, Tenor Trombone — Sustained, Tenor Trombone — Vibrato, Vintage Trombone, Tuba — Sustained, Solo Tuba — Karoryfer and Synth Brass. Its Saxophone inventory comprised Soprano Saxello, Alto Saxophone — Weresax, Tenor Saxophone and Baritone Saxophone — 1926 Conn.

R18C adds short recorded articulations and a recorded sustained vibrato, bringing the catalog to 130 presets. Dedicated brass-section and sax-ensemble recordings remain absent.

| Preset | Library | MIDI roots | New recordings |
| --- | --- | --- | --- |
| Trumpet — Staccato | VSCO 2 CE | 53–84 | 22 |
| Trombone — Staccato | VSCO 2 CE | 34–65 | 14 |
| Tenor Sax — Staccato | VCSL | 57–84 | 20 |
| Tenor Sax — Vibrato | VCSL | 46–84 | 8 |

VSCO 2 CE (`440300901dfe9275fd84e0b7763af1f8443ae62e`) and VCSL (`c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e`) release the selected material under CC0 1.0. CC0 does not require attribution. Source links and recording credits remain in the catalog. The `r18c-recordings.json` manifest records the original WAV hashes, measured pitches and tuning offsets. Staccato uses separate recorded dynamics. Vibrato uses a single recorded dynamic and the existing Sampler velocity curve. The pack retains GM 56/57/66 in the correct instrument families and keeps existing preset IDs and import defaults.

The delta contains 70 files: 64 processed wind recordings and six generated drum samples. The tar is 1,280,000 bytes and its SHA-256 is `457fc658b72213f9aa0b69ba8794aadd25c2f2e77c39283b901409db652e2bc0`. The archive downloaded from GitHub matched that checksum. [R18C assets](https://github.com/thaikeyboard178-art/thaikeyboard-music-platform/tree/arranger-sound-assets/r18c)

## Listening files

`tools/render-r18c-demos.mjs` uses the Core Sound Bank, production Sampler, Chromium OfflineAudioContext and the application’s MP3 encoder. It renders Dance Kick, Snare, both hits and a groove, plus two Brass and two Saxophone phrases. Phrase playback levels are matched for comparison. The MP3s are for owner review.

## Verification

- TypeScript, application build, Sites build and Sites smoke 5/5 passed. The deployment archive has the same 32 paths as V14. Only the bundled Worker differs. Hosting and migrations match byte-for-byte.
- The full regression run passed 2,218 tests with 3 existing skips. The initial run timed out in several lazy-route checks under load. The green run allowed up to 15 seconds for async DOM readiness through a temporary test runner configuration. The final targeted mapping suite passed all 22 checks, including GM export for the new presets. The final project suite passed all 29 tests.
- Chromium workflow passed 21 checks, including actual SFF import, publishing in an isolated D1 test database, held chords, Timeline edits and preservation of a Studio project over 16 bars. The multitrack regression passed 24 checks with simulated MIDI and microphones. The responsive check covered 1440×390 and 390×844. The existing desktop Header check also covered 1440×900, the 520px threshold, Pattern, Piano Roll and Arrangement. No physical MIDI or microphone was used.
- WAV at 100 BPM measured 9.6, 19.2, 28.8 and 38.4 seconds for 4, 8, 12 and 16 bars. Each track’s MIDI end marker matched the same complete loop. MP3 render input for a 12-bar blues measured 28.8 seconds. The Studio export retained its existing 2.3-second tail.
- The three Engine-rendered MP3s are in the asset branch. [Download or listen](https://github.com/thaikeyboard178-art/thaikeyboard-music-platform/tree/arranger-sound-assets/r18c/demos)

## Staging release

- Application code `d82c1364e1cd4328c4d6fea95d17f08208348f43`. Sites V16 source `ac36e2ac823dfb3ed67d3ce24407de32bcecf7fe`, deployment `appgdep_6b221bf9b10c819194ca0a326853cad1`.
- All 70 new R2 assets were verified on live staging by size and SHA-256. Nine existing audio and parser resources also matched. The temporary R2 upload route was removed and the staging environment returned to its original variable set. Site access policy was unchanged.
- The staging D1 checks matched the visible rows for Styles, revisions, categories, catalog metadata and member profiles before and after publication. The revisions tool truncates large field values. The package contained no new migration. The live Style API still requires sign-in.
- Production remained at Sites V42. The only source branches pushed were the Arranger Studio branch and the separate asset branch.
- [Arranger Studio staging](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/arranger-studio) · [Admin Style Manager](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/admin/styles)
