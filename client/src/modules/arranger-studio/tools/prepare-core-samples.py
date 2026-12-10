"""Prepare the sampled Core Sound Library. Preserve the pinned Stage 1 pack.

New engravings use MP3 to keep the web audition compact. The manifest records
lossless inputs, processing options, checksums and approximate decoded sizes.
"""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha1, sha256
import json
from pathlib import Path
import re
import shutil
import subprocess
from urllib.parse import quote


MODULE = Path(__file__).resolve().parent.parent
REPO = MODULE.parents[3]
MASTER = MODULE / 'audio-assets/master-pack.json'
STAGE1 = MODULE / 'style-authoring/voice-check/sample-pack.json'
MANIFEST = MODULE / 'style-authoring/core-sound-library/sampled.json'
VCSL = 'c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e'


def document(path):
    return json.loads(path.read_text())


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def original_url(repo, revision, name):
    return f'https://raw.githubusercontent.com/{repo}/{revision}/{quote(name)}'


def audio_info(path):
    result = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries',
                                      'stream=sample_rate,channels,duration', '-of', 'json', str(path)])
    stream = json.loads(result)['streams'][0]
    rate, channels = int(stream['sample_rate']), stream['channels']
    return {'frames': round(float(stream['duration']) * rate), 'channels': channels, 'sampleRate': rate}


def encode(origin, target, settings):
    seconds = settings['seconds']
    fade = settings['fade']
    filters = []
    if settings.get('highpass'):
        filters.append(f"highpass=f={settings['highpass']}")
    if fade:
        filters.append(f'afade=t=out:st={seconds-fade:.4f}:d={fade}')
    command = ['ffmpeg', '-v', 'error', '-y', '-i', str(origin), '-t', str(seconds), '-ar', '44100']
    if settings.get('trim'):
        command += ['-ss', str(settings['trim'])]
    if filters:
        command += ['-af', ','.join(filters)]
    subprocess.run(command + ['-c:a', 'libmp3lame', '-q:a', '4', str(target)], check=True)


class Builder:
    def __init__(self, output):
        self.output = output
        output.mkdir(parents=True, exist_ok=True)
        self.instruments = {}
        self.provenance = {}
        self.sources = {}
        self.jobs = {}

    def instrument(self, instrument_id, name, family, key_range=None, layers=('single',), *,
                   attack=None, release=None, drum_keys=None, round_robin=False):
        inst = {'kind': 'pitched' if key_range else 'drum', 'displayName': name, 'family': family,
                'revision': 'core-sampled-1', 'articulations': [], 'velocityLayers': layers, 'samples': []}
        if key_range:
            inst['keyRange'] = key_range
        if attack is not None:
            inst['attackSeconds'] = attack
        if release is not None:
            inst['releaseSeconds'] = release
        if drum_keys:
            inst['drumKeys'] = drum_keys
        if round_robin:
            inst['roundRobin'] = True
        self.instruments[instrument_id] = inst

    def source(self, key, repo, revision, license_id, credit, license_file='LICENSE'):
        self.sources[key] = {'credit': credit, 'url': f'https://github.com/{repo}', 'revision': revision,
                             'license': license_id, 'licenseUrl': original_url(repo, revision, license_file)}

    def sample(self, instrument, src_file, sample, provenance, expected_sha=None, git_blob=None, settings=None):
        self.instruments[instrument]['samples'].append(sample)
        self.jobs.setdefault(sample['file'], (src_file, provenance, expected_sha, git_blob, settings))

    def write(self, file, src_file, provenance, expected_sha, git_blob, settings):
        source_bytes = src_file.read_bytes()
        sha = sha256(source_bytes).hexdigest()
        if expected_sha and sha != expected_sha:
            raise ValueError(f'Checksum mismatch for {src_file}')
        if git_blob and sha1(f'blob {len(source_bytes)}\0'.encode() + source_bytes).hexdigest() != git_blob:
            raise ValueError(f'Git blob mismatch for {src_file}')
        target = self.output / file
        if settings:
            encode(src_file, target, settings)
        elif src_file.resolve() != target.resolve():
            shutil.copyfile(src_file, target)
        info = {**provenance, 'inputSha256': sha, 'sha256': digest(target), 'bytes': target.stat().st_size,
                **audio_info(target)}
        if settings:
            info['transforms'] = settings
            info['codec'] = 'MP3 44.1 kHz, libmp3lame VBR q4'
        return file, info

    def build(self):
        pending = list(self.jobs.items())
        with ThreadPoolExecutor(max_workers=6) as executor:
            self.provenance.update(executor.map(lambda job: self.write(job[0], *job[1]), pending))
        for inst in self.instruments.values():
            entries = [self.provenance[file] for file in dict.fromkeys(s['file'] for s in inst['samples'])]
            inst['sources'] = sorted({entry['source'] for entry in entries})
            inst['articulations'] = sorted({s.get('articulation', 'natural') for s in inst['samples']})
            inst['downloadBytes'] = sum(entry['bytes'] for entry in entries)
            inst['decodedBytesAt44100'] = sum(round(entry['frames'] * 44100 / entry['sampleRate']) * entry['channels'] * 4 for entry in entries)
            inst['loading'] = 'on-demand'
        return {'id': 'thaikeyboard-core', 'revision': '03d-1', 'instruments': self.instruments,
                'provenance': self.provenance, 'sources': self.sources}


