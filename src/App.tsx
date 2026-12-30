import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity } from './components/Activity';
import { Board } from './components/Board';
import type { Draft } from './components/Editor';
import { PageView } from './components/PageView';
import { Reminders } from './components/Reminders';
import { Toolbar } from './components/Toolbar';
import { activity, lastAction } from './lib/activity';
import type { Desk } from './lib/desk';
import { nameOf } from './lib/people';
import { parseSaved, STORE } from './lib/store';
import { act, apply, check, find, replay, titleOf, undo, type Event } from './lib/workflow';
import { seed } from './seed';
import { useHashPage } from './useHashPage';

const REPO = 'https://github.com/arhamj951/publish-flow';
function load() {
  let raw: string | null = null;
  try { raw = localStorage.getItem(STORE); } catch { /* storage is blocked */ }
  return parseSaved(raw, Date.now());
}

export function App() {
  const [first] = useState(load);
  const [events, setEvents] = useState<Event[]>(first.events);
  const [me, setMe] = useState(first.viewer);
  const [drafts, setDrafts] = useState<Record<string, Draft | undefined>>({});
  const [beforeReset, setBeforeReset] = useState<{ events: Event[]; drafts: typeof drafts } | null>(null);
  const [notice, setNotice] = useState('');
  const pageId = useHashPage();
  const lastOpened = useRef<string | null>(null);

  const space = useMemo(() => replay(events), [events]);
  const log = useMemo(() => activity(events), [events]);
  const page = pageId ? find(space, pageId) : undefined;
  const last = lastAction(events, log);
  const earlier = undo(events);

  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify({ events, viewer: me })); } catch { /* full or blocked: the demo still works until reload */ } }, [events, me]);
  useEffect(() => { if (pageId) lastOpened.current = pageId; }, [pageId]);
  useEffect(() => { document.title = page ? `${titleOf(page)}, Publish Flow` : 'Publish Flow'; }, [page]);

  const desk: Desk = {
    space, events, me,
    actAs: (id) => { setMe(id); setNotice(`You are now ${nameOf(id)}.`); },
    why: (action) => check(space, me, action),
    run: (action) => {
      const r = act(space, me, action);
      if (!r.ok) { setNotice(r.reason); return null; }
      const after = apply(space, r.event);
      // Undoing a new page frees its id, so an old unsaved draft must not land on the next one.
      if (action.type === 'create') setDrafts((all) => ({ ...all, [after.pages.at(-1)!.id]: undefined }));
      setEvents([...events, r.event]);
      setNotice('');
      return after;
    },
  };

  const onUndo = () => {
    if (earlier) { setEvents(earlier); setNotice(`Undone: ${last}`); return; }
    if (!beforeReset) return;
    setEvents(beforeReset.events);
    setDrafts(beforeReset.drafts);
    setBeforeReset(null);
    setNotice('Your earlier work is back.');
  };
  const startOver = () => {
    if (earlier || Object.values(drafts).some(Boolean)) setBeforeReset({ events, drafts });
    setEvents(seed(Date.now()));
    setDrafts({});
    setMe('sara');
    setNotice('Started over with the example pages. Undo brings back what was here.');
    location.hash = '#/';
  };

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Publish Flow</h1>
          <p>Take a team handbook page from draft to published, playing every part yourself.</p>
        </div>
        <nav aria-label="Project">
          <button className="secondary" onClick={startOver}>Start over</button>
          <a className="secondary" href={REPO}>Code on GitHub</a>
          <a className="secondary" href="https://arhamj951.github.io/">By Arham Jamshaid</a>
        </nav>
      </header>

      <Toolbar desk={desk} canUndo={!!(earlier || beforeReset)} onUndo={onUndo} status={notice || last || 'Your last action shows here, and you can undo it.'} />

      <main>
        {page ? (
          <PageView key={page.id} desk={desk} page={page} log={log} draft={drafts[page.id]} setDraft={(d) => setDrafts((all) => ({ ...all, [page.id]: d ?? undefined }))} />
        ) : pageId ? (
          <section className="panel">
            <h2>That page isn't here</h2>
            <p>It may have been undone or cleared by starting over.</p>
            <a className="secondary" href="#/">See all pages</a>
          </section>
        ) : (
          <>
            <Board desk={desk} focusId={lastOpened.current} />
            <div className="below">
              <Reminders space={space} />
              <Activity entries={log} showPages />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
