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

The 126-preset catalog already had acoustic solo, muted and sustained brass, synth brass, and four saxophone registers. R18C adds short recorded articulations and a recorded sustained vibrato, bringing the catalog to 130 presets.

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

The application build, Sites build, TypeScript check and five Sites smokes were run against R18C. The browser checks use Chromium and an isolated D1 fixture. The final verification entry records the deployed Sites revision and the regression results.