def packs(builder, folder):
    stage1 = document(STAGE1)
    builder.sources.update(stage1['sources'])
    configs = {
        'piano': ('Grand Piano', 'piano', [21, 108], ('single',)),
        'organ': ('Drawbar Organ', 'organ', [52, 72], ('single',)),
        'guitar': ('Clean Electric Guitar', 'electric-guitar', [52, 74], ('soft', 'regular')),
        'bass': ('Fingered Electric Bass', 'bass', [33, 51], ('p', 'mp', 'mf', 'f')),
        'standard': ('Standard Kit', 'drums', None, ('soft/strong kick and snare',)),
        'dance': ('Dance Kit', 'drums', None, ('single',)),
    }
    standard_keys = {36: 'kick', 38: 'snare', 40: 'snare', 42: 'hi-hat-closed', 44: 'hi-hat-pedal', 45: 'low-tom',
                     46: 'hi-hat-open', 47: 'mid-tom', 49: 'crash', 54: 'tambourine'}
    dance_keys = {17: 'scratch-a', 18: 'scratch-b', 26: 'vinyl', 32: 'dance-snare', 42: 'dance-closed', 46: 'dance-open'}
    keys = {'standard': standard_keys, 'dance': dance_keys}
    piano_assets = MODULE.parent / 'piano-academy/audio-assets'
    tuning = {int(m[0]): float(m[1]) for m in re.findall(r'(\d+):\s*(-?[\d.]+)', (piano_assets / 'tuning.ts').read_text())}
    for key, (name, family, note_range, layers) in configs.items():
        spec = stage1['instruments'][key]
        builder.instrument(key, name, family, note_range, layers, attack=spec.get('attackSeconds'),
                           release=spec.get('releaseSeconds'), drum_keys=keys.get(key), round_robin=key in ('standard', 'guitar'))
        if key == 'piano':
            continue  # Use a trimmed bank below to avoid decoding long archival decays into memory.
        for s in spec['samples']:
            name = s['file']
            meta = stage1['provenance'][name]
            builder.sample(key, folder / name, s, {**meta, 'inputArchive': 'MT-05V2.03C Stage 1 sample assets'}, meta['sha256'])
    for midi in (*range(21, 106, 6), 108):
        origin = piano_assets / f'{midi}.mp3'
        if not origin.is_file():
            continue
        file = f'core-grand-piano-{midi}.mp3'
        relative = origin.relative_to(REPO).as_posix()
        seconds = 5.6 if midi < 45 else 4.8 if midi < 81 else 3.6
        builder.sample('piano', origin, {'id': f'piano-{midi}', 'file': file, 'rootMidi': midi, 'detune': tuning[midi],
                       'lowVelocity': 1, 'highVelocity': 127}, {'source': 'sal', 'originalPath': relative,
                       'sourceUrl': original_url('thaikeyboard178-art/thaikeyboard-music-platform', '8d960db691aee07c9efff226f468ee6bff9ceb9b', relative)},
                       settings={'seconds': seconds, 'fade': .24})

    master = document(MASTER)
    master_root = MASTER.parent / 'master'
    sources = {'nylon-acoustic': 'freepats-nylon', 'hand-percussion': 'vcsl', 'viola-ensemble': 'vsco-viola'}
    for s in master['samples']:
        key = sources[s['instrumentId']]
        if key not in builder.sources:
            provenance = next(x for x in master['sources'] if x['instrumentId'] == s['instrumentId'])
            builder.source(key, s['repository'], s['revision'], provenance['license'], provenance['author'])
    builder.instrument('nylon-guitar', 'Nylon Guitar', 'acoustic-guitar', [46, 76], ('finger-plucked',), release=0.095)
    builder.instrument('viola-ensemble', 'Viola Ensemble', 'strings', [53, 78], ('soft', 'strong'), attack=0.018, release=0.24)
    builder.instrument('standard-percussion', 'Standard Percussion', 'percussion', layers=('soft', 'accent'),
                       drum_keys={54: 'tambourine', 69: 'cabasa', 82: 'shaker'}, round_robin=True)
    inst_ids = {'nylon-acoustic': 'nylon-guitar', 'viola-ensemble': 'viola-ensemble', 'hand-percussion': 'standard-percussion'}
    fields = ['id', 'file', 'rootMidi', 'hit', 'lowVelocity', 'highVelocity', 'detune', 'gainDb']
    for s in master['samples']:
        key = inst_ids[s['instrumentId']]
        data = {field: s[field] for field in fields if field in s}
        codec = (5.2, .25) if key == 'viola-ensemble' else (2.4, .06) if key == 'nylon-guitar' else None
        if codec:
            data['file'] = f'core-{s["id"]}.mp3'
        meta = {'source': sources[s['instrumentId']], 'originalPath': s['sourcePath'], 'sourceUrl': s['url'],
                'sourceSha256': s['sourceSha256'], 'inputPath': f'client/src/modules/arranger-studio/audio-assets/master/{s["file"]}'}
        builder.sample(key, master_root / s['file'], data, meta, s['sha256'], settings=({'seconds': codec[0], 'fade': codec[1]} if codec else None))
    return standard_keys


