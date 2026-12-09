"""Verify or restore the Master Style WAVs against their pinned sample manifest."""
from argparse import ArgumentParser
from array import array
from hashlib import sha256
from json import loads
from pathlib import Path
from subprocess import check_output
from sys import byteorder
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from wave import open as wave_open


ASSETS = Path(__file__).resolve().parents[1] / "audio-assets"
RATE = 44100


def decode_source(source, channels):
    pcm = check_output([
        "ffmpeg", "-v", "error", "-nostdin", "-i", str(source),
        "-ar", str(RATE), "-ac", str(channels), "-f", "s16le", "-",
    ])
    samples = array("h", pcm)
    if byteorder == "big":
        samples.byteswap()
    return samples


def write_sample(samples, row, output):
    channels = row["channels"]
    start = row["trimFrames"] * channels
    frames = row["frames"]
    pcm = samples[start:start + frames * channels]
    if len(pcm) != frames * channels:
        raise ValueError(f"Short source for {row['id']}")
    fade = row["fadeFrames"]
    for frame in range(frames - fade, frames):
        gain = (frames - 1 - frame) / fade
        for channel in range(channels):
            index = frame * channels + channel
            pcm[index] = round(pcm[index] * gain)
    if byteorder == "big":
        pcm.byteswap()
    with wave_open(str(output), "wb") as target:
        target.setnchannels(channels)
        target.setsampwidth(2)
        target.setframerate(RATE)
        target.writeframes(pcm.tobytes())


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--restore", action="store_true", help="Rebuild missing or altered files from the pinned sources.")
    args = parser.parse_args()
    manifest = loads((ASSETS / "master-pack.json").read_text())
    with TemporaryDirectory() as temp:
        staging = Path(temp)
        for row in manifest["samples"]:
            target = ASSETS / "master" / row["file"]
            if target.is_file() and digest(target) == row["sha256"]:
                continue
            if not args.restore:
                raise SystemExit(f"Missing or altered file: {target}")
            source = staging / Path(row["sourcePath"]).name
            with urlopen(row["url"], timeout=60) as response:
                source.write_bytes(response.read())
            if digest(source) != row["sourceSha256"]:
                raise SystemExit(f"Source checksum mismatch: {row['sourcePath']}")
            prepared = staging / row["file"]
            write_sample(decode_source(source, row["channels"]), row, prepared)
            if digest(prepared) != row["sha256"]:
                raise SystemExit(f"Prepared checksum mismatch: {row['file']} (use the manifest FFmpeg version)")
            target.parent.mkdir(exist_ok=True)
            target.write_bytes(prepared.read_bytes())
    print(f"Verified {len(manifest['samples'])} Master Style recordings.")


if __name__ == "__main__":
    main()
