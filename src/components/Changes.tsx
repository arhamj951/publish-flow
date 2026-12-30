import { useState } from 'react';
import { diffText } from '../lib/diff';
import { nameOf } from '../lib/people';
import { reviewersOf, reviewState, textOf, type Page } from '../lib/workflow';

interface Baseline { id: string; label: string; version: number }
/** The versions worth comparing with: what each reviewer last looked at, yours first, then the live one. */
function baselines(page: Page, me: string): Baseline[] {
  const seen = reviewersOf(page)
    .filter((id) => page.reviews[id] && page.reviews[id].version !== page.version && reviewState(page, id) !== 'approved')
    .sort((a, b) => Number(b === me) - Number(a === me))
    .map((id) => {
      const r = page.reviews[id]!;
      return { id, version: r.version, label: `Since ${nameOf(id)} ${r.decision === 'approved' ? 'approved' : 'asked for changes to'} version ${r.version}` };
    });
  return page.live && page.live.version !== page.version ? [...seen, { id: 'live', version: page.live.version, label: `Since version ${page.live.version}, which is live` }] : seen;
}

export function Changes({ page, me }: { page: Page; me: string }) {
  const [picked, setPicked] = useState('');
  const options = baselines(page, me);
  const base = options.find((o) => o.id === picked) ?? options[0];
  if (!base) return null;
  return (
    <section className="panel" aria-labelledby="chg-h">
      <h3 id="chg-h">What changed</h3>
      {options.length === 1 ? <p className="hint">{base.label}</p> : (
        <label className="field"><span>Compare</span>
          <select value={base.id} onChange={(e) => setPicked(e.target.value)}>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
        </label>
      )}
      {diffText(textOf(page, base.version), textOf(page)).map((f) => (
        <div key={f.field} className="diff">
          <h4>{f.field}</h4>
          <p>{f.parts.map((p, i) => p.kind === 'same' ? <span key={i}>{p.text}</span>
            : p.kind === 'add' ? <ins key={i}><span className="sr">added: </span>{p.text}</ins>
            : <del key={i}><span className="sr">removed: </span>{p.text}</del>)}</p>
        </div>
      ))}
    </section>
  );
}
