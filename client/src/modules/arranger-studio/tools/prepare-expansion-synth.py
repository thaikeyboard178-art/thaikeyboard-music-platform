"""Render the R15 project-generated presets (synth leads, pads, driven guitars, accordion) to FLAC multisamples.

These are original synthesis models, not recordings. They exist because no openly licensed recording could be verified for these
categories (see docs/arranger-studio/audits/MT-05V2-R15-AUDIT.md). Output: FLAC files plus a manifest fragment, in the same shape as
prepare-core-synth.py, with the R15 metadata (group, GM programs, character, role). Loops are whole-period crossfaded.
"""
from argparse import ArgumentParser
from hashlib import sha256
import importlib.util
import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('core_synth', HERE / 'prepare-core-synth.py')
core = importlib.util.module_from_spec(spec)
spec.loader.exec_module(core)

RATE, TAU = core.RATE, core.TAU
phase, soft_attack, synth_oscillator = core.phase, core.soft_attack, core.synth_oscillator
REVISION = 'thk-synth-models-r15-1'
SOURCE = 'thaikeyboard-synth-models-r15'
MODEL_PATH = 'tools/prepare-expansion-synth.py'
LAYERS = ((1, 76, 0.40), (77, 127, 0.90))
ONE = ((1, 127, 0.65),)


def leveled(render, base=0.30, span=0.30):
    """Scale a render so its peak depends on velocity only (keeps layers calibrated and inside the generator's peak window)."""
    def wrapped(frequency, time, velocity):
        wave = render(frequency, time, velocity)
        peak = float(np.abs(wave).max()) or 1.0
        return wave * ((base + span * velocity) / peak)
    return wrapped


def supersaw_lead(frequency, time, velocity):
    vibrato = 0.35 * soft_attack(time, 0.5) * np.sin(TAU * 5.3 * time)
    cutoff = min(RATE * 0.31, 1800 + frequency * (4.5 + velocity * 2))
    voice = sum(synth_oscillator(phase(frequency, time, cents, 0) + vibrato, frequency, cutoff) for cents in (-14, -8, -3, 0, 3, 8, 14))
    return voice * soft_attack(time, 0.012)


def chip_lead(frequency, time, velocity):
    vibrato = 0.2 * soft_attack(time, 0.6) * np.sin(TAU * 6.0 * time)
    duty = 0.25 + 0.06 * np.sin(TAU * 0.9 * time)
    voice = synth_oscillator(phase(frequency, time) + vibrato, frequency, RATE * 0.4, 0, duty)
    return voice * soft_attack(time, 0.004)


def fm_bell_lead(frequency, time, velocity):
    carrier = phase(frequency, time)
    index = (1.2 + 2.2 * velocity) * np.exp(-time / 0.9)
    bell = np.sin(carrier + index * np.sin(3.5 * carrier))
    shimmer = 0.35 * np.sin(2.0 * carrier + 0.6 * index * np.sin(5.01 * carrier)) * np.exp(-time / 0.5)
    return (bell * np.exp(-time / 2.4) + shimmer) * soft_attack(time, 0.003)


def fifths_lead(frequency, time, velocity):
    cutoff = min(RATE * 0.31, 1500 + frequency * 4)
    vibrato = 0.3 * soft_attack(time, 0.45) * np.sin(TAU * 5.0 * time)
    low = synth_oscillator(phase(frequency, time, -5) + vibrato, frequency, cutoff)
    high = synth_oscillator(phase(frequency * 1.4983, time, 4) + vibrato, frequency * 1.4983, cutoff)
    return (low + 0.6 * high) * soft_attack(time, 0.02)


def glass_pad(frequency, time, velocity):
    outputs = []
    for side in (-1, 1):
        voice = np.zeros_like(time)
        for partial, level in ((1, 1.0), (2, 0.55), (3, 0.38), (4.01, 0.22), (5.02, 0.18), (6.99, 0.1), (9.03, 0.06)):
            if frequency * partial < RATE * 0.42:
                flutter = 1 + 0.25 * np.sin(TAU * (0.13 + 0.07 * partial) * time + side * partial)
                voice += level * flutter * np.sin(phase(frequency * partial, time, side * 3 * partial * 0.3))
        outputs.append(voice)
    return np.column_stack(outputs) * soft_attack(time, 0.9)[:, None]


