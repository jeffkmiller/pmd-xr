/**
 * Content of the in-world (VR) control panel. Mirrors the desktop panel: it renders from
 * SceneState and only dispatches commands. Controls act on the selected plots, or on all
 * plots when none are selected.
 */
import { COMPONENT_COLORS, COMPONENT_NAMES, computePlacements, initialState, turnAboutMiddle, type PlotId, type SceneState, type Store } from "@pmd-xr/core";
import type { SceneView } from "@pmd-xr/render";
import type { PanelContent, PanelRow } from "@pmd-xr/xr";
import type { SampleInfo } from "./data";
import { DISPLAY_TOGGLES } from "./panel";

export interface VRPanelDeps {
  store: Store;
  sceneView: SceneView;
  samples: SampleInfo[];
  sampleIndex: number;
  setSampleIndex: (i: number) => void;
  addSample: (file: string) => void;
  /** Bring plots to the viewer: in front of them, or enlarged around them. */
  placeForViewer: (plotIds: PlotId[], mode: "front" | "inside") => void;
  /** Per-viewer: pointing at a node or arc shows its values. */
  showValues: boolean;
  setShowValues: (on: boolean) => void;
}

const SPIN_STEP = Math.PI / 12; // 15°
const RADIAL_OPTIONS = [0, 2, 3, 4, 6, 8, 12];

