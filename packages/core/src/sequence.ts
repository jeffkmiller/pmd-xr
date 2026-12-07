/**
 * Sequence file format "pmd-xr/sequence" v1 (docs/DATA_FORMAT.md).
 * Mirrors server/pmd_server/schema.py; validated at load time because files may come from disk.
 */

export const COMPONENT_COUNT = 6;

/** Six (magnitude, phase) pairs, one per DFT component k = 1..6. Phases in radians. */
export interface MagPhase {
  mag: number[];
  phase: number[];
}

export interface Step {
  label: string;
  /** Long-form binary PCP, index 0 = C. */
  pcp: number[];
  root: number | null;
  chordType: string | null;
  tiv: MagPhase;
  /** True where the component's magnitude is zero and its phase was synthesised. */
  syntheticPhase: boolean[];
}

export interface Transition {
  from: number;
  to: number;
  pmd: MagPhase;
}

export interface SequenceFile {
  format: "pmd-xr/sequence";
  version: 1;
  id: string;
  title: string;
  description: string;
  created: string;
  generator: { app: string; appVersion: string; library: string; libraryVersion: string };
  options: { syntheticPhase: boolean; periodFix: boolean };
  steps: Step[];
  transitions: Transition[];
}

export class SequenceFormatError extends Error {
  override name = "SequenceFormatError";
}

type Obj = Record<string, unknown>;

function fail(path: string, message: string): never {
  throw new SequenceFormatError(`${path}: ${message}`);
}

function obj(v: unknown, path: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) fail(path, "expected an object");
  return v as Obj;
}

function str(v: unknown, path: string): string {
  if (typeof v !== "string") fail(path, "expected a string");
  return v;
}

function bool(v: unknown, path: string): boolean {
  if (typeof v !== "boolean") fail(path, "expected true/false");
  return v;
}

function numArray(v: unknown, length: number, path: string): number[] {
  if (!Array.isArray(v) || v.length !== length) fail(path, `expected ${length} numbers`);
  return v.map((x, i) => {
    if (typeof x !== "number" || !Number.isFinite(x)) fail(`${path}[${i}]`, "expected a finite number");
    return x;
  });
}

function magPhase(v: unknown, path: string): MagPhase {
  const o = obj(v, path);
  return { mag: numArray(o.mag, COMPONENT_COUNT, `${path}.mag`), phase: numArray(o.phase, COMPONENT_COUNT, `${path}.phase`) };
}

function nullableInt(v: unknown, path: string): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "number" || !Number.isInteger(v)) fail(path, "expected an integer or null");
  return v;
}

/** Validate untrusted JSON (from a file or the network) as a SequenceFile. */
export function parseSequenceFile(data: unknown): SequenceFile {
  const o = obj(data, "sequence");
  if (o.format !== "pmd-xr/sequence") fail("format", `expected "pmd-xr/sequence", got ${JSON.stringify(o.format)}`);
  if (o.version !== 1) fail("version", `unsupported version ${JSON.stringify(o.version)} (this viewer reads version 1)`);

  if (!Array.isArray(o.steps) || o.steps.length === 0) fail("steps", "expected at least one step");
  const steps: Step[] = o.steps.map((s, i) => {
    const p = `steps[${i}]`;
    const so = obj(s, p);
    const pcp = numArray(so.pcp, 12, `${p}.pcp`);
    if (pcp.some((x) => x !== 0 && x !== 1)) fail(`${p}.pcp`, "expected binary values");
    const synth = so.syntheticPhase;
    if (!Array.isArray(synth) || synth.length !== COMPONENT_COUNT) fail(`${p}.syntheticPhase`, "expected 6 booleans");
    return {
      label: str(so.label, `${p}.label`),
      pcp,
      root: nullableInt(so.root, `${p}.root`),
      chordType: so.chordType == null ? null : str(so.chordType, `${p}.chordType`),
      tiv: magPhase(so.tiv, `${p}.tiv`),
      syntheticPhase: synth.map((b, k) => bool(b, `${p}.syntheticPhase[${k}]`)),
    };
  });

  if (!Array.isArray(o.transitions)) fail("transitions", "expected an array");
  const transitions: Transition[] = o.transitions.map((t, i) => {
    const p = `transitions[${i}]`;
    const to = obj(t, p);
    const from = nullableInt(to.from, `${p}.from`);
    const dest = nullableInt(to.to, `${p}.to`);
    if (from === null || dest === null || from < 0 || dest >= steps.length) fail(p, "from/to must index steps");
    return { from, to: dest, pmd: magPhase(to.pmd, `${p}.pmd`) };
  });

  const g = obj(o.generator, "generator");
  const opts = obj(o.options, "options");
  return {
    format: "pmd-xr/sequence",
    version: 1,
    id: str(o.id, "id"),
    title: str(o.title, "title"),
    description: typeof o.description === "string" ? o.description : "",
    created: str(o.created, "created"),
    generator: {
      app: str(g.app, "generator.app"),
      appVersion: str(g.appVersion, "generator.appVersion"),
      library: str(g.library, "generator.library"),
      libraryVersion: str(g.libraryVersion, "generator.libraryVersion"),
    },
    options: { syntheticPhase: bool(opts.syntheticPhase, "options.syntheticPhase"), periodFix: bool(opts.periodFix, "options.periodFix") },
    steps,
    transitions,
  };
}