def vowel(frequency, time, formants, bandwidth=70):
    """Saw source shaped by three resonant peaks, a choir-like vowel."""
    source = synth_oscillator(phase(frequency, time, 0, 0.3, 5.2), frequency, RATE * 0.4)
    out = np.zeros_like(source)
    for centre, level in formants:
        out += level * np.sin(phase(centre, time)) * 0
    harmonic_count = min(30, int(0.43 * RATE / frequency))
    wave = np.zeros_like(time)
    for harmonic in range(1, harmonic_count + 1):
        pitch_hz = harmonic * frequency
        gain = sum(level / (1 + ((pitch_hz - centre) / bandwidth) ** 2) for centre, level in formants)
        wave += gain * np.sin(harmonic * phase(frequency, time, 0, 0.18, 5.2)) / harmonic ** 0.6
    return wave


def choir_pad(frequency, time, velocity):
    outputs = []
    for side in (-1, 1):
        mix = vowel(frequency * 2 ** (side * 4 / 1200), time, ((700, 1.0), (1220, 0.55), (2600, 0.2)), 90)
        outputs.append(mix)
    return np.column_stack(outputs) * soft_attack(time, 0.7)[:, None]


def analog_string_pad(frequency, time, velocity):
    cutoff = min(RATE * 0.31, 1100 + frequency * 2.5)
    outputs = []
    for side in (-1, 1):
        voice = sum(synth_oscillator(phase(frequency, time, side * c + k, 0.25, 4.6), frequency, cutoff) for k, c in enumerate((0, 6, 12)))
        outputs.append(voice)
    return np.column_stack(outputs) * soft_attack(time, 0.5)[:, None]


def sweep_pad(frequency, time, velocity):
    sweep = 400 + (2600 + frequency * 3) * (0.5 + 0.5 * np.sin(TAU * 0.22 * time - 1.2))
    outputs = []
    for side in (-1, 1):
        voice = synth_oscillator(phase(frequency, time, side * 5, 0.3, 0.2), frequency, np.minimum(sweep, RATE * 0.3), 0.8)
        voice += 0.6 * synth_oscillator(phase(frequency, time, -side * 9), frequency, np.minimum(sweep * 0.8, RATE * 0.3), 0.5)
        outputs.append(voice)
    return np.column_stack(outputs) * soft_attack(time, 0.8)[:, None]


def karplus(frequency, time, velocity, damping=0.996, drive=3.0, brightness=0.5, seed=7):
    """Plucked string by Karplus-Strong with a one-pole loss filter, rendered with an integer-delay loop and then driven."""
    rate = RATE
    period = rate / frequency
    length = int(period)
    fraction = period - length
    count = len(time)
    rng = np.random.default_rng(seed + int(frequency))
    buffer = rng.uniform(-1, 1, length + 2) * (0.4 + 0.6 * brightness)
    out = np.zeros(count)
    previous = 0.0
    for index in range(count):
        position = index % length
        current = buffer[position]
        smoothed = 0.5 * (current + previous) * damping
        buffer[position] = smoothed
        previous = current
        out[index] = smoothed
    del fraction
    return np.tanh(drive * out) / np.tanh(drive)


def overdrive_guitar(frequency, time, velocity):
    string = karplus(frequency, time, velocity, 0.9965, 2.2 + 2.0 * velocity, 0.55)
    return string * soft_attack(time, 0.003)


def distortion_guitar(frequency, time, velocity):
    # Sustained, heavily clipped string with an amp-cabinet low-pass: a harmonic stack that holds like a feedback note.
    cutoff = min(RATE * 0.3, 2800 + frequency * 1.5)
    stack = synth_oscillator(phase(frequency, time, 0, 0.12, 5.0), frequency, cutoff)
    stack += 0.4 * synth_oscillator(phase(frequency, time, 7), frequency, cutoff * 0.8)
    envelope = 0.4 + 0.6 * np.exp(-time / 0.6)
    driven = np.tanh((6 + 8 * velocity) * stack * envelope)
    return driven * soft_attack(time, 0.004)


def power_lead(frequency, time, velocity):
    cutoff = min(RATE * 0.32, 2400 + frequency * 3)
    vibrato = 0.5 * soft_attack(time, 0.5) * np.sin(TAU * 5.4 * time)
    square = synth_oscillator(phase(frequency, time, 4) + vibrato, frequency, cutoff, 0, 0.5)
    saw = synth_oscillator(phase(frequency, time, -5) + vibrato, frequency, cutoff)
    fifth = synth_oscillator(phase(frequency * 1.4983, time, 0) + vibrato, frequency * 1.4983, cutoff, 0, 0.5)
    return np.tanh(3.5 * (0.7 * square + 0.7 * saw + 0.35 * fifth)) * soft_attack(time, 0.01)


