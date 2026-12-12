"""Build engine for the R15 Sound Library expansion.

Recipes live in `expansion_recipes.py`; this module turns them into MP3 assets plus `expansion.json`.
Source material is read from pinned git checkouts (`--src`). Blobs are fetched lazily with `git cat-file`,
so no full sample repository is downloaded. Nothing produced here is committed: only the manifest is.
"""
from hashlib import sha1, sha256
import json
import math
import os
from pathlib import Path
import re
import statistics
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sfz_lite  # noqa: E402
import expansion_check  # noqa: E402

PEAK_LIMIT_DB = -1.0
PITCHED_RMS_DB = -21.0
CODEC = 'MP3 44.1 kHz, libmp3lame VBR q4'

# Peak target per drum hit class for the loudest layer, and the longest useful tail.
DRUM_PEAK_DB = {'kick': -2, 'snare': -2.5, 'side-stick': -4, 'hand-clap': -3.5, 'low-tom': -3, 'mid-tom': -3, 'high-tom': -3,
                'hi-hat-closed': -7, 'hi-hat-pedal': -8, 'hi-hat-open': -6.5, 'crash': -5, 'china': -5, 'splash': -6,
                'ride': -6, 'ride-bell': -5.5, 'tambourine': -7}
DRUM_DEFAULT_PEAK = -5
DRUM_SECONDS = {'kick': 0.9, 'snare': 0.8, 'side-stick': 0.4, 'hand-clap': 0.6, 'low-tom': 1.4, 'mid-tom': 1.3, 'high-tom': 1.1,
                'hi-hat-closed': 0.35, 'hi-hat-pedal': 0.3, 'hi-hat-open': 1.6, 'crash': 3.6, 'china': 2.8, 'splash': 1.6,
                'ride': 3.0, 'ride-bell': 2.0, 'tambourine': 0.8}


GM_HIT_KEY = {'kick': 36, 'side-stick': 37, 'snare': 38, 'hand-clap': 39, 'low-tom': 41, 'hi-hat-closed': 42, 'hi-hat-pedal': 44,
              'hi-hat-open': 46, 'mid-tom': 47, 'crash': 49, 'high-tom': 50, 'ride': 51, 'china': 52, 'ride-bell': 53, 'tambourine': 54,
              'splash': 55, 'cowbell': 56, 'vibraslap': 58, 'high-bongo': 60, 'low-bongo': 61, 'muted-high-conga': 62, 'high-conga': 63,
              'low-conga': 64, 'high-timbale': 65, 'low-timbale': 66, 'high-agogo': 67, 'low-agogo': 68, 'cabasa': 69, 'maracas': 70,
              'short-guiro': 73, 'long-guiro': 74, 'claves': 75, 'high-woodblock': 76, 'low-woodblock': 77, 'mute-triangle': 80,
              'open-triangle': 81, 'shaker': 82, 'jingle-bell': 83, 'bell-tree': 84, 'castanets': 85}


class Context:
    """Where sources live and which sources are known (licence and pinned revision are read from the checkout)."""

    def __init__(self, src_root, sources):
        self.root = Path(src_root)
        self.sources = sources
        self._trees = {}
        self._revisions = {}

    def checkout(self, key):
        return self.root / self.sources[key]['dir']

    def revision(self, key):
        if key not in self._revisions:
            self._revisions[key] = subprocess.check_output(['git', '-C', str(self.checkout(key)), 'rev-parse', 'HEAD'], text=True).strip()
        return self._revisions[key]

    def tree(self, key):
        if key not in self._trees:
            listing = subprocess.check_output(['git', '-C', str(self.checkout(key)), 'ls-tree', '-r', '-z', 'HEAD'], text=True)
            entries = {}
            for line in listing.split('\0'):
                if not line:
                    continue
                meta, path = line.split('\t', 1)
                entries[path] = meta.split()[2]
            self._trees[key] = entries
        return self._trees[key]

    def blob(self, key, path):
        sha = self.tree(key).get(path)
        if not sha:
            raise FileNotFoundError(f'{key}: {path}')
        data = subprocess.check_output(['git', '-C', str(self.checkout(key)), 'cat-file', 'blob', sha])
        if sha1(f'blob {len(data)}\0'.encode() + data).hexdigest() != sha:
            raise ValueError(f'git blob mismatch {key}:{path}')
        return data, sha


