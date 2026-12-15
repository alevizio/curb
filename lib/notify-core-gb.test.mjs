// British alerts (Camden: city.json languages ['en-GB'], lib/cities.js gb): every push of a British city's watch reads as its page
// does (lib/i18n-gb.js): "8.30am", dates day first ("Wed 16 Dec"), "permit holders only" for a permit rule (flag 256), whatever page
// saved the watch; the watch carries no field. American English stays as it was for every other city. Frozen clocks, no store.
import { test, expect } from 'vitest';
import { CITIES } from './cities.js';
import { dueAlert, plannedTimeline, renderOne, timerCopy, movedCopy, sweepWhen, localHour, gbClock, VALID_LEVELS } from './notify-core.js';
import { sanitizeSpot, sanitizeRules } from '../api/_spot.js';

const VOICES = ['cheeky', 'drill', 'deadpan'];
const at = (iso) => Date.parse(iso);
const wk = { week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
// permit holders only, Monday to Friday 8.30am to 6.30pm (data flags 288: 32 | 256), and a loading bay's hours (32)
const PERMIT = (d) => ({ weekday: DOWS[d], fromhour: '8:30', tohour: '18:30', ...wk, flags: 288 });
const LOADING = (d) => ({ weekday: DOWS[d], fromhour: '8:30', tohour: '18:30', ...wk, flags: 32 });
// London is on GMT in December. Wednesday 16 December 2026, 8.30am; its eve push from Tuesday 8pm, its lead from 8am
const side = { corridor: 'Prince Albert Road', blockside: 'North side', city: 'camden', cnn: 'o1-2', sideKey: 'L', leadMinutes: 30,
  nextSweepISO: '2026-12-16T08:30:00.000Z', eveningISO: '2026-12-15T20:00:00.000Z' };
const PERMIT_SIDE = { ...side, rule: PERMIT(3), rules: [1, 2, 3, 4, 5].map(PERMIT) };
const LOADING_SIDE = { ...side, blockside: 'South side', rule: LOADING(3), rules: [1, 2, 3, 4, 5].map(LOADING) };

test('Camden is a British city; the American ones are not', () => {
  expect(CITIES.camden.gb).toBe(true);
  expect(CITIES.austin.gb).toBeUndefined();
  expect(CITIES.sf.gb).toBeUndefined();
});

test('the clock as UK signs write it', () => {
  expect([8.5, 18.5, 0, 12, 24, 9, 21.75].map(gbClock)).toEqual(['8.30am', '6.30pm', 'midnight', 'noon', 'midnight', '9am', '9.45pm']);
  expect(localHour('2026-12-16T08:30:00.000Z', 'Europe/London', 'en-GB')).toBe('8.30am');
  expect(localHour('2026-07-16T07:30:00.000Z', 'Europe/London', 'en-GB')).toBe('8.30am');   // British Summer Time
  expect(localHour('2026-12-16T08:30:00.000Z', 'Europe/London')).toBe('8:30 AM');   // American unless asked
});

test('a permit side: "permit holders only", the night before and 30 minutes before, in every voice', () => {
  for (const voice of VOICES) {
    const eve = dueAlert({ ...PERMIT_SIDE, voice, level: 'normal' }, {}, at('2026-12-15T20:05:00Z'));
    expect(eve.title).toBe('Permit holders only from 8.30am tomorrow');
    expect(eve.body).toBe('Prince Albert Road (North side): permit holders only 8.30am to 6.30pm. Without a permit, move your car before then.');
    const lead = dueAlert({ ...PERMIT_SIDE, voice, level: 'normal' }, {}, at('2026-12-16T08:05:00Z'));
    expect(lead.title).toBe('🚗 Move your car · ~25 min');
    expect(lead.body).toBe('Prince Albert Road (North side): permit holders only from 8.30am to 6.30pm.');
  }
});

test('a loading side: "no parking", British clock', () => {
  const eve = dueAlert({ ...LOADING_SIDE, level: 'normal' }, {}, at('2026-12-15T20:05:00Z'));
  expect(eve.title).toBe('No parking from 8.30am tomorrow');
  expect(eve.body).toBe('Prince Albert Road (South side): no parking 8.30am to 6.30pm. Move your car before then.');
});

test('every planned push, at every level and voice, is British: no American date or clock, never a sweep', () => {
  for (const voice of VOICES) for (const level of VALID_LEVELS) for (const s of [PERMIT_SIDE, LOADING_SIDE]) {
    const all = [...plannedTimeline({ ...s, voice, level }), renderOne({ ...s, voice, level }, 'lead'), renderOne({ ...s, voice, level }, 'eve')];
    for (const p of all) {
      expect(`${p.title} ${p.body}`).not.toMatch(/\d(:\d{2})? ?(AM|PM)\b|\b\d{1,2}\/\d{1,2}\b/);
      expect(`${p.title} ${p.body}`).not.toMatch(/sweep|truck/i);
    }
  }
});

test('"I moved my car", the next one named day first; the timer\'s end on the British clock', () => {
  expect(sweepWhen(at('2026-12-16T08:30:00Z'), PERMIT_SIDE)).toBe('Wed 16 Dec, 8.30am');
  expect(movedCopy('muted', PERMIT_SIDE, { left: 1, next: at('2026-12-17T08:30:00Z') }))
    .toEqual({ title: 'Got it', body: 'No more alerts for Prince Albert Road (North side) this restriction. Next restriction: Thu 17 Dec, 8.30am.' });
  expect(movedCopy('over', PERMIT_SIDE).title).toBe('That restriction is over');
  expect(timerCopy({ ...side, kind: 'timer', endsISO: '2026-12-15T15:40:00.000Z', mins: 120 }))
    .toEqual({ title: '⏱ Time\'s almost up', body: 'Your 2 hours on Prince Albert Road end at 3.40pm.' });
});

test('an American city reads as before: Austin\'s no parking hours', () => {
  const austin = { corridor: 'Amy Cir', blockside: 'East side', city: 'austin', cnn: '2010279', sideKey: 'R', leadMinutes: 30, level: 'normal',
    rule: { weekday: 'wed', fromhour: '8', tohour: '16', ...wk, flags: 33 }, rules: [{ weekday: 'wed', fromhour: '8', tohour: '16', ...wk, flags: 33 }],
    nextSweepISO: '2026-12-16T14:00:00.000Z', eveningISO: '2026-12-16T02:00:00.000Z' };
  const eve = dueAlert(austin, {}, at('2026-12-16T02:05:00Z'));
  expect(eve.title).toBe('No parking from 8 AM tomorrow');
  expect(sweepWhen(at('2026-12-16T14:00:00Z'), austin)).toBe('Wed 12/16, 8 AM');
});

test('a saved watch keeps the permit flag (256), and the spot no language: its city says it', () => {
  expect(sanitizeRules([PERMIT(3)])[0].flags).toBe(288);
  expect(sanitizeRules([{ ...PERMIT(3), flags: 288 | 128 | 2 }])[0].flags).toBe(288);   // paid and tow flags are never stored
  const s = sanitizeSpot({ ...PERMIT_SIDE, lang: 'en-GB', multi: 1 });
  expect(s.lang).toBeUndefined();
  expect(s.rules.every((r) => r.flags === 288)).toBe(true);
});
