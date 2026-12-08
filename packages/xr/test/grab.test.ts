import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MAX_WORKSPACE_SCALE, OneHandGrab, RAY_GRAB, RayGrab, TwoHandGrab, rollOf, toParentTransform, type PointerPose } from "../src/grab";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const pos = (m: THREE.Matrix4) => new THREE.Vector3().setFromMatrixPosition(m);
const expectClose = (a: number[], b: number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i]!, 6));

describe("OneHandGrab", () => {
  it("keeps the object rigidly attached to the hand", () => {
    const hand0 = new THREE.Matrix4().makeTranslation(0, 1, 0);
    const object0 = new THREE.Matrix4().makeTranslation(0, 1, -1);
    const grab = new OneHandGrab(hand0, object0);
    const hand = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(1, 1, 0);
    // Object was 1 m in front (-z) of the hand; after turning left 90° it is 1 m to the hand's -x.
    expectClose(pos(grab.objectWorld(hand)).toArray(), [0, 1, 0]);
  });
});

describe("TwoHandGrab", () => {
  const object0 = new THREE.Matrix4().makeTranslation(0, 1, -1).scale(v(0.2, 0.2, 0.2));
  const grab = new TwoHandGrab(v(-0.2, 1, 0), v(0.2, 1, 0), object0, v(0, 1, -1));

  it("is the identity when the hands do not move", () => {
    expectClose(grab.objectWorld(v(-0.2, 1, 0), v(0.2, 1, 0)).elements, object0.elements);
  });

  it("scales about the object's pivot with hand separation", () => {
    const t = toParentTransform(grab.objectWorld(v(-0.4, 1, 0), v(0.4, 1, 0)), new THREE.Matrix4());
    expect(t.scale).toBeCloseTo(0.4);
    expect(t.position[2]).toBeCloseTo(-1);
  });

  it("turns about the vertical only and clamps scale", () => {
    const t = toParentTransform(grab.objectWorld(v(0, 1, 100), v(0, 1, -100)), new THREE.Matrix4());
    expect(t.scale).toBeCloseTo(MAX_WORKSPACE_SCALE);
    expect(t.rotation[0]).toBeCloseTo(0);
    expect(t.rotation[2]).toBeCloseTo(0);
    expect(Math.abs(t.rotation[1])).toBeCloseTo(Math.SQRT1_2);
  });
});

describe("toParentTransform", () => {
  it("expresses a world matrix in parent space", () => {
    const parent = new THREE.Matrix4().makeTranslation(1, 0, 0).scale(v(2, 2, 2));
    const t = toParentTransform(new THREE.Matrix4().makeTranslation(3, 0, 0), parent);
    expect(t.position).toEqual([1, 0, 0]);
    expect(t.scale).toBeCloseTo(0.5);
  });
});

describe("RayGrab", () => {
  const head = v(0, 1.6, 0);
  // Hand 0.4 m in front of the head pointing straight ahead (-z); object 2 m down the ray.
  const pose = (z: number, twist = 0, yawTurn = 0): PointerPose => {
    const q = new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), yawTurn).multiply(new THREE.Quaternion().setFromAxisAngle(v(0, 0, -1), twist));
    return { origin: v(0, 1.4, z), quaternion: q, direction: v(0, 0, -1).applyQuaternion(q) };
  };
  const object0 = new THREE.Matrix4().makeTranslation(0, 1.4, -2.4);

  it("holds still when the hand does not move", () => {
    const grab = new RayGrab(pose(-0.4), head, 2, object0, v(0, 1.4, -2.4));
    expectClose(grab.objectWorld(pose(-0.4), head).elements, object0.elements);
  });

  it("pulls the object in, amplified, as the hand comes towards the head", () => {
    const grab = new RayGrab(pose(-0.4), head, 2, object0, v(0, 1.4, -2.4));
    const z = pos(grab.objectWorld(pose(-0.3), head)).z;
    // Hand moved 0.1 m; reach shortened by ~0.1 m, so the hold point moves 0.1 + gain * 0.1.
    expect(z).toBeCloseTo(-2.4 + 0.1 + RAY_GRAB.reachGain * (v(0, 1.4, -0.3).distanceTo(head) - v(0, 1.4, -0.4).distanceTo(head)) * -1, 5);
    expect(grab.distance).toBeLessThan(2);
  });

  it("never holds the object behind the hand", () => {
    const grab = new RayGrab(pose(-0.4), head, 0.5, object0, v(0, 1.4, -2.4));
    grab.objectWorld(pose(-0.05), head);
    expect(grab.distance).toBe(0);
  });

  it("turns the object about the vertical when the wrist twists", () => {
    const grab = new RayGrab(pose(-0.4), head, 2, object0, v(0, 1.4, -2.4));
    const t = toParentTransform(grab.objectWorld(pose(-0.4, 0.4), head), new THREE.Matrix4());
    expect(t.position[2]).toBeCloseTo(-2.4);
    expect(new THREE.Euler().setFromQuaternion(new THREE.Quaternion(...t.rotation)).y).toBeCloseTo(-RAY_GRAB.twistGain * 0.4);
  });

  it("turns about the pivot, which stays put, and does not turn when the ray sweeps", () => {
    // Object origin 1 m left of its pivot (like step 0 of a plot whose middle is held).
    const obj = new THREE.Matrix4().makeTranslation(-1, 1.4, -2.4);
    const grab = new RayGrab(pose(-0.4), head, 2, obj, v(0, 1.4, -2.4));
    const turned = pos(grab.objectWorld(pose(-0.4, Math.PI / 3), head));
    // Half turn from twist gain 1.5 × 60° = 90°: origin swings to directly in front of/behind the pivot.
    expect(turned.x).toBeCloseTo(0);
    expect(Math.abs(turned.z + 2.4)).toBeCloseTo(1);
    const swept = toParentTransform(grab.objectWorld(pose(-0.4, 0, 0.3), head), new THREE.Matrix4());
    expectClose(swept.rotation, [0, 0, 0, 1]);
  });

  it("pushes the object away with the thumbstick", () => {
    const grab = new RayGrab(pose(-0.4), head, 2, object0, v(0, 1.4, -2.4));
    grab.stick(0, -1, 0.5);
    grab.objectWorld(pose(-0.4), head);
    expect(grab.distance).toBeCloseTo(2 * (1 + RAY_GRAB.pushRate * 0.5));
  });
});

describe("rollOf", () => {
  it("is positive for a clockwise twist as seen by the holder", () => {
    expect(rollOf(new THREE.Quaternion().setFromAxisAngle(v(0, 0, -1), 0.3))).toBeCloseTo(0.3);
  });
});
