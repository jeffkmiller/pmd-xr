/**
 * WebXR input for controllers and tracked hands. Like every other input it only reads
 * state and dispatches commands; the in-world panel is the one piece of local UI it moves.
 *
 * Trigger or grip (or pinch with a hand), pointing at:
 *   a plot           hold to move that plot; a quick tap toggles its selection
 *   empty space      hold to move everything; a quick tap clears the selection
 *   the panel        press a button (trigger/pinch); drag the title bar to move the panel
 * While holding with one hand:
 *   move your hand towards / away from you   pull in / push out (amplified)
 *   twist your wrist                         turn it side to side
 *   thumbstick                               forward/back: push/pull; left/right: turn
 * Holding the same thing with both hands: scale it and turn it.
 * Not holding: thumbstick left/right spins the selected plots (all plots when none selected).
 * B / Y: bring the panel in front of you.
 */
import * as THREE from "three";
import { XRControllerModelFactory } from "three/examples/jsm/webxr/XRControllerModelFactory.js";
import { XRHandModelFactory } from "three/examples/jsm/webxr/XRHandModelFactory.js";
import { CYLINDER_RADIUS, plotLength, type PlotId, type Store } from "@pmd-xr/core";
import { Tooltip, type SceneView } from "@pmd-xr/render";
import { OneHandGrab, RayGrab, TwoHandGrab, heading, toParentTransform, type PointerPose } from "./grab";
import type { VRPanel } from "./VRPanel";

const RAY_LENGTH = 5;
const TAP_MS = 350;
const TAP_MOVE_M = 0.03;
const SPIN_RATE = Math.PI / 2; // radians per second at full stick
const STICK_DEADZONE = 0.2;
/** xr-standard gamepad mapping (Quest Touch): 4 = A/X, 5 = B/Y; axes 2/3 = thumbstick. */
const SUMMON_BUTTON = 5;

const RAY_COLOR = 0xffffff;
const RAY_HIT_COLOR = 0x35e0f0;

/** A grabbable thing: one plot, or the whole workspace. */
const WORKSPACE = "\u0000workspace";
type Target = PlotId | typeof WORKSPACE;

type Hit =
  | { kind: "plot"; plotId: PlotId; distance: number; point: THREE.Vector3 }
  | { kind: "panel"; target: string | null; distance: number; point: THREE.Vector3 };

type Grab = { kind: "object"; target: Target } | { kind: "panel"; grab: OneHandGrab };

type Via = "select" | "squeeze";

interface Pointer {
  controller: THREE.XRTargetRaySpace;
  source: XRInputSource | null;
  ray: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  cursor: THREE.Mesh;
  hit: Hit | null;
  grab: Grab | null;
  /** Ray length to show while holding. */
  grabDistance: number;
  /** Buttons currently holding the grab; it ends when all are released. */
  via: Set<Via>;
  pressedAt: number;
  pressPosition: THREE.Vector3;
  /** Ray distance to what was hit when this pointer started its grab (used once). */
  pressDistance: number | null;
  summonDown: boolean;
}

/** Where "bring to me" puts plots. */
export type ViewerPlacement = "front" | "inside";

export interface XRInputOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  store: Store;
  sceneView: SceneView;
  panel: VRPanel;
  /** Whether pointing at a node or arc shows its values (a per-viewer preference). */
  showValues: () => boolean;
}

export class XRInput {
  readonly #opts: XRInputOptions;
  readonly #pointers: Pointer[] = [];
  readonly #raycaster = new THREE.Raycaster();
  readonly #tooltips: Tooltip[] = [];
  /** Active grab per target; restarted whenever the number of hands holding it changes. */
  readonly #grabs = new Map<Target, RayGrab | TwoHandGrab>();
  #placePanel = false;

