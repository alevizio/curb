// Swedish alerts (Stockholm): a watch turned on from a page showing Swedish (lib/i18n-sv.js sets <html lang="sv">; the city page
// puts lang:'sv' in the spot it saves) gets every push in Swedish, in the City's words (servicetid, flytta bilen,
// felparkeringsavgift), with the window as the signs give it ("kl. 0–6"). A watch without it reads exactly as before.
import { test, expect, vi, afterEach } from 'vitest';
import { CITIES } from './cities.js';
import { dueAlert, plannedTimeline, timerCopy, movedCopy, sweepWhen, localHour, svClock, fineIn, VALID_LEVELS } from './notify-core.js';
import { sanitizeSpot, sanitizeTimer } from '../api/_spot.js';

afterEach(() => { vi.useRealTimers(); });
const VOICES = ['cheeky', 'drill', 'deadpan'];
const at = (iso) => Date.parse(iso);
const wk = { week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags: 1 };
// Krukmakargatan, south side: Wednesday 00:00 to 06:00 all year (the night of Tuesday 15 December into Wednesday 16)
const N0 = { weekday: 'wed', fromhour: '0', tohour: '6', ...wk };
const NIGHT = { corridor: 'Krukmakargatan', blockside: 'South side', city: 'stockholm', cnn: 'o160903-194865', sideKey: 'R', leadMinutes: 30,
  rule: N0, rules: [N0], nextSweepISO: '2026-12-15T23:00:00.000Z' };   // Wed 16 Dec 00:00 CET
// an outer street, northeast side: Tuesday 08:00 to 16:00, 1 November to 15 May
const D8 = { weekday: 'tue', fromhour: '8', tohour: '16', ...wk, months: [1, 2, 3, 4, 5, 11, 12], season: '11-01/05-15' };
const DAY = { corridor: 'Bergviksvägen', blockside: 'Northeast side', city: 'stockholm', cnn: 'o249675029-249675047', sideKey: 'L', leadMinutes: 30,
  rule: D8, rules: [D8], nextSweepISO: '2026-12-22T07:00:00.000Z', eveningISO: '2026-12-21T19:00:00.000Z', morningISO: '2026-12-22T05:00:00.000Z' };
const T = { tonight: at('2026-12-15T20:05:00Z'), eve: at('2026-12-21T19:05:00Z'), morn: at('2026-12-22T05:05:00Z'), lead: at('2026-12-22T06:40:00Z') };
function pushes(voice, over = {}) {
  const s = (level, base) => ({ ...base, voice, level, ...over });
  return { tonight: dueAlert(s('normal', NIGHT), {}, T.tonight), eve: dueAlert(s('normal', DAY), {}, T.eve), morn: dueAlert(s('intense', DAY), {}, T.morn),
    lead: dueAlert(s('normal', DAY), {}, T.lead), leadLoud: dueAlert(s('intense', DAY), {}, T.lead) };
}
const ENGLISH = /\b(the|tow|towed|tickets?|sweeps?|swept|sweeping|move|tonight|side|street cleaning|car|minutes)\b|\b(AM|PM)\b|\d:\d\d/i;
const SWEDISH = /\b(servicetid|flytta|flyttas|bilen|fordonet|natt|kväll|felparkeringsavgift|p-boten?|sidan|sopmaskinen)\b/i;
function swedish(p, label) {
  expect(p, label).toBeTruthy();
  const text = `${p.title} ${p.body}`;
  expect(text, label).toMatch(SWEDISH);
  expect(text, label).not.toMatch(ENGLISH);
  expect(text, label).not.toMatch(/ - |—|<\/?(i|em)>|\*/);   // no dashes as punctuation, no italics
  expect(p.body.length, `${label} body`).toBeLessThan(178);
}

test('Stockholm: every push in every voice reads in Swedish, with the window as the signs give it', () => {
  for (const voice of VOICES) {
    const P = pushes(voice, { lang: 'sv' });
    for (const [k, p] of Object.entries(P)) {
      swedish(p, `${voice}/${k}`);
      expect(`${p.title} ${p.body}`, `${voice}/${k}`).toMatch(k === 'tonight' ? /Krukmakargatan/ : /Bergviksvägen/);
    }
    expect(`${P.tonight.title} ${P.tonight.body}`).toContain('kl.\u00a00–6');
    for (const k of ['eve', 'morn']) expect(`${P[k].title} ${P[k].body}`, `${voice}/${k}`).toContain('kl.\u00a08–16');
    expect(P.tonight.body).toContain('(södra sidan)');
  }
  // the words, read once in full
  expect(pushes('cheeky', { lang: 'sv' }).tonight).toMatchObject({ title: '🌙 Flytta bilen i kväll',
    body: 'Krukmakargatan (södra sidan): servicetid i natt kl.\u00a00–6. Flytta den innan du lägger dig och vakna utan p-bot.' });
  expect(pushes('cheeky', { lang: 'sv' }).eve).toMatchObject({ title: '🧹 Servicetid i morgon',
    body: 'Bergviksvägen (nordöstra sidan): servicetid kl.\u00a08–16. Flytta bilen i kväll och slipp stressen i morgon.' });
  expect(pushes('cheeky', { lang: 'sv' }).leadLoud.body).toBe('Bergviksvägen (nordöstra sidan): servicetid kl.\u00a08–16. Sista enkla chansen att slippa en felparkeringsavgift på 1\u00a0100\u00a0kr.');
  expect(pushes('deadpan', { lang: 'sv' }).lead).toMatchObject({ title: 'Servicetid om ~20\u00a0min: Bergviksvägen', body: 'Sopmaskinen är punktlig. Är du?' });
});

