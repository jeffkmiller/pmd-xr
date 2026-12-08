import { describe, expect, it } from "vitest";
import { formatPhase, pmdLabelText } from "../src/features";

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
