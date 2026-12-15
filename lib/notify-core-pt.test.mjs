// lib/notify-core.js for a watch turned on from a Portuguese page (spot.lang 'pt': Lisbon, lib/i18n-pt.js): its pushes in Portugal's
// Portuguese ("Mude o carro", "o seu tempo", "9h", "das 19h às 9h", "ter. 15/12", "coima"), by its city's dialect; a residents' rule
// (flag 256) as EMEL's signs say it; English watches of the same city unchanged.
import { test, expect } from 'vitest';
import { CITIES } from './cities.js';
import { dueAlert, renderOne, movedCopy, sweepWhen, timerCopy, timerDue, fineIn, localHour, ptClock, PT_DIALECTS, VALID_LEVELS, VALID_VOICES } from './notify-core.js';
import { langField } from '../api/_spot.js';

const at = (iso) => Date.parse(iso);
const rule = (d, from, to, flags) => ({ weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d], fromhour: String(from), tohour: String(to),
  week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags });
// Wed Dec 16 2026 in Lisbon (UTC+0): a side for the zone's residents from 7 PM to 9 AM, as EMEL's "Tarifado + Residente noturno"
// curbs are at night (the map leaves those out for now; a Portuguese city's no parking or residents' hours are worded so)
const night = rule(3, 19, 9, 1 | 32 | 256);
const LX = (over = {}) => ({ corridor: 'Rua João da Silva', blockside: 'North side', city: 'lisbon', cnn: '25762224-25762221', sideKey: 'L',
  leadMinutes: 30, level: 'normal', voice: 'cheeky', rule: night, rules: [night], lang: 'pt', nextSweepISO: '2026-12-16T19:00:00.000Z', ...over });

test('Lisbon is configured in Portugal\'s Portuguese, and every Portuguese dialect a city uses has its pushes written', () => {
  expect(CITIES.lisbon.tz).toBe('Europe/Lisbon');
  expect(CITIES.lisbon.dialect).toBe('pt-PT');
  for (const [id, c] of Object.entries(CITIES)) if (/^pt-/.test(c.dialect || '')) expect(PT_DIALECTS, id).toContain(c.dialect);
  // the page's language is kept with the watch
  expect(langField('pt')).toEqual({ lang: 'pt' });
});

test('a residents\' rule\'s pushes in Portuguese, the same words in every voice', () => {
  for (const level of VALID_LEVELS) for (const voice of VALID_VOICES) {
    const p = dueAlert(LX({ level, voice }), {}, at('2026-12-16T18:40:00Z'));   // 18:40, 20 minutes before
    expect(p, `${level} ${voice}`).toMatchObject({ key: 'lead', title: '🚗 Mude o carro · ~20 min',
      body: 'Rua João da Silva (lado norte): só residentes das 19h às 9h.' });
  }
  expect(renderOne(LX(), 'eve')).toEqual(expect.objectContaining({ title: 'Só residentes amanhã a partir das 19h',
    body: 'Rua João da Silva (lado norte): só residentes das 19h às 9h. Sem o dístico de residente da zona? Mude o carro antes. O carro pode ser rebocado.' }));
  // an English watch of the same side stays as English words it
  expect(renderOne(LX({ lang: undefined }), 'eve').title).toBe('No parking from 7 PM tomorrow');
});

test('a no parking rule and a sweep in Portuguese: the hour with its article ("às 19h", "à 1h")', () => {
  const ban = rule(3, 1, 9, 32);
  expect(renderOne(LX({ rule: ban, rules: [ban], nextSweepISO: '2026-12-16T01:00:00.000Z' }), 'eve'))
    .toMatchObject({ title: 'Proibido estacionar amanhã a partir da 1h', body: 'Rua João da Silva (lado norte): proibido estacionar da 1h às 9h. Mude o carro antes. O carro pode ser rebocado.' });
  const sweep = rule(3, 8, 10, 0);
  const s = LX({ rule: sweep, rules: [sweep], nextSweepISO: '2026-12-16T08:00:00.000Z' });
  expect(renderOne(s, 'eve')).toMatchObject({ title: '🧹 Amanhã há limpeza', body: 'Rua João da Silva (lado norte): a varredora passa às 8h. Mude o carro esta noite e durma descansado.' });
  expect(renderOne(s, 'lead', { level: 'intense' }).body).toMatch(/^Rua João da Silva \(lado norte\): limpeza às 8h\. Última oportunidade fácil de evitar a coima de 60 €\./);
});

