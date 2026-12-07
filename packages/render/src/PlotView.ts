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
import { makeLabel } from "./labels";

const POINT_RADIUS = 0.045;
const THREAD_RADIUS = 0.014;
const CIRCLE_SEGMENTS = 96;
/** Margin of the pick/highlight box around the cylinder. */
const BOX_MARGIN = 0.3;
const SELECTED_COLOR = 0xffffff;
const HOVER_COLOR = 0x8fa3c7;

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
    if (display.slices) this.#spinGroup.add(this.#slices(steps, display.radialDivisions));

    for (let k = 0; k < COMPONENT_COUNT; k++) {
      if (!display.components[k]) continue;
      this.#spinGroup.add(this.#componentPoints(k), ...this.#componentThreads(k));
    }
    this.#spinGroup.add(this.#inconsistencyMarkers(display));

    if (display.labels) this.#buildLabels();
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

  #slices(steps: number, divisions: number): THREE.Object3D {
    const verts: number[] = [];
    for (let i = 0; i < steps; i++) {
      const x = i * STEP_SPACING;
      for (let s = 0; s < CIRCLE_SEGMENTS; s++) {
        const a0 = (s / CIRCLE_SEGMENTS) * 2 * Math.PI;
        const a1 = ((s + 1) / CIRCLE_SEGMENTS) * 2 * Math.PI;
        verts.push(x, Math.sin(a0), Math.cos(a0), x, Math.sin(a1), Math.cos(a1));
      }
      for (let d = 0; d < divisions; d++) {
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

  #buildLabels(): void {
    this.#sequence.steps.forEach((step, i) => {
      const label = makeLabel(step.label);
      label.position.set(i * STEP_SPACING, CYLINDER_RADIUS + 0.25, 0);
      this.#labelGroup.add(label);
    });
    // Title to the left of step 0, so stacked plots never collide with each other's labels.
    const title = makeLabel(this.#sequence.title, { height: 0.26, color: "#ffffff", background: "rgba(20,24,34,0.75)" });
    title.position.set(-0.6 - title.scale.x / 2, 0, 0);
    this.#labelGroup.add(title);
  }
}
