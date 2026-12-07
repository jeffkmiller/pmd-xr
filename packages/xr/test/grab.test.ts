import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MAX_WORKSPACE_SCALE, OneHandGrab, TwoHandGrab, toParentTransform } from "../src/grab";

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
  const grab = new TwoHandGrab(v(-0.2, 1, 0), v(0.2, 1, 0), object0);

  it("is the identity when the hands do not move", () => {
    expectClose(grab.objectWorld(v(-0.2, 1, 0), v(0.2, 1, 0)).elements, object0.elements);
  });

  it("scales about the midpoint with hand separation", () => {
    const t = toParentTransform(grab.objectWorld(v(-0.4, 1, 0), v(0.4, 1, 0)), new THREE.Matrix4());
    expect(t.scale).toBeCloseTo(0.4);
    expect(t.position[2]).toBeCloseTo(-2);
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
