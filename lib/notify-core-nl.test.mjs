// lib/notify-core.js for a watch turned on from a Dutch page (spot.lang 'nl': Amsterdam, Den Haag, Gent): its pushes in the
// page's Dutch ("je", "9:00–18:30", "di 15 dec"), a permit rule (flag 256) as its sign says it, Belgium's words for Gent's
// watches; English watches of the same cities, and every other city's, unchanged.
import { readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
import { CITIES } from './cities.js';
import { dueAlert, renderOne, movedCopy, sweepWhen, timerCopy, fineIn, nlClock, VALID_LEVELS, VALID_VOICES } from './notify-core.js';

const at = (iso) => Date.parse(iso);
const rule = (d, from, to, flags) => ({ weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d], fromhour: String(from), tohour: String(to),
  week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags });
// Wed Dec 16 2026, 9:00 in Amsterdam (UTC+1): permit holders only 9:00 to 18:30 on Robert Kochplantsoen
const permit = rule(3, 9, '18:30', 289);
const AMS = (over = {}) => ({ corridor: 'Robert Kochplantsoen', blockside: 'Northeast side', city: 'amsterdam', cnn: 'n248369051', sideKey: 'L',
  leadMinutes: 30, level: 'normal', voice: 'cheeky', rule: permit, rules: [permit], lang: 'nl', nextSweepISO: '2026-12-16T08:00:00.000Z', ...over });

test('the Dutch cities are configured, Gent as Flemish', () => {
  expect(CITIES.amsterdam.tz).toBe('Europe/Amsterdam');
  expect(CITIES.gent.dialect).toBe('nl-BE');
  expect(CITIES.amsterdam.dialect).toBeUndefined();
});

test('a permit rule\'s pushes in Dutch, the same words in every voice', () => {
  for (const level of VALID_LEVELS) for (const voice of VALID_VOICES) {
    const p = dueAlert(AMS({ level, voice }), {}, at('2026-12-16T07:40:00Z'));   // 8:40, 20 minutes before
    expect(p, `${level} ${voice}`).toMatchObject({ key: 'lead', title: '🚗 Verplaats je auto · ~20 min',
      body: 'Robert Kochplantsoen (noordoostkant): alleen vergunninghouders 9:00–18:30.' });
  }
  const eve = renderOne(AMS(), 'eve');
  expect(eve.title).toBe('Alleen vergunninghouders vanaf 9:00 morgen');
  expect(eve.body).toBe('Robert Kochplantsoen (noordoostkant): alleen vergunninghouders 9:00–18:30. Geen vergunning? Zet je auto daarvoor weg.');
});

test('a loading bay\'s hours say "parkeerverbod"; an English watch of the same side stays English', () => {
  const load = rule(3, 7, 19, 33);
  expect(renderOne(AMS({ rule: load, rules: [load], nextSweepISO: '2026-12-16T06:00:00.000Z' }), 'eve'))
    .toMatchObject({ title: 'Parkeerverbod vanaf 7:00 morgen', body: 'Robert Kochplantsoen (noordoostkant): parkeerverbod 7:00–19:00. Zet je auto daarvoor weg.' });
  expect(renderOne(AMS({ lang: undefined, rule: load, rules: [load], nextSweepISO: '2026-12-16T06:00:00.000Z' }), 'eve').title).toBe('No parking from 7 AM tomorrow');
});

test('Gent\'s watches in Belgium\'s words: its residents\' bays, towing', () => {
  const r = rule(3, 9, 19, 289);
  const g = { corridor: 'Veldstraat', blockside: 'North side', city: 'gent', cnn: 'WEGO000001', sideKey: 'L', leadMinutes: 30, level: 'normal', voice: 'cheeky',
    rule: r, rules: [r], lang: 'nl', nextSweepISO: '2026-12-16T08:00:00.000Z' };
  const eve = renderOne(g, 'eve');
  expect(eve.title).toBe('Alleen bewoners vanaf 9:00 morgen');
  expect(eve.body).toMatch(/^Veldstraat \(noordkant\): alleen bewoners 9:00–19:00\. Geen bewonerskaart\? Zet je wagen daarvoor weg\./);
  expect(dueAlert(g, {}, at('2026-12-16T07:40:00Z')).title).toBe('🚗 Verplaats je wagen · ~20 min');
});

// A watch saved from a Dutch page carries lang 'nl' (scripts/cities/city-page.mjs: <html lang> "nl", or "nl-BE" in Belgium), so its
// pushes come in Dutch, Belgium's words for Gent and Brussels; the same page in English saves none, Brussels's in French 'fr'
test('a save from a Dutch page carries lang "nl", and its push comes in Dutch', () => {
  const r = rule(3, 9, 19, 289);
  for (const [id, lang, be] of [['amsterdam', 'nl', false], ['den-haag', 'nl', false], ['gent', 'nl-BE', true], ['brussels', 'nl-BE', true]]) {
    const html = readFileSync(new URL(`../${id}.html`, import.meta.url), 'utf8');
    const saves = html.match(/\(\(l\)=>\['fr','es','nl'\]\.includes\(l\)\?\{lang:l\}:\{\}\)\(\(document\.documentElement\?\.lang\|\|''\)\.slice\(0,2\)\)/g) || [];
    expect(saves.length, `${id}: a watch, its test, the timer and "I moved my car"`).toBe(4);
    const saved = (l) => new Function('document', `return ${saves[0]};`)({ documentElement: { lang: l } });   // the page's own code
    expect([saved(lang), saved('en')], id).toEqual([{ lang: 'nl' }, {}]);
    if (id === 'brussels') expect(saved('fr')).toEqual({ lang: 'fr' });
    const eve = renderOne({ corridor: 'Rue X', blockside: 'North side', city: id, cnn: '1', sideKey: 'L', leadMinutes: 30, level: 'normal', voice: 'cheeky',
      rule: r, rules: [r], nextSweepISO: '2026-12-16T08:00:00.000Z', ...saved(lang) }, 'eve');
    expect(eve.title, id).toBe(`Alleen ${be ? 'bewoners' : 'vergunninghouders'} vanaf 9:00 morgen`);
    expect(eve.body, id).toMatch(be ? /Geen bewonerskaart\? Zet je wagen daarvoor weg\.$/ : /Geen vergunning\? Zet je auto daarvoor weg\.$/);
  }
});

test('the clock, dates, money, the timer and "I moved my car" in Dutch', () => {
  expect([nlClock(9), nlClock(18.5), nlClock(0)]).toEqual(['9:00', '18:30', '0:00']);
  expect(sweepWhen(at('2026-12-15T08:30:00Z'), { city: 'amsterdam', lang: 'nl' })).toBe('di 15 dec, 9:30');
  expect(fineIn('€75.70', 'nl')).toBe('€\u00a075,70');
  expect(timerCopy({ city: 'amsterdam', lang: 'nl', corridor: 'Prinsengracht', mins: 120, endsISO: '2026-12-15T14:40:00Z' }))
    .toEqual({ title: '⏱ Je tijd is bijna om', body: 'Je parkeertijd van 2 uur op Prinsengracht loopt af om 15:40.' });
  expect(movedCopy('muted', AMS(), { left: 1, next: at('2026-12-17T08:00:00Z') }))
    .toEqual({ title: 'Genoteerd', body: 'Geen meldingen meer voor Robert Kochplantsoen (noordoostkant) deze keer. Volgende keer: do 17 dec, 9:00.' });
  expect(movedCopy('over', AMS()).title).toBe('Dat is voorbij');
});
