"""Synthesize the six diagnostic Dance Kit keys without external audio assets."""
from argparse import ArgumentParser
from pathlib import Path
import wave

import numpy as np

RATE = 44100


def make_key(key):
    rng = np.random.default_rng(key)
    duration = {17: .24, 18: .34, 26: 1.9, 32: .27, 42: .105, 46: .53}[key]
    t = np.arange(round(duration * RATE)) / RATE
    noise = rng.standard_normal(t.size)
    bright_noise = noise - np.convolve(noise, np.ones(12) / 12, mode="same")
    if key in (17, 18):
        movement = np.interp(t, [0, duration * .35, duration * .65, duration],
                             [400, 1650, 200, 900] if key == 17 else [1700, 950, 2350, 160])
        phase = np.cumsum(movement) * 2 * np.pi / RATE
        scrape = np.tanh(3 * np.sin(phase)) * .58 + bright_noise * .15
        sound = scrape * np.exp(-t / (duration * .43)) * (.52 + .48 * np.sin(2 * np.pi * 17 * t) ** 2)
    elif key == 26:
        crackles = np.zeros(t.size)
        idx = rng.choice(t.size - 80, 65, replace=False)
        shape = np.exp(-np.arange(80) / 12) * np.cos(np.arange(80) * .7)
        for i in idx:
            crackles[i:i + 80] += shape * rng.uniform(-.85, .85)
        sound = crackles + .037 * bright_noise + .018 * np.sin(2 * np.pi * 76 * t)
    elif key == 32:
        body = .58 * np.sin(2 * np.pi * (185 * t + .26 * (1 - np.exp(-t / .009)))) * np.exp(-t / .032)
        burst = np.interp(t, [0, .006, .013, .021, .029, duration], [.25, 1, .4, .9, .58, 0])
        sound = body + .31 * burst * bright_noise * np.exp(-t / .07)
    else:
        metallic = sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (307, 451, 607, 743, 997, 1123)) / 6
        pulse = np.diff(metallic, prepend=0)
        sound = (.54 * pulse + .32 * bright_noise) * np.exp(-t / (.028 if key == 42 else .15))
    edge = np.minimum(1, np.minimum(t / .0015, (duration - t) / .012))
    sound *= edge
    ceiling = {17: .52, 18: .51, 26: .19, 32: .77, 42: .52, 46: .59}[key]
    return (np.round(32767 * ceiling * sound / np.max(np.abs(sound)))).astype('<i2').tobytes()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    out = parser.parse_args().output
    out.mkdir(parents=True, exist_ok=True)
    for key in (17, 18, 26, 32, 42, 46):
        with wave.open(str(out / f"dance-{key}.wav"), 'wb') as wav:
            wav.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
            wav.writeframes(make_key(key))


if __name__ == '__main__':
    main()
