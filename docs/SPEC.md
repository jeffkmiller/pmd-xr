# PMD-XR — Specification

Agreed scope for the immersive visualiser of Tonal Interval Vectors (TIVs) and Polar
Manhattan Displacement (PMD) sequences. Decisions recorded 2026-12-07.

## Purpose

Let researchers and audiences *see and hear* PMD: how chord sequences move through TIV
space, and how two or more sequences compare — with a Meta Quest 3 headset, a normal
monitor, or several of each at once.

## Users and modes

| Mode | Where | What works |
|---|---|---|
| **Server** (live session) | Laptop runs `scripts/serve.sh`; headsets and PCs on the same network open its address | Everything: compute new sequences, multi-user (phase 6), audio input (phase 8) |
| **Standalone / viewer-only** | GitHub Pages, or any static hosting | View bundled samples and sequence files opened from disk; no computation, no shared session |

- Fully immersive VR on Quest 3 (`immersive-vr`). AR/passthrough only if it comes for free.
- Desktop browsers get the same scene with mouse/keyboard controls.
- Multi-user (phase 6): one shared scene; each person has their own viewpoint; anyone may
  manipulate it; an **optional presenter lock** restricts control to one person; a
  **follow** mode lets others see from the presenter's viewpoint. Same network first; remote later.

## What is drawn

One **plot** per sequence. Any number of plots may be shown at once; each is autonomous.

- **Cylinder**: axis = time (one step per chord), radius 1.
- **Slice** at each step = one TIV: six points, component F1–F6, at radius = magnitude,
  angle = phase. Phase 0 is at 3 o'clock looking along the axis from the start; angles
  increase anticlockwise. A single TIV is a plot with one slice.
- **Arc** between consecutive slices = the PMD for that component: radius changes by Δm
  while the angle turns through exactly Δφ (the PMD's wrapped phase displacement). The
  drawing *is* the PMD, including its direction of rotation.
- Where a PMD does not land on the next TIV (seen with the period modulus adjustment),
  the arc is drawn as the PMD dictates and an **orange dashed link** joins its end to the
  actual next TIV; the panel reports it.
- Guides: translucent shell, axis, slice circles, radial lines (2–12 divisions), labels.
  Each, and each component, can be toggled per plot.
- Zero-magnitude components use the thesis's **synthetic phases** (from the normal form).

## Arrangement and comparison

- Default layout: plots **stacked one above another**, aligned so step *i* of every plot
  lines up vertically. Alternative: side by side. Explicit placement per plot is possible.
- Controls act on the **selected plots** (or all plots when none are selected). Groups of
  plots can be moved/scaled/rotated together (phase 4/5).
- Sequences can be shown in their **native transposition** and **aligned to a common
  starting transposition** (phase 4); differences between plots can be highlighted.

## Data input

- Chord labels (`C_maj`, `F#:min7`, `Bb7`, …) or 12-digit binary PCPs, computed on the
  server by the PMD library.
- Sequence files (`docs/DATA_FORMAT.md`), e.g. exported by `python -m pmd_server.export`.
- Later (phase 8): audio files (wav, flac, mp3, …) → PCP sequence → TIV → PMD.

## Playback (phase 7)

- **Play**: from a starting chord (or TIV) and a PMD sequence, reconstruct each chord:
  starting TIV + accumulated PMD → TIV → inverse DFT → PCP.
- If a reconstructed TIV matches no pitch-class set, **snap to the nearest PCP and flag it**
  (may change later). Behaviour with period-adjusted PMDs is to be observed.
- Voicing: close position above a reference pitch, with an **optional bass note** on the
  root (user toggle). Simple synthesised sound initially.
- Compare sequences by ear: play A then B, or together; mute/solo per plot; a playback
  marker moves along each cylinder.

## Out of scope for now

- The crimped-cylinder chord-transition-graph manifold (may return as another plot type).
- Remote (internet) multi-user sessions.
- Perceptual modelling; register/timbre beyond the simple synth.

## Phases

| # | Phase | Status |
|---|---|---|
| 0 | Specification and architecture | done (this document) |
| 1 | Pipeline: repo, server, viewer on desktop and Quest over HTTPS | done, awaiting headset check |
| 2 | Data: sequence format, samples, chord entry | largely done |
| 3 | Single plot: full cylinder rendering, tooltips | rendering done; tooltips to do |
| 4 | Multiple plots: layouts, selection, groups, transposition alignment, difference highlighting | started (stack/row layouts, selection) |
| 5 | VR interaction: controllers, hands, grab/scale/rotate plots or groups, in-VR panel | |
| 6 | Multi-user: shared session, presenter lock, follow mode, desktop viewers | |
| 7 | Play: reconstruction, synth, playback marker, A/B comparison | |
| 8 | Audio input | |
| 9 | Performance and polish | |
