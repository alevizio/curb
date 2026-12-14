// Spanish alerts (Buenos Aires): a watch turned on from a page showing Spanish (lib/i18n-es.js sets <html lang="es">; the page
// puts lang:'es' in the spot it saves) gets every push in Buenos Aires Spanish (voseo, "auto", "estacionar"), with times on the
// 24 hour clock as the page writes them ("7 h", "de 7 a 21 h"). A watch without it reads exactly as before. Frozen clocks, no store.
import { test, expect } from 'vitest';
import './fixtures/city-buenos-aires.mjs';   // Buenos Aires's config, while its data stays out of the repo
import {
  dueAlert, plannedTimeline, renderOne, timerDue, timerCopy, movedCopy, sweepWhen, localHour, esClock, VALID_LEVELS, fineIn,
} from './notify-core.js';
import { sanitizeSpot, sanitizeTimer } from '../api/_spot.js';
import { movedRequest, movedAnswer } from '../api/_moved.js';

const NB = ' ';
const VOICES = ['cheeky', 'drill', 'deadpan'];
const at = (iso) => Date.parse(iso);
const wk = { week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
// the avenues' rule as the page saves it (data flags 34, saved & 61 = 32: no parking, not a sweep), business days 7 to 21
const BAN = (d, from = '7', to = '21') => ({ weekday: DOWS[d], fromhour: from, tohour: to, ...wk, flags: 32 });
const side = { corridor: 'Av. Santa Fe', blockside: 'Even side', city: 'buenos-aires', cnn: '4185', sideKey: 'L', leadMinutes: 30 };

// Buenos Aires is UTC-3 all year. Tuesday December 15 2026.
// The avenue: 7 AM, eve Mon 8 PM, lead 6:40 AM (20 min before)
const AVE = { ...side, rule: BAN(2), rules: [1, 2, 3, 4, 5].map((d) => BAN(d)), nextSweepISO: '2026-12-15T10:00:00.000Z', eveningISO: '2026-12-14T23:00:00.000Z' };
// a 9 AM no parking start, for the morning-of (7 AM) words; and a night one, 2 to 6 AM, for the night push
const AVE9 = { ...side, rule: BAN(2, '9'), rules: [BAN(2, '9')], nextSweepISO: '2026-12-15T12:00:00.000Z', eveningISO: '2026-12-14T23:00:00.000Z', morningISO: '2026-12-15T10:00:00.000Z' };
const AVE_NIGHT = { ...side, rule: BAN(2, '2', '6'), rules: [BAN(2, '2', '6')], nextSweepISO: '2026-12-15T05:00:00.000Z' };
// no Spanish city sweeps yet: the same curb timed as a sweep (no rules) shows the sweep words, 9 AM and 6:30 AM (a night sweep)
const DAY = { ...side, nextSweepISO: '2026-12-15T12:00:00.000Z', eveningISO: '2026-12-14T23:00:00.000Z', morningISO: '2026-12-15T10:00:00.000Z' };
const NIGHT = { ...side, blockside: 'Odd side', nextSweepISO: '2026-12-15T09:30:00.000Z' };
const T = { eve: at('2026-12-14T23:05:00Z'), morn: at('2026-12-15T10:05:00Z'), lead: at('2026-12-15T11:40:00Z'), banLead: at('2026-12-15T09:40:00Z'),
  tonight: at('2026-12-15T00:30:00Z'), early: at('2026-12-15T03:30:00Z') };   // 8:05 PM, 7:05 AM, 8:40 AM, 6:40 AM, 9:30 PM, 12:30 AM

// every push, by voice: key → push, at its real moment through dueAlert (what the sender sends)
function sweepPushes(voice, over = {}) {
  const s = (level, base = DAY) => ({ ...base, voice, level, ...over });
  return { eve: dueAlert(s('normal'), {}, T.eve), morn: dueAlert(s('intense'), {}, T.morn), lead: dueAlert(s('normal'), {}, T.lead),
    leadLoud: dueAlert(s('intense'), {}, T.lead), tonight: dueAlert(s('normal', NIGHT), {}, T.tonight), early: dueAlert(s('normal', NIGHT), {}, T.early) };
}
function banPushes(voice, over = {}) {
  const s = (level, base = AVE) => ({ ...base, voice, level, ...over });
  return { beve: dueAlert(s('normal'), {}, T.eve), bmorn: dueAlert(s('intense', AVE9), {}, T.morn), blead: dueAlert(s('normal'), {}, T.banLead),
    bleadLoud: dueAlert(s('intense'), {}, T.banLead), btonight: dueAlert(s('normal', AVE_NIGHT), {}, T.tonight), bearly: dueAlert(s('normal', AVE_NIGHT), {}, T.early) };
}

// What every Spanish push must be: Spanish words, none of the English ones, nothing undefined, no dashes, no italics, the 24
// hour clock, short
const ENGLISH = /\b(tow|towed|tickets?|sweeps?|swept|sweeping|move|tonight|side|cleaning|parking|your|before|undefined|null|NaN)\b/i;
const SPANISH = /(barrido|barredora|estacionar|auto|vehículo|multa|grúa|Movelo)/i;
function spanish(p, label) {
  expect(p, label).toBeTruthy();
  const text = `${p.title} ${p.body}`;
  expect(p.title.length, label).toBeGreaterThan(0);
  expect(text, label).toMatch(SPANISH);
  expect(text, label).not.toMatch(ENGLISH);
  expect(text, label).not.toMatch(/\b(AM|PM)\b/);          // never the 12 hour clock
  expect(text, label).not.toMatch(/[—–]| - /);             // no dashes
  expect(text, label).not.toMatch(/<\/?(i|em)>|\*/);        // no italics
  expect(p.body.length, `${label} body len=${p.body.length}`).toBeLessThan(178);
}

test('Buenos Aires: the avenue\'s no parking pushes (beve, bmorn, blead, btonight, bearly) in Spanish, every voice and level', () => {
  for (const voice of VOICES) {
    const P = banPushes(voice, { lang: 'es' });
    for (const [k, p] of Object.entries(P)) {
      spanish(p, `${voice}/${k}`);
      expect(p.body, `${voice}/${k}`).toMatch(/^Av\. Santa Fe \(Mano par\): prohibido estacionar de /);
      expect(p.body, `${voice}/${k}`).toMatch(/ Te puede llevar la grúa\.$/);   // Buenos Aires tows (city.json tow: yes)
    }
    // the words, read once in full: the same in every voice, like the English
    expect(P.beve).toMatchObject({ key: 'eve', title: `Prohibido estacionar mañana desde las 7${NB}h`,
      body: `Av. Santa Fe (Mano par): prohibido estacionar de 7${NB}a${NB}21${NB}h. Mové el auto antes de las 7${NB}h. Te puede llevar la grúa.` });
    expect(P.bmorn).toMatchObject({ key: 'morn', title: `Prohibido estacionar hoy desde las 9${NB}h`,
      body: `Av. Santa Fe (Mano par): prohibido estacionar de 9${NB}a${NB}21${NB}h. Mové el auto antes de las 9${NB}h. Te puede llevar la grúa.` });
    expect(P.blead).toMatchObject({ key: 'lead', title: '🚗 Mové el auto · ~20 min',
      body: `Av. Santa Fe (Mano par): prohibido estacionar de 7${NB}a${NB}21${NB}h. Te puede llevar la grúa.` });
    expect(P.bleadLoud).toMatchObject({ key: 'lead', title: '🚗 Mové el auto · ~20 min' });
    expect(P.btonight).toMatchObject({ key: 'tonight', title: 'Mové el auto esta noche',
      body: `Av. Santa Fe (Mano par): prohibido estacionar de 2${NB}a${NB}6${NB}h. Te puede llevar la grúa.` });
    expect(P.bearly).toMatchObject({ key: 'tonight', title: `Mové el auto antes de las 2${NB}h` });
  }
  for (const level of VALID_LEVELS) for (const p of plannedTimeline({ ...AVE, level, lang: 'es' })) spanish(p, `planned ${level}/${p.key}`);
  // a City that doesn't tow says nothing of the grúa (Toronto: "sometimes"; Boston: none given)
  for (const city of ['toronto', 'boston']) {
    const p = dueAlert({ ...AVE_NIGHT, city, voice: 'drill', level: 'normal', lang: 'es' }, {}, Date.parse(AVE_NIGHT.nextSweepISO) - 3 * 36e5);
    expect(p.body, city).not.toMatch(/grúa/);
    spanish(p, city);
  }
});

test('the sweep keys in Spanish too (eve, morn, lead, tonight, early), every voice, with the time as the page writes it', () => {
  for (const voice of VOICES) {
    const P = sweepPushes(voice, { lang: 'es' });
    for (const [k, p] of Object.entries(P)) {
      spanish(p, `${voice}/${k}`);
      expect(`${p.title} ${p.body}`, `${voice}/${k}`).toContain('Av. Santa Fe');
    }
    for (const k of ['eve', 'morn', 'leadLoud']) if (voice !== 'deadpan' || k !== 'leadLoud') expect(`${P[k].title} ${P[k].body}`, `${voice}/${k}`).toContain(`las 9${NB}h`);
    for (const k of ['tonight', 'early']) expect(`${P[k].title} ${P[k].body}`, `${voice}/${k}`).toContain(`las 6:30${NB}h`);
    for (const k of ['eve', 'morn', 'lead', 'leadLoud']) if (voice !== 'deadpan' || !k.startsWith('lead')) expect(P[k].body, `${voice}/${k}`).toContain('(Mano par)');
  }
  expect(sweepPushes('cheeky', { lang: 'es' }).eve).toMatchObject({ title: '🧹 Mañana pasa la barredora',
    body: `Av. Santa Fe (Mano par): pasa a las 9${NB}h. Mové el auto esta noche y ahorrate las corridas.` });
  expect(sweepPushes('cheeky', { lang: 'es' }).leadLoud.body).toBe(`Av. Santa Fe (Mano par): la barredora pasa a las 9${NB}h. Última chance fácil de zafar de una multa de 100 UF.`);
  expect(sweepPushes('drill', { lang: 'es' }).leadLoud).toMatchObject({ title: '🚨 20 MIN · NO ES UN SIMULACRO', body: `MOVÉ EL AUTO. Av. Santa Fe (Mano par): barrido a las 9${NB}h. YA.` });
  expect(sweepPushes('deadpan', { lang: 'es' }).lead).toMatchObject({ title: 'Av. Santa Fe: barrido en ~20 min', body: 'La barredora es puntual. ¿Y vos?' });
  expect(sweepPushes('cheeky', { lang: 'es' }).early).toMatchObject({ title: '🚗 Movelo antes de la barredora',
    body: `Av. Santa Fe (Mano impar): la barredora pasa a las 6:30${NB}h. Movelo ahora y zafá de la multa.` });
  // a ticket time, where a block has one, on the 24 hour clock
  expect(dueAlert({ ...DAY, voice: 'cheeky', level: 'normal', tip: '9:11am', lang: 'es' }, {}, T.lead).body).toContain(`cerca de las 9:11${NB}h.`);
});

test('a fine in euros or pounds reads the Spanish way: the amount first, a decimal comma, the sign after (Spain)', () => {
  expect(fineIn('€100', 'es')).toBe(`100${NB}€`);
  expect(fineIn('€2.50', 'es')).toBe(`2,50${NB}€`);
  expect(fineIn('€1,500', 'es')).toBe(`1.500${NB}€`);
  expect(fineIn('£80', 'es')).toBe(`80${NB}£`);
  // Buenos Aires's UF and pesos (written "$ 100" there) and words stay as written, as before
  for (const f of ['100 UF', '$100', 'up to $50']) expect(fineIn(f, 'es')).toBe(f);
  expect(fineIn(null, 'es')).toBe('');
});

test('Spanish changes the words only: the same push, tag, expiry and urgency at the same moment as in English', () => {
  const strip = ({ title, body, ...rest }) => rest;
  for (const voice of VOICES) for (const pushes of [sweepPushes, banPushes]) {
    const en = pushes(voice), es = pushes(voice, { lang: 'es' });
    for (const k of Object.keys(en)) {
      expect(strip(es[k]), `${voice}/${k}`).toEqual(strip(en[k]));
      expect(es[k].title, `${voice}/${k}`).not.toBe(en[k].title);
    }
  }
  for (const level of VALID_LEVELS) for (const base of [AVE, AVE9, DAY]) {
    expect(plannedTimeline({ ...base, level, lang: 'es' }).map((p) => [p.key, p.fireAtISO])).toEqual(plannedTimeline({ ...base, level }).map((p) => [p.key, p.fireAtISO]));
  }
});

test('the test push ("Send me a test") renders every touchpoint in Spanish, every voice and level, nothing undefined', () => {
  for (const voice of VOICES) for (const level of VALID_LEVELS) for (const tp of ['eve', 'morn', 'lead', 'tonight']) for (const base of [AVE, AVE9, DAY, NIGHT]) {
    spanish(renderOne({ ...base, lang: 'es' }, tp, { voice, level, mins: tp === 'lead' ? 30 : undefined }), `renderOne ${voice}/${level}/${tp}/${base.nextSweepISO}`);
  }
  expect(renderOne({ ...AVE, lang: 'es' }, 'eve')).toMatchObject({ key: 'eve', title: `Prohibido estacionar mañana desde las 7${NB}h` });
  expect(renderOne({ ...AVE, lang: 'es' }, 'lead', { mins: 30 })).toMatchObject({ key: 'lead', title: '🚗 Mové el auto · ~30 min' });
});

test('a Spanish watch in a city with winter rules never throws (those words stay English: no such city offers Spanish)', () => {
  const listed = (dates, from, to, flags) => ({ dates, fromhour: String(from), tohour: String(to), week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags });
  const MAD = { corridor: 'Jenifer St', blockside: 'North', city: 'madison', cnn: '1', sideKey: 'L', leadMinutes: 30, rules: [listed(['2026-12-01', '2026-12-03'], 1, 7, 5)], nextSweepISO: '2026-12-01T07:00:00.000Z', lang: 'es' };
  const TOR = { corridor: 'Queen St W', blockside: 'South', city: 'toronto', cnn: '1', sideKey: 'L', leadMinutes: 30, rules: [listed(['2027-01-26'], 0, 24, 13)], nextSweepISO: '2027-01-26T05:00:00.000Z', lang: 'es' };
  const SHE = { corridor: 'rue King Ouest', blockside: 'North', city: 'sherbrooke', cnn: '1', sideKey: 'L', leadMinutes: 30, rules: [listed(['2026-12-09', '2026-12-10'], 0, 7, 13)], nextSweepISO: '2026-12-09T05:00:00.000Z', lang: 'es' };
  for (const s of [MAD, TOR, SHE]) for (const voice of VOICES) for (const tp of ['eve', 'morn', 'lead', 'tonight']) {
    const p = renderOne({ ...s, voice }, tp);
    expect(`${p.title} ${p.body}`, `${s.city}/${voice}/${tp}`).not.toMatch(/undefined|null|NaN/);
  }
  expect(dueAlert({ ...MAD, voice: 'cheeky', level: 'normal' }, {}, at('2026-12-01T03:30:00Z'))).toMatchObject({ key: 'tonight', title: 'Move to the odd side tonight' });
});

test('Spanish clock, windows, sides and dates as lib/i18n-es.js writes them on the page', () => {
  expect([esClock(7), esClock(21), esClock(9.5), esClock(12), esClock(0), esClock(24), esClock(0.5)])
    .toEqual([`7${NB}h`, `21${NB}h`, `9:30${NB}h`, `12${NB}h`, `0${NB}h`, `0${NB}h`, `0:30${NB}h`]);
  const TZ = 'America/Argentina/Buenos_Aires';
  expect(localHour('2026-12-15T10:00:00Z', TZ, 'es')).toBe(`7${NB}h`);
  expect(localHour('2026-12-15T18:40:00Z', TZ, 'es')).toBe(`15:40${NB}h`);
  expect(localHour('2026-12-15T03:00:00Z', TZ, 'es')).toBe(`0${NB}h`);
  expect(localHour('2026-12-15T10:00:00Z', TZ)).toBe('7 AM');   // English as before
  // windows: from midnight, to midnight (24, as the City's signs), and "la 1 h"
  const win = (from, to, iso) => renderOne({ ...side, rules: [BAN(2, from, to)], nextSweepISO: iso, lang: 'es' }, 'lead', { mins: 30 }).body;
  expect(win('0', '7', '2026-12-15T03:00:00.000Z')).toContain(`de 0${NB}a${NB}7${NB}h`);
  expect(win('21', '24', '2026-12-16T00:00:00.000Z')).toContain(`de 21${NB}a${NB}24${NB}h`);
  expect(win('9:30', '21', '2026-12-15T12:30:00.000Z')).toContain(`de 9:30${NB}a${NB}21${NB}h`);
  expect(dueAlert({ ...side, rules: [BAN(2, '1', '7')], nextSweepISO: '2026-12-15T04:00:00.000Z', lang: 'es' }, {}, T.early).title).toBe(`Mové el auto antes de la 1${NB}h`);
  // the sides: Buenos Aires's by house number or left and right, a compass side as "lado …"; any other label as it is
  const SIDES = { 'Odd side': 'Mano impar', 'Even side': 'Mano par', 'Left side': 'Mano izquierda', 'Right side': 'Mano derecha',
    North: 'lado norte', South: 'lado sur', East: 'lado este', West: 'lado oeste', Northeast: 'lado noreste', Southwest: 'lado sudoeste', 'Both sides': 'Both sides' };
  for (const [en, es] of Object.entries(SIDES)) expect(renderOne({ ...AVE, blockside: en, lang: 'es' }, 'lead').body, en).toMatch(new RegExp(`^Av\\. Santa Fe \\(${es}\\):`));
  // day/month, the page's weekday abbreviations
  expect(sweepWhen(at('2026-12-16T10:00:00Z'), { city: 'buenos-aires', lang: 'es' })).toBe(`mié. 16/12, 7${NB}h`);
  expect(sweepWhen(at('2026-12-19T13:00:00Z'), { city: 'buenos-aires', lang: 'es' })).toBe(`sáb. 19/12, 10${NB}h`);
  expect(sweepWhen(at('2026-12-16T10:00:00Z'), { city: 'buenos-aires' })).toBe('Wed 12/16, 7 AM');
});

// ---- the parking timer and "I moved my car" ----
test('the parking timer in Spanish: the length as people say it, or the person\'s own time', () => {
  const tm = (o) => ({ kind: 'timer', corridor: 'Av. Santa Fe', city: 'buenos-aires', endsISO: '2026-12-15T18:40:00Z', lang: 'es', ...o });   // 15:40
  expect(timerCopy(tm({ mins: 120 }))).toEqual({ title: '⏱ Se termina tu tiempo', body: `Tus 2 horas en Av. Santa Fe terminan a las 15:40${NB}h.` });
  expect([60, 90, 150, 45].map((mins) => timerCopy(tm({ mins })).body.split(' en Av.')[0])).toEqual(['Tu hora', 'Tu hora y media', 'Tus 2 horas y media', 'Tus 45 minutos']);
  expect(timerCopy(tm({ mins: 60 })).body).toBe(`Tu hora en Av. Santa Fe termina a las 15:40${NB}h.`);
  expect(timerCopy(tm({ paid: 1 })).body).toBe(`Tu tiempo en Av. Santa Fe termina a las 15:40${NB}h.`);
  expect(timerCopy(tm({ mins: 30, corridor: '' })).body).toBe(`Tus 30 minutos terminan a las 15:40${NB}h.`);
  expect(timerCopy(tm({ mins: 30, endsISO: '2026-12-15T04:10:00Z' })).body).toBe(`Tus 30 minutos en Av. Santa Fe terminan a la 1:10${NB}h.`);
  const due = timerDue(tm({ mins: 120 }), {}, at('2026-12-15T18:30:00Z'));
  expect(due).toMatchObject({ key: 'timer', tag: 'curb-timer', urgent: true, title: '⏱ Se termina tu tiempo' });
  expect(`${due.title} ${due.body}`).not.toMatch(ENGLISH);
  expect(timerCopy({ ...tm({ mins: 120 }), lang: undefined }).body).toBe('Your 2 hours on Av. Santa Fe end at 3:40 PM.');
});

test('"I moved my car" answers in Spanish, and the moved request and answer carry the language', () => {
  const s = { ...AVE, lang: 'es' }, next = new Date('2026-12-16T10:00:00Z');
  expect(movedCopy('muted', s, { left: 1, next })).toEqual({ title: 'Listo',
    body: `No más alertas para Av. Santa Fe (Mano par) esta vez. Próxima restricción: mié. 16/12, 7${NB}h.` });
  expect(movedCopy('muted', s, { left: 0, next })).toEqual({ title: 'Ya está', body: `Próxima restricción: mié. 16/12, 7${NB}h.` });
  expect(movedCopy('cleared', s)).toEqual({ title: 'Lugar borrado', body: 'CURB te va a avisar donde estaciones la próxima vez.' });
  expect(movedCopy('over', s)).toEqual({ title: 'Esa restricción ya pasó', body: 'Las alertas siguen activas para la próxima.' });
  expect(movedCopy('unmuted', s)).toEqual({ title: 'Deshecho', body: 'Las alertas siguen activas para Av. Santa Fe (Mano par).' });
  expect(movedCopy('unmuted', { ...s, corridor: '', blockside: '' }).body).toBe('Las alertas siguen activas para tu cuadra.');
  for (const st of ['muted', 'cleared', 'over', 'unmuted']) {
    const c = movedCopy(st, s, { left: 1, next });
    expect(`${c.title} ${c.body}`, st).not.toMatch(ENGLISH);
    expect(`${c.title} ${c.body}`, st).not.toMatch(/[—–]| - |\b(AM|PM)\b/);
  }
  // the request: 'es' kept like 'fr', anything else dropped
  const req = { moved: true, sweep: AVE.nextSweepISO, cnn: '4185', sideKey: 'L', corridor: 'Av. Santa Fe', limits: '', blockside: 'Even side', city: 'buenos-aires' };
  expect(movedRequest({ ...req, lang: 'es' }).lang).toBe('es');
  expect(movedRequest({ ...req, lang: 'fr' }).lang).toBe('fr');
  for (const lang of [undefined, 'en', 'ES', 'es-AR', 1]) expect(movedRequest({ ...req, lang })).not.toHaveProperty('lang');
  // the answer: Spanish when the page asked in Spanish, or the watch is Spanish (a sweep that is over returns its watch's lang)
  const watch = { ...AVE, level: 'normal' };
  expect(movedAnswer({ state: 'unmuted', spot: watch }, T.eve, 'es').body.title).toBe('Deshecho');
  expect(movedAnswer({ state: 'unmuted', spot: { ...watch, lang: 'es' } }, T.eve).body.title).toBe('Deshecho');
  expect(movedAnswer({ state: 'over', lang: 'es' }, T.eve).body.title).toBe('Esa restricción ya pasó');
  expect(movedAnswer({ state: 'muted', spot: { ...watch, lang: 'es' }, notified: {} }, T.eve).body).toMatchObject({ state: 'muted', left: 2, title: 'Listo' });   // eve and lead left
  // the page's language wins over the watch's; French as before
  expect(movedAnswer({ state: 'unmuted', spot: { ...watch, lang: 'es' } }, T.eve, 'fr').body.title).toBe('Annulé');
  expect(movedAnswer({ state: 'over' }, T.eve).body.title).toBe('That sweep is over');
});

// ---- the saved watch: only 'fr' and 'es' ride ----
test('sanitizeSpot and sanitizeTimer keep lang "es" (and "fr"), and drop anything else', () => {
  const now = at('2026-12-15T12:00:00Z');
  expect(sanitizeSpot({ ...AVE, lang: 'es' }).lang).toBe('es');
  expect(sanitizeSpot({ ...AVE, lang: 'fr' }).lang).toBe('fr');
  const timer = { kind: 'timer', endsISO: '2026-12-15T14:00:00Z', mins: 120, cnn: '4185', sideKey: 'L', corridor: 'Av. Santa Fe', blockside: 'Even side', city: 'buenos-aires' };
  expect(sanitizeTimer({ ...timer, lang: 'es' }, now).lang).toBe('es');
  for (const lang of [undefined, '', 'en', 'ES', 'es-AR', 'es ', 'spa', 1, true, { es: 1 }, ['es']]) {
    expect(sanitizeSpot({ ...AVE, lang }), String(lang)).not.toHaveProperty('lang');
    expect(sanitizeTimer({ ...timer, lang }, now), String(lang)).not.toHaveProperty('lang');
  }
  // the avenue's rule keeps its no parking flag (34 & 61 = 32) and loses the towable bit, as before
  expect(sanitizeSpot({ ...AVE, rules: [{ ...BAN(2), flags: 34 }] }).rules[0].flags).toBe(32);
});

test('an English watch on the same Buenos Aires curb reads in English, with no lang or any value but "es" or "fr"', () => {
  for (const voice of VOICES) for (const lang of [undefined, 'en', 'ES', 'es-AR']) {
    const P = banPushes(voice, lang === undefined ? {} : { lang });
    expect([P.beve.title, P.beve.body], `${voice}/${lang}`).toEqual(['No parking from 7 AM tomorrow', 'Av. Santa Fe (Even side): no parking 7 AM to 9 PM. Move your car before then.']);
    expect([P.blead.title, P.blead.body], `${voice}/${lang}`).toEqual(['🚗 Move your car · ~20 min', 'Av. Santa Fe (Even side): no parking from 7 AM to 9 PM.']);
    expect(sweepPushes(voice, lang === undefined ? {} : { lang }).eve.title).toMatch(/^(🧹 Sweep day tomorrow|🧹 SWEEP DAY TOMORROW|Street cleaning tomorrow)$/);
  }
});
