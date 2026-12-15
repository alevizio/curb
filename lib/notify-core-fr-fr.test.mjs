// France's French alerts (Strasbourg, Rennes, Paris: city.json languages 'fr-FR', lib/city-configs.js `dialect`): a French
// watch on a city in France (the page puts lang:'fr' in the spot, as Montréal's does) is worded in France's French, "voiture",
// "amende", "mise en fourrière", the 24 hour clock as the page writes it ("7 h–20 h"); Montréal's watches keep Québec's words.
// Frozen clocks.
import { test, expect } from 'vitest';
import { dueAlert, timerCopy, movedCopy, sweepWhen } from './notify-core.js';
import { CITIES } from './cities.js';

const NB = ' ';
const VOICES = ['cheeky', 'drill', 'deadpan'];
const at = (iso) => Date.parse(iso);
const wk = { week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
// a periodic delivery bay as the page saves it (data flags 32): no parking Monday to Saturday 7 to 20
const ZL = (d) => ({ weekday: DOWS[d], fromhour: '7', tohour: '20', ...wk, flags: 32 });
const side = { corridor: 'Rue Saint-Honoré', blockside: 'Odd side', city: 'paris', cnn: '25554267-15643100', sideKey: 'L', leadMinutes: 30, lang: 'fr' };
// Paris is UTC+1 in December. Wednesday December 16 2026: 7 AM is 06:00Z; the eve 8 PM Tuesday, the morning 5 AM.
const SPOT = { ...side, rule: ZL(3), rules: [1, 2, 3, 4, 5, 6].map(ZL), nextSweepISO: '2026-12-16T06:00:00.000Z',
  eveningISO: '2026-12-15T19:00:00.000Z', morningISO: '2026-12-16T04:00:00.000Z' };
const T = { eve: at('2026-12-15T19:05:00Z'), lead: at('2026-12-16T05:40:00Z') };

const QUEBEC = /\b(auto|autos|stationné|bordure|balai|achève|contravention)\b/i;
const ENGLISH = /\b(tow|towed|tickets?|sweeps?|swept|sweeping|move|tonight|side|parking|your|before|undefined|null|NaN)\b/i;
function france(p, label) {
  expect(p, label).toBeTruthy();
  const text = `${p.title} ${p.body}`;
  expect(text, label).toMatch(/(voiture|stationnement|déplacez|interdit|nettoyage|balayeuse)/i);
  expect(text, label).not.toMatch(QUEBEC);
  expect(text, label).not.toMatch(ENGLISH);
  expect(text, label).not.toMatch(/\b(AM|PM)\b/);
  expect(text, label).not.toMatch(/<\/?(i|em)>|\*/);
  expect(text, label).not.toMatch(/ :| \?/);   // French spacing: no plain space before ":" or "?"
  expect(p.body.length, `${label} body len=${p.body.length}`).toBeLessThan(178);
}

test('the cities in France carry France\'s dialect to the sender (lib/cities.js, from city.json languages)', () => {
  for (const id of ['strasbourg', 'rennes', 'paris']) expect(CITIES[id].dialect, id).toBe('fr-FR');
  expect(CITIES.montreal.dialect).toBeUndefined();
});

test('a delivery bay\'s pushes say "stationnement interdit" and "déplacez votre voiture", 7 h–20 h, in every voice', () => {
  for (const voice of VOICES) {
    const s = (level) => ({ ...SPOT, voice, level });
    const eve = dueAlert(s('normal'), {}, T.eve), lead = dueAlert(s('normal'), {}, T.lead), loud = dueAlert(s('intense'), {}, T.lead);
    for (const [k, p] of Object.entries({ eve, lead, loud })) france(p, `${voice} ${k}`);
    expect(eve.title).toBe(`Stationnement interdit demain dès 7${NB}h`);
    expect(eve.body).toBe(`Rue Saint-Honoré (côté impair)${NB}: stationnement interdit 7${NB}h–20${NB}h. Déplacez votre voiture avant 7${NB}h. Mise en fourrière possible.`);
    expect(lead.title).toBe(`🚗 Déplacez votre voiture · ~20${NB}min`);
  }
});

test('a sweep (none in France yet) is worded in France\'s words too, and a Montréal watch keeps Québec\'s', () => {
  const sweep = { ...side, rule: undefined, rules: undefined, nextSweepISO: '2026-12-16T08:00:00.000Z', eveningISO: '2026-12-15T19:00:00.000Z' };
  for (const voice of VOICES) france(dueAlert({ ...sweep, voice, level: 'normal' }, {}, T.eve), `${voice} sweep eve`);
  const mtl = { corridor: 'rue Saint-Denis', blockside: 'East', city: 'montreal', cnn: '1030495', sideKey: 'R', leadMinutes: 30, lang: 'fr', voice: 'cheeky', level: 'normal',
    rule: { weekday: 'mon', fromhour: '9', tohour: '10', ...wk, months: [4, 5, 6, 7, 8, 9, 10, 11] },
    nextSweepISO: '2027-04-05T13:00:00.000Z', eveningISO: '2027-04-05T00:00:00.000Z' };
  mtl.rules = [mtl.rule];
  const q = dueAlert(mtl, {}, at('2027-04-05T00:05:00Z'));
  expect(q.body).toMatch(/Déplacez l’auto ce soir/);
});

test('the timer, "I moved my car" and the date in France\'s words', () => {
  const t = timerCopy({ ...side, kind: 'timer', mins: 120, endsISO: '2026-12-16T14:40:00.000Z' });
  expect(t.title).toBe('⏱ Votre temps est presque écoulé');
  expect(t.body).toBe(`Votre stationnement de 2 heures se termine à 15${NB}h${NB}40${NB}: Rue Saint-Honoré.`);
  expect(movedCopy('muted', SPOT, { left: 1, next: at('2026-12-17T06:00:00Z') }).body)
    .toBe(`Plus d’alerte cette fois-ci pour Rue Saint-Honoré (côté impair). Prochaine restriction${NB}: jeu. 17/12, 7${NB}h.`);
  expect(movedCopy('cleared', SPOT).title).toBe('Place effacée');
  expect(sweepWhen(at('2026-12-17T06:00:00Z'), SPOT)).toBe(`jeu. 17/12, 7${NB}h`);
});
