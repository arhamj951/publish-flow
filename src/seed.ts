import { DAY, type Doc, type Person } from './lib/workflow';

export const PEOPLE: Person[] = [
  { id: 'sara', name: 'Sara (author)', role: 'author' },
  { id: 'omar', name: 'Omar (reviewer)', role: 'reviewer' },
  { id: 'lina', name: 'Lina (reviewer)', role: 'reviewer' },
];
export const nameOf = (id: string) => PEOPLE.find((p) => p.id === id)?.name.replace(/ \(.*\)/, '') ?? id;

export function seed(now: number): Doc[] {
  const base = { authorId: 'sara', reviewEveryDays: 90, history: [] as Doc['history'] };
  return [
    {
      ...base, id: 'expenses', title: 'Expense policy', version: 1, status: 'draft', reviews: [],
      summary: 'New page explaining what you can claim and how to submit receipts.',
      body: 'Claim travel, meals with clients and work equipment under £200. Submit receipts within 30 days through the finance form.',
      history: [{ at: now - 2 * DAY, by: 'sara', text: 'Created the page' }],
    },
    {
      ...base, id: 'remote', title: 'Remote work guide', version: 3, status: 'in_review', reviewDueAt: now + 2 * DAY,
      summary: 'Adds the home-office allowance and core hours.',
      body: 'Core hours are 11:00 to 15:00 in your time zone. You can claim a one-off £300 home-office allowance.',
      reviews: [{ reviewerId: 'omar', decision: 'approved', at: now - DAY }, { reviewerId: 'lina', decision: 'pending' }],
      history: [{ at: now - 3 * DAY, by: 'sara', text: 'Sent version 3 for review' }, { at: now - DAY, by: 'omar', text: 'Approved version 3' }],
    },
    {
      ...base, id: 'holidays', title: 'Holiday calendar', version: 2, status: 'changes_requested', reviewDueAt: now + 4 * DAY,
      summary: 'Lists next year’s public holidays and the office closure week.',
      body: 'The office closes from 24 December to 1 January. Public holidays follow your country of employment.',
      reviews: [{ reviewerId: 'lina', decision: 'changes', comment: 'Please add how to book extra days around the closure.', at: now - DAY }],
      history: [{ at: now - 2 * DAY, by: 'sara', text: 'Sent version 2 for review' }, { at: now - DAY, by: 'lina', text: 'Asked for changes: "Please add how to book extra days around the closure."' }],
    },
    {
      ...base, id: 'security', title: 'Security basics', version: 4, status: 'published', liveVersion: 4, publishedAt: now - 85 * DAY,
      nextScheduledReviewAt: now + 5 * DAY, summary: 'Password manager, two-factor sign-in and reporting lost devices.',
      body: 'Use the company password manager. Turn on two-factor sign-in everywhere. Report a lost laptop or phone within an hour.',
      reviews: [{ reviewerId: 'omar', decision: 'approved', at: now - 86 * DAY }],
      history: [{ at: now - 85 * DAY, by: 'sara', text: 'Published version 4. Next scheduled review in 90 days' }],
    },
  ];
}