def accordion_reed(frequency, time, velocity, musette=False):
    # Free-reed spectrum: odd and even harmonics with a nasal 3-5 kHz bump; musette adds a detuned second reed bank.
    banks = (0, 14, -11) if musette else (0, 4)
    bellows = 1 + 0.06 * np.sin(TAU * 4.2 * time) * soft_attack(time, 0.7)
    voice = np.zeros_like(time)
    for cents in banks:
        for harmonic in range(1, 14):
            if frequency * harmonic < RATE * 0.42:
                level = (1 / harmonic ** 0.8) * (1.5 if harmonic in (3, 5, 7) else 1)
                voice += level * np.sin(harmonic * phase(frequency, time, cents))
    return voice * bellows * soft_attack(time, 0.05)


def musette_accordion(frequency, time, velocity):
    return accordion_reed(frequency, time, velocity, True)


def fm_bass(frequency, time, velocity):
    carrier = phase(frequency, time)
    index = (1.5 + 2.5 * velocity) * np.exp(-time / 0.25)
    return np.sin(carrier + index * np.sin(carrier)) * np.exp(-time / 1.2) * soft_attack(time, 0.003)


def acid_bass(frequency, time, velocity):
    sweep = 250 + (400 + 3000 * velocity) * np.exp(-time / 0.18)
    return np.tanh(2.0 * synth_oscillator(phase(frequency, time), frequency, np.minimum(sweep + frequency * 2, RATE * 0.3), 0.7)) * soft_attack(time, 0.003)


def patch(id, name, group, family, render, model, key_range, roots, layers, release, loop_start, duration, gm, character, role, base=0.30, span=0.30):
    return dict(id=id, name=name, group=group, family=family, render=leveled(render, base, span), model=model, key_range=key_range, roots=roots,
                layers=layers, release=release, loop_start=loop_start, duration=duration, gm=gm, character=character, role=role)


R7 = (40, 48, 56, 64, 72, 80, 86)
R6 = (36, 43, 50, 57, 64, 71, 78, 86)
PATCHES = (
    patch('supersaw-lead', 'Super Saw Lead', 'synth-lead', 'synth', supersaw_lead, 'Seven detuned band-limited saws, delayed vibrato', (45, 96), R7, LAYERS, 0.14, 0.6, 1.26, [80, 81], 'wide trance lead', 'lead'),
    patch('chip-lead', 'Pulse Chip Lead', 'synth-lead', 'synth', chip_lead, 'Narrow PWM pulse with light vibrato', (45, 100), R7, ONE, 0.08, 0.5, 1.1, [80], 'thin 8-bit pulse lead', 'lead'),
    patch('fm-bell-lead', 'FM Bell Lead', 'synth-lead', 'synth', fm_bell_lead, 'Two-operator FM with decaying index and inharmonic ratio', (48, 100), R7, LAYERS, 0.45, None, 3.4, [98, 14], 'glassy FM bell/pluck lead', 'lead'),
    patch('fifths-lead', 'Fifths Lead', 'synth-lead', 'synth', fifths_lead, 'Saw plus a saw a perfect fifth above', (45, 96), R7, LAYERS, 0.14, 0.6, 1.26, [86], 'two-voice fifths lead', 'lead'),
    patch('glass-pad', 'Glass Pad', 'synth-pad', 'synth', glass_pad, 'Additive partials with slow independent flutter, stereo', (36, 88), R7, ONE, 0.7, 1.1, 1.7, [88, 92], 'bright shimmering bell pad', 'pad'),
    patch('choir-pad', 'Choir Pad', 'synth-pad', 'synth', choir_pad, 'Saw source through three formant peaks (open vowel), stereo detune', (36, 84), R7, ONE, 0.6, 1.0, 1.7, [52, 53, 54], 'synthetic choir aah', 'pad'),
    patch('analog-string-pad', 'Analog String Pad', 'synth-pad', 'synth', analog_string_pad, 'Three-voice saw ensemble per side with slow attack', (36, 88), R7, ONE, 0.5, 0.9, 1.5, [50, 51], 'ensemble strings, 70s style', 'pad'),
    patch('sweep-pad', 'Sweep Pad', 'synth-pad', 'synth', sweep_pad, 'Detuned saws with a looped slow filter sweep', (36, 88), R7, ONE, 0.7, 0.8, 4.0, [95], 'evolving filter sweep', 'pad'),
    patch('overdrive-guitar', 'Overdrive Guitar', 'overdrive-lead', 'electric-guitar', overdrive_guitar, 'Karplus-Strong plucked string through soft clipping', (40, 84), (40, 46, 52, 58, 64, 70, 76, 82), LAYERS, 0.18, None, 2.4, [29], 'crunchy blues-rock guitar', 'comping'),
    patch('distortion-guitar', 'Distortion Guitar', 'overdrive-lead', 'electric-guitar', distortion_guitar, 'Hard-clipped harmonic stack with cabinet low-pass, sustained', (40, 84), (40, 46, 52, 58, 64, 70, 76, 82), LAYERS, 0.12, 0.5, 1.2, [30], 'high-gain sustaining rhythm guitar', 'comping'),
    patch('power-lead', 'Power Lead', 'overdrive-lead', 'synth', power_lead, 'Square, saw and fifth, driven hard', (45, 96), R7, LAYERS, 0.14, 0.6, 1.26, [84, 29], 'driven rock lead', 'lead'),
    patch('accordion', 'Accordion', 'accordion', 'organ', accordion_reed, 'Two free-reed banks, nasal harmonic emphasis, bellows tremor', (41, 88), R6, ONE, 0.09, 0.5, 1.15, [21], 'classic accordion, single reed', 'comping'),
    patch('musette-accordion', 'Musette Accordion', 'accordion', 'organ', musette_accordion, 'Three detuned reed banks, French musette beating', (41, 88), R6, ONE, 0.09, 0.5, 1.15, [21], 'wet French musette accordion', 'comping'),
    patch('fm-bass', 'FM Bass', 'bass', 'bass', fm_bass, 'Single-operator pair with decaying index', (24, 64), (28, 34, 40, 46, 52, 58, 64), LAYERS, 0.12, None, 1.6, [38], 'round FM bass', 'bass-line'),
    patch('acid-bass', 'Acid Bass', 'bass', 'bass', acid_bass, 'Resonant saw with fast filter decay, driven', (24, 64), (28, 34, 40, 46, 52, 58, 64), LAYERS, 0.1, None, 1.3, [38, 39], 'squelchy acid bass', 'bass-line'),
)