export function vrPanelContent(state: SceneState, deps: VRPanelDeps): PanelContent {
  const { store } = deps;
  const dispatch = store.dispatch.bind(store);
  const targets: PlotId[] = state.selection.length ? state.selection : state.plotOrder;
  const first = targets.map((id) => state.plots[id]).find(Boolean);
  const scope = state.selection.length ? `${state.selection.length} selected` : "all plots";
  const rows: PanelRow[] = [];

  // Plots: tap to select (several may be selected).
  rows.push({ kind: "heading", text: `Plots (${state.plotOrder.length}) — tap to select` });
  for (let i = 0; i < state.plotOrder.length; i += 2) {
    rows.push({
      kind: "buttons",
      buttons: state.plotOrder.slice(i, i + 2).map((id) => {
        const selected = state.selection.includes(id);
        return {
          id: `plot:${id}`,
          label: state.sequences[state.plots[id]!.sequenceId]?.title ?? id,
          active: selected,
          onPress: () => dispatch({ type: "selection/set", plotIds: selected ? state.selection.filter((s) => s !== id) : [...state.selection, id] }),
        };
      }),
    });
  }
  rows.push({
    kind: "buttons",
    buttons: [
      { id: "clear-selection", label: "Clear selection", onPress: () => dispatch({ type: "selection/set", plotIds: [] }) },
      {
        id: "remove-selected",
        label: "Remove selected",
        color: state.selection.length ? "#ff8a8d" : "#5a6273",
        onPress: () => state.selection.length && dispatch({ type: "plot/remove", plotIds: state.selection }),
      },
    ],
  });

  // Add a bundled sample.
  const sample = deps.samples[deps.sampleIndex];
  if (sample) {
    const n = deps.samples.length;
    rows.push({ kind: "heading", text: "Add plot" });
    rows.push({
      kind: "buttons",
      buttons: [
        { id: "sample-prev", label: "◀", weight: 0.5, onPress: () => deps.setSampleIndex((deps.sampleIndex - 1 + n) % n) },
        { id: "sample-add", label: `Add: ${sample.title}`, weight: 3, color: "#3ddc84", onPress: () => deps.addSample(sample.file) },
        { id: "sample-next", label: "▶", weight: 0.5, onPress: () => deps.setSampleIndex((deps.sampleIndex + 1) % n) },
      ],
    });
  }

  // Display of the target plots.
  rows.push({ kind: "heading", text: `Display — ${scope}` });
  rows.push({
    kind: "buttons",
    buttons: COMPONENT_NAMES.map((name, k) => {
      const on = first?.display.components[k] ?? true;
      return { id: `F${k + 1}`, label: name, color: COMPONENT_COLORS[k], active: on, onPress: () => dispatch({ type: "plot/setComponent", plotIds: targets, component: k, visible: !on }) };
    }),
  });
  const toggles = [
    ...DISPLAY_TOGGLES.map(([key, name]) => {
      const on = first?.display[key] ?? false;
      return { id: key, label: name, active: on, onPress: () => dispatch({ type: "plot/setDisplay", plotIds: targets, display: { [key]: !on } }) };
    }),
    { id: "show-values", label: "pointer values", active: deps.showValues, onPress: () => deps.setShowValues(!deps.showValues) },
  ];
  for (let i = 0; i < toggles.length; i += 4) rows.push({ kind: "buttons", buttons: toggles.slice(i, i + 4) });
  const radial = first?.display.radialDivisions ?? 12;
  rows.push({ kind: "heading", text: `Radial lines per slice — ${radial ? `${radial} (${+(360 / radial).toFixed(1)}°)` : "none"}` });
  rows.push({
    kind: "buttons",
    buttons: RADIAL_OPTIONS.map((n) => ({
      id: `radial-${n}`,
      label: n ? String(n) : "none",
      weight: n ? 1 : 1.5,
      active: radial === n,
      onPress: () => dispatch({ type: "plot/setDisplay", plotIds: targets, display: { radialDivisions: n } }),
    })),
  });
  const unit = first?.display.phaseUnit ?? "rad";
  rows.push({ kind: "heading", text: "Phase unit" });
  rows.push({
    kind: "buttons",
    buttons: (
      [
        ["rad", "radians"],
        ["deg", "degrees"],
        ["pi", "multiples of π"],
      ] as const
    ).map(([u, name]) => ({ id: `unit-${u}`, label: name, active: unit === u, onPress: () => dispatch({ type: "plot/setDisplay", plotIds: targets, display: { phaseUnit: u } }) })),
  });
  const turnBy = (angle: number) => () => {
    const s = store.state;
    const placements = computePlacements(s);
    for (const id of targets) {
      const plot = s.plots[id];
      const steps = plot && s.sequences[plot.sequenceId]?.steps.length;
      const current = placements[id];
      if (steps && current) dispatch({ type: "plot/setPlacement", plotId: id, placement: turnAboutMiddle(current, steps, angle) });
    }
  };
  rows.push({
    kind: "buttons",
    buttons: [
      { id: "turn-left", label: "Turn left 15°", onPress: turnBy(SPIN_STEP) },
      { id: "turn-right", label: "Turn right 15°", onPress: turnBy(-SPIN_STEP) },
    ],
  });
  const spinBy = (delta: number | null) => () => {
    for (const id of targets) {
      const plot = store.state.plots[id];
      if (plot) dispatch({ type: "plot/setSpin", plotIds: [id], spin: delta === null ? 0 : plot.spin + delta });
    }
  };
  rows.push({
    kind: "buttons",
    buttons: [
      { id: "spin-minus", label: "Roll −15°", onPress: spinBy(-SPIN_STEP) },
      { id: "spin-zero", label: "Roll 0°", onPress: spinBy(null) },
      { id: "spin-plus", label: "Roll +15°", onPress: spinBy(SPIN_STEP) },
    ],
  });

  // Layout and view.
  const moved = state.plotOrder.filter((id) => state.plots[id]?.placement);
  rows.push({ kind: "heading", text: "Layout" });
  rows.push({
    kind: "buttons",
    buttons: [
      { id: "layout-stack", label: "Stacked", active: state.layout.kind === "stack", onPress: () => dispatch({ type: "layout/set", layout: { kind: "stack" } }) },
      { id: "layout-row", label: "Side by side", active: state.layout.kind === "row", onPress: () => dispatch({ type: "layout/set", layout: { kind: "row" } }) },
    ],
  });
  rows.push({
    kind: "buttons",
    buttons: [
      { id: "bring-front", label: "Bring in front of me", onPress: () => deps.placeForViewer(targets, "front") },
      { id: "bring-inside", label: "Put me inside", onPress: () => deps.placeForViewer(targets.slice(0, 1), "inside") },
    ],
  });
  rows.push({
    kind: "buttons",
    buttons: [
      {
        id: "restack",
        label: `Re-arrange moved plots${moved.length ? ` (${moved.length})` : ""}`,
        weight: 1.6,
        onPress: () => moved.forEach((plotId) => dispatch({ type: "plot/setPlacement", plotId, placement: null })),
      },
      { id: "reset-view", label: "Reset view", onPress: () => dispatch({ type: "workspace/setTransform", transform: initialState().workspace }) },
    ],
  });

  // Warnings and help.
  for (const id of targets) {
    const n = deps.sceneView.views.get(id)?.geometry.inconsistencies.length ?? 0;
    if (n) rows.push({ kind: "text", color: "#ff9f1c", text: `${state.sequences[state.plots[id]!.sequenceId]!.title}: ${n} PMD step(s) do not land on the next TIV (orange dashes).` });
  }
  rows.push({ kind: "heading", text: "How to" });
  rows.push({
    kind: "text",
    text: "Point at a plot and hold the trigger or grip (or pinch) to hold it; tap to select it. Holding empty space moves everything. While holding: move your hand towards or away from you to pull it in or push it away; twist your wrist or use the thumbstick to turn it about its middle; thumbstick forward/back also pushes and pulls. Hold with both hands to scale and turn. Thumbstick (not holding): roll about the time axis. B or Y: bring this panel to you.",
  });

  return { title: "PMD-XR", rows };
}