test('Swedish changes the words only: the same push, tag, expiry and urgency at the same moment as in English', () => {
  for (const voice of VOICES) {
    const en = pushes(voice), s = pushes(voice, { lang: 'sv' });
    for (const k of Object.keys(en)) {
      const strip = ({ title, body, ...rest }) => rest;
      expect(strip(s[k]), `${voice}/${k}`).toEqual(strip(en[k]));
      expect(s[k].title, `${voice}/${k}`).not.toBe(en[k].title);
    }
  }
  for (const level of VALID_LEVELS) {
    expect(plannedTimeline({ ...DAY, level, lang: 'sv' }).map((p) => [p.key, p.fireAtISO])).toEqual(plannedTimeline({ ...DAY, level }).map((p) => [p.key, p.fireAtISO]));
    for (const p of plannedTimeline({ ...DAY, level, lang: 'sv' })) swedish(p, `planned ${level}/${p.key}`);
  }
});

test('the night push lands around 9 PM the evening before, worded for tonight', () => {
  const p = dueAlert({ ...NIGHT, lang: 'sv' }, {}, T.tonight);
  expect(p.key).toBe('tonight');
  expect(dueAlert({ ...NIGHT, lang: 'sv' }, {}, at('2026-12-15T19:55:00Z'))).toBeNull();   // 20:55, before 21:00
});

test('the clock, the date, the fine and "I moved my car" in Swedish', () => {
  expect(svClock(8)).toBe('8'); expect(svClock(15 + 40 / 60)).toBe('15.40'); expect(svClock(0)).toBe('0');
  expect(localHour('2026-12-22T07:00:00.000Z', 'Europe/Stockholm', 'sv')).toBe('8');
  expect(fineIn('SEK 1,100', 'sv')).toBe('1\u00a0100\u00a0kr');
  expect(fineIn('SEK 1,100')).toBe('SEK 1,100');   // English: as written
  const spot = { ...NIGHT, lang: 'sv' };
  expect(sweepWhen(at('2026-12-15T23:00:00Z'), spot)).toBe('natten mot\u00a0ons 16/12');
  expect(sweepWhen(at('2026-12-22T07:00:00Z'), spot)).toBe('tis 22/12 kl.\u00a08');
  expect(movedCopy('muted', spot, { left: 1, next: at('2026-12-22T23:00:00Z') }))
    .toEqual({ title: 'Uppfattat', body: 'Inga fler aviseringar för Krukmakargatan (södra sidan) den här gången. Nästa servicetid: natten mot\u00a0ons 23/12.' });
  expect(movedCopy('over', spot).title).toBe('Den servicetiden är över');
  expect(movedCopy('muted', { ...NIGHT }, { left: 1 }).title).toBe('Got it');   // an English watch as before
});

test('the parking timer in Swedish', () => {
  const t = { kind: 'timer', city: 'stockholm', corridor: 'Götgatan', endsISO: '2026-12-15T14:40:00.000Z', lang: 'sv' };
  expect(timerCopy({ ...t, mins: 120 })).toEqual({ title: '⏱ Tiden är snart slut', body: 'Dina 2 timmar på Götgatan slutar kl.\u00a015.40.' });
  expect(timerCopy({ ...t, mins: 60 }).body).toBe('Din timme på Götgatan slutar kl.\u00a015.40.');
  expect(timerCopy({ ...t, mins: 30 }).body).toBe('Dina 30 minuter på Götgatan slutar kl.\u00a015.40.');
  expect(timerCopy({ ...t, paid: 1 }).body).toBe('Din tid på Götgatan slutar kl.\u00a015.40.');
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
  expect(sanitizeTimer({ ...t, mins: 120 })).toMatchObject({ lang: 'sv' });
});

