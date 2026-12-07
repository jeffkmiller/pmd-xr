/**
 * WebXR input for controllers and tracked hands. Like every other input it only reads
 * state and dispatches commands; the in-world panel is the one piece of local UI it moves.
 *
 * Trigger, or pinch with a hand:
 *   on a plot        drag to move it; a quick tap toggles its selection
 *   on the panel     press a button; drag the title bar to move the panel
 *   on empty space   drag to move everything; a quick tap clears the selection
 * Grip: move everything. Both hands grabbing everything: scale and turn it.
 * Thumbstick left/right: spin the selected plots (all plots when none are selected).
 * B / Y: bring the panel in front of you.
 */
import * as THREE from "three";
import { XRControllerModelFactory } from "three/examples/jsm/webxr/XRControllerModelFactory.js";
import { XRHandModelFactory } from "three/examples/jsm/webxr/XRHandModelFactory.js";
import type { PlotId, Store } from "@pmd-xr/core";
import type { SceneView } from "@pmd-xr/render";
import { OneHandGrab, TwoHandGrab, toParentTransform } from "./grab";
import type { VRPanel } from "./VRPanel";

const RAY_LENGTH = 5;
const TAP_MS = 350;
const TAP_MOVE_M = 0.03;
const SPIN_RATE = Math.PI / 2; // radians per second at full stick
const STICK_DEADZONE = 0.2;
/** xr-standard gamepad mapping (Quest Touch): 4 = A/X, 5 = B/Y. */
const SUMMON_BUTTON = 5;

const RAY_COLOR = 0xffffff;
const RAY_HIT_COLOR = 0x35e0f0;

type Hit =
  | { kind: "plot"; plotId: PlotId; distance: number; point: THREE.Vector3 }
  | { kind: "panel"; target: string | null; distance: number; point: THREE.Vector3 };

type Grab =
  | { kind: "plot"; plotId: PlotId; grab: OneHandGrab }
  | { kind: "panel"; grab: OneHandGrab }
  | { kind: "workspace" };

interface Pointer {
  controller: THREE.XRTargetRaySpace;
  source: XRInputSource | null;
  ray: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  cursor: THREE.Mesh;
  hit: Hit | null;
  grab: Grab | null;
  grabDistance: number;
  /** Which button started the grab, so only that button ends it. */
  via: "select" | "squeeze" | null;
  pressedAt: number;
  pressPosition: THREE.Vector3;
  summonDown: boolean;
}

export interface XRInputOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  store: Store;
  sceneView: SceneView;
  panel: VRPanel;
}

export class XRInput {
  readonly #opts: XRInputOptions;
  readonly #pointers: Pointer[] = [];
  readonly #raycaster = new THREE.Raycaster();
  #workspaceGrab: OneHandGrab | TwoHandGrab | null = null;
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

      controller.addEventListener("connected", (e) => {
        pointer.source = e.data ?? null;
      });
      controller.addEventListener("disconnected", () => {
        this.#release(pointer);
        pointer.source = null;
        pointer.hit = null;
      });
      controller.addEventListener("selectstart", () => this.#press(pointer, "select"));
      controller.addEventListener("selectend", () => this.#releaseIf(pointer, "select"));
      controller.addEventListener("squeezestart", () => this.#grabWorkspace(pointer, "squeeze"));
      controller.addEventListener("squeezeend", () => this.#releaseIf(pointer, "squeeze"));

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
    for (const p of this.#pointers) {
      if (!p.source) {
        p.ray.visible = p.cursor.visible = false;
        continue;
      }
      p.ray.visible = true;
      if (!p.grab) p.hit = this.#raycast(p);
      const hit = p.grab ? null : p.hit;
      p.ray.scale.z = p.grab ? p.grabDistance : (hit?.distance ?? RAY_LENGTH);
      p.ray.material.color.setHex(hit ? RAY_HIT_COLOR : RAY_COLOR);
      p.cursor.visible = !!hit;
      if (hit) p.cursor.position.copy(hit.point);
      if (hit?.kind === "plot") hovered.add(hit.plotId);
      if (hit?.kind === "panel" && hit.target) panelHover = hit.target;
      if (p.grab?.kind === "plot") hovered.add(p.grab.plotId);

      this.#moveGrabbed(p);
      this.#gamepad(p, dt);
    }
    if (this.#workspaceGrab) this.#moveWorkspace();
    sceneView.setHover(hovered);
    panel.setHover(panelHover);
  }

  /** Put the panel in front of the viewer, a little low and to the left, facing them. */
  summonPanel(): void {
    const camera = this.#opts.renderer.xr.getCamera();
    const head = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    forward.normalize();
    const left = new THREE.Vector3(forward.z, 0, -forward.x);
    const obj = this.#opts.panel.object;
    obj.position.copy(head).addScaledVector(forward, 0.55).addScaledVector(left, 0.25);
    obj.position.y = head.y - 0.2;
    obj.lookAt(head.x, obj.position.y, head.z);
    obj.rotateX(-0.25);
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
      via: null,
      pressedAt: 0,
      pressPosition: new THREE.Vector3(),
      summonDown: false,
    };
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

  #press(p: Pointer, via: "select"): void {
    if (p.grab) return;
    const hit = p.hit;
    p.pressedAt = performance.now();
    p.pressPosition.setFromMatrixPosition(p.controller.matrixWorld);

    if (hit?.kind === "panel") {
      const { panel } = this.#opts;
      if (hit.target === "title") {
        p.grab = { kind: "panel", grab: new OneHandGrab(p.controller.matrixWorld, panel.object.matrixWorld) };
        p.via = via;
        p.grabDistance = hit.distance;
      } else if (hit.target) {
        panel.press(hit.target);
      }
      return;
    }
    if (hit?.kind === "plot") {
      const view = this.#opts.sceneView.views.get(hit.plotId);
      if (!view) return;
      p.grab = { kind: "plot", plotId: hit.plotId, grab: new OneHandGrab(p.controller.matrixWorld, view.root.matrixWorld) };
      p.via = via;
      p.grabDistance = hit.distance;
      return;
    }
    this.#grabWorkspace(p, via);
  }

  #grabWorkspace(p: Pointer, via: "select" | "squeeze"): void {
    if (p.grab) return;
    p.grab = { kind: "workspace" };
    p.via = via;
    p.grabDistance = p.hit?.distance ?? RAY_LENGTH;
    if (via === "squeeze") p.pressedAt = 0; // grip never counts as a tap
    this.#restartWorkspaceGrab();
  }

  #releaseIf(p: Pointer, via: "select" | "squeeze"): void {
    if (p.via === via) this.#release(p);
  }

  #release(p: Pointer): void {
    const grab = p.grab;
    if (!grab) return;
    p.grab = null;
    p.via = null;

    const moved = new THREE.Vector3().setFromMatrixPosition(p.controller.matrixWorld).distanceTo(p.pressPosition);
    const tap = p.pressedAt > 0 && performance.now() - p.pressedAt < TAP_MS && moved < TAP_MOVE_M;
    const { store } = this.#opts;
    if (grab.kind === "plot" && tap) {
      const sel = store.state.selection;
      const next = sel.includes(grab.plotId) ? sel.filter((id) => id !== grab.plotId) : [...sel, grab.plotId];
      store.dispatch({ type: "selection/set", plotIds: next });
    }
    if (grab.kind === "workspace") {
      if (tap) store.dispatch({ type: "selection/set", plotIds: [] });
      this.#restartWorkspaceGrab();
    }
  }

