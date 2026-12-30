import { useEffect, useRef, useState } from 'react';
import { DAY, fmtDate, plural } from '../lib/dates';
import type { Desk } from '../lib/desk';
import { idsWithRole, listNames, nameOf } from '../lib/people';
import { reviewersOf, titleOf, type Page } from '../lib/workflow';

const REVIEWERS = idsWithRole('reviewer');

export function Wizard({ desk, page, onClose }: { desk: Desk; page: Page; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [note, setNote] = useState(page.note);
  const [reviewers, setReviewers] = useState(reviewersOf(page));
  const [days, setDays] = useState(3);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);

  const submit = { type: 'submit', page: page.id, note, reviewers, days } as const;
  const reason = step === 0 ? desk.why({ ...submit, reviewers: REVIEWERS, days: 3 }) : desk.why(submit);
  const next = () => {
    if (reason) return;
    if (step < 2) setStep(step + 1);
    else if (desk.run(submit)) onClose();
  };
  const toggle = (id: string, on: boolean) => setReviewers(REVIEWERS.filter((r) => (r === id ? on : reviewers.includes(r))));

  return (
    <dialog ref={ref} className="wizard" onClose={onClose} aria-labelledby="wiz-h">
      <h2 id="wiz-h">Send for review</h2>
      <ol className="steps">
        {['Note', 'Reviewers', 'Confirm'].map((s, i) => <li key={s} className={i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>{s}{i < step && <span className="sr"> done</span>}</li>)}
      </ol>
      <form onSubmit={(e) => { e.preventDefault(); next(); }}>
        {step === 0 && (
          <>
            <p><strong>{titleOf(page)}</strong>, version {page.version}</p>
            <label className="field"><span>What should reviewers look at?</span><textarea autoFocus rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          </>
        )}
        {step === 1 && (
          <>
            <fieldset className="checks">
              <legend>Who should review it?</legend>
              {REVIEWERS.map((id, i) => <label key={id}><input type="checkbox" autoFocus={i === 0} checked={reviewers.includes(id)} onChange={(e) => toggle(id, e.target.checked)} /> {nameOf(id)}</label>)}
            </fieldset>
            <label className="field"><span>Due in</span>
              <select value={days} onChange={(e) => setDays(Number(e.target.value))}>{[1, 3, 5, 7, 14].map((n) => <option key={n} value={n}>{plural(n, 'day')}</option>)}</select>
            </label>
          </>
        )}
        {step === 2 && <p>Version {page.version} goes to {listNames(reviewers)}, due by {fmtDate(desk.space.now + days * DAY)}. {reviewers.length > 1 ? 'Both have' : `${listNames(reviewers)} has`} to approve it before it can be published.</p>}
        {reason && <p className="reason" id="wiz-reason" role="status">{reason}</p>}
        <div className="row">
          <button className="primary" type="submit" aria-disabled={!!reason} aria-describedby={reason ? 'wiz-reason' : undefined}>{step < 2 ? 'Next' : 'Send for review'}</button>
          <button className="secondary" type="button" onClick={() => (step ? setStep(step - 1) : ref.current?.close())}>{step ? 'Back' : 'Cancel'}</button>
        </div>
      </form>
    </dialog>
  );
}
