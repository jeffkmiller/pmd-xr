/** Text labels drawn to a canvas texture: no font downloads, works offline and in XR. */
import * as THREE from "three";

export interface LabelOptions {
  color?: string;
  background?: string;
  /** Height of the label in world units (plot-local). */
  height?: number;
}

/** A text sprite; "\n" starts a new line. Height is per line. */
export function makeLabel(text: string, opts: LabelOptions = {}): THREE.Sprite {
  const fontPx = 48;
  const pad = 16;
  const lineH = Math.round(fontPx * 1.25);
  const lines = text.split("\n");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = `600 ${fontPx}px system-ui, sans-serif`;
  canvas.width = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width))) + pad * 2;
  canvas.height = lineH * lines.length + pad * 2 - (lineH - fontPx);
  ctx.font = `600 ${fontPx}px system-ui, sans-serif`; // resizing resets context state
  if (opts.background) {
    ctx.fillStyle = opts.background;
    ctx.beginPath();
    ctx.roundRect(0, 0, canvas.width, canvas.height, 12);
    ctx.fill();
  }
  ctx.fillStyle = opts.color ?? "#e8e8ee";
  ctx.textBaseline = "middle";
  lines.forEach((line, i) => ctx.fillText(line, pad, pad + fontPx / 2 + i * lineH));

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  const h = (opts.height ?? 0.22) * (canvas.height / (fontPx + pad * 2));
  sprite.scale.set((h * canvas.width) / canvas.height, h, 1);
  return sprite;
}
