/**
 * Every change to SceneState is expressed as a Command. Inputs (mouse, controllers,
 * hands, panels, remote users) only ever produce commands; they never mutate state.
 * Commands are plain JSON so they can be sent over the network unchanged.
 */
import type { SequenceFile } from "./sequence";
import type { LayoutConfig, PlotDisplay, PlotId, Transform } from "./state";

export type Command =
  | { type: "sequence/add"; sequence: SequenceFile }
  | { type: "plot/add"; plotId: PlotId; sequenceId: string; display?: Partial<PlotDisplay> }
  | { type: "plot/remove"; plotIds: PlotId[] }
  | { type: "plot/setDisplay"; plotIds: PlotId[]; display: Partial<PlotDisplay> }
  | { type: "plot/setComponent"; plotIds: PlotId[]; component: number; visible: boolean }
  | { type: "plot/setSpin"; plotIds: PlotId[]; spin: number }
  | { type: "plot/setPlacement"; plotId: PlotId; placement: Transform | null }
  | { type: "plot/move"; plotId: PlotId; toIndex: number }
  | { type: "selection/set"; plotIds: PlotId[] }
  | { type: "layout/set"; layout: Partial<LayoutConfig> }
  | { type: "workspace/setTransform"; transform: Transform };

export type CommandType = Command["type"];
