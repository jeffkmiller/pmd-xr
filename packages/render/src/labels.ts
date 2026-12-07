/** Text labels drawn to a canvas texture: no font downloads, works offline and in XR. */
import * as THREE from "three";

export interface LabelOptions {
  color?: string;
  background?: string;
  /** Height of the label in world units (plot-local). */
  height?: number;
}

export function makeLabel(text: string, opts: LabelOptions = {}): THREE.Sprite {
  const fontPx = 48;
  const pad = 16;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = `600 ${fontPx}px system-ui, sans-serif`;
  canvas.width = Math.ceil(ctx.measureText(text).width) + pad * 2;
  canvas.height = fontPx + pad * 2;
  ctx.font = `600 ${fontPx}px system-ui, sans-serif`; // resizing resets context state
  if (opts.background) {
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.fillStyle = opts.color ?? "#e8e8ee";
  ctx.textBaseline = "middle";
  ctx.fillText(text, pad, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  const h = opts.height ?? 0.22;
  sprite.scale.set((h * canvas.width) / canvas.height, h, 1);
  return sprite;
}
