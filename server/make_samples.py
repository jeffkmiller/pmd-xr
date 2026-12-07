"""Regenerate the sample sequences bundled with the viewer (apps/viewer/public/samples).

    cd server && .venv/bin/python make_samples.py

Ported from the 2025 prototype's tiv_data/*.psv files, which stored precomputed TIVs;
here they are recomputed from chord lists so they always match the current library.
"""
from __future__ import annotations

import json
from pathlib import Path

from pmd_server.bridge import TivPmdEngine
from pmd_server.schema import SequenceRequest
from pmd_server.sequences import build_sequence, to_json

OUT = Path(__file__).resolve().parents[1] / "apps" / "viewer" / "public" / "samples"

C_MAJOR_SCALE = "101011010101"
G_MAJOR_SCALE = "101010110101"

# Quinn's harmonic prototypes, one per DFT component (short-form PCPs, from tiv_pmd constants).
QUINN = [[0, 1, 2, 3, 4, 5], [0, 1, 2, 6, 7, 8], [0, 1, 4, 5, 8, 9], [0, 1, 3, 4, 6, 7, 9, 10], [0, 2, 4, 5, 7, 9], [0, 2, 4, 6, 8, 10]]


def pcp_string(pitch_classes: list[int]) -> str:
    return "".join("1" if i in pitch_classes else "0" for i in range(12))


SAMPLES: dict[str, dict] = {
    "jazz_prog_1": {"title": "Jazz progression 1", "items": "C_maj E_dom7 A_min7 F_maj D_min7 G_dom7 C_maj D_min7 Db_dom7 C_maj"},
    "blues_c": {"title": "Blues in C (fragment)", "items": "C_maj F_maj C_maj G_maj G_dom7 C_maj"},
    "dominants_c": {"title": "Dominants and tritone substitution in C", "items": "C_maj G_dom7 Db_dom7 B_dim C_maj"},
    "diatonic_triads_c": {"title": "Diatonic triads of C major", "items": "C_maj D_min E_min F_maj G_maj A_min B_dim C_maj"},
    "all_types_c": {"title": "All chord types on C", "items": "C_maj C_maj7 C_dom7 C_min7 C_hdim7 C_dim7 C_dim C_aug C_sus4 C_minmaj7"},
    "major_transpositions": {"title": "C major through 12 transpositions", "items": "C Db D Eb E F F# G Ab A Bb B C"},
    "riemannian_c": {"title": "Riemannian transforms around C major", "items": "C_maj A_min C_maj C_min C_maj E_min C_maj Db_min C_maj F_min C_maj Ab_min C_maj"},
    "riemannian_db": {"title": "Riemannian transforms around Db major", "items": "Db_maj Bb_min Db_maj Db_min Db_maj F_min Db_maj D_min Db_maj F#_min Db_maj A_min Db_maj"},
    "ii_v_i_c": {"title": "ii–V–I in C", "items": "D_min7 G_dom7 C_maj7"},
    "ii_v_i_eb": {"title": "ii–V–I in Eb", "items": "F_min7 Bb_dom7 Eb_maj7"},
    "c_c7": {"title": "C to C7", "items": "C_maj C_dom7"},
    "scale_gdom7_scale": {"title": "C major scale – G7 – G major scale", "items": f"{C_MAJOR_SCALE} G_dom7 {G_MAJOR_SCALE}"},
    "single_pitches": {"title": "Single pitches C – D – E – C", "items": " ".join(pcp_string([p]) for p in [0, 2, 4, 0])},
    "quinn_prototypes": {"title": "Quinn's prototypes (F1–F6)", "items": " ".join(pcp_string(q) for q in QUINN)},
    "single_c_major": {"title": "C major (single TIV)", "items": "C_maj"},
}


def main() -> None:
    engine = TivPmdEngine()
    OUT.mkdir(parents=True, exist_ok=True)
    index = []
    for name, spec in SAMPLES.items():
        seq = build_sequence(SequenceRequest(items=spec["items"].split(), title=spec["title"]), engine)
        seq.created = "2026-12-07T00:00:00+00:00"  # fixed, so regenerating does not churn files
        (OUT / f"{name}.json").write_text(to_json(seq) + "\n")
        index.append({"file": f"{name}.json", "title": spec["title"], "steps": len(seq.steps)})
        print(f"{name}: {len(seq.steps)} steps")
    (OUT / "index.json").write_text(json.dumps({"samples": index}, indent=2) + "\n")


if __name__ == "__main__":
    main()
