import { useEffect, useMemo, useRef, useState } from 'react';
import { DAY, confirmStillAccurate, decide, edit, publish, reminders, submit, type Doc, type Result, type Status } from './lib/workflow';
import { PEOPLE, nameOf, seed } from './seed';

const REPO = 'https://github.com/arhamj951/publish-flow';
const STORE = 'publish-flow:v1';
const STATUS: Record<Status, string> = { draft: 'Draft', in_review: 'In review', changes_requested: 'Changes requested', approved: 'Approved', published: 'Published' };
const fmt = (t: number) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const rel = (t: number, now: number) => { const d = Math.round((t - now) / DAY); return d === 0 ? 'today' : d > 0 ? `in ${d} day${d === 1 ? '' : 's'}` : `${-d} day${d === -1 ? '' : 's'} ago`; };

interface State { docs: Doc[]; now: number; viewer: string; selected: string }
function load(): State {
  try { const s = JSON.parse(localStorage.getItem(STORE) ?? 'null'); if (s?.docs) return s; } catch { /* fresh */ }
  const now = Date.now();
  return { docs: seed(now), now, viewer: 'sara', selected: 'remote' };
}

export function App() {
  const [state, setState] = useState<State>(load);
  const [error, setError] = useState('');
  const [wizard, setWizard] = useState(false);
  const { docs, now, viewer, selected } = state;
  const doc = docs.find((d) => d.id === selected) ?? docs[0]!;
  const me = PEOPLE.find((p) => p.id === viewer)!;
  useEffect(() => { localStorage.setItem(STORE, JSON.stringify(state)); }, [state]);
  useEffect(() => setError(''), [selected, viewer]);

  const apply = (r: Result) => {
    if (!r.ok) { setError(r.error); return false; }
    setError('');
    setState((s) => ({ ...s, docs: s.docs.map((d) => (d.id === r.doc.id ? r.doc : d)) }));
    return true;
  };

  const due = useMemo(() => reminders(docs, PEOPLE, now), [docs, now]);
  const myReview = doc.reviews.find((r) => r.reviewerId === viewer);

  function newPage() {
    const id = Math.random().toString(36).slice(2, 8);
    const d: Doc = { id, title: 'Untitled page', summary: '', body: '', authorId: 'sara', version: 1, status: 'draft', reviews: [], reviewEveryDays: 90, history: [{ at: now, by: 'sara', text: 'Created the page' }] };
    setState((s) => ({ ...s, docs: [d, ...s.docs], selected: id }));
  }

  function nudge(docId: string, to: string[]) {
    setState((s) => ({ ...s, docs: s.docs.map((d) => (d.id === docId ? { ...d, history: [...d.history, { at: s.now, by: 'system', text: `Reminder sent to ${to.map(nameOf).join(' and ')}` }] } : d)) }));
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Publish Flow</h1>
          <p className="lede">A small team handbook with a real publishing workflow. Switch between the author and the reviewers, send pages for review, approve or push back, and skip ahead in time to watch reminders arrive.</p>
        </div>
        <nav className="top-links">
          <button className="ghost" onClick={() => { localStorage.removeItem(STORE); setState(load()); }}>Start over</button>
          <a className="ghost" href={REPO}>Code on GitHub</a>
        </nav>
      </header>

      <div className="bar panel">
        <div className="seg" role="radiogroup" aria-label="Viewing as">
          {PEOPLE.map((p) => <button key={p.id} role="radio" aria-checked={viewer === p.id} className={viewer === p.id ? 'on' : ''} onClick={() => setState((s) => ({ ...s, viewer: p.id }))}>{p.name}</button>)}
        </div>
        <div className="clock">
          <span>Today is <strong>{fmt(now)}</strong></span>
          <button className="secondary small" onClick={() => setState((s) => ({ ...s, now: s.now + 7 * DAY }))}>Skip ahead 7 days</button>
        </div>
      </div>

      <main className="layout">
        <aside className="panel list" aria-label="Pages">
          <div className="panel-head"><h2>Pages</h2>{me.role === 'author' && <button className="link" onClick={newPage}>New page</button>}</div>
          <ul>
            {docs.map((d) => (
              <li key={d.id}>
                <button className={`page ${d.id === doc.id ? 'on' : ''}`} onClick={() => setState((s) => ({ ...s, selected: d.id }))} aria-current={d.id === doc.id}>
                  <span className="t">{d.title || 'Untitled page'}</span>
                  <span className={`pill ${d.status}`}>{STATUS[d.status]}</span>
                  {d.liveVersion && d.status !== 'published' && <span className="sub">v{d.liveVersion} is live</span>}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="panel detail" aria-labelledby="doc-h">
          <div className="panel-head">
            <h2 id="doc-h">{doc.title || 'Untitled page'}</h2>
            <span className="tag">Version {doc.version}{doc.liveVersion ? ` · v${doc.liveVersion} live` : ''}</span>
          </div>

          {me.role === 'author' ? <Editor key={`${doc.id}:${doc.version}`} doc={doc} onSave={(p) => apply(edit(doc, p, viewer, now))} /> : <Reader doc={doc} />}

          <div className="reviews">
            <h3>Reviewers</h3>
            {doc.reviews.length === 0 ? <p className="empty">Nobody yet.</p> : (
              <ul>{doc.reviews.map((r) => (
                <li key={r.reviewerId}><strong>{nameOf(r.reviewerId)}</strong> <span className={`pill ${r.decision}`}>{r.decision === 'pending' ? 'Waiting' : r.decision === 'approved' ? 'Approved' : 'Asked for changes'}</span>{r.comment && <q>{r.comment}</q>}</li>
              ))}</ul>
            )}
            {doc.status === 'in_review' && doc.reviewDueAt && <p className="hint">Review due {fmt(doc.reviewDueAt)} ({rel(doc.reviewDueAt, now)}).</p>}
            {doc.nextScheduledReviewAt && doc.liveVersion && <p className="hint">Live page's next scheduled check: {fmt(doc.nextScheduledReviewAt)} ({rel(doc.nextScheduledReviewAt, now)}).</p>}
          </div>

          <div className="actions">
            {me.role === 'author' && ['draft', 'changes_requested'].includes(doc.status) && <button className="primary" onClick={() => { setError(''); setWizard(true); }}>Send for review</button>}
            {me.role === 'author' && doc.status === 'approved' && <button className="primary" onClick={() => apply(publish(doc, viewer, now))}>Publish version {doc.version}</button>}
            {me.role === 'author' && doc.status === 'in_review' && <p className="hint">Waiting on reviewers. Switch to Omar or Lina at the top to review it.</p>}
            {me.role === 'reviewer' && myReview?.decision === 'pending' && doc.status === 'in_review' && <Decide onDecide={(d, c) => apply(decide(doc, viewer, d, c, now))} />}
            {me.role === 'reviewer' && doc.status === 'published' && <button className="secondary" onClick={() => apply(confirmStillAccurate(doc, viewer, PEOPLE, now))}>Confirm it's still accurate</button>}
          </div>
          {error && <p className="error" role="alert">{error}</p>}

          <details className="activity" open>
            <summary>Activity</summary>
            <ol>{[...doc.history].reverse().map((e, i) => <li key={i}><time>{fmt(e.at)}</time> <strong>{e.by === 'system' ? 'System' : nameOf(e.by)}</strong> {e.text}</li>)}</ol>
          </details>
        </section>

        <aside className="panel reminders" aria-labelledby="rem-h" aria-live="polite">
          <div className="panel-head"><h2 id="rem-h">Reminders</h2><span className="tag">{due.length}</span></div>
          {due.length === 0 ? <p className="empty">Nothing due in the next 3 days. Try skipping ahead.</p> : (
            <ul>{due.map((r) => {
              const d = docs.find((x) => x.id === r.docId)!;
              const label = { review_overdue: 'Review overdue', review_due_soon: 'Review due soon', scheduled_overdue: 'Scheduled check overdue', scheduled_due_soon: 'Scheduled check soon' }[r.kind];
              return (
                <li key={r.docId + r.kind} className={r.kind.endsWith('overdue') ? 'late' : ''}>
                  <button className="link" onClick={() => setState((s) => ({ ...s, selected: d.id }))}>{d.title}</button>
                  <span>{label}, {rel(r.dueAt, now)}</span>
                  <span className="who">For {r.to.map(nameOf).join(' and ')}</span>
                  <button className="secondary small" onClick={() => nudge(d.id, r.to)}>Send reminder</button>
                </li>
              );
            })}</ul>
          )}
        </aside>
      </main>

      {wizard && <Wizard doc={doc} onClose={() => setWizard(false)} onSend={(ids, days) => { if (apply(submit(doc, ids, days, viewer, now))) setWizard(false); }} error={error} />}

      <footer className="foot">Built by <a href="https://arhamj951.github.io/">Arham Jamshaid</a>. Every rule lives in one small, fully tested workflow module.</footer>
    </div>
  );
}

function Editor({ doc, onSave }: { doc: Doc; onSave: (p: Partial<Doc>) => void }) {
  const [draft, setDraft] = useState({ title: doc.title, summary: doc.summary, body: doc.body, reviewEveryDays: doc.reviewEveryDays });
  const dirty = draft.title !== doc.title || draft.summary !== doc.summary || draft.body !== doc.body || draft.reviewEveryDays !== doc.reviewEveryDays;
  const warn = dirty && (doc.status === 'in_review' || doc.status === 'approved') && doc.reviews.some((r) => r.decision !== 'pending');
  return (
    <div className="editor">
      <label className="field"><span>Title</span><input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
      <label className="field"><span>What changed (reviewers see this)</span><input value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} /></label>
      <label className="field"><span>Page text</span><textarea rows={4} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></label>
      <label className="field inline"><span>Check the live page every</span>
        <select value={draft.reviewEveryDays} onChange={(e) => setDraft({ ...draft, reviewEveryDays: Number(e.target.value) })}>{[30, 90, 180, 365].map((n) => <option key={n} value={n}>{n} days</option>)}</select>
      </label>
      {warn && <p className="warn">Saving now resets the approvals you already have, because reviewers approved the previous wording.</p>}
      {doc.status === 'published' && dirty && <p className="warn">Saving starts version {doc.version + 1}. Version {doc.liveVersion} stays live until the new one is approved and published.</p>}
      <button className="secondary" disabled={!dirty} onClick={() => onSave(draft)}>Save changes</button>
    </div>
  );
}

function Reader({ doc }: { doc: Doc }) {
  return (
    <div className="reader">
      <p className="summary"><span>What changed:</span> {doc.summary || 'No summary yet.'}</p>
      <p>{doc.body || 'This page is empty.'}</p>
    </div>
  );
}

function Decide({ onDecide }: { onDecide: (d: 'approved' | 'changes', comment: string) => void }) {
  const [comment, setComment] = useState('');
  return (
    <div className="decide">
      <label className="field"><span>Comment (needed if you ask for changes)</span><textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
      <div className="actions tight">
        <button className="primary" onClick={() => onDecide('approved', comment)}>Approve</button>
        <button className="secondary" onClick={() => onDecide('changes', comment)}>Ask for changes</button>
      </div>
    </div>
  );
}

function Wizard({ doc, onClose, onSend, error }: { doc: Doc; onClose: () => void; onSend: (ids: string[], days: number) => void; error: string }) {
  const [step, setStep] = useState(0);
  const [ids, setIds] = useState<string[]>(doc.reviews.map((r) => r.reviewerId));
  const [days, setDays] = useState(3);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const reviewers = PEOPLE.filter((p) => p.role === 'reviewer');
  const detailsOk = doc.title.trim() && doc.summary.trim().length >= 20;
  return (
    <dialog ref={ref} className="wizard" onClose={onClose} aria-labelledby="wiz-h">
      <h2 id="wiz-h">Send for review</h2>
      <ol className="steps">{['Check details', 'Reviewers', 'Confirm'].map((s, i) => <li key={s} className={i === step ? 'on' : i < step ? 'past' : ''}>{s}</li>)}</ol>
      {step === 0 && (
        <div>
          <p><strong>{doc.title || 'Untitled page'}</strong>, version {doc.version}</p>
          <p className="summary">{doc.summary || 'No summary yet.'}</p>
          {!detailsOk && <p className="error">Close this, add a title and a summary of at least 20 characters, and save first.</p>}
        </div>
      )}
      {step === 1 && (
        <div className="pick">
          {reviewers.map((p) => (
            <label key={p.id} className="check"><input type="checkbox" checked={ids.includes(p.id)} onChange={(e) => setIds(e.target.checked ? [...ids, p.id] : ids.filter((x) => x !== p.id))} /> {nameOf(p.id)}</label>
          ))}
          <label className="field inline"><span>Due in</span><select value={days} onChange={(e) => setDays(Number(e.target.value))}>{[1, 3, 5, 7, 14].map((n) => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''}</option>)}</select></label>
        </div>
      )}
      {step === 2 && <p>Send version {doc.version} to {ids.map(nameOf).join(' and ') || 'nobody'}, due in {days} day{days > 1 ? 's' : ''}. Every reviewer has to approve before you can publish.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="ghost" onClick={() => (step ? setStep(step - 1) : ref.current?.close())}>{step ? 'Back' : 'Cancel'}</button>
        {step < 2
          ? <button className="primary" disabled={(step === 0 && !detailsOk) || (step === 1 && !ids.length)} onClick={() => setStep(step + 1)}>Next</button>
          : <button className="primary" onClick={() => onSend(ids, days)}>Send for review</button>}
      </div>
    </dialog>
  );
}
