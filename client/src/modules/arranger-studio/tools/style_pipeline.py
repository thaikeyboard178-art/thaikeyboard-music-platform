"""Map a decoded style to the current Studio Style v2 format."""
from collections import defaultdict
from fractions import Fraction
import re

from style_source import StyleSource, section_metadata, section_notes, track_voices

PPQ = 960
SECTIONS = ('intro', 'main-a', 'main-b', 'fill-a', 'fill-b', 'outro')


def section_map(source: StyleSource, mapping):
    if not mapping:
        raise ValueError('Map at least one section')
    if set(mapping) - set(SECTIONS):
        raise ValueError('Unknown destination section')
    by_name = defaultdict(list)
    for section in source.sections:
        by_name[section.name].append(section)
    output = {}
    for key, name in mapping.items():
        candidates = by_name[name]
        if len(candidates) != 1:
            raise ValueError(f'Source section {name!r} is missing or ambiguous')
        output[key] = candidates[0]
    return output


def casm_activation(rules, root_bit, chord_type_bit):
    """Filter at an explicit CASM mask position. Does not interpret chord names or Yamaha NTR/NTT/RTR."""
    if type(root_bit) is not int or not 0 <= root_bit < 12 or type(chord_type_bit) is not int or not 0 <= chord_type_bit < 34:
        raise ValueError('Invalid CASM mask position')
    active = [r for r in rules if root_bit in r['enabledRootBits'] and chord_type_bit in r['enabledChordBits']]
    bass_targets = [r['destination'] for r in active if r['regions']['central']['bass']]
    if len(bass_targets) != len(set(bass_targets)):
        raise ValueError('Overlapping conditional bass sources at the same destination')
    return active


def voice_map(voice_sets, selector, voices):
    if selector in voices.get('byTrack', {}):
        return voices['byTrack'][selector]
    if len(voice_sets) != 1:
        raise ValueError(f'Track {selector} has multiple programs, needs an explicit stable mapping')
    triple = next(iter(voice_sets))
    if None not in triple:
        key = '/'.join(map(str, triple))
        match = voices.get('byBank', {}).get(key)
        if match:
            return match
    raise ValueError(f'Track {selector} has no explicit voice mapping for {triple}')


def analyze_mapping(source, plan):
    """Expose mapping and CASM choices as metadata, never serializing the MIDI note sequence."""
    result = {}
    for dest, section in section_map(source, plan['sectionMap']).items():
        rules = source.casm.get(section.name, {}).get('rules', [])
        by_bass_target = defaultdict(list)
        for rule in rules:
            if rule['regions']['central']['bass']:
                by_bass_target[rule['destination']].append(rule)
        tracks, conflicts = [], []
        voice_sets, _ = track_voices(source, section)
        for selector, banks in sorted(voice_sets.items()):
            source_channel = int(selector.split(':')[1])
            rule_set = [r for r in rules if r['source'] == source_channel]
            try:
                instrument_id = voice_map(banks, selector, plan['voiceMap'])
            except ValueError as error:
                instrument_id = None
                conflicts.append(str(error))
            track = plan.get('trackLayout', {}).get(selector, {})
            tracks.append({'selector': selector, 'instrumentId': instrument_id, 'id': track.get('id'),
                           'role': track.get('role'), 'sourceChannel': source_channel,
                           'destinationChannels': sorted({r['destination'] for r in rule_set}),
                           'sourceChords': [list(pair) for pair in sorted({(r['sourceRoot'], r['sourceChordType']) for r in rule_set})]})
        groups = []
        for target, variants in by_bass_target.items():
            if len(variants) <= 1:
                continue
            counts = {'disjointCases': 0, 'silentCases': 0, 'conflicts': 0}
            for root in range(12):
                for bit in range(34):
                    try:
                        active = casm_activation(variants, root, bit)
                        counts['disjointCases' if active else 'silentCases'] += 1
                    except ValueError:
                        counts['conflicts'] += 1
            groups.append({'destination': target, 'sources': [r['source'] for r in variants], **counts})
        result[dest] = {'source': section.name, 'tracks': tracks, 'conditionalBass': groups, 'mappingIssues': conflicts}
    return result