  constructor(opts: XRInputOptions) {
    this.#opts = opts;
    const { renderer, scene } = opts;
    const controllerModels = new XRControllerModelFactory();
    const handModels = new XRHandModelFactory();

    for (let i = 0; i < 2; i++) {
      const controller = renderer.xr.getController(i);
      const pointer = this.#makePointer(controller);
      this.#pointers.push(pointer);
      scene.add(controller, pointer.cursor);
      const tooltip = new Tooltip();
      this.#tooltips.push(tooltip);
      scene.add(tooltip.object);

      controller.addEventListener("connected", (e) => {
        pointer.source = e.data ?? null;
      });
      controller.addEventListener("disconnected", () => {
        this.#release(pointer);
        pointer.source = null;
        pointer.hit = null;
      });
      controller.addEventListener("selectstart", () => this.#press(pointer, "select"));
      controller.addEventListener("selectend", () => this.#unpress(pointer, "select"));
      controller.addEventListener("squeezestart", () => this.#press(pointer, "squeeze"));
      controller.addEventListener("squeezeend", () => this.#unpress(pointer, "squeeze"));

      const grip = renderer.xr.getControllerGrip(i);
      grip.add(controllerModels.createControllerModel(grip));
      scene.add(grip);

      const hand = renderer.xr.getHand(i);
      hand.add(handModels.createHandModel(hand, "mesh"));
      scene.add(hand);
    }

    renderer.xr.addEventListener("sessionstart", () => {
      opts.panel.object.visible = true;
      this.#placePanel = true;
    });
    renderer.xr.addEventListener("sessionend", () => {
      opts.panel.object.visible = false;
      for (const p of this.#pointers) this.#release(p);
      opts.sceneView.setHover([]);
      for (const t of this.#tooltips) t.hide();
    });
  }

  /** Call once per frame while presenting. */
  update(dt: number): void {
    const { scene, sceneView, panel } = this.#opts;
    scene.updateMatrixWorld();
    if (this.#placePanel) {
      this.#placePanel = false;
      this.summonPanel();
    }

    const hovered = new Set<PlotId>();
    let panelHover: string | null = null;
    const head = this.#viewer().head;
    sceneView.updateForViewer(head);
    for (const [i, p] of this.#pointers.entries()) {
      const tooltip = this.#tooltips[i]!;
      if (!p.source) {
        p.ray.visible = p.cursor.visible = false;
        tooltip.hide();
        continue;
      }
      this.#showValues(p, tooltip, head);
      p.ray.visible = true;
      if (!p.grab) p.hit = this.#raycast(p);
      const hit = p.grab ? null : p.hit;
      p.ray.scale.z = Math.max(p.grab ? p.grabDistance : (hit?.distance ?? RAY_LENGTH), 0.01);
      p.ray.material.color.setHex(hit || p.grab ? RAY_HIT_COLOR : RAY_COLOR);
      p.cursor.visible = !!hit;
      if (hit) p.cursor.position.copy(hit.point);
      if (hit?.kind === "plot") hovered.add(hit.plotId);
      if (hit?.kind === "panel" && hit.target) panelHover = hit.target;
      if (p.grab?.kind === "object" && p.grab.target !== WORKSPACE) hovered.add(p.grab.target);
      if (p.grab?.kind === "panel") {
        const obj = panel.object;
        p.grab.grab.objectWorld(p.controller.matrixWorld).decompose(obj.position, obj.quaternion, obj.scale);
      }
      this.#gamepad(p, dt);
    }
    for (const target of this.#grabs.keys()) this.#moveTarget(target);
    sceneView.setHover(hovered);
    panel.setHover(panelHover);
  }

  /** Read-out of the node or arc this pointer points at (not while holding, or on the panel). */
  #showValues(p: Pointer, tooltip: Tooltip, head: THREE.Vector3): void {
    if (!this.#opts.showValues() || p.grab || p.hit?.kind === "panel") {
      tooltip.hide();
      return;
    }
    this.#raycaster.setFromXRController(p.controller);
    const found = this.#opts.sceneView.pointAt(this.#raycaster.ray, 0.02);
    if (found) tooltip.show(found.text, found.point, head);
    else tooltip.hide();
  }

  /** Put the panel in front of the viewer, a little low and to the left, facing them. */
  summonPanel(): void {
    const { head, forward } = this.#viewer();
    const left = new THREE.Vector3(forward.z, 0, -forward.x);
    const obj = this.#opts.panel.object;
    obj.position.copy(head).addScaledVector(forward, 0.55).addScaledVector(left, 0.25);
    obj.position.y = head.y - 0.2;
    obj.lookAt(head.x, obj.position.y, head.z);
    obj.rotateX(-0.25);
  }

  /**
   * Bring plots to the viewer.
   * "front": each plot about 1.2 m long, 1 m ahead at eye height, time running left to right,
   *          several plots stacked downwards. The panel moves aside so it does not collide.
   * "inside": the first plot enlarged around you (radius 1 m), its first chord where you stand
   *          and time running straight ahead.
   */
  placeForViewer(plotIds: PlotId[], mode: ViewerPlacement): void {
    const { store, sceneView } = this.#opts;
    const { head, forward } = this.#viewer();
    sceneView.workspace.updateMatrixWorld();
    const parent = sceneView.workspace.matrixWorld;
    const ids = mode === "inside" ? plotIds.slice(0, 1) : plotIds;

    ids.forEach((plotId, i) => {
      const plot = store.state.plots[plotId];
      const sequence = plot && store.state.sequences[plot.sequenceId];
      if (!sequence) return;
      const length = plotLength(sequence.steps.length);
      let world: THREE.Matrix4;
      if (mode === "inside") {
        const s = 1 / CYLINDER_RADIUS;
        world = composeYawScale(head, heading(forward), s);
      } else {
        const s = Math.min(0.2 / CYLINDER_RADIUS, 1.2 / Math.max(length, 1));
        const right = new THREE.Vector3(-forward.z, 0, forward.x);
        const origin = head
          .clone()
          .addScaledVector(forward, 1)
          .addScaledVector(right, (-length * s) / 2)
          .add(new THREE.Vector3(0, -0.1 - i * 2.6 * CYLINDER_RADIUS * s, 0));
        world = composeYawScale(origin, heading(right), s);
      }
      store.dispatch({ type: "plot/setPlacement", plotId, placement: toParentTransform(world, parent) });
    });
    this.#panelAside(head, forward);
  }

  /** Move the panel out of the way of plots placed ahead: off to the left, near at hand. */
  #panelAside(head: THREE.Vector3, forward: THREE.Vector3): void {
    const obj = this.#opts.panel.object;
    const dir = forward.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(60));
    obj.position.copy(head).addScaledVector(dir, 0.5);
    obj.position.y = head.y - 0.25;
    obj.lookAt(head.x, obj.position.y, head.z);
    obj.rotateX(-0.25);
  }

  #viewer(): { head: THREE.Vector3; forward: THREE.Vector3 } {
    const camera = this.#opts.renderer.xr.getCamera();
    const head = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    return { head, forward: forward.normalize() };
  }

  #makePointer(controller: THREE.XRTargetRaySpace): Pointer {
    const geom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    const ray = new THREE.Line(geom, new THREE.LineBasicMaterial({ color: RAY_COLOR, transparent: true, opacity: 0.8 }));
    ray.name = "ray";
    ray.scale.z = RAY_LENGTH;
    controller.add(ray);
    const cursor = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), new THREE.MeshBasicMaterial({ color: RAY_HIT_COLOR }));
    cursor.visible = false;
    return {
      controller,
      source: null,
      ray,
      cursor,
      hit: null,
      grab: null,
      grabDistance: RAY_LENGTH,
      via: new Set(),
      pressedAt: 0,
      pressPosition: new THREE.Vector3(),
      pressDistance: null,
      summonDown: false,
    };
  }

