"""Read a local SFF2/SFF GE reference and print aggregate Main A/B evidence."""
from argparse import ArgumentParser
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
from statistics import median

from style_midi import chunks, paired_notes, read_midi


def main():
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("reference", type=Path)
    args = cli.parse_args()
    data = args.reference.read_bytes()
    ppq, events, suffix = read_midi(data)
    notes = paired_notes(events)
    markers = [(e.tick, e.data.decode("ascii")) for e in events if e.status == 255 and e.kind == 6]
    meter = next(e.data for e in events if e.status == 255 and e.kind == 88)
    beat_length = ppq * 4 // (2 ** meter[1])
    bar = beat_length * meter[0]
    step = beat_length / 4
    wanted = ("Main A", "Main B")
    casm = []
    for tag, payload in chunks(dict(suffix)[b"CASM"]):
        if tag != b"CSEG":
            continue
        group = list(chunks(payload))
        names = dict(group)[b"Sdec"].decode("ascii").split(",")
        if not any(name in names for name in wanted):
            continue
        for entry, row in group:
            if entry != b"Ctb2" or len(row) < 44:
                continue
            origin, target = row[0] + 1, row[9] + 1
            block = row[28:34]
            casm.append({
                "source": origin, "target": target, "sourceRoot": row[18],
                "sourceChordType": row[19],
                "enabledRoots": (int.from_bytes(row[11:13], "big") & 4095).bit_count(),
                "enabledChordTypes": (int.from_bytes(row[13:18], "big") & ((1 << 34) - 1)).bit_count(),
                "centralRegion": {"ntr": block[0], "ntt": block[1] & 127, "bass": bool(block[1] & 128),
                                  "highKey": block[2], "noteRange": list(block[3:5]), "rtr": block[5]},
            })

    output = {"sha256": sha256(data).hexdigest(), "ppq": ppq,
              "meter": [meter[0], 2 ** meter[1]], "midiEvents": len(events), "pairedNotes": len(notes),
              "sections": {}, "sharedCtb2": casm}
    for name in wanted:
        i = next(i for i, (_, marker) in enumerate(markers) if marker == name)
        start, end = markers[i][0], markers[i+1][0]
        tempo = next(e for e in reversed(events) if e.tick <= start and e.status == 255 and e.kind == 81)
        micros = int.from_bytes(tempo.data, "big")
        this = [n for n in notes if start <= n.start < end]
        tick_ms = micros / 1000 / ppq
        channel_rows = []
        grid = lambda n: int((n.start - start) / step + .5)
        kicks = {grid(n) for n in this if n.channel == 10 and n.pitch == 36}
        guitar_slots = {grid(n) for n in this if n.channel == 12}
        piano_slots = {grid(n) for n in this if n.channel == 13}
        for channel in sorted({n.channel for n in this}):
            group = [n for n in this if n.channel == channel]
            slots = defaultdict(list)
            for note in group:
                slots[grid(note)].append(note)
            spreads = [max(n.start for n in group) - min(n.start for n in group)
                       for group in slots.values() if len(group) > 1]
            chords = [sorted(group, key=lambda note: note.start) for group in slots.values() if len(group) > 1]
            rising = sum(cluster[0].pitch < cluster[-1].pitch for cluster in chords)
            falling = sum(cluster[0].pitch > cluster[-1].pitch for cluster in chords)
            shifts = [(n.start - start - round((n.start - start) / step) * step) * tick_ms for n in group]
            state = {0: None, 32: None, 'program0': None}
            controllers = Counter()
            bend = 0
            for e in events:
                if e.status & 15 != channel - 1 or e.status >= 240:
                    continue
                if e.tick <= start:
                    if e.kind == 11 and e.data[0] in (0, 32):
                        state[e.data[0]] = e.data[1]
                    elif e.kind == 12:
                        state["program0"] = e.data[0]
                if start <= e.tick < end:
                    if e.kind == 11:
                        controllers[e.data[0]] += 1
                    if e.kind == 14:
                        bend += 1
            duration = [(n.end-n.start)*tick_ms for n in group]
            row = {"channel": channel, "bankProgram": state, "notes": len(group), "pitchRange": [min(n.pitch for n in group), max(n.pitch for n in group)],
                   "pitchClasses": sorted({n.pitch % 12 for n in group}),
                   "gateMsMinMedianMax": [round(x,2) for x in (min(duration),median(duration),max(duration))],
                   "velocityMinMedianMax": [min(n.velocity for n in group), median(n.velocity for n in group), max(n.velocity for n in group)],
                   "attacksPerBar": [sum(start+j*bar <= n.start < start+(j+1)*bar for n in group) for j in range((end-start)//bar)],
                   "attackBins": {key: sum(i % 4 in phases for i in slots) for key, phases in (("beat", (0,)), ("eighthOffbeat", (2,)), ("sixteenthOffbeat", (1,3)))},
                   "sixteenthAttackHistogram": [sum(i % 16 == step for i in slots) for step in range(16)],
                   "medianGridOffsetMs": round(median(shifts),2), "maxAbsGridOffsetMs": round(max(map(abs,shifts)),2),
                   "multiNoteClusters": len(spreads), "risingClusters": rising, "fallingClusters": falling,
                   "medianClusterSpreadMs": round(median(spreads)*tick_ms,2) if spreads else None,
                   "pitchBendCount":bend, "controllers":dict(controllers)}
            if channel in (2,11):
                row["kickCoincidence"] = len(kicks & slots.keys())
            if channel in (9, 10):
                row["hitCounts"] = dict(Counter(n.pitch for n in group))
            if channel == 12:
                row["medianVelocityByGate"] = {label: median([n.velocity for n in group if rule((n.end-n.start)*tick_ms)] or [0])
                                               for label,rule in (("under40ms",lambda ms:ms<40),("atLeast40ms",lambda ms:ms>=40))}
            channel_rows.append(row)
        output["sections"][name] = {"sourceTickSpan": [start,end], "bpm": round(60000000/micros,3),
                                     "bars": (end-start)//bar, "pianoAndGuitarCoincidentClusters": len(piano_slots & guitar_slots),
                                     "channels": channel_rows}
    print(json.dumps(output, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
