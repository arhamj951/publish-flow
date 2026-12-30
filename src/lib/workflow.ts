/**
 * The publishing workflow as an event log.
 * check(space, who, action) says why an action isn't allowed, or null if it is.
 * apply(space, event) is the reducer, and replay(events) rebuilds everything from scratch.
 * The current date comes from the log too, so nothing here reads a clock.
 */
import { DAY } from './dates';
import { idsWithRole, listNames, nameOf, person } from './people';

export const EVERY = [30, 90, 180, 365];
export const MIN_NOTE = 20;

export interface Text { title: string; body: string }
export interface Message { by: string; at: number; text: string }
export interface Thread extends Message { id: string; version: number; blocking: boolean; replies: Message[]; resolvedBy?: string }
export interface Review { decision: 'approved' | 'changes'; version: number; at: number }
export interface Round { reviewers: string[]; dueAt: number; changes?: { by: string; version: number; threadId: string } }
export interface Page {
  id: string;
  authorId: string;
  /** Each distinct wording is one version. `version` is 1-based, and typing an old wording back in returns to its number. */
  versions: Text[];
  version: number;
  note: string;
  round?: Round;
  /** Each reviewer's latest decision, tied to the version they were looking at. */
  reviews: Record<string, Review>;
  live?: { version: number; publishedAt: number; checkedAt: number };
  everyDays: number;
  threads: Thread[];
}
export interface Space { now: number; count: number; open: boolean; pages: Page[] }

export type Action =
  | { type: 'open' }
  | { type: 'skip'; days: number }
  | { type: 'create' }
  | { type: 'edit'; page: string; title: string; body: string; everyDays: number }
  | { type: 'submit'; page: string; note: string; reviewers: string[]; days: number }
  | { type: 'approve'; page: string }
  | { type: 'request'; page: string; text: string }
  | { type: 'comment'; page: string; text: string }
  | { type: 'reply'; page: string; thread: string; text: string }
  | { type: 'resolve'; page: string; thread: string }
  | { type: 'reopen'; page: string; thread: string }
  | { type: 'publish'; page: string }
  | { type: 'confirm'; page: string };
export interface Event { at: number; by: string; action: Action }
export type Status = 'draft' | 'in_review' | 'changes_requested' | 'approved' | 'published';
export type ReviewState = 'waiting' | 'approved' | 'stale' | 'changes';

export const EMPTY: Space = { now: 0, count: 0, open: false, pages: [] };
export const find = (space: Space, id: string) => space.pages.find((p) => p.id === id);
export const textOf = (page: Page, version = page.version): Text => page.versions[version - 1]!;
export const titleOf = (page: Page) => textOf(page).title;
const isBlank = (page: Page) => page.versions.length === 1 && !textOf(page).body.trim();
export const openThreads = (page: Page) => page.threads.filter((t) => !t.resolvedBy);
export const nextCheckAt = (page: Page) => (page.live ? page.live.checkedAt + page.everyDays * DAY : undefined);

export function reviewState(page: Page, reviewer: string): ReviewState {
  const r = page.reviews[reviewer];
  if (page.round?.changes?.by === reviewer) return 'changes';
  if (r?.decision !== 'approved') return 'waiting';
  return r.version === page.version ? 'approved' : 'stale';
}
/** Who this version is up to. A live page lists only the people who approved what is live. */
export const reviewersOf = (page: Page) => page.round?.reviewers
  ?? Object.keys(page.reviews).filter((id) => page.live?.version !== page.version || page.reviews[id]!.version === page.version);
export const waitingReviewers = (page: Page) => (page.round && !page.round.changes ? page.round.reviewers.filter((id) => reviewState(page, id) !== 'approved') : []);

export function statusOf(page: Page): Status {
  if (!page.round) return page.live?.version === page.version ? 'published' : 'draft';
  if (page.round.changes) return 'changes_requested';
  return waitingReviewers(page).length ? 'in_review' : 'approved';
}

/** Why someone can't review this page right now. Shared by approving and asking for changes. */
function whyNotReview(page: Page, by: string, verb: string): string | null {
  if (person(by)?.role !== 'reviewer') return `Only reviewers can ${verb}. ${nameOf(by)} is the ${person(by)?.role}.`;
  if (!page.round) return page.live?.version === page.version ? 'This version is already live.' : "This page hasn't been sent for review yet.";
  if (page.round.changes) return `${nameOf(page.round.changes.by)} asked for changes, so the page is back with ${nameOf(page.authorId)}.`;
  if (!page.round.reviewers.includes(by)) return `${nameOf(by)} wasn't asked to review this page.`;
  return null;
}

