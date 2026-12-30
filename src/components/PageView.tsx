import { useEffect, useRef, useState } from 'react';
import type { Entry } from '../lib/activity';
import type { Desk } from '../lib/desk';
import { statusOf, textOf, titleOf, type Page, type Status } from '../lib/workflow';
import { Activity } from './Activity';
import { Changes } from './Changes';
import { Comments } from './Comments';
import { Editor, savedDraft, type Draft } from './Editor';
import { NextStep } from './NextStep';
import { ReviewInfo } from './ReviewInfo';
import { Wizard } from './Wizard';

const LABEL: Record<Status, string> = { draft: 'Draft', in_review: 'In review', changes_requested: 'Changes requested', approved: 'Approved', published: 'Published' };

export function PageView({ desk, page, log, draft, setDraft }: { desk: Desk; page: Page; log: Entry[]; draft?: Draft; setDraft: (d: Draft | null) => void }) {
  const [wizard, setWizard] = useState(false);
  const title = useRef<HTMLHeadingElement>(null), next = useRef<HTMLHeadingElement>(null);
  const saved = savedDraft(page);
  const current = draft ?? saved;
  const dirty = current.title !== saved.title || current.body !== saved.body || current.everyDays !== saved.everyDays;
  const cannotEdit = desk.me === page.authorId ? null : desk.why({ type: 'edit', page: page.id, ...saved });

  useEffect(() => { scrollTo(0, 0); title.current?.focus({ preventScroll: true }); }, []);
  // If the button just used has gone, carry on from the next step instead of the top of the page.
  useEffect(() => { if (document.activeElement === document.body) next.current?.focus({ preventScroll: true }); }, [desk.events, desk.me]);

  return (
    <article aria-labelledby="page-h">
      <a className="back" href="#/">Back to all pages</a>
      <div className="page-head">
        <h2 id="page-h" ref={title} tabIndex={-1}>{titleOf(page)}</h2>
        <p><strong>{LABEL[statusOf(page)]}</strong>, version {page.version}{page.live && page.live.version !== page.version ? `. Version ${page.live.version} is live` : ''}</p>
      </div>
      <div className="detail">
        <NextStep desk={desk} page={page} dirty={dirty && !cannotEdit} onSend={() => setWizard(true)} headingRef={next} />
        <div className="stack main">
          <section className="panel" aria-label="Page text">
            {page.note && page.round && <p className="note"><strong>Note to reviewers:</strong> {page.note}</p>}
            {cannotEdit ? (
              <>
                <p className="body">{textOf(page).body || 'This page is empty.'}</p>
                <p className="reason">{cannotEdit}</p>
              </>
            ) : <Editor desk={desk} page={page} draft={current} setDraft={setDraft} />}
          </section>
          <Changes page={page} me={desk.me} />
          <Comments desk={desk} page={page} />
        </div>
        <div className="stack side">
          <ReviewInfo page={page} now={desk.space.now} />
          <Activity entries={log.filter((e) => e.pageId === page.id)} />
        </div>
      </div>
      {wizard && <Wizard desk={desk} page={page} onClose={() => setWizard(false)} />}
    </article>
  );
}
