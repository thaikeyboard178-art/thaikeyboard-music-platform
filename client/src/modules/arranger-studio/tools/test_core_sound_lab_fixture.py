from importlib import import_module
import unittest

from style_source import import_style


generator = import_module('make-core-sound-lab-fixture')
bridge = import_module('sff-lab-import')


class CoreSoundFixtureTest(unittest.TestCase):
    def test_distinct_original_fixture_round_trip(self):
        data = generator.OUTPUT.read_bytes()
        self.assertEqual(data, generator.make_fixture())
        original_sff2 = generator.OUTPUT.with_name('lab-original-sff2.sty').read_bytes()
        self.assertNotEqual(data, original_sff2)
        style = import_style(data)
        self.assertEqual(style.format, 'SFF GE')
        self.assertEqual(style.ppq, 1920)
        self.assertEqual([section.name for section in style.sections], [name for name, _ in generator.SECTIONS])
        self.assertEqual({(rule['sourceRoot'], rule['sourceChordType']) for bundle in style.casm.values() for rule in bundle['rules']}, {(5, 2)})
        sections = bridge.lab_document(data)['sections']
        self.assertEqual([section['meter'] for section in sections], [(3, 4)] * 4)
        self.assertEqual([section['bpm'] for section in sections], [112.0] * 4)

    def test_upload_retains_custom_voice_and_manual_drum_key(self):
        data = generator.OUTPUT.read_bytes()
        report = bridge.lab_document(data)
        self.assertFalse(report['playbackAuthorized'])
        self.assertTrue(all('notes' not in section and 'controls' not in section for section in report['sections']))
        self.assertTrue(any('phân tích' in warning for warning in report['warnings']))
        report = bridge.lab_document(data, playback_authorized=True)
        self.assertTrue(report['playbackAuthorized'])
        self.assertEqual([len(section['notes']) for section in report['sections']], [62, 50, 19, 26])
        self.assertEqual([section['bars'] for section in report['sections']], [3, 2, 1, 1])
        rise = report['sections'][1]
        custom = next(track for track in rise['tracks'] if track['sourceChannel'] == 5)
        self.assertEqual(custom['bankAndProgram0'], [(53, 77, 88)])
        self.assertEqual(custom['sourceName'], 'Cloud')
        self.assertEqual(custom['voices'], [None])
        self.assertEqual([note['velocity'] for note in rise['notes'] if note['channel'] == 10 and note['pitch'] == 109], [63, 63])
        self.assertEqual(rise['notes'][0]['start'] - rise['startTick'], 7)
        self.assertEqual(rise['notes'][0]['end'] - rise['notes'][0]['start'], 98)


if __name__ == '__main__':
    unittest.main()
