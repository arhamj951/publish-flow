import type { Action, Event, Space } from './workflow';

/** What every view needs: the current state, who is acting, and one way to act or to ask why not. */
export interface Desk {
  space: Space;
  events: Event[];
  me: string;
  actAs: (id: string) => void;
  why: (action: Action) => string | null;
  run: (action: Action) => Space | null;
}
