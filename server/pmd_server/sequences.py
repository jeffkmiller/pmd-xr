"""Building SequenceFile objects from user input, using a PmdEngine."""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone

from . import __version__
from .chords import parse_item
from .engine import MagPhase, PmdEngine
from .schema import (
    Generator,
    MagPhaseModel,
    SequenceFile,
    SequenceOptions,
    SequenceRequest,
    Step,
    Transition,
)


def _mp(mp: MagPhase) -> MagPhaseModel:
    return MagPhaseModel(mag=list(mp.mag), phase=list(mp.phase))


def sequence_id(items: list[str], period_fix: bool) -> str:
    """Deterministic id: the same input always gives the same id."""
    payload = json.dumps({"items": items, "periodFix": period_fix})
    return hashlib.sha1(payload.encode()).hexdigest()[:12]


def build_sequence(req: SequenceRequest, engine: PmdEngine, created: datetime | None = None) -> SequenceFile:
    templates = engine.chord_type_templates()
    parsed = [parse_item(text, templates) for text in req.items]

    steps = []
    for item in parsed:
        result = engine.tiv(item.pcp)
        steps.append(
            Step(
                label=item.label,
                pcp=list(item.pcp),
                root=item.root,
                chord_type=item.chord_type,
                tiv=_mp(result.tiv),
                synthetic_phase=list(result.synthetic_phase),
            )
        )

    transitions = [
        Transition.model_validate(
            {"from": i, "to": i + 1, "pmd": _mp(engine.pmd(parsed[i].pcp, parsed[i + 1].pcp, req.period_fix))}
        )
        for i in range(len(parsed) - 1)
    ]

    labels = [p.label for p in parsed]
    return SequenceFile(
        id=sequence_id(labels, req.period_fix),
        title=req.title or " – ".join(labels),
        description=req.description,
        created=(created or datetime.now(timezone.utc)).isoformat(timespec="seconds"),
        generator=Generator(
            app="pmd-xr-server",
            app_version=__version__,
            library=engine.library_name(),
            library_version=engine.library_version(),
        ),
        options=SequenceOptions(synthetic_phase=True, period_fix=req.period_fix),
        steps=steps,
        transitions=transitions,
    )


def to_json(seq: SequenceFile) -> str:
    return seq.model_dump_json(by_alias=True, indent=2)
