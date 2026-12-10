"""Read PPQ MIDI and SFF containers. Decoded vendor events stay in memory."""
from collections import Counter, defaultdict
from dataclasses import dataclass
from hashlib import sha256
from statistics import median

from style_midi import Event, Note, chunks, paired_notes, read_midi


@dataclass(frozen=True)
class SourceSection:
    name: str
    start: int
    end: int


@dataclass(frozen=True)
class StyleSource:
    format: str
    smf_type: int
    ppq: int
    sha256: str
    events: tuple[Event, ...]
    notes: tuple[Note, ...]
    sections: tuple[SourceSection, ...]
    names: dict[int, str]
    casm: dict
    unsupported_chunks: tuple[str, ...]


def bits(field, count):
    value = int.from_bytes(field, 'big')
    return [position for position in range(count) if value & (1 << position)]


def decode_region(raw):
    ntr, ntt, high_key, low, high, rtr = raw
    return {'ntr': ntr, 'ntt': ntt & 127, 'bass': bool(ntt & 128),
            'highKey': high_key, 'noteLimit': [low, high], 'rtr': rtr}


def read_casm(data):
    result = {}
    for form, payload in chunks(data):
        if form != b'CSEG':
            raise ValueError(f'Unsupported CASM group {form!r}')
        children = list(chunks(payload))
        if sum(kind == b'Sdec' for kind, _ in children) != 1:
            raise ValueError('CASM group must have exactly one Sdec')
        names = dict(children)[b'Sdec'].decode('ascii').split(',')
        rules, unsupported = [], []
        for tag, raw in children:
            if tag == b'Sdec':
                continue
            if tag != b'Ctb2' or len(raw) < 40:
                unsupported.append(tag.decode('ascii', errors='replace'))
                continue
            rules.append({'source': raw[0] + 1, 'destination': raw[9] + 1,
                          'roleLabel': raw[1:9].decode('ascii', errors='replace').strip(),
                          'enabledRootBits': bits(raw[11:13], 12), 'enabledChordBits': bits(raw[13:18], 34),
                          'sourceRoot': raw[18], 'sourceChordType': raw[19], 'centralBounds': list(raw[20:22]),
                          'regions': {name: decode_region(raw[offset:offset + 6]) for name, offset in
                                      (('low', 22), ('central', 28), ('high', 34))}})
        for name in names:
            if name in result:
                raise ValueError(f'Duplicate CASM entry for {name!r}')
            result[name] = {'rules': rules, 'unsupportedRules': sorted(set(unsupported))}
    return result


def import_style(data: bytes) -> StyleSource:
    ppq, events, trailing = read_midi(data)
    events = tuple(sorted(events, key=lambda e: (e.tick, e.track)))
    protocol = {'SFF1', 'SFF2', 'SInt'}
    marker_events = [(e.tick, e.data.decode('utf-8', errors='replace')) for e in events
                     if e.status == 255 and e.kind == 6]
    names = {e.track: e.data.decode('utf-8', errors='replace') for e in events
             if e.status == 255 and e.kind == 3 and e.tick == 0}
    tags = dict(trailing)
    if len(tags) != len(trailing):
        raise ValueError('Duplicate trailing chunk')
    marker_names = {name for _, name in marker_events}
    if 'SFF2' in marker_names:
        format_name = 'SFF GE'
    elif 'SFF1' in marker_names or b'CASM' in tags:
        format_name = 'SFF'
    else:
        format_name = 'SMF'
    end = max((e.tick for e in events), default=0)
    markers = [(tick, name) for tick, name in marker_events if name not in protocol]
    if not markers:
        markers = [(0, 'Full MIDI')]
    intervals = tuple(SourceSection(name, tick, next_tick) for (tick, name), (next_tick, _) in
                      zip(markers, markers[1:] + [(end, '')]) if tick < next_tick)
    return StyleSource(format_name, int.from_bytes(data[8:10], 'big'), ppq, sha256(data).hexdigest(), events, tuple(paired_notes(events)),
                       intervals, names, read_casm(tags[b'CASM']) if b'CASM' in tags else {},
                       tuple(tag.decode('ascii', errors='replace') for tag in tags if tag != b'CASM'))


def section_metadata(source, section):
    """Find the tempo and meter at a marker, and any changes that occur inside the section."""
    tempo, meter = 500000, (4, 4)
    changes = []
    for event in source.events:
        if event.tick >= section.end:
            break
        if event.status != 255 or event.kind not in (81, 88):
            continue
        if event.kind == 81:
            if len(event.data) != 3 or not int.from_bytes(event.data, 'big'):
                raise ValueError('Invalid MIDI tempo')
            field, value = 'tempo', int.from_bytes(event.data, 'big')
        else:
            if len(event.data) != 4 or not event.data[0] or event.data[1] > 7:
                raise ValueError('Invalid MIDI time signature')
            field, value = 'meter', (event.data[0], 1 << event.data[1])
        if event.tick <= section.start:
            if field == 'tempo':
                tempo = value
            else:
                meter = value
        elif value != (tempo if field == 'tempo' else meter):
            changes.append({'tick': event.tick - section.start, 'field': field, 'value': value})
    return tempo, meter, changes