export function check(space: Space, by: string, action: Action): string | null {
  if (action.type === 'open') return space.open ? 'The demo is already open.' : null;
  const who = person(by);
  if (!who) return 'Nobody here goes by that name.';
  if (action.type === 'skip') return Number.isInteger(action.days) && action.days > 0 && action.days <= 365 ? null : 'Jump ahead between 1 and 365 days.';
  if (action.type === 'create') return who.role === 'author' ? null : `Only an author can start a page. ${who.name} is a ${who.role}.`;

  const page = find(space, action.page);
  if (!page) return 'This page no longer exists.';
  const author = nameOf(page.authorId);
  const status = statusOf(page);

  switch (action.type) {
    case 'edit': {
      if (by !== page.authorId) return `Only ${author}, who wrote this page, can edit it.`;
      if (!action.title.trim()) return 'Give the page a title.';
      if (!EVERY.includes(action.everyDays)) return 'Pick one of the listed check intervals.';
      const now = textOf(page);
      return now.title === action.title && now.body === action.body && page.everyDays === action.everyDays ? 'No changes to save.' : null;
    }
    case 'submit': {
      if (by !== page.authorId) return `Only ${author}, who wrote this page, can send it for review.`;
      if (status === 'published') return 'This version is already live. Edit the page to start a new one.';
      if (status === 'in_review' || status === 'approved') return 'This page is already with its reviewers.';
      if (!textOf(page).body.trim()) return 'The page is empty. Write something first.';
      const asked = page.round?.changes;
      if (asked && asked.version === page.version && page.threads.some((t) => t.id === asked.threadId && !t.resolvedBy)) return `Nothing has changed since ${nameOf(asked.by)} asked for changes. Edit the page, or reply and resolve the comment.`;
      if (action.note.trim().length < MIN_NOTE) return `Write at least ${MIN_NOTE} characters so reviewers know what to look at.`;
      if (action.reviewers.includes(page.authorId)) return 'Authors cannot review their own page.';
      if (!action.reviewers.length) return 'Choose at least one reviewer.';
      if (action.reviewers.some((id) => person(id)?.role !== 'reviewer')) return 'Only reviewers can be asked to review.';
      if (asked && !action.reviewers.includes(asked.by)) return `${nameOf(asked.by)} asked for changes, so ${nameOf(asked.by)} has to see the new version.`;
      return Number.isInteger(action.days) && action.days >= 1 && action.days <= 30 ? null : 'Pick a due date between 1 and 30 days away.';
    }
    case 'approve':
      return whyNotReview(page, by, 'approve a page')
        ?? (reviewState(page, by) === 'approved' ? `${who.name} has already approved this version.` : null);
    case 'request':
      return whyNotReview(page, by, 'ask for changes') ?? (action.text.trim().length < 5 ? 'Say what needs to change.' : null);
    case 'comment':
      return action.text.trim() ? null : 'Write a comment first.';
    case 'reply': case 'resolve': case 'reopen': {
      const thread = page.threads.find((t) => t.id === action.thread);
      if (!thread) return 'This comment no longer exists.';
      if (action.type === 'reply') return thread.resolvedBy ? 'Reopen the comment to reply.' : action.text.trim() ? null : 'Write a reply first.';
      if (by !== thread.by && by !== page.authorId) return `Only ${listNames([...new Set([thread.by, page.authorId])]).replace(' and ', ' or ')} can ${action.type} this comment.`;
      if (action.type === 'resolve') return thread.resolvedBy ? 'This comment is already resolved.' : null;
      return thread.resolvedBy ? null : 'This comment is already open.';
    }
    case 'publish': {
      if (who.role !== 'publisher') return `Only the publisher, ${listNames(idsWithRole('publisher'))}, can publish.`;
      if (status === 'published') return 'This version is already live.';
      if (status === 'draft') return "This page hasn't been reviewed yet.";
      if (status === 'changes_requested') return `${nameOf(page.round!.changes!.by)} asked for changes to this version.`;
      if (status === 'in_review') return `Waiting for ${listNames(waitingReviewers(page))} to approve version ${page.version}.`;
      const open = openThreads(page).length;
      return open ? `${open === 1 ? 'One comment is' : `${open} comments are`} still open. Resolve ${open === 1 ? 'it' : 'them'} first.` : null;
    }
    case 'confirm':
      if (who.role !== 'reviewer') return `Only a reviewer can confirm a page is still accurate. ${who.name} is the ${who.role}.`;
      if (!page.live) return "This page isn't live yet, so there's nothing to check.";
      return page.live.checkedAt === space.now ? 'This page was already checked today.' : null;
  }
}

