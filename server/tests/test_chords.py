import pytest

from pmd_server.chords import ChordInputError, parse_item, transpose_pcp
from tests.fake_engine import TEMPLATES


@pytest.mark.parametrize(
    "text, label, root, chord_type",
    [
        ("C_maj", "C_maj", 0, "maj"),
        ("F#:min", "F#_min", 6, "min"),
        ("Fs_dom7", "F#_dom7", 6, "dom7"),  # tiv_pmd spelling of F sharp
        ("Bb7", "Bb_dom7", 10, "dom7"),
        ("Db", "Db_maj", 1, "maj"),
        ("Cb_maj", "B_maj", 11, "maj"),
        ("e m", "E_min", 4, "min"),
    ],
)
def test_parse_labels(text, label, root, chord_type):
    item = parse_item(text, TEMPLATES)
    assert (item.label, item.root, item.chord_type) == (label, root, chord_type)
    assert item.pcp == transpose_pcp(TEMPLATES[chord_type], root)


def test_transpose_moves_root():
    d_major = transpose_pcp(TEMPLATES["maj"], 2)
    assert [i for i, v in enumerate(d_major) if v] == [2, 6, 9]


def test_parse_pcp_string():
    item = parse_item("100010010000", TEMPLATES)
    assert item.pcp == tuple(TEMPLATES["maj"]) and item.root is None and item.chord_type is None


@pytest.mark.parametrize("bad", ["", "H_maj", "C_blah", "000000000000", "10001001"])
def test_rejects_bad_input(bad):
    with pytest.raises(ChordInputError):
        parse_item(bad, TEMPLATES)
