"""Wire/file format for sequences (docs/DATA_FORMAT.md). JSON keys are camelCase.

This format belongs to the app, not to the PMD library: it carries plain numbers only,
so saved files and the viewer are unaffected by library refactors.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

FORMAT_ID = "pmd-xr/sequence"
FORMAT_VERSION = 1


class _Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class MagPhaseModel(_Model):
    mag: list[float] = Field(min_length=6, max_length=6)
    phase: list[float] = Field(min_length=6, max_length=6)


class Step(_Model):
    label: str
    pcp: list[int] = Field(min_length=12, max_length=12)
    root: int | None = None
    chord_type: str | None = None
    tiv: MagPhaseModel
    synthetic_phase: list[bool] = Field(min_length=6, max_length=6)


class Transition(_Model):
    from_: int = Field(alias="from")
    to: int
    pmd: MagPhaseModel


class Generator(_Model):
    app: str
    app_version: str
    library: str
    library_version: str


class SequenceOptions(_Model):
    synthetic_phase: bool = True
    period_fix: bool = False


class SequenceFile(_Model):
    format: Literal["pmd-xr/sequence"] = FORMAT_ID
    version: Literal[1] = FORMAT_VERSION
    id: str
    title: str
    description: str = ""
    created: str
    generator: Generator
    options: SequenceOptions
    steps: list[Step]
    transitions: list[Transition]


class SequenceRequest(_Model):
    """Input to POST /api/sequences and the exporter."""

    items: list[str] = Field(min_length=1, description="Chord labels (C_maj, F#:min7) or 12-digit PCPs")
    title: str | None = None
    description: str = ""
    period_fix: bool = False
