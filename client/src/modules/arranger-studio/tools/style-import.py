"""Inspect/map local MIDI or SFF. Compile a separately authorized plain MIDI source."""
from argparse import ArgumentParser
import json
from pathlib import Path

from style_pipeline import analyze_mapping, compile_style
from style_source import analyze_style, import_style


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=('inspect', 'compile'))
    parser.add_argument('source', type=Path)
    parser.add_argument('--plan', type=Path)
    parser.add_argument('--pack', type=Path)
    args = parser.parse_args()
    try:
        plan = json.loads(args.plan.read_text()) if args.plan else None
        source = import_style(args.source.read_bytes())
        if args.operation == 'inspect':
            result = analyze_style(source, plan.get('voiceCatalog') if plan else None)
            if plan and 'sectionMap' in plan:
                result['mapping'] = analyze_mapping(source, plan)
        else:
            if not plan:
                parser.error('compile requires --plan')
            pack = json.loads(args.pack.read_text()) if args.pack else None
            result = compile_style(source, plan, pack)
    except (KeyError, ValueError, OSError) as error:
        parser.error(str(error))
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
