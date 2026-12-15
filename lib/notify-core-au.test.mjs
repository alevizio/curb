// Australian alerts (Brisbane: city.json languages ['en-AU'], lib/cities.js gb and au): every push of an Australian city's watch reads
// as its page does (lib/i18n-gb.js 'en-AU'): "8:30am" (the owner's pick, 2026-12-15, through CURB_GB.CLOCK_SEP), dates day first,
// and its no parking rule in the City's own word (city.json words_au.ban: "Clearway"), with "tow away" where the City tows. Britain's
// pushes stay as they were. Frozen clocks, no store.
import { test, expect } from 'vitest';
import { CITIES } from './cities.js';
import { dueAlert, plannedTimeline, renderOne, timerCopy, sweepWhen, localHour, VALID_LEVELS } from './notify-core.js';

const VOICES = ['cheeky', 'drill', 'deadpan'];
const at = (iso) => Date.parse(iso);
const wk = { week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
// a clearway Monday to Friday 7:30 to 9:30am (flags 34: 2 | 32; a saved alert keeps 32), and one from 6:30am
const CLEARWAY = (d, from = '7:30') => ({ weekday: DOWS[d], fromhour: from, tohour: '9:30', ...wk, flags: 32 });
// Brisbane is UTC+10 all year. Wednesday 16 December 2026, 7:30am; its eve push from Tuesday 8pm, its lead from 7am
const side = { corridor: 'Newnham Road', blockside: 'Northwest side', city: 'brisbane', cnn: '13879357127-82221247', sideKey: 'R', leadMinutes: 30,
  nextSweepISO: '2026-12-15T21:30:00.000Z', eveningISO: '2026-12-15T10:00:00.000Z', rule: CLEARWAY(3), rules: [1, 2, 3, 4, 5].map((d) => CLEARWAY(d)) };
const early = { ...side, nextSweepISO: '2026-12-15T20:30:00.000Z', rule: CLEARWAY(3, '6:30'), rules: [1, 2, 3, 4, 5].map((d) => CLEARWAY(d, '6:30')) };

test('Brisbane is an Australian city, its no parking rule a clearway that tows; Camden stays British', () => {
  expect(CITIES.brisbane).toMatchObject({ gb: true, au: true, banWord: 'Clearway', tow: 'yes' });
  expect(CITIES.camden.au).toBeUndefined();
});

test('the clock as Brisbane writes it, "6:30am", and Britain\'s still "6.30am"', () => {
  expect(localHour('2026-12-15T20:30:00.000Z', 'Australia/Brisbane', 'en-AU')).toBe('6:30am');
  expect(localHour('2026-12-15T21:00:00.000Z', 'Australia/Brisbane', 'en-AU')).toBe('7am');
  expect(localHour('2026-12-16T06:30:00.000Z', 'Europe/London', 'en-GB')).toBe('6.30am');
});

test('a clearway side: "Clearway", its hours and "tow away", the night before and 30 minutes before, in every voice', () => {
  for (const voice of VOICES) {
    const eve = dueAlert({ ...side, voice, level: 'normal' }, {}, at('2026-12-15T10:05:00Z'));
    expect(eve.title).toBe('Clearway from 7:30am tomorrow');
    expect(eve.body).toBe('Newnham Road (Northwest side): clearway 7:30am to 9:30am, tow away. Move your car before then.');
    const lead = dueAlert({ ...side, voice, level: 'normal' }, {}, at('2026-12-15T21:05:00Z'));
    expect(lead.title).toBe('🚗 Move your car · ~25 min');
    expect(lead.body).toBe('Newnham Road (Northwest side): clearway from 7:30am to 9:30am, tow away.');
  }
  // one before 7am: a single push at 9pm the night before
  expect(plannedTimeline({ ...early, level: 'normal' })).toEqual([{ key: 'tonight', tag: 'curb-sweep', fireAtISO: '2026-12-15T11:00:00.000Z',
    title: 'Move your car tonight', body: 'Newnham Road (Northwest side): clearway 6:30am to 9:30am, tow away.' }]);
});

test('every planned push, at every level and voice, is Australian: no American date or clock, never a sweep', () => {
  for (const voice of VOICES) for (const level of VALID_LEVELS) {
    const all = [side, early].flatMap((s) => [...plannedTimeline({ ...s, voice, level }), renderOne({ ...s, voice, level }, 'lead'), renderOne({ ...s, voice, level }, 'eve')]);
    for (const p of all) {
      expect(`${p.title} ${p.body}`).not.toMatch(/\d ?(AM|PM)\b|\b\d{1,2}\/\d{1,2}\b|\d\.\d\dam/);
      expect(`${p.title} ${p.body}`).not.toMatch(/sweep|truck/i);
    }
  }
});

test('the next one named day first, the timer\'s end on Brisbane\'s clock', () => {
  expect(sweepWhen(at('2026-12-15T20:30:00Z'), early)).toBe('Wed 16 Dec, 6:30am');
  expect(timerCopy({ ...side, kind: 'timer', endsISO: '2026-12-16T05:40:00.000Z', mins: 120 }))
    .toEqual({ title: '⏱ Time\'s almost up', body: 'Your 2 hours on Newnham Road end at 3:40pm.' });
});