  /** (Re)start the workspace grab whenever the number of hands holding it changes. */
  #restartWorkspaceGrab(): void {
    const holders = this.#pointers.filter((p) => p.grab?.kind === "workspace");
    const ws = this.#opts.sceneView.workspace;
    ws.updateMatrixWorld();
    if (holders.length === 0) {
      this.#workspaceGrab = null;
    } else if (holders.length === 1) {
      this.#workspaceGrab = new OneHandGrab(holders[0]!.controller.matrixWorld, ws.matrixWorld);
    } else {
      this.#workspaceGrab = new TwoHandGrab(position(holders[0]!), position(holders[1]!), ws.matrixWorld);
    }
  }

  #moveWorkspace(): void {
    const holders = this.#pointers.filter((p) => p.grab?.kind === "workspace");
    const grab = this.#workspaceGrab;
    let world: THREE.Matrix4;
    if (grab instanceof TwoHandGrab && holders.length >= 2) world = grab.objectWorld(position(holders[0]!), position(holders[1]!));
    else if (grab instanceof OneHandGrab && holders.length === 1) world = grab.objectWorld(holders[0]!.controller.matrixWorld);
    else return;
    const ws = this.#opts.sceneView.workspace;
    const parent = ws.parent?.matrixWorld ?? new THREE.Matrix4();
    this.#opts.store.dispatch({ type: "workspace/setTransform", transform: toParentTransform(world, parent) });
  }

  #moveGrabbed(p: Pointer): void {
    const grab = p.grab;
    if (grab?.kind === "plot") {
      const { sceneView, store } = this.#opts;
      const view = sceneView.views.get(grab.plotId);
      if (!view?.root.parent) {
        this.#release(p);
        return;
      }
      const world = grab.grab.objectWorld(p.controller.matrixWorld);
      store.dispatch({ type: "plot/setPlacement", plotId: grab.plotId, placement: toParentTransform(world, view.root.parent.matrixWorld) });
    } else if (grab?.kind === "panel") {
      const obj = this.#opts.panel.object;
      grab.grab.objectWorld(p.controller.matrixWorld).decompose(obj.position, obj.quaternion, obj.scale);
    }
  }

  #gamepad(p: Pointer, dt: number): void {
    const pad = p.source?.gamepad;
    if (!pad) return;
    const summon = pad.buttons[SUMMON_BUTTON]?.pressed ?? false;
    if (summon && !p.summonDown) this.summonPanel();
    p.summonDown = summon;

    const x = pad.axes[2] ?? 0;
    if (Math.abs(x) < STICK_DEADZONE) return;
    const { store } = this.#opts;
    const state = store.state;
    const targets = state.selection.length ? state.selection : state.plotOrder;
    const delta = x * SPIN_RATE * dt;
    for (const id of targets) {
      const plot = state.plots[id];
      if (plot) store.dispatch({ type: "plot/setSpin", plotIds: [id], spin: wrap(plot.spin + delta) });
    }
  }
}

function position(p: Pointer): THREE.Vector3 {
  return new THREE.Vector3().setFromMatrixPosition(p.controller.matrixWorld);
}

function wrap(a: number): number {
  return THREE.MathUtils.euclideanModulo(a + Math.PI, 2 * Math.PI) - Math.PI;
}
