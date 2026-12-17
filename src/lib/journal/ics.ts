// A daily calendar reminder for when tonight's page opens. Works with any
// phone's calendar, no notifications setup needed. Pure (except downloadIcs).

function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n');
}

function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function buildNightlyIcs(opts: { hhmm: string; url: string; startDate: string; now?: Date; uid?: string }): string {
  const [h, m] = opts.hhmm.split(':');
  const uid = opts.uid ?? `night-journal-${Math.random().toString(36).slice(2, 10)}@lexcore`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LexCore//Night Journal//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${utcStamp(opts.now ?? new Date())}`,
    // Floating local time: the phone shows it at this clock time wherever it is
    `DTSTART:${opts.startDate.replace(/-/g, '')}T${h.padStart(2, '0')}${m.padStart(2, '0')}00`,
    'DURATION:PT10M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:🌙 Night Journal',
    `DESCRIPTION:${escapeText(`Tonight's page is open. ${opts.url}`)}`,
    `URL:${opts.url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText("Tonight's page is open")}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n') + '\r\n';
}

export function downloadIcs(text: string, filename = 'night-journal.ics') {
  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
