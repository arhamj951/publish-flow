import { describe, expect, it } from 'vitest';
import { calendarFile, escapeText, fileName, foldLine } from '../src/lib/ics';

const bytes = (s: string) => new TextEncoder().encode(s).length;
const unfold = (s: string) => s.replace(/\r\n /g, '');
const make = (title: string, description = 'x') => calendarFile({ uid: 'e1-check@publish-flow', title, description, at: new Date(2026, 11, 31, 12).getTime(), stamp: Date.UTC(2026, 0, 2, 3, 4, 5, 6), remindDaysBefore: 3 });

describe('calendar files', () => {
  it('escapes commas, semicolons, backslashes and every kind of line break', () => {
    expect(escapeText('a, b; c\\d\ne\r\nf\rg')).toBe('a\\, b\\; c\\\\d\\ne\\nf\\ng');
    expect(escapeText('tab\there: "ok"')).toBe('tab here: "ok"');
  });

  it('folds at 75 bytes without splitting a character', () => {
    expect(foldLine('x'.repeat(75))).toBe('x'.repeat(75));
    expect(foldLine('x'.repeat(76))).toBe(`${'x'.repeat(75)}\r\n x`);
    for (const line of ['é'.repeat(200), `ab${'🎉'.repeat(60)}`, 'word '.repeat(80)]) {
      const folded = foldLine(line);
      expect(folded.split('\r\n').every((l) => bytes(l) <= 75)).toBe(true);
      expect(unfold(folded)).toBe(line);
      expect(folded).not.toContain('\uFFFD');
    }
  });

  it('writes one all-day event, ending the next day even over new year', () => {
    const file = make('Check: Security, basics');
    expect(file.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(file.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    const lines = unfold(file).split('\r\n');
    expect(lines).toEqual(expect.arrayContaining(['UID:e1-check@publish-flow', 'DTSTAMP:20260102T030405Z', 'DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270101', 'SUMMARY:Check: Security\\, basics', 'TRIGGER:-P3D']));
    expect(lines.filter((l) => l.startsWith('BEGIN:')).length).toBe(lines.filter((l) => l.startsWith('END:')).length);
  });

  it('cannot be broken out of by a page title', () => {
    expect(unfold(make('x\r\nEND:VEVENT')).split('\r\n').filter((l) => l === 'END:VEVENT')).toHaveLength(1);
  });

  it('makes a safe file name', () => {
    expect(fileName('On-call: rota / 2026')).toBe('on-call-rota-2026-review.ics');
    expect(fileName('???')).toBe('page-review.ics');
  });
});
