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

// Sydney (a preview, 2026-12-15; scripts/cities/sydney.mjs): New Year's Eve's special event clearways, rules on their dates that run
// whatever the day (flags 1 | 2 | 32; a saved alert keeps 33), and Chatswood's sweeping bans, on Sydney's clock (UTC+11 in summer)
const nye = { weekday: '', fromhour: '15', tohour: '3', ...wk, flags: 33, dates: ['2026-12-31'] };
const military = { corridor: 'Military Road', blockside: 'Northeast side', city: 'sydney', cnn: '8779141-38867505', sideKey: 'L', leadMinutes: 30,
  nextSweepISO: '2026-12-31T04:00:00.000Z', eveningISO: '2026-12-30T09:00:00.000Z', rule: nye, rules: [nye] };
const sweep = { weekday: 'wed', fromhour: '4:30', tohour: '6:30', ...wk, flags: 0 };
const victoria = { corridor: 'Victoria Avenue', blockside: 'North side', city: 'sydney', cnn: '32561354-1842130045.1', sideKey: 'L', leadMinutes: 30,
  nextSweepISO: '2026-12-22T17:30:00.000Z', rule: sweep, rules: [sweep] };

test('Sydney is Australian too, its no parking rule a clearway that tows', () => {
  expect(CITIES.sydney).toMatchObject({ gb: true, au: true, banWord: 'Clearway', tow: 'yes' });
});

test('a New Year\'s Eve clearway: the evening before and 30 minutes before, "Clearway", 3pm to 3am, tow away, in every voice', () => {
  for (const voice of VOICES) {
    const eve = dueAlert({ ...military, voice, level: 'normal' }, {}, at('2026-12-30T09:05:00Z'));
    expect(eve.title).toBe('Clearway from 3pm tomorrow');
    expect(eve.body).toBe('Military Road (Northeast side): clearway 3pm to 3am, tow away. Move your car before then.');
    const lead = dueAlert({ ...military, voice, level: 'normal' }, {}, at('2026-12-31T03:35:00Z'));
    expect(lead.title).toBe('🚗 Move your car · ~25 min');
    expect(lead.body).toBe('Military Road (Northeast side): clearway from 3pm to 3am, tow away.');
  }
});

test('a Chatswood sweeping ban before 7am: one push the night before, a sweep, never a clearway', () => {
  const tonight = dueAlert({ ...victoria, level: 'normal' }, {}, at('2026-12-22T10:05:00Z'));
  expect(tonight.key).toBe('tonight');
  expect(`${tonight.title} ${tonight.body}`).toMatch(/4:30am/);
  expect(`${tonight.title} ${tonight.body}`).not.toMatch(/clearway|tow/i);
});

// Perth (2026-12-15; scripts/cities/perth.mjs): the CBD's clearways, most on metered kerbs paid between the peaks (a saved alert keeps
// only the clearway's rules), on Perth's clock (UTC+8 all year, no daylight saving)
const perthCw = (d) => ({ weekday: DOWS[d], fromhour: '7:30', tohour: '9', ...wk, flags: 32 });
const adelaide = { corridor: 'Adelaide Terrace', blockside: 'North side', city: 'perth', cnn: '33390901-1880162818.2', sideKey: 'L', leadMinutes: 30,
  nextSweepISO: '2026-12-15T23:30:00.000Z', eveningISO: '2026-12-15T12:00:00.000Z', rule: perthCw(3), rules: [1, 2, 3, 4, 5].map((d) => perthCw(d)) };

test('Perth is Australian too, its no parking rule a clearway that Main Roads tows', () => {
  expect(CITIES.perth).toMatchObject({ gb: true, au: true, banWord: 'Clearway', tow: 'yes', tz: 'Australia/Perth' });
});

test('a Perth clearway: "Clearway", 7:30am to 9am, tow away, the night before and 30 minutes before, in every voice', () => {
  for (const voice of VOICES) {
    const eve = dueAlert({ ...adelaide, voice, level: 'normal' }, {}, at('2026-12-15T12:05:00Z'));
    expect(eve.title).toBe('Clearway from 7:30am tomorrow');
    expect(eve.body).toBe('Adelaide Terrace (North side): clearway 7:30am to 9am, tow away. Move your car before then.');
    const lead = dueAlert({ ...adelaide, voice, level: 'normal' }, {}, at('2026-12-15T23:05:00Z'));
    expect(lead.title).toBe('🚗 Move your car · ~25 min');
    expect(lead.body).toBe('Adelaide Terrace (North side): clearway from 7:30am to 9am, tow away.');
  }
});

