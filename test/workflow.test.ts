import { describe, expect, it } from 'vitest';
import { DAY } from '../src/lib/dates';
import { nextCheckAt, replay, reviewersOf, reviewState, statusOf, undo, type Action } from '../src/lib/workflow';
import { seed } from '../src/seed';
import { Bench, BODY, NOTE, NOW, TITLE } from './helpers';

const b = () => new Bench().draft();

describe('the main path', () => {
  it('goes from draft to approved by everyone to published, with a check booked', () => {
    const t = b();
    expect(statusOf(t.page)).toBe('draft');
    expect(t.page.version).toBe(1);
    expect(statusOf(t.send().approve('omar').page)).toBe('in_review');
    expect(statusOf(t.approve('lina').page)).toBe('approved');
    expect(statusOf(t.publish().page)).toBe('published');
    expect(t.page.live).toEqual({ version: 1, publishedAt: NOW, checkedAt: NOW });
    expect(nextCheckAt(t.page)).toBe(NOW + 30 * DAY);
  });

  it('keeps the live version up while a new one is written', () => {
    const t = b().send(['omar']).approve('omar').publish().edit('New text');
    expect(statusOf(t.page)).toBe('draft');
    expect(t.page).toMatchObject({ version: 2, live: { version: 1 } });
  });
});

describe('approvals belong to the wording', () => {
  it('go out of date when the text changes, which blocks publishing', () => {
    const t = b().send().approve('omar').approve('lina').edit('Different');
    expect(reviewState(t.page, 'omar')).toBe('stale');
    expect(statusOf(t.page)).toBe('in_review');
    expect(t.why('nadia', { type: 'publish', page: t.id })).toBe('Waiting for Omar and Lina to approve version 2.');
    expect(t.page.versions[t.page.reviews.omar!.version - 1]!.body).toBe(BODY);
    expect(statusOf(t.approve('omar').approve('lina').page)).toBe('approved');
  });

  it('count again when the exact wording comes back', () => {
    const t = b().send().approve('omar').edit('Different').edit(BODY);
    expect(t.page.version).toBe(1);
    expect(t.page.versions).toHaveLength(2);
    expect(reviewState(t.page, 'omar')).toBe('approved');
  });

  it('survive a change to the check interval, which is a setting', () => {
    const t = b().send().approve('omar').edit(BODY, 90);
    expect(t.page).toMatchObject({ version: 1, everyDays: 90 });
    expect(reviewState(t.page, 'omar')).toBe('approved');
  });

  it('closes the review when an edit goes back to what is live', () => {
    const t = new Bench().live().edit('Different').send(['omar']).edit(BODY);
    expect(statusOf(t.page)).toBe('published');
  });
});

describe('a live page', () => {
  it('lists only the reviewers who approved what is live', () => {
    const t = new Bench().live().edit('Second').send(['lina']).approve('lina').publish();
    expect(reviewersOf(t.page)).toEqual(['lina']);
    expect(reviewersOf(t.edit('Third').page)).toEqual(['omar', 'lina']);
  });
});

describe('asking for changes', () => {
  it('sends the page back until the author acts, and keeps the reviewer on it', () => {
    const t = b().send().approve('omar').request('lina');
    expect(statusOf(t.page)).toBe('changes_requested');
    expect(t.why('omar', { type: 'approve', page: t.id })).toMatch(/Lina asked for changes/);
    const again = (reviewers: string[]): Action => ({ type: 'submit', page: t.id, note: NOTE, reviewers, days: 3 });
    expect(t.why('sara', again(['omar', 'lina']))).toMatch(/Nothing has changed since Lina/);
    t.edit('Fixed');
    expect(t.why('sara', again(['omar']))).toMatch(/Lina has to see the new version/);
    t.send();
    expect(reviewState(t.page, 'omar')).toBe('stale');
    expect(reviewState(t.page, 'lina')).toBe('waiting');
  });

  it('can be answered without an edit by resolving the comment, and other approvals still count', () => {
    const t = b().send().approve('omar').request('lina');
    t.do('sara', { type: 'resolve', page: t.id, thread: t.page.threads[0]!.id }).send();
    expect(reviewState(t.page, 'omar')).toBe('approved');
    expect(statusOf(t.approve('lina').page)).toBe('approved');
  });

  it('lets a reviewer change their mind after approving', () => {
    expect(statusOf(b().send(['omar']).approve('omar').request('omar').page)).toBe('changes_requested');
  });
});

