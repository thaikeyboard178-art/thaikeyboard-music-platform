"""Synthetic MIDI fixtures with no vendor pattern data."""
from copy import deepcopy
from struct import pack
import unittest

from style_pipeline import analyze_mapping, casm_activation, compile_style
from style_source import analyze_style, import_style


def chunk(tag, payload):
    return tag + pack('>I', len(payload)) + payload


def vlq(value):
    out = [value & 127]
    while value >> 7:
        value >>= 7
        out.insert(0, (value & 127) | 128)
    return bytes(out)


def meta_marker(name):
    text = name.encode()
    return b'\xff\x06' + vlq(len(text)) + text


def track(events, end=15360):
    payload, pos = b'', 0
    for tick, event in sorted(events, key=lambda e: e[0]):
        payload += vlq(tick - pos) + event
        pos = tick
    return chunk(b'MTrk', payload + vlq(end - pos) + b'\xff\x2f\x00')


def smf(*tracks, suffix=b''):
    return chunk(b'MThd', pack('>HHH', int(len(tracks) > 1), len(tracks), 1920)) + b''.join(tracks) + suffix


def n(channel, pitch, start, end, velocity=88):
    return [(start, bytes((0x90 + channel - 1, pitch, velocity))), (end, bytes((0x80 + channel - 1, pitch, 0)))]


def voice(channel):
    cc = 0xb0 + channel - 1
    return [(0, bytes((cc, 0, 4))), (0, bytes((cc, 32, 5))), (0, bytes((0xc0 + channel - 1, 6)))]


def base_plan(section='Verse X'):
    return {'rights': 'project-owned-or-authorized', 'style': {'id': 'test', 'revision': '1', 'title': 'Test',
             'soundPack': {'id': 'sound', 'revision': '1'}}, 'sectionMap': {'main-b': section},
            'trackLayout': {}, 'voiceMap': {'byBank': {'4/5/6': 'same-guitar'}}, 'mixer': {},
            'harmony': {'sourceChord': {'symbol': 'Cmaj7', 'rootMidi': 60, 'degrees': {'0': '1', '4': '3'}}, 'tracks': {}}}


def add_track(plan, selector, name, pan):
    plan['trackLayout'][selector] = {'id': name, 'role': 'CHD'}
    plan['mixer'][name] = {'gainDb': -8, 'pan': pan, 'solo': False, 'mute': False}
    plan['harmony']['tracks'][name] = {'kind': 'degree', 'range': [48, 77]}


def bass_rule(channel, mask, roots=4095):
    return (bytes([channel - 1]) + b'Bass    ' + b'\x0a\x00' + roots.to_bytes(2, 'big') + mask.to_bytes(5, 'big') +
            b'\x00\x02\x00\x7f' + b'\x00\x81\x03\x1c\x7f\x02' * 3)