def sfz_regions(ctx, key, sfz, accept=None, default_path=''):
    """Regions of an SFZ with a repository-relative `path` and key/velocity spans."""
    base = ctx.checkout(key)
    regions = sfz_lite.Sfz(base).load(base / sfz, default_path)
    folder = os.path.dirname(sfz)
    out = []
    for region in regions:
        keys = sfz_lite.region_keys(region)
        sample = region.get('sample')
        if not keys or not sample or sample.startswith('*'):
            continue
        if region.get('trigger', 'attack') not in ('attack', 'first'):
            continue
        path = os.path.normpath(os.path.join(folder, sample.replace('\\', '/')))
        order = int(float(region.get('seq_position', 0) or 0)) or (1 if float(region.get('lorand', 0) or 0) < 0.01 else 9)
        item = {'path': path, 'low': keys[0], 'high': keys[1], 'center': keys[2], 'vel': sfz_lite.region_velocity(region), 'order': order,
                'region': region}
        if accept is None or accept(item):
            out.append(item)
    return out


def spread(centers, gap):
    """Choose roots so that no two neighbours are further apart than `gap` semitones, using as few as needed."""
    centers = sorted(set(centers))
    chosen = [centers[0]]
    for index, center in enumerate(centers):
        nxt = centers[index + 1] if index + 1 < len(centers) else None
        if nxt is None or nxt - chosen[-1] > gap:
            if center != chosen[-1]:
                chosen.append(center)
    if chosen[-1] != centers[-1] and centers[-1] - chosen[-1] > 0:
        chosen.append(centers[-1])
    return chosen


def layer_bounds(points):
    """Velocity ranges for the layer targets, e.g. [50, 100] -> (1,75) (76,127)."""
    cuts = [round((a + b) / 2) for a, b in zip(points, points[1:])]
    lows = [1] + [c + 1 for c in cuts]
    highs = cuts + [127]
    return list(zip(lows, highs))


def best_region(regions, velocity):
    """Candidate at `velocity`: prefers the lowest round-robin."""
    fit = [r for r in regions if r['vel'][0] <= velocity <= r['vel'][1]]
    return min(fit, key=lambda r: (r['order'], r['path'])) if fit else None


def pitched(ctx, key, sfz, *, gap=3, vel=(64,), accept=None, roots=None, low=None, high=None, seconds=3.0, fade=0.4,
            channels=1, start=0.0, tune=None, mix=None, default_path=''):
    """Pick one region per root and velocity layer from an SFZ."""
    regions = sfz_regions(ctx, key, sfz, accept, default_path)
    if low is not None:
        regions = [r for r in regions if r['center'] >= low]
    if high is not None:
        regions = [r for r in regions if r['center'] <= high]
    by_center = {}
    for region in regions:
        by_center.setdefault(region['center'], []).append(region)
    if not by_center:
        raise ValueError(f'no regions: {key} {sfz}')
    wanted = roots or spread(by_center, gap)
    bounds = layer_bounds(list(vel))
    specs = []
    for root in wanted:
        center = min(by_center, key=lambda c: (abs(c - root), c)) if root not in by_center else root
        for layer, (point, (lo, hi)) in enumerate(zip(vel, bounds)):
            region = best_region(by_center[center], point) or best_region(by_center[center], by_center[center][0]['vel'][0])
            if region is None:
                continue
            specs.append({'key': key, 'path': region['path'], 'root': center, 'low': lo, 'high': hi, 'layer': layer,
                          'seconds': seconds, 'fade': fade, 'channels': channels, 'start': start})
    dedup = {}
    for spec in specs:
        dedup[(spec['root'], spec['layer'])] = spec
    return list(dedup.values())


def drum_keys(ctx, key, sfz, keymap, *, vel=(64,), accept=None, seconds=None, fade=0.12, channels=1):
    """Pick samples for drum keys. `keymap` is {midi: hit}; `accept(item, midi)` may filter regions per key."""
    regions = sfz_regions(ctx, key, sfz)
    bounds = layer_bounds(list(vel))
    specs = []
    for midi, hit in keymap.items():
        here = [r for r in regions if r['low'] <= midi <= r['high'] and (accept is None or accept(r, midi))]
        for layer, (point, (lo, hi)) in enumerate(zip(vel, bounds)):
            region = best_region(here, point)
            if region is None:
                continue
            specs.append({'key': key, 'path': region['path'], 'hit': hit, 'midi': midi, 'low': lo, 'high': hi, 'layer': layer,
                          'seconds': (seconds or {}).get(hit, DRUM_SECONDS.get(hit, 1.0)) if isinstance(seconds, dict) or seconds is None else seconds,
                          'fade': fade, 'channels': channels, 'start': 0.0})
    return specs


