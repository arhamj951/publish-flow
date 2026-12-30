/** Calendar files (RFC 5545): escaped text, CRLF line ends, and lines folded at 75 bytes. */
export interface CalendarEvent { uid: string; title: string; description: string; at: number; stamp: number; remindDaysBefore: number }

export const escapeText = (s: string) => s
  .replace(/\r\n?/g, '\n')
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
  .replace(/[\\;,]/g, '\\$&')
  .replace(/\n/g, '\\n');

const encoder = new TextEncoder();
/** Counts bytes, not characters, and never cuts a character in half. The leading space on a continuation counts too. */
export function foldLine(line: string): string {
  let out = '', size = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    if (size + bytes > 75) { out += '\r\n '; size = 1; }
    out += ch;
    size += bytes;
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const utcStamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');

export function calendarFile(e: CalendarEvent): string {
  const day = new Date(e.at);
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Publish Flow//Review dates//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${escapeText(e.uid)}`,
    `DTSTAMP:${utcStamp(e.stamp)}`,
    `DTSTART;VALUE=DATE:${localDate(day)}`,
    `DTEND;VALUE=DATE:${localDate(next)}`,
    `SUMMARY:${escapeText(e.title)}`,
    `DESCRIPTION:${escapeText(e.description)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(e.title)}`, `TRIGGER:-P${e.remindDaysBefore}D`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].map((l) => `${foldLine(l)}\r\n`).join('');
}

export const fileName = (title: string) => `${title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'page'}-review.ics`;
