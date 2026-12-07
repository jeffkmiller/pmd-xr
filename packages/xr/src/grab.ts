/**
 * Grab maths. All matrices are world space; results are converted to the grabbed
 * object's parent space so they can be dispatched as Transform commands.
 */
import * as THREE from "three";
import type { Transform } from "@pmd-xr/core";

export const MIN_WORKSPACE_SCALE = 0.02;
export const MAX_WORKSPACE_SCALE = 3;

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** Express a world matrix in the space of a parent (given by the parent's world matrix). */
export function toParentTransform(world: THREE.Matrix4, parentWorld: THREE.Matrix4): Transform {
  _m.copy(parentWorld).invert().multiply(world).decompose(_p, _q, _s);
  return {
    position: [_p.x, _p.y, _p.z],
    rotation: [_q.x, _q.y, _q.z, _q.w],
    scale: (_s.x + _s.y + _s.z) / 3,
  };
}

/** One hand: the object follows the hand rigidly, as if held. */
export class OneHandGrab {
  readonly #offset: THREE.Matrix4;

  constructor(hand0: THREE.Matrix4, object0: THREE.Matrix4) {
    this.#offset = hand0.clone().invert().multiply(object0);
  }

  objectWorld(hand: THREE.Matrix4, out = new THREE.Matrix4()): THREE.Matrix4 {
    return out.multiplyMatrices(hand, this.#offset);
  }
}

/** Heading of a horizontal direction, such that a rotation of θ about +y adds θ. */
function heading(v: THREE.Vector3): number {
  return Math.atan2(-v.z, v.x);
}

/**
 * Two hands: the object moves with the midpoint between the hands, turns about the vertical
 * as the line between them turns, and scales with their separation. Rotation is yaw only,
 * so plots stay level.
 */
export class TwoHandGrab {
  readonly #mid0: THREE.Vector3;
  readonly #dist0: number;
  readonly #heading0: number;
  readonly #object0: THREE.Matrix4;
  readonly #scale0: number;

  constructor(a0: THREE.Vector3, b0: THREE.Vector3, object0: THREE.Matrix4) {
    this.#mid0 = a0.clone().add(b0).multiplyScalar(0.5);
    this.#dist0 = Math.max(a0.distanceTo(b0), 1e-3);
    this.#heading0 = heading(b0.clone().sub(a0));
    this.#object0 = object0.clone();
    this.#scale0 = this.#object0.getMaxScaleOnAxis();
  }

  objectWorld(a: THREE.Vector3, b: THREE.Vector3, out = new THREE.Matrix4()): THREE.Matrix4 {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const target = THREE.MathUtils.clamp((this.#scale0 * a.distanceTo(b)) / this.#dist0, MIN_WORKSPACE_SCALE, MAX_WORKSPACE_SCALE);
    const s = target / this.#scale0;
    const yaw = heading(b.clone().sub(a)) - this.#heading0;
    return out
      .makeTranslation(mid.x, mid.y, mid.z)
      .multiply(_m.makeRotationY(yaw))
      .multiply(new THREE.Matrix4().makeScale(s, s, s))
      .multiply(new THREE.Matrix4().makeTranslation(-this.#mid0.x, -this.#mid0.y, -this.#mid0.z))
      .multiply(this.#object0);
  }
}
