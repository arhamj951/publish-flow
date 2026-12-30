import { describe, expect, it } from 'vitest';
import { diffText, diffWords } from '../src/lib/diff';

const join = (parts: ReturnType<typeof diffWords>, skip: string) => parts.filter((p) => p.kind !== skip).map((p) => p.text).join('');

describe('diffWords', () => {
  it('marks only the words that changed', () => {
    expect(diffWords('journeys under four hours.', 'journeys under five hours.')).toEqual([
      { kind: 'same', text: 'journeys under ' }, { kind: 'del', text: 'four' }, { kind: 'add', text: 'five' }, { kind: 'same', text: ' hours.' },
    ]);
  });

  it('reads a rewritten phrase as one change', () => {
    expect(diffWords('Book by phone today.', 'Book on site today.').map((p) => p.text)).toEqual(['Book ', 'by phone', 'on site', ' today.']);
  });

  it.each([['', ''], ['', 'new text'], ['old text', ''], ['a b c', 'c b a'], ['one\n\ntwo', 'one two  three'], ['same', 'same'], ['a a a a', 'a a'], ['£200 café', '£300 café 🎉']])('can rebuild both sides: %j and %j', (a, b) => {
    const parts = diffWords(a, b);
    expect(join(parts, 'add')).toBe(a);
    expect(join(parts, 'del')).toBe(b);
  });

  it('stays quick on very long, very different text', () => {
    const a = Array.from({ length: 20_000 }, (_, i) => `a${i}`).join(' '), b = a.replaceAll('a', 'b');
    const parts = diffWords(a, b);
    expect(join(parts, 'add')).toBe(a);
    expect(join(parts, 'del')).toBe(b);
  });

  it('lists only the fields that differ', () => {
    expect(diffText({ title: 'A', body: 'x' }, { title: 'B', body: 'x' }).map((f) => f.field)).toEqual(['Title']);
    expect(diffText({ title: 'A', body: 'x' }, { title: 'A', body: 'x' })).toEqual([]);
  });
});
