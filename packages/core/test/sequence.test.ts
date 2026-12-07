import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SequenceFormatError, parseSequenceFile } from "../src";
import { makeSequence } from "./fixtures";

const samplesDir = join(import.meta.dirname, "../../../apps/viewer/public/samples");

describe("parseSequenceFile", () => {
  it("accepts a valid sequence", () => {
    const seq = makeSequence();
    expect(parseSequenceFile(JSON.parse(JSON.stringify(seq)))).toEqual(seq);
  });

  it("accepts every bundled sample (server and viewer agree on the format)", () => {
    const files = readdirSync(samplesDir).filter((f) => f.endsWith(".json") && f !== "index.json");
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      expect(() => parseSequenceFile(JSON.parse(readFileSync(join(samplesDir, f), "utf8"))), f).not.toThrow();
    }
  });

  it.each([
    ["wrong format", (s: Record<string, unknown>) => (s.format = "other")],
    ["future version", (s: Record<string, unknown>) => (s.version = 2)],
    ["no steps", (s: Record<string, unknown>) => (s.steps = [])],
    ["short magnitude vector", (s: Record<string, unknown>) => ((s.steps as { tiv: { mag: number[] } }[])[0]!.tiv.mag = [1, 2])],
    ["non-binary pcp", (s: Record<string, unknown>) => ((s.steps as { pcp: number[] }[])[0]!.pcp[0] = 2)],
    ["transition out of range", (s: Record<string, unknown>) => ((s.transitions as { to: number }[])[0]!.to = 99)],
    ["NaN phase", (s: Record<string, unknown>) => ((s.steps as { tiv: { phase: number[] } }[])[0]!.tiv.phase[0] = Number.NaN)],
  ])("rejects %s", (_name, mutate) => {
    const s = JSON.parse(JSON.stringify(makeSequence())) as Record<string, unknown>;
    mutate(s);
    expect(() => parseSequenceFile(s)).toThrow(SequenceFormatError);
  });
});
