// Italian alerts (Florence): a watch turned on from a page showing Italian (lib/i18n-it.js sets <html lang="it">; the city page
// puts lang:'it' in the spot it saves) gets every push in Italian, in the words of Florence's signs and Alia (pulizia strada, sposta
// l'auto, multa, rimozione), with the window as the signs give it ("ore 0–6"). A watch without it reads exactly as before.
import { test, expect, vi, afterEach } from 'vitest';
import { CITIES } from './cities.js';
import { dueAlert, plannedTimeline, timerCopy, movedCopy, sweepWhen, localHour, itClock, fineIn, VALID_LEVELS } from './notify-core.js';
import { sanitizeSpot, sanitizeTimer } from '../api/_spot.js';

afterEach(() => { vi.useRealTimers(); });
const VOICES = ['cheeky', 'drill', 'deadpan'];
const at = (iso) => Date.parse(iso);
const none = { week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0' };
// Via Gino Capponi, northwest side: "venerdì dispari 0.00-6.00", the Fridays on odd dates (the night of Thursday 24 December into
// Friday 25), a night rule that runs on holidays (flag 1) and tows (flag 2)
const N0 = { weekday: '', fromhour: '0', tohour: '6', ...none, flags: 3, dates: ['2026-12-25', '2027-01-01', '2027-01-15'] };
const NIGHT = { corridor: 'Via Gino Capponi', blockside: 'Northwest side', city: 'florence', cnn: '266779', sideKey: 'R', leadMinutes: 30,
  rule: N0, rules: [N0], nextSweepISO: '2026-12-24T23:00:00.000Z' };   // Fri 25 Dec 00:00 CET
// Via del Perugino, northeast side: "2° martedì del mese ⚒ 13.30-18.30"
const D1 = { weekday: 'tue', fromhour: '13:30', tohour: '18:30', ...none, week2: '1', flags: 2 };
const DAY = { corridor: 'Via del Perugino', blockside: 'Northeast side', city: 'florence', cnn: '263345', sideKey: 'R', leadMinutes: 30,
  rule: D1, rules: [D1], nextSweepISO: '2027-01-12T12:30:00.000Z', eveningISO: '2027-01-11T19:00:00.000Z', morningISO: '2027-01-12T10:30:00.000Z' };
const T = { tonight: at('2026-12-24T20:05:00Z'), eve: at('2027-01-11T19:05:00Z'), morn: at('2027-01-12T10:35:00Z'), lead: at('2027-01-12T12:10:00Z') };
function pushes(voice, over = {}) {
  const s = (level, base) => ({ ...base, voice, level, ...over });
  return { tonight: dueAlert(s('normal', NIGHT), {}, T.tonight), eve: dueAlert(s('normal', DAY), {}, T.eve), morn: dueAlert(s('intense', DAY), {}, T.morn),
    lead: dueAlert(s('normal', DAY), {}, T.lead), leadLoud: dueAlert(s('intense', DAY), {}, T.lead) };
}
const ENGLISH = /\b(the|tow|towed|tickets?|sweeps?|swept|sweeping|move|tonight|side|street cleaning|car|minutes)\b|\b(AM|PM)\b|\d:\d\d/i;
const ITALIAN = /\b(pulizia|sposta|spostala|auto|veicolo|stanotte|stasera|multa|lato|spazzatrice|rimozione)\b/i;
function italian(p, label) {
  expect(p, label).toBeTruthy();
  const text = `${p.title} ${p.body}`;
  expect(text, label).toMatch(ITALIAN);
  expect(text, label).not.toMatch(ENGLISH);
  expect(text, label).not.toMatch(/ - |—|<\/?(i|em)>|\*/);   // no dashes as punctuation, no italics
  expect(p.body.length, `${label} body`).toBeLessThan(178);
}

test('Florence: every push in every voice reads in Italian, with the window as the signs give it', () => {
  for (const voice of VOICES) {
    const P = pushes(voice, { lang: 'it' });
    for (const [k, p] of Object.entries(P)) {
      italian(p, `${voice}/${k}`);
      expect(`${p.title} ${p.body}`, `${voice}/${k}`).toMatch(k === 'tonight' ? /Via Gino Capponi/ : /Via del Perugino/);
    }
    expect(`${P.tonight.title} ${P.tonight.body}`).toContain('ore\u00a00–6');
    for (const k of ['eve', 'morn']) expect(`${P[k].title} ${P[k].body}`, `${voice}/${k}`).toContain('ore\u00a013.30–18.30');
    expect(P.tonight.body).toContain('(lato nord-ovest)');
  }
  // the words, read once in full
  expect(pushes('cheeky', { lang: 'it' }).tonight).toMatchObject({ title: '🌙 Sposta l\'auto stasera',
    body: 'Via Gino Capponi (lato nord-ovest): pulizia stanotte ore\u00a00–6. Spostala prima di andare a dormire e svegliati senza multa.' });
  expect(pushes('cheeky', { lang: 'it' }).eve).toMatchObject({ title: '🧹 Domani pulizia strada',
    body: 'Via del Perugino (lato nord-est): pulizia ore\u00a013.30–18.30. Sposta l\'auto stasera e domani dormi tranquillo.' });
  expect(pushes('cheeky', { lang: 'it' }).leadLoud.body).toBe('Via del Perugino (lato nord-est): pulizia ore\u00a013.30–18.30. Ultima occasione facile per evitare la multa di 42\u00a0€ e la rimozione.');
  expect(pushes('deadpan', { lang: 'it' }).lead).toMatchObject({ title: 'Pulizia tra ~20\u00a0min: Via del Perugino', body: 'La spazzatrice è puntuale. E tu?' });
});

test('Italian changes the words only: the same push, tag, expiry and urgency at the same moment as in English', () => {
  for (const voice of VOICES) {
    const en = pushes(voice), s = pushes(voice, { lang: 'it' });
    for (const k of Object.keys(en)) {
      const strip = ({ title, body, ...rest }) => rest;
      expect(strip(s[k]), `${voice}/${k}`).toEqual(strip(en[k]));
      expect(s[k].title, `${voice}/${k}`).not.toBe(en[k].title);
    }
  }
  for (const level of VALID_LEVELS) {
    expect(plannedTimeline({ ...DAY, level, lang: 'it' }).map((p) => [p.key, p.fireAtISO])).toEqual(plannedTimeline({ ...DAY, level }).map((p) => [p.key, p.fireAtISO]));
    for (const p of plannedTimeline({ ...DAY, level, lang: 'it' })) italian(p, `planned ${level}/${p.key}`);
  }
});

test('the night push lands around 9 PM the evening before, worded for tonight, Christmas Eve included', () => {
  const p = dueAlert({ ...NIGHT, lang: 'it' }, {}, T.tonight);
  expect(p.key).toBe('tonight');
  expect(dueAlert({ ...NIGHT, lang: 'it' }, {}, at('2026-12-24T19:55:00Z'))).toBeNull();   // 20:55, before 21:00
});

test('the clock, the date, the fine and "I moved my car" in Italian', () => {
  expect(itClock(6)).toBe('6'); expect(itClock(13.5)).toBe('13.30'); expect(itClock(0)).toBe('0'); expect(itClock(21)).toBe('21');
  expect(localHour('2027-01-12T12:30:00.000Z', 'Europe/Rome', 'it')).toBe('13.30');
  expect(fineIn('€42', 'it')).toBe('42\u00a0€');
  expect(fineIn('€29.40', 'it')).toBe('29,40\u00a0€');
  expect(fineIn('€42')).toBe('€42');   // English: as written
  const spot = { ...NIGHT, lang: 'it' };
  expect(sweepWhen(at('2026-12-24T23:00:00Z'), spot)).toBe('notte tra\u00a0gio e\u00a0ven 25/12');
  expect(sweepWhen(at('2027-01-12T12:30:00Z'), spot)).toBe('mar 12/1 ore\u00a013.30');
  expect(movedCopy('muted', spot, { left: 1, next: at('2026-12-31T23:00:00Z') }))
    .toEqual({ title: 'Ricevuto', body: 'Niente più avvisi per Via Gino Capponi (lato nord-ovest) per questa pulizia. Prossima pulizia: notte tra\u00a0gio e\u00a0ven 1/1.' });
  expect(movedCopy('over', spot).title).toBe('Quella pulizia è finita');
  expect(movedCopy('muted', { ...NIGHT }, { left: 1 }).title).toBe('Got it');   // an English watch as before
});

test('the parking timer in Italian', () => {
  const t = { kind: 'timer', city: 'florence', corridor: 'Via Guelfa', endsISO: '2026-12-15T14:40:00.000Z', lang: 'it' };
  expect(timerCopy({ ...t, mins: 120 })).toEqual({ title: '⏱ Il tempo sta per scadere', body: 'Le tue 2 ore in Via Guelfa scadono alle 15.40.' });
  expect(timerCopy({ ...t, mins: 60 }).body).toBe('La tua ora in Via Guelfa scade alle 15.40.');
  expect(timerCopy({ ...t, mins: 30 }).body).toBe('I tuoi 30 minuti in Via Guelfa scadono alle 15.40.');
  expect(timerCopy({ ...t, paid: 1 }).body).toBe('Il tuo tempo in Via Guelfa scade alle 15.40.');
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
  expect(sanitizeTimer({ ...t, mins: 120 })).toMatchObject({ lang: 'it' });
});

test('a saved watch keeps the Italian, the dates and the flags; the server finds the next odd Friday', () => {
  const s = sanitizeSpot({ ...NIGHT, lang: 'it', level: 'normal', voice: 'cheeky' });
  expect(s.lang).toBe('it');
  expect(s.rules[0]).toMatchObject({ fromhour: '0', tohour: '6', dates: ['2026-12-25', '2027-01-01', '2027-01-15'], flags: 1 });
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));
  const core = CITIES.florence.core, next = core.nextSweep(s.rules[0]);
  expect([next.y, next.mo, next.da, next.fromH]).toEqual([2027, 1, 1, 0]);   // New Year's Day is a Friday on an odd date: the night runs
  // a day rule stops on a holiday: the 2nd Tuesday of December 2026 is the 8th, the Immaculate Conception
  vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
  const d = core.nextSweep({ ...D1, flags: 0 });
  expect([d.y, d.mo, d.da]).toEqual([2027, 1, 12]);
});
