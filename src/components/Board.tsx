import { useEffect, useRef, type KeyboardEvent } from 'react';
import { columns, movedByLast, neighbour, nextStep } from '../lib/board';
import type { Desk } from '../lib/desk';
import { statusOf, titleOf } from '../lib/workflow';
import { pageHref } from '../useHashPage';
import { ActionButton } from './ActionButton';

export function Board({ desk, focusId }: { desk: Desk; focusId: string | null }) {
  const { space, me } = desk;
  const ref = useRef<HTMLDivElement>(null);
  const cols = columns(space);
  const moved = movedByLast(desk.events);
  const focusCard = (id: string | null) => id && ref.current?.querySelector<HTMLElement>(`[data-card="${id}"]`)?.focus();
  useEffect(() => { focusCard(focusId); }, []); // Coming back from a page returns to its card.

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-card]')?.dataset.card;
    const next = id && neighbour(cols, id, e.key);
    if (next) { e.preventDefault(); focusCard(next); }
  };
  const create = () => {
    const after = desk.run({ type: 'create' });
    if (after) location.hash = pageHref(after.pages.at(-1)!.id);
  };

  return (
    <section aria-labelledby="board-h">
      <div className="board-head">
        <div>
          <h2 id="board-h">Pages by stage</h2>
          <p className="hint">Open a page to work on it. Arrow keys move between pages, Enter opens one.</p>
        </div>
        <ActionButton reason={desk.why({ type: 'create' })} onClick={create}>New page</ActionButton>
      </div>
      <div className="board" ref={ref} onKeyDown={onKeyDown}>
        {cols.map((c) => (
          <section key={c.id} className="column" aria-labelledby={`col-${c.id}`}>
            <h3 id={`col-${c.id}`}>{c.label} <span className="count">{c.pages.length}</span></h3>
            {c.pages.length === 0 ? <p className="hint">{c.empty}</p> : (
              <ul>
                {c.pages.map((p) => {
                  const step = nextStep(p, space.now);
                  return (
                    <li key={p.id}>
                      <a data-card={p.id} href={pageHref(p.id)} className={`card ${moved.includes(p.id) ? 'moved' : ''}`}>
                        <strong>{titleOf(p)}</strong>
                        <span>{step.text}</span>
                        {p.live && statusOf(p) !== 'published' && <span>Version {p.live.version} is still live.</span>}
                        {step.who.includes(me) && <span className="turn">Your turn</span>}
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </section>
  );
}
