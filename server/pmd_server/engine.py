"""The maths engine interface the app depends on.

The app never calls the PMD library directly. It calls an object satisfying `PmdEngine`,
whose methods are phrased in the app's own terms and exchange only plain Python values
(lists of floats/ints, tuples). `bridge.TivPmdEngine` implements it on top of tiv_pmd;
tests can substitute a fake. When the library is refactored, only bridge.py changes.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol, Sequence

PCP = Sequence[int]  # long-form binary pitch-class profile, length 12, index 0 = C


@dataclass(frozen=True)
class MagPhase:
    """Six (magnitude, phase) pairs: one per DFT component k = 1..6."""

    mag: tuple[float, ...]
    phase: tuple[float, ...]


@dataclass(frozen=True)
class TivResult:
    tiv: MagPhase
    synthetic_phase: tuple[bool, ...]  # True where magnitude is zero and the phase was synthesised


class PmdEngine(Protocol):
    def library_name(self) -> str: ...

    def library_version(self) -> str: ...

    def chord_type_templates(self) -> dict[str, list[int]]:
        """Chord type name -> long-form PCP template rooted at C."""
        ...

    def tiv(self, pcp: PCP) -> TivResult:
        """TIV of a PCP, with synthetic phases assigned to zero-magnitude components."""
        ...

    def pmd(self, pcp_a: PCP, pcp_b: PCP, period_fix: bool) -> MagPhase:
        """Polar Manhattan Displacement from chord A to chord B."""
        ...
