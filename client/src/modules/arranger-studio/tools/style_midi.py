"""Small Standard MIDI File reader for the offline style authoring tools."""
from collections import defaultdict, deque
from dataclasses import dataclass
from struct import unpack


@dataclass(frozen=True)
class Event:
    track: int
    tick: int
    status: int
    kind: int
    data: bytes


@dataclass(frozen=True)
class Note:
    track: int
    channel: int
    start: int
    end: int
    pitch: int
    velocity: int


def chunks(data):
    offset = 0
    while offset < len(data):
        if len(data) - offset < 8:
            raise ValueError("Incomplete chunk header")
        name, size = unpack(">4sI", data[offset:offset + 8])
        offset += 8
        end = offset + size
        if end > len(data):
            raise ValueError(f"Incomplete {name!r} chunk")
        yield name, data[offset:end]
        offset = end


def track_events(data, track):
    offset = 0
    tick = 0
    running = None

    def read(count):
        nonlocal offset
        result = data[offset:offset + count]
        if len(result) != count:
            raise ValueError(f"Truncated MIDI track {track}")
        offset += count
        return result

    def vlq():
        value = 0
        for _ in range(4):
            byte = read(1)[0]
            value = (value << 7) | (byte & 127)
            if byte < 128:
                return value
        raise ValueError("Invalid MIDI variable-length integer")

    while offset < len(data):
        tick += vlq()
        status = read(1)[0]
        if status < 128:
            if running is None:
                raise ValueError("MIDI running status has no preceding channel message")
            offset -= 1
            status = running
        if status == 255:
            kind = read(1)[0]
            payload = read(vlq())
            yield Event(track, tick, status, kind, payload)
            if kind == 47:
                if payload or offset != len(data):
                    raise ValueError("Invalid end-of-track event")
                return
        elif status in (240, 247):
            running = None
            yield Event(track, tick, status, status, read(vlq()))
        elif 128 <= status < 240:
            running = status
            kind = status >> 4
            payload = read(1 if kind in (12, 13) else 2)
            if any(byte >= 128 for byte in payload):
                raise ValueError("Invalid MIDI channel data")
            yield Event(track, tick, status, kind, payload)
        else:
            raise ValueError(f"Unsupported MIDI status {status:#x}")
    raise ValueError("MIDI track is missing its end marker")


def read_midi(data):
    parts = list(chunks(data))
    if not parts or parts[0][0] != b"MThd" or len(parts[0][1]) < 6:
        raise ValueError("Expected a Standard MIDI File")
    format_, tracks, ppq = unpack(">HHH", parts[0][1][:6])
    track_parts = parts[1:1 + tracks]
    midi_tracks = [payload for name, payload in track_parts if name == b"MTrk"]
    if format_ not in (0, 1) or not ppq or ppq & 32768:
        raise ValueError("Use PPQ-based SMF format 0 or 1")
    if not tracks or tracks != len(midi_tracks) or (format_ == 0 and tracks != 1):
        raise ValueError("MIDI track count does not match the header")
    events = [event for i, track in enumerate(midi_tracks) for event in track_events(track, i)]
    return ppq, events, parts[1 + tracks:]


def paired_notes(events):
    active = defaultdict(deque)
    notes = []
    for event in events:
        if not 128 <= event.status < 160:
            continue
        pitch, velocity = event.data
        channel = (event.status & 15) + 1
        key = (event.track, channel, pitch)
        if event.kind == 9 and velocity:
            active[key].append(event)
        elif active[key]:
            on = active[key].popleft()
            notes.append(Note(event.track, channel, on.tick, event.tick, pitch, on.data[1]))
        else:
            raise ValueError(f"Unmatched note-off at tick {event.tick}, track {event.track}, channel {channel}")
    if any(active.values()):
        raise ValueError("MIDI has unclosed notes")
    return sorted(notes, key=lambda note: (note.start, note.track, note.channel, note.pitch))
