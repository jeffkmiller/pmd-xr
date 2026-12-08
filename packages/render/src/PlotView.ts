/**
 * The 3D object for one plot: an autonomous unit built from (PlotState, SequenceFile).
 * Any number can exist at once; SceneView creates, updates and disposes them.
 */
import * as THREE from "three";
import {
  COMPONENT_COLORS,
  COMPONENT_COUNT,
  CYLINDER_RADIUS,
  STEP_SPACING,
  WARNING_COLOR,
  plotLength,
  type PlotDisplay,
  type PlotState,
  type SequenceFile,
} from "@pmd-xr/core";
import { plotGeometry, type PlotGeometry, type Point3 } from "./geometry";
import { formatPhase, pmdLabelText, type Feature } from "./features";
import { makeLabel } from "./labels";

const POINT_RADIUS = 0.045;
const THREAD_RADIUS = 0.014;
const CIRCLE_SEGMENTS = 96;
/** Margin of the pick/highlight box around the cylinder. */
const BOX_MARGIN = 0.3;
const SELECTED_COLOR = 0xffffff;
const HOVER_COLOR = 0x8fa3c7;
const ZERO_LINE_COLOR = 0xffffff;
const QUARTER_LINE_COLOR = 0xa8b4cc;
const GUIDE_LABEL_COLOR = "#c9d2e3";
/** Phase guides at the quarter turns, labelled in the plot's phase unit. */
const QUARTERS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const QUARTER_PI_TEXT = ["0", "π/2", "π", "−π/2"];

const v3 = (p: Point3) => new THREE.Vector3(p[0], p[1], p[2]);

export class PlotView {
  /** Positioned by the layout. */
  readonly root = new THREE.Group();
  /** Rotates about the time axis (plot spin). Labels stay outside it so they remain upright. */
  readonly #spinGroup = new THREE.Group();
  readonly #labelGroup = new THREE.Group();
  /** Invisible box that rays and pointers hit; carries `userData.plotId`. */
  readonly pickTarget: THREE.Mesh;
  readonly #frame: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>;
  #title: THREE.Sprite | null = null;

  readonly geometry: PlotGeometry;
  #plot: PlotState;
  readonly #sequence: SequenceFile;

