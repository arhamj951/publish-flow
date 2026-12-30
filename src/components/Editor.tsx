import { useState } from 'react';
import type { Desk } from '../lib/desk';
import { listNames } from '../lib/people';
import { EVERY, find, reviewersOf, reviewState, act, apply, textOf, type Page } from '../lib/workflow';
import { ActionButton } from './ActionButton';

export interface Draft { title: string; body: string; everyDays: number }
export const savedDraft = (page: Page): Draft => ({ ...textOf(page), everyDays: page.everyDays });

export function Editor({ desk, page, draft, setDraft }: { desk: Desk; page: Page; draft: Draft; setDraft: (d: Draft | null) => void }) {
  const [thrown, setThrown] = useState<Draft | null>(null);
  const saved = savedDraft(page);
  const dirty = draft.title !== saved.title || draft.body !== saved.body || draft.everyDays !== saved.everyDays;
  const action = { type: 'edit', page: page.id, ...draft } as const;
  const change = (patch: Partial<Draft>) => { setThrown(null); setDraft({ ...draft, ...patch }); };

  // Try the save without keeping it, to warn about what it would do.
  const trial = act(desk.space, desk.me, action);
  const after = trial.ok ? find(apply(desk.space, trial.event), page.id)! : page;
  const lost = page.round && after.round ? reviewersOf(page).filter((id) => reviewState(page, id) === 'approved' && reviewState(after, id) !== 'approved') : [];
  const startsNew = page.live?.version === page.version && after.version !== page.version;

  return (
    <div className="editor">
      <label className="field"><span>Title</span><input value={draft.title} onChange={(e) => change({ title: e.target.value })} /></label>
      <label className="field"><span>Page text</span><textarea rows={6} value={draft.body} onChange={(e) => change({ body: e.target.value })} /></label>
      <label className="field"><span>Once live, check it is still accurate every</span>
        <select value={draft.everyDays} onChange={(e) => change({ everyDays: Number(e.target.value) })}>{EVERY.map((n) => <option key={n} value={n}>{n} days</option>)}</select>
      </label>
      {lost.length > 0 && <p className="warn">Saving puts the approval from {listNames(lost)} out of date, because it was for the earlier wording.</p>}
      {startsNew && <p className="warn">Saving starts version {after.version}. Version {page.version} stays live until the new one is published.</p>}
      <div className="row">
        <ActionButton reason={desk.why(action)} onClick={() => { if (desk.run(action)) setDraft(null); }}>Save changes</ActionButton>
        {dirty && <button className="secondary" onClick={() => { setThrown(draft); setDraft(null); }}>Discard changes</button>}
        {!dirty && thrown && <button className="secondary" onClick={() => { setDraft(thrown); setThrown(null); }}>Bring back discarded changes</button>}
      </div>
    </div>
  );
}
