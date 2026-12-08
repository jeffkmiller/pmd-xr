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

const SAME = 1e-4;
const near = (a: number, b: number) => Math.abs(a - b) < SAME;
const names = (ks: number[]) => ks.map((k) => `F${k + 1}`).join(", ");

/** Components whose node at this step sits at the same place as component k's. */
function coincidentNodes(seq: SequenceFile, step: number, k: number): number[] {
  const { mag, phase } = seq.steps[step]!.tiv;
  const [y, z] = [mag[k]! * Math.sin(phase[k]!), mag[k]! * Math.cos(phase[k]!)];
  return mag.map((_, j) => j).filter((j) => near(mag[j]! * Math.sin(phase[j]!), y) && near(mag[j]! * Math.cos(phase[j]!), z));
}

/** Components whose arc for this transition is identical to component k's (same start and same PMD). */
function coincidentEdges(seq: SequenceFile, transition: number, k: number): number[] {
  const t = seq.transitions[transition]!;
  const from = seq.steps[t.from]!.tiv;
  return t.pmd.mag
    .map((_, j) => j)
    .filter((j) => near(from.mag[j]!, from.mag[k]!) && near(from.phase[j]!, from.phase[k]!) && near(t.pmd.mag[j]!, t.pmd.mag[k]!) && near(t.pmd.phase[j]!, t.pmd.phase[k]!));
}

/** "F2, F6" plus any of them that are hidden. */
function componentList(ks: number[], visible: readonly boolean[]): string {
  const hidden = ks.filter((j) => !visible[j]);
  const shown = ks.filter((j) => visible[j]);
  return hidden.length ? `${names(shown)} (also ${names(hidden)}, hidden)` : names(shown);
}

/**
 * Value text for a node or arc. Every component drawn at that place is listed (several can
 * coincide); for a node, the TIV's synthetic-phase components are listed too.
 */
export function describeFeature(seq: SequenceFile, f: Feature, unit: PhaseUnit, visible: readonly boolean[]): string {
  const k = f.component;
  if (f.kind === "node") {
    const step = seq.steps[f.step]!;
    const ks = coincidentNodes(seq, f.step, k);
    const phases = ks.map((j) => step.tiv.phase[j]!);
    // Zero-magnitude nodes coincide at the centre whatever their (synthetic) phases.
    const phaseText = phases.every((p) => near(p, phases[0]!))
      ? formatPhase(phases[0]!, unit)
      : ks.map((j) => `${formatPhase(step.tiv.phase[j]!, unit)} (F${j + 1})`).join(", ");
    const synthetic = step.syntheticPhase.flatMap((syn, j) => (syn ? [j] : []));
    return [
      `${step.label} · ${componentList(ks, visible)}`,
      `magnitude ${step.tiv.mag[k]!.toFixed(3)}`,
      `phase ${phaseText}`,
      `synthetic phase in this TIV: ${synthetic.length ? names(synthetic) : "none"}`,
    ].join("\n");
  }
  const t = seq.transitions[f.transition]!;
  const from = seq.steps[t.from]!.label;
  const to = seq.steps[t.to]!.label;
  const adj = seq.options.periodFix ? " (period-adjusted)" : "";
  return [
    `${from} → ${to} · PMD ${componentList(coincidentEdges(seq, f.transition, k), visible)}`,
    `Δ magnitude ${signed(t.pmd.mag[k]!, 3)}`,
    `Δ phase ${formatPhase(t.pmd.phase[k]!, unit, true)}${adj}`,
  ].join("\n");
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
