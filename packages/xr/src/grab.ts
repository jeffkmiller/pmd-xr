/**
 * Grab maths. All matrices are world space; results are converted to the grabbed
 * object's parent space so they can be dispatched as Transform commands.
 */
import * as THREE from "three";
import type { Transform } from "@pmd-xr/core";

export const MIN_WORKSPACE_SCALE = 0.02;
export const MAX_WORKSPACE_SCALE = 5;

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

/** Heading of a direction's horizontal part, such that a rotation of θ about +y adds θ. */
export function heading(v: THREE.Vector3): number {
  return Math.atan2(-v.z, v.x);
}

/** Twist of a pointer about its own forward axis, relative to world up (radians). */
export function rollOf(q: THREE.Quaternion): number {
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const ref = new THREE.Vector3(0, 1, 0).addScaledVector(fwd, -fwd.y);
  if (ref.lengthSq() < 1e-6) return 0; // pointing straight up or down
  ref.normalize();
  return Math.atan2(new THREE.Vector3().crossVectors(ref, up).dot(fwd), ref.dot(up));
}

/** A pointer pose: where its ray starts, which way it points, and how it is held. */
export interface PointerPose {
  origin: THREE.Vector3;
  direction: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

/** Tuning for RayGrab. */
export const RAY_GRAB = {
  /** Extra distance the object travels per metre the hand moves towards/away from the head. */
  reachGain: 4,
  /** Object yaw per radian of wrist twist. */
  twistGain: 1.5,
  /** Push/pull speed at full stick, as a fraction of the current distance per second (min 0.4 m/s). */
  pushRate: 1.5,
  /** Yaw speed at full stick, radians per second. */
  turnRate: Math.PI / 1.5,
};

/**
 * One hand, at a distance: the object is held at a point along the pointer's ray.
 * - Pointing elsewhere carries it round with the ray (it keeps facing you the same way).
 * - Moving the hand towards or away from your head pulls it in or pushes it out, amplified,
 *   so it can be brought right up to you (or around you) and sent far away.
 * - Twisting the wrist, or the thumbstick, turns it side to side about the vertical.
 * - Thumbstick forward/back also pushes/pulls.
 * Rotation is yaw only, so plots stay level.
 */
export class RayGrab {
  distance: number;
  readonly #offset: THREE.Matrix4;
  readonly #heading0: number;
  readonly #roll0: number;
  readonly #reach0: number;
  readonly #distance0: number;
  #stickDistance = 0;
  #stickYaw = 0;

  constructor(pose: PointerPose, head: THREE.Vector3, distance: number, object0: THREE.Matrix4) {
    this.distance = this.#distance0 = Math.max(0, distance);
    this.#heading0 = heading(pose.direction);
    this.#roll0 = rollOf(pose.quaternion);
    this.#reach0 = pose.origin.distanceTo(head);
    const point = pose.origin.clone().addScaledVector(pose.direction, this.distance);
    this.#offset = new THREE.Matrix4().makeTranslation(point.x, point.y, point.z).multiply(_m.makeRotationY(this.#heading0)).invert().multiply(object0);
  }

  /** Apply thumbstick input (x: turn, y: push(-)/pull(+), xr-standard axes). */
  stick(x: number, y: number, dt: number): void {
    this.#stickYaw -= x * RAY_GRAB.turnRate * dt;
    this.#stickDistance += -y * Math.max(this.distance, 0.4 / RAY_GRAB.pushRate) * RAY_GRAB.pushRate * dt;
  }

  objectWorld(pose: PointerPose, head: THREE.Vector3, out = new THREE.Matrix4()): THREE.Matrix4 {
    const reach = pose.origin.distanceTo(head) - this.#reach0;
    this.distance = Math.max(0, this.#distance0 + this.#stickDistance + RAY_GRAB.reachGain * reach);
    this.#stickDistance = this.distance - this.#distance0 - RAY_GRAB.reachGain * reach; // stop at the hand, not behind it
    const twist = wrapAngle(rollOf(pose.quaternion) - this.#roll0);
    const yaw = heading(pose.direction) - RAY_GRAB.twistGain * twist + this.#stickYaw;
    const point = pose.origin.clone().addScaledVector(pose.direction, this.distance);
    return out.makeTranslation(point.x, point.y, point.z).multiply(_m.makeRotationY(yaw)).multiply(this.#offset);
  }
}

function wrapAngle(a: number): number {
  return THREE.MathUtils.euclideanModulo(a + Math.PI, 2 * Math.PI) - Math.PI;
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