def prepare(output: Path):
    output.mkdir(parents=True, exist_ok=True)
    manifest = dict(instruments={}, provenance={}, sources={SOURCE: dict(
        url=MODEL_PATH, revision=REVISION, license='Project-generated', credit='THAIKEYBOARD original synthesis models (R15)')})
    for definition in PATCHES:
        wrapper = core.Patch(id=definition['id'], name=definition['name'], family=definition['family'], render=definition['render'], model=definition['model'],
                             key_range=definition['key_range'], roots=definition['roots'], layers=definition['layers'], release=definition['release'],
                             loop_start=definition['loop_start'], duration=definition['duration'])
        samples = []
        for root in wrapper.roots:
            for low, high, strength in wrapper.layers:
                id_ = f"r15-{wrapper.id}-{root}-{low}"
                file = f'{id_}.flac'
                audio, loop = core.render_buffer(wrapper, root, strength)
                core.encode_flac(audio, output / file)
                data = (output / file).read_bytes()
                samples.append(dict(id=id_, file=file, rootMidi=root, lowVelocity=low, highVelocity=high, **loop))
                manifest['provenance'][file] = dict(source=SOURCE, sha256=sha256(data).hexdigest(), bytes=len(data), frames=len(audio),
                                                     channels=int(audio.shape[1]), sampleRate=RATE)
        manifest['instruments'][wrapper.id] = dict(
            displayName=wrapper.name, family=wrapper.family, group=definition['group'], kind='pitched', revision=REVISION, gmPrograms=definition['gm'],
            character=definition['character'], role=definition['role'], keyRange=list(wrapper.key_range),
            velocityLayers=[f'{low}–{high}' for low, high, _ in wrapper.layers], articulations=[], model=wrapper.model, sources=[SOURCE],
            attackSeconds=0.002, releaseSeconds=wrapper.release, sustain='looped' if wrapper.loop_start is not None else 'decaying', samples=samples)
        files = {s['file'] for s in samples}
        entry = manifest['instruments'][wrapper.id]
        entry['downloadBytes'] = sum(manifest['provenance'][f]['bytes'] for f in files)
        entry['decodedBytesAt44100'] = sum(round(manifest['provenance'][f]['frames'] * 44100 / RATE) * manifest['provenance'][f]['channels'] * 4 for f in files)
        entry['loading'] = 'on-demand'
        print(f"  {wrapper.id}: {len(samples)} samples", flush=True)
    return manifest


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--manifest', type=Path, required=True)
    args = parser.parse_args()
    document = prepare(args.output)
    args.manifest.write_text(json.dumps(document, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
