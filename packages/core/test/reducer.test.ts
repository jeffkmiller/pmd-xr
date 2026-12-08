import { describe, expect, it } from "vitest";
import { Store, computePlacements, initialState, reduce, turnAboutMiddle, type Command, type SceneState } from "../src";
import { makeSequence } from "./fixtures";

function apply(...cmds: Command[]): SceneState {
  return cmds.reduce(reduce, initialState());
}

function withPlots(n: number): SceneState {
  const cmds: Command[] = [];
  for (let i = 0; i < n; i++) {
    cmds.push({ type: "sequence/add", sequence: makeSequence(`s${i}`) }, { type: "plot/add", plotId: `p${i}`, sequenceId: `s${i}` });
  }
  return apply(...cmds);
}

describe("reduce", () => {
  it("supports an arbitrary number of independent plots", () => {
    const s = withPlots(7);
    expect(s.plotOrder).toEqual(["p0", "p1", "p2", "p3", "p4", "p5", "p6"]);
    expect(Object.keys(s.plots)).toHaveLength(7);
  });

  it("lets two plots show the same sequence", () => {
    const s = apply(
      { type: "sequence/add", sequence: makeSequence("s") },
      { type: "plot/add", plotId: "a", sequenceId: "s" },
      { type: "plot/add", plotId: "b", sequenceId: "s" },
    );
    expect(s.plotOrder).toEqual(["a", "b"]);
  });

  it("ignores a plot for an unknown sequence, and duplicate plot ids", () => {
    const s = withPlots(1);
    expect(reduce(s, { type: "plot/add", plotId: "x", sequenceId: "missing" })).toBe(s);
    expect(reduce(s, { type: "plot/add", plotId: "p0", sequenceId: "s0" })).toBe(s);
  });

  it("changes display only for the targeted plots, without mutating", () => {
    const s = withPlots(3);
    const before = JSON.stringify(s);
    const next = reduce(s, { type: "plot/setComponent", plotIds: ["p1"], component: 2, visible: false });
    expect(next.plots.p1!.display.components[2]).toBe(false);
    expect(next.plots.p0!.display.components[2]).toBe(true);
    expect(next.plots.p0).toBe(s.plots.p0);
    expect(JSON.stringify(s)).toBe(before);
  });

  it("removing plots also clears selection and unused sequences", () => {
    let s = withPlots(3);
    s = reduce(s, { type: "selection/set", plotIds: ["p0", "p1"] });
    s = reduce(s, { type: "plot/remove", plotIds: ["p1"] });
    expect(s.plotOrder).toEqual(["p0", "p2"]);
    expect(s.selection).toEqual(["p0"]);
    expect(Object.keys(s.sequences).sort()).toEqual(["s0", "s2"]);
  });

  it("reorders plots", () => {
    const s = reduce(withPlots(3), { type: "plot/move", plotId: "p2", toIndex: 0 });
    expect(s.plotOrder).toEqual(["p2", "p0", "p1"]);
  });

  it("selection drops unknown ids", () => {
    expect(reduce(withPlots(2), { type: "selection/set", plotIds: ["p1", "nope"] }).selection).toEqual(["p1"]);
  });
});

describe("computePlacements", () => {
  it("stacks plots one above another by default, aligned at step 0", () => {
    const p = computePlacements(withPlots(3));
    expect(p.p0!.position).toEqual([0, -0, 0]);
    expect(p.p1!.position[0]).toBe(0);
    expect(p.p1!.position[1]).toBeLessThan(0);
    expect(p.p2!.position[1]).toBeCloseTo(2 * p.p1!.position[1]);
  });

  it("places plots side by side in row layout", () => {
    const s = reduce(withPlots(2), { type: "layout/set", layout: { kind: "row" } });
    const p = computePlacements(s);
    expect(p.p1!.position[1]).toBe(0);
    expect(p.p1!.position[2]).toBeLessThan(0);
  });

  it("honours an explicit placement", () => {
    const placement = { position: [5, 5, 5] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number], scale: 2 };
    const s = reduce(withPlots(2), { type: "plot/setPlacement", plotId: "p1", placement });
    expect(computePlacements(s).p1).toEqual(placement);
  });
});

describe("Store", () => {
  it("notifies subscribers on change only", () => {
    const store = new Store(withPlots(1));
    const seen: string[] = [];
    store.subscribe((_s, _p, cmd) => seen.push(cmd.type));
    store.dispatch({ type: "selection/set", plotIds: ["p0"] });
    store.dispatch({ type: "plot/remove", plotIds: ["missing"] }); // still a change? no plots removed
    store.dispatch({ type: "plot/setSpin", plotIds: ["missing"], spin: 1 }); // no-op
    expect(seen).toContain("selection/set");
    expect(seen).not.toContain("plot/setSpin");
  });
});

describe("turnAboutMiddle", () => {
  it("keeps the middle of the time axis fixed", () => {
    // 5 steps: axis from x=0 to x=4, middle at x=2. A half turn puts step 0 at x=4.
    const t = turnAboutMiddle({ position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: 1 }, 5, Math.PI);
    expect(t.position[0]).toBeCloseTo(4);
    expect(t.position[2]).toBeCloseTo(0);
    expect(Math.abs(t.rotation[1])).toBeCloseTo(1);
  });

  it("turns a quarter turn about the middle", () => {
    const t = turnAboutMiddle({ position: [1, 2, 3], rotation: [0, 0, 0, 1], scale: 2 }, 3, Math.PI / 2);
    // Middle at x = 1 + 2 = 3; after +90° about y, step 0 sits at z = 3 + 2.
    expect(t.position).toEqual([expect.closeTo(3), 2, expect.closeTo(5)]);
  });
});
