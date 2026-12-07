/**
 * Pure state transition: (state, command) -> new state. Never mutates its input.
 * Commands naming unknown plots/sequences are ignored for those ids, so commands
 * arriving late from another user cannot corrupt state.
 */
import type { Command } from "./commands";
import { COMPONENT_COUNT } from "./sequence";
import { DEFAULT_DISPLAY, type PlotId, type PlotState, type SceneState } from "./state";

function mapPlots(state: SceneState, ids: PlotId[], fn: (p: PlotState) => PlotState): SceneState {
  const plots = { ...state.plots };
  let changed = false;
  for (const id of ids) {
    const p = plots[id];
    if (p) {
      plots[id] = fn(p);
      changed = true;
    }
  }
  return changed ? { ...state, plots } : state;
}

export function reduce(state: SceneState, cmd: Command): SceneState {
  switch (cmd.type) {
    case "sequence/add":
      return { ...state, sequences: { ...state.sequences, [cmd.sequence.id]: cmd.sequence } };

    case "plot/add": {
      if (state.plots[cmd.plotId] || !state.sequences[cmd.sequenceId]) return state;
      const plot: PlotState = {
        id: cmd.plotId,
        sequenceId: cmd.sequenceId,
        display: { ...DEFAULT_DISPLAY, components: [...DEFAULT_DISPLAY.components], ...cmd.display },
        spin: 0,
        placement: null,
      };
      return {
        ...state,
        plots: { ...state.plots, [cmd.plotId]: plot },
        plotOrder: [...state.plotOrder, cmd.plotId],
      };
    }

    case "plot/remove": {
      const remove = new Set(cmd.plotIds);
      const plots = Object.fromEntries(Object.entries(state.plots).filter(([id]) => !remove.has(id)));
      const plotOrder = state.plotOrder.filter((id) => !remove.has(id));
      const selection = state.selection.filter((id) => !remove.has(id));
      // Drop sequences no longer shown by any plot.
      const used = new Set(Object.values(plots).map((p) => p.sequenceId));
      const sequences = Object.fromEntries(Object.entries(state.sequences).filter(([id]) => used.has(id)));
      return { ...state, plots, plotOrder, selection, sequences };
    }

    case "plot/setDisplay":
      return mapPlots(state, cmd.plotIds, (p) => ({ ...p, display: { ...p.display, ...cmd.display } }));

    case "plot/setComponent":
      if (cmd.component < 0 || cmd.component >= COMPONENT_COUNT) return state;
      return mapPlots(state, cmd.plotIds, (p) => {
        const components = [...p.display.components];
        components[cmd.component] = cmd.visible;
        return { ...p, display: { ...p.display, components } };
      });

    case "plot/setSpin":
      return mapPlots(state, cmd.plotIds, (p) => ({ ...p, spin: cmd.spin }));

    case "plot/setPlacement":
      return mapPlots(state, [cmd.plotId], (p) => ({ ...p, placement: cmd.placement }));

    case "plot/move": {
      const from = state.plotOrder.indexOf(cmd.plotId);
      if (from < 0) return state;
      const order = state.plotOrder.filter((id) => id !== cmd.plotId);
      const to = Math.max(0, Math.min(order.length, cmd.toIndex));
      order.splice(to, 0, cmd.plotId);
      return { ...state, plotOrder: order };
    }

    case "selection/set":
      return { ...state, selection: cmd.plotIds.filter((id) => id in state.plots) };

    case "layout/set":
      return { ...state, layout: { ...state.layout, ...cmd.layout } };

    case "workspace/setTransform":
      return { ...state, workspace: cmd.transform };
  }
}
