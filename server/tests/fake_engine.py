"""A stand-in PmdEngine for tests that must run without tiv_pmd (e.g. in CI)."""
from __future__ import annotations

from pmd_server.engine import PCP, MagPhase, TivResult

TEMPLATES = {
    "maj": [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0],
    "min": [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0],
    "dom7": [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    "dim7": [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0],
}


class FakeEngine:
    """Returns simple, recognisable numbers: magnitudes = cardinality / 12, phases = root guess."""

    def library_name(self) -> str:
        return "fake"

    def library_version(self) -> str:
        return "0"

    def chord_type_templates(self) -> dict[str, list[int]]:
        return {k: list(v) for k, v in TEMPLATES.items()}

    def tiv(self, pcp: PCP) -> TivResult:
        card = sum(pcp) / 12
        return TivResult(tiv=MagPhase(mag=(card,) * 6, phase=(0.0,) * 6), synthetic_phase=(False,) * 6)

    def pmd(self, pcp_a: PCP, pcp_b: PCP, period_fix: bool) -> MagPhase:
        delta = (sum(pcp_b) - sum(pcp_a)) / 12
        return MagPhase(mag=(delta,) * 6, phase=(0.5 if period_fix else 0.25,) * 6)