def legacy(builder, assets, lock_path, standard_keys):
    lock = document(lock_path)
    for key, dest in [('rhodes', 'jrhodes'), ('steel', 'meta-steel'), ('green', 'green-staccato'), ('rusty', 'rusty-rock')]:
        src = lock['sources'][key]
        license_file = 'systems/instruments/meta-steel-guitar/LICENSE' if key == 'steel' else 'LICENSE'
        builder.source(dest, src['repo'], src['revision'], src['license'], src['name'], license_file)
    builder.instrument('rhodes', 'Rhodes Mark I', 'electric-piano', [28, 96], ('p', 'mf', 'f'), release=0.155)
    builder.instrument('steel-guitar', 'Steel String Guitar', 'acoustic-guitar', [61, 79], ('p', 'mf', 'f'), release=0.105)
    builder.instrument('electric-muted', 'Muted Electric Guitar (staccato)', 'electric-guitar', [50, 77], ('single',),
                       release=0.042, round_robin=True)
    builder.instrument('rock-kit', 'Rock Kit', 'drums', layers=('soft', 'medium', 'hard'),
                       drum_keys={**standard_keys, 37: 'side-stick'}, round_robin=True)
    rock_src = {'kick': 'kick', 'snare': 'snare', 'closed-hat': 'hi-hat-closed', 'open-hat': 'hi-hat-open', 'side-stick': 'side-stick'}
    steel = {}
    for s in lock['files']:
        if s.get('bank') == 'steel' and s['root'] in (64, 67, 69, 72, 76):
            # Choose one consistent fingering for each physical root; preserve all three strikes.
            cursor = (s['root'], s['velocity'])
            if cursor not in steel or s['string'] < steel[cursor]['string']:
                steel[cursor] = s
    percussion = {'cabasa-rub': ('cabasa', {46: (1, 76), 96: (77, 127)})}
    for s in lock['files']:
        bank = s.get('bank')
        key = None
        if bank == 'rhodes' and s['root'] in (29, 35, 40, 45, 50, 55, 59, 65, 71, 76, 81, 86, 91, 96):
            mid = 84 if s['root'] <= 65 else 60
            strong = 120 if s['root'] < 81 else 104
            selected = {36: (1, 56), mid: (57, 95), strong: (96, 127)}
            if s['velocity'] in selected:
                key, source, duration, fade = 'rhodes', 'jrhodes', 4.2 if s['root'] < 71 else 3.6, .20
                lo, hi = selected[s['velocity']]
        elif bank == 'steel' and steel.get((s['root'], s['velocity'])) == s:
            key, source, duration, fade = 'steel-guitar', 'meta-steel', 2.5, .09
            lo, hi = {46: (1, 58), 72: (59, 87), 100: (88, 127)}[s['velocity']]
        elif bank == 'electric-staccato' and s['root'] in (53, 57, 60, 64, 67, 71, 74):
            key, source, duration, fade = 'electric-muted', 'green-staccato', .65, .06
            lo, hi = 1, 127
        elif s['source'] == 'rusty' and bank in rock_src:
            key, source, duration, fade = 'rock-kit', 'rusty-rock', 2.15 if bank in ('kick', 'snare', 'open-hat') else .58, .045
            lo, hi = {42: (1, 55), 72: (56, 87), 101: (88, 127)}[s['velocity']]
        elif s['source'] == 'vcsl' and bank in percussion:
            key, source, duration, fade = 'standard-percussion', 'vcsl', .85, .05
            lo, hi = percussion[bank][1][s['velocity']]
        if key is None:
            continue
        origin = assets / s['file']
        id_ = 'core-' + origin.stem.lower()
        file = id_ + '.mp3'
        data = {'id': id_, 'file': file, 'lowVelocity': lo, 'highVelocity': hi}
        if key == 'rock-kit':
            hit = rock_src[bank]
            data['hit'] = hit
            if hit == 'hi-hat-open':
                data['chokeGroup'] = 'rock-hat'
            elif hit == 'hi-hat-closed':
                data['cutsChokeGroup'] = 'rock-hat'
        elif key == 'standard-percussion':
            data['hit'] = percussion[bank][0]
        else:
            data['rootMidi'] = s['root']
        src = lock['sources'][s['source']]
        provenance = {'source': source, 'originalPath': s['path'], 'gitBlob': s['gitBlob'],
                      'inputArchive': 'MT-05.03C.2 sample-assets checkpoint', 'inputPath': s['file'],
                      'sourceUrl': original_url(src['repo'], src['revision'], s['path'])}
        builder.sample(key, origin, data, provenance, git_blob=s['gitBlob'], settings={'seconds': duration, 'fade': fade})
    for sample in builder.instruments['standard']['samples']:
        if sample['hit'] in ('hi-hat-pedal', 'low-tom', 'mid-tom', 'crash', 'tambourine'):
            builder.instruments['rock-kit']['samples'].append({**sample, 'cutsChokeGroup': 'rock-hat'} if sample['hit'] == 'hi-hat-pedal' else sample)


