# PMD-XR — Architecture

```
server/ (Python, FastAPI)
  pmd_server/engine.py    PmdEngine interface: the maths the app needs, in the app's terms
  pmd_server/bridge.py    TivPmdEngine: the ONLY module that imports tiv_pmd
  pmd_server/chords.py    chord-label / PCP parsing (spelling + transposing templates)
  pmd_server/schema.py    sequence file format (pydantic), mirrors packages/core/src/sequence.ts
  pmd_server/sequences.py input -> SequenceFile via a PmdEngine
  pmd_server/app.py       /api/* + serves the built viewer (+ session sync in phase 6)
  pmd_server/export.py    CLI exporter for standalone files
  make_samples.py         regenerates apps/viewer/public/samples

packages/core      state, commands, reducer, store, layout, sequence format, palette
                   (no rendering imports — enforced by lint)
packages/render    Three.js: PlotView (one per plot), SceneView (keeps views in step with state)
packages/xr        (phase 5) WebXR input: controllers, hands, grab/scale, in-world panel
apps/viewer        Vite app composing the above; desktop panel; data sources
```

## Principles

1. **The maths lives in one place: the tiv_pmd library**, called only through
   `server/pmd_server/bridge.py`. The browser never computes TIVs or PMDs; it draws and
   plays numbers it is given. When the library is refactored, update `bridge.py` and run
   `server/tests/test_bridge_contract.py`.
2. **The data format belongs to the app.** Sequence files and network messages carry
   plain numbers (`docs/DATA_FORMAT.md`), so library changes do not break files or clients.
3. **One-way data flow.** `SceneState` (packages/core/src/state.ts) is the single source of
   truth. Every input — mouse, controller, hand, desktop panel, in-VR panel, remote user —
   produces a `Command`; `reduce(state, command)` makes the new state; the scene is redrawn
   from state. Nothing mutates state or reaches into another component directly.
4. **Plots are autonomous and unlimited.** `SceneState.plots` holds any number of
   `PlotState`s, each with its own sequence, display options and spin. `SceneView` keeps one
   `PlotView` per plot. Controls target the selection (or all plots), never "the plot".
5. **Multi-user by construction.** Because commands are plain JSON and state changes only
   through them, a session (phase 6) is: clients send commands to the server; the server
   orders and broadcasts them; every client reduces the same commands to the same state.
   Per-person data (viewpoint, hand positions) travels as presence messages, not state.

## Coordinates and units

- Plot-local: time axis along +x, step *i* at x = *i*; slice in the y–z plane; component
  at (x, r·sin φ, r·cos φ). Radius 1 = magnitude 1 (TIV magnitudes are normalised to ≤ 1).
- Layout places plots in the **workspace**; the workspace has a world transform
  (default: 1.5 m ahead, 1.5 m high, scale 0.15 m per unit) that grabbing "everything" changes.

## Modes

- **Server mode**: the viewer is served by `pmd_server`; `/api/health` responds; chord
  entry is enabled; sessions (phase 6) use a WebSocket on the same origin.
- **Standalone mode**: static hosting (GitHub Pages). `/api/health` is absent; the viewer
  offers bundled samples and opening local files only.

## Testing

| Layer | Tests | Runs in CI |
|---|---|---|
| Library contract | `server/tests/test_bridge_contract.py` | no (tiv_pmd is not public) — run locally |
| Server | parsing, API (with a fake engine) | yes |
| core | format validation (incl. every bundled sample), reducer, layout, store | yes |
| render | geometry: slice points, PMD arcs, consistency checks on real samples | yes |
| Secrets | gitleaks over full history | yes, and pre-commit locally |

## Performance budget (Quest 3)

72 Hz minimum, 90 Hz target. Points use instanced meshes; each component thread is one
mesh per transition. Phase 9 will merge threads per plot and add level of detail if
plot counts or sequence lengths demand it.
