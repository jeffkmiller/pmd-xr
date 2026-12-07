/**
 * Where sequences come from. Two modes:
 *  - "server": served by the PMD-XR server; new sequences can be computed via /api.
 *  - "standalone": static hosting (GitHub Pages, or a headset on its own); bundled samples
 *    and files the user opens.
 */
import { parseSequenceFile, type SequenceFile } from "@pmd-xr/core";

export type Mode = "server" | "standalone";

export interface SampleInfo {
  file: string;
  title: string;
  steps: number;
}

const base = import.meta.env.BASE_URL;

export async function detectMode(): Promise<{ mode: Mode; detail: string }> {
  try {
    const resp = await fetch(`${base}api/health`, { signal: AbortSignal.timeout(2000) });
    if (resp.ok) {
      const h = (await resp.json()) as { library: string; libraryVersion: string };
      return { mode: "server", detail: `server · ${h.library} ${h.libraryVersion}` };
    }
  } catch {
    // no server: fall through to standalone
  }
  return { mode: "standalone", detail: "standalone (bundled samples and local files)" };
}

export async function listSamples(): Promise<SampleInfo[]> {
  const resp = await fetch(`${base}samples/index.json`);
  if (!resp.ok) return [];
  return ((await resp.json()) as { samples: SampleInfo[] }).samples;
}

export async function loadSample(file: string): Promise<SequenceFile> {
  const resp = await fetch(`${base}samples/${file}`);
  if (!resp.ok) throw new Error(`Could not load sample ${file} (${resp.status})`);
  return parseSequenceFile(await resp.json());
}

export async function openLocalFile(file: File): Promise<SequenceFile> {
  return parseSequenceFile(JSON.parse(await file.text()));
}

/** Server mode only: compute a sequence from chord labels / PCPs. */
export async function computeSequence(items: string[], periodFix: boolean): Promise<SequenceFile> {
  const resp = await fetch(`${base}api/sequences`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items, periodFix }),
  });
  const body: unknown = await resp.json();
  if (!resp.ok) throw new Error((body as { detail?: string }).detail ?? `Server error ${resp.status}`);
  return parseSequenceFile(body);
}
