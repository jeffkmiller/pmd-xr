import type { SequenceFile } from "../src";

/** A minimal valid sequence; `steps` chords with zero PMD between them. */
export function makeSequence(id = "seq-a", steps = 3): SequenceFile {
  const mp = { mag: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6], phase: [0, 0, 0, 0, 0, 0] };
  return {
    format: "pmd-xr/sequence",
    version: 1,
    id,
    title: `Sequence ${id}`,
    description: "",
    created: "2026-12-07T00:00:00+00:00",
    generator: { app: "test", appVersion: "0", library: "test", libraryVersion: "0" },
    options: { syntheticPhase: true, periodFix: false },
    steps: Array.from({ length: steps }, (_, i) => ({
      label: `S${i}`,
      pcp: [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0],
      root: 0,
      chordType: "maj",
      tiv: { mag: [...mp.mag], phase: [...mp.phase] },
      syntheticPhase: [false, false, false, false, false, false],
    })),
    transitions: Array.from({ length: Math.max(0, steps - 1) }, (_, i) => ({
      from: i,
      to: i + 1,
      pmd: { mag: [0, 0, 0, 0, 0, 0], phase: [0, 0, 0, 0, 0, 0] },
    })),
  };
}
