from importlib import import_module
from pathlib import Path
import unittest

from style_midi import chunks
from style_source import import_style


generate = import_module('make-sff-lab-fixtures')
bridge = import_module('sff-lab-import')
FIXTURES = Path(__file__).resolve().parent.parent / 'style-lab' / 'fixtures'


class SffLabSourceTest(unittest.TestCase):
    def test_original_binary_fixtures_are_reproducible(self):
        for dialect, legacy in (('sff1', True), ('sff2', False)):
            with self.subTest(dialect=dialect):
                expected = (FIXTURES / f'lab-original-{dialect}.sty').read_bytes()
                self.assertEqual(generate.make_fixture(legacy), expected)

    def test_default_returns_analysis_only_even_for_parseable_sff(self):
        data = generate.make_fixture(legacy=False)
        document = bridge.lab_document(data)
        self.assertFalse(document['playbackAuthorized'])
        self.assertEqual(document['format'], 'SFF GE')
        self.assertEqual([section['name'] for section in document['sections']], ['Verse', 'Chorus', 'Turn A', 'Turn B'])
        for section in document['sections']:
            self.assertNotIn('notes', section)
            self.assertNotIn('controls', section)

    def test_normalized_ctab_and_ctb2_tracks_notes_and_controls(self):
        docs = [bridge.lab_document(generate.make_fixture(legacy), playback_authorized=True) for legacy in (True, False)]
        for doc, dialect, rule_format in zip(docs, ('SFF', 'SFF GE'), ('Ctab', 'Ctb2'), strict=True):
            self.assertTrue(doc['playbackAuthorized'])
            self.assertEqual(doc['format'], dialect)
            self.assertEqual(doc['ppq'], 1920)
            verse, chorus, *_ = doc['sections']
            self.assertEqual([s['bars'] for s in doc['sections']], [4, 4, 1, 1])
            self.assertEqual(verse['bpm'], 95)
            self.assertEqual(verse['notes'][0], {'track': 0, 'channel': 10, 'start': 9, 'end': 152, 'pitch': 36, 'velocity': 108})
            setup = [rule for rule in verse['casm']['rules'] if rule['source'] in (2, 11)]
            self.assertEqual([rule['destination'] for rule in setup], [11, 11])
            self.assertEqual([rule['ruleFormat'] for rule in setup], [rule_format, rule_format])
            self.assertFalse(set(setup[0]['enabledChordBits']) & set(setup[1]['enabledChordBits']))
            self.assertEqual(set(setup[0]['enabledChordBits']) | set(setup[1]['enabledChordBits']), set(range(34)))
            self.assertTrue(all(rule['regions']['central']['bass'] and rule['regions']['central']['ntt'] == 1 for rule in setup))
            piano = next(rule for rule in verse['casm']['rules'] if rule['source'] == 13)
            self.assertEqual(piano['regions']['central']['ntt'], 2)
            self.assertIn({'track': 0, 'channel': 15, 'tick': 0, 'kind': 'cc', 'number': 10, 'value': 83}, chorus['controls'])
            self.assertIn({'track': 0, 'channel': 15, 'tick': 31615, 'kind': 'cc', 'number': 74, 'value': 53}, chorus['controls'])
        self.assertEqual(docs[0]['sections'][0]['notes'], docs[1]['sections'][0]['notes'])

    def test_unrecognized_top_level_casm_group_preserves_known_data(self):
        source = generate.make_fixture(legacy=False)
        tag, first = next(iter(import_style(source).casm.items()))
        extended = b''.join(generate.chunk(name, generate.chunk(b'TEST', b'value') + body if name == b'CASM' else body)
                            for name, body in chunks(source))
        imported = import_style(extended)
        self.assertEqual(imported.casm[tag], first)
        self.assertIn('TEST', imported.casm_warnings[0])


if __name__ == '__main__':
    unittest.main()