// Perth's loading zones (owner pick 2026-12-16): no parking for other cars in their hours, flags 32 | 1024 (a saved alert keeps both,
// api/_spot.js), worded "loading zone", never the City's clearway word, and never towed
const loadingRule = (d) => ({ weekday: DOWS[d], fromhour: '8', tohour: '18', ...wk, flags: 1056 });
const mounts = { corridor: 'Mounts Bay Road', blockside: 'Northwest side', city: 'perth', cnn: '1689191743-32958323.2', sideKey: 'L', leadMinutes: 30,
  nextSweepISO: '2026-12-16T00:00:00.000Z', eveningISO: '2026-12-15T12:00:00.000Z', rule: loadingRule(3), rules: [1, 2, 3, 4, 5, 6].map((d) => loadingRule(d)) };

test('a Perth loading zone: "Loading zone", 8am to 6pm, no tow, the night before and 30 minutes before, in every voice', () => {
  for (const voice of VOICES) {
    const eve = dueAlert({ ...mounts, voice, level: 'normal' }, {}, at('2026-12-15T12:05:00Z'));
    expect(eve.title).toBe('Loading zone from 8am tomorrow');
    expect(eve.body).toBe('Mounts Bay Road (Northwest side): loading zone 8am to 6pm. Move your car before then.');
    const lead = dueAlert({ ...mounts, voice, level: 'normal' }, {}, at('2026-12-15T23:35:00Z'));
    expect(lead.body).toBe('Mounts Bay Road (Northwest side): loading zone from 8am to 6pm.');
    expect(`${eve.title} ${eve.body} ${lead.title} ${lead.body}`).not.toMatch(/clearway|tow/i);
  }
});

// The Gold Coast (2026-12-16; scripts/cities/gold-coast.mjs): no clearways (the City publishes none, so no ban word), its no parking
// windows all loading zones', worded as Perth's, never towed, on the Gold Coast's clock (UTC+10 all year, Australia/Brisbane)
const chalkRule = (d) => ({ weekday: DOWS[d], fromhour: '9', tohour: '17', ...wk, flags: 1056 });
const chalk = { corridor: 'Chalk Street', blockside: 'North side', city: 'gold-coast', cnn: '11292949631-287473512.8', sideKey: 'L', leadMinutes: 30,
  nextSweepISO: '2026-12-15T23:00:00.000Z', eveningISO: '2026-12-15T10:00:00.000Z', rule: chalkRule(3), rules: [0, 1, 2, 3, 4, 5, 6].map((d) => chalkRule(d)) };

test('the Gold Coast is Australian, with no ban word of its own and no tow', () => {
  expect(CITIES['gold-coast']).toMatchObject({ gb: true, au: true, tow: 'no', tz: 'Australia/Brisbane' });
  expect(CITIES['gold-coast'].banWord).toBeUndefined();
});

test('a Gold Coast loading zone: "Loading zone", 9am to 5pm, no tow, the night before and 30 minutes before, in every voice', () => {
  for (const voice of VOICES) {
    const eve = dueAlert({ ...chalk, voice, level: 'normal' }, {}, at('2026-12-15T10:05:00Z'));
    expect(eve.title).toBe('Loading zone from 9am tomorrow');
    expect(eve.body).toBe('Chalk Street (North side): loading zone 9am to 5pm. Move your car before then.');
    const lead = dueAlert({ ...chalk, voice, level: 'normal' }, {}, at('2026-12-15T22:35:00Z'));
    expect(lead.body).toBe('Chalk Street (North side): loading zone from 9am to 5pm.');
    expect(`${eve.title} ${eve.body} ${lead.title} ${lead.body}`).not.toMatch(/clearway|tow|no parking/i);
  }
});

// Melbourne (2026-12-16; scripts/cities/melbourne.mjs): loading zones only, most of them metered after 4pm (a saved alert keeps only the
// loading zone's rules), worded as Perth's, never towed, on Melbourne's clock (AEDT, UTC+11, in December: daylight saving)
const lbRule = (d) => ({ weekday: DOWS[d], fromhour: '7', tohour: '16', ...wk, flags: 1056 });
const littleBourke = { corridor: 'Little Bourke Street', blockside: 'South side', city: 'melbourne', cnn: '176670229-176675254', sideKey: 'L', leadMinutes: 30,
  nextSweepISO: '2026-12-22T20:00:00.000Z', eveningISO: '2026-12-22T09:00:00.000Z', rule: lbRule(3), rules: [1, 2, 3, 4, 5].map((d) => lbRule(d)) };