def drum_files(ctx, key, hits, *, vel=(2, 5), channels=1, fade=0.12, seconds=None, start=0.0):
    """Drum samples from explicit path templates: `hits` is {hit: 'path with {v}'}; {v} is a source velocity-layer number.

    Layers beyond what the source has are clamped to its highest. Targets `vel` are source layer numbers, mapped to our 1–127 ranges."""
    tree = ctx.tree(key)
    bounds = layer_bounds([40 + 30 * i if len(vel) > 1 else 64 for i in range(len(vel))]) if len(vel) > 1 else [(1, 127)]
    specs = []
    for hit, template in hits.items():
        template, numbers = template if isinstance(template, tuple) else (template, vel)
        templates = [template]
        for layer, ((lo, hi), number) in enumerate(zip(bounds, numbers)):
            for t in templates[:1]:
                path = None
                for n in range(number, 0, -1):
                    for candidate in (t.format(v=n), t.replace('_rr1', '').format(v=n)):
                        if candidate in tree:
                            path = candidate
                            break
                    if path:
                        break
                if path is None:
                    raise FileNotFoundError(f'{key}: {t}')
                specs.append({'key': key, 'path': path, 'hit': hit, 'low': lo, 'high': hi, 'layer': layer,
                              'seconds': (seconds or {}).get(hit, DRUM_SECONDS.get(hit, 1.0)), 'fade': fade, 'channels': channels, 'start': start})
    return specs


NOTE_RE = re.compile(r'(?<![A-Za-z])([A-G])(#|b)?(-?\d)(?![0-9])')
SEMITONE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def note_midi(letter, accidental, octave, middle_c=4):
    """MIDI number of a note name. `middle_c` is the octave number the source gives to MIDI 60 (VCSL: C4)."""
    return 12 * (int(octave) + 1 + (4 - middle_c)) + SEMITONE[letter] + {'#': 1, 'b': -1, None: 0, '': 0}[accidental]


