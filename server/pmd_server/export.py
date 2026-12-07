"""Command-line exporter: chord labels/PCPs -> sequence JSON file (for standalone mode).

    python -m pmd_server.export C_maj A_min7 D_min7 G_dom7 C_maj --title "I–vi–ii–V–I" -o out.json
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .chords import ChordInputError
from .schema import SequenceRequest
from .sequences import build_sequence, to_json


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("items", nargs="+", help="chord labels (C_maj, F#:min7, Bb7) or 12-digit PCPs")
    parser.add_argument("--title")
    parser.add_argument("--description", default="")
    parser.add_argument("--period-fix", action="store_true", help="apply the period modulus adjustment")
    parser.add_argument("-o", "--output", type=Path, help="output file (default: stdout)")
    args = parser.parse_args(argv)

    from .bridge import TivPmdEngine

    req = SequenceRequest(items=args.items, title=args.title, description=args.description, period_fix=args.period_fix)
    try:
        text = to_json(build_sequence(req, TivPmdEngine()))
    except ChordInputError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    if args.output:
        args.output.write_text(text + "\n")
    else:
        print(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
