/**
 * Keeps the Three.js scene in step with SceneState: one PlotView per plot, created,
 * updated or disposed as state changes. Holds no state of its own beyond the views.
 */
import * as THREE from "three";
import { computePlacements, type PlotId, type SceneState, type Transform } from "@pmd-xr/core";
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

  constructor() {
    this.workspace.name = "workspace";
  }

  get views(): ReadonlyMap<PlotId, PlotView> {
    return this.#views;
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
  }

  dispose(): void {
    for (const view of this.#views.values()) view.dispose();
    this.#views.clear();
  }
}