class StylePipelineTest(unittest.TestCase):
    def test_multitrack_import_keeps_register_microtiming_and_mixer(self):
        headers = track([(0, meta_marker('Verse X')), (7680, meta_marker('Echo'))])
        plain = smf(headers, track(voice(3) + n(3, 48, 301, 587, 63) + n(3, 60, 301, 641)),
                    track(voice(4) + n(4, 64, 620, 903, 113)))
        plan = base_plan()
        add_track(plan, '1:3', 'left', -.4)
        add_track(plan, '2:4', 'right', .4)
        plan['harmony']['eventOverrides'] = {'main-b': {'2:4:620:64': {'articulation': 'pluck'}}}
        source = import_style(plain)
        style_report = compile_style(source, plan)
        style = style_report['style']
        events = style['sections']['main-b']['events']
        self.assertEqual([(e['tick'], e['durationTicks'], e['velocity'], e['sourceMidi']) for e in events],
                         [(151, 143, 63, 48), (151, 170, 88, 60), (310, 142, 113, 64)])
        self.assertEqual(events[-1]['articulation'], 'pluck')
        self.assertEqual([t['instrumentId'] for t in style['tracks']], ['same-guitar', 'same-guitar'])
        self.assertEqual([t['defaultMix']['pan'] for t in style['tracks']], [-.4, .4])
        self.assertEqual(style_report['report']['timing']['main-b']['maxEndpointErrorMicros'], 260.417)
        remapped = deepcopy(plan)
        remapped['voiceMap']['byTrack'] = {'2:4': 'other-guitar'}
        updated = compile_style(source, remapped)['style']
        self.assertEqual(updated['tracks'][1]['instrumentId'], 'other-guitar')
        self.assertEqual(updated['sections'], style['sections'])

    def test_arbitrary_format0_markers_select_four_different_sections(self):
        markers = [(0, 'Loop 1'), (7680, 'Bridge'), (15360, 'Turn'), (23040, 'End fill')]
        notes = sum((n(3, 60, tick + 10, tick + 392) for tick, _ in markers), [])
        source = import_style(smf(track(voice(3) + notes + [(tick, meta_marker(label)) for tick, label in markers], 30720)))
        plan = base_plan('Bridge')
        plan['sectionMap'].update({'main-a': 'Loop 1', 'fill-a': 'End fill', 'fill-b': 'Turn'})
        add_track(plan, '0:3', 'guitar', 0)
        sections = compile_style(source, plan)['style']['sections']
        self.assertTrue(all(len(sections[name]['events']) == 1 for name in plan['sectionMap']))
        self.assertFalse(sections['intro']['events'])
        plan['sectionMap']['main-a'] = 'Not present'
        with self.assertRaisesRegex(ValueError, 'missing or ambiguous'):
            compile_style(source, plan)

    def test_analysis_and_casm_filter_detect_bass_overlap(self):
        payload = chunk(b'Sdec', b'Another Marker') + chunk(b'Ctb2', bass_rule(2, 1)) + chunk(b'Ctb2', bass_rule(11, 2)) + chunk(b'Cntt', b'unknown-extra-rule')
        sff = import_style(smf(track([(0, meta_marker('SFF2')), (0, meta_marker('Another Marker'))] +
                                    voice(2) + voice(11) + n(2, 48, 29, 700) + n(11, 48, 29, 700)),
                               suffix=chunk(b'CASM', chunk(b'CSEG', payload)) + chunk(b'OTSc', b'trailing')))
        summary = analyze_style(sff, {'4/5/6': 'Test bass'})
        self.assertEqual(summary['format'], 'SFF GE')
        self.assertEqual(summary['sections'][0]['tracks'][0]['voices'], ['Test bass'])
        self.assertEqual(summary['sections'][0]['casm']['unsupportedRules'], ['Cntt'])
        self.assertEqual(summary['unsupportedChunks'], ('OTSc',))
        plan = base_plan('Another Marker')
        mapping = analyze_mapping(sff, plan)['main-b']
        self.assertEqual(mapping['conditionalBass'][0]['disjointCases'], 24)
        self.assertEqual(mapping['conditionalBass'][0]['conflicts'], 0)
        rules = sff.casm['Another Marker']['rules']
        self.assertEqual([r['source'] for r in casm_activation(rules, 0, 0)], [2])
        self.assertEqual([r['source'] for r in casm_activation(rules, 10, 1)], [11])
        rules[1]['enabledChordBits'] = [0, 1]
        with self.assertRaisesRegex(ValueError, 'Overlapping conditional bass'):
            casm_activation(rules, 2, 0)
        with self.assertRaisesRegex(ValueError, 'analysis-only'):
            compile_style(sff, plan)

    def test_unlicensed_midi_or_unsupported_expression_is_not_compiled(self):
        plan = base_plan('Full MIDI')
        add_track(plan, '0:3', 'lead', 0)
        events = voice(3) + n(3, 60, 0, 1919) + [(250, bytes((0xe2, 70, 61))), (970, bytes((0xb2, 64, 127)))]
        source = import_style(smf(track(events)))
        track_report = analyze_style(source)['sections'][0]['tracks'][0]
        self.assertEqual(track_report['controllerEvents'], {'pitch-bend': 1, 'CC64': 1})
        with self.assertRaisesRegex(ValueError, 'CC64, pressure/pitch bend'):
            compile_style(source, plan)
        plan['rights'] = 'reference-analysis-only'
        with self.assertRaisesRegex(ValueError, 'project-owned or authorized'):
            compile_style(source, plan)

    def test_patch_change_missing_mapping_and_rounded_note_loss_are_detected(self):
        plan = base_plan('Full MIDI')
        add_track(plan, '0:3', 'lead', 0)
        original = voice(3) + n(3, 60, 600, 730)
        different_patch = original + [(750, bytes((0xc2, 7)))] + n(3, 60, 1100, 1200)
        with self.assertRaisesRegex(ValueError, 'Program changes during notes'):
            compile_style(import_style(smf(track(different_patch))), plan)
        catalog = deepcopy(plan)
        catalog['voiceMap'] = {'byBank': {'0/0/6': 'other-bank'}}
        with self.assertRaisesRegex(ValueError, 'no explicit voice mapping'):
            compile_style(import_style(smf(track(original))), catalog)
        with self.assertRaisesRegex(ValueError, 'collapses'):
            compile_style(import_style(smf(track(original + n(3, 60, 301, 302)))), plan)


if __name__ == '__main__':
    unittest.main()