def vcsl(builder, source):
    lock = document(source / 'vcsl-acquired.json')
    if lock['revision'] != VCSL:
        raise ValueError('Unexpected VCSL revision')
    ranges = {60: 'bongo-high', 61: 'bongo-low', 62: 'conga-muted', 63: 'conga-high', 64: 'conga-low',
              56: 'cowbell', 73: 'guiro-short', 74: 'guiro-long', 75: 'claves'}
    builder.instrument('latin-percussion', 'Latin Percussion', 'percussion', layers=('soft', 'accent'), drum_keys=ranges)
    builder.instrument('bright-piano', 'Bright Piano (Kawai)', 'piano', [33, 99], ('soft', 'hard'), release=0.145)
    for s in lock['items']:
        piano = s['bank'] == 'bright-piano'
        if piano and s['key'] == 'C7':
            continue  # Soft legacy take has poor signal-to-noise. Keep C6 as the upper anchor.
        key = s['key']
        file = Path(s['file']).with_suffix('.mp3').name
        sample = {'id': Path(file).stem, 'file': file, 'lowVelocity': s['lowVelocity'], 'highVelocity': s['highVelocity']}
        processed = {'seconds': 4.4 if piano else 1.3, 'fade': .23 if piano else .06}
        if piano:
            cents = {'C1': -12, 'C2': -7, 'A2': -5, 'C3': -3, 'G3': -3, 'D4': -2, 'A4': -2, 'C5': -2, 'C6': 0}
            sample.update(rootMidi=(int(key[1]) + 2) * 12 + {'C': 0, 'D': 2, 'G': 7, 'A': 9}[key[0]], detune=cents[key])
            processed['highpass'] = 27
        else:
            sample['hit'] = key
        provenance = {'source': 'vcsl', 'sourceUrl': s['url'], 'originalPath': s['originalPath'], 'gitBlob': s['gitBlob'], 'sourceSha256': s['sourceSha256']}
        builder.sample(s['bank'], source / s['file'], sample, provenance, s['sourceSha256'], s['gitBlob'], processed)


