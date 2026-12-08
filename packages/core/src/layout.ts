/**
 * Where each plot sits inside the workspace. Units: one cylinder radius = 1; one step = STEP_SPACING.
 * Plot-local frame: the time axis runs along +x from step 0 at x = 0.
 */
import { IDENTITY, type PlotId, type SceneState, type Transform } from "./state";

export const CYLINDER_RADIUS = 1;
export const STEP_SPACING = 1;

/** Length of a plot along its axis (zero for a single TIV). */
export function plotLength(stepCount: number): number {
  return Math.max(0, stepCount - 1) * STEP_SPACING;
}

/**
 * Placement of every plot. Plots are aligned at step 0, so step i of every plot lines up,
 * which is what makes stacked sequences easy to compare.
 */
export function computePlacements(state: SceneState): Record<PlotId, Transform> {
  const pitch = 2 * CYLINDER_RADIUS + state.layout.gap;
  const out: Record<PlotId, Transform> = {};
  state.plotOrder.forEach((id, i) => {
    const plot = state.plots[id];
    if (!plot) return;
    if (plot.placement) {
      out[id] = plot.placement;
      return;
    }
    // "stack": first plot on top, then downwards. "row": first plot nearest, then away from the viewer.
    const position: Transform["position"] = state.layout.kind === "stack" ? [0, -i * pitch, 0] : [0, 0, -i * pitch];
    out[id] = { ...IDENTITY, position };
  });
  return out;
}

type Quat4 = Transform["rotation"];

function quatMultiply(a: Quat4, b: Quat4): Quat4 {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}

function quatRotate(q: Quat4, v: Transform["position"]): Transform["position"] {
  const r = quatMultiply(quatMultiply(q, [v[0], v[1], v[2], 0]), [-q[0], -q[1], -q[2], q[3]]);
  return [r[0], r[1], r[2]];
}

/**
 * Turn a plot side to side: rotate its placement about the vertical (workspace y) axis through
 * the middle of its time axis, so the middle stays where it is.
 */
export function turnAboutMiddle(t: Transform, stepCount: number, angle: number): Transform {
  const half = (plotLength(stepCount) / 2) * t.scale;
  const offset = quatRotate(t.rotation, [half, 0, 0]);
  const middle: Transform["position"] = [t.position[0] + offset[0], t.position[1] + offset[1], t.position[2] + offset[2]];
  const turn: Quat4 = [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)];
  const back = quatRotate(turn, [-offset[0], -offset[1], -offset[2]]);
  return {
    position: [middle[0] + back[0], middle[1] + back[1], middle[2] + back[2]],
    rotation: quatMultiply(turn, t.rotation),
    scale: t.scale,
  };
}
