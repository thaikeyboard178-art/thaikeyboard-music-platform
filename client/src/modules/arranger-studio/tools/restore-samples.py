"""Check the checked-in samples, or reconstruct the licensed WAVs at pinned revisions."""

from argparse import ArgumentParser
from array import array
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.request import urlopen
import wave


def digest(data):
    return sha256(data).hexdigest()


def prepare(source, entry):
    pcm = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(source), "-f", "s16le", "-acodec", "pcm_s16le", "-",
    ])
    signal = array("h")
    signal.frombytes(pcm)
    if sys.byteorder != "little":
        signal.byteswap()
    channels = entry["channels"]
    start = entry["trimFrames"] * channels
    frames = entry["frames"]
    fade = entry["fadeFrames"]
    samples = signal[start:start + frames * channels]
    if len(samples) != frames * channels:
        raise ValueError(f"Unexpected recording length for {entry['id']}")
    for frame in range(frames - fade, frames):
        gain = (frames - 1 - frame) / fade
        for channel in range(channels):
            index = frame * channels + channel
            samples[index] = round(samples[index] * gain)
    output = BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setnchannels(channels)
        wav.setsampwidth(2)
        wav.setframerate(entry["sampleRate"])
        wav.writeframes(samples.tobytes())
    return output.getvalue()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--restore", action="store_true", help="Rebuild missing or mismatched kit WAVs, then verify their SHA-256.")
    args = parser.parse_args()
    assets = Path(__file__).resolve().parents[1] / "audio-assets"
    manifest = json.loads((assets / "sound-pack.json").read_text())
    with TemporaryDirectory(prefix="arranger-samples-") as scratch:
        for entry in manifest["samples"]:
            target = assets / entry["file"]
            if target.is_file() and digest(target.read_bytes()) == entry["sha256"]:
                continue
            if not args.restore:
                raise SystemExit(f"Missing or invalid sample: {target.name}")
            with urlopen(entry["url"], timeout=35) as response:
                raw = response.read(5 * 1024 * 1024)
            if digest(raw) != entry["sourceSha256"]:
                raise SystemExit(f"Original checksum mismatch: {entry['id']}")
            source = Path(scratch) / (entry["id"] + ".flac")
            source.write_bytes(raw)
            data = prepare(source, entry)
            if digest(data) != entry["sha256"]:
                raise SystemExit(f"Restored checksum mismatch: {entry['id']}")
            target.write_bytes(data)
    piano = manifest["piano"]
    root = Path(__file__).resolve().parents[5]
    for entry in piano["samples"]:
        address = root / piano["path"] / entry["file"]
        if not address.is_file() or digest(address.read_bytes()) != entry["sha256"]:
            raise SystemExit(f"Restore the V42 Piano sample from Git: {address.name}")
    print(f"Verified {len(manifest['samples'])} kit WAVs and {len(piano['samples'])} V42 Piano MP3s.")


if __name__ == "__main__":
    main()
