"""Parsing user input (chord labels or raw PCPs) into PCPs.

Pure app logic: chord *templates* come from the engine, so the vocabulary always
matches the library; this module only handles spelling and transposition of templates.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

# Display spelling for each pitch class (index == pitch class).
ROOT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]

_LETTER_PC = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}

# Alternative type names accepted on input -> canonical library type name.
TYPE_ALIASES = {
    "": "maj", "M": "maj", "major": "maj",
    "m": "min", "minor": "min",
    "7": "dom7", "dom": "dom7",
    "M7": "maj7",
    "m7": "min7",
    "m7b5": "hdim7", "ø": "hdim7", "hdim": "hdim7",
    "o": "dim", "o7": "dim7",
    "+": "aug",
    "sus4": "susp", "sus": "susp",
    "mM7": "minmaj7",
}

# <root letter><accidentals>[separator]<type>, e.g. C_maj, F#:min7, Bb7, Fs_dom7, Db
_LABEL_RE = re.compile(r"^(?P<letter>[A-Ga-g])(?P<acc>(#|b|s|♯|♭)*)(?:[_:\s]?)(?P<type>.*)$")


class ChordInputError(ValueError):
    pass


@dataclass(frozen=True)
class ParsedItem:
    label: str
    pcp: tuple[int, ...]
    root: int | None  # pitch class of the root, when known
    chord_type: str | None


def parse_root(letter: str, accidentals: str) -> int:
    pc = _LETTER_PC[letter.upper()]
    for a in accidentals:
        pc += 1 if a in "#s♯" else -1
    return pc % 12


def transpose_pcp(pcp: list[int] | tuple[int, ...], semitones: int) -> tuple[int, ...]:
    """Rotate a long-form PCP up by `semitones` (template at C -> chord on root)."""
    n = len(pcp)
    return tuple(pcp[(i - semitones) % n] for i in range(n))


def parse_pcp_string(text: str) -> tuple[int, ...] | None:
    """'100010010000' (12 binary digits, index 0 = C) -> PCP, else None."""
    digits = text.replace(",", "").replace(" ", "").strip("[]()")
    if len(digits) == 12 and set(digits) <= {"0", "1"}:
        return tuple(int(c) for c in digits)
    return None


def parse_item(text: str, templates: dict[str, list[int]]) -> ParsedItem:
    raw = text.strip()
    if not raw:
        raise ChordInputError("Empty chord entry.")

    pcp = parse_pcp_string(raw)
    if pcp is not None:
        if not any(pcp):
            raise ChordInputError(f"'{raw}' is the empty PCP; it has no TIV.")
        return ParsedItem(label=raw, pcp=pcp, root=None, chord_type=None)

    m = _LABEL_RE.match(raw)
    if not m:
        raise ChordInputError(f"Cannot read '{raw}' as a chord label (e.g. C_maj, F#:min7) or 12-digit PCP.")
    type_text = m.group("type")
    chord_type = type_text if type_text in templates else TYPE_ALIASES.get(type_text)
    if chord_type is None or chord_type not in templates:
        known = ", ".join(templates)
        raise ChordInputError(f"Unknown chord type '{type_text}' in '{raw}'. Known types: {known}.")
    root = parse_root(m.group("letter"), m.group("acc"))
    pcp = transpose_pcp(templates[chord_type], root)
    return ParsedItem(label=f"{ROOT_NAMES[root]}_{chord_type}", pcp=pcp, root=root, chord_type=chord_type)
