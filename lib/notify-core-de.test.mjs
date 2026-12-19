// German alerts (Basel): a watch turned on from a page showing German (lib/i18n-de.js sets <html lang="de-CH">; the city page puts
// lang:'de' in the spot it saves) gets every push in German, in Switzerland's words for a Swiss city (parkieren, Busse, ss for ß,
// "18.30 Uhr"), and Germany's for a city that isn't ("parken", "Straße", "18:30 Uhr"). A watch without it reads exactly as before.
// Basel's Blue Zone and paid sides have no alerts: the watches here are made up on Basel's clock, a no parking rule and a sweep.
import { test, expect, vi, afterEach } from 'vitest';
import './fixtures/city-swiss-german.mjs';   // a Swiss German city (Basel's id, Geneva's facts) while Basel stays on its branch
import { dueAlert, plannedTimeline, timerCopy, movedCopy, sweepWhen, localHour, deClock, fineIn, renderOne } from './notify-core.js';
import { sanitizeSpot, sanitizeTimer } from '../api/_spot.js';

afterEach(() => { vi.useRealTimers(); });
const VOICES = ['cheeky', 'drill', 'deadpan'];
const at = (iso) => Date.parse(iso);
const wk = { week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
// a no parking rule (flag 32) Monday to Saturday 7 to 20 on Steinenvorstadt's east side, and a sweep on Tuesday 8 to 12
const BAN = { weekday: 'tue', fromhour: '7', tohour: '20', ...wk, flags: 32 };
const SWEEP = { weekday: 'tue', fromhour: '8', tohour: '12', ...wk, flags: 0 };
const base = { corridor: 'Steinenvorstadt', blockside: 'East side', city: 'basel', cnn: 'o1-2', sideKey: 'L', leadMinutes: 30 };
// Tue 22 Dec 2026: 7 AM in Basel is 06:00Z; the evening before at 8 PM is 19:00Z
const BANW = { ...base, rule: BAN, rules: [BAN], nextSweepISO: '2026-12-22T06:00:00.000Z', eveningISO: '2026-12-21T19:00:00.000Z', morningISO: '2026-12-22T04:00:00.000Z' };
const DAYW = { ...base, rule: SWEEP, rules: [SWEEP], nextSweepISO: '2026-12-22T07:00:00.000Z', eveningISO: '2026-12-21T19:00:00.000Z', morningISO: '2026-12-22T05:00:00.000Z' };
const T = { eve: at('2026-12-21T19:05:00Z'), banLead: at('2026-12-22T05:40:00Z'), morn: at('2026-12-22T05:05:00Z'), lead: at('2026-12-22T06:40:00Z') };
const ENGLISH = /\b(the|tow|towed|tickets?|sweeps?|swept|sweeping|move|tonight|side|street cleaning|car|minutes|parking)\b|\b(AM|PM)\b|\d:\d\d/i;
const GERMAN = /\b(Auto|Parkverbot|Reinigung|Strassenreinigung|wegfahren|Busse|Uhr|morgen|heute)\b/;
function german(p, label) {
  expect(p, label).toBeTruthy();
  const text = `${p.title} ${p.body}`;
  expect(text, label).toMatch(GERMAN);
  expect(text, label).not.toMatch(ENGLISH);
  expect(text, label).not.toMatch(/ß/);   // Switzerland writes ss
  expect(text, label).not.toMatch(/ - |—|<\/?(i|em)>|\*/);   // no dashes as punctuation, no italics
  expect(p.body.length, `${label} body`).toBeLessThan(178);
}

test('Basel: every push in every voice reads in German, Switzerland\'s words and clock', () => {
  for (const voice of VOICES) {
    const s = (level, w) => ({ ...w, voice, level, lang: 'de' });
    german(dueAlert(s('normal', DAYW), {}, T.eve), `${voice} eve`);
    german(dueAlert(s('intense', DAYW), {}, T.morn), `${voice} morn`);
    german(dueAlert(s('normal', DAYW), {}, T.lead), `${voice} lead`);
    german(dueAlert(s('intense', DAYW), {}, T.lead), `${voice} lead, loud`);
    german(dueAlert(s('normal', BANW), {}, T.eve), `${voice} no parking, eve`);
    german(dueAlert(s('normal', BANW), {}, T.banLead), `${voice} no parking, lead`);
  }
  expect(dueAlert({ ...BANW, voice: 'cheeky', level: 'normal', lang: 'de' }, {}, T.eve)).toMatchObject({
    title: 'Parkverbot morgen ab 7\u00a0Uhr', body: 'Steinenvorstadt (Ostseite): Parkverbot 7–20\u00a0Uhr. Fahr das Auto vorher weg. Es kann abgeschleppt werden.' });
  expect(dueAlert({ ...DAYW, voice: 'cheeky', level: 'normal', lang: 'de' }, {}, T.eve)).toMatchObject({
    title: '🧹 Morgen Strassenreinigung', body: 'Steinenvorstadt (Ostseite): Reinigung um 8\u00a0Uhr. Fahr das Auto heute Abend weg und spar dir den Stress.' });
  expect(dueAlert({ ...DAYW, voice: 'cheeky', level: 'intense', lang: 'de' }, {}, T.lead).body)
    .toBe('Steinenvorstadt (Ostseite): Reinigung um 8\u00a0Uhr. Letzte einfache Chance, einer Busse von CHF\u00a040 zu entgehen.');
  // the same watch without the page's language reads exactly as before, in English
  expect(dueAlert({ ...BANW, voice: 'cheeky', level: 'normal' }, {}, T.eve).title).toBe('No parking from 7 AM tomorrow');
});

test('the plan is the English one, worded in German', () => {
  for (const level of ['light', 'normal', 'intense']) {
    expect(plannedTimeline({ ...DAYW, level, lang: 'de' }).map((p) => [p.key, p.fireAtISO])).toEqual(plannedTimeline({ ...DAYW, level }).map((p) => [p.key, p.fireAtISO]));
    for (const p of plannedTimeline({ ...DAYW, level, lang: 'de' })) german(p, `planned ${level}/${p.key}`);
  }
});

test('German times, dates, money, "I moved my car" and the parking timer', () => {
  expect(deClock(8)).toBe('8\u00a0Uhr'); expect(deClock(18.5)).toBe('18.30\u00a0Uhr'); expect(deClock(18.5, false)).toBe('18:30\u00a0Uhr');
  expect(localHour('2026-12-22T17:30:00.000Z', 'Europe/Zurich', 'de-CH')).toBe('18.30\u00a0Uhr');
  expect(localHour('2026-12-22T17:30:00.000Z', 'Europe/Zurich', 'de')).toBe('18:30\u00a0Uhr');
  expect(fineIn('CHF 40', 'de')).toBe('CHF\u00a040');
  expect(fineIn('€100', 'de')).toBe('100\u00a0€');
  expect(fineIn('CHF 40')).toBe('CHF 40');   // English: as written
  const spot = { ...BANW, lang: 'de' };
  expect(sweepWhen(at('2026-12-22T06:00:00Z'), spot)).toBe('Di 22.12., 7\u00a0Uhr');
  expect(movedCopy('muted', spot, { left: 1, next: at('2026-12-23T06:00:00Z') }))
    .toEqual({ title: 'Notiert', body: 'Keine Benachrichtigungen mehr für Steinenvorstadt (Ostseite) für diesen Termin. Nächster Termin: Mi 23.12., 7\u00a0Uhr.' });
  expect(movedCopy('muted', spot, { left: 0 }).title).toBe('Erledigt');
  expect(movedCopy('cleared', spot).body).toBe('CURB benachrichtigt dich dort, wo du als Nächstes parkierst.');
  expect(movedCopy('muted', { ...BANW }, { left: 1 }).title).toBe('Got it');   // an English watch as before
  const t = { kind: 'timer', city: 'basel', corridor: 'Steinenvorstadt', endsISO: '2026-12-15T14:40:00.000Z', lang: 'de' };
  expect(timerCopy({ ...t, mins: 60 })).toEqual({ title: '⏱ Deine Zeit ist bald um', body: 'Deine Parkzeit von 1 Stunde endet um 15.40\u00a0Uhr: Steinenvorstadt.' });
  expect(timerCopy({ ...t, mins: 120 }).body).toBe('Deine Parkzeit von 2 Stunden endet um 15.40\u00a0Uhr: Steinenvorstadt.');
  expect(timerCopy({ ...t, mins: 90 }).body).toBe('Deine Parkzeit von 1,5 Stunden endet um 15.40\u00a0Uhr: Steinenvorstadt.');   // a decimal comma; francs alone take a point
  expect(timerCopy({ ...t, paid: 1 }).body).toBe('Deine Parkzeit endet um 15.40\u00a0Uhr: Steinenvorstadt.');
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
  expect(sanitizeTimer({ ...t, mins: 60 })).toMatchObject({ lang: 'de' });
});

test('a German watch on a city that isn\'t Swiss gets Germany\'s words and clock (the dialect a city in Germany will have)', () => {
  // Barcelona stands in for a city in Germany: its dialect is Spain's, not de-CH
  const w = { ...BANW, city: 'barcelona', voice: 'cheeky', level: 'normal', lang: 'de', nextSweepISO: '2026-12-22T06:00:00.000Z' };
  const p = renderOne(w, 'eve', { level: 'normal', voice: 'cheeky' });
  expect(p.title).toBe('Parkverbot morgen ab 7\u00a0Uhr');
  const d = renderOne({ ...DAYW, city: 'barcelona', lang: 'de' }, 'eve', { level: 'normal', voice: 'cheeky' });
  expect(d.title).toBe('🧹 Morgen Straßenreinigung');
  expect(timerCopy({ kind: 'timer', city: 'barcelona', corridor: 'Carrer de Mallorca', endsISO: '2026-12-15T14:40:00.000Z', lang: 'de', mins: 90 }).body)
    .toBe('Deine Parkzeit von 1,5 Stunden endet um 15:40\u00a0Uhr: Carrer de Mallorca.');
});

test('a saved watch keeps the German', () => {
  const s = sanitizeSpot({ ...BANW, lang: 'de', level: 'normal', voice: 'cheeky' });
  expect(s.lang).toBe('de');
  expect(sanitizeSpot({ ...BANW, lang: 'de-CH' }).lang).toBeUndefined();   // the page saves 'de', its <html lang> cut to two letters
});

test('Austria\'s German (de-AT): the clock with a dot as wien.gv.at writes it, the euro sign first as the HANDYPARKEN app\'s tariff writes it', () => {
  expect(localHour('2026-12-22T17:30:00.000Z', 'Europe/Vienna', 'de-AT')).toBe('18.30\u00a0Uhr');
  expect(localHour('2026-12-22T07:00:00.000Z', 'Europe/Vienna', 'de-AT')).toBe('8\u00a0Uhr');
  expect(fineIn('€50', 'de-AT')).toBe('€\u00a050');
  expect(fineIn('€1.70', 'de-AT')).toBe('€\u00a01,70');
  expect(fineIn('€1,200', 'de-AT')).toBe('€\u00a01.200');
  expect(fineIn('CHF 40', 'de-AT')).toBe('CHF 40');   // not a euro amount: as written
});

// Vienna (city.json languages 'de-AT'): a German watch's pushes in Austria's words: a loading zone is a "Ladezone", a fine the
// "Organstrafverfügung" it is, ß, the clock with a dot as wien.gv.at writes it, the euro sign first ("€ 50"), and "Sie", as the
// City's pages, its HANDYPARKEN app and WienMobil address their readers
const LOAD = { weekday: 'tue', fromhour: '7', tohour: '17', ...wk, flags: 32 | 1024 };
const VIE = { corridor: 'Neubaugasse', blockside: 'East side', city: 'vienna', cnn: '10037867.2', sideKey: 'R', leadMinutes: 30 };
const LOADW = { ...VIE, rule: LOAD, rules: [LOAD], nextSweepISO: '2026-12-22T06:00:00.000Z', eveningISO: '2026-12-21T19:00:00.000Z', morningISO: '2026-12-22T04:00:00.000Z' };
const VDAY = { ...VIE, rule: SWEEP, rules: [SWEEP], nextSweepISO: '2026-12-22T07:00:00.000Z', eveningISO: '2026-12-21T19:00:00.000Z', morningISO: '2026-12-22T05:00:00.000Z' };
const AUSTRIAN = /\b(Auto|Ladezone|Parkverbot|Reinigung|Straßenreinigung|wegfahren|Strafe|Organstrafverfügung|Uhr|morgen|heute)\b/;
const SWISS = /\b(Busse|parkier\w*|Parkkarte|Wischmaschine)\b|Strasse/;
const DU = /(?<![\p{L}])(du|Du|dich|dir|[Dd]ein(?:e[nmrs]?)?|Fahr|Schenk|Erledige|Plane|spar|wach|parkst|bist)(?![\p{L}])/u;

test('Vienna: every push in every voice reads in Austria\'s German, and says "Sie"', () => {
  for (const voice of VOICES) {
    for (const [w, t, level] of [[VDAY, T.eve, 'normal'], [VDAY, T.morn, 'intense'], [VDAY, T.lead, 'normal'], [VDAY, T.lead, 'intense'], [LOADW, T.eve, 'normal'], [LOADW, T.banLead, 'normal']]) {
      const p = dueAlert({ ...w, voice, level, lang: 'de' }, {}, t), label = `${voice} ${w.rule.flags ? 'loading zone' : 'sweep'} ${level}`;
      expect(p, label).toBeTruthy();
      const text = `${p.title} ${p.body}`;
      expect(text, label).toMatch(AUSTRIAN);
      expect(text, label).not.toMatch(ENGLISH);
      expect(text, label).not.toMatch(SWISS);
      expect(text, label).not.toMatch(DU);
    }
  }
  expect(dueAlert({ ...LOADW, voice: 'cheeky', level: 'normal', lang: 'de' }, {}, T.eve)).toMatchObject({
    title: 'Ladezone morgen ab 7 Uhr', body: 'Neubaugasse (Ostseite): Ladezone 7–17 Uhr. Fahren Sie das Auto vorher weg. Es kann abgeschleppt werden.' });
  expect(dueAlert({ ...LOADW, voice: 'drill', level: 'normal', lang: 'de' }, {}, T.banLead).body).toBe('Neubaugasse (Ostseite): Ladezone 7–17 Uhr.');
  expect(dueAlert({ ...VDAY, voice: 'cheeky', level: 'normal', lang: 'de' }, {}, T.eve).body)
    .toBe('Neubaugasse (Ostseite): Reinigung um 8 Uhr. Fahren Sie das Auto heute Abend weg und sparen Sie sich den Stress.');
  expect(dueAlert({ ...VDAY, voice: 'drill', level: 'normal', lang: 'de' }, {}, T.eve).body).toBe('Neubaugasse (Ostseite): um 8 Uhr, pünktlich. Sie sind gewarnt.');
  expect(dueAlert({ ...VDAY, voice: 'deadpan', level: 'normal', lang: 'de' }, {}, T.lead).body).toBe('Die Kehrmaschine ist pünktlich. Sie auch?');
  // a fine named in a push: the Organstrafverfügung, the euro sign first
  expect(dueAlert({ ...VDAY, voice: 'cheeky', level: 'intense', lang: 'de' }, {}, T.lead).body)
    .toBe('Neubaugasse (Ostseite): Reinigung um 8 Uhr. Letzte einfache Chance, einer Organstrafverfügung von € 50 zu entgehen.');
  expect(dueAlert({ ...VDAY, voice: 'cheeky', level: 'normal', lang: 'de' }, {}, T.eve).title).toBe('🧹 Morgen Straßenreinigung');
  // the same watch from the English page reads as any no parking rule in US English (BAN_COPY_GB's "Loading zone" is Britain's and Australia's)
  expect(dueAlert({ ...LOADW, voice: 'cheeky', level: 'normal' }, {}, T.eve).title).toBe('No parking from 7 AM tomorrow');
});

test('Vienna: dates, "I moved my car", the parking timer and a permit rule in Austria\'s German', () => {
  const spot = { ...LOADW, lang: 'de' };
  expect(sweepWhen(at('2026-12-22T06:00:00Z'), spot)).toBe('Di 22.12., 7 Uhr');
  expect(movedCopy('cleared', spot).body).toBe('CURB benachrichtigt Sie dort, wo Sie als Nächstes parken.');
  expect(movedCopy('muted', { ...spot, corridor: '' }, { left: 1 }).body).toBe('Keine Benachrichtigungen mehr für Ihre Straße (Ostseite) für diesen Termin.');
  const t = { kind: 'timer', city: 'vienna', corridor: 'Neubaugasse', endsISO: '2026-12-15T14:40:00.000Z', lang: 'de' };
  expect(timerCopy({ ...t, mins: 120 })).toEqual({ title: '⏱ Ihre Zeit ist bald um', body: 'Ihre Parkzeit von 2 Stunden endet um 15.40 Uhr: Neubaugasse.' });
  expect(timerCopy({ ...t, mins: 90 }).body).toBe('Ihre Parkzeit von 1,5 Stunden endet um 15.40 Uhr: Neubaugasse.');
  // a permit rule's push says the Parkpickerl
  const PERMIT = { ...LOAD, flags: 32 | 256 };
  expect(dueAlert({ ...LOADW, rule: PERMIT, rules: [PERMIT], voice: 'cheeky', level: 'normal', lang: 'de' }, {}, T.eve).body)
    .toBe('Neubaugasse (Ostseite): nur mit Parkpickerl 7–17 Uhr. Ohne Parkpickerl: Fahren Sie das Auto vorher weg. Es kann abgeschleppt werden.');
});
