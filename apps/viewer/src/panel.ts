/**
 * Desktop control panel. It renders from SceneState and only ever dispatches commands,
 * exactly like every other input. Controls act on the selected plots (or on all plots
 * when none are selected), so they work for any number of plots.
 */
import { COMPONENT_COLORS, COMPONENT_NAMES, type PhaseUnit, type PlotId, type SceneState, type SequenceFile, type Store } from "@pmd-xr/core";
import type { SceneView } from "@pmd-xr/render";
import { computeSequence, listSamples, loadSample, openLocalFile, type Mode } from "./data";

export interface PanelDeps {
  store: Store;
  sceneView: SceneView;
  mode: Mode;
  modeDetail: string;
  newPlotId: () => PlotId;
  onFrameAll: () => void;
  /** Per-viewer preferences. */
  prefs: { showValues: boolean };
}

/** Display toggles shown on both panels, with their labels. */
export const DISPLAY_TOGGLES = [
  ["shell", "shell"],
  ["slices", "slices"],
  ["axis", "axis"],
  ["labels", "chord labels"],
  ["title", "title"],
  ["phaseGuides", "phase guides"],
  ["pmdLabels", "PMD values"],
] as const;

/** Create an element, assign properties (e.g. textContent, onclick, checked), append children. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

export function addSequenceAsPlot(deps: Pick<PanelDeps, "store" | "newPlotId">, sequence: SequenceFile): PlotId {
  const plotId = deps.newPlotId();
  deps.store.dispatch({ type: "sequence/add", sequence });
  deps.store.dispatch({ type: "plot/add", plotId, sequenceId: sequence.id });
  return plotId;
}

export function mountPanel(root: HTMLElement, deps: PanelDeps): void {
  const { store } = deps;
  const status = el("div", { className: "status", textContent: deps.modeDetail });
  const message = el("div");
  const say = (text: string, kind: "error" | "warn" | "" = "") => {
    message.className = kind;
    message.textContent = text;
  };
  const run = (fn: () => Promise<unknown>) => fn().then(() => say("")).catch((e: unknown) => say(String((e as Error).message ?? e), "error"));

  // --- Add sequences ---
  const sampleSelect = el("select");
  void listSamples().then((samples) => {
    sampleSelect.append(...samples.map((s) => el("option", { value: s.file, textContent: `${s.title} (${s.steps})` })));
  });
  const addSample = el("button", { textContent: "Add", onclick: () => run(async () => addSequenceAsPlot(deps, await loadSample(sampleSelect.value))) });

  const fileInput = el("input", { type: "file", accept: ".json,application/json", hidden: true });
  fileInput.onchange = () => {
    const file = fileInput.files?.[0];
    if (file) run(async () => addSequenceAsPlot(deps, await openLocalFile(file)));
    fileInput.value = "";
  };
  const openFile = el("button", { textContent: "Open file…", onclick: () => fileInput.click() });

  const chordInput = el("input", { type: "text", placeholder: "e.g. D_min7 G_dom7 C_maj7" });
  const periodFix = el("input", { type: "checkbox" });
  const compute = el("button", {
    textContent: "Compute",
    onclick: () =>
      run(async () => {
        const items = chordInput.value.split(/[\s,]+/).filter(Boolean);
        if (items.length === 0) throw new Error("Enter at least one chord.");
        addSequenceAsPlot(deps, await computeSequence(items, periodFix.checked));
      }),
  });
  const computeSection =
    deps.mode === "server"
      ? [el("h2", { textContent: "New sequence" }), el("div", { className: "row" }, chordInput, compute), el("label", { className: "row" }, periodFix, "Period modulus adjustment")]
      : [];

  // --- Plots, layout, display (re-rendered on every state change) ---
  const dynamic = el("div");

  root.replaceChildren(
    el("h1", { textContent: "PMD-XR" }),
    status,
    el("h2", { textContent: "Add plot" }),
    el("div", { className: "row" }, sampleSelect, addSample),
    el("div", { className: "row" }, openFile, fileInput),
    ...computeSection,
    dynamic,
    message,
  );

  const render = (state: SceneState) => {
    const targets = state.selection.length ? state.selection : state.plotOrder;
    const first = targets.map((id) => state.plots[id]).find(Boolean);

    const list = el(
      "ul",
      { className: "plots" },
      ...state.plotOrder.map((id) => {
        const plot = state.plots[id]!;
        const seq = state.sequences[plot.sequenceId]!;
        const selected = state.selection.includes(id);
        const remove = el("button", { textContent: "✕", title: "Remove plot" });
        remove.onclick = (e) => {
          e.stopPropagation();
          store.dispatch({ type: "plot/remove", plotIds: [id] });
        };
        const li = el("li", { className: selected ? "selected" : "", title: seq.title }, el("span", { textContent: seq.title }), remove);
        li.onclick = (e) => {
          const multi = e.shiftKey || e.metaKey || e.ctrlKey;
          const next = multi ? (selected ? state.selection.filter((s) => s !== id) : [...state.selection, id]) : selected ? [] : [id];
          store.dispatch({ type: "selection/set", plotIds: next });
        };
        return li;
      }),
    );

    const layout = el("select", {}, el("option", { value: "stack", textContent: "Stacked (one above another)" }), el("option", { value: "row", textContent: "Side by side" }));
    layout.value = state.layout.kind;
    layout.onchange = () => store.dispatch({ type: "layout/set", layout: { kind: layout.value as "stack" | "row" } });

    const chips = el(
      "div",
      { className: "chips" },
      ...COMPONENT_NAMES.map((name, k) => {
        const box = el("input", { type: "checkbox", checked: first?.display.components[k] ?? true });
        box.onchange = () => store.dispatch({ type: "plot/setComponent", plotIds: targets, component: k, visible: box.checked });
        const chip = el("label", {}, box, name);
        chip.style.color = COMPONENT_COLORS[k]!;
        return chip;
      }),
    );

    const toggles = DISPLAY_TOGGLES.map(([key, name]) => {
      const box = el("input", { type: "checkbox", checked: first?.display[key] ?? false });
      box.onchange = () => store.dispatch({ type: "plot/setDisplay", plotIds: targets, display: { [key]: box.checked } });
      return el("label", {}, box, name);
    });
    const values = el("input", { type: "checkbox", checked: deps.prefs.showValues });
    values.onchange = () => (deps.prefs.showValues = values.checked);
    toggles.push(el("label", { title: "Show the values of the node or arc under the pointer" }, values, "pointer values"));

    const radial = el("select", {}, ...[0, 2, 3, 4, 5, 6, 8, 9, 12].map((n) => el("option", { value: String(n), textContent: n ? `${n} (${360 / n}°)` : "none" })));
    radial.value = String(first?.display.radialDivisions ?? 12);
    radial.onchange = () => store.dispatch({ type: "plot/setDisplay", plotIds: targets, display: { radialDivisions: Number(radial.value) } });

    const unit = el(
      "select",
      {},
      el("option", { value: "rad", textContent: "radians" }),
      el("option", { value: "deg", textContent: "degrees" }),
      el("option", { value: "pi", textContent: "multiples of π" }),
    );
    unit.value = first?.display.phaseUnit ?? "rad";
    unit.onchange = () => store.dispatch({ type: "plot/setDisplay", plotIds: targets, display: { phaseUnit: unit.value as PhaseUnit } });

    const spin = el("input", { type: "range", min: "-180", max: "180", step: "1", value: String(Math.round(((first?.spin ?? 0) * 180) / Math.PI)) });
    spin.oninput = () => store.dispatch({ type: "plot/setSpin", plotIds: targets, spin: (Number(spin.value) * Math.PI) / 180 });

    const warnings = targets.flatMap((id) => {
      const n = deps.sceneView.views.get(id)?.geometry.inconsistencies.length ?? 0;
      return n ? [`${state.sequences[state.plots[id]!.sequenceId]!.title}: ${n} PMD step(s) do not land on the next TIV (orange dashes)`] : [];
    });

    const scope = state.selection.length ? `${state.selection.length} selected plot(s)` : "all plots";
    dynamic.replaceChildren(
      el("h2", { textContent: `Plots (${state.plotOrder.length})` }),
      list,
      el("h2", { textContent: "Layout" }),
      el("div", { className: "row" }, layout, el("button", { textContent: "Frame all", onclick: deps.onFrameAll })),
      el("h2", { textContent: `Display — ${scope}` }),
      chips,
      el("div", { className: "chips" }, ...toggles),
      el("div", { className: "row" }, "Radial lines", radial),
      el("div", { className: "row" }, "Phase unit", unit),
      el("div", { className: "row" }, "Roll", spin),
      ...warnings.map((w) => el("div", { className: "warn", textContent: w })),
    );
  };

  store.subscribe((state) => render(state));
  render(store.state);
}
