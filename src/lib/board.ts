import { DAY, fmtDate, plural, relDays } from './dates';
import { idsWithRole, listNames, nameOf } from './people';
import { SOON_DAYS } from './reminders';
import { apply, EMPTY, nextCheckAt, openThreads, replay, statusOf, waitingReviewers, type Event, type Page, type Space } from './workflow';

export type Stage = 'draft' | 'review' | 'approved' | 'published' | 'due';
export const STAGES: { id: Stage; label: string; empty: string }[] = [
  { id: 'draft', label: 'Draft', empty: 'No drafts.' },
  { id: 'review', label: 'In review', empty: 'Nothing in review.' },
  { id: 'approved', label: 'Approved', empty: 'Nothing waiting to publish.' },
  { id: 'published', label: 'Published', empty: 'Nothing here.' },
  { id: 'due', label: 'Review due', empty: 'No checks due. Try jumping ahead.' },
];
export interface Column { id: Stage; label: string; empty: string; pages: Page[] }

export function stageOf(page: Page, now: number): Stage {
  const status = statusOf(page);
  if (status === 'published') return nextCheckAt(page)! - now <= SOON_DAYS * DAY ? 'due' : 'published';
  return status === 'approved' ? 'approved' : status === 'in_review' ? 'review' : 'draft';
}

export const columns = (space: Space): Column[] => STAGES.map((s) => ({ ...s, pages: space.pages.filter((p) => stageOf(p, space.now) === s.id) }));

/** Who has to act next, and on what. */
export function nextStep(page: Page, now: number): { who: string[]; text: string } {
  const author = nameOf(page.authorId);
  const waiting = waitingReviewers(page);
  switch (stageOf(page, now)) {
    case 'draft':
      return { who: [page.authorId], text: page.round?.changes ? `${nameOf(page.round.changes.by)} asked for changes. ${author} edits and sends it again.` : `${author} finishes the draft and sends it for review.` };
    case 'review':
      return { who: waiting, text: `Waiting for ${listNames(waiting)} to review. Due ${relDays(page.round!.dueAt, now)}.` };
    case 'approved': {
      const open = openThreads(page);
      if (open.length) return { who: [...new Set([page.authorId, ...open.map((t) => t.by)])], text: `Approved, with ${plural(open.length, 'open comment')} to resolve first.` };
      return { who: idsWithRole('publisher'), text: `Approved. Ready for ${listNames(idsWithRole('publisher'))} to publish.` };
    }
    case 'due': {
      const at = nextCheckAt(page)!;
      return { who: idsWithRole('reviewer'), text: `${at < now ? 'Check was due' : 'Check is due'} ${relDays(at, now)}.` };
    }
    case 'published':
      return { who: [], text: `Live. Next check on ${fmtDate(nextCheckAt(page)!)}.` };
  }
}

/** Which card the arrow keys go to. Sideways skips empty columns. */
export function neighbour(cols: Column[], id: string, key: string): string | null {
  const col = cols.findIndex((c) => c.pages.some((p) => p.id === id));
  if (col < 0) return null;
  const pages = cols[col]!.pages;
  const row = pages.findIndex((p) => p.id === id);
  if (key === 'ArrowDown') return pages[row + 1]?.id ?? null;
  if (key === 'ArrowUp') return pages[row - 1]?.id ?? null;
  if (key === 'Home') return pages[0]!.id;
  if (key === 'End') return pages.at(-1)!.id;
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return null;
  const side = key === 'ArrowLeft' ? cols.slice(0, col).reverse() : cols.slice(col + 1);
  const target = side.find((c) => c.pages.length)?.pages;
  return target ? target[Math.min(row, target.length - 1)]!.id : null;
}

/** Pages whose column changed with the last action, so the board can point them out. */
export function movedByLast(events: Event[]): string[] {
  const last = events.at(-1);
  if (!last || last.action.type === 'open') return [];
  const before = replay(events.slice(0, -1), EMPTY);
  const after = apply(before, last);
  return after.pages.filter((p) => {
    const was = before.pages.find((x) => x.id === p.id);
    return !was || stageOf(was, before.now) !== stageOf(p, after.now);
  }).map((p) => p.id);
}
