/**
 * The publishing workflow as pure functions: (doc, action) -> new doc, or an error saying why not.
 * No UI and no clock inside, so every rule is easy to test.
 */
export type Status = 'draft' | 'in_review' | 'changes_requested' | 'approved' | 'published';
export type Decision = 'pending' | 'approved' | 'changes';

export interface Person { id: string; name: string; role: 'author' | 'reviewer' }
export interface Review { reviewerId: string; decision: Decision; comment?: string; at?: number }
export interface Event { at: number; by: string; text: string }

export interface Doc {
  id: string;
  title: string;
  summary: string;
  body: string;
  authorId: string;
  /** Goes up on every edit. Approvals belong to the version they were given on. */
  version: number;
  status: Status;
  reviews: Review[];
  reviewDueAt?: number;
  /** The version readers see. Edits after publishing make a new draft without unpublishing. */
  liveVersion?: number;
  publishedAt?: number;
  /** How often a published page must be re-checked. */
  reviewEveryDays: number;
  nextScheduledReviewAt?: number;
  history: Event[];
}

export const DAY = 86_400_000;
export type Result = { ok: true; doc: Doc } | { ok: false; error: string };
const ok = (doc: Doc): Result => ({ ok: true, doc });
const no = (error: string): Result => ({ ok: false, error });
const log = (doc: Doc, at: number, by: string, text: string): Doc => ({ ...doc, history: [...doc.history, { at, by, text }] });

export function edit(doc: Doc, patch: Partial<Pick<Doc, 'title' | 'summary' | 'body' | 'reviewEveryDays'>>, by: string, now: number): Result {
  if (by !== doc.authorId) return no('Only the author can edit this page.');
  const changed = (Object.keys(patch) as (keyof typeof patch)[]).some((k) => patch[k] !== doc[k]);
  if (!changed) return ok(doc);
  let next: Doc = { ...doc, ...patch, version: doc.version + 1 };
  if (doc.status === 'approved' || doc.status === 'in_review') {
    next = { ...next, status: 'in_review', reviews: doc.reviews.map((r) => ({ reviewerId: r.reviewerId, decision: 'pending' })) };
    if (doc.reviews.some((r) => r.decision !== 'pending')) next = log(next, now, by, `Edited during review, so approvals were reset for version ${next.version}`);
  } else if (doc.status === 'published') {
    next = { ...next, status: 'draft', reviews: [] };
    next = log(next, now, by, `Started version ${next.version}. Version ${doc.liveVersion} stays live until this one is approved`);
  }
  return ok(next);
}

export function submit(doc: Doc, reviewerIds: string[], dueInDays: number, by: string, now: number): Result {
  if (by !== doc.authorId) return no('Only the author can send this page for review.');
  if (!['draft', 'changes_requested'].includes(doc.status)) return no('This page is already in review.');
  if (!doc.title.trim()) return no('Add a title first.');
  if (doc.summary.trim().length < 20) return no('Write a summary of at least 20 characters so reviewers know what changed.');
  const unique = [...new Set(reviewerIds)].filter((id) => id !== doc.authorId);
  if (!unique.length) return no('Choose at least one reviewer. Authors cannot review their own page.');
  if (dueInDays < 1 || dueInDays > 30) return no('Pick a due date between 1 and 30 days away.');
  const next: Doc = { ...doc, status: 'in_review', reviews: unique.map((reviewerId) => ({ reviewerId, decision: 'pending' })), reviewDueAt: now + dueInDays * DAY };
  return ok(log(next, now, by, `Sent version ${doc.version} for review`));
}

export function decide(doc: Doc, reviewerId: string, decision: Exclude<Decision, 'pending'>, comment: string, now: number): Result {
  if (doc.status !== 'in_review') return no('This page is not waiting for review.');
  const mine = doc.reviews.find((r) => r.reviewerId === reviewerId);
  if (!mine) return no("You aren't a reviewer on this page.");
  if (mine.decision !== 'pending') return no("You've already reviewed this version.");
  if (decision === 'changes' && comment.trim().length < 5) return no('Say what needs to change.');
  const reviews = doc.reviews.map((r) => (r.reviewerId === reviewerId ? { ...r, decision, comment: comment.trim() || undefined, at: now } : r));
  const status: Status = reviews.some((r) => r.decision === 'changes') ? 'changes_requested' : reviews.every((r) => r.decision === 'approved') ? 'approved' : 'in_review';
  const text = decision === 'approved' ? `Approved version ${doc.version}` : `Asked for changes: "${comment.trim()}"`;
  return ok(log({ ...doc, reviews, status }, now, reviewerId, text));
}

export function publish(doc: Doc, by: string, now: number): Result {
  if (by !== doc.authorId) return no('Only the author can publish.');
  if (doc.status !== 'approved') return no('Every reviewer has to approve this version first.');
  const next: Doc = {
    ...doc, status: 'published', liveVersion: doc.version, publishedAt: now, reviewDueAt: undefined,
    nextScheduledReviewAt: now + doc.reviewEveryDays * DAY,
  };
  return ok(log(next, now, by, `Published version ${doc.version}. Next scheduled review in ${doc.reviewEveryDays} days`));
}

/** A reviewer confirms a live page is still accurate, which pushes the next scheduled review out. */
export function confirmStillAccurate(doc: Doc, by: string, people: Person[], now: number): Result {
  if (doc.status !== 'published') return no('Only published pages have scheduled reviews.');
  if (!people.some((p) => p.id === by && p.role === 'reviewer')) return no('Only a reviewer can confirm a page is still accurate.');
  const next = { ...doc, nextScheduledReviewAt: now + doc.reviewEveryDays * DAY };
  return ok(log(next, now, by, `Confirmed version ${doc.liveVersion} is still accurate`));
}

export interface Reminder { docId: string; to: string[]; kind: 'review_overdue' | 'review_due_soon' | 'scheduled_overdue' | 'scheduled_due_soon'; dueAt: number }

/** Who needs nudging, and about what. Reviews waiting on someone, and live pages coming up for their scheduled check. */
export function reminders(docs: Doc[], people: Person[], now: number, soonDays = 3): Reminder[] {
  const reviewers = people.filter((p) => p.role === 'reviewer').map((p) => p.id);
  const out: Reminder[] = [];
  for (const d of docs) {
    if (d.status === 'in_review' && d.reviewDueAt) {
      const waiting = d.reviews.filter((r) => r.decision === 'pending').map((r) => r.reviewerId);
      if (waiting.length && d.reviewDueAt - now <= soonDays * DAY) out.push({ docId: d.id, to: waiting, kind: d.reviewDueAt < now ? 'review_overdue' : 'review_due_soon', dueAt: d.reviewDueAt });
    }
    if (d.liveVersion && d.nextScheduledReviewAt && d.nextScheduledReviewAt - now <= soonDays * DAY) {
      out.push({ docId: d.id, to: reviewers, kind: d.nextScheduledReviewAt < now ? 'scheduled_overdue' : 'scheduled_due_soon', dueAt: d.nextScheduledReviewAt });
    }
  }
  return out.sort((a, b) => a.dueAt - b.dueAt);
}
