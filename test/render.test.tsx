import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Board } from '../src/components/Board';
import { PageView } from '../src/components/PageView';
import { activity } from '../src/lib/activity';
import type { Desk } from '../src/lib/desk';
import { PEOPLE } from '../src/lib/people';
import { check, replay, titleOf } from '../src/lib/workflow';
import { seed } from '../src/seed';
import { NOW } from './helpers';

const events = seed(NOW), space = replay(events);
const desk = (me: string): Desk => ({ space, events, me, actAs: () => {}, why: (a) => check(space, me, a), run: () => null });
const view = (me: string, title: string) => renderToStaticMarkup(<PageView desk={desk(me)} page={space.pages.find((p) => titleOf(p) === title)!} log={activity(events)} setDraft={() => {}} />);

describe('what each person sees', () => {
  it.each(PEOPLE.map((p) => [p.name, p.id]))('%s can open the board and every page', (_, me) => {
    expect(renderToStaticMarkup(<Board desk={desk(me)} focusId={null} />)).toContain('Your turn');
    for (const p of space.pages) expect(view(me, titleOf(p))).toContain('Next step');
  });

  it('shows the reason beside anything that is not allowed', () => {
    const html = view('sara', 'Parental leave');
    expect(html).toContain('Only the publisher, Nadia, can publish.');
    expect(html).toContain('aria-disabled="true"');
  });

  it('shows a reviewer what changed since they approved', () => {
    const html = view('omar', 'Booking travel');
    expect(html).toContain('Since Omar approved version 1');
    expect(html).toMatch(/<del>.*four<\/del><ins>.*five<\/ins>/);
  });
});
