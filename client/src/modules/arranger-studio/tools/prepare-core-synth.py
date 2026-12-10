"""Render the original Core Sound Library synth patches to reproducible FLAC multisamples."""

from argparse import ArgumentParser
from dataclasses import dataclass
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from typing import Callable

import numpy as np


RATE = 32_000
TAU = 2 * np.pi
REVISION = 'thk-synth-models-1'
SOURCE = 'thaikeyboard-synth-models'
MODEL_PATH = 'tools/prepare-core-synth.py'


def phase(frequency, time, cents=0, vibrato=0, speed=5):
    steady = TAU * frequency * 2 ** (cents / 1200) * time
    return steady + vibrato * np.sin(TAU * speed * time)


def soft_attack(time, seconds):
    return np.sin(np.minimum(1, time / seconds) * np.pi / 2) ** 2


def synth_oscillator(pitch, frequency, cutoff, resonance=0, duty=None):
    """Band-limited saw or pulse with a moving spectral envelope."""
    wave = np.zeros_like(pitch)
    harmonic_count = min(22, int(0.43 * RATE / frequency))
    for harmonic in range(1, harmonic_count + 1):
        ratio = harmonic * frequency / cutoff
        spectral_gain = 1 / (1 + ratio ** 4)
        if resonance:
            spectral_gain *= 1 + resonance * np.exp(-((ratio - 1) / 0.23) ** 2)
        if duty is None:
            voice = (-1) ** (harmonic + 1) * np.sin(harmonic * pitch)
        else:
            voice = np.sin(np.pi * harmonic * duty) * np.cos(harmonic * pitch)
        wave += spectral_gain * voice / harmonic
    return wave


def dx_piano(frequency, time, velocity):
    # Independent carrier/modulator pairs make tine and body decay differently. Velocity changes both indices.
    fundamental = phase(frequency, time)
    key_tracking = (440 / frequency) ** 0.18
    body_index = 0.13 + 1.66 * velocity * np.exp(-time / (0.49 * key_tracking))
    body = np.sin(fundamental + body_index * np.sin(fundamental))
    body *= 0.64 * np.exp(-time / (1.33 * key_tracking)) + 0.19 * np.exp(-time / (2.53 * key_tracking))
    tine_index = (0.38 + 2.07 * velocity) * np.exp(-time / (0.12 * key_tracking))
    tine = np.sin(2 * fundamental + tine_index * np.sin(3.007 * fundamental + 0.27))
    tine *= (0.07 + 0.16 * velocity) * np.exp(-time / (0.62 * key_tracking))
    transient = np.zeros_like(time)
    for partial, amplitude in ((7.04, 0.035), (10.17, 0.016), (14.1, 0.009)):
        if frequency * partial < RATE * 0.44:
            transient += amplitude * np.sin(partial * fundamental) * np.exp(-time * (36 + partial))
    return 0.64 * (body + tine + velocity * transient) * soft_attack(time, 0.004)


def rock_organ(frequency, time, velocity):
    # A rock registration and driven upper harmonics, with two rotor microphone phases.
    del velocity
    ratios = (0.5, 1.5, 1, 2, 3, 4, 5, 6, 8)
    levels = (0.14, 0.20, 1, 0.64, 0.31, 0.43, 0.11, 0.25, 0.13)
    rotor = TAU * 5.12 * time
    key = np.sin(phase(frequency * 3, time) + 0.31) * 0.15 * np.exp(-time / 0.088)
    outputs = []
    for offset in (-0.8, 0.8):
        voice = key.copy()
        for index, (ratio, level) in enumerate(zip(ratios, levels, strict=True)):
            if frequency * ratio < RATE * 0.42:
                modulation = 0.18 + ratio * 0.025
                voice += level * np.sin(phase(frequency * ratio, time) + modulation * np.sin(rotor + offset) + index * 0.34)
        outputs.append(0.44 * np.tanh(0.9 * voice) * (0.91 + 0.09 * np.sin(rotor + offset)))
    return np.column_stack(outputs) * soft_attack(time, 0.009)[:, None]


def synth_bass(frequency, time, velocity):
    # Resonant pulse attack settles into a balanced fundamental and short-decay sub oscillator.
    pitch = phase(frequency, time)
    cutoff = min(4800, frequency * (2.55 + velocity) + 144) + 1400 * velocity ** 2 * np.exp(-time / 0.138)
    duty = 0.44 - 0.19 * velocity + 0.036 * np.sin(TAU * 0.71 * time)
    pulse = synth_oscillator(pitch, frequency, cutoff, 0.43 + 0.21 * velocity, duty)
    sub = np.sin(pitch / 2 + 0.21) * (0.22 - 0.08 * velocity + 0.13 * np.exp(-time / 0.23))
    base = 0.49 * np.sin(pitch + 0.07) + (0.26 + 0.43 * velocity) * pulse + sub
    return 0.62 * np.tanh(0.75 * base) * soft_attack(time, 0.008)


