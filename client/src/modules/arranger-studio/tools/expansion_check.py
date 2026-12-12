"""Quality checks for the expansion library assets: pitch against the labelled root, peak, silence, tail and loudness spread.

    python3 -I expansion_check.py MANIFEST ASSETS [--only id ...] [--json out.json]

Pitch is estimated from the first second of each pitched sample (autocorrelation + parabolic refinement). Samples with noise-like or
inharmonic spectra (bells, chimes) may legitimately differ: the report lists the offset, and the recipe decides.
"""
import argparse
import json
import math
import subprocess
from pathlib import Path

import numpy as np

RATE = 44100


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def estimate_midi(signal, expected, span=7.0):
    """Fundamental near `expected` (MIDI) by autocorrelation restricted to +-7 semitones; returns fractional MIDI or None."""
    start = int(0.08 * RATE)
    window = signal[start:start + int(0.9 * RATE)]
    if len(window) < RATE // 10 or float(np.max(np.abs(window))) < 1e-4:
        return None
    window = window - np.mean(window)
    size = 1 << (len(window) * 2 - 1).bit_length()
    spectrum = np.fft.rfft(window * np.hanning(len(window)), size)
    corr = np.fft.irfft(spectrum * np.conj(spectrum))[:len(window)]
    corr /= corr[0] + 1e-12
    low = int(RATE / (440 * 2 ** ((expected + span - 69) / 12)))
    high = int(RATE / (440 * 2 ** ((expected - span - 69) / 12)))
    high = min(high, len(corr) - 2)
    if high <= low + 2:
        return None
    lag = low + int(np.argmax(corr[low:high]))
    if 1 <= lag < len(corr) - 1:
        a, b, c = corr[lag - 1], corr[lag], corr[lag + 1]
        denominator = a - 2 * b + c
        lag = lag + (0.5 * (a - c) / denominator if abs(denominator) > 1e-12 else 0)
    return 69 + 12 * math.log2(RATE / lag / 440) if lag > 0 else None


def check(manifest, assets, only=None):
    results = []
    for instrument_id, instrument in manifest['instruments'].items():
        if only and instrument_id not in only:
            continue
        rows = []
        for sample in instrument['samples']:
            signal = decode(Path(assets) / sample['file'])
            peak = float(np.max(np.abs(signal))) if len(signal) else 0.0
            rms = float(np.sqrt(np.mean(signal ** 2))) if len(signal) else 0.0
            tail = signal[-int(0.05 * RATE):] if len(signal) > 0.05 * RATE else signal
            tail_rms = float(np.sqrt(np.mean(tail ** 2))) if len(tail) else 0.0
            row = {'file': sample['file'], 'seconds': round(len(signal) / RATE, 2), 'peakDb': round(20 * math.log10(peak + 1e-9), 1),
                   'rmsDb': round(20 * math.log10(rms + 1e-9), 1), 'tailRmsDb': round(20 * math.log10(tail_rms + 1e-9), 1)}
            if 'rootMidi' in sample and instrument.get('role') != 'texture':
                estimate = estimate_midi(signal, sample['rootMidi'])
                row['pitchCents'] = None if estimate is None else round((estimate - sample['rootMidi']) * 100)
                row['root'] = sample['rootMidi']
            elif 'hit' in sample:
                row['hit'] = sample['hit']
            rows.append(row)
        results.append({'id': instrument_id, 'samples': rows})
    return results


def summarize(results):
    lines = []
    for entry in results:
        rows = entry['samples']
        issues = []
        for row in rows:
            if row['peakDb'] > -0.5:
                issues.append(f"{row['file']} peak {row['peakDb']} dB")
            if row['peakDb'] < -30:
                issues.append(f"{row['file']} very quiet ({row['peakDb']} dB)")
            cents = row.get('pitchCents')
            if cents is not None and abs(cents) > 50:
                issues.append(f"{row['file']} root {row['root']}: pitch off {cents} cents")
        pitched = [r for r in rows if 'root' in r]
        known = [r['pitchCents'] for r in pitched if r.get('pitchCents') is not None]
        spread = (max(r['rmsDb'] for r in pitched) - min(r['rmsDb'] for r in pitched)) if pitched else 0
        lines.append((entry['id'], len(rows), round(float(np.median(np.abs(known))), 1) if known else None, round(spread, 1), issues))
    return lines


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('manifest')
    parser.add_argument('assets')
    parser.add_argument('--only', nargs='*')
    parser.add_argument('--json')
    args = parser.parse_args()
    results = check(json.loads(Path(args.manifest).read_text()), args.assets, args.only)
    if args.json:
        Path(args.json).write_text(json.dumps(results, indent=1))
    for name, count, median_cents, spread, issues in summarize(results):
        print(f'{name:28s} n={count:3d} medianPitchErr={median_cents} rmsSpread={spread} dB issues={len(issues)}')
        for issue in issues[:6]:
            print('    ', issue)
