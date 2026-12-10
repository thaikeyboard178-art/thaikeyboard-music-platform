"""Generate two original, compact SFF fixtures owned by the THAIKEYBOARD project."""
from pathlib import Path
from struct import pack


PPQ = 1920
BAR = PPQ * 4
SECTIONS = [('Verse', 4), ('Chorus', 4), ('Turn A', 1), ('Turn B', 1)]
VOICES = {
    2: (0, 114, 33, 'Bass Maj'), 11: (0, 114, 33, 'Bass Min'),
    9: (127, 0, 27, 'Dance'), 10: (127, 0, 0, 'Kit'),
    12: (0, 110, 27, 'Gtr One'), 15: (0, 110, 27, 'Gtr Two'),
    13: (0, 113, 0, 'Piano'), 14: (0, 121, 16, 'Organ'),
}


def chunk(name, body):
    return name + pack('>I', len(body)) + body


def vlq(value):
    groups = [value & 127]
    value >>= 7
    while value:
        groups.insert(0, (value & 127) | 128)
        value >>= 7
    return bytes(groups)


def meta(kind, body):
    return bytes((255, kind)) + vlq(len(body)) + body


def region(ntr, ntt, high, minimum, maximum, rtr):
    return bytes((ntr, ntt, high, minimum, maximum, rtr))


def style_casm(legacy):
    all_chords = (1 << 34) - 1
    minor_chords = sum(1 << bit for bit in (8, 9, 10, 11, 12, 13, 14, 15, 16))
    rules = []
    for channel, (_, _, _, label) in VOICES.items():
        destination = 11 if channel in (2, 11) else channel
        roots = (1 << 0) | (1 << 7) if channel == 14 else 0xfff
        chord_mask = all_chords ^ minor_chords if channel == 2 else minor_chords if channel == 11 else all_chords
        common = bytes((channel - 1,)) + label.encode('ascii').ljust(8) + bytes((destination - 1, 0))
        common += roots.to_bytes(2, 'big') + chord_mask.to_bytes(5, 'big') + bytes((0, 0))
        if channel in (2, 11):
            main = region(0, 3 if legacy else 129, 7, 28, 53, 3)
        elif channel in (9, 10):
            main = region(1, 0, 11, 0, 127, 0)
        else:
            ntt = 0 if channel == 13 and not legacy else 2
            main = region(1, ntt, 7, 45, 84, {14: 0, 15: 1}.get(channel, 3))
        if legacy:
            rules.append(chunk(b'Ctab', common + main + b'\x00'))
        else:
            # Ch. 13 exercises the Cntt central override. The actual notes lie inside 0–127.
            rules.append(chunk(b'Ctb2', common + bytes((0, 127)) + main * 3 + bytes(7)))
            if channel == 13:
                rules.append(chunk(b'Cntt', bytes((channel - 1, 2))))
    labels = ','.join(name for name, _ in SECTIONS).encode('ascii')
    return chunk(b'CASM', chunk(b'CSEG', chunk(b'Sdec', labels) + b''.join(rules)))


def make_fixture(legacy):
    events = []

    def add(tick, payload):
        events.append((tick, payload))

    def cc(tick, ch, number, value):
        add(tick, bytes((0xb0 + ch - 1, number, value)))

    def note(tick, ch, pitch, duration, velocity):
        add(tick, bytes((0x90 + ch - 1, pitch, velocity)))
        add(tick + duration, bytes((0x80 + ch - 1, pitch, 0)))

    add(0, meta(3, b'THAIKEYBOARD original CASM playback fixture'))
    add(0, meta(81, round(60_000_000 / 95).to_bytes(3, 'big')))
    add(0, meta(88, bytes((4, 2, 24, 8))))
    add(0, meta(6, b'SFF1' if legacy else b'SFF2'))
    add(0, meta(6, b'SInt'))
    for ch, (msb, lsb, pc, _) in VOICES.items():
        cc(0, ch, 0, msb)
        cc(0, ch, 32, lsb)
        add(0, bytes((0xc0 + ch - 1, pc)))
        cc(0, ch, 7, 88 if ch == 14 else 104 if ch in (10, 12) else 98)
        cc(0, ch, 10, 47 if ch == 12 else 83 if ch == 15 else 64)
        cc(0, ch, 11, 114)

    section_start = 0
    for index, (name, bars) in enumerate(SECTIONS):
        add(section_start, meta(6, name.encode('ascii')))
        for measure in range(bars):
            start = section_start + measure * BAR
            for on, key, velocity in ((9, 36, 108), (1229, 42, 62), (1937, 40, 94), (2891, 42, 76),
                                      (4011, 36, 97), (4825, 46, 81), (5789, 40, 99), (6371, 42, 64)):
                note(start + on, 10, key, 143, velocity)
            for on, key, velocity in ((713, 32, 63), (3119, 17, 54), (7451, 42, 72)):
                note(start + on, 9, key, 128, velocity)
            for on, pitch, duration, velocity in ((13, 36, 790, 91), (1349, 43, 594, 84),
                                                   (3671, 45, 584, 87), (5817, 47, 497, 76)):
                note(start + on, 2, pitch, duration, velocity)
            for on, pitch, duration, velocity in ((17, 36, 1002, 96), (1471, 41, 415, 74),
                                                   (3491, 43, 658, 89), (5413, 38, 380, 80)):
                note(start + on, 11, pitch, duration, velocity)
            for on, pitch, dura, velocity in ((101, 60, 530, 88), (127, 64, 581, 84), (155, 67, 611, 79),
                                                (1831, 64, 349, 95), (3889, 64, 511, 79), (3961, 67, 527, 85)):
                note(start + on, 12, pitch, dura, velocity)
            for on, pitch, dura, velocity in ((913, 67, 409, 69), (949, 72, 511, 74),
                                                (1775, 64, 425, 82), (6893, 67, 318, 76)):
                note(start + on, 15, pitch, dura, velocity)
            for on, pitch in ((2739, 48), (2761, 60), (2809, 64), (6065, 55), (6081, 67)):
                note(start + on, 13, pitch, 971, 75)
            # Only C/G roots enable this held organ. RTR Stop makes a chord-boundary release observable.
            note(start + 1649, 14, 55, 1312, 76)
            note(start + 4441, 14, 60, 1937, 70)
            if index in (1, 3):
                note(start + 7083, 10, 46, 442, 88)
            if index >= 2:
                note(start + 5527, 10, 40, 93, 74)
                note(start + 6817, 9, 32, 95, 77)
        section_start += BAR * bars
    # One known controller and one unsupported automation event for the Lab's status/report.
    cc(4 * BAR, 15, 11, 97)
    cc(4 * BAR + 895, 15, 74, 53)
    add(section_start, meta(47, b''))

    track = bytearray()
    previous = 0
    for tick, payload in sorted(events, key=lambda item: item[0]):
        track += vlq(tick - previous) + payload
        previous = tick
    return chunk(b'MThd', pack('>HHH', 0, 1, PPQ)) + chunk(b'MTrk', track) + style_casm(legacy)


def main():
    folder = Path(__file__).resolve().parent.parent / 'style-lab' / 'fixtures'
    folder.mkdir(parents=True, exist_ok=True)
    for tag, legacy in (('sff1', True), ('sff2', False)):
        (folder / f'lab-original-{tag}.sty').write_bytes(make_fixture(legacy))


if __name__ == '__main__':
    main()
