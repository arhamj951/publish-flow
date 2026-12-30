import { fmtDate } from '../lib/dates';
import type { Desk } from '../lib/desk';
import { PEOPLE } from '../lib/people';

export function Toolbar({ desk, status, canUndo, onUndo }: { desk: Desk; status: string; canUndo: boolean; onUndo: () => void }) {
  return (
    <section className="toolbar panel" aria-label="Demo controls">
      <fieldset className="people">
        <legend>Act as</legend>
        {PEOPLE.map((p) => (
          <label key={p.id}>
            <input type="radio" name="person" checked={desk.me === p.id} onChange={() => desk.actAs(p.id)} />
            <span><strong>{p.name}</strong> {p.role}</span>
          </label>
        ))}
      </fieldset>
      <div className="clock">
        <span>Demo date <strong>{fmtDate(desk.space.now)}</strong></span>
        {[7, 30].map((days) => <button key={days} className="secondary" onClick={() => desk.run({ type: 'skip', days })}>Jump ahead {days} days</button>)}
      </div>
      <div className="last">
        <p role="status">{status}</p>
        <button className="secondary" aria-disabled={!canUndo} onClick={() => { if (canUndo) onUndo(); }}>Undo</button>
      </div>
    </section>
  );
}