test('Melbourne is Australian, with no ban word of its own and no tow, on daylight saving time', () => {
  expect(CITIES.melbourne).toMatchObject({ gb: true, au: true, tow: 'no', tz: 'Australia/Melbourne' });
  expect(CITIES.melbourne.banWord).toBeUndefined();
  expect(localHour('2026-12-22T20:00:00.000Z', 'Australia/Melbourne', 'en-AU')).toBe('7am');
});

test('a Melbourne loading zone: "Loading zone", 7am to 4pm, no tow, the night before and 30 minutes before, in every voice', () => {
  for (const voice of VOICES) {
    const eve = dueAlert({ ...littleBourke, voice, level: 'normal' }, {}, at('2026-12-22T09:05:00Z'));
    expect(eve.title).toBe('Loading zone from 7am tomorrow');
    expect(eve.body).toBe('Little Bourke Street (South side): loading zone 7am to 4pm. Move your car before then.');
    const lead = dueAlert({ ...littleBourke, voice, level: 'normal' }, {}, at('2026-12-22T19:35:00Z'));
    expect(lead.body).toBe('Little Bourke Street (South side): loading zone from 7am to 4pm.');
    expect(`${eve.title} ${eve.body} ${lead.title} ${lead.body}`).not.toMatch(/clearway|tow|no parking/i);
  }
});

// Darwin (2026-12-16; scripts/cities/darwin.mjs): its loading zones hold at all times (the never kind: no push), its paid and 1/4P bays
// take no alerts; the city is Australian, never towed, on Darwin's clock (ACST, UTC+9:30, no daylight saving)
test('Darwin is Australian, with no ban word of its own and no tow, half an hour off the hour all year', () => {
  expect(CITIES.darwin).toMatchObject({ gb: true, au: true, tow: 'no', tz: 'Australia/Darwin' });
  expect(CITIES.darwin.banWord).toBeUndefined();
  expect(localHour('2026-12-15T22:30:00.000Z', 'Australia/Darwin', 'en-AU')).toBe('8am');
  expect(localHour('2027-07-05T23:00:00.000Z', 'Australia/Darwin', 'en-AU')).toBe('8:30am');
});

// Casey (2026-12-16; scripts/cities/casey.mjs): its no parking hours are no stopping signs' and school zones' (flag 32; a school zone's
// rules on the school terms' days, flag 32: the list leaves the public holidays out), worded "no stopping" (city.json words_au.ban), never towed, on
// Melbourne's clock (AEDT, UTC+11, in summer)
const school = { weekday: '', fromhour: '8', tohour: '9:15', ...wk, flags: 32, dates: ['2027-01-27', '2027-01-28', '2027-01-29'] };
const kelburn = { corridor: 'Kelburn Road', blockside: 'East side', city: 'casey', cnn: '24391237-24391568.1', sideKey: 'R', leadMinutes: 30,
  nextSweepISO: '2027-01-26T21:00:00.000Z', eveningISO: '2027-01-26T09:00:00.000Z', rule: school, rules: [school] };

test('Casey is Australian, its no parking word "No stopping", never towed, on Melbourne\'s clock', () => {
  expect(CITIES.casey).toMatchObject({ gb: true, au: true, banWord: 'No stopping', tow: 'no', tz: 'Australia/Melbourne' });
});

test('a Casey school zone: "No stopping", 8am to 9:15am on the first school day, the night before and 30 minutes before, in every voice', () => {
  for (const voice of VOICES) {
    const eve = dueAlert({ ...kelburn, voice, level: 'normal' }, {}, at('2027-01-26T09:05:00Z'));
    expect(eve.title).toBe('No stopping from 8am tomorrow');
    expect(eve.body).toBe('Kelburn Road (East side): no stopping 8am to 9:15am. Move your car before then.');
    const lead = dueAlert({ ...kelburn, voice, level: 'normal' }, {}, at('2027-01-26T20:35:00Z'));
    expect(lead.body).toBe('Kelburn Road (East side): no stopping from 8am to 9:15am.');
    expect(`${eve.title} ${eve.body} ${lead.title} ${lead.body}`).not.toMatch(/clearway|tow|no parking|sweep/i);
  }
});
