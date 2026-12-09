import { describe, expect, it } from 'vitest';
import { DAY, confirmStillAccurate, decide, edit, publish, reminders, submit, type Doc, type Result } from '../src/lib/workflow';
import { PEOPLE, seed } from '../src/seed';

const NOW = Date.UTC(2026, 0, 10);
const must = (r: Result) => { if (!r.ok) throw new Error(r.error); return r.doc; };
const fresh = (): Doc => ({ id: 'd', title: 'Page', summary: 'A summary that is long enough.', body: 'x', authorId: 'sara', version: 1, status: 'draft', reviews: [], reviewEveryDays: 30, history: [] });

describe('happy path', () => {
  it('draft -> review -> approved by everyone -> published with a scheduled review', () => {
    let d = must(submit(fresh(), ['omar', 'lina'], 5, 'sara', NOW));
    expect(d.status).toBe('in_review');
    d = must(decide(d, 'omar', 'approved', '', NOW));
    expect(d.status).toBe('in_review');
    d = must(decide(d, 'lina', 'approved', '', NOW));
    expect(d.status).toBe('approved');
    d = must(publish(d, 'sara', NOW));
    expect(d).toMatchObject({ status: 'published', liveVersion: 1, nextScheduledReviewAt: NOW + 30 * DAY });
  });
});

describe('rules', () => {
  it('editing during review resets approvals, so what goes live is what was approved', () => {
    let d = must(submit(fresh(), ['omar', 'lina'], 5, 'sara', NOW));
    d = must(decide(d, 'omar', 'approved', '', NOW));
    d = must(edit(d, { body: 'changed' }, 'sara', NOW));
    expect(d.version).toBe(2);
    expect(d.reviews.every((r) => r.decision === 'pending')).toBe(true);
    expect(d.history.at(-1)!.text).toMatch(/approvals were reset/);
  });

  it('editing a published page starts a new draft and keeps the old version live', () => {
    let d = must(publish(must(decide(must(submit(fresh(), ['omar'], 5, 'sara', NOW)), 'omar', 'approved', '', NOW)), 'sara', NOW));
    d = must(edit(d, { title: 'New title' }, 'sara', NOW));
    expect(d).toMatchObject({ status: 'draft', version: 2, liveVersion: 1 });
  });

  it('one request for changes sends the page back to the author', () => {
    let d = must(submit(fresh(), ['omar', 'lina'], 5, 'sara', NOW));
    d = must(decide(d, 'omar', 'changes', 'Fix the dates', NOW));
    expect(d.status).toBe('changes_requested');
    expect(decide(d, 'lina', 'approved', '', NOW).ok).toBe(false);
    d = must(submit(must(edit(d, { body: 'fixed' }, 'sara', NOW)), ['omar', 'lina'], 5, 'sara', NOW));
    expect(d.reviews.every((r) => r.decision === 'pending')).toBe(true);
  });

  it.each([
    ['author reviews own page', () => submit(fresh(), ['sara'], 5, 'sara', NOW), /cannot review their own/],
    ['reviewer edits', () => edit(fresh(), { body: 'y' }, 'omar', NOW), /Only the author/],
    ['short summary', () => submit({ ...fresh(), summary: 'short' }, ['omar'], 5, 'sara', NOW), /summary/],
    ['publish without approval', () => publish(fresh(), 'sara', NOW), /approve/],
    ['changes without a reason', () => decide(must(submit(fresh(), ['omar'], 5, 'sara', NOW)), 'omar', 'changes', '', NOW), /what needs to change/],
    ['stranger reviews', () => decide(must(submit(fresh(), ['omar'], 5, 'sara', NOW)), 'lina', 'approved', '', NOW), /aren't a reviewer/],
    ['reviewing twice', () => decide(must(decide(must(submit(fresh(), ['omar', 'lina'], 5, 'sara', NOW)), 'omar', 'approved', '', NOW)), 'omar', 'approved', '', NOW), /already reviewed/],
  ])('refuses: %s', (_, run, msg) => {
    const r = run();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(msg);
  });
});

describe('reminders', () => {
  it('nudges pending reviewers and flags live pages due for their check', () => {
    const docs = seed(NOW);
    expect(reminders(docs, PEOPLE, NOW).map((r) => [r.docId, r.kind, r.to])).toEqual([['remote', 'review_due_soon', ['lina']]]);
    const later = reminders(docs, PEOPLE, NOW + 7 * DAY).map((r) => [r.docId, r.kind]);
    expect(later).toEqual([['remote', 'review_overdue'], ['security', 'scheduled_overdue']]);
  });

  it('confirming a page is still accurate pushes the next check out', () => {
    const sec = seed(NOW).find((d) => d.id === 'security')!;
    const d = must(confirmStillAccurate(sec, 'omar', PEOPLE, NOW));
    expect(d.nextScheduledReviewAt).toBe(NOW + 90 * DAY);
    expect(confirmStillAccurate(sec, 'sara', PEOPLE, NOW).ok).toBe(false);
  });
});
