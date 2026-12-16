"""Generate the six original R18C Dance Kit MP3s (Python, NumPy, SciPy and FFmpeg/libmp3lame)."""
import argparse
from pathlib import Path
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 44100


def audio(hit, layer):
    seconds = 0.48 if hit == "kick" else 0.30
    time = np.arange(int(RATE * seconds)) / RATE
    noise = np.random.default_rng(1800 + layer).normal(0, 1, len(time))
    if hit == "kick":
        fall = 0.021 - 0.002 * layer
        phase = 50 * time + (96 + 16 * layer) * fall * (1 - np.exp(-time / fall))
        wave = np.sin(2 * np.pi * phase) * np.exp(-time / (0.104 + 0.014 * layer))
        wave += 0.044 * noise * np.exp(-time / 0.007)
    else:
        band = sosfilt(butter(2, [850, 9700 + 350 * layer], fs=RATE, btype="bandpass", output="sos"), noise)
        body = 0.51 * np.sin(2 * np.pi * (173 + 6 * layer) * time) * np.exp(-time / 0.031)
        overtone = 0.17 * np.sin(2 * np.pi * 332 * time) * np.exp(-time / 0.025)
        wave = body + overtone + (0.33 + 0.05 * layer) * band * np.exp(-time / (0.057 + 0.006 * layer))
    wave = wave / np.max(np.abs(wave)) * (0.61 + 0.095 * layer)
    fade = RATE // 100
    wave[:fade] *= np.linspace(0, 1, fade)
    wave[-fade:] *= np.linspace(1, 0, fade)
    return wave.astype("<f4").tobytes()


def main(output):
    output.mkdir(parents=True, exist_ok=True)
    for hit in ["kick", "dance-snare"]:
        for layer in range(3):
            target = output / f"r18c-{hit}-{layer + 1}.mp3"
            subprocess.run([
                "ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
                "-codec:a", "libmp3lame", "-b:a", "112k", str(target),
            ], input=audio(hit, layer), check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    main(parser.parse_args().output)