def warm_pad(frequency, time, velocity):
    # Three layers per side. The low triangle keeps pitch centered while slowly beating saws supply stereo movement.
    cutoff = min(RATE * 0.31, 235 + frequency * (1.22 + velocity * 3.42))
    cutoff *= 0.78 + 0.35 * soft_attack(time, 0.73) + 0.09 * np.sin(TAU * 0.34 * time)
    core_phase = phase(frequency, time)
    core = 0.39 * np.sin(core_phase) - 0.037 * np.sin(3 * core_phase) + 0.014 * np.sin(5 * core_phase)
    outputs = []
    for side in (-1, 1):
        saw_edge = synth_oscillator(phase(frequency, time, side * 4.7, 0.42, 0.44), frequency, cutoff)
        saw_inner = synth_oscillator(phase(frequency, time, -side * 2.9, 0.33, 0.55) + side * 0.5, frequency, cutoff)
        outputs.append(0.53 * ((1.12 - 0.31 * velocity) * core + (0.22 + 0.36 * velocity) * saw_edge + 0.19 * saw_inner))
    return np.column_stack(outputs) * soft_attack(time, 0.76 - 0.24 * velocity)[:, None]


def synth_lead(frequency, time, velocity):
    # Pulse-width modulation and a central slightly detuned saw. Vibrato arrives after the note attack.
    vibrato = (0.52 + 0.47 * velocity) * soft_attack(time, 0.41) * np.sin(TAU * 5.55 * time)
    cutoff = min(RATE * 0.31, 1250 + frequency * (3.9 + 0.95 * velocity))
    cutoff = cutoff * (0.74 + 0.50 * np.exp(-time / 0.19))
    pwm = 0.44 + 0.13 * np.sin(TAU * 1.64 * time + 0.35)
    pulse = synth_oscillator(phase(frequency, time) + vibrato, frequency, cutoff, 0.22, pwm)
    edge = synth_oscillator(phase(frequency, time, 5.7) + vibrato * 0.92, frequency, cutoff * 0.74)
    center = np.sin(phase(frequency, time) + vibrato * 0.8 + 0.13)
    return 0.48 * (0.80 * pulse + 0.26 * edge + 0.22 * center) * soft_attack(time, 0.013)


def synth_brass(frequency, time, velocity):
    # Two saws with a short filter bloom and a separately decaying octave accent.
    initial = 250 + frequency * 2.1
    bloom = min(4300, (650 + frequency * 3.8) * (0.45 + 0.57 * velocity))
    cutoff = initial + bloom * soft_attack(time, 0.092) * (0.72 + 0.28 * np.exp(-time / 0.58))
    vibrato = 0.29 * soft_attack(time, 0.35) * np.sin(TAU * 4.98 * time)
    low = synth_oscillator(phase(frequency, time, -3.7) + vibrato, frequency, cutoff, 0.38)
    high = synth_oscillator(phase(frequency, time, 3.1) + vibrato + 0.26, frequency, cutoff * 0.94, 0.31)
    octave = np.sin(phase(frequency * 2, time, 1.2) + 0.29) * (0.04 + 0.15 * velocity * np.exp(-time / 0.17))
    return 0.46 * (0.54 * low + 0.48 * high + octave) * soft_attack(time, 0.037 - 0.016 * velocity)


@dataclass(frozen=True)
class Patch:
    id: str
    name: str
    family: str
    render: Callable
    model: str
    key_range: tuple[int, int]
    roots: tuple[int, ...]
    layers: tuple[tuple[int, int, float], ...]
    release: float
    loop_start: float | None
    duration: float


LAYERS = ((1, 76, 0.40), (77, 127, 0.90))
PATCHES = (
    Patch('dx-electric-piano', 'DX Electric Piano', 'electric-piano', dx_piano, 'Two FM pairs with independent tine/body envelopes',
          (36, 88), (40, 48, 56, 64, 72, 80, 86), LAYERS, 0.19, None, 4.3),
    Patch('rock-organ', 'Rock Organ', 'organ', rock_organ, 'Driven tonewheel registration with rotor phase, key percussion and stereo microphone positions',
          (36, 88), (40, 48, 56, 64, 72, 80, 86), ((1, 127, 0.62),), 0.095, 0.39, 1.17),
    Patch('synth-bass', 'Synth Bass', 'bass', synth_bass, 'Sub and resonant pulse with velocity-controlled filter envelope',
          (24, 64), (28, 36, 44, 52, 60), LAYERS, 0.091, 0.56, 1.16),
    Patch('warm-pad', 'Warm Pad', 'synth', warm_pad, 'Slow stereo saw ensemble with centered triangle and LFO filter motion',
          (36, 88), (40, 48, 56, 64, 72, 80, 86), LAYERS, 0.58, 1.02, 1.53),
    Patch('synth-lead', 'Synth Lead', 'synth', synth_lead, 'PWM, detuned saw and delayed vibrato',
          (45, 96), (48, 56, 64, 72, 80, 88, 94), LAYERS, 0.14, 0.60, 1.26),
    Patch('synth-brass', 'Synth Brass', 'synth', synth_brass, 'Detuned saw pair with filter bloom and decaying octave accent',
          (36, 88), (40, 48, 56, 64, 72, 80, 86), LAYERS, 0.14, 0.68, 1.21),
)