  #pose(p: Pointer): PointerPose {
    const m = p.controller.matrixWorld;
    const origin = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    m.decompose(origin, quaternion, new THREE.Vector3());
    return { origin, quaternion, direction: new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion) };
  }

  #raycast(p: Pointer): Hit | null {
    const { sceneView, panel } = this.#opts;
    this.#raycaster.setFromXRController(p.controller);
    const targets: THREE.Object3D[] = [...sceneView.pickTargets];
    if (panel.object.visible) targets.push(panel.mesh);
    const first = this.#raycaster.intersectObjects(targets, false)[0];
    if (!first) return null;
    if (first.object === panel.mesh) {
      const t = first.uv ? panel.hitTest(first.uv) : { kind: "background" as const };
      const target = t.kind === "button" ? t.id : t.kind === "title" ? "title" : null;
      return { kind: "panel", target, distance: first.distance, point: first.point };
    }
    const plotId = sceneView.plotIdOf(first.object);
    return plotId ? { kind: "plot", plotId, distance: first.distance, point: first.point } : null;
  }

  #press(p: Pointer, via: Via): void {
    if (p.grab) {
      p.via.add(via); // e.g. grip added while holding with the trigger
      return;
    }
    const hit = p.hit;
    p.pressedAt = performance.now();
    p.pressPosition.setFromMatrixPosition(p.controller.matrixWorld);

    if (hit?.kind === "panel") {
      const { panel } = this.#opts;
      if (via !== "select") return;
      if (hit.target === "title") {
        p.grab = { kind: "panel", grab: new OneHandGrab(p.controller.matrixWorld, panel.object.matrixWorld) };
        p.via.add(via);
        p.grabDistance = hit.distance;
      } else if (hit.target) {
        panel.press(hit.target);
      }
      return;
    }
    const target: Target = hit?.kind === "plot" ? hit.plotId : WORKSPACE;
    p.grab = { kind: "object", target };
    p.pressDistance = hit?.kind === "plot" ? hit.distance : null;
    p.via.add(via);
    this.#restartGrab(target);
  }

  #unpress(p: Pointer, via: Via): void {
    if (!p.via.delete(via)) return;
    if (p.via.size === 0) this.#release(p);
  }

  #release(p: Pointer): void {
    const grab = p.grab;
    p.via.clear();
    if (!grab) return;
    p.grab = null;
    if (grab.kind !== "object") return;

    const moved = new THREE.Vector3().setFromMatrixPosition(p.controller.matrixWorld).distanceTo(p.pressPosition);
    const tap = performance.now() - p.pressedAt < TAP_MS && moved < TAP_MOVE_M;
    const { store } = this.#opts;
    if (tap) {
      const sel = store.state.selection;
      const id = grab.target;
      const next = id === WORKSPACE ? [] : sel.includes(id) ? sel.filter((s) => s !== id) : [...sel, id];
      store.dispatch({ type: "selection/set", plotIds: next });
    }
    this.#restartGrab(grab.target);
  }

  #holders(target: Target): Pointer[] {
    return this.#pointers.filter((p) => p.grab?.kind === "object" && p.grab.target === target);
  }

  #targetObject(target: Target): THREE.Object3D | null {
    const { sceneView } = this.#opts;
    return target === WORKSPACE ? sceneView.workspace : (sceneView.views.get(target)?.root ?? null);
  }

  #restartGrab(target: Target): void {
    const holders = this.#holders(target);
    const obj = this.#targetObject(target);
    if (holders.length === 0 || !obj) {
      this.#grabs.delete(target);
      return;
    }
    obj.updateMatrixWorld();
    const pivot = this.#pivot(target, obj);
    if (holders.length === 1) {
      const p = holders[0]!;
      const pose = this.#pose(p);
      // Hold at the point that was hit, or else level with the pivot along the ray.
      const distance = p.pressDistance ?? Math.max(0, pivot.clone().sub(pose.origin).dot(pose.direction));
      p.pressDistance = null;
      this.#grabs.set(target, new RayGrab(pose, this.#viewer().head, distance, obj.matrixWorld, pivot));
    } else {
      this.#grabs.set(target, new TwoHandGrab(this.#pose(holders[0]!).origin, this.#pose(holders[1]!).origin, obj.matrixWorld, pivot));
    }
  }

  /** The point a held object turns and scales about: a plot's mid-axis, or the centre of everything. */
  #pivot(target: Target, obj: THREE.Object3D): THREE.Vector3 {
    const view = target === WORKSPACE ? undefined : this.#opts.sceneView.views.get(target);
    if (view) return new THREE.Vector3(plotLength(view.sequence.steps.length) / 2, 0, 0).applyMatrix4(obj.matrixWorld);
    const box = new THREE.Box3();
    for (const v of this.#opts.sceneView.views.values()) box.expandByObject(v.pickTarget);
    return box.isEmpty() ? new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld) : box.getCenter(new THREE.Vector3());
  }

  #moveTarget(target: Target): void {
    const grab = this.#grabs.get(target);
    const obj = this.#targetObject(target);
    const holders = this.#holders(target);
    if (!grab || !obj || holders.length === 0) {
      for (const p of holders) this.#release(p);
      this.#grabs.delete(target);
      return;
    }
    let world: THREE.Matrix4;
    if (grab instanceof RayGrab) {
      const p = holders[0]!;
      world = grab.objectWorld(this.#pose(p), this.#viewer().head);
      p.grabDistance = grab.distance;
    } else {
      const [a, b] = [this.#pose(holders[0]!).origin, this.#pose(holders[1]!).origin];
      world = grab.objectWorld(a, b);
      const centre = new THREE.Vector3().setFromMatrixPosition(world);
      for (const p of holders) p.grabDistance = this.#pose(p).origin.distanceTo(centre);
    }
    const parent = obj.parent?.matrixWorld ?? new THREE.Matrix4();
    const transform = toParentTransform(world, parent);
    const { store } = this.#opts;
    if (target === WORKSPACE) store.dispatch({ type: "workspace/setTransform", transform });
    else store.dispatch({ type: "plot/setPlacement", plotId: target, placement: transform });
  }

  #gamepad(p: Pointer, dt: number): void {
    const pad = p.source?.gamepad;
    if (!pad) return;
    const summon = pad.buttons[SUMMON_BUTTON]?.pressed ?? false;
    if (summon && !p.summonDown) this.summonPanel();
    p.summonDown = summon;

    const dz = (v: number | undefined) => (Math.abs(v ?? 0) < STICK_DEADZONE ? 0 : (v ?? 0));
    const x = dz(pad.axes[2]);
    const y = dz(pad.axes[3]);
    if (!x && !y) return;

    if (p.grab?.kind === "object") {
      const grab = this.#grabs.get(p.grab.target);
      if (grab instanceof RayGrab) grab.stick(x, y, dt);
      return;
    }
    if (!x) return;
    const { store } = this.#opts;
    const state = store.state;
    const targets = state.selection.length ? state.selection : state.plotOrder;
    for (const id of targets) {
      const plot = state.plots[id];
      if (plot) store.dispatch({ type: "plot/setSpin", plotIds: [id], spin: wrap(plot.spin + x * SPIN_RATE * dt) });
    }
  }
}

function composeYawScale(position: THREE.Vector3, yaw: number, scale: number): THREE.Matrix4 {
  return new THREE.Matrix4().compose(position, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(scale, scale, scale));
}

function wrap(a: number): number {
  return THREE.MathUtils.euclideanModulo(a + Math.PI, 2 * Math.PI) - Math.PI;
}
