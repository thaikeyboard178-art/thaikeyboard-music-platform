from importlib import import_module
import unittest

from style_source import import_style


generator = import_module('make-compound-meter-fixture')
bridge = import_module('sff-lab-import')


class CompoundMeterFixtureTest(unittest.TestCase):
    def test_fixture_is_reproducible_and_six_eight(self):
        data = generator.OUTPUT.read_bytes()
        self.assertEqual(data, generator.make_fixture())
        style = import_style(data)
        self.assertEqual([section.name for section in style.sections], [name for name, _ in generator.SECTIONS])
        sections = bridge.lab_document(data)['sections']
        self.assertEqual([section['meter'] for section in sections], [(6, 8)] * 4)
        self.assertEqual([section['bars'] for section in sections], [2, 2, 1, 1])
        self.assertEqual([section['bpm'] for section in sections], [96.0] * 4)


if __name__ == '__main__':
    unittest.main()
