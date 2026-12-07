import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseSequenceFile } from "@pmd-xr/core";
import { pmdArc, plotGeometry, slicePoint, wrapAngle } from "../src/geometry";

const sample = (name: string) =>
  parseSequenceFile(JSON.parse(readFileSync(join(import.meta.dirname, "../../../apps/viewer/public/samples", name), "utf8")));

describe("slicePoint", () => {
  it("puts phase 0 at 3 o'clock (+z) and phase π/2 at 12 o'clock (+y)", () => {
    const [x0, y0, z0] = slicePoint(2, 1, 0);
    expect([x0, y0, z0]).toEqual([2, 0, 1]);
    const [, y1, z1] = slicePoint(0, 1, Math.PI / 2);
    expect(y1).toBeCloseTo(1);
    expect(z1).toBeCloseTo(0);
  });
});

describe("wrapAngle", () => {
  it.each([
    [0, 0],
    [Math.PI, Math.PI],
    [-Math.PI, Math.PI],
    [3 * Math.PI, Math.PI],
    [2 * Math.PI + 0.5, 0.5],
    [-0.5, -0.5],
  ])("wrapAngle(%d) = %d", (a, w) => expect(wrapAngle(a)).toBeCloseTo(w));
});

describe("pmdArc", () => {
  it("turns through exactly the PMD phase, in its direction", () => {
    const arc = pmdArc(0, { mag: 1, phase: 0 }, { mag: 0, phase: -Math.PI / 2 }, { mag: 1, phase: -Math.PI / 2 }, 4);
    expect(arc.consistent).toBe(true);
    // Halfway through a clockwise quarter turn: angle -π/4, so y < 0.
    const mid = arc.points[2]!;
    expect(mid[0]).toBeCloseTo(0.5);
    expect(mid[1]).toBeCloseTo(-Math.SQRT1_2);
    expect(mid[2]).toBeCloseTo(Math.SQRT1_2);
  });

  it("treats a 2π-equivalent end phase as consistent", () => {
    const arc = pmdArc(0, { mag: 0.5, phase: 3 }, { mag: 0, phase: 0.5 }, { mag: 0.5, phase: 3.5 - 2 * Math.PI });
    expect(arc.consistent).toBe(true);
  });

  it("flags a PMD that does not land on the next TIV", () => {
    const arc = pmdArc(0, { mag: 0.5, phase: 0 }, { mag: 0.5, phase: 0 }, { mag: 1, phase: Math.PI / 2 });
    expect(arc.consistent).toBe(false);
  });

  it("ignores phase when the target magnitude is zero", () => {
    const arc = pmdArc(0, { mag: 0.5, phase: 1 }, { mag: -0.5, phase: 0 }, { mag: 0, phase: 2 });
    expect(arc.consistent).toBe(true);
  });
});

describe("plotGeometry on real (tiv_pmd-generated) samples", () => {
  it.each(["jazz_prog_1.json", "riemannian_c.json", "all_types_c.json", "major_transpositions.json"])(
    "%s: every PMD arc lands on the next TIV when period fix is off",
    (name) => {
      const g = plotGeometry(sample(name));
      expect(g.inconsistencies).toEqual([]);
    },
  );

  it("a single TIV has points but no arcs", () => {
    const g = plotGeometry(sample("single_c_major.json"));
    expect(g.points.every((p) => p.length === 1)).toBe(true);
    expect(g.arcs.every((a) => a.length === 0)).toBe(true);
  });
});
