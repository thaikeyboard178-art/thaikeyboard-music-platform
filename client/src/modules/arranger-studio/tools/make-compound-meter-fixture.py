"""Generate the original Harbor Swing 6/8 fixture used to check configuration restore on a compound meter."""
from importlib import import_module
from pathlib import Path
from struct import pack


source = import_module('make-sff-lab-fixtures')
PPQ = 1920
BAR = 6 * PPQ // 2  # 6/8 = six eighth notes
SECTIONS = (('Harbor A', 2), ('Harbor B', 2), ('Harbor Dip', 1), ('Harbor Tag', 1))
VOICES = {3: (0, 113, 0, 'Keys'), 10: (127, 0, 0, 'Drums'), 11: (0, 114, 33, 'Bass')}
OUTPUT = Path(__file__).resolve().parent.parent / 'style-lab' / 'fixtures' / 'lab-original-harbor-swing-6-8.sty'


def rules_chunk():
    all_roots = (1 << 12) - 1
    all_chords = (1 << 34) - 1
    rules = []
    for channel, (_, _, _, role) in VOICES.items():
        prefix = bytes((channel - 1,)) + role.encode('ascii').ljust(8) + bytes((channel - 1, 0))
        prefix += all_roots.to_bytes(2, 'big') + all_chords.to_bytes(5, 'big') + bytes((0, 0))  # C major
        if channel == 10:
            main = source.region(1, 0, 11, 0, 127, 0)
        elif channel == 11:
            main = source.region(0, 129, 8, 28, 55, 3)
        else:
            main = source.region(1, 2, 11, 48, 88, 1)
        rules.append(source.chunk(b'Ctb2', prefix + bytes((0, 127)) + main * 3 + bytes(7)))
    names = ','.join(name for name, _ in SECTIONS).encode('ascii')
    return source.chunk(b'CASM', source.chunk(b'CSEG', source.chunk(b'Sdec', names) + b''.join(rules)))


def make_fixture():
    events = []

    def add(tick, message):
        events.append((tick, message))

    def note(tick, channel, key, duration, velocity):
        add(tick, bytes((0x90 + channel - 1, key, velocity)))
        add(tick + duration, bytes((0x80 + channel - 1, key, 0)))

    add(0, source.meta(3, b'THAIKEYBOARD original Harbor Swing 6/8'))
    add(0, source.meta(81, round(60_000_000 / 96).to_bytes(3, 'big')))
    add(0, source.meta(88, bytes((6, 3, 24, 8))))  # 6/8
    add(0, source.meta(6, b'SFF2'))
    add(0, source.meta(6, b'SInt'))
    for channel, (msb, lsb, pc, _) in VOICES.items():
        add(0, bytes((0xb0 + channel - 1, 0, msb)))
        add(0, bytes((0xb0 + channel - 1, 32, lsb)))
        add(0, bytes((0xc0 + channel - 1, pc)))
        add(0, bytes((0xb0 + channel - 1, 7, 96)))
    unit = PPQ // 2
    start = 0
    for number, (name, bars) in enumerate(SECTIONS):
        add(start, source.meta(6, name.encode('ascii')))
        for bar in range(bars):
            offset = start + bar * BAR
            for step in range(6):
                note(offset + step * unit, 10, 36 if step % 3 == 0 else 42, 120, 96 if step % 3 == 0 else 54)
            for step, key in ((0, 36), (2, 43), (3, 40), (5, 43)):
                note(offset + step * unit + 7, 11, key + (12 if number == 1 else 0), 380, 88)
            note(offset + 3, 3, 60, BAR - 80, 70)
            note(offset + 3, 3, 64, BAR - 80, 66)
            note(offset + 3, 3, 67, BAR - 80, 66)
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
