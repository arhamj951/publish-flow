import { useState } from 'react';
import type { Entry } from '../lib/activity';
import { fmtDate } from '../lib/dates';

const SHORT = 6;
/** Pass showPages when entries from several pages are mixed together. */
export function Activity({ entries, showPages }: { entries: Entry[]; showPages?: boolean }) {
  const [all, setAll] = useState(false);
  const newest = [...entries].reverse();
  return (
    <section className="panel" aria-labelledby="act-h">
      <h2 id="act-h">Activity</h2>
      {newest.length === 0 ? <p className="hint">Nothing yet.</p> : (
        <ol className="rows log">
          {newest.slice(0, all ? undefined : SHORT).map((e, i) => (
            <li key={newest.length - i}>
              <time dateTime={new Date(e.at).toISOString()}>{fmtDate(e.at)}</time>
              <span>{showPages && e.title && <strong>{e.title}: </strong>}{e.who} {e.text}</span>
            </li>
          ))}
        </ol>
      )}
      {newest.length > SHORT && <button className="secondary" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show recent only' : `Show all ${newest.length}`}</button>}
    </section>
  );
}
