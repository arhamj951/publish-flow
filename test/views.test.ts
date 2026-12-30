import { describe, expect, it } from 'vitest';
import { activity, lastAction } from '../src/lib/activity';
import { columns, movedByLast, neighbour, nextStep, type Column } from '../src/lib/board';
import { DAY } from '../src/lib/dates';
import { firedBetween, outstanding } from '../src/lib/reminders';
import { parseSaved } from '../src/lib/store';
import { act, apply, replay, reviewState, titleOf } from '../src/lib/workflow';
import { seed } from '../src/seed';
import { Bench, NOW } from './helpers';

const start = replay(seed(NOW));
const shape = (space = start) => Object.fromEntries(columns(space).map((c) => [c.id, c.pages.map(titleOf)]));
const later = (days: number) => apply(start, { at: start.now + days * DAY, by: 'sara', action: { type: 'skip', days } });

describe('board', () => {
  it('sorts the example pages into every stage', () => {
    expect(shape()).toEqual({
      draft: ['Holiday calendar', 'Expense policy'], review: ['Booking travel', 'Remote work guide'],
      approved: ['Parental leave'], published: ['On-call rota'], due: ['Security basics'],
    });
    const travel = start.pages.find((p) => titleOf(p) === 'Booking travel')!;
    expect(reviewState(travel, 'omar')).toBe('stale');
  });

  it('moves live pages to review due as time passes', () => {
    expect(shape(later(30))).toMatchObject({ published: [], due: ['Security basics', 'On-call rota'] });
  });

  it('says who acts next', () => {
    const t = new Bench().draft();
    const who = () => nextStep(t.page, t.space.now).who;
    expect(who()).toEqual(['sara']);
    t.send();
    expect(who()).toEqual(['omar', 'lina']);
    t.approve('omar').do('lina', { type: 'comment', page: t.id, text: 'Typo' }).approve('lina');
    expect(who()).toEqual(['sara', 'lina']);
    t.do('sara', { type: 'resolve', page: t.id, thread: t.page.threads[0]!.id });
    expect(who()).toEqual(['nadia']);
    t.publish();
    expect(who()).toEqual([]);
    t.skip(28);
    expect(nextStep(t.page, t.space.now)).toEqual({ who: ['omar', 'lina'], text: 'Check is due in 2 days.' });
  });

  it('moves between cards with the arrow keys, skipping empty columns', () => {
    const col = (...ids: string[]) => ({ id: 'draft', label: '', empty: '', pages: ids.map((id) => ({ id })) }) as unknown as Column;
    const cols = [col('a', 'b', 'c'), col(), col('d')];
    const go = (id: string, key: string) => neighbour(cols, id, key);
    expect([go('a', 'ArrowDown'), go('c', 'ArrowDown'), go('b', 'ArrowUp'), go('a', 'End'), go('c', 'Home')]).toEqual(['b', null, 'a', 'c', 'a']);
    expect([go('c', 'ArrowRight'), go('d', 'ArrowLeft'), go('a', 'ArrowLeft'), go('a', 'x'), go('gone', 'ArrowUp')]).toEqual(['d', 'a', null, null, null]);
  });

  it('points out what the last action moved', () => {
    const t = new Bench().draft().send(['omar']);
    expect(movedByLast(t.events)).toEqual([t.id]);
    expect(movedByLast(t.do('omar', { type: 'comment', page: t.id, text: 'Hi' }).events)).toEqual([]);
    expect(movedByLast(seed(NOW))).toEqual([]);
  });
});

