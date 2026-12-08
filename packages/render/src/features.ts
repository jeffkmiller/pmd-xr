/**
 * Pointable features of a plot (TIV component points and PMD arcs) and their value text.
 */
import * as THREE from "three";
import type { PhaseUnit, SequenceFile } from "@pmd-xr/core";
import { makeLabel } from "./labels";

export type Feature =
  | { kind: "node"; component: number; step: number }
  | { kind: "edge"; component: number; transition: number };

const signed = (x: number, dp: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(dp)}`;

const unsigned = (x: number, dp: number) => x.toFixed(dp).replace("-", "−");

/** A phase (given in radians) in the chosen unit. */
export function formatPhase(rad: number, unit: PhaseUnit, sign = false): string {
  const num = sign ? signed : unsigned;
  if (unit === "deg") return `${num((rad * 180) / Math.PI, 1)}°`;
  if (unit === "pi") return `${num(rad / Math.PI, 3)}π`;
  return `${num(rad, 3)} rad`;
}

/** Short Δm / Δφ text for a PMD arc label. */
export function pmdLabelText(dm: number, dp: number, unit: PhaseUnit): string {
  return `Δm ${signed(dm, 3)}  Δφ ${formatPhase(dp, unit, true)}`;
}

export function describeFeature(seq: SequenceFile, f: Feature, unit: PhaseUnit): string {
  const k = f.component;
  if (f.kind === "node") {
    const step = seq.steps[f.step]!;
    const synthetic = step.syntheticPhase[k] ? " (synthetic)" : "";
    return `${step.label} · F${k + 1}\nmagnitude ${step.tiv.mag[k]!.toFixed(3)}\nphase ${formatPhase(step.tiv.phase[k]!, unit)}${synthetic}`;
  }
  const t = seq.transitions[f.transition]!;
  const from = seq.steps[t.from]!.label;
  const to = seq.steps[t.to]!.label;
  const adj = seq.options.periodFix ? " (period-adjusted)" : "";
  return `${from} → ${to} · F${k + 1} PMD\nΔ magnitude ${signed(t.pmd.mag[k]!, 3)}\nΔ phase ${formatPhase(t.pmd.phase[k]!, unit, true)}${adj}`;
}

/** A value read-out that floats by the pointer, drawn over everything, at a constant apparent size. */
export class Tooltip {
  readonly object = new THREE.Group();
  #sprite: THREE.Sprite | null = null;
  #text = "";

  constructor() {
    this.object.name = "tooltip";
    this.object.visible = false;
  }

  show(text: string, at: THREE.Vector3, viewer: THREE.Vector3): void {
    if (text !== this.#text) {
      this.#dispose();
      this.#text = text;
      this.#sprite = makeLabel(text, { height: 1, color: "#ffffff", background: "rgba(14,17,24,0.88)" });
      this.#sprite.material.depthTest = false;
      this.#sprite.renderOrder = 1000;
      this.#sprite.center.set(0, 0); // anchor bottom-left, so it sits beside the pointer, not on it
      this.object.add(this.#sprite);
    }
    const distance = at.distanceTo(viewer);
    this.object.position.copy(at);
    this.object.scale.setScalar(0.022 * Math.max(distance, 0.2));
    this.object.visible = true;
  }

  hide(): void {
    this.object.visible = false;
  }

  #dispose(): void {
    if (!this.#sprite) return;
    this.#sprite.material.map?.dispose();
    this.#sprite.material.dispose();
    this.#sprite.removeFromParent();
    this.#sprite = null;
    this.#text = "";
  }
}
