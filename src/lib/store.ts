import { seed } from '../seed';
import { person } from './people';
import { replay, type Action, type Event } from './workflow';

/** v1 held whole pages rather than events. It is left alone and ignored. */
export const STORE = 'publish-flow:v2';
export interface Saved { events: Event[]; viewer: string }

const page = { page: 'string' }, text = { text: 'string' }, thread = { thread: 'string' };
const FIELDS: Record<Action['type'], Record<string, string>> = {
  open: {}, create: {}, skip: { days: 'number' },
  edit: { ...page, title: 'string', body: 'string', everyDays: 'number' },
  submit: { ...page, note: 'string', reviewers: 'strings', days: 'number' },
  approve: page, publish: page, confirm: page,
  request: { ...page, ...text }, comment: { ...page, ...text },
  reply: { ...page, ...thread, ...text }, resolve: { ...page, ...thread }, reopen: { ...page, ...thread },
};
const isA = (v: unknown, kind: string) => (kind === 'strings' ? Array.isArray(v) && v.every((x) => typeof x === 'string') : typeof v === kind);

function isEvent(e: any): e is Event {
  const type = e?.action?.type;
  return Number.isFinite(e?.at) && typeof e.by === 'string' && typeof type === 'string' && Object.hasOwn(FIELDS, type)
    && Object.entries(FIELDS[type as Action['type']]).every(([k, kind]) => isA(e.action[k], kind));
}

/** Anything that doesn't replay cleanly is dropped in favour of the example pages. */
export function parseSaved(raw: string | null, now: number): Saved {
  try {
    const s = JSON.parse(raw ?? 'null');
    if (Array.isArray(s?.events) && s.events.every(isEvent) && replay(s.events).open) return { events: s.events, viewer: person(s.viewer) ? s.viewer : 'sara' };
  } catch { /* start fresh */ }
  return { events: seed(now), viewer: 'sara' };
}
