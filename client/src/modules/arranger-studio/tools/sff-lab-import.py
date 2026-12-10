"""Read a local SFF/SMF file from stdin for the Style Import Lab."""
from argparse import ArgumentParser
from collections import Counter
from dataclasses import asdict
import json
from pathlib import Path
import sys

from style_source import analyze_style, import_style, section_notes


MAX_UPLOAD_BYTES = 8 * 1024 * 1024


def channel_controls(source, section, active):
    initial = {}
    window = []
    for event in source.events:
        if event.tick >= section.end:
            break
        if not 128 <= event.status < 240:
            continue
        channel = (event.status & 15) + 1
        if (event.track, channel) not in active:
            continue
        row = {'track': event.track, 'channel': channel, 'tick': event.tick}
        if event.kind == 11:
            row.update(kind='cc', number=event.data[0], value=event.data[1])
        elif event.kind == 12:
            row.update(kind='program', value=event.data[0])
        elif event.kind == 14:
            row.update(kind='pitch-bend', value=((event.data[1] << 7) | event.data[0]) - 8192)
        elif event.kind == 13:
            row.update(kind='channel-pressure', value=event.data[0])
        elif event.kind == 10:
            row.update(kind='poly-pressure', number=event.data[0], value=event.data[1])
        else:
            continue
        if event.tick < section.start:
            initial[event.track, channel, row['kind'], row.get('number')] = row
        else:
            window.append(row)
    return sorted(initial.values(), key=lambda row: row['tick']) + window


def lab_document(data, playback_authorized=False, catalog=None):
    source = import_style(data)
    report = analyze_style(source, catalog)
    report['playbackAuthorized'] = playback_authorized
    warnings = list(source.casm_warnings)
    if not playback_authorized:
        warnings.append('Chế độ phân tích. Xác nhận quyền dựng và nghe thử để xử lý nốt nhạc.')
    if source.unsupported_chunks:
        warnings.append(f'Chưa phát các khối mở rộng {", ".join(source.unsupported_chunks)}.')
    rules = Counter()
    sysex_sections = cross_section_notes = 0
    for section, row in zip(source.sections, report['sections'], strict=True):
        rules.update(row['casm']['unsupportedRules'])
        sysex_sections += bool(row['sysexCount'])
        cross_section_notes += bool(row['carryIn'] or row['carryOut'])
        for track in row['tracks']:
            names = [name for name in track['voices'] if name] or track['roleLabels']
            track['sourceName'] = ' / '.join(names) if names else track['trackName'] or f'Kênh {track["sourceChannel"]}'
        if playback_authorized:
            notes = section_notes(source, section)
            row['notes'] = [asdict(note) for note in notes]
            row['controls'] = channel_controls(source, section, {(note.track, note.channel) for note in notes})
    warnings.extend(f'{rule} chưa được hỗ trợ trong {count} section.' for rule, count in sorted(rules.items()))
    if sysex_sections:
        warnings.append(f'Có thông điệp SysEx chưa hỗ trợ ở {sysex_sections} section.')
    if cross_section_notes:
        warnings.append(f'Có nốt vượt ranh giới ở {cross_section_notes} section.')
    report['warnings'] = list(dict.fromkeys(warnings))
    return report


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--playback-authorized', action='store_true')
    parser.add_argument('--voice-catalog', type=Path, help='JSON dictionary or plan containing voiceCatalog')
    args = parser.parse_args()
    try:
        data = sys.stdin.buffer.read(MAX_UPLOAD_BYTES + 1)
        if not data or len(data) > MAX_UPLOAD_BYTES:
            raise ValueError('Tệp phải có dung lượng từ 1 byte đến 8 MiB.')
        catalog = None
        if args.voice_catalog:
            values = json.loads(args.voice_catalog.read_text())
            catalog = values.get('voiceCatalog', values)
        doc = lab_document(data, args.playback_authorized, catalog)
    except (ValueError, OSError) as error:
        sys.stderr.write(f'{error}\n')
        raise SystemExit(2) from None
    json.dump(doc, sys.stdout, ensure_ascii=False, separators=(',', ':'))
    sys.stdout.write('\n')


if __name__ == '__main__':
    main()
