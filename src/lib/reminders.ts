import { DAY } from './dates';
import { idsWithRole } from './people';
import { nextCheckAt, waitingReviewers, type Page, type Space } from './workflow';

export const SOON_DAYS = 3;
export interface Reminder { pageId: string; to: string[]; kind: 'review' | 'check'; dueAt: number }

/** Every date someone is expected to act by: reviews in progress, and live pages due for a check. */
export function deadlines(page: Page): Reminder[] {
  const out: Reminder[] = [];
  const waiting = waitingReviewers(page);
  if (waiting.length) out.push({ pageId: page.id, to: waiting, kind: 'review', dueAt: page.round!.dueAt });
  const checkAt = nextCheckAt(page);
  if (checkAt) out.push({ pageId: page.id, to: idsWithRole('reviewer'), kind: 'check', dueAt: checkAt });
  return out;
}

const byDate = (a: { dueAt: number }, b: { dueAt: number }) => a.dueAt - b.dueAt;
export const outstanding = (space: Space) => space.pages.flatMap(deadlines).filter((r) => r.dueAt - space.now <= SOON_DAYS * DAY).sort(byDate);

/** Reminders that go out while time passes: one a few days ahead, one on the day. */
export function firedBetween(space: Space, from: number, to: number): (Reminder & { at: number })[] {
  return space.pages.flatMap(deadlines)
    .flatMap((r) => [{ ...r, at: r.dueAt - SOON_DAYS * DAY }, { ...r, at: r.dueAt }])
    .filter((r) => r.at > from && r.at <= to)
    .sort((a, b) => a.at - b.at);
}