  constructor(plot: PlotState, sequence: SequenceFile) {
    this.#plot = plot;
    this.#sequence = sequence;
    this.geometry = plotGeometry(sequence);
    this.root.name = `plot:${plot.id}`;
    this.root.add(this.#spinGroup, this.#labelGroup);

    const length = plotLength(sequence.steps.length);
    const r = CYLINDER_RADIUS + BOX_MARGIN;
    const box = new THREE.BoxGeometry(length + 2 * BOX_MARGIN, 2 * r, 2 * r);
    box.translate(length / 2, 0, 0);
    this.pickTarget = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ visible: false }));
    this.pickTarget.name = "pick";
    this.pickTarget.userData = { plotId: plot.id };
    this.#frame = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ transparent: true }));
    this.#frame.name = "highlight";
    this.#frame.visible = false;
    this.root.add(this.pickTarget, this.#frame);

    this.#build(plot.display);
    this.setSpin(plot.spin);
  }

  get plot(): PlotState {
    return this.#plot;
  }

  get sequence(): SequenceFile {
    return this.#sequence;
  }

  /** True if this view can be updated in place for the new plot state (otherwise rebuild). */
  canUpdate(next: PlotState, sequence: SequenceFile): boolean {
    return sequence === this.#sequence && next.display === this.#plot.display;
  }

  update(next: PlotState): void {
    this.#plot = next;
    this.setSpin(next.spin);
  }

  /** Outline the plot: bright when selected, faint when pointed at. */
  setHighlight(selected: boolean, hovered: boolean): void {
    this.#frame.visible = selected || hovered;
    this.#frame.material.color.setHex(selected ? SELECTED_COLOR : HOVER_COLOR);
    this.#frame.material.opacity = selected ? (hovered ? 1 : 0.7) : 0.5;
  }

  setSpin(angle: number): void {
    this.#spinGroup.rotation.x = angle;
  }

  dispose(): void {
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const m of mats) {
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    });
    this.root.removeFromParent();
  }

  #build(display: PlotDisplay): void {
    const steps = this.#sequence.steps.length;
    const length = plotLength(steps);

    if (display.shell && steps > 1) this.#spinGroup.add(this.#shell(length));
    if (display.axis) this.#spinGroup.add(this.#axis(length));
    if (display.slices) this.#spinGroup.add(this.#slices(steps, display.radialDivisions, display.phaseGuides));
    if (display.phaseGuides) this.#spinGroup.add(this.#phaseGuides(steps, display));

    for (let k = 0; k < COMPONENT_COUNT; k++) {
      if (!display.components[k]) continue;
      this.#spinGroup.add(this.#componentPoints(k), ...this.#componentThreads(k));
    }
    this.#spinGroup.add(this.#inconsistencyMarkers(display));
    if (display.pmdLabels) this.#spinGroup.add(this.#pmdLabels(display));

    this.#buildLabels(display);
  }

  #shell(length: number): THREE.Object3D {
    const geom = new THREE.CylinderGeometry(CYLINDER_RADIUS, CYLINDER_RADIUS, length, 64, 1, true);
    geom.rotateZ(Math.PI / 2); // cylinder axis along +x
    geom.translate(length / 2, 0, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x8fa3c7,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = "shell";
    return mesh;
  }

  #axis(length: number): THREE.Object3D {
    const geom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.3, 0, 0), new THREE.Vector3(length + 0.3, 0, 0)]);
    const line = new THREE.Line(geom, new THREE.LineBasicMaterial({ color: 0x9aa0aa }));
    line.name = "axis";
    return line;
  }

  #slices(steps: number, divisions: number, guides: boolean): THREE.Object3D {
    const verts: number[] = [];
    for (let i = 0; i < steps; i++) {
      const x = i * STEP_SPACING;
      for (let s = 0; s < CIRCLE_SEGMENTS; s++) {
        const a0 = (s / CIRCLE_SEGMENTS) * 2 * Math.PI;
        const a1 = ((s + 1) / CIRCLE_SEGMENTS) * 2 * Math.PI;
        verts.push(x, Math.sin(a0), Math.cos(a0), x, Math.sin(a1), Math.cos(a1));
      }
      for (let d = 0; d < divisions; d++) {
        if (guides && (4 * d) % divisions === 0) continue; // drawn by the phase guides instead
        const a = (d / divisions) * 2 * Math.PI;
        verts.push(x, 0, 0, x, Math.sin(a), Math.cos(a));
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    const lines = new THREE.LineSegments(geom, new THREE.LineBasicMaterial({ color: 0x5a6273, transparent: true, opacity: 0.7 }));
    lines.name = "slices";
    return lines;
  }

  #componentPoints(k: number): THREE.Object3D {
    const pts = this.geometry.points[k]!;
    const mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(POINT_RADIUS, 16, 12),
      new THREE.MeshStandardMaterial({ color: COMPONENT_COLORS[k], roughness: 0.4 }),
      pts.length,
    );
    const m = new THREE.Matrix4();
    pts.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2])));
    mesh.name = `points:F${k + 1}`;
    mesh.userData = { component: k };
    return mesh;
  }

  #componentThreads(k: number): THREE.Object3D[] {
    const mat = new THREE.MeshStandardMaterial({ color: COMPONENT_COLORS[k], roughness: 0.5 });
    return this.geometry.arcs[k]!.map((arc, j) => {
      const curve = new THREE.CatmullRomCurve3(arc.points.map(v3));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, arc.points.length * 2, THREAD_RADIUS, 6, false), mat);
      mesh.name = `thread:F${k + 1}:${j}`;
      mesh.userData = { component: k, transition: j };
      return mesh;
    });
  }

  /** Dashed orange link from where a PMD lands to where the next TIV actually is. */
  #inconsistencyMarkers(display: PlotDisplay): THREE.Object3D {
    const group = new THREE.Group();
    group.name = "inconsistencies";
    for (const { transition, component } of this.geometry.inconsistencies) {
      if (!display.components[component]) continue;
      const arc = this.geometry.arcs[component]![transition]!;
      const geom = new THREE.BufferGeometry().setFromPoints([v3(arc.end), v3(arc.target)]);
      const line = new THREE.Line(geom, new THREE.LineDashedMaterial({ color: WARNING_COLOR, dashSize: 0.05, gapSize: 0.04 }));
      line.computeLineDistances();
      group.add(line);
    }
    return group;
  }

  /** Bright 0 rad line, lighter quarter-turn lines, magnitude ticks, and labels at the first slice. */
  #phaseGuides(steps: number, display: PlotDisplay): THREE.Object3D {
    const group = new THREE.Group();
    group.name = "phase-guides";
    const zero: number[] = [];
    const quarters: number[] = [];
    const tick = 0.04;
    for (let i = 0; i < steps; i++) {
      const x = i * STEP_SPACING;
      zero.push(x, 0, 0, x, 0, CYLINDER_RADIUS * 1.08);
      for (const m of [0.25, 0.5, 0.75]) zero.push(x, -tick, m, x, tick, m);
      for (const a of QUARTERS.slice(1)) quarters.push(x, 0, 0, x, Math.sin(a) * CYLINDER_RADIUS, Math.cos(a) * CYLINDER_RADIUS);
    }
    const lines = (verts: number[], color: number) => {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      return new THREE.LineSegments(geom, new THREE.LineBasicMaterial({ color }));
    };
    group.add(lines(zero, ZERO_LINE_COLOR), lines(quarters, QUARTER_LINE_COLOR));
    QUARTERS.forEach((a, i) => {
      const text = display.phaseUnit === "pi" ? QUARTER_PI_TEXT[i]! : formatPhase(a, display.phaseUnit).replace(/\.0+(?=\D|$)/, "");
      const label = makeLabel(text, { height: 0.13, color: GUIDE_LABEL_COLOR });
      label.position.set(-0.12, Math.sin(a) * 1.12, Math.cos(a) * 1.12);
      group.add(label);
    });
    const half = makeLabel("m 0.5", { height: 0.09, color: GUIDE_LABEL_COLOR });
    half.position.set(-0.12, -0.08, 0.5);
    group.add(half);
    return group;
  }

  /** Δm / Δφ beside the middle of every visible PMD arc. */
  #pmdLabels(display: PlotDisplay): THREE.Object3D {
    const group = new THREE.Group();
    group.name = "pmd-labels";
    this.#sequence.transitions.forEach((t, j) => {
      for (let k = 0; k < COMPONENT_COUNT; k++) {
        if (!display.components[k]) continue;
        const arc = this.geometry.arcs[k]![j]!;
        const mid = v3(arc.points[Math.floor(arc.points.length / 2)]!);
        const label = makeLabel(pmdLabelText(t.pmd.mag[k]!, t.pmd.phase[k]!, display.phaseUnit), { height: 0.075, color: COMPONENT_COLORS[k], background: "rgba(14,17,24,0.6)" });
        label.position.set(mid.x, mid.y + 0.06, mid.z);
        group.add(label);
      }
    });
    return group;
  }

  #buildLabels(display: PlotDisplay): void {
    const top = CYLINDER_RADIUS + 0.25;
    if (display.labels) {
      this.#sequence.steps.forEach((step, i) => {
        const label = makeLabel(step.label);
        label.position.set(i * STEP_SPACING, top, 0);
        this.#labelGroup.add(label);
      });
    }
    if (display.title) {
      // Above the cylinder and before step 0, clear of the chord labels; hidden whenever it
      // could come between the viewer and the plot (see updateForViewer).
      const title = makeLabel(this.#sequence.title, { height: 0.24, color: "#ffffff", background: "rgba(20,24,34,0.75)" });
      title.position.set(-0.55 - title.scale.x / 2, top, 0);
      this.#labelGroup.add(title);
      this.#title = title;
    }
  }

  /**
   * Per-frame adjustments that depend on where the viewer is: the title is hidden when the
   * viewer is looking along the time axis from the start, or is inside the plot.
   */
  updateForViewer(viewerWorld: THREE.Vector3): void {
    if (!this.#title) return;
    const local = this.root.worldToLocal(viewerWorld.clone());
    const length = plotLength(this.#sequence.steps.length);
    const r = CYLINDER_RADIUS + BOX_MARGIN;
    const inside = local.x > -BOX_MARGIN && local.x < length + BOX_MARGIN && Math.hypot(local.y, local.z) < r;
    const behindTitle = local.x < this.#title.position.x + this.#title.scale.x / 2 && Math.hypot(local.y - this.#title.position.y, local.z) < 4 * r;
    this.#title.visible = !inside && !behindTitle;
  }

  /**
   * The node or arc nearest a world-space ray, if within `maxDistance` (world units) of it.
   * Nodes win over arcs when both are close, so points are easy to pick.
   */
  nearestFeature(ray: THREE.Ray, maxDistance: number): { feature: Feature; point: THREE.Vector3; along: number } | null {
    this.#spinGroup.updateWorldMatrix(true, false);
    const toLocal = this.#spinGroup.matrixWorld.clone().invert();
    const local = ray.clone().applyMatrix4(toLocal);
    const scale = this.#spinGroup.matrixWorld.getMaxScaleOnAxis();
    const limit = maxDistance / scale;
    const display = this.#plot.display;
    const p = new THREE.Vector3();
    let best: { feature: Feature; local: THREE.Vector3; score: number } | null = null;
    const consider = (feature: Feature, pt: Point3, slack: number) => {
      p.set(pt[0], pt[1], pt[2]);
      if (p.clone().sub(local.origin).dot(local.direction) < 0) return;
      const d = Math.sqrt(local.distanceSqToPoint(p)) - slack;
      if (d < limit && (!best || d < best.score)) best = { feature, local: p.clone(), score: d };
    };
    for (let k = 0; k < COMPONENT_COUNT; k++) {
      if (!display.components[k]) continue;
      this.geometry.points[k]!.forEach((pt, step) => consider({ kind: "node", component: k, step }, pt, POINT_RADIUS * 2));
      this.geometry.arcs[k]!.forEach((arc, transition) => arc.points.forEach((pt) => consider({ kind: "edge", component: k, transition }, pt, 0)));
    }
    if (!best) return null;
    const found = best as { feature: Feature; local: THREE.Vector3 };
    const point = found.local.applyMatrix4(this.#spinGroup.matrixWorld);
    return { feature: found.feature, point, along: point.clone().sub(ray.origin).dot(ray.direction) };
  }

}
