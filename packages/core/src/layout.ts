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
