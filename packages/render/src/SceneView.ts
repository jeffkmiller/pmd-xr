/**
 * Keeps the Three.js scene in step with SceneState: one PlotView per plot, created,
 * updated or disposed as state changes. Holds no state of its own beyond the views.
 */
import * as THREE from "three";
import { computePlacements, type PlotId, type SceneState, type Transform } from "@pmd-xr/core";
import { describeFeature } from "./features";
import { PlotView } from "./PlotView";

function applyTransform(obj: THREE.Object3D, t: Transform): void {
  obj.position.set(...t.position);
  obj.quaternion.set(...t.rotation);
  obj.scale.setScalar(t.scale);
}

export class SceneView {
  /** The workspace: parent of all plots; grabbing/scaling "everything" moves this. */
  readonly workspace = new THREE.Group();
  readonly #views = new Map<PlotId, PlotView>();
  #selection = new Set<PlotId>();
  #hover = new Set<PlotId>();

  constructor() {
    this.workspace.name = "workspace";
  }

  get views(): ReadonlyMap<PlotId, PlotView> {
    return this.#views;
  }

  /** Objects that pointers can hit; map a hit back with plotIdOf. */
  get pickTargets(): THREE.Object3D[] {
    return [...this.#views.values()].map((v) => v.pickTarget);
  }

  plotIdOf(obj: THREE.Object3D): PlotId | null {
    const id: unknown = obj.userData.plotId;
    return typeof id === "string" && this.#views.has(id) ? id : null;
  }

  /** The node or arc nearest a world ray across all plots, with its value text. */
  pointAt(ray: THREE.Ray, maxDistance: number): { plotId: PlotId; text: string; point: THREE.Vector3; along: number } | null {
    let best: { plotId: PlotId; text: string; point: THREE.Vector3; along: number } | null = null;
    for (const [plotId, view] of this.#views) {
      const hit = view.nearestFeature(ray, maxDistance);
      if (hit && (!best || hit.along < best.along)) best = { plotId, text: describeFeature(view.sequence, hit.feature, view.plot.display.phaseUnit, view.plot.display.components), point: hit.point, along: hit.along };
    }
    return best;
  }

  /** Per-frame, viewer-dependent adjustments (e.g. keeping titles out of the way). */
  updateForViewer(viewerWorld: THREE.Vector3): void {
    this.workspace.updateMatrixWorld();
    for (const view of this.#views.values()) view.updateForViewer(viewerWorld);
  }

  /** Plots currently pointed at by this viewer (local UI, not shared state). */
  setHover(ids: Iterable<PlotId>): void {
    this.#hover = new Set(ids);
    this.#applyHighlights();
  }

  sync(state: SceneState): void {
    applyTransform(this.workspace, state.workspace);

    for (const [id, view] of this.#views) {
      if (!state.plots[id]) {
        view.dispose();
        this.#views.delete(id);
      }
    }

    const placements = computePlacements(state);
    for (const id of state.plotOrder) {
      const plot = state.plots[id];
      const sequence = plot && state.sequences[plot.sequenceId];
      if (!plot || !sequence) continue;

      let view = this.#views.get(id);
      if (view && !view.canUpdate(plot, sequence)) {
        view.dispose();
        view = undefined;
      }
      if (view) {
        view.update(plot);
      } else {
        view = new PlotView(plot, sequence);
        this.#views.set(id, view);
        this.workspace.add(view.root);
      }
      const placement = placements[id];
      if (placement) applyTransform(view.root, placement);
    }
    this.#selection = new Set(state.selection);
    this.#applyHighlights();
  }

  #applyHighlights(): void {
    for (const [id, view] of this.#views) view.setHighlight(this.#selection.has(id), this.#hover.has(id));
  }

  dispose(): void {
    for (const view of this.#views.values()) view.dispose();
    this.#views.clear();
  }
}
