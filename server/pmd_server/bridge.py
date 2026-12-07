"""Adapter between the app and the tiv_pmd library.

THIS IS THE ONLY MODULE IN THE APP THAT MAY IMPORT tiv_pmd.
When the library is refactored, update the calls here and re-run
tests/test_bridge_contract.py, which pins the numbers the app relies on.
"""
from __future__ import annotations

import numpy as np

import tiv_pmd
from tiv_pmd import constants as tp_constants
from tiv_pmd import distances as tp_distances
from tiv_pmd import pcp as tp_pcp
from tiv_pmd.tiv import TIV

from .engine import PCP, MagPhase, PmdEngine, TivResult

# Chord types offered to users: the library's standard vocabulary plus the extended
# types the thesis discusses (dim7 and aug are the internally periodic ones).
_EXTRA_TYPES = ["dim7", "aug", "susp"]

# Components with |magnitude| below this have undefined phase (matches the library).
_ZERO_MAG = 1e-10


def _as_pcp_array(pcp: PCP) -> np.ndarray:
    return np.asarray(list(pcp), dtype=int)


def _mag_phase(arr: np.ndarray) -> MagPhase:
    """(6,2) [mag, phase] array -> MagPhase of plain floats."""
    return MagPhase(mag=tuple(float(v) for v in arr[:, 0]), phase=tuple(float(v) for v in arr[:, 1]))


class TivPmdEngine(PmdEngine):
    def library_name(self) -> str:
        return "tiv_pmd"

    def library_version(self) -> str:
        return str(tiv_pmd.__version__)

    def chord_type_templates(self) -> dict[str, list[int]]:
        types = list(tp_constants.CHORD_TYPE_TEMPLATES.keys()) + _EXTRA_TYPES
        templates = tp_pcp.create_chord_type_template(types)
        return {name: [int(v) for v in pcp] for name, pcp in templates.items()}

    def tiv(self, pcp: PCP) -> TivResult:
        vec = TIV.from_pcp(_as_pcp_array(pcp)).vector
        # A PMD from a chord to itself returns that chord's prepared mag/phase tuple
        # (undefined phases zeroed, then synthetic phases assigned).
        _, mp, _ = tp_distances.pmd_from_tiv_vecs_period_fix(vec, vec, adj_phase=True, period_fix=False)
        synthetic = tuple(bool(abs(m) < _ZERO_MAG) for m in np.abs(vec))
        return TivResult(tiv=_mag_phase(np.asarray(mp)), synthetic_phase=synthetic)

    def pmd(self, pcp_a: PCP, pcp_b: PCP, period_fix: bool) -> MagPhase:
        vec_a = TIV.from_pcp(_as_pcp_array(pcp_a)).vector
        vec_b = TIV.from_pcp(_as_pcp_array(pcp_b)).vector
        disp, _, _ = tp_distances.pmd_from_tiv_vecs_period_fix(
            vec_a, vec_b, adj_phase=True, period_fix=period_fix
        )
        return _mag_phase(np.asarray(disp))
