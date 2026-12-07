"""Contract tests: the numbers the app relies on from tiv_pmd.

Run these after any refactor of the PMD library. If one fails, either the adapter
(pmd_server/bridge.py) needs updating, or the library's behaviour has changed and
the expected values below must be re-confirmed against the thesis.

Skipped automatically where tiv_pmd is not installed (e.g. GitHub CI).
"""
import math

import pytest

pytest.importorskip("tiv_pmd")

from pmd_server.bridge import TivPmdEngine  # noqa: E402
from pmd_server.chords import parse_item  # noqa: E402

ATOL = 2e-5  # library rounds to 5 decimal places
PI = math.pi


@pytest.fixture(scope="module")
def engine():
    return TivPmdEngine()


@pytest.fixture(scope="module")
def pcp(engine):
    templates = engine.chord_type_templates()
    return lambda label: parse_item(label, templates).pcp


def close(actual, expected):
    return all(math.isclose(a, e, abs_tol=ATOL) for a, e in zip(actual, expected, strict=True))


def test_vocabulary_includes_periodic_types(engine):
    types = engine.chord_type_templates()
    for name in ["maj", "min", "maj7", "min7", "dom7", "dim", "hdim7", "minmaj7", "dim7", "aug"]:
        assert name in types
    assert types["maj"] == [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0]


def test_c_major_tiv(engine, pcp):
    r = engine.tiv(pcp("C_maj"))
    assert close(r.tiv.mag, [0.17255, 0.33333, 0.74536, 0.57735, 0.64395, 0.33333])
    assert close(r.tiv.phase, [-3 * PI / 4, 0.0, 0.46365, -PI / 2, PI / 4, 0.0])
    assert r.synthetic_phase == (False,) * 6


def test_magnitudes_are_normalised(engine, pcp):
    for label in ["C_maj", "D_min7", "E_dim7", "F_aug", "G_hdim7"]:
        assert all(0.0 <= m <= 1.0 + ATOL for m in engine.tiv(pcp(label)).tiv.mag)


def test_synthetic_phases_for_dim7(engine, pcp):
    r = engine.tiv(pcp("D_dim7"))
    assert r.synthetic_phase == (True, True, True, False, True, True)
    # Synthetic phase = -shift * k*pi/6 for the normal-form shift (2 semitones for D).
    assert close(r.tiv.phase[:2], [-PI / 3, -2 * PI / 3])


def test_pmd_c_major_to_g_dom7(engine, pcp):
    d = engine.pmd(pcp("C_maj"), pcp("G_dom7"), period_fix=False)
    assert close(d.mag, [-0.04314, -0.08333, -0.39181, 0.08409, -0.16099, 0.16667])
    assert close(d.phase, [0.0, 0.0, 1.89254, -2.28452, 0.0, PI])


def test_pmd_transpositional_invariance(engine, pcp):
    a = engine.pmd(pcp("C_maj"), pcp("G_dom7"), period_fix=False)
    b = engine.pmd(pcp("D_maj"), pcp("A_dom7"), period_fix=False)
    assert close(a.mag, b.mag) and close(a.phase, b.phase)


def test_pmd_skew_symmetry_of_magnitudes(engine, pcp):
    ab = engine.pmd(pcp("C_maj"), pcp("A_min7"), period_fix=False)
    ba = engine.pmd(pcp("A_min7"), pcp("C_maj"), period_fix=False)
    assert close(ab.mag, [-m for m in ba.mag])


def test_period_fix_changes_phase_for_dim7_target(engine, pcp):
    plain = engine.pmd(pcp("C_maj"), pcp("Eb_dim7"), period_fix=False)
    fixed = engine.pmd(pcp("C_maj"), pcp("Eb_dim7"), period_fix=True)
    assert close(plain.phase, [3 * PI / 4, 0.0, -0.46365, PI / 2, -PI / 4, 0.0])
    assert close(fixed.phase, [-PI / 4, 0.0, -0.46365, 0.0, -PI / 4, 0.0])
    assert close(plain.mag, fixed.mag)
