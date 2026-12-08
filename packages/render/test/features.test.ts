import { describe, expect, it } from "vitest";
import { makeSequence } from "../../core/test/fixtures";
import { describeFeature, formatPhase, pmdLabelText } from "../src/features";

describe("formatPhase", () => {
  it("writes one unit only", () => {
    expect(formatPhase(Math.PI / 2, "rad")).toBe("1.571 rad");
    expect(formatPhase(Math.PI / 2, "deg")).toBe("90.0°");
    expect(formatPhase(-Math.PI / 4, "pi")).toBe("−0.250π");
    expect(formatPhase(Math.PI, "deg", true)).toBe("+180.0°");
  });

  it("labels PMD arcs in the chosen unit", () => {
    expect(pmdLabelText(-0.04, Math.PI, "pi")).toBe("Δm −0.040  Δφ +1.000π");
  });
});

describe("describeFeature", () => {
  it("lists every component at a node and the TIV's synthetic components", () => {
    const seq = structuredClone(makeSequence("s", 2));
    const step = seq.steps[0]!;
    // F2 and F6 at the same place; F4 synthetic (zero magnitude).
    step.tiv.mag[1] = step.tiv.mag[5] = 0.5;
    step.tiv.phase[1] = step.tiv.phase[5] = 1;
    step.tiv.mag[3] = 0;
    step.syntheticPhase[3] = true;
    const visible = [true, true, true, true, true, false];
    const text = describeFeature(seq, { kind: "node", component: 1, step: 0 }, "rad", visible);
    expect(text.split("\n")[0]).toBe(`${step.label} · F2 (also F6, hidden)`);
    expect(text).toContain("synthetic phase in this TIV: F4");
  });
});
