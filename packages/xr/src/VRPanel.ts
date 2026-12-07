/**
 * An in-world control panel: rows of buttons drawn to a canvas texture on a flat panel.
 * It knows nothing about plots; the app supplies its content (labels plus press handlers).
 * Pointing at it with a ray and pulling the trigger (or pinching) presses a button;
 * the title bar is a handle for moving the panel.
 */
import * as THREE from "three";

export interface PanelButton {
  id: string;
  label: string;
  /** Drawn filled (e.g. a toggle that is on). */
  active?: boolean;
  /** Text / fill colour. */
  color?: string;
  /** Relative width within its row (default 1). */
  weight?: number;
  onPress: () => void;
}

export type PanelRow =
  | { kind: "heading"; text: string }
  | { kind: "buttons"; buttons: PanelButton[] }
  | { kind: "text"; text: string; color?: string };

export interface PanelContent {
  title: string;
  rows: PanelRow[];
}

/** Hit-test result: a button id, the title bar, or the panel background. */
export type PanelTarget = { kind: "button"; id: string } | { kind: "title" } | { kind: "background" };

const WIDTH_PX = 1024;
const WIDTH_M = 0.5;
const PAD = 24;
const GAP = 10;
const TITLE_H = 84;
const HEADING_H = 50;
const ROW_H = 76;
const TEXT_LINE_H = 36;
const FONT = "system-ui, sans-serif";

interface Rect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export class VRPanel {
  /** Position/rotate this to place the panel. */
  readonly object = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  readonly #canvas = document.createElement("canvas");
  readonly #ctx = this.#canvas.getContext("2d")!;
  #texture: THREE.CanvasTexture | null = null;
  #content: PanelContent = { title: "", rows: [] };
  #signature = "";
  #hover: string | null = null;
  #rects: Rect[] = [];

  constructor() {
    this.object.name = "vr-panel";
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH_M, WIDTH_M), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide }));
    this.mesh.renderOrder = 10;
    this.object.add(this.mesh);
  }

  /** Replace the content. Redraws only if something visible changed. */
  setContent(content: PanelContent): void {
    this.#content = content;
    const signature = JSON.stringify(content); // handlers are functions, so they are left out
    if (signature === this.#signature) return;
    this.#signature = signature;
    this.#draw();
  }

  setHover(id: string | null): void {
    if (id === this.#hover) return;
    this.#hover = id;
    this.#draw();
  }

  /** What is at a texture coordinate (from a raycast hit on `mesh`). */
  hitTest(uv: THREE.Vector2): PanelTarget {
    const x = uv.x * this.#canvas.width;
    const y = (1 - uv.y) * this.#canvas.height;
    if (y < TITLE_H) return { kind: "title" };
    const rect = this.#rects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    return rect ? { kind: "button", id: rect.id } : { kind: "background" };
  }

  press(id: string): void {
    for (const row of this.#content.rows) {
      if (row.kind !== "buttons") continue;
      row.buttons.find((b) => b.id === id)?.onPress();
    }
  }

  dispose(): void {
    this.#texture?.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.object.removeFromParent();
  }

  #wrap(text: string, width: number): string[] {
    const ctx = this.#ctx;
    ctx.font = `400 26px ${FONT}`;
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  #draw(): void {
    const inner = WIDTH_PX - PAD * 2;
    const rows = this.#content.rows.map((row) => (row.kind === "text" ? { row, lines: this.#wrap(row.text, inner) } : { row, lines: [] }));
    let height = TITLE_H + PAD;
    for (const { row, lines } of rows) height += row.kind === "heading" ? HEADING_H : row.kind === "buttons" ? ROW_H + GAP : lines.length * TEXT_LINE_H + GAP;
    height = Math.ceil(height + PAD);

    const canvas = this.#canvas;
    if (canvas.width !== WIDTH_PX || canvas.height !== height) {
      canvas.width = WIDTH_PX;
      canvas.height = height;
      this.#texture?.dispose();
      this.#texture = new THREE.CanvasTexture(canvas);
      this.#texture.colorSpace = THREE.SRGBColorSpace;
      this.#texture.anisotropy = 4;
      this.mesh.material.map = this.#texture;
      this.mesh.material.needsUpdate = true;
      this.mesh.geometry.dispose();
      this.mesh.geometry = new THREE.PlaneGeometry(WIDTH_M, (WIDTH_M * height) / WIDTH_PX);
    }

    const ctx = this.#ctx;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    roundRect(ctx, 0, 0, canvas.width, canvas.height, 28);
    ctx.fillStyle = "rgba(18, 22, 32, 0.92)";
    ctx.fill();
    ctx.fillStyle = this.#hover === "title" ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.06)";
    ctx.fillRect(0, 0, canvas.width, TITLE_H);
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.font = `700 38px ${FONT}`;
    ctx.fillText(this.#content.title, PAD, TITLE_H / 2);
    ctx.font = `400 24px ${FONT}`;
    ctx.fillStyle = "#8a93a6";
    ctx.textAlign = "right";
    ctx.fillText("grab here to move", WIDTH_PX - PAD, TITLE_H / 2);
    ctx.textAlign = "left";

    this.#rects = [];
    let y = TITLE_H + PAD;
    for (const { row, lines } of rows) {
      if (row.kind === "heading") {
        ctx.font = `700 24px ${FONT}`;
        ctx.fillStyle = "#8a93a6";
        ctx.fillText(row.text.toUpperCase(), PAD, y + HEADING_H / 2 + 4);
        y += HEADING_H;
      } else if (row.kind === "text") {
        ctx.font = `400 26px ${FONT}`;
        ctx.fillStyle = row.color ?? "#c9cfdb";
        for (const line of lines) {
          ctx.fillText(line, PAD, y + TEXT_LINE_H / 2);
          y += TEXT_LINE_H;
        }
        y += GAP;
      } else {
        const total = row.buttons.reduce((sum, b) => sum + (b.weight ?? 1), 0);
        const free = inner - GAP * (row.buttons.length - 1);
        let x = PAD;
        for (const b of row.buttons) {
          const w = (free * (b.weight ?? 1)) / total;
          this.#drawButton(b, x, y, w, ROW_H);
          this.#rects.push({ id: b.id, x, y, w, h: ROW_H });
          x += w + GAP;
        }
        y += ROW_H + GAP;
      }
    }
    if (this.#texture) this.#texture.needsUpdate = true;
  }

  #drawButton(b: PanelButton, x: number, y: number, w: number, h: number): void {
    const ctx = this.#ctx;
    const hover = this.#hover === b.id;
    const color = b.color ?? "#e8ecf4";
    roundRect(ctx, x, y, w, h, 14);
    if (b.active) {
      ctx.globalAlpha = hover ? 1 : 0.85;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = hover ? "#3a4357" : "#252b3a";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = hover ? color : "#3d4558";
      ctx.stroke();
    }
    ctx.fillStyle = b.active ? "#10131a" : color;
    ctx.font = `600 28px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(fit(ctx, b.label, w - 16), x + w / 2, y + h / 2 + 1);
    ctx.textAlign = "left";
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Shorten text with an ellipsis to fit a width. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t}…`;
}
