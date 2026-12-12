"""A small SFZ reader for the R15 sound-library builder.

It understands only what the selected libraries use: #include, #define / $variables, <control> default_path,
<global>/<master>/<group>/<region> inheritance, and the region opcodes needed to pick samples (sample, key, lokey, hikey,
pitch_keycenter, lovel, hivel, seq_position, seq_length, offset, end, loop_mode, trigger, group, off_by, tune, volume, pan).
Unknown opcodes are kept verbatim and ignored. It never executes anything from the library and never follows a path
outside the library folder.
"""
from pathlib import Path
import re

NOTE = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}


def note_number(text):
    text = str(text).strip().lower()
    if re.fullmatch(r'-?\d+', text):
        return int(text)
    match = re.fullmatch(r'([a-g])([#b]?)(-?\d+)', text)
    if not match:
        raise ValueError(f'not a note: {text}')
    base = NOTE[match[1]] + {'#': 1, 'b': -1, '': 0}[match[2]]
    return base + 12 * (int(match[3]) + 1)


def _strip_comments(text):
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    return re.sub(r'//[^\n]*', '', text)


def _tokens(text):
    # header tags and opcode=value pairs; values may contain spaces (sample paths) up to the next opcode or header
    for match in re.finditer(r'<(\w+)>|([A-Za-z_][\w$]*)=((?:(?!\s+[A-Za-z_][\w$]*=|\s*<\w+>).)*)', text, flags=re.S):
        if match[1]:
            yield ('header', match[1].lower())
        else:
            yield ('op', match[2], match[3].strip())


class Sfz:
    def __init__(self, root):
        self.root = Path(root).resolve()
        self.defines = {}
        self.regions = []

    def _read(self, path, seen, base=None):
        path = path.resolve()
        base = base or path.parent
        if self.root not in path.parents and path != self.root:
            raise ValueError(f'path outside the library: {path}')
        if path in seen:
            return ''
        text = _strip_comments(path.read_text(encoding='utf-8', errors='replace'))
        out = []
        for line in text.splitlines():
            stripped = line.strip()
            define = re.match(r'#define\s+(\$\w+)\s+(.*)$', stripped)
            include = re.match(r'#include\s+"([^"]+)"', stripped)
            if define:
                self.defines[define[1]] = define[2].strip()
            elif include:
                rel = include[1].replace('\\', '/')
                target = base / rel
                if not target.exists():
                    target = path.parent / rel
                out.append(self._read(target, seen | {path}, base))
            else:
                out.append(line)
        return '\n'.join(out)

    def load(self, path, default_path=''):
        text = self._read(Path(path), set())
        for name in sorted(self.defines, key=len, reverse=True):
            text = text.replace(name, self.defines[name])
        self.regions = []
        scopes = {'global': {}, 'master': {}, 'group': {}}
        state = {'control_default': default_path, 'region': None}
        for token in _tokens(text):
            if token[0] == 'header':
                header = token[1]
                if state['region'] is not None:
                    self._emit(state, scopes)
                    state['region'] = None
                if header == 'region':
                    state['region'] = {}
                elif header in scopes:
                    scopes[header] = {}
                    if header == 'global':
                        scopes['master'], scopes['group'] = {}, {}
                    if header == 'master':
                        scopes['group'] = {}
                state['header'] = header
                continue
            header = state.get('header')
            if header == 'control':
                if token[1].lower() == 'default_path':
                    state['control_default'] = token[2].replace('\\', '/')
            elif header == 'region' and state['region'] is not None:
                state['region'][token[1].lower()] = token[2]
            elif header in scopes:
                scopes[header][token[1].lower()] = token[2]
        if state['region'] is not None:
            self._emit(state, scopes)
        return self.regions

    def _emit(self, state, scopes):
        merged = {}
        for layer in ('global', 'master', 'group'):
            merged.update(scopes[layer])
        merged.update(state['region'])
        sample = merged.get('sample')
        if not sample:
            return
        merged['sample'] = (state['control_default'] + sample).replace('\\', '/')
        self.regions.append(merged)


def region_keys(region):
    """(low, high, center) MIDI keys of a region, or None when it has no key mapping."""
    try:
        if 'key' in region:
            key = note_number(region['key'])
            return key, key, note_number(region.get('pitch_keycenter', key))
        low = note_number(region.get('lokey', 0))
        high = note_number(region.get('hikey', 127))
        return low, high, note_number(region.get('pitch_keycenter', low))
    except ValueError:
        return None


def region_velocity(region):
    return int(float(region.get('lovel', 0))), int(float(region.get('hivel', 127)))