describe('comments', () => {
  it('block publishing until resolved, and only by the right people', () => {
    const t = b().send(['omar']).do('omar', { type: 'comment', page: 'e1', text: ' Which time zone? ' }).approve('omar');
    const thread = t.page.threads[0]!.id;
    const on = (type: 'resolve' | 'reopen'): Action => ({ type, page: t.id, thread });
    expect(t.page.threads[0]!.text).toBe('Which time zone?');
    expect(t.why('nadia', { type: 'publish', page: t.id })).toBe('One comment is still open. Resolve it first.');
    expect(t.why('nadia', on('resolve'))).toBe('Only Omar or Sara can resolve this comment.');
    t.do('sara', { type: 'reply', page: t.id, thread, text: 'Yours.' }).do('omar', on('resolve'));
    expect(t.page.threads[0]).toMatchObject({ resolvedBy: 'omar', replies: [{ by: 'sara', text: 'Yours.' }] });
    expect(t.why('lina', { type: 'reply', page: t.id, thread, text: 'Late' })).toMatch(/Reopen/);
    expect(t.do('sara', on('reopen')).page.threads[0]!.resolvedBy).toBeUndefined();
    expect(statusOf(t.do('sara', on('resolve')).publish().page)).toBe('published');
  });
});

describe('who can do what', () => {
  const inReview = () => b().send(['omar']);
  const submit = (over: object = {}): Action => ({ type: 'submit', page: 'e1', note: NOTE, reviewers: ['omar'], days: 5, ...over });
  const edit: Action = { type: 'edit', page: 'e1', title: TITLE, body: 'y', everyDays: 30 };
  it.each<[string, () => Bench, string, Action, RegExp]>([
    ['a reviewer edits', b, 'omar', edit, /Only Sara, who wrote this page/],
    ['a publisher edits', b, 'nadia', edit, /Only Sara/],
    ['a reviewer starts a page', b, 'omar', { type: 'create' }, /Only an author can start/],
    ['a reviewer sends for review', b, 'omar', submit(), /Only Sara/],
    ['the author reviews their own page', b, 'sara', submit({ reviewers: ['sara'] }), /cannot review their own/],
    ['a publisher is asked to review', b, 'sara', submit({ reviewers: ['nadia'] }), /Only reviewers/],
    ['nobody is asked', b, 'sara', submit({ reviewers: [] }), /at least one/],
    ['the note is too short', b, 'sara', submit({ note: 'short' }), /20 characters/],
    ['the due date is out of range', b, 'sara', submit({ days: 31 }), /between 1 and 30/],
    ['a page is sent twice', inReview, 'sara', submit(), /already with its reviewers/],
    ['the author approves', inReview, 'sara', { type: 'approve', page: 'e1' }, /Only reviewers can approve a page. Sara is the author/],
    ['someone not asked approves', inReview, 'lina', { type: 'approve', page: 'e1' }, /wasn't asked/],
    ['a draft is approved', b, 'omar', { type: 'approve', page: 'e1' }, /hasn't been sent/],
    ['changes without a reason', inReview, 'omar', { type: 'request', page: 'e1', text: ' ' }, /what needs to change/],
    ['approving twice', () => inReview().approve('omar'), 'omar', { type: 'approve', page: 'e1' }, /already approved/],
    ['the author publishes', () => inReview().approve('omar'), 'sara', { type: 'publish', page: 'e1' }, /Only the publisher, Nadia/],
    ['publishing without review', b, 'nadia', { type: 'publish', page: 'e1' }, /hasn't been reviewed/],
    ['the author confirms accuracy', () => new Bench().live(), 'sara', { type: 'confirm', page: 'e1' }, /Only a reviewer/],
    ['checking a page that is not live', b, 'omar', { type: 'confirm', page: 'e1' }, /isn't live/],
    ['a stranger acts', b, 'eve', { type: 'comment', page: 'e1', text: 'hi' }, /goes by that name/],
    ['a missing page', b, 'sara', { type: 'publish', page: 'nope' }, /no longer exists/],
  ])('refuses when: %s', (_, make, by, action, reason) => {
    const t = make();
    const before = t.space;
    expect(t.why(by, action)).toMatch(reason);
    expect(t.space).toBe(before);
  });
});

describe('the log', () => {
  it('rebuilds the same state from its events', () => {
    const t = b().send().approve('omar').edit('Different').skip(7);
    expect(replay(JSON.parse(JSON.stringify(t.events)))).toEqual(t.space);
  });

  it('undoes one action at a time, back to the opening state', () => {
    const t = b().send();
    let events = undo(t.events)!;
    expect(statusOf(replay(events).pages[0]!)).toBe('draft');
    events = undo(undo(events)!)!;
    expect(replay(events).pages).toEqual([]);
    expect(undo(events)).toBeNull();
    expect(replay(undo(new Bench().skip(30).events)!).now).toBe(NOW);
  });

  it('refuses a log that breaks a rule or runs backwards', () => {
    const t = b();
    expect(() => replay([...t.events, { at: NOW, by: 'nadia', action: { type: 'publish', page: t.id } }])).toThrow(/reviewed/);
    expect(() => replay([...t.events, { at: NOW - 1, by: 'sara', action: { type: 'create' } }])).toThrow(/order/);
  });

  it('cannot undo into the example history', () => {
    expect(undo(seed(NOW))).toBeNull();
  });
});
