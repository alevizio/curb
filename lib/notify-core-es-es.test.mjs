// Spain's Spanish alerts (Barcelona: city.json languages 'es-ES', lib/city-configs.js `dialect`): a Spanish watch on a city in
// Spain (the page puts lang:'es' in the spot, as Buenos Aires's does) is worded in Spain's Spanish, tú, "coche", "aparcar",
// "acera", never Buenos Aires's voseo; Buenos Aires's watches keep theirs, an English watch reads as before. Frozen clocks.
import { test, expect } from 'vitest';
import './fixtures/city-buenos-aires.mjs';
import { dueAlert, timerCopy, movedCopy, sweepWhen, renderOne } from './notify-core.js';
import { CITIES } from './cities.js';

const NB = '\u00a0';
const VOICES = ['cheeky', 'drill', 'deadpan'];
const at = (iso) => Date.parse(iso);
const wk = { week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
// a residents-only side as the page saves it (data flags 33, saved & 61 = 33): no parking 8 AM to 8 PM every day
const RES = (d) => ({ weekday: DOWS[d], fromhour: '8', tohour: '20', ...wk, flags: 33 });
const side = { corridor: 'Carrer del Doctor Dou', blockside: 'Odd side', city: 'barcelona', cnn: '30227391-30227402', sideKey: 'L', leadMinutes: 30, lang: 'es' };
// Barcelona is UTC+1 in December. Tuesday December 15 2026: 8 AM is 07:00Z, the eve 8 PM Monday, the morning 6 AM.
const SPOT = { ...side, rule: RES(2), rules: [0, 1, 2, 3, 4, 5, 6].map(RES), nextSweepISO: '2026-12-15T07:00:00.000Z',
  eveningISO: '2026-12-14T19:00:00.000Z', morningISO: '2026-12-15T05:00:00.000Z' };
// no city in Spain sweeps yet: the same side timed as a sweep (no rules), 9 AM, and a night one at 5:30 AM
const DAY = { ...side, rule: undefined, rules: undefined, nextSweepISO: '2026-12-15T08:00:00.000Z', eveningISO: '2026-12-14T19:00:00.000Z', morningISO: '2026-12-15T06:00:00.000Z' };
const NIGHT = { ...DAY, blockside: 'Even side', nextSweepISO: '2026-12-15T04:30:00.000Z' };
const T = { eve: at('2026-12-14T19:05:00Z'), morn: at('2026-12-15T05:05:00Z'), lead: at('2026-12-15T06:40:00Z'), sweepMorn: at('2026-12-15T06:05:00Z'),
  sweepLead: at('2026-12-15T07:40:00Z'), tonight: at('2026-12-14T20:30:00Z'), early: at('2026-12-14T23:30:00Z') };

// Spain's words, never Buenos Aires's, nothing English or undefined, the 24 hour clock, no dashes or italics, short
const VOSEO = /\b(auto|autos|estacionar|estacioná|cuadra|mano|Movelo|Mové|movés|vos|zafá|zafar|plata|Dale|nomás|Acá|despertate|ahorrate|Hacelo|Actuá|corridas)\b/i;
const SPAIN = /(coche|aparcar|Mueve|Muévelo|limpieza|vehículo|multa|grúa)/i;
const ENGLISH = /\b(tow|towed|tickets?|sweeps?|swept|sweeping|move|tonight|side|cleaning|parking|your|before|undefined|null|NaN)\b/i;
function spain(p, label) {
  expect(p, label).toBeTruthy();
  const text = `${p.title} ${p.body}`;
  expect(text, label).toMatch(SPAIN);
  expect(text, label).not.toMatch(VOSEO);
  expect(text, label).not.toMatch(ENGLISH);
  expect(text, label).not.toMatch(/\b(AM|PM)\b/);
  expect(text, label).not.toMatch(/[—–]| - /);
  expect(text, label).not.toMatch(/<\/?(i|em)>|\*/);
  expect(p.body.length, `${label} body len=${p.body.length}`).toBeLessThan(178);
}

test('Barcelona carries Spain\'s dialect to the sender (lib/cities.js, from city.json languages)', () => {
  expect(CITIES.barcelona.dialect).toBe('es-ES');
  expect(CITIES['buenos-aires'].dialect).toBeUndefined();
  expect(CITIES.montreal.dialect).toBeUndefined();
});

test('a residents-only side\'s pushes say "prohibido aparcar" and "mueve el coche", at 8 h, in every voice', () => {
  for (const voice of VOICES) {
    const s = (level) => ({ ...SPOT, voice, level });
    const eve = dueAlert(s('normal'), {}, T.eve), morn = dueAlert(s('intense'), {}, T.morn), lead = dueAlert(s('normal'), {}, T.lead), loud = dueAlert(s('intense'), {}, T.lead);
    for (const [k, p] of Object.entries({ eve, morn, lead, loud })) spain(p, `${voice} ${k}`);
    expect(eve.title).toBe(`Prohibido aparcar mañana desde las 8${NB}h`);
    expect(eve.body).toBe(`Carrer del Doctor Dou (Acera impar): prohibido aparcar de 8${NB}a${NB}20${NB}h. Mueve el coche antes de las 8${NB}h.`);
    expect(morn.title).toBe(`Prohibido aparcar hoy desde las 8${NB}h`);
    expect(lead.title).toBe('🚗 Mueve el coche · ~20 min');
    expect(lead.body).toBe(`Carrer del Doctor Dou (Acera impar): prohibido aparcar de 8${NB}a${NB}20${NB}h.`);
  }
});

test('sweep pushes (no city in Spain sweeps yet) are Spain\'s too: "limpieza", "Muévelo", the night one by 21 h', () => {
  for (const voice of VOICES) {
    const s = (level, base = DAY) => ({ ...base, voice, level });
    const pushes = { eve: dueAlert(s('normal'), {}, T.eve), morn: dueAlert(s('intense'), {}, T.sweepMorn), lead: dueAlert(s('normal'), {}, T.sweepLead),
      loud: dueAlert(s('intense'), {}, T.sweepLead), tonight: dueAlert(s('normal', NIGHT), {}, T.tonight), early: dueAlert(s('normal', NIGHT), {}, T.early + 2 * 3600e3) };
    for (const [k, p] of Object.entries(pushes)) spain(p, `${voice} ${k}`);
  }
  expect(dueAlert({ ...DAY, voice: 'cheeky', level: 'normal' }, {}, T.eve).body).toBe(`Carrer del Doctor Dou (Acera impar): pasa a las 9${NB}h. Mueve el coche esta noche y ahórrate las prisas.`);
});

test('the same watch from the English page reads as before, and Buenos Aires keeps its voseo', () => {
  const en = dueAlert({ ...SPOT, lang: undefined, voice: 'cheeky', level: 'normal' }, {}, T.lead);
  expect(en.title).toBe('🚗 Move your car · ~20 min');
  expect(en.body).toBe('Carrer del Doctor Dou (Odd side): no parking from 8 AM to 8 PM.');
  const ba = { corridor: 'Av. Santa Fe', blockside: 'Even side', city: 'buenos-aires', cnn: '4185', sideKey: 'L', leadMinutes: 30, lang: 'es', voice: 'cheeky', level: 'normal',
    rule: { weekday: 'tue', fromhour: '7', tohour: '21', ...wk, flags: 32 }, rules: [{ weekday: 'tue', fromhour: '7', tohour: '21', ...wk, flags: 32 }],
    nextSweepISO: '2026-12-15T10:00:00.000Z', eveningISO: '2026-12-14T23:00:00.000Z' };
  expect(dueAlert(ba, {}, at('2026-12-15T09:40:00Z')).title).toBe('🚗 Mové el auto · ~20 min');
});

test('"I moved my car", the timer and the next sweep\'s date in Spain\'s words', () => {
  const nx = at('2026-12-16T07:00:00Z');
  expect(movedCopy('muted', SPOT, { left: 1, next: nx })).toEqual({ title: 'Listo', body: `No más alertas para Carrer del Doctor Dou (Acera impar) esta vez. Próxima restricción: mié. 16/12, 8${NB}h.` });
  expect(movedCopy('cleared', SPOT)).toEqual({ title: 'Sitio borrado', body: 'CURB te avisará donde aparques la próxima vez.' });
  expect(movedCopy('over', SPOT).title).toBe('Esa restricción ya ha pasado');
  expect(sweepWhen(nx, SPOT)).toBe(`mié. 16/12, 8${NB}h`);
  const timer = { kind: 'timer', city: 'barcelona', corridor: 'Carrer de Mallorca', lang: 'es', endsISO: '2026-12-15T10:40:00.000Z', mins: 120 };
  expect(timerCopy(timer)).toEqual({ title: '⏱ Se termina tu tiempo', body: `Tus 2 horas en Carrer de Mallorca terminan a las 11:40${NB}h.` });
});

// Valencia's orange zone (owner pick 2026-12-15, "Build the view"): paid in its hours, then residents only, its residents' hours
// permit rules (flags 1 | 32 | 256) as the page saves them, day by day (a night to midnight, then the morning), a holiday on its
// date. Its pushes say "solo residentes" as its page does, its side by its compass word, and where the residents' hours end when
// they run on into the next ones (Saturday 3 PM to Monday 9 AM; Christmas Eve's 8 PM to Saturday 9 AM)
const DW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const res = ([d, f, t]) => ({ weekday: DW[d], fromhour: String(f), tohour: String(t), ...wk, flags: 289 });
const ORANGE = { corridor: 'Carrer de Sant Vicent Màrtir', blockside: 'Southeast side', city: 'valencia', cnn: '25767304-13388934051', sideKey: 'R',
  leadMinutes: 30, lang: 'es', level: 'normal', voice: 'cheeky',
  rules: [...[...[1, 2, 3, 4, 5].flatMap((d) => [[d, 20, 24], [d + 1, 0, 9]]), [6, 15, 24], [0, 0, 24], [1, 0, 9]].map(res),
    { dates: ['2026-12-25'], fromhour: '9', tohour: '20', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 289 }] };
test('Valencia: an orange side\'s pushes say "solo residentes", its side in Spanish, and where its residents\' hours end', () => {
  // Tuesday December 15 2026, 8 PM in Valencia (UTC+1): to 9 AM
  const tue = { ...ORANGE, rule: ORANGE.rules[2], nextSweepISO: '2026-12-15T19:00:00.000Z' };
  const lead = dueAlert(tue, {}, at('2026-12-15T18:40:00Z'));
  spain(lead, 'lead');
  expect(lead.body).toBe(`Carrer de Sant Vicent Màrtir (acera sudeste): solo residentes de 20${NB}a${NB}9${NB}h.`);
  expect(renderOne(tue, 'eve')).toMatchObject({ title: `Solo residentes mañana desde las 20${NB}h`,
    body: `Carrer de Sant Vicent Màrtir (acera sudeste): solo residentes de 20${NB}a${NB}9${NB}h. ¿Sin tarjeta de residente? Mueve el coche antes de las 20${NB}h.` });
  // Saturday 3 PM, to Monday 9 AM
  const sat = dueAlert({ ...ORANGE, rule: ORANGE.rules[10], nextSweepISO: '2026-12-19T14:00:00.000Z' }, {}, at('2026-12-19T13:40:00Z'));
  spain(sat, 'saturday');
  expect(sat.body).toBe(`Carrer de Sant Vicent Màrtir (acera sudeste): solo residentes de 15${NB}h al lunes a las 9${NB}h.`);
  // Thursday December 24, 8 PM: Christmas is residents only all day, to Saturday 9 AM
  const eve = dueAlert({ ...ORANGE, rule: ORANGE.rules[6], nextSweepISO: '2026-12-24T19:00:00.000Z' }, {}, at('2026-12-24T18:40:00Z'));
  expect(eve.body).toBe(`Carrer de Sant Vicent Màrtir (acera sudeste): solo residentes de 20${NB}h al sábado a las 9${NB}h.`);
  // Barcelona's residents-only hours (flag 33, no permit flag) keep their words
  expect(dueAlert(SPOT, {}, T.lead).body).toBe(`Carrer del Doctor Dou (Acera impar): prohibido aparcar de 8${NB}a${NB}20${NB}h.`);
});