def additional_guitars(builder, source):
    for key in ('nylon-guitar', 'steel-guitar'):
        builder.instruments[key]['keyRange'][0] = 40
    for s in document(source / 'guitar-acquired.json'):
        file = 'core-' + Path(s['file']).with_suffix('.mp3').name.lower()
        sample = {'id': Path(file).stem, 'file': file, 'rootMidi': s['rootMidi'],
                  'lowVelocity': s['lowVelocity'], 'highVelocity': s['highVelocity']}
        provenance = {'source': s['source'], 'sourceUrl': s['url'], 'originalPath': s['originalPath'],
                      'gitBlob': s['gitBlob'], 'sourceSha256': s['sourceSha256']}
        builder.sample(s['instrument'], source / s['file'], sample, provenance, s['sourceSha256'], s['gitBlob'],
                       settings={'seconds': 2.5, 'fade': .09})


def merge_winds(data, output, folder):
    wind = document(folder / 'wind-prepared.json')
    for key in ('instruments', 'sources'):
        for id_, supplement in wind[key].items():
            if id_ in data[key] and data[key][id_] != supplement:
                raise ValueError(f'Duplicate {key} {id_}')
            data[key][id_] = supplement
    for filename, meta in wind['provenance'].items():
        path = folder / filename
        if digest(path) != meta['sha256']:
            raise ValueError(f'Checksum mismatch for {path}')
        shutil.copyfile(path, output / filename)
        data['provenance'][filename] = meta
    for instrument in wind['instruments'].values():
        rows = [data['provenance'][sample['file']] for sample in instrument['samples']]
        instrument['downloadBytes'] = sum(row['bytes'] for row in rows)
        instrument['decodedBytesAt44100'] = sum(row['frames'] * row['channels'] * 4 for row in rows)
        instrument['loading'] = 'on-demand'
        instrument['articulations'] = sorted({sample.get('articulation', 'natural') for sample in instrument['samples']})


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--stage1-assets', type=Path, required=True)
    parser.add_argument('--gate2-assets', type=Path, required=True)
    parser.add_argument('--gate2-lock', type=Path, required=True)
    parser.add_argument('--vcsl-source', type=Path, required=True)
    parser.add_argument('--wind-prepared', type=Path)
    parser.add_argument('--manifest', type=Path, default=MANIFEST)
    args = parser.parse_args()
    builder = Builder(args.output)
    standard_keys = packs(builder, args.stage1_assets)
    legacy(builder, args.gate2_assets, args.gate2_lock, standard_keys)
    vcsl(builder, args.vcsl_source)
    additional_guitars(builder, args.vcsl_source)
    data = builder.build()
    if args.wind_prepared:
        merge_winds(data, args.output, args.wind_prepared)
    args.manifest.parent.mkdir(parents=True, exist_ok=True)
    args.manifest.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    print(len(data['instruments']), 'instruments,', len(data['provenance']), 'sample files,',
          sum(s['bytes'] for s in data['provenance'].values()), 'encoded bytes')


if __name__ == '__main__':
    main()