def to_tick(tick, ppq):
    return (tick * PPQ + ppq // 2) // ppq


def unsupported_midi(source, through_tick):
    unsupported = set()
    for event in source.events:
        if event.tick >= through_tick:
            break
        if event.status in (240, 247):
            unsupported.add('SysEx')
        elif 128 <= event.status < 240:
            if event.kind in (10, 13, 14):
                unsupported.add('pressure/pitch bend')
            if event.kind == 11 and event.data[0] not in (0, 32):
                unsupported.add(f'CC{event.data[0]}')
    return sorted(unsupported)


def compile_event(note, event_id, rule, chord, overrides, start, end):
    overrides = overrides or {}
    mode = overrides.get('kind', rule['kind'])
    event = {'trackId': event_id, 'tick': start, 'durationTicks': end - start, 'velocity': note.velocity}
    articulation = overrides.get('articulation', rule.get('articulation'))
    if articulation:
        event['articulation'] = articulation
    if mode == 'hit':
        hit = overrides.get('hit', rule.get('hits', {}).get(str(note.pitch)))
        if not hit:
            raise ValueError(f'No drum/articulation mapping for MIDI {note.pitch} on {event_id}')
        return {**event, 'kind': 'hit', 'hit': hit}
    if mode in ('lead-to-next-bass', 'root-or-slash'):
        return {**event, 'kind': 'bass', 'choice': mode}
    if mode not in ('degree', 'bass-degree'):
        raise ValueError(f'Unsupported harmony role {mode!r} on {event_id}')
    if not chord:
        raise ValueError(f'Declare a source chord to import pitched track {event_id}')
    degree = overrides.get('degree', chord['degrees'].get(str((note.pitch - chord['rootMidi']) % 12)))
    if not isinstance(degree, str) or not re.fullmatch(r'[b#]?(?:[1-9]|1[0-3])', degree):
        raise ValueError(f'MIDI {note.pitch} has no valid degree on {event_id}')
    if mode == 'bass-degree':
        return {**event, 'kind': 'bass', 'choice': 'degree', 'degree': degree, 'sourceMidi': note.pitch}
    return {**event, 'kind': 'degree', 'degree': degree, 'sourceMidi': note.pitch}


def compile_style(source: StyleSource, plan, sound_pack=None):
    """Compile a claimed authorized plain SMF into validated authoring data for the existing engine."""
    if plan.get('rights') != 'project-owned-or-authorized':
        raise ValueError('Compilation requires a project-owned or authorized source plan')
    if source.format != 'SMF' or source.casm or source.unsupported_chunks:
        raise ValueError('SFF/CASM and additional vendor chunks are analysis-only in this compiler')
    mapped = section_map(source, plan['sectionMap'])
    if unhandled := unsupported_midi(source, max(section.end for section in mapped.values())):
        raise ValueError('Unsupported MIDI expression: ' + ', '.join(unhandled))
    sections = {name: {'patternBars': 1, 'events': []} for name in SECTIONS}
    layout, track_rules = plan['trackLayout'], plan['harmony']['tracks']
    tracks, clocks, timings = {}, set(), {}
    metadata = {key: plan['style'][key] for key in ('id', 'revision', 'title', 'soundPack')}
    if not all(isinstance(metadata[k], str) and metadata[k].strip() for k in ('id', 'revision', 'title')):
        raise ValueError('Invalid style identity')
    if sound_pack and any(sound_pack[k] != metadata['soundPack'][k] for k in ('id', 'revision')):
        raise ValueError('Wrong sound pack for this plan')
    for name, segment in mapped.items():
        tempo, meter, changes = section_metadata(source, segment)
        if changes:
            raise ValueError(f'Tempo/meter change inside {segment.name!r}')
        clocks.add((tempo, meter))
        bars = Fraction((segment.end - segment.start) * meter[1], source.ppq * 4 * meter[0])
        if bars.denominator != 1 or (name not in ('main-a', 'main-b') and bars != 1):
            raise ValueError(f'Section {name} cannot represent {bars} source bars')
        if any(n.start < segment.start < n.end for n in source.notes):
            raise ValueError(f'Note enters {segment.name!r} from outside its boundaries')
        voice_sets, _ = track_voices(source, segment)
        mappings = {}
        for selector, banks in voice_sets.items():
            if len(banks) != 1:
                raise ValueError(f'Program changes during notes on {selector} in {segment.name!r}')
            if selector not in layout:
                raise ValueError(f'Track {selector} has no layout entry')
            label = layout[selector]
            track_id = label['id']
            if not track_id or not label['role']:
                raise ValueError(f'Track {selector} requires ID and role')
            instrument = voice_map(banks, selector, plan['voiceMap'])
            if track_id in tracks and tracks[track_id][0] != selector:
                raise ValueError(f'Track ID reused by distinct sources: {track_id}')
            if track_id in tracks and tracks[track_id][1]['instrumentId'] != instrument:
                raise ValueError(f'Track {track_id} changes instrument between sections')
            if sound_pack and instrument not in sound_pack['instruments']:
                raise ValueError(f'Unknown Sound Library instrument {instrument}')
            track = {'id': track_id, 'role': label['role'], 'instrumentId': instrument}
            if 'label' in label:
                track['label'] = label['label']
            if track_id in plan.get('mixer', {}):
                track['defaultMix'] = plan['mixer'][track_id]
            rule = track_rules[track_id]
            if 'range' in rule:
                low, high = rule['range']
                if type(low) is not int or type(high) is not int or not 0 <= low <= high <= 127:
                    raise ValueError(f'Invalid register for {track_id}')
                track['range'] = rule['range']
            tracks[track_id] = (selector, track)
            mappings[selector] = (track_id, rule)
        authored = plan['harmony']
        chord = authored.get('sectionChords', {}).get(name, authored.get('sourceChord'))
        overrides = dict(authored.get('eventOverrides', {}).get(name, {}))
        events, prior_release = [], {}
        endpoint_error = gate_error = 0
        for note in section_notes(source, segment):
            if note.end > segment.end:
                raise ValueError(f'Note exits {segment.name!r} past its boundary')
            selector = f'{note.track}:{note.channel}'
            track_id, rule = mappings[selector]
            tick, release = note.start - segment.start, note.end - segment.start
            q_on, q_off = to_tick(tick, source.ppq), to_tick(release, source.ppq)
            if q_on >= q_off:
                raise ValueError(f'Note on {track_id} collapses at {PPQ} PPQ')
            event = compile_event(note, track_id, rule, chord, overrides.pop(f'{selector}:{tick}:{note.pitch}', None), q_on, q_off)
            if event['kind'] != 'hit':
                if name == 'intro' or 'range' not in rule or not rule['range'][0] <= note.pitch <= rule['range'][1]:
                    raise ValueError(f'Pitched event outside its register or in Intro: {track_id}, {note.pitch}')
                note_key = (track_id, note.pitch)
                if prior_release.get(note_key, 0) > q_on:
                    raise ValueError(f'Same-pitch overlap would be truncated by the engine: {track_id}, {note.pitch}')
                prior_release[note_key] = q_off
            if sound_pack:
                instrument = tracks[track_id][1]['instrumentId']
                if not any(s.get('articulation') == event.get('articulation')
                           and s['lowVelocity'] <= event['velocity'] <= s['highVelocity']
                           and (s.get('hit') == event['hit'] if event['kind'] == 'hit' else 'rootMidi' in s)
                           for s in sound_pack['instruments'][instrument]['samples']):
                    raise ValueError(f'Sound Library does not cover {track_id} at tick {q_on}')
            events.append(event)
            errors = q_on * source.ppq - tick * PPQ, q_off * source.ppq - release * PPQ
            endpoint_error = max(endpoint_error, *map(abs, errors))
            gate_error = max(gate_error, abs(errors[1] - errors[0]))
        if overrides:
            raise ValueError(f'Unmatched event override in {name}: {next(iter(overrides))}')
        if not events:
            raise ValueError(f'No notes in mapped section {name}')
        sections[name] = {'patternBars': int(bars), 'events': events}
        factor = tempo / (PPQ * source.ppq)
        timings[name] = {'eventCount': len(events), 'maxEndpointErrorMicros': round(endpoint_error * factor, 3),
                         'maxGateErrorMicros': round(gate_error * factor, 3)}
    if len(clocks) != 1:
        raise ValueError('The current Style v2 expects one tempo/meter across the mapped sections')
    tempo, meter = clocks.pop()
    return {'style': {**metadata, 'schemaVersion': 2, 'ppq': PPQ,
                      'defaultTempoBpm': round(60_000_000 / tempo, 3), 'meter': dict(zip(('numerator', 'denominator'), meter)),
                      'tracks': [t for _, t in tracks.values()], 'sections': sections},
            'report': {'timing': timings, 'unmappedDestinations': [name for name in SECTIONS if name not in mapped]}}
