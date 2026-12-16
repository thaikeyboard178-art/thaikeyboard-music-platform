# R18C Dance Kit sample replacement

On Sites V16, a fresh request with a cache-busting query returned the correct SHA-256 for each of the six R18C Kick/Snare files. The active client bundle referenced those filenames. Chromium's production-code Sound Bank and Sampler selected and played those bytes at 1×, including key 32 and GM keys 35, 36, 38 and 40. A 30 ms note-off did not trim the one-shot. This reproduces the R18C signal path and rules out an old manifest or wrong sample selection in that path.

## Replacement

The two electronic one-shots were made by Dolfeus. [Zome_7Kick](https://freesound.org/people/Dolfeus/sounds/55231/) · [Zome_7Snare](https://freesound.org/people/Dolfeus/sounds/55232/)

Both source pages list CC0 1.0. The sample copies come from Sonic Pi revision `db55dc64b5e1cd0d07e6f9c9a1425b15ef2b9d9e`. WAV encoding is lossless PCM16 stereo at 44.1 kHz. The active manifest records the original FLAC hash and deployed WAV hash. The new URL for each hit isolates it from immutable browser, decoded-buffer and R2 caches. [Source and license](https://github.com/sonic-pi-net/sonic-pi/blob/db55dc64b5e1cd0d07e6f9c9a1425b15ef2b9d9e/etc/samples/README.md)

The production Sampler scales each recording continuously with velocity. The two samples use −7 dB of gain for headroom. A pre-publication Chromium render measured a 0.8594 peak with Kick and Snare at velocity 127 in the same groove. The earlier −3 dB candidate clipped and was discarded.

The `dance` preset retains its existing pack and validation revisions to support saved Style references. Existing GM and legacy hit names, scratch, vinyl and hi-hat mappings are preserved. A manifest diff confirmed that the other sampled presets are identical.

## Verification and handoff

TypeScript and 98 targeted tests passed. Chromium checked all five mapped keys at velocities 20, 75 and 120, plus the full-velocity groove. The release package is under [Dance Kit replacement assets](https://github.com/thaikeyboard178-art/thaikeyboard-music-platform/tree/arranger-sound-assets/r18c-dance-fix).
