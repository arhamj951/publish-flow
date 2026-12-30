import { useState, type RefObject } from 'react';
import { nextStep } from '../lib/board';
import type { Desk } from '../lib/desk';
import { nameOf } from '../lib/people';
import { statusOf, type Page } from '../lib/workflow';
import { ActionButton } from './ActionButton';

const STEPS = ['Draft', 'In review', 'Approved', 'Published'];
const STEP_OF = { draft: 0, changes_requested: 0, in_review: 1, approved: 2, published: 3 };

export function NextStep({ desk, page, dirty, onSend, headingRef }: { desk: Desk; page: Page; dirty: boolean; onSend: () => void; headingRef: RefObject<HTMLHeadingElement | null> }) {
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState('');
  const status = statusOf(page);
  const step = STEP_OF[status];
  const next = nextStep(page, desk.space.now);
  const others = next.who.filter((id) => id !== desk.me);
  const at = { page: page.id };
  // Sample details, to ask whether sending is allowed at all. The wizard checks the real ones.
  const maySend = (dirty ? 'Save your changes first.' : null)
    ?? desk.why({ type: 'submit', ...at, note: 'x'.repeat(20), reviewers: ['omar', 'lina'], days: 3 });
  const mayAsk = desk.why({ type: 'request', ...at, text: 'xxxxx' });
  const request = { type: 'request', ...at, text } as const;

  return (
    <section className="panel next" aria-labelledby="next-h">
      <h3 id="next-h" ref={headingRef} tabIndex={-1}>Next step</h3>
      <ol className="steps">
        {STEPS.map((s, i) => <li key={s} className={i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>{s}{i < step && <span className="sr"> done</span>}</li>)}
      </ol>
      <p>{next.text}</p>
      {others.length > 0 && !next.who.includes(desk.me) && (
        <div className="row">{others.map((id) => <button key={id} className="secondary" onClick={() => desk.actAs(id)}>Act as {nameOf(id)}</button>)}</div>
      )}
      <div className="actions">
        {(status === 'draft' || status === 'changes_requested') && <ActionButton main reason={maySend} onClick={onSend}>Send for review</ActionButton>}
        {status === 'in_review' && <ActionButton main reason={desk.why({ type: 'approve', ...at })} onClick={() => desk.run({ type: 'approve', ...at })}>Approve version {page.version}</ActionButton>}
        {(status === 'in_review' || status === 'approved') && !(asking && !mayAsk) && <ActionButton reason={mayAsk} onClick={() => setAsking(true)}>Ask for changes</ActionButton>}
        {asking && !mayAsk && (
          <div>
            <label className="field"><span>What needs to change?</span><textarea autoFocus rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label>
            <div className="row">
              <ActionButton reason={desk.why(request)} onClick={() => { if (desk.run(request)) { setText(''); setAsking(false); } }}>Send request</ActionButton>
              <button className="secondary" onClick={() => setAsking(false)}>Cancel</button>
            </div>
          </div>
        )}
        {(status === 'in_review' || status === 'approved') && <ActionButton main={status === 'approved'} reason={desk.why({ type: 'publish', ...at })} onClick={() => desk.run({ type: 'publish', ...at })}>Publish version {page.version}</ActionButton>}
        {page.live && <ActionButton main={status === 'published'} reason={desk.why({ type: 'confirm', ...at })} onClick={() => desk.run({ type: 'confirm', ...at })}>Confirm it's still accurate</ActionButton>}
      </div>
    </section>
  );
}
