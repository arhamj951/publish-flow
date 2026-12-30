import { relDays } from '../lib/dates';
import { listNames } from '../lib/people';
import { outstanding } from '../lib/reminders';
import { find, titleOf, type Space } from '../lib/workflow';
import { pageHref } from '../useHashPage';

export function Reminders({ space }: { space: Space }) {
  const due = outstanding(space);
  return (
    <section className="panel" aria-labelledby="rem-h">
      <h2 id="rem-h">Due now <span className="count">{due.length}</span></h2>
      {due.length === 0 ? <p className="hint">Nothing due in the next 3 days. Try jumping ahead.</p> : (
        <ul className="rows">
          {due.map((r) => (
            <li key={r.pageId + r.kind}>
              <a href={pageHref(r.pageId)}>{titleOf(find(space, r.pageId)!)}</a>
              <span className={r.dueAt < space.now ? 'late' : ''}>{r.kind === 'review' ? 'Review' : 'Accuracy check'} {r.dueAt < space.now ? 'was due' : 'is due'} {relDays(r.dueAt, space.now)}</span>
              <span className="hint">For {listNames(r.to)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
