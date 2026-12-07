# PMD-XR

An immersive visualiser for **Polar Manhattan Displacement (PMD)** — a directional,
additive measure of harmonic movement between chords, built on **Tonal Interval Vectors
(TIVs)**, the discrete Fourier transform of a pitch-class profile.

Each chord sequence is drawn as a cylinder: one slice per chord, with the six Fourier
components shown as points at (magnitude, phase), and the PMD between chords drawn as arcs
that turn through exactly the PMD's phase displacement. Any number of sequences can be shown
at once — stacked for comparison by default — on a Meta Quest 3 (WebXR) or in a desktop browser.

Developed as part of PhD research on harmonic description and sequence analysis
(J. K. Miller, Queen Mary University of London).

**Try it (standalone mode, bundled examples):** https://jeffkmiller.github.io/pmd-xr/

## Quick start

```sh
TIV_PMD_PATH=/path/to/tiv_pmd_v2 ./scripts/setup.sh   # once
./scripts/serve.sh                                     # serve on your network over HTTPS
```

Open the printed address on a computer or in the Quest browser, then press **Enter VR**.

## Documentation

- [Specification](docs/SPEC.md) — what the app does, and the phased plan
- [Architecture](docs/ARCHITECTURE.md) — how it is built, and why
- [Data format](docs/DATA_FORMAT.md) — sequence files, for writing your own exporters
- [Development setup](docs/DEV_SETUP.md) — including viewing on the Quest
- [Security](docs/SECURITY.md) — rules for this public repository
- [Assumptions and open questions](docs/ASSUMPTIONS.md)

## Licence

MIT — see [LICENSE](LICENSE).