def render_buffer(patch: Patch, root: int, strength: float):
    frequency = 440 * 2 ** ((root - 69) / 12)
    loop_start = round(patch.loop_start * RATE) if patch.loop_start is not None else None
    if loop_start is None:
        frames = round(patch.duration * RATE)
    else:
        # Choose a whole number of periods of the target fundamental before making a sample-aligned join.
        frames = loop_start + round(round(patch.duration * frequency) * RATE / frequency)
    time = np.arange(frames, dtype=np.float64) / RATE
    wave = patch.render(frequency, time, strength)
    if wave.ndim == 1:
        wave = wave[:, None]
    wave -= np.mean(wave, axis=0)
    wave *= soft_attack(time, 0.002)[:, None]
    if loop_start is not None:
        # Crossfade into the material immediately preceding loop start, so the boundary ends on the same phase.
        overlap = min(round(0.091 * RATE), loop_start)
        blend = soft_attack(np.arange(overlap) / RATE, (overlap - 1) / RATE)[:, None]
        wave[-overlap:] = (1 - blend) * wave[-overlap:] + blend * wave[loop_start - overlap:loop_start]
        loop = {'loopStartSeconds': loop_start / RATE, 'loopEndSeconds': frames / RATE}
        # Keep the loop end inside the decoded buffer even when Web Audio resamples at another rate.
        wave = np.concatenate((wave, wave[loop_start:loop_start + round(0.020 * RATE)]))
    else:
        wave[-round(0.14 * RATE):] *= np.linspace(1, 0, round(0.14 * RATE))[:, None]
        loop = {}
    peak = float(np.abs(wave).max())
    if not 0.079 <= peak <= 0.88:
        raise ValueError(f'Unexpected peak {peak!r} in {patch.id} MIDI {root} velocity {strength}.')
    pcm = (np.rint(wave * 32767)).astype('<i2')
    return pcm, loop


def encode_flac(samples, output: Path) -> None:
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE),
                    '-ac', str(samples.shape[1]), '-i', 'pipe:0', '-c:a', 'flac', '-compression_level', '8',
                    '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', str(output)],
                   input=samples.tobytes(), check=True)


def prepare(output: Path):
    output.mkdir(parents=True, exist_ok=True)
    manifest = dict(instruments={}, provenance={}, sources={SOURCE: dict(
        url=MODEL_PATH, revision=REVISION, license='Project-generated', credit='THAIKEYBOARD original synthesis models')})
    for patch in PATCHES:
        definitions = []
        for root in patch.roots:
            for low, high, strength in patch.layers:
                id_ = f'core-{patch.id}-{root}-{low}'
                file = f'{id_}.flac'
                audio, loop = render_buffer(patch, root, strength)
                encode_flac(audio, output / file)
                data = (output / file).read_bytes()
                definitions.append(dict(id=id_, file=file, rootMidi=root, lowVelocity=low, highVelocity=high, **loop))
                manifest['provenance'][file] = dict(source=SOURCE, sha256=sha256(data).hexdigest(), bytes=len(data),
                                                     frames=len(audio), channels=int(audio.shape[1]), sampleRate=RATE)
        instruments = manifest['instruments']
        instruments[patch.id] = dict(displayName=patch.name, family=patch.family, kind='pitched', revision=REVISION,
                                     keyRange=patch.key_range, velocityLayers=[f'{low}–{high}' for low, high, _ in patch.layers],
                                     articulations=[], model=patch.model, sources=[SOURCE], attackSeconds=0.002,
                                     releaseSeconds=patch.release, samples=definitions)
    return manifest


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='Directory for compact generated FLAC samples')
    parser.add_argument('--manifest', type=Path, help='Write machine-readable pack fragment, otherwise print it')
    args = parser.parse_args()
    manifest = json.dumps(prepare(args.output), ensure_ascii=False, indent=2) + '\n'
    if args.manifest:
        args.manifest.parent.mkdir(parents=True, exist_ok=True)
        args.manifest.write_text(manifest, encoding='utf-8')
    else:
        print(manifest, end='')


if __name__ == '__main__':
    main()
