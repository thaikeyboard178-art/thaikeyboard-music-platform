"""Stage a static Style Import Lab build with its pinned, browser-local Python runtime."""
from argparse import ArgumentParser
from hashlib import sha256, sha512
from io import BytesIO
import json
from pathlib import Path
import shutil
import tarfile
from urllib.request import urlopen


PYODIDE_VERSION = '0.27.7'
PYODIDE_ARCHIVE = f'pyodide-{PYODIDE_VERSION}.tgz'
PYODIDE_DIGEST = '45449526585075f59f80ef615470a25e81be9d5650452e43f45ce0a4b27f55c80604b4802a83cbf244e23a29316c7426d6444849e59405dba51203b6eaaa5244'
LICENSE_DIGEST = '1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5'
RUNTIME_FILES = ('pyodide.mjs', 'pyodide.asm.js', 'pyodide.asm.wasm', 'pyodide-lock.json', 'python_stdlib.zip')
MATERIAL = Path(__file__).resolve().parent.parent


def fetch_pinned(cache, filename, url, digest, checksum):
    path = cache / filename
    if path.is_file():
        payload = path.read_bytes()
    else:
        with urlopen(url, timeout=20) as remote:
            payload = remote.read(16 * 1024 * 1024 + 1)
    if checksum(payload).hexdigest() != digest:
        raise ValueError(f'Checksum mismatch for {filename}.')
    if not path.is_file():
        cache.mkdir(parents=True, exist_ok=True)
        path.write_bytes(payload)
    return payload


def copy_runtime(cache, output):
    url = f'https://registry.npmjs.org/pyodide/-/{PYODIDE_ARCHIVE}'
    payload = fetch_pinned(cache, PYODIDE_ARCHIVE, url, PYODIDE_DIGEST, sha512)
    license_text = fetch_pinned(cache, 'PYODIDE-LICENSE', f'https://raw.githubusercontent.com/pyodide/pyodide/{PYODIDE_VERSION}/LICENSE', LICENSE_DIGEST, sha256)
    output.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=BytesIO(payload), mode='r:gz') as archive:
        for filename in RUNTIME_FILES:
            with archive.extractfile(f'package/{filename}') as source:
                (output / filename).write_bytes(source.read())
    (output / 'LICENSE').write_bytes(license_text)
    (output / 'SOURCE.txt').write_text(f'Pyodide {PYODIDE_VERSION} (MPL-2.0)\n{url}\nSHA-512 {PYODIDE_DIGEST}\n')


def core_manifest():
    folder = MATERIAL / 'style-authoring/core-sound-library'
    pack = {'schemaVersion': 1, 'id': 'core-sound-library', 'revision': '1', 'loading': 'on-demand',
            'instruments': {}, 'provenance': {}, 'sources': {}}
    for name in ('sampled', 'synthesized'):
        part = json.loads((folder / f'{name}.json').read_text())
        for key in ('instruments', 'provenance', 'sources'):
            collisions = pack[key].keys() & part[key].keys()
            if collisions:
                raise ValueError(f'Duplicate {key} in Core Sound Library: {sorted(collisions)}')
            pack[key].update(part[key])
    references = {sample['file'] for instrument in pack['instruments'].values() for sample in instrument['samples']}
    if references != pack['provenance'].keys():
        raise ValueError('Core Sound Library contains missing or unreferenced sample metadata.')
    return pack


def copy_core_assets(samples, output):
    pack = core_manifest()
    assets = output / 'assets'
    assets.mkdir(parents=True, exist_ok=True)
    for filename, provenance in pack['provenance'].items():
        if Path(filename).name != filename:
            raise ValueError(f'Invalid sample filename {filename!r}.')
        payload = (samples / filename).read_bytes()
        if len(payload) != provenance['bytes'] or sha256(payload).hexdigest() != provenance['sha256']:
            raise ValueError(f'Checksum mismatch for Core Sound Library sample {filename}.')
        (assets / filename).write_bytes(payload)
    (output / 'sample-pack.json').write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n')
    lines = ['# THAIKEYBOARD · Core Sound Library 1', '', 'Bộ mẫu kiểm chứng MT-05V2.03D. Mẫu có thể được chọn vùng MIDI/lực, chuyển sample rate, rút đuôi, làm vòng sustain hoặc tổng hợp nguyên bản. Chi tiết và checksum từng tệp trong sample-pack.json.', '']
    license_urls = {'CC0-1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
                    'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/',
                    'CC-BY-3.0': 'https://creativecommons.org/licenses/by/3.0/'}
    for source in pack['sources'].values():
        details = [source[key] for key in ('credit', 'revision', 'license', 'url')]
        if source['license'] in license_urls:
            details.append(license_urls[source['license']])
        lines.append('- ' + ' · '.join(details))
    (output / 'CREDITS.md').write_text('\n'.join(lines) + '\n')


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('build_dir', type=Path)
    parser.add_argument('core_assets', type=Path)
    parser.add_argument('--cache-dir', type=Path, default=Path.home() / '.cache/thaikeyboard-style-import-lab')
    args = parser.parse_args()
    output = args.build_dir
    if not (output / 'index.html').is_file():
        parser.error('Run the Vite Lab build before staging static assets.')
    try:
        copy_runtime(args.cache_dir, output / 'pyodide')
        copy_core_assets(args.core_assets, output)
        source = output / 'parser'
        source.mkdir(parents=True, exist_ok=True)
        for filename in ('style_midi.py', 'style_source.py', 'sff-lab-import.py'):
            shutil.copyfile(Path(__file__).with_name(filename), source / filename)
        plan = json.loads((MATERIAL / 'style-authoring/import-plans/funk-pop-rock-reference.json').read_text())
        (source / 'voice-catalog.json').write_text(json.dumps(plan['voiceCatalog'], ensure_ascii=False) + '\n')
        fixtures = output / 'fixtures'
        fixtures.mkdir(parents=True, exist_ok=True)
        for dialect in ('sff1', 'sff2', 'lantern-waltz'):
            filename = f'lab-original-{dialect}.sty'
            shutil.copyfile(MATERIAL / 'style-lab/fixtures' / filename, fixtures / filename)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(f'Static Lab ready at {output}')


if __name__ == '__main__':
    main()
