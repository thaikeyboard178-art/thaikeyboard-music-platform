"""Summarize selected sections of a local SFF GE file without exporting its score."""
from argparse import ArgumentParser
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
from statistics import median

from style_midi import chunks, paired_notes, read_midi

SECTIONS = {"main-a": ("Main B", 4), "main-b": ("Main C", 4),
            "fill-a": ("Fill In BB", 1), "fill-b": ("Fill In CC", 1)}
STUDIO_PPQ = 960


def active_bits(field, count):
    mask = int.from_bytes(field, "big")
    return [position for position in range(count) if mask & (1 << position)]


def region(raw):
    ntr, ntt, high_key, low, high, rtr = raw
    return {"ntr": ntr, "ntt": ntt & 127, "bass": bool(ntt & 128),
            "highKey": high_key, "noteLimit": [low, high], "rtr": rtr}


def casm_tables(content):
    by_section = {}
    for tag, segment in chunks(content):
        if tag != b"CSEG":
            continue
        fields = list(chunks(segment))
        names = dict(fields)[b"Sdec"].decode("ascii").split(",")
        rows = []
        for tag, row in fields:
            if tag == b"Sdec":
                continue
            if tag != b"Ctb2" or len(row) < 40:
                raise ValueError(f"Unsupported CASM rule {tag!r} in {names}")
            rows.append({"source": row[0] + 1, "roleLabel": row[1:9].decode("ascii").strip(),
                         "destination": row[9] + 1, "enabledRootBits": active_bits(row[11:13], 12),
                         "enabledChordBits": active_bits(row[13:18], 34), "sourceRoot": row[18],
                         "sourceChordType": row[19], "centralBounds": list(row[20:22]),
                         "regions": {label: region(row[offset:offset + 6]) for label, offset in
                                     (("low", 22), ("central", 28), ("high", 34))}})
        for name in names:
            if name in by_section:
                raise ValueError(f"Duplicate CASM section {name}")
            by_section[name] = rows
    return by_section


def statistics(values):
    return [round(number, 3) for number in (min(values), median(values), max(values))]


def channel_statistics(channel, notes, events, start, end, ppq, micros):
    step = ppq / 4
    ms_per_tick = micros / (1000 * ppq)
    grid = defaultdict(list)
    for note in notes:
        grid[int((note.start - start) / step + 0.5)].append(note)
    clusters = [cluster for cluster in grid.values() if len({note.start for note in cluster}) > 1]
    attacks = Counter("beat" if slot % 4 == 0 else "eighthOffbeat" if slot % 4 == 2 else "sixteenthOffbeat"
                      for slot in grid)
    state = {}
    program = None
    controllers = defaultdict(Counter)
    bends = []
    for event in events:
        if not 128 <= event.status < 240 or (event.status & 15) + 1 != channel or event.tick >= end:
            continue
        if event.tick <= start:
            if event.kind == 11:
                state[event.data[0]] = event.data[1]
            elif event.kind == 12:
                program = event.data[0]
        if start <= event.tick:
            if event.kind == 11:
                controllers[event.data[0]][event.data[1]] += 1
            elif event.kind == 14:
                bends.append((event.data[1] << 7 | event.data[0]) - 8192)
    return {"channel": channel, "noteOnCount": len(notes),
            "bankAndProgram0": [state.get(0), state.get(32), program],
            "initialControllers": state, "controllerValues": controllers,
            "pitchBendCount": len(bends), "pitchBendRange": statistics(bends) if bends else None,
            "keys": dict(sorted(Counter(note.pitch for note in notes).items())),
            "velocityMinMedMax": statistics([note.velocity for note in notes]),
            "gateMsMinMedMax": statistics([(note.end - note.start) * ms_per_tick for note in notes]),
            "onsetOffsetMsMinMedMax": statistics([((note.start - start) - slot * step) * ms_per_tick
                                                   for slot, group in grid.items() for note in group]),
            "onsetCountBySubdivision": dict(attacks), "spreadChordCount": len(clusters),
            "medianChordSpreadMs": round(median([(cluster[-1].start - cluster[0].start) * ms_per_tick
                                                 for cluster in clusters]), 3) if clusters else None}


def inspect(data):
    ppq, events, suffix = read_midi(data)
    markers = [(e.tick, e.data.decode("ascii")) for e in events if e.status == 255 and e.kind == 6]
    if (0, "SFF2") not in markers:
        raise ValueError("Expected SFF GE with an SFF2 marker")
    meter = next(e.data for e in events if e.status == 255 and e.kind == 88)
    if (meter[0], meter[1]) != (4, 2):
        raise ValueError("This audition expects 4/4")
    notes = paired_notes(events)
    tables = casm_tables(dict(suffix)[b"CASM"])
    result = {"sha256": sha256(data).hexdigest(), "ppq": ppq, "meter": [4, 4],
              "midiEventCount": len(events), "pairedNotes": len(notes), "sections": {}}
    for target, (name, bars) in SECTIONS.items():
        index = next(i for i, (_, marker) in enumerate(markers) if marker == name)
        start, end = markers[index][0], markers[index + 1][0]
        if end - start != ppq * 4 * bars:
            raise ValueError(f"Unexpected number of bars in {name}")
        micros = next(int.from_bytes(e.data, "big") for e in reversed(events)
                      if e.tick <= start and e.status == 255 and e.kind == 81)
        section = [n for n in notes if start <= n.start < end]
        endpoints = [position - start for n in section for position in (n.start, n.end)]
        # Measure endpoint and gate errors against rounding at the target PPQ, in integer units.
        errors = [((p * STUDIO_PPQ + ppq // 2) // ppq) * ppq - p * STUDIO_PPQ for p in endpoints]
        to_micros = micros / (ppq * STUDIO_PPQ)
        channels = defaultdict(list)
        for note in section:
            channels[note.channel].append(note)
        casm = tables[name]
        if not channels.keys() <= {row["source"] for row in casm}:
            raise ValueError(f"Active MIDI channel missing CASM in {name}")
        result["sections"][target] = {
            "marker": name, "bars": bars, "startTick": start, "endTick": end,
            "bpm": round(60000000 / micros, 3), "noteOnCount": len(section),
            "sysexCount": sum(e.status in (240, 247) and start <= e.tick < end for e in events),
            "carryInNotes": sum(n.start < start < n.end for n in notes),
            "carryOutNotes": sum(n.end > end for n in section),
            "ppqConversion": {"targetPpq": STUDIO_PPQ, "roundedEndpoints": sum(error != 0 for error in errors),
                              "maxEndpointErrorMicros": round(max(map(abs, errors)) * to_micros, 3),
                              "maxGateErrorMicros": round(max(abs(off - on) for on, off in
                                                               zip(errors[::2], errors[1::2])) * to_micros, 3)},
            "channels": [channel_statistics(ch, group, events, start, end, ppq, micros)
                         for ch, group in sorted(channels.items())], "casm": casm}
    return result


def main():
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("reference", type=Path)
    args = cli.parse_args()
    print(json.dumps(inspect(args.reference.read_bytes()), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