describe('reminders', () => {
  it('lists reviews and checks that are close or late', () => {
    const names = (days: number) => outstanding(later(days)).map((r) => [titleOf(start.pages.find((p) => p.id === r.pageId)!), r.kind, r.to]);
    expect(outstanding(start)).toHaveLength(2);
    expect(names(30)).toEqual([
      ['Security basics', 'check', ['omar', 'lina']], ['Remote work guide', 'review', ['lina']],
      ['Booking travel', 'review', ['omar']], ['On-call rota', 'check', ['omar', 'lina']],
    ]);
  });

  it('fires once a few days ahead and once on the day', () => {
    const t = new Bench().live();
    const days = (from: number, to: number) => firedBetween(t.space, NOW + from * DAY, NOW + to * DAY).map((r) => (r.at - NOW) / DAY);
    expect(days(0, 30)).toEqual([27, 30]);
    expect(days(27, 30)).toEqual([30]);
    expect(days(30, 90)).toEqual([]);
  });

  it('pushes the next check out when a reviewer confirms the page', () => {
    const t = new Bench().live().skip(30);
    expect(outstanding(t.space)).toHaveLength(1);
    t.do('lina', { type: 'confirm', page: t.id });
    expect(outstanding(t.space)).toEqual([]);
    expect(t.why('omar', { type: 'confirm', page: t.id })).toMatch(/already checked/);
  });
});

describe('activity', () => {
  it('spells out what an edit did to approvals and to the live page', () => {
    const t = new Bench().live().edit('Second').send(['omar']).approve('omar').edit('Third').edit('Second');
    const texts = activity(t.events).map((e) => `${e.who} ${e.text}`);
    expect(texts).toContain('Sara saved version 1. Checks are now every 30 days');
    expect(texts).toContain('Sara saved version 2. Version 1 stays live');
    expect(texts.slice(-2)).toEqual([
      'Sara saved version 3. Approval from Omar is now out of date',
      'Sara went back to the wording of version 2. Approval from Omar counts again',
    ]);
  });

  it('includes the reminders that went out, on the day they did', () => {
    const t = new Bench().live().skip(30);
    const log = activity(t.events);
    expect(log.slice(-3).map((e) => [(e.at - NOW) / DAY, `${e.who} ${e.text}`])).toEqual([
      [27, 'Reminder sent to Omar and Lina: accuracy check due in 3 days'],
      [30, 'Reminder sent to Omar and Lina: accuracy check due today'],
      [30, 'Clock moved ahead 30 days'],
    ]);
    expect(lastAction(t.events, log)).toBe('Clock moved ahead 30 days. 2 reminders went out.');
    t.skip(7);
    expect(lastAction(t.events, activity(t.events))).toBe('Clock moved ahead 7 days. No reminders were due.');
  });

  it('has an entry for every action', () => {
    const t = new Bench().draft().send(['omar']).request('omar');
    expect(activity(t.events).filter((e) => !e.reminder)).toHaveLength(t.events.length - 1);
    expect(lastAction(t.events, activity(t.events))).toBe('Omar asked for changes to version 1: "Fix the dates"');
  });
});

describe('saved data', () => {
  it('comes back as it was', () => {
    const { events } = new Bench().draft().send();
    expect(parseSaved(JSON.stringify({ events, viewer: 'lina' }), NOW)).toEqual({ events, viewer: 'lina' });
  });

  const wrong = [{ at: NOW, by: 'sara', action: { type: 'open' } }, { at: NOW, by: 'sara', action: { type: 'skip', days: '7' } }];
  it.each([
    ['nothing', null], ['broken JSON', '{'], ['the old format', JSON.stringify({ docs: [{ id: 'x' }], now: 1, viewer: 'sara' })],
    ['a wrong field type', JSON.stringify({ events: wrong })], ['an unknown action', JSON.stringify({ events: [{ at: 1, by: 'sara', action: { type: 'toString' } }] })],
    ['an empty log', JSON.stringify({ events: [] })], ['a null event', JSON.stringify({ events: [null] })],
    ['a rule broken by hand', JSON.stringify({ events: [...seed(NOW), { at: NOW * 2, by: 'sara', action: { type: 'publish', page: 'e0' } }] })],
  ])('falls back to the examples for %s', (_, raw) => {
    expect(parseSaved(raw, NOW)).toEqual({ events: seed(NOW), viewer: 'sara' });
  });

  it('new work on top of the examples replays', () => {
    const r = act(start, 'lina', { type: 'approve', page: start.pages.find((p) => titleOf(p) === 'Remote work guide')!.id });
    expect(r.ok && shape(replay([...seed(NOW), r.event])).approved).toEqual(['Parental leave', 'Remote work guide']);
  });
});