def note_files(ctx, key, folder, *, pattern=None, layers=None, gap=3, low=None, high=None, seconds=3.0, fade=0.4, channels=1,
               start=0.0, middle_c=4, exclude=None):
    """Pitched samples named by note, from a folder of a source with no SFZ.

    `pattern` filters file names (regex). `layers` is a list of regexes, one per velocity layer (soft first); a note takes the
    first sorted file matching the layer. Notes are thinned to at most `gap` semitones apart."""
    pool = {}
    for path in ctx.tree(key):
        if not path.startswith(folder) or not path.lower().endswith(('.wav', '.flac')):
            continue
        name = os.path.basename(path)
        if pattern and not re.search(pattern, name):
            continue
        if exclude and re.search(exclude, name):
            continue
        found = NOTE_RE.findall(os.path.splitext(name)[0])
        if not found:
            continue
        midi = note_midi(*found[-1], middle_c=middle_c)
        pool.setdefault(midi, []).append(path)
    if low is not None:
        pool = {m: v for m, v in pool.items() if m >= low}
    if high is not None:
        pool = {m: v for m, v in pool.items() if m <= high}
    if not pool:
        raise ValueError(f'no notes: {key} {folder} {pattern}')
    layers = layers or [None]
    bounds = layer_bounds([40 + 60 * i // max(len(layers) - 1, 1) if len(layers) > 1 else 64 for i in range(len(layers))]) if len(layers) > 1 else [(1, 127)]
    specs = []
    for root in spread(pool, gap):
        for layer, (rx, (lo, hi)) in enumerate(zip(layers, bounds)):
            candidates = sorted(p for p in pool[root] if rx is None or re.search(rx, os.path.basename(p)))
            if not candidates:
                continue
            specs.append({'key': key, 'path': candidates[0], 'root': root, 'low': lo, 'high': hi, 'layer': layer, 'seconds': seconds,
                          'fade': fade, 'channels': channels, 'start': start})
    if not specs:
        raise ValueError(f'no layer match: {key} {folder}')
    return specs


def hit_files(ctx, key, hits, *, channels=1, fade=0.12, seconds=None, start=0.0):
    """Percussion hits from files chosen by regex: `hits` is {hit: [regex per velocity layer, soft first]} (a str is one layer).
    A regex is tested against the full repository path; the first sorted match wins."""
    paths = sorted(ctx.tree(key))
    specs = []
    for hit, patterns in hits.items():
        patterns = [patterns] if isinstance(patterns, str) else patterns
        bounds = layer_bounds([40 + 60 * i // (len(patterns) - 1) for i in range(len(patterns))]) if len(patterns) > 1 else [(1, 127)]
        for layer, (rx, (lo, hi)) in enumerate(zip(patterns, bounds)):
            found = [p for p in paths if re.search(rx, p) and p.lower().endswith(('.wav', '.flac'))]
            if not found:
                raise FileNotFoundError(f'{key}: {rx}')
            specs.append({'key': key, 'path': found[0], 'hit': hit, 'low': lo, 'high': hi, 'layer': layer,
                          'seconds': (seconds or {}).get(hit, DRUM_SECONDS.get(hit, 1.0)), 'fade': fade, 'channels': channels, 'start': start})
    return specs


def mic_hit(ctx, key, folder, hit, mics, *, low=0.3, high=0.85, seconds=None, fade=0.12, name=None):
    """A DrumGizmo hit: its numbered takes are ordered by strength; two of them become the soft and strong layers,
    each a mono mix of the given microphone files `mics` ({suffix: weight})."""
    prefix = f'{folder}/'
    numbers = sorted({int(os.path.basename(p).split('-')[0]) for p in ctx.tree(key) if p.startswith(prefix) and p.endswith('.flac')})
    if not numbers:
        raise FileNotFoundError(f'{key}: {folder}')
    stem = name or os.path.basename(folder)
    picks = [numbers[min(round(low * len(numbers)), len(numbers) - 1)], numbers[min(round(high * len(numbers)), len(numbers) - 1)]]
    bounds = layer_bounds([40, 100])
    specs = []
    for layer, (number, (lo, hi)) in enumerate(zip(picks, bounds)):
        parts = [(f'{prefix}{number}-{stem}-{mic}.flac', weight) for mic, weight in mics.items()]
        for path, _ in parts:
            if path not in ctx.tree(key):
                raise FileNotFoundError(f'{key}: {path}')
        specs.append({'key': key, 'path': parts[0][0], 'mix': parts, 'hit': hit, 'low': lo, 'high': hi, 'layer': layer,
                      'seconds': (seconds or {}).get(hit, DRUM_SECONDS.get(hit, 1.0)), 'fade': fade, 'channels': 1, 'start': 0.0})
    return specs


def files(ctx, key, entries, *, seconds=3.0, fade=0.4, channels=1, start=0.0):
    """Explicit per-file specs: entries are dicts with path and root (pitched) or hit (drum)."""
    out = []
    for entry in entries:
        spec = {'key': key, 'low': 1, 'high': 127, 'layer': 0, 'seconds': seconds, 'fade': fade, 'channels': channels, 'start': start}
        spec.update(entry)
        out.append(spec)
    return out


def sanitize(text):
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')


def probe(path):
    out = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate,channels,duration',
                                   '-of', 'json', str(path)])
    stream = json.loads(out)['streams'][0]
    return int(stream['sample_rate']), stream['channels'], float(stream.get('duration') or 0)


def measure(origin, spec, channels):
    """RMS and peak (dB) of the part that will be kept: as mono for a mono output, over both channels (the larger peak) for a stereo one."""
    command = ['ffmpeg', '-hide_banner', '-nostats', '-v', 'info', '-ss', str(spec['start']), '-t', str(spec['seconds']), '-i', str(origin),
               '-af', ('aformat=channel_layouts=mono,' if channels == 1 else '') + 'astats=measure_perchannel=none:measure_overall=RMS_level+Peak_level', '-f', 'null', '-']
    text = subprocess.run(command, capture_output=True, text=True, check=True).stderr
    rms = re.search(r'RMS level dB:\s*(-?[\d.]+|-inf)', text)
    peak = re.search(r'Peak level dB:\s*(-?[\d.]+|-inf)', text)
    value = lambda m: float(m[1]) if m and m[1] != '-inf' else -120.0
    return value(rms), value(peak)


def encode(origin, target, spec, gain_db, channels):
    filters = ['aformat=channel_layouts=mono'] if channels == 1 else []
    if spec['start'] > 0:
        filters.append('afade=t=in:d=0.004')
    if abs(gain_db) > 0.01:
        filters.append(f'volume={gain_db:.3f}dB')
    if spec['fade']:
        filters.append(f"afade=t=out:st={max(spec['seconds'] - spec['fade'], 0):.4f}:d={spec['fade']}")
    command = ['ffmpeg', '-v', 'error', '-y', '-ss', str(spec['start']), '-t', str(spec['seconds']), '-i', str(origin), '-ar', '44100', '-ac', str(channels)]
    if filters:
        command += ['-af', ','.join(filters)]
    subprocess.run(command + ['-c:a', 'libmp3lame', '-q:a', '4', str(target)], check=True)


def digest(path):
    return sha256(Path(path).read_bytes()).hexdigest()


def raw_url(source, revision, path):
    return f"https://raw.githubusercontent.com/{source['repo']}/{revision}/{quote(path)}"


class Builder:
    def __init__(self, ctx, out_dir, work_dir):
        self.ctx = ctx
        self.out = Path(out_dir)
        self.work = Path(work_dir)
        self.out.mkdir(parents=True, exist_ok=True)
        self.work.mkdir(parents=True, exist_ok=True)
        self.instruments = {}
        self.provenance = {}
        self.sources = {}
        self.pitch_flags = []
        self.unverified = {}

    def local(self, key, path):
        target = self.work / key / path
        if not target.exists():
            data, _ = self.ctx.blob(key, path)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        return target

    def origin(self, spec):
        """The audio the spec reads: one blob, or a mono premix of several microphone files."""
        if not spec.get('mix'):
            return self.local(spec['key'], spec['path'])
        parts = spec['mix']
        name = sha256(json.dumps([spec['key'], parts]).encode()).hexdigest()[:20]
        target = self.work / 'mix' / f'{name}.wav'
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            command = ['ffmpeg', '-v', 'error', '-y']
            for path, _ in parts:
                command += ['-i', str(self.local(spec['key'], path))]
            chains = ''.join(f'[{i}]aformat=channel_layouts=mono,volume={w}[a{i}];' for i, (_, w) in enumerate(parts))
            mixer = ''.join(f'[a{i}]' for i in range(len(parts))) + f'amix=inputs={len(parts)}:normalize=0,aformat=sample_fmts=s16'
            subprocess.run(command + ['-filter_complex', chains + mixer, '-ar', '44100', str(target)], check=True)
        return target

    def add(self, definition):
        instrument_id = definition['id']
        if instrument_id in self.instruments:
            raise ValueError(f'duplicate recipe id {instrument_id}')
        specs = definition['samples']
        if not specs:
            raise ValueError(f'{instrument_id}: no samples')
        drum = definition['kind'] == 'drum'
        # Fetch and measure every input once.
        measured = []
        for spec in specs:
            origin = self.origin(spec)
            rate, channels, duration = probe(origin)
            seconds = min(spec['seconds'], max(duration - spec['start'], 0.05))
            spec = {**spec, 'seconds': round(seconds, 3), 'sourceDuration': duration}
            rms, peak = measure(origin, spec, min(channels, spec['channels']))
            measured.append((spec, origin, rate, min(channels, spec['channels']), rms, peak))
        gains = self.gains(definition, measured, drum)
        entries, samples, used, estimates = [], [], set(), []
        for number, ((spec, origin, rate, channels, rms, peak), gain) in enumerate(zip(measured, gains)):
            label = f"{spec['hit']}-{spec['layer'] + 1}" if drum else f"{spec['root']}-{spec['layer'] + 1}"
            file = f"r15-{instrument_id}-{sanitize(label)}.mp3"
            if file in used:
                file = f"r15-{instrument_id}-{sanitize(label)}-{number}.mp3"
            used.add(file)
            target = self.out / file
            encode(origin, target, spec, gain, channels)
            for _ in range(3):
                decoded_peak = measure(target, {'start': 0.0, 'seconds': 60}, channels)[1]
                if decoded_peak <= PEAK_LIMIT_DB + 0.2:
                    break
                gain -= decoded_peak - PEAK_LIMIT_DB + 0.1
                encode(origin, target, spec, gain, channels)
            blob_data, blob_sha = self.ctx.blob(spec['key'], spec['path'])
            inputs = [{'path': p, 'weight': w, 'gitBlob': self.ctx.blob(spec['key'], p)[1]} for p, w in spec['mix']] if spec.get('mix') else None
            info = self.audio_info(target)
            source = self.ctx.sources[spec['key']]
            revision = self.ctx.revision(spec['key'])
            self.sources.setdefault(f"r15-{spec['key']}", {'credit': source['credit'], 'url': f"https://github.com/{source['repo']}", 'revision': revision,
                                                           'license': source['license'], 'licenseUrl': raw_url(source, revision, source['licenseFile'])})
            self.provenance[file] = {'source': f"r15-{spec['key']}", 'originalPath': spec['path'], 'sourceUrl': raw_url(source, revision, spec['path']),
                                     'inputSha256': sha256(blob_data).hexdigest(), 'gitBlob': blob_sha, 'sha256': digest(target),
                                     'bytes': target.stat().st_size, **info,
                                     'transforms': {'seconds': spec['seconds'], 'fade': spec['fade'], 'start': spec['start'], 'gainDb': round(gain, 2),
                                                    'channels': channels},
                                     'codec': CODEC, **({'mixInputs': inputs} if inputs else {})}
            # R16B: the loudest layer always reaches velocity 127 (and the softest starts at 1), so no velocity falls outside every layer.
            top = max(item['high'] for item in specs if item.get('hit') == spec.get('hit')) if drum else max(item['high'] for item in specs)
            sample = {'id': f"r15-{instrument_id}-{sanitize(label)}", 'file': file, 'lowVelocity': spec['low'], 'highVelocity': 127 if spec['high'] == top else spec['high']}
            if drum:
                sample['hit'] = spec['hit']
            else:
                sample['rootMidi'] = spec['root']
            if drum or definition.get('role') == 'texture' or not definition.get('tune', True):
                estimates.append(None)
            else:
                signal = expansion_check.decode(target)
                estimates.append((expansion_check.estimate_midi(signal, spec['root']), signal))
            samples.append(sample)
        self.calibrate(instrument_id, samples, estimates)
        entry_sources = sorted({self.provenance[s['file']]['source'] for s in samples})
        entry = {'displayName': definition['name'], 'family': definition['family'], 'group': definition['group'], 'kind': definition['kind'],
                 'revision': 'r15-1', 'gmPrograms': ([] if isinstance(definition['gm'], dict) else definition['gm']), 'character': definition['character'], 'role': definition['role'],
                 'articulations': [], 'velocityLayers': self.layer_names(specs), 'sources': entry_sources, 'samples': samples,
                 'sustain': definition.get('sustain', 'decaying')}
        if drum:
            entry['drumKeys'] = {str(GM_HIT_KEY[spec['hit']]): spec['hit'] for spec in specs}
            entry['roundRobin'] = False
        else:
            roots = sorted({s['rootMidi'] for s in samples})
            entry['keyRange'] = definition.get('keyRange') or [max(roots[0] - 3, 0), min(roots[-1] + 4, 127)]
        for field in ('attack', 'release'):
            if definition.get(field) is not None:
                entry[field + 'Seconds'] = definition[field]
        files = sorted({s['file'] for s in samples})
        entry['downloadBytes'] = sum(self.provenance[f]['bytes'] for f in files)
        entry['decodedBytesAt44100'] = sum(round(self.provenance[f]['frames'] * 44100 / self.provenance[f]['sampleRate']) * self.provenance[f]['channels'] * 4 for f in files)
        entry['loading'] = 'on-demand'
        self.instruments[instrument_id] = entry

    def calibrate(self, instrument_id, samples, estimates):
        """Pitch calibration from the audio itself, in two stages.

        1. A wide search (+-7 semitones). The most common whole-semitone offset of the instrument (a library whose note names are
           transposed) moves every root.
        2. A narrow search (+-1.5 semitones) around the corrected root gives each sample's detune in cents.
        A sample whose narrow search pins to the edge is left as labelled and counted as `unverified`: autocorrelation is unreliable on
        very soft or inharmonic notes, so nothing is dropped or changed on weak evidence."""
        wide = [(e[0] - s['rootMidi']) for s, e in zip(samples, estimates) if e and e[0] is not None and 'rootMidi' in s]
        if not wide:
            return
        counts = {}
        for error in wide:
            counts[round(error)] = counts.get(round(error), 0) + 1
        best = max(counts, key=lambda k: (counts[k], -abs(k)))
        shift = best if best != 0 and counts[best] >= 0.5 * len(wide) else 0
        if shift:
            self.pitch_flags.append(f'{instrument_id}: roots moved by {shift:+d} semitones (measured on {counts[best]}/{len(wide)} samples)')
        unverified = 0
        for sample, estimate in zip(samples, estimates):
            if not estimate or 'rootMidi' not in sample:
                continue
            sample['rootMidi'] += shift
            narrow = expansion_check.estimate_midi(estimate[1], sample['rootMidi'], 1.5)
            cents = None if narrow is None else (narrow - sample['rootMidi']) * 100
            if cents is None or abs(cents) > 135:
                unverified += 1
            elif 6 <= abs(cents) <= 80:
                sample['detune'] = round(cents)
        self.unverified[instrument_id] = unverified

    @staticmethod
    def layer_names(specs):
        count = max(spec['layer'] for spec in specs) + 1
        return ['single'] if count == 1 else (['soft', 'strong'] if count == 2 else ['soft', 'medium', 'hard'][:count])

    @staticmethod
    def audio_info(path):
        rate, channels, duration = probe(path)
        return {'frames': round(duration * rate), 'channels': channels, 'sampleRate': rate}

    @staticmethod
    def gains(definition, measured, drum):
        """Per-sample gain: drums by peak (class target, softer layers keep their natural offset), pitched by RMS evened across the range."""
        if drum:
            hits = {}
            for index, (spec, *_rest) in enumerate(measured):
                hits.setdefault(spec['hit'], []).append(index)
            gains = [0.0] * len(measured)
            for hit, indexes in hits.items():
                peaks = {i: measured[i][5] for i in indexes}
                loudest = max(peaks.values())
                target = DRUM_PEAK_DB.get(hit, DRUM_DEFAULT_PEAK) + definition.get('drumTrim', {}).get(hit, 0)
                for i in indexes:
                    offset = max(peaks[i] - loudest, -9.0)
                    gains[i] = target + offset - peaks[i]
            return gains
        layers = {}
        for index, (spec, *_rest) in enumerate(measured):
            layers.setdefault(spec['layer'], []).append(index)
        medians = {layer: statistics.median(measured[i][4] for i in indexes) for layer, indexes in layers.items()}
        top = max(medians.values())
        target = definition.get('rms', PITCHED_RMS_DB)
        gains = [0.0] * len(measured)
        for layer, indexes in layers.items():
            wanted = target + max(medians[layer] - top, -6.0) * 0.6
            for i in indexes:
                gain = wanted - measured[i][4]
                gain = max(min(gain, 12.0), -18.0)
                gains[i] = min(gain, PEAK_LIMIT_DB - measured[i][5])
        return gains

    def document(self, revision='r15-1'):
        return {'id': 'thaikeyboard-core-r15', 'revision': revision, 'instruments': self.instruments,
                'provenance': self.provenance, 'sources': self.sources}


def run(ctx, recipes, out_dir, work_dir, manifest, only=None, jobs=4):
    builder = Builder(ctx, out_dir, work_dir)
    selected = [r for r in recipes if not only or r['id'] in only]
    failures = []

    def one(recipe):
        try:
            return recipe['build'](ctx)
        except Exception as error:  # a broken recipe is reported, the rest still builds
            failures.append((recipe['id'], f'{type(error).__name__}: {error}'))
            return None

    with ThreadPoolExecutor(max_workers=jobs) as pool:
        definitions = [d for d in pool.map(one, selected) if d]
    for definition in definitions:
        try:
            builder.add(definition)
            print(f"  {definition['id']}: {len(definition['samples'])} samples", flush=True)
        except Exception as error:
            failures.append((definition['id'], f'{type(error).__name__}: {error}'))
    if builder.pitch_flags:
        print('  pitch flags (not corrected):', *builder.pitch_flags[:60], sep='\n    ')
    print('  unverified pitch (count):', {k: v for k, v in builder.unverified.items() if v})
    for name, message in failures:
        print(f'  FAILED {name}: {message}')
    Path(manifest).write_text(json.dumps(builder.document(), indent=2, ensure_ascii=False) + '\n')
    return builder
