# Piano recordings

**Salamander Grand Piano** by **Alexander Holm**, distributed under [Creative Commons Attribution 3.0 Unported](https://creativecommons.org/licenses/by/3.0/).

The author recorded a Yamaha C5 acoustic grand with a stereo pair of AKG C414 microphones. These thirty MP3 recordings are from the [Tone.js distribution](https://github.com/Tonejs/audio/tree/master/salamander). The [author’s recording notes and license](https://github.com/Tonejs/audio/blob/master/salamander/README) are provided with that distribution.

The original MP3 data is unchanged. Filenames here are MIDI note numbers. The files correspond to A0, C1, D♯1, F♯1 and so on in minor thirds, through C8. Playback can transpose neighboring keys, scale volume and shorten a note on release. The license permits commercial copying and adaptation subject to attribution, a license link and identification of changes. No endorsement is implied.

## Root tuning

The MP3 recordings retain the source piano’s tuning. In particular the C8 recording has an attack around 4.41 kHz. To align playback with equal temperament at A4 = 440 Hz, `tuning.ts` records each root’s measured deviation in cents. The player applies the inverse deviation and the target-to-root interval.

For these measurements FFmpeg decoded each recording to mono PCM at 22,050 Hz. After the first 20 ms, a Hann window covered 32,768 samples below MIDI 45, 16,384 below 93, and 3,308 above that to capture the short treble attack. A 262,144-point FFT estimated the strongest peak within 7.5% of the target partial. The third partial below MIDI 33 and second below 45 provided a clearer pitch estimate than the weak bass fundamentals. F♯3 also used its dominant second partial because its fundamental was weak. Remaining roots used the fundamental. Corrections describe the attack; the acoustic piano’s beating strings and inharmonic overtones remain audible.
