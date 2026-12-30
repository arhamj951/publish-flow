import { act, apply, EMPTY, find, type Action, type Event, type Space } from '../src/lib/workflow';

export const NOW = new Date(2026, 0, 10, 12).getTime();
export const TITLE = 'Page', BODY = 'Core hours are 11 to 3.', NOTE = 'A note that is long enough.';

/** Runs actions against a real log, throwing the reason if one is refused. */
export class Bench {
  events: Event[] = [{ at: NOW, by: 'sara', action: { type: 'open' } }];
  space: Space = apply(EMPTY, this.events[0]!);
  id = '';
  do(by: string, action: Action) {
    const r = act(this.space, by, action);
    if (!r.ok) throw new Error(r.reason);
    this.events.push(r.event);
    this.space = apply(this.space, r.event);
    return this;
  }
  why(by: string, action: Action) { const r = act(this.space, by, action); return r.ok ? null : r.reason; }
  get page() { return find(this.space, this.id)!; }
  draft() {
    this.do('sara', { type: 'create' });
    this.id = this.space.pages.at(-1)!.id;
    return this.edit(BODY);
  }
  edit(body: string, everyDays = 30) { return this.do('sara', { type: 'edit', page: this.id, title: TITLE, body, everyDays }); }
  send(reviewers = ['omar', 'lina'], days = 5) { return this.do('sara', { type: 'submit', page: this.id, note: NOTE, reviewers, days }); }
  approve(by: string) { return this.do(by, { type: 'approve', page: this.id }); }
  request(by: string, text = 'Fix the dates') { return this.do(by, { type: 'request', page: this.id, text }); }
  publish() { return this.do('nadia', { type: 'publish', page: this.id }); }
  skip(days: number) { return this.do('sara', { type: 'skip', days }); }
  live() { return this.draft().send(['omar']).approve('omar').publish(); }
}
