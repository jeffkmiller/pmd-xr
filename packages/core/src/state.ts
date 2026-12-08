/**
 * The single source of truth for what is shown. Plain, serialisable data only, so the
 * same state can be saved, replayed, and synchronised between users.
 */
import { COMPONENT_COUNT, type SequenceFile } from "./sequence";

export type PlotId = string;
export type Vec3 = [number, number, number];
/** Quaternion [x, y, z, w]. */
export type Quat = [number, number, number, number];

export interface Transform {
  position: Vec3;
  rotation: Quat;
  scale: number;
}

export const IDENTITY: Transform = { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: 1 };

/** How phases are written: radians, degrees, or multiples of π. */
export type PhaseUnit = "rad" | "deg" | "pi";

/** What a plot draws. Every plot has its own copy, so plots can be styled independently. */
export interface PlotDisplay {
  /** Visibility of components F1..F6. */
  components: boolean[];
  shell: boolean;
  slices: boolean;
  axis: boolean;
  /** Chord labels above each slice. */
  labels: boolean;
  /** Sequence title (placed so it never covers the plot). */
  title: boolean;
  /** Radial guide lines per slice dividing the circle into this many sectors (0 = none). */
  radialDivisions: number;
  /** Highlighted 0 rad line, quarter-turn lines, their phase labels, and magnitude ticks. */
  phaseGuides: boolean;
  /** Δmagnitude / Δphase label on every PMD arc. */
  pmdLabels: boolean;
  /** Unit for every phase shown as text (labels, guides, pointer read-outs). */
  phaseUnit: PhaseUnit;
}

export const DEFAULT_DISPLAY: PlotDisplay = {
  components: Array<boolean>(COMPONENT_COUNT).fill(true),
  shell: true,
  slices: true,
  axis: true,
  labels: true,
  title: true,
  radialDivisions: 12,
  phaseGuides: true,
  pmdLabels: false,
  phaseUnit: "rad",
};

export interface PlotState {
  id: PlotId;
  sequenceId: string;
  display: PlotDisplay;
  /** Rotation of the cylinder about its own (time) axis, radians. */
  spin: number;
  /** Explicit placement within the workspace; null lets the layout decide. */
  placement: Transform | null;
}

export type LayoutKind = "stack" | "row";

export interface LayoutConfig {
  /** "stack": one above another (default, for comparison); "row": side by side. */
  kind: LayoutKind;
  /** Gap between neighbouring cylinders, in cylinder radii. */
  gap: number;
}

export interface SceneState {
  /** Loaded sequences by id. Several plots may show the same sequence. */
  sequences: Record<string, SequenceFile>;
  plots: Record<PlotId, PlotState>;
  /** Display/layout order of plots. */
  plotOrder: PlotId[];
  selection: PlotId[];
  layout: LayoutConfig;
  /** Transform of the whole arrangement of plots in the world (grab/scale everything). */
  workspace: Transform;
}

export function initialState(): SceneState {
  return {
    sequences: {},
    plots: {},
    plotOrder: [],
    selection: [],
    layout: { kind: "stack", gap: 0.6 },
    // Default: plots at a comfortable standing viewing height, 1.5 m in front of the user.
    workspace: { position: [-0.6, 1.5, -1.5], rotation: [0, 0, 0, 1], scale: 0.15 },
  };
}
