# Sequence file format — `pmd-xr/sequence` version 1

One JSON file = one sequence of chords with their TIVs and the PMDs between them.
Produced by the server (`POST /api/sequences`), the exporter
(`python -m pmd_server.export`), or your own tools. Definitions:
`server/pmd_server/schema.py` (writer) and `packages/core/src/sequence.ts` (reader, which
validates every file it opens).

```jsonc
{
  "format": "pmd-xr/sequence",
  "version": 1,
  "id": "08944a3268c4",              // stable id (hash of the chord list and options)
  "title": "ii–V–I in C",
  "description": "",
  "created": "2026-12-07T00:00:00+00:00",
  "generator": { "app": "pmd-xr-server", "appVersion": "0.1.0", "library": "tiv_pmd", "libraryVersion": "2.0.0a1" },
  "options": {
    "syntheticPhase": true,          // zero-magnitude components carry synthetic phases
    "periodFix": false               // PMD phases use the period modulus adjustment
  },
  "steps": [
    {
      "label": "D_min7",
      "pcp": [0,0,1,0,0,1,0,0,0,1,0,0], // long-form binary PCP, index 0 = C
      "root": 2,                        // pitch class of the root, or null (e.g. raw PCP input)
      "chordType": "min7",              // or null
      "tiv": {
        "mag":   [m1, m2, m3, m4, m5, m6],   // normalised magnitudes, 0..1
        "phase": [p1, p2, p3, p4, p5, p6]    // radians
      },
      "syntheticPhase": [false, false, false, false, false, false]
    }
  ],
  "transitions": [
    {
      "from": 0, "to": 1,
      "pmd": {
        "mag":   [dm1, ..., dm6],       // Δ magnitude, B − A
        "phase": [dp1, ..., dp6]        // wrapped Δ phase (radians)
      }
    }
  ]
}
```

## Rules

- Exactly 6 magnitudes, 6 phases, 6 `syntheticPhase` flags per step; 12 binary PCP values.
- `transitions` normally link consecutive steps (`from: i, to: i+1`); an empty list is a
  single TIV (or unrelated TIVs).
- Values from the library are rounded to 5 decimal places.
- Unknown extra fields are ignored by the reader. Incompatible changes will increase `version`.

## Writing your own exporter

Any tool can produce these files. The simplest route from Python is to reuse the server package:

```python
from pmd_server.bridge import TivPmdEngine
from pmd_server.schema import SequenceRequest
from pmd_server.sequences import build_sequence, to_json

seq = build_sequence(SequenceRequest(items=["D_min7", "G_dom7", "C_maj7"], title="ii–V–I"), TivPmdEngine())
open("ii_v_i.json", "w").write(to_json(seq))
```