test('the clock, dates, money, the timer and "I moved my car" in Portuguese', () => {
  expect([ptClock(9), ptClock(19.5), ptClock(0), ptClock(1)]).toEqual(['9h', '19h30', '0h', '1h']);
  expect(localHour('2026-12-15T09:30:00Z', 'Europe/Lisbon', 'pt')).toBe('9h30');
  expect(localHour('2026-07-15T08:00:00Z', 'Europe/Lisbon', 'pt')).toBe('9h');   // summer time, UTC+1
  expect(sweepWhen(at('2026-12-16T19:00:00Z'), { city: 'lisbon', lang: 'pt' })).toBe('qua. 16/12, 19h');
  expect([fineIn('€30', 'pt'), fineIn('€2.10', 'pt'), fineIn('€1,100', 'pt')]).toEqual(['30 €', '2,10 €', '1 100 €']);
  const t = { kind: 'timer', city: 'lisbon', lang: 'pt', corridor: 'Rua Castilho', mins: 120, endsISO: '2026-12-15T15:40:00Z' };
  expect(timerCopy(t)).toEqual({ title: '⏱ O seu tempo está a acabar', body: 'As suas 2 horas na Rua Castilho acabam às 15h40.' });
  expect(timerCopy({ ...t, mins: 60 }).body).toBe('A sua hora na Rua Castilho acaba às 15h40.');
  expect(timerCopy({ ...t, mins: 30, corridor: 'Largo do Rato' }).body).toBe('Os seus 30 minutos no Largo do Rato acabam às 15h40.');
  expect(timerCopy({ ...t, paid: true, mins: undefined, endsISO: '2026-12-16T01:10:00Z' }).body).toBe('O seu tempo na Rua Castilho acaba à 1h10.');
  expect(timerDue(t, {}, at('2026-12-15T15:30:00Z'))).toMatchObject({ key: 'timer', title: '⏱ O seu tempo está a acabar' });
  // an English timer of the same street stays English
  expect(timerCopy({ ...t, lang: undefined }).body).toBe('Your 2 hours on Rua Castilho end at 3:40 PM.');
  expect(movedCopy('muted', LX(), { left: 1, next: at('2026-12-17T19:00:00Z') }))
    .toEqual({ title: 'Entendido', body: 'Não há mais alertas para Rua João da Silva (lado norte) desta vez. Próxima restrição: qui. 17/12, 19h.' });
  expect(movedCopy('over', LX()).title).toBe('Essa restrição já passou');
  expect(movedCopy('cleared', LX()).body).toBe('O CURB avisa-o onde estacionar da próxima vez.');
});

// A curb paid by day and residents' at night (owner pick 2026-12-15, "Build the view"): its residents' rules every night, cut at
// midnight (7 PM to midnight, midnight to 9 AM). A push says the night as one, to 9 AM, in Portuguese and in English; Friday's too,
// as Saturday by day is free (its sign: "EXCLUSIVO A RESIDENTES COM DÍSTICO DA ZONA DAS 19.00H ÀS 9.00H", no days)
test('a curb paid by day: a night\'s residents\' hours run to 9 AM, and its pushes say so', () => {
  const w = [0, 1, 2, 3, 4, 5, 6].flatMap((d) => [rule(d, 19, 24, 1 | 32 | 256), rule(d, 0, 9, 1 | 32 | 256)]);
  const fri = LX({ rule: w[10], rules: w, nextSweepISO: '2026-12-18T19:00:00.000Z' });   // Friday December 18, 7 PM in Lisbon (UTC+0)
  expect(dueAlert(fri, {}, at('2026-12-18T18:40:00Z'))).toMatchObject({ key: 'lead', body: 'Rua João da Silva (lado norte): só residentes das 19h às 9h.' });
  expect(renderOne({ ...fri, lang: undefined }, 'lead').body).toBe('Rua João da Silva (North side): no parking from 7 PM to 9 AM.');
  const wed = LX({ rule: w[6], rules: w, nextSweepISO: '2026-12-16T19:00:00.000Z' });
  expect(renderOne(wed, 'lead').body).toBe('Rua João da Silva (lado norte): só residentes das 19h às 9h.');
});
