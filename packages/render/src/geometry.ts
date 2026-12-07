/**
 * Pure geometry for a plot (no Three.js), so it can be unit-tested.
 *
 * Plot-local frame: time axis along +x (step i at x = i * STEP_SPACING). Each slice lies
 * in the y-z plane. A component with magnitude r and phase θ sits at
 *   (x, y, z) = (x, r·sin θ, r·cos θ)
 * i.e. θ = 0 is "3 o'clock" and θ increases anticlockwise when looking along the
 * time axis from the start of the sequence.
 */
import { COMPONENT_COUNT, STEP_SPACING, type SequenceFile } from "@pmd-xr/core";

export type Point3 = [number, number, number];

/** Sample points per PMD arc. */
export const ARC_SAMPLES = 32;

/** Values in files are rounded to 5 d.p.; allow for that when checking consistency. */
export const CONSISTENCY_TOL = 1e-3;

export function slicePoint(step: number, mag: number, phase: number): Point3 {
  return [step * STEP_SPACING, mag * Math.sin(phase), mag * Math.cos(phase)];
}

/** Signed angle wrapped to (-π, π]. */
export function wrapAngle(a: number): number {
  const w = a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
  return w === -Math.PI ? Math.PI : w;
}

export interface ArcResult {
  points: Point3[];
  /**
   * False when starting TIV + PMD does not land on the next step's TIV for this component
   * (e.g. with the period modulus adjustment). The arc is still drawn as the PMD dictates.
   */
  consistent: boolean;
  /** Where the PMD actually lands, and where the next step's TIV is. */
  end: Point3;
  target: Point3;
}

/**
 * The arc for one component across one transition: radius changes linearly by Δm while
 * the angle turns through exactly Δφ (the PMD's wrapped phase displacement). The drawing
 * therefore *is* the PMD, including its direction of rotation.
 */
export function pmdArc(
  fromStep: number,
  start: { mag: number; phase: number },
  delta: { mag: number; phase: number },
  target: { mag: number; phase: number },
  samples = ARC_SAMPLES,
): ArcResult {
  const points: Point3[] = [];
  for (let s = 0; s <= samples; s++) {
    const t = s / samples;
    points.push(slicePoint(fromStep + t, start.mag + t * delta.mag, start.phase + t * delta.phase));
  }
  const endMag = start.mag + delta.mag;
  const magOk = Math.abs(endMag - target.mag) < CONSISTENCY_TOL;
  // Phase is irrelevant where the target magnitude is zero (the point is on the axis).
  const phaseOk = target.mag < CONSISTENCY_TOL || Math.abs(wrapAngle(start.phase + delta.phase - target.phase)) < CONSISTENCY_TOL;
  return {
    points,
    consistent: magOk && phaseOk,
    end: points[points.length - 1]!,
    target: slicePoint(fromStep + 1, target.mag, target.phase),
  };
}

export interface Inconsistency {
  transition: number;
  component: number;
}

export interface PlotGeometry {
  /** points[k][i]: component k at step i. */
  points: Point3[][];
  /** arcs[k][j]: component k across transition j. */
  arcs: ArcResult[][];
  inconsistencies: Inconsistency[];
}

export function plotGeometry(seq: SequenceFile): PlotGeometry {
  const points: Point3[][] = [];
  const arcs: ArcResult[][] = [];
  const inconsistencies: Inconsistency[] = [];
  for (let k = 0; k < COMPONENT_COUNT; k++) {
    points.push(seq.steps.map((s, i) => slicePoint(i, s.tiv.mag[k]!, s.tiv.phase[k]!)));
    arcs.push(
      seq.transitions.map((t, j) => {
        const a = seq.steps[t.from]!.tiv;
        const b = seq.steps[t.to]!.tiv;
        const arc = pmdArc(
          t.from,
          { mag: a.mag[k]!, phase: a.phase[k]! },
          { mag: t.pmd.mag[k]!, phase: t.pmd.phase[k]! },
          { mag: b.mag[k]!, phase: b.phase[k]! },
        );
        if (!arc.consistent) inconsistencies.push({ transition: j, component: k });
        return arc;
      }),
    );
  }
  return { points, arcs, inconsistencies };
}
