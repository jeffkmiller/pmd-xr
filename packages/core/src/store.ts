/**
 * Holds SceneState and applies commands. Subscribers (the renderer, panels) are told
 * after every change. A network session later wraps dispatch() to relay commands
 * through the server; nothing else needs to change.
 */
import type { Command } from "./commands";
import { reduce } from "./reducer";
import type { SceneState } from "./state";

export type Listener = (state: SceneState, previous: SceneState, command: Command) => void;

export class Store {
  #state: SceneState;
  readonly #listeners = new Set<Listener>();

  constructor(initial: SceneState) {
    this.#state = initial;
  }

  get state(): SceneState {
    return this.#state;
  }

  dispatch(command: Command): void {
    const previous = this.#state;
    const next = reduce(previous, command);
    if (next === previous) return;
    this.#state = next;
    for (const listener of this.#listeners) listener(next, previous, command);
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
}
