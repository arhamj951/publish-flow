import { fmtDate, relDays } from '../lib/dates';
import { calendarFile, fileName } from '../lib/ics';
import { nameOf } from '../lib/people';
import { deadlines, SOON_DAYS, type Reminder } from '../lib/reminders';
import { reviewersOf, reviewState, titleOf, type Page } from '../lib/workflow';

function stateText(page: Page, id: string): string {
  const r = page.reviews[id];
  switch (reviewState(page, id)) {
    case 'approved': return `Approved version ${r!.version} on ${fmtDate(r!.at)}`;
    case 'stale': return `Approved version ${r!.version}, now out of date`;
    case 'changes': return `Asked for changes to version ${r!.version}`;
    case 'waiting': return page.round ? 'Not reviewed yet' : `Last reviewed version ${r!.version}`;
  }
}

function download(page: Page, d: Reminder) {
  const title = `${d.kind === 'review' ? 'Review' : 'Check'}: ${titleOf(page)}`;
  const description = d.kind === 'review' ? `Version ${page.version} is waiting for review.` : `Check that "${titleOf(page)}" is still accurate.\nIt is checked every ${page.everyDays} days.`;
  const file = calendarFile({ uid: `${page.id}-${d.kind}-${d.dueAt}@publish-flow`, title, description, at: d.dueAt, stamp: Date.now(), remindDaysBefore: SOON_DAYS });
  const url = URL.createObjectURL(new Blob([file], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName(titleOf(page));
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ReviewInfo({ page, now }: { page: Page; now: number }) {
  const reviewers = reviewersOf(page);
  const dates = deadlines(page);
  return (
    <section className="panel" aria-labelledby="rev-h">
      <h3 id="rev-h">Reviewers and dates</h3>
      {reviewers.length === 0 && <p className="hint">Nobody has been asked to review this yet.</p>}
      <ul className="rows">
        {reviewers.map((id) => <li key={id}><strong>{nameOf(id)}</strong><span className={`state ${reviewState(page, id)}`}>{stateText(page, id)}</span></li>)}
        {dates.map((d) => (
          <li key={d.kind}>
            <strong>{d.kind === 'review' ? 'Review due' : 'Next accuracy check'}</strong>
            <span>{fmtDate(d.dueAt)}, {relDays(d.dueAt, now)}</span>
            <button className="secondary" onClick={() => download(page, d)}>Download calendar file</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