def track_voices(source, section):
    """Track-index/channel voice histories. Same-tick setup order is retained."""
    bank_select = defaultdict(lambda: [None, None])
    patches = defaultdict(lambda: (None, None, None))
    voices = defaultdict(set)
    controls = defaultdict(Counter)
    for e in source.events:
        if e.tick >= section.end:
            break
        if not 128 <= e.status < 240:
            continue
        key = f'{e.track}:{(e.status & 15) + 1}'
        in_section = e.tick >= section.start
        if e.kind == 11:
            if e.data[0] in (0, 32):
                bank_select[key][int(e.data[0] == 32)] = e.data[1]
            elif in_section:
                controls[key][f'CC{e.data[0]}'] += 1
        elif e.kind == 12:
            patches[key] = (*bank_select[key], e.data[0])
        elif e.kind == 9 and e.data[1] and in_section:
            voices[key].add(patches[key])
        elif e.kind in (10, 13, 14) and in_section:
            controls[key][{10: 'poly-pressure', 13: 'channel-pressure', 14: 'pitch-bend'}[e.kind]] += 1
    return voices, controls


def section_notes(source, section):
    return [n for n in source.notes if section.start <= n.start < section.end]


def summary(values):
    return [min(values), median(values), max(values)]


def analyze_style(source: StyleSource, voice_catalog=None):
    catalog = voice_catalog or {}
    result = {'format': source.format, 'smfType': source.smf_type, 'sha256': source.sha256, 'ppq': source.ppq,
              'eventCount': len(source.events), 'noteCount': len(source.notes),
              'unsupportedChunks': source.unsupported_chunks, 'sections': []}
    for section in source.sections:
        tempo, meter, changes = section_metadata(source, section)
        casm = source.casm.get(section.name, {'rules': [], 'unsupportedRules': []})
        rules = defaultdict(list)
        for rule in casm['rules']:
            rules[rule['source']].append(rule)
        rows, channels = [], defaultdict(list)
        for note in section_notes(source, section):
            channels[(note.track, note.channel)].append(note)
        voices, controls = track_voices(source, section)
        bar_ticks = source.ppq * 4 * meter[0] / meter[1]
        for (track, channel), notes in sorted(channels.items()):
            selector = f'{track}:{channel}'
            voice_sets = sorted(voices[selector], key=str)
            voice_labels = [catalog.get('/'.join(map(str, voice))) for voice in voice_sets]
            grid = source.ppq / 4
            offsets = [(n.start - section.start) % grid for n in notes]
            attacks = defaultdict(list)
            for n in notes:
                attacks[int((n.start - section.start) / grid + .5)].append(n.start)
            spreads = [max(ticks) - min(ticks) for ticks in attacks.values() if max(ticks) > min(ticks)]
            rows.append({'selector': selector, 'trackName': source.names.get(track),
                          'sourceChannel': channel, 'destinationChannels': sorted({r['destination'] for r in rules[channel]}),
                          'roleLabels': sorted({r['roleLabel'] for r in rules[channel]}),
                          'bankAndProgram0': voice_sets, 'voices': voice_labels, 'noteCount': len(notes),
                          'midiRange': [min(n.pitch for n in notes), max(n.pitch for n in notes)],
                          'velocityMinMedianMax': summary([n.velocity for n in notes]),
                          'gateTicksMinMedianMax': summary([n.end - n.start for n in notes]),
                          'nearest16thDistanceTicksMinMedianMax': summary([min(v, grid - v) for v in offsets]),
                          'articulationEvidence': {'subdivisionCounts': dict(Counter(slot % 4 for slot in attacks)),
                                                   'spreadClusters': len(spreads),
                                                   'spreadTicksMinMedianMax': summary(spreads) if spreads else None},
                          'controllerEvents': dict(controls[selector])})
        result['sections'].append({'name': section.name, 'startTick': section.start, 'endTick': section.end,
                                   'bars': (section.end - section.start) / bar_ticks, 'meter': meter,
                                   'bpm': round(60_000_000 / tempo, 3), 'timingChanges': changes,
                                   'tracks': rows, 'casm': casm, 'sysexCount': sum(e.status in (240, 247)
                                   and section.start <= e.tick < section.end for e in source.events),
                                   'carryIn': sum(n.start < section.start < n.end for n in source.notes),
                                   'carryOut': sum(n.end > section.end for n in section_notes(source, section))})
    return result
