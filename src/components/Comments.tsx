import { useState } from 'react';
import { fmtDate, plural } from '../lib/dates';
import type { Desk } from '../lib/desk';
import { nameOf } from '../lib/people';
import { openThreads, type Message, type Page, type Thread } from '../lib/workflow';
import { ActionButton } from './ActionButton';

export function Comments({ desk, page }: { desk: Desk; page: Page }) {
  const [text, setText] = useState('');
  const action = { type: 'comment', page: page.id, text } as const;
  const open = openThreads(page), closed = page.threads.filter((t) => t.resolvedBy);
  return (
    <section className="panel" aria-labelledby="com-h">
      <h3 id="com-h">Comments <span className="count">{open.length} open</span></h3>
      {page.threads.length === 0 && <p className="hint">No comments yet.</p>}
      {open.map((t) => <ThreadView key={t.id} desk={desk} page={page} thread={t} />)}
      {closed.length > 0 && (
        <details>
          <summary>{plural(closed.length, 'resolved comment')}</summary>
          {closed.map((t) => <ThreadView key={t.id} desk={desk} page={page} thread={t} />)}
        </details>
      )}
      <label className="field"><span>Comment as {nameOf(desk.me)}</span><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <ActionButton reason={desk.why(action)} onClick={() => { if (desk.run(action)) setText(''); }}>Add comment</ActionButton>
    </section>
  );
}

function ThreadView({ desk, page, thread }: { desk: Desk; page: Page; thread: Thread }) {
  const [replying, setReplying] = useState(false);
  const [text, setText] = useState('');
  const at = { page: page.id, thread: thread.id };
  const reply = { type: 'reply', ...at, text } as const;
  const toggle = { type: thread.resolvedBy ? 'reopen' : 'resolve', ...at } as const;
  return (
    <article className="thread">
      <Said message={thread} note={thread.blocking ? `asked for changes to version ${thread.version}` : `on version ${thread.version}`} />
      {thread.replies.map((r, i) => <div key={i} className="reply"><Said message={r} note="replied" /></div>)}
      {thread.resolvedBy && <p className="hint">Resolved by {nameOf(thread.resolvedBy)}.</p>}
      {replying && !thread.resolvedBy && (
        <>
          <label className="field"><span>Reply as {nameOf(desk.me)}</span><textarea autoFocus rows={2} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <div className="row">
            <ActionButton reason={desk.why(reply)} onClick={() => { if (desk.run(reply)) { setText(''); setReplying(false); } }}>Send reply</ActionButton>
            <button className="secondary" onClick={() => setReplying(false)}>Cancel</button>
          </div>
        </>
      )}
      <div className="row">
        {!thread.resolvedBy && !replying && <button className="secondary" onClick={() => setReplying(true)}>Reply</button>}
        <ActionButton reason={desk.why(toggle)} onClick={() => desk.run(toggle)}>{thread.resolvedBy ? 'Reopen' : 'Resolve'}</ActionButton>
      </div>
    </article>
  );
}

function Said({ message, note }: { message: Message; note: string }) {
  return (
    <>
      <p className="by"><strong>{nameOf(message.by)}</strong> {note}, {fmtDate(message.at)}</p>
      <p className="said">{message.text}</p>
    </>
  );
}
