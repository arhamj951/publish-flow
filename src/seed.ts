import { DAY, midday } from './lib/dates';
import { act, apply, EMPTY, type Action, type Event } from './lib/workflow';

/** The example history goes through the same rules as everything else, so it can't contain an impossible state. */
export function seed(today: number): Event[] {
  const now = midday(today);
  const events: Event[] = [];
  let space = EMPTY;
  const at = (daysAgo: number, by: string, action: Action) => {
    const r = act({ ...space, now: now - daysAgo * DAY }, by, action);
    if (!r.ok) throw new Error(r.reason);
    events.push(r.event);
    space = apply(space, r.event);
  };
  const write = (daysAgo: number, title: string, body: string, everyDays = 90) => {
    at(daysAgo, 'sara', { type: 'create' });
    const page = space.pages.at(-1)!.id;
    at(daysAgo, 'sara', { type: 'edit', page, title, body, everyDays });
    return page;
  };
  const send = (daysAgo: number, page: string, reviewers: string[], days: number, note: string) => at(daysAgo, 'sara', { type: 'submit', page, reviewers, days, note });

  const security = write(90, 'Security basics', 'Use the company password manager. Turn on two-factor sign-in everywhere. Report a lost laptop or phone within an hour.');
  send(90, security, ['omar'], 5, 'Covers passwords, two-factor sign-in and lost devices.');
  at(88, 'omar', { type: 'approve', page: security });
  at(88, 'nadia', { type: 'publish', page: security });

  const oncall = write(14, 'On-call rota', 'Rotas run Monday to Monday. Swap a shift by asking in the team channel, then update the calendar yourself.', 30);
  send(14, oncall, ['lina'], 5, 'Explains how shifts run and how to swap one.');
  at(12, 'lina', { type: 'approve', page: oncall });
  at(12, 'nadia', { type: 'publish', page: oncall });

  const parental = write(7, 'Parental leave', 'Tell your manager at least eight weeks before you plan to start. You can split your leave into blocks of one week or more.');
  const travel = write(6, 'Booking travel', 'Book trains and flights through the travel site. Standard class for journeys under four hours.');
  send(6, parental, ['omar', 'lina'], 5, 'New page on notice periods and splitting leave.');
  send(6, travel, ['omar'], 10, 'New page on how to book trains and flights.');
  at(5, 'omar', { type: 'comment', page: travel, text: 'Can we say what happens if a trip is cancelled?' });
  at(5, 'omar', { type: 'approve', page: parental });
  at(4, 'omar', { type: 'approve', page: travel });

  const holidays = write(4, 'Holiday calendar', 'The office closes from 24 December to 1 January. Public holidays follow your country of employment.');
  send(4, holidays, ['lina'], 7, 'Adds the office closure week and public holidays.');
  at(3, 'lina', { type: 'approve', page: parental });
  const remote = write(3, 'Remote work guide', 'Core hours are 11:00 to 15:00 in your time zone. You can claim a one-off £300 home-office allowance.');
  send(3, remote, ['omar', 'lina'], 5, 'Adds core hours and the home-office allowance.');
  at(2, 'sara', { type: 'edit', page: travel, title: 'Booking travel', body: 'Book trains and flights through the travel site at least two weeks ahead. Standard class for journeys under five hours. If a trip is cancelled, claim the refund within 30 days.', everyDays: 90 });
  at(2, 'sara', { type: 'reply', page: travel, thread: space.pages.find((p) => p.id === travel)!.threads[0]!.id, text: 'Added a line about refunds at the end.' });
  at(1, 'omar', { type: 'approve', page: remote });
  at(1, 'lina', { type: 'request', page: holidays, text: 'Please add how to book extra days around the closure.' });
  write(1, 'Expense policy', 'Claim travel, meals with clients and work equipment under £200. Submit receipts within 30 days through the finance form.');
  at(0, 'sara', { type: 'open' });
  return events;
}
