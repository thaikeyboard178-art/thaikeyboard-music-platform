"""Convert owned PPQ MIDI clips and an authoring map to Studio Style v2 JSON."""
from argparse import ArgumentParser
from fractions import Fraction
import json
from pathlib import Path

from style_midi import paired_notes, read_midi

PPQ = 960
SECTION_NAMES = ("intro", "main-a", "main-b", "fill-a", "fill-b", "outro")


def nearest(value):
    """Round a positive tick endpoint, without accumulating delta-rounding drift."""
    return int(value + Fraction(1, 2))


def convert(spec, directory):
    style = spec["style"]
    if spec["rights"] != "project-owned-or-authorized" or style["schemaVersion"] != 2 or style["ppq"] != PPQ:
        raise ValueError("Use authorized MIDI and the Studio Style v2 template")
    track_ids = {track["id"] for track in style["tracks"]}
    meter = style["meter"]
    sections = {name: {"patternBars": 1, "events": []} for name in SECTION_NAMES}
    used = set()
    for clip in spec["clips"]:
        section, bars = clip["section"], clip["bars"]
        if section not in sections or section in used or type(bars) is not int or bars < 1:
            raise ValueError(f"Invalid or duplicate section: {section}")
        used.add(section)
        ppq, messages, extra = read_midi((directory / clip["file"]).read_bytes())
        if extra:
            raise ValueError("Use plain owned SMF exports. Style/CASM chunks are not imported.")
        for message in messages:
            if message.status == 255 and message.kind == 88:
                if [message.data[0], 1 << message.data[1]] != [meter["numerator"], meter["denominator"]]:
                    raise ValueError("Meter changes or incompatible meters are not accepted")
            if message.status == 255 and message.kind == 81:
                tempo = int.from_bytes(message.data, "big")
                if message.tick or abs(tempo - 60000000 / style["defaultTempoBpm"]) > 1:
                    raise ValueError("Export the clip at the style tempo without a tempo map")
            unsupported_channel_data = 128 <= message.status < 240 and (
                message.kind in (10, 13, 14)
                or message.kind == 11 and (message.tick or message.data[0] not in (0, 32))
                or message.kind == 12 and message.tick
            )
            if message.status in (240, 247) or unsupported_channel_data:
                raise ValueError("Bake expressive controller changes into the authored note or articulation map first")
        conversion = Fraction(PPQ, ppq)
        length = Fraction(ppq * 4 * meter["numerator"] * bars, meter["denominator"])
        chord = clip["sourceChord"]
        selector = {(row["track"], row["channel"]): row for row in clip["tracks"]}
        overrides = {(row["track"], row["channel"], row["tick"], row["note"]): row
                     for row in clip.get("events", [])}
        if len(selector) != len(clip["tracks"]) or len(overrides) != len(clip.get("events", [])):
            raise ValueError("Duplicate MIDI track selector or event override")
        converted = []
        for note in paired_notes(messages):
            mapping = selector.get((note.track, note.channel))
            if mapping is None or mapping["id"] not in track_ids:
                raise ValueError(f"Unmapped MIDI track {note.track}, channel {note.channel}")
            key = (note.track, note.channel, note.start, note.pitch)
            override = overrides.pop(key, {})
            role = override.get("role", mapping["role"])
            if note.start < 0 or not note.start < note.end <= length:
                raise ValueError(f"Note outside the section: {key}")
            tick, end = nearest(note.start * conversion), nearest(note.end * conversion)
            if end <= tick:
                raise ValueError(f"Note too short to represent at {PPQ} PPQ: {key}")
            event = {"trackId": mapping["id"], "tick": tick, "durationTicks": end-tick, "velocity": note.velocity}
            if role == "hit":
                hit = mapping.get("hits", {}).get(str(note.pitch))
                if not hit:
                    raise ValueError(f"Unmapped drum note: {key}")
                event.update(kind="hit", hit=hit)
            elif role in ("degree", "bass-degree"):
                degree = chord["degrees"].get(str((note.pitch - chord["rootMidi"]) % 12))
                if degree is None:
                    raise ValueError(f"Note outside declared source chord: {key}")
                if role == "degree":
                    event.update(kind="degree", degree=degree)
                else:
                    event.update(kind="bass", choice="degree", degree=degree)
            elif role in ("root-or-slash", "lead-to-next-bass"):
                event.update(kind="bass", choice=role)
            else:
                raise ValueError(f"Unsupported harmonic role: {role}")
            articulation = override.get("articulation", mapping.get("articulation"))
            if articulation:
                event["articulation"] = articulation
            converted.append(event)
        if overrides:
            raise ValueError(f"Event override did not match MIDI: {next(iter(overrides))}")
        if not converted:
            raise ValueError(f"No notes in authored section: {section}")
        if section == "intro" and any(e["kind"] != "hit" for e in converted):
            raise ValueError("Intro accepts drum hits only")
        sections[section] = {"patternBars": bars, "events": converted}
    return {**style, "sections": sections}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("map", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    result = convert(json.loads(args.map.read_text()), args.map.parent)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
