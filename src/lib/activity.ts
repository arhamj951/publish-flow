import { DAY, plural, relDays } from './dates';
import { listNames, nameOf } from './people';
import { firedBetween, type Reminder } from './reminders';
import { apply, EMPTY, find, reviewersOf, reviewState, textOf, titleOf, type Event, type Page, type Space } from './workflow';

export interface Entry { at: number; who: string; text: string; pageId?: string; title?: string; reminder?: boolean }

const approvers = (p: Page) => reviewersOf(p).filter((id) => reviewState(p, id) === 'approved');

function editText(was: Page, is: Page): string {
  const out: string[] = [];
  if (is.version === was.version) {
    if (textOf(is).title !== textOf(was).title || textOf(is).body !== textOf(was).body) out.push(`saved version ${is.version}`);
  } else {
    out.push(is.versions.length > was.versions.length ? `saved version ${is.version}` : `went back to the wording of version ${is.version}`);
    const lost = approvers(was).filter((id) => !approvers(is).includes(id));
    const back = approvers(is).filter((id) => !approvers(was).includes(id));
    if (was.round && lost.length) out.push(`Approval from ${listNames(lost)} is now out of date`);
    if (is.round && back.length) out.push(`Approval from ${listNames(back)} counts again`);
    if (was.live?.version === was.version) out.push(`Version ${was.live.version} stays live`);
  }
  if (is.everyDays !== was.everyDays) out.push(out.length ? `Checks are now every ${is.everyDays} days` : `set checks to every ${is.everyDays} days`);
  return out.join('. ');
}

function describe(event: Event, before: Space, after: Space): string {
  const { action: a } = event;
  if (a.type === 'skip') return `moved ahead ${plural(a.days, 'day')}`;
  if (a.type === 'create') return 'started the page';
  if (a.type === 'open') return '';
  const page = find(after, a.page)!;
  const threadBy = 'thread' in a ? nameOf(page.threads.find((t) => t.id === a.thread)!.by) : '';
  switch (a.type) {
    case 'edit': return editText(find(before, a.page)!, page);
    case 'submit': return `sent version ${page.version} to ${listNames(page.round!.reviewers)}: "${page.note}"`;
    case 'approve': return `approved version ${page.version}`;
    case 'request': return `asked for changes to version ${page.version}: "${a.text.trim()}"`;
    case 'comment': return `commented: "${a.text.trim()}"`;
    case 'reply': return `replied to ${threadBy}: "${a.text.trim()}"`;
    case 'resolve': return `resolved the comment from ${threadBy}`;
    case 'reopen': return `reopened the comment from ${threadBy}`;
    case 'publish': return `published version ${page.version}. Next check in ${page.everyDays} days`;
    case 'confirm': return `confirmed version ${page.live!.version} is still accurate. Next check in ${page.everyDays} days`;
  }
}

const reminderText = (r: Reminder, at: number) => `sent to ${listNames(r.to)}: ${r.kind === 'review' ? 'review' : 'accuracy check'} due ${relDays(r.dueAt, at)}`;

/** The log, oldest first. Nothing is stored for it: it is worked out from the events, reminders included. */
export function activity(events: Event[]): Entry[] {
  const out: Entry[] = [];
  let space = EMPTY;
  for (const event of events) {
    for (const r of firedBetween(space, space.now, event.at)) {
      out.push({ at: r.at, who: 'Reminder', text: reminderText(r, r.at), pageId: r.pageId, title: titleOf(find(space, r.pageId)!), reminder: true });
    }
    const after = apply(space, event);
    const { action } = event;
    if (action.type !== 'open') {
      const pageId = action.type === 'create' ? after.pages.at(-1)!.id : 'page' in action ? action.page : undefined;
      out.push({ at: event.at, who: action.type === 'skip' ? 'Clock' : nameOf(event.by), text: describe(event, space, after), pageId, title: pageId && titleOf(find(after, pageId)!) });
    }
    space = after;
  }
  return out;
}

/** One line about the last action, for the bar next to Undo. */
export function lastAction(events: Event[], log: Entry[]): string {
  const last = events.at(-1);
  if (!last || last.action.type === 'open') return '';
  const entry = log.at(-1)!;
  if (last.action.type !== 'skip') return `${entry.who} ${entry.text}${/[.?!"]$/.test(entry.text) ? '' : '.'}`;
  let sent = 0;
  while (log[log.length - 2 - sent]?.reminder && log[log.length - 2 - sent]!.at > entry.at - last.action.days * DAY) sent++;
  return `Clock ${entry.text}. ${sent ? `${plural(sent, 'reminder')} went out.` : 'No reminders were due.'}`;
}
