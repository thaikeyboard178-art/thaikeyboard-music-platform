"""Generate the original Lantern Waltz companion fixture for Core Sound Lab."""
from importlib import import_module
from pathlib import Path
from struct import pack


source = import_module('make-sff-lab-fixtures')
PPQ = 1920
BAR = 3 * PPQ
SECTIONS = (('Lantern Walk', 3), ('Lantern Rise', 2), ('Little Turn', 1), ('Final Turn', 1))
# The Cloud channel deliberately uses a custom bank/program without a Yamaha voice alias.
VOICES = {
    3: (0, 113, 0, 'Keys'), 5: (53, 77, 88, 'Cloud'), 8: (0, 0, 73, 'Flute'),
    10: (127, 0, 0, 'Drums'), 11: (0, 114, 33, 'Bass'),
}
OUTPUT = Path(__file__).resolve().parent.parent / 'style-lab' / 'fixtures' / 'lab-original-lantern-waltz.sty'


def rules_chunk():
    all_roots = (1 << 12) - 1
    all_chords = (1 << 34) - 1
    rules = []
    for channel, (_, _, _, role) in VOICES.items():
        prefix = bytes((channel - 1,)) + role.encode('ascii').ljust(8) + bytes((channel - 1, 0))
        prefix += all_roots.to_bytes(2, 'big') + all_chords.to_bytes(5, 'big') + bytes((5, 2))  # Fmaj7
        if channel == 10:
            main = source.region(1, 0, 11, 0, 127, 0)
        elif channel == 11:
            main = source.region(0, 129, 8, 28, 55, 3)
        else:
            main = source.region(1, 2 if channel in (3, 5) else 1, 11, 48, 88, 1)
        rules.append(source.chunk(b'Ctb2', prefix + bytes((0, 127)) + main * 3 + bytes(7)))
    names = ','.join(name for name, _ in SECTIONS).encode('ascii')
    return source.chunk(b'CASM', source.chunk(b'CSEG', source.chunk(b'Sdec', names) + b''.join(rules)))


def make_fixture():
    events = []

    def add(tick, message):
        events.append((tick, message))

    def cc(tick, channel, number, value):
        add(tick, bytes((0xb0 + channel - 1, number, value)))

    def note(tick, channel, key, duration, velocity):
        add(tick, bytes((0x90 + channel - 1, key, velocity)))
        add(tick + duration, bytes((0x80 + channel - 1, key, 0)))

    add(0, source.meta(3, b'THAIKEYBOARD original Lantern Waltz'))
    add(0, source.meta(81, round(60_000_000 / 112).to_bytes(3, 'big')))
    add(0, source.meta(88, bytes((3, 2, 24, 8))))
    add(0, source.meta(6, b'SFF2'))
    add(0, source.meta(6, b'SInt'))
    for channel, (msb, lsb, pc, _) in VOICES.items():
        cc(0, channel, 0, msb)
        cc(0, channel, 32, lsb)
        add(0, bytes((0xc0 + channel - 1, pc)))
        cc(0, channel, 7, {3: 93, 5: 81, 8: 85, 10: 92, 11: 98}[channel])
        cc(0, channel, 10, {3: 42, 5: 76, 8: 90, 10: 64, 11: 64}[channel])
        cc(0, channel, 11, 120)

    start = 0
    for section_no, (name, bars) in enumerate(SECTIONS):
        add(start, source.meta(6, name.encode('ascii')))
        for bar in range(bars):
            offset = start + bar * BAR
            # Offbeats and deliberately non-grid endpoints at 1920 PPQ.
            drum_hits = [(7, 36, 92), (955, 42, 49), (1937, 40, 68), (2897, 42, 46), (3863, 40, 75), (4825, 42, 56)]
            if section_no == 1:
                drum_hits += [(3969, 109, 63)]  # An unmapped source key for explicit manual mapping/omission.
            if section_no == 3:
                drum_hits += [(149, 49, 80), (5231, 40, 83)]
            for at, key, velocity in drum_hits:
                note(offset + at, 10, key, 98, velocity)
            for at, key, duration, velocity in (
                (33, 41 if bar % 2 == 0 else 48, 1235, 90), (2213, 48, 933, 72),
                (4021, 45 if section_no <= 1 else 53, 886, 77), (5017, 43, 411, 66),
            ):
                note(offset + at, 11, key, duration, velocity)
            for at, key, duration, velocity in (
                (613, 57, 786, 68), (653, 60, 827, 64), (705, 64, 905, 71),
                (2549, 65, 1001, 79), (2899, 69, 1193, 74), (4471, 60, 651, 69),
            ):
                note(offset + at, 3, key, duration, velocity)
            for at, key, duration, velocity in (
                (107, 60, 3482, 66), (183, 69, 3891, 61), (231, 76 if section_no != 2 else 72, 4119, 59),
            ):
                note(offset + at, 5, key, duration, velocity)
            if section_no in (1, 3) or bar == 2:
                line = [(427, 72, 761), (1525, 76, 663), (2471, 77, 627), (3313, 74, 849), (4449, 72, 866)]
                if section_no == 3:
                    line[-1] = (4449, 77, 966)
                for at, key, duration in line:
                    note(offset + at, 8, key, duration, 77)
        start += bars * BAR
    add(start, source.meta(47, b''))

    track = bytearray()
    previous = 0
    for tick, payload in sorted(events, key=lambda event: event[0]):
        track += source.vlq(tick - previous) + payload
        previous = tick
    return source.chunk(b'MThd', pack('>HHH', 0, 1, PPQ)) + source.chunk(b'MTrk', track) + rules_chunk()


if __name__ == '__main__':
    OUTPUT.write_bytes(make_fixture())