function applyToPage(page: Page, { at, by, action }: Event, id: string): Page {
  const onThread = (tid: string, fn: (t: Thread) => Thread) => ({ ...page, threads: page.threads.map((t) => (t.id === tid ? fn(t) : t)) });
  const thread = (text: string, blocking: boolean): Thread => ({ id, by, at, text: text.trim(), version: page.version, blocking, replies: [] });
  const review = (decision: Review['decision']) => ({ ...page.reviews, [by]: { decision, version: page.version, at } });
  switch (action.type) {
    case 'edit': {
      const { title, body, everyDays } = action;
      // The first save fills in the blank page rather than counting as a second version.
      if (isBlank(page)) return { ...page, everyDays, versions: [{ title, body }] };
      const seen = page.versions.findIndex((v) => v.title === title && v.body === body) + 1;
      const next = { ...page, everyDays, versions: seen ? page.versions : [...page.versions, { title, body }], version: seen || page.versions.length + 1 };
      // Back to exactly what is live: there is nothing left to review.
      return seen && seen === page.live?.version ? { ...next, round: undefined } : next;
    }
    case 'submit':
      return { ...page, note: action.note.trim(), round: { reviewers: [...new Set(action.reviewers)], dueAt: at + action.days * DAY } };
    case 'approve':
      return { ...page, reviews: review('approved') };
    case 'request':
      return { ...page, reviews: review('changes'), threads: [...page.threads, thread(action.text, true)], round: { ...page.round!, changes: { by, version: page.version, threadId: id } } };
    case 'comment':
      return { ...page, threads: [...page.threads, thread(action.text, false)] };
    case 'reply':
      return onThread(action.thread, (t) => ({ ...t, replies: [...t.replies, { by, at, text: action.text.trim() }] }));
    case 'resolve':
      return onThread(action.thread, (t) => ({ ...t, resolvedBy: by }));
    case 'reopen':
      return onThread(action.thread, (t) => ({ ...t, resolvedBy: undefined }));
    case 'publish':
      return { ...page, note: '', round: undefined, live: { version: page.version, publishedAt: at, checkedAt: at } };
    case 'confirm':
      return { ...page, live: { ...page.live!, checkedAt: at } };
    default:
      return page;
  }
}

export function apply(space: Space, event: Event): Space {
  const { action, at, by } = event;
  const id = `e${space.count}`;
  const next = { ...space, now: at, count: space.count + 1 };
  if (action.type === 'open') return { ...next, open: true };
  if (action.type === 'skip') return next;
  if (action.type === 'create') return { ...next, pages: [...space.pages, { id, authorId: by, versions: [{ title: 'Untitled page', body: '' }], version: 1, note: '', reviews: {}, everyDays: 90, threads: [] }] };
  return { ...next, pages: space.pages.map((p) => (p.id === action.page ? applyToPage(p, event, id) : p)) };
}

export type Result = { ok: true; event: Event } | { ok: false; reason: string };
export function act(space: Space, by: string, action: Action): Result {
  const reason = check(space, by, action);
  if (reason) return { ok: false, reason };
  return { ok: true, event: { at: action.type === 'skip' ? space.now + action.days * DAY : space.now, by, action } };
}

/** Rebuilds the workspace, checking every rule again, so a tampered or outdated log is refused rather than trusted. */
export function replay(events: Event[], from: Space = EMPTY): Space {
  return events.reduce((space, event) => {
    const reason = event.at < space.now ? 'Events are out of order.' : check(space, event.by, event.action);
    if (reason) throw new Error(reason);
    return apply(space, event);
  }, from);
}

/** Removes the last action. The example history before "open" can't be undone. */
export function undo(events: Event[]): Event[] | null {
  const start = events.findIndex((e) => e.action.type === 'open');
  return events.length - 1 > start ? events.slice(0, -1) : null;
}