test('a saved watch keeps the Swedish and the season\'s days; the server re-arms past 15 May to November', () => {
  const s = sanitizeSpot({ ...DAY, lang: 'sv', level: 'normal', voice: 'cheeky' });
  expect(s.lang).toBe('sv');
  expect(s.rules[0]).toMatchObject({ weekday: 'tue', months: [1, 2, 3, 4, 5, 11, 12], season: '11-01/05-15', flags: 1 });
  expect(sanitizeSpot({ ...DAY, rules: [{ ...D8, season: 'May' }] }).rules[0].season).toBeUndefined();   // only "MM-DD/MM-DD"
  expect(sanitizeSpot({ ...DAY, lang: 'de' }).lang).toBeUndefined();
  // the city's own time core: on Friday 14 May 2027 the next Tuesday in season is... none until November (18 May is past the 15th)
  vi.useFakeTimers(); vi.setSystemTime(new Date('2027-05-14T10:00:00Z'));
  const core = CITIES.stockholm.core, next = core.nextSweep(s.rules[0]);
  expect([next.y, next.mo, next.da, next.fromH]).toEqual([2027, 11, 2, 8]);
  vi.setSystemTime(new Date('2027-05-07T10:00:00Z'));
  const may = core.nextSweep(s.rules[0]);
  expect([may.y, may.mo, may.da]).toEqual([2027, 5, 11]);   // inside the season
});

// Malmö (city.json words_sv.terms, carried by lib/city-configs.js): the City calls its rule miljöparkering, a ban a few hours once
// a month. Kopparbergsgatan, south side: the 24th of every month, 8 to 12, a rule on listed dates.
const M8 = { weekday: '', fromhour: '8', tohour: '12', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 1,
  dates: ['2026-12-24', '2027-01-24', '2027-02-24'] };
const MALMO = { corridor: 'Kopparbergsgatan', blockside: 'South side', city: 'malmo', cnn: 'o330721308-1623950799', sideKey: 'L', leadMinutes: 30,
  rule: M8, rules: [M8], nextSweepISO: '2026-12-24T07:00:00.000Z', eveningISO: '2026-12-23T19:00:00.000Z', morningISO: '2026-12-24T05:00:00.000Z' };
test('Malmö: every push says miljöparkering, the City\'s word, with the window as its signs give it; Stockholm keeps servicetid', () => {
  const malmo = (voice, level, t) => dueAlert({ ...MALMO, voice, level, lang: 'sv' }, {}, at(t));
  for (const voice of VOICES) {
    const P = { eve: malmo(voice, 'normal', '2026-12-23T19:05:00Z'), morn: malmo(voice, 'intense', '2026-12-24T05:05:00Z'),
      lead: malmo(voice, 'normal', '2026-12-24T06:40:00Z'), leadLoud: malmo(voice, 'intense', '2026-12-24T06:40:00Z') };
    for (const [k, p] of Object.entries(P)) {
      expect(p, `${voice}/${k}`).toBeTruthy();
      const text = `${p.title} ${p.body}`;
      expect(text, `${voice}/${k}`).toMatch(/Kopparbergsgatan/);
      expect(text, `${voice}/${k}`).not.toMatch(/servicetid/i);
      expect(text, `${voice}/${k}`).not.toMatch(ENGLISH);
    }
    expect(`${P.eve.title} ${P.eve.body}`, voice).toMatch(/miljöparkering/i);
  }
  expect(malmo('cheeky', 'normal', '2026-12-23T19:05:00Z')).toMatchObject({ title: '🧹 Miljöparkering i morgon',
    body: 'Kopparbergsgatan (södra sidan): miljöparkering kl. 8–12. Flytta bilen i kväll och slipp stressen i morgon.' });
  expect(malmo('drill', 'normal', '2026-12-23T19:05:00Z').title).toBe('🧹 MILJÖPARKERING I MORGON');
  expect(malmo('deadpan', 'normal', '2026-12-24T06:40:00Z').title).toBe('Miljöparkering om ~20 min: Kopparbergsgatan');
  expect(movedCopy('over', { ...MALMO, lang: 'sv' }).title).toBe('Den miljöparkeringen är över');
  expect(movedCopy('muted', { ...MALMO, lang: 'sv' }, { left: 1, next: at('2027-01-24T07:00:00Z') }).body)
    .toBe('Inga fler aviseringar för Kopparbergsgatan (södra sidan) den här gången. Nästa miljöparkering: sön 24/1 kl. 8.');
  expect(pushes('cheeky', { lang: 'sv' }).eve.title).toBe('🧹 Servicetid i morgon');   // Stockholm's own word
  // an English watch on Malmö reads English
  expect(dueAlert({ ...MALMO, voice: 'cheeky', level: 'normal' }, {}, at('2026-12-23T19:05:00Z')).title).not.toMatch(/miljöparkering/i);
});
