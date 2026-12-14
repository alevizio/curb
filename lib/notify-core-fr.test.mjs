// French alerts (owner pick 2026-12-08, "Build French alerts"): a watch turned on from a page showing French (lib/i18n-fr.js
// sets <html lang="fr">; index.html puts lang:'fr' in the spot it saves) gets every push in French, in the page's register
// (vous) and words, with times as the page writes them. A watch without it reads exactly as before. Frozen clocks, no store.
import { test, expect, vi } from 'vitest';
import { CITIES } from './cities.js';
import {
  dueAlert, plannedTimeline, renderOne, winterPlan, timerDue, timerCopy, movedCopy, sweepWhen, localHour, frClock, VALID_LEVELS, fineIn,
} from './notify-core.js';
import { sanitizeSpot, sanitizeTimer } from '../api/_spot.js';
import { movedRequest, movedAnswer } from '../api/_moved.js';

const NB = '\u00a0';
const VOICES = ['cheeky', 'drill', 'deadpan'];
const at = (iso) => Date.parse(iso);

// rue Saint-Denis in Montréal (data/montreal: block 1030495, East side, Mondays 9 to 10 AM; block 1221009, West side, weekdays
// 6:30 to 7:30 AM, a night sweep), Monday April 5 2027, the first week of the season.
const wk = { week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', months: [4, 5, 6, 7, 8, 9, 10, 11] };
const R9 = { weekday: 'mon', fromhour: '9', tohour: '10', ...wk }, R630 = { weekday: 'mon', fromhour: '6:30', tohour: '7:30', ...wk };
const DAY = { corridor: 'rue Saint-Denis', blockside: 'East', city: 'montreal', cnn: '1030495', sideKey: 'R', leadMinutes: 30, rule: R9, rules: [R9],
  nextSweepISO: '2027-04-05T13:00:00.000Z', eveningISO: '2027-04-05T00:00:00.000Z', morningISO: '2027-04-05T11:00:00.000Z' };   // 9 AM EDT
const NIGHT = { corridor: 'rue Saint-Denis', blockside: 'West', city: 'montreal', cnn: '1221009', sideKey: 'L', leadMinutes: 30, rule: R630, rules: [R630],
  nextSweepISO: '2027-04-05T10:30:00.000Z' };   // 6:30 AM EDT
const T = { eve: at('2027-04-05T00:05:00Z'), morn: at('2027-04-05T11:05:00Z'), lead: at('2027-04-05T12:40:00Z'),
  tonight: at('2027-04-05T01:30:00Z'), early: at('2027-04-05T04:30:00Z') };   // 8:05 PM, 7:05 AM, 8:40 AM, 9:30 PM, 12:30 AM
// every sweep push of both blocks, by voice: key → push, at its real moment through dueAlert (what the sender sends)
function sweepPushes(voice, over = {}) {
  const s = (level, base = DAY) => ({ ...base, voice, level, ...over });
  return { eve: dueAlert(s('normal'), {}, T.eve), morn: dueAlert(s('intense'), {}, T.morn), lead: dueAlert(s('normal'), {}, T.lead),
    leadLoud: dueAlert(s('intense'), {}, T.lead), tonight: dueAlert(s('normal', NIGHT), {}, T.tonight), early: dueAlert(s('normal', NIGHT), {}, T.early) };
}

// What every French push must be: French words, none of the English ones, no dashes, no italics, the 24 hour clock, short
const ENGLISH = /\b(tow|towed|tickets?|sweeps?|swept|sweeping|move|tonight|side|street cleaning)\b/i;
const FRENCH = /\b(nettoyage|balai|déplacez|bougez|passez|stationnement|stationnez|interdit|interdiction|auto|véhicule|alertes?)\b/i;
function french(p, label) {
  expect(p, label).toBeTruthy();
  const text = `${p.title} ${p.body}`;
  expect(p.title.length, label).toBeGreaterThan(0);
  expect(text, label).toMatch(FRENCH);
  expect(text, label).not.toMatch(ENGLISH);
  expect(text, label).not.toMatch(/\b(AM|PM)\b|\d:\d\d/);   // never the 12 hour clock
  expect(text, label).not.toMatch(/[—–]| - /);             // no dashes
  expect(text, label).not.toMatch(/<\/?(i|em)>|\*/);        // no italics
  expect(p.body.length, `${label} body len=${p.body.length}`).toBeLessThan(178);
}

test('Montréal: every sweep push in every voice reads in French, with the time as the page writes it', () => {
  for (const voice of VOICES) {
    const P = sweepPushes(voice, { lang: 'fr' });
    for (const [k, p] of Object.entries(P)) {
      french(p, `${voice}/${k}`);
      expect(`${p.title} ${p.body}`, `${voice}/${k}`).toContain('rue Saint-Denis');   // the block as the data has it
    }
    for (const k of ['eve', 'morn', 'leadLoud']) if (voice !== 'deadpan' || k !== 'leadLoud') expect(`${P[k].title} ${P[k].body}`, `${voice}/${k}`).toContain(`9${NB}h`);
    for (const k of ['tonight', 'early']) expect(`${P[k].title} ${P[k].body}`, `${voice}/${k}`).toContain(`6${NB}h${NB}30`);
    for (const k of ['eve', 'morn', 'lead', 'leadLoud']) if (voice !== 'deadpan' || !k.startsWith('lead')) expect(P[k].body, `${voice}/${k}`).toContain('(côté est)');
  }
  // the words, read once in full (the owner's review copy: Documents/curb-french-alerts/wording.md)
  expect(sweepPushes('cheeky', { lang: 'fr' }).eve).toMatchObject({ title: '🧹 Nettoyage demain',
    body: `Le balai passe à 9${NB}h : rue Saint-Denis (côté est). Déplacez l’auto ce soir et dormez sur vos deux oreilles.` });
  expect(sweepPushes('drill', { lang: 'fr' }).leadLoud).toMatchObject({ title: '🚨 20 MIN · PAS UN EXERCICE',
    body: `DÉPLACEZ L’AUTO. Nettoyage à 9${NB}h : rue Saint-Denis (côté est). MAINTENANT.` });
  expect(sweepPushes('deadpan', { lang: 'fr' }).lead).toMatchObject({ title: 'Nettoyage dans ~20 min : rue Saint-Denis', body: 'Le balai est ponctuel. Et vous?' });
  expect(sweepPushes('cheeky', { lang: 'fr' }).early).toMatchObject({ title: '🚗 Déplacez l’auto avant le balai',
    body: `Le balai passe à 6${NB}h${NB}30 : rue Saint-Denis (côté ouest). Bougez-la maintenant et restez sans contravention.` });
});

test('French changes the words only: the same push, tag, expiry and urgency at the same moment as in English', () => {
  for (const voice of VOICES) {
    const en = sweepPushes(voice), fr = sweepPushes(voice, { lang: 'fr' });
    for (const k of Object.keys(en)) {
      const strip = ({ title, body, ...rest }) => rest;
      expect(strip(fr[k]), `${voice}/${k}`).toEqual(strip(en[k]));
      expect(fr[k].title, `${voice}/${k}`).not.toBe(en[k].title);
    }
  }
  for (const level of VALID_LEVELS) {
    expect(plannedTimeline({ ...DAY, level, lang: 'fr' }).map((p) => [p.key, p.fireAtISO])).toEqual(plannedTimeline({ ...DAY, level }).map((p) => [p.key, p.fireAtISO]));
    for (const p of plannedTimeline({ ...DAY, level, lang: 'fr' })) french(p, `planned ${level}/${p.key}`);
  }
});

test('the test push ("Send me a test") renders the French watch\'s copy too', () => {
  for (const voice of VOICES) for (const tp of ['eve', 'morn', 'lead', 'tonight']) {
    french(renderOne({ ...DAY, lang: 'fr' }, tp, { voice, level: 'intense', mins: tp === 'lead' ? 30 : undefined }), `renderOne ${voice}/${tp}`);
  }
});

test('a long Montréal street and a compound side stay within the lock screen budget, and the fine reads "130 $"', () => {
  const long = { corridor: 'boulevard de Maisonneuve Ouest', blockside: 'Northwest', lang: 'fr' };
  for (const voice of VOICES) for (const [k, p] of Object.entries(sweepPushes(voice, long))) {
    french(p, `${voice}/${k}`);
    if (k !== 'tonight' && k !== 'early' && !(voice === 'deadpan' && k.startsWith('lead'))) expect(p.body).toContain('(côté nord-ouest)');
  }
  // a city with a published fine (Sherbrooke's, were it swept) says it the French way; Montréal has none, so none is said
  const fined = dueAlert({ ...DAY, city: 'sherbrooke', voice: 'cheeky', level: 'intense', lang: 'fr' }, {}, T.lead);
  expect(fined.body).toMatch(new RegExp(`une contravention de 130${NB}\\$\\.$`));
  expect(sweepPushes('cheeky', { lang: 'fr' }).leadLoud.body).toMatch(/éviter une contravention\.$/);
});

test('a fine in euros or pounds reads the French way too: the amount first, a decimal comma, the sign after (Europe)', () => {
  expect(fineIn('$130', 'fr')).toBe(`130${NB}$`);   // Sherbrooke's, as before
  expect(fineIn('€135', 'fr')).toBe(`135${NB}€`);
  expect(fineIn('€35.50', 'fr')).toBe(`35,50${NB}€`);
  expect(fineIn('£1,000', 'fr')).toBe(`1${NB}000${NB}£`);
  // what French can't word is left unsaid, as before ("up to $50"); city.json writes a fine the English way, sign first
  for (const f of ['', null, undefined, 'up to $50', '100 UF', '135 €', '$130 or more']) expect(fineIn(f, 'fr'), String(f)).toBe('');
  expect(fineIn('€135')).toBe('€135');   // English: as written
});

test('French clock and dates as lib/i18n-fr.js writes them on the page', () => {
  expect([frClock(8), frClock(8.5), frClock(12), frClock(21.25), frClock(0), frClock(24), frClock(0.5)])
    .toEqual([`8${NB}h`, `8${NB}h${NB}30`, `12${NB}h`, `21${NB}h${NB}15`, 'minuit', 'minuit', `0${NB}h${NB}30`]);
  expect(localHour('2027-04-05T13:00:00Z', 'America/Toronto', 'fr')).toBe(`9${NB}h`);
  expect(localHour('2027-04-05T23:40:00Z', 'America/Toronto', 'fr')).toBe(`19${NB}h${NB}40`);
  expect(localHour('2027-04-05T04:00:00Z', 'America/Toronto', 'fr')).toBe('minuit');
  expect(localHour('2027-04-05T13:00:00Z', 'America/Toronto')).toBe('9 AM');   // English as before
  // day/month, the page's weekday abbreviations
  expect(sweepWhen(at('2027-04-12T13:00:00Z'), { city: 'montreal', lang: 'fr' })).toBe(`lun. 12/4, 9${NB}h`);
  expect(sweepWhen(at('2027-04-12T13:00:00Z'), { city: 'montreal' })).toBe('Mon 4/12, 9 AM');
});

// ---- the winter keys: alternate sides (Madison, Milwaukee), no parking nights (Toronto), declared bans (Edmonton, Calgary), and
// the per night cities (Sherbrooke, Trois-Rivières, Ottawa) in the City's French words from city.json words_fr ----
const days = (a, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(a + 'T12:00:00Z') + i * 864e5).toISOString().slice(0, 10));
const listed = (dates, from, to, flags, x = {}) => ({ dates, fromhour: String(from), tohour: String(to), week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags, ...x });
const withWinter = (id, st, t, fn) => {
  const place = CITIES[id].place, idle = CITIES[id].place.nightly ? { nights: {} } : { state: 'waiting' };
  place.setWinter(st); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(t);
  try { fn(); } finally { place.setWinter(idle); vi.useRealTimers(); }
};
const everyVoice = (spot, fn) => { for (const voice of VOICES) for (const level of VALID_LEVELS) fn({ ...spot, voice, level, lang: 'fr' }, `${voice}/${level}`); };

test('Sherbrooke: the night push in the City\'s French words (words_fr.winter.nightly.why), the hours from midnight', () => {
  const R = listed(days('2026-12-01', 40), 0, 7, 13);
  const SH = { corridor: 'rue King Ouest', blockside: 'Northwest', city: 'sherbrooke', cnn: '1414', sideKey: 'R', leadMinutes: 30, rule: R, rules: [R], nextSweepISO: '2026-12-09T05:00:00.000Z' };
  const ON = { nights: { '2026-12-09': { state: 'on', at: '2026-12-08T21:00:00Z' } } }, four = at('2026-12-08T21:07:00Z'), one = at('2026-12-09T06:00:00Z');
  withWinter('sherbrooke', ON, four, () => everyVoice(SH, (s, l) => {
    const p = winterPlan(s, {}, four).due;
    expect(p, l).toMatchObject({ key: 'winter', mark: '2026-12-09T05:00:00.000Z', title: 'Déplacez votre auto avant minuit ce soir',
      body: `L'interdiction de stationner de nuit est maintenue cette nuit. Stationnement interdit de minuit à 7${NB}h : rue King Ouest.` });
    french(p, l);
  }));
  withWinter('sherbrooke', ON, one, () => expect(winterPlan({ ...SH, lang: 'fr' }, {}, one).due).toMatchObject({ title: 'Déplacez votre auto maintenant',
    body: `L'interdiction de stationner de nuit est maintenue cette nuit. Stationnement interdit jusqu’à 7${NB}h : rue King Ouest.` }));
  french(renderOne({ ...SH, lang: 'fr' }, 'tonight'), 'Sherbrooke test push');
  // the English watch is untouched
  withWinter('sherbrooke', ON, four, () => expect(winterPlan(SH, {}, four).due.title).toBe('Move your car by midnight tonight'));
});

test('Trois-Rivières: the zones the City closed and the street\'s zone, in French', () => {
  const A = listed(days('2026-12-01', 40), 1, 7, 13, { zone: 'A' }), AB = listed(days('2026-12-01', 40), 1, 7, 13, { zone: 'BA' });
  const TR = (r) => ({ corridor: 'rue des Forges', blockside: 'North', city: 'trois-rivieres', cnn: '80571', sideKey: 'L', leadMinutes: 30, rule: r, rules: [r], nextSweepISO: '2026-12-09T06:00:00.000Z' });
  const ON = { nights: { '2026-12-09': { state: 'on', zones: ['A', 'C'], words: '8 décembre : zones A et C', at: '2026-12-08T21:30:00Z' } } }, t = at('2026-12-08T22:10:00Z');
  withWinter('trois-rivieres', ON, t, () => {
    everyVoice(TR(A), (s, l) => {
      const p = winterPlan(s, {}, t).due;
      expect(p, l).toMatchObject({ title: `Déplacez votre auto avant 1${NB}h cette nuit`,
        body: `Trois-Rivières a fermé les zones A et C pour la nuit. Stationnement interdit de 1${NB}h${NB}à${NB}7${NB}h : rue des Forges (zone A).` });
      french(p, l);
    });
    expect(winterPlan({ ...TR(AB), lang: 'fr' }, {}, t).due.body).toMatch(/\(zones B et A\)\.$/);
  });
  // the City's own sentence, where it writes one, is French: a French watch says it as is
  withWinter('trois-rivieres', { nights: { '2026-12-09': { state: 'on', words: 'Fermeture de toutes les zones pour la nuit.', at: '2026-12-08T21:30:00Z' } } }, t,
    () => expect(winterPlan({ ...TR(A), lang: 'fr' }, {}, t).due.body).toMatch(/^Fermeture de toutes les zones pour la nuit\. /));
  expect(renderOne({ ...TR(A), lang: 'fr' }, 'tonight')).toMatchObject({ key: 'winter', body: expect.stringContaining('a fermé la zone A pour la nuit') });
});

test('Ottawa: a French watch never says the City\'s English post; each window in French, "ce soir" and "demain"', () => {
  const OV = listed(days('2026-12-01', 40), 19, 7, 13), DY = listed(days('2026-12-01', 40), 10, 19, 13);
  const OT = { corridor: 'Bank St', blockside: 'East', city: 'ottawa', cnn: '1', sideKey: 'L', leadMinutes: 30, rule: OV, rules: [OV, DY], nextSweepISO: '2026-12-10T00:00:00.000Z' };
  const both = { nights: { '2026-12-09': { state: 'on', windows: ['overnight'], words: 'A winter weather parking ban will be in effect tonight.', at: '2026-12-09T14:00:00Z' },
    '2026-12-10': { state: 'on', windows: ['daytime'], at: '2026-12-09T20:35:00Z' } } }, t = at('2026-12-09T20:40:00Z');
  withWinter('ottawa', both, t, () => everyVoice(OT, (s, l) => {
    const first = winterPlan(s, {}, t).due, second = winterPlan(s, { winter: first.mark }, t).due;
    expect(first, l).toMatchObject({ title: `Déplacez votre auto avant 19${NB}h ce soir`,
      body: `Interdiction de stationner en vigueur à Ottawa. Stationnement interdit de 19${NB}h${NB}à${NB}7${NB}h : Bank St.` });
    expect(second, l).toMatchObject({ title: `Déplacez votre auto avant 10${NB}h demain` });
    french(first, l); french(second, l);
  }));
});

test('declared bans (Edmonton, Calgary): one push in French, the City\'s hours when the rule has its own, towing said', () => {
  const C_DAY = listed(days('2026-12-21', 80), 0, 24, 15), C_NIGHT = listed(days('2026-12-21', 80), 21, 6, 15);
  const EDM = { corridor: '109 St NW', blockside: 'East', city: 'edmonton', cnn: '1', sideKey: 'R', leadMinutes: 30, rule: C_DAY, rules: [C_DAY], nextSweepISO: '2027-01-26T07:00:00.000Z' };
  const CAL = { corridor: '17 Ave SW', blockside: 'North', city: 'calgary', cnn: '1', sideKey: 'L', leadMinutes: 30, rule: C_NIGHT, rules: [C_NIGHT], nextSweepISO: '2027-01-27T04:00:00.000Z' };
  const on = { state: 'on', from: '2027-01-26', at: '2027-01-26T17:00:00Z', reason: 'The City declared a ban.' }, t = at('2027-01-26T17:10:00Z');
  withWinter('edmonton', on, t, () => everyVoice(EDM, (s, l) => {
    const p = winterPlan(s, {}, t).due;
    expect(p, l).toMatchObject({ key: 'winter', title: 'Déplacez votre auto : 109 St NW',
      body: 'Interdiction de stationner en vigueur à Edmonton. Cette rue est visée : stationnement interdit jusqu’à nouvel ordre. Les véhicules stationnés sont remorqués.' });
    french(p, l);
  }));
  withWinter('calgary', on, t, () => everyVoice(CAL, (s, l) => {
    const p = winterPlan(s, {}, t).due;
    expect(p.body, l).toContain(`stationnement interdit de 21${NB}h${NB}à${NB}6${NB}h jusqu’à nouvel ordre`);
    french(p, l);
  }));
  // the English reason (typed by hand) stays in English pushes only
  withWinter('edmonton', on, t, () => expect(winterPlan(EDM, {}, t).due.body).toMatch(/^The City declared a ban\. 109 St NW is a Phase 1 road/));
  french(renderOne({ ...EDM, lang: 'fr' }, 'tonight'), 'Edmonton test push');
});

test('Toronto\'s no parking nights (btonight, bearly) and the alternate side keys (wstart, wtonight, wearly, both sides) in French', () => {
  const ban = (d) => ({ weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d], fromhour: '2', tohour: '6', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', months: [1, 2, 3, 12], flags: 33 });
  const NY = { corridor: 'Kenneth Ave', blockside: 'West', city: 'toronto', cnn: '1', sideKey: 'L', leadMinutes: 30, rule: ban(3), rules: [0, 1, 2, 3, 4, 5, 6].map(ban), nextSweepISO: '2026-12-02T07:00:00.000Z' };
  everyVoice(NY, (s, l) => {
    const night = dueAlert(s, {}, at('2026-12-02T02:30:00Z')), late = dueAlert(s, {}, at('2026-12-02T05:30:00Z'));
    expect(night, l).toMatchObject({ key: 'tonight', title: 'Déplacez votre auto ce soir', body: `Stationnement interdit de 2${NB}h${NB}à${NB}6${NB}h : Kenneth Ave (côté ouest).` });
    expect(late, l).toMatchObject({ key: 'tonight', title: `Déplacez votre auto avant 2${NB}h` });
    french(night, l); french(late, l);
  });
  const MR = listed(days('2026-11-16', 60), 1, 7, 4);
  const MAD = { corridor: 'Jenifer St', blockside: 'North', city: 'madison', cnn: '1', sideKey: 'L', leadMinutes: 30, rule: MR, rules: [MR], nextSweepISO: '2026-12-01T07:00:00.000Z' };
  const ON = { state: 'on', from: '2026-12-01', at: '2026-11-30T22:10:00Z', reason: 'Madison called its first plowing.' };
  withWinter('madison', ON, at('2026-11-30T22:20:00Z'), () => everyVoice(MAD, (s, l) => {
    const p = winterPlan(s, {}, at('2026-11-30T22:20:00Z')).due;
    expect(p, l).toMatchObject({ title: 'Stationnement alterné dès ce soir', body: `Madison a activé le stationnement alterné. Ce soir, stationnez du côté impair, de 1${NB}h${NB}à${NB}7${NB}h.` });
    french(p, l);
  }));
  withWinter('madison', ON, at('2026-12-01T03:30:00Z'), () => everyVoice(MAD, (s, l) => {
    const p = dueAlert(s, { winter: '2026-12-01' }, at('2026-12-01T03:30:00Z'));
    expect(p, l).toMatchObject({ title: 'Passez du côté impair ce soir', body: `Stationnement interdit côté pair, de 1${NB}h${NB}à${NB}7${NB}h : Jenifer St.` });
    french(p, l);
    const early = dueAlert(s, { winter: '2026-12-01' }, at('2026-12-01T06:10:00Z'));
    expect(early.title).toBe(`Passez du côté impair avant 1${NB}h`);
    french(early, l);
  }));
  const MB = listed(['2026-12-01', '2026-12-02'], 2, 6, 12);
  const MKE = { corridor: 'S Clement Ave', blockside: 'West', city: 'milwaukee', cnn: '1', sideKey: 'L', leadMinutes: 30, rule: MB, rules: [MB], nextSweepISO: '2026-12-02T08:00:00.000Z' };
  everyVoice(MKE, (s, l) => {
    const p = dueAlert(s, {}, at('2026-12-02T03:30:00Z'));
    expect(p, l).toMatchObject({ title: 'Déplacez l’auto ce soir : S Clement Ave', body: `Stationnement interdit des deux côtés, de 2${NB}h${NB}à${NB}6${NB}h. Stationnez dans une rue voisine.` });
    french(p, l);
  });
});

// ---- the parking timer and "I moved my car" ----
test('the parking timer in French: the length as people say it, or the person\'s own time', () => {
  const tm = (o) => ({ kind: 'timer', corridor: 'rue Saint-Denis', city: 'montreal', endsISO: '2027-04-05T19:40:00Z', lang: 'fr', ...o });   // 3:40 PM EDT
  const words = (o) => timerCopy(tm(o)).body;
  expect(timerCopy(tm({ mins: 120 }))).toEqual({ title: '⏱ Votre temps achève', body: `Votre stationnement de 2 heures se termine à 15${NB}h${NB}40 : rue Saint-Denis.` });
  expect([60, 90, 150, 45].map((mins) => words({ mins }).split(' se termine')[0]))
    .toEqual(['Votre stationnement de 1 heure', 'Votre stationnement de 1 heure et demie', 'Votre stationnement de 2 heures et demie', 'Votre stationnement de 45 minutes']);
  expect(words({ paid: 1 })).toBe(`Votre temps de stationnement se termine à 15${NB}h${NB}40 : rue Saint-Denis.`);
  expect(words({ mins: 30, corridor: '' })).toBe(`Votre stationnement de 30 minutes se termine à 15${NB}h${NB}40.`);
  const due = timerDue(tm({ mins: 120 }), {}, at('2027-04-05T19:30:00Z'));
  expect(due).toMatchObject({ key: 'timer', tag: 'curb-timer', urgent: true });
  french(due, 'timer');
  expect(timerCopy({ ...tm({ mins: 120 }), lang: undefined }).body).toBe('Your 2 hours on rue Saint-Denis end at 3:40 PM.');
});

test('"I moved my car" answers in French, and the moved request and answer carry the language', () => {
  const s = { ...DAY, lang: 'fr' }, next = new Date('2027-04-12T13:00:00Z');
  expect(movedCopy('muted', s, { left: 1, next })).toEqual({ title: 'C’est noté',
    body: `Aucune autre alerte pour ce nettoyage : rue Saint-Denis (côté est). Prochain nettoyage : lun. 12/4, 9${NB}h.` });
  expect(movedCopy('muted', s, { left: 0, next })).toEqual({ title: 'C’est beau', body: `Prochain nettoyage : lun. 12/4, 9${NB}h.` });
  expect(movedCopy('cleared', s)).toEqual({ title: 'Stationnement effacé', body: 'CURB vous alertera là où vous vous stationnerez la prochaine fois.' });
  expect(movedCopy('over', s)).toEqual({ title: 'Ce nettoyage est passé', body: 'Les alertes restent activées pour le prochain.' });
  expect(movedCopy('unmuted', s)).toEqual({ title: 'Annulé', body: 'Les alertes restent activées : rue Saint-Denis (côté est).' });
  for (const st of ['muted', 'cleared', 'over', 'unmuted']) {
    const c = movedCopy(st, s, { left: 1, next });
    expect(`${c.title} ${c.body}`, st).not.toMatch(ENGLISH);
    expect(`${c.title} ${c.body}`, st).not.toMatch(/[—–]| - |\b(AM|PM)\b/);
  }
  // the request: 'fr' kept, anything else dropped
  const req = { moved: true, sweep: DAY.nextSweepISO, cnn: '1030495', sideKey: 'R', corridor: 'rue Saint-Denis', limits: '', blockside: 'East', city: 'montreal' };
  expect(movedRequest({ ...req, lang: 'fr' }).lang).toBe('fr');
  for (const lang of [undefined, 'en', 'FR', 'fr-CA', 1]) expect(movedRequest({ ...req, lang })).not.toHaveProperty('lang');
  // the answer: French when the page asked in French, or the watch is French (a sweep that is over returns its watch's lang)
  const watch = { ...DAY, level: 'normal' };
  expect(movedAnswer({ state: 'unmuted', spot: watch }, T.eve, 'fr').body.title).toBe('Annulé');
  expect(movedAnswer({ state: 'unmuted', spot: { ...watch, lang: 'fr' } }, T.eve).body.title).toBe('Annulé');
  expect(movedAnswer({ state: 'over', lang: 'fr' }, T.eve).body.title).toBe('Ce nettoyage est passé');
  expect(movedAnswer({ state: 'over' }, T.eve).body.title).toBe('That sweep is over');
  expect(movedAnswer({ state: 'unmuted', spot: watch }, T.eve).body).toEqual({ ok: true, state: 'unmuted', title: 'Undone', body: 'Alerts stay on for rue Saint-Denis (East).' });
});

// ---- the saved watch: only 'fr' rides ----
test('sanitizeSpot and sanitizeTimer keep lang only when it is exactly "fr"', () => {
  const now = at('2027-04-05T12:00:00Z');
  expect(sanitizeSpot({ ...DAY, lang: 'fr' }).lang).toBe('fr');
  const timer = { kind: 'timer', endsISO: '2027-04-05T14:00:00Z', mins: 120, cnn: '1030495', sideKey: 'R', corridor: 'rue Saint-Denis', blockside: 'East', city: 'montreal' };
  expect(sanitizeTimer({ ...timer, lang: 'fr' }, now).lang).toBe('fr');
  for (const lang of [undefined, '', 'en', 'FR', 'fr-CA', 'fr ', 1, true, { fr: 1 }, ['fr']]) {
    expect(sanitizeSpot({ ...DAY, lang }), String(lang)).not.toHaveProperty('lang');
    expect(sanitizeTimer({ ...timer, lang }, now), String(lang)).not.toHaveProperty('lang');
  }
  // an English save stores exactly what it stored before the field existed
  expect(sanitizeSpot({ ...DAY, lang: 'en' })).toEqual(sanitizeSpot(DAY));
  expect(sanitizeTimer({ ...timer, lang: 'en' }, now)).toEqual(sanitizeTimer(timer, now));
});

// ---- English watches are unchanged: the copy of the same Montréal blocks, as it read before French alerts (main a7bcb808) ----
const ENGLISH_COPY = {
  cheeky: {
    eve: ['🧹 Sweep day tomorrow', 'rue Saint-Denis (East) gets cleaned at 9 AM. Move tonight and skip the scramble.'],
    morn: ['☀️ Heads up: sweep today', "rue Saint-Denis (East) sweeps at 9 AM, a couple hours out. Don't fund the city today."],
    lead: ['🚗 Move the car', 'rue Saint-Denis (East) sweeps in ~20 min. Tickets here come quick.'],
    leadLoud: ['🚗 Move it · ~20 min', 'rue Saint-Denis (East) sweeps at 9 AM. Last easy chance before a ticket.'],
    tonight: ['🌙 Move it tonight', 'rue Saint-Denis (West) gets swept at 6:30 AM. Move it before bed and wake up ticket-free.'],
    early: ['🚗 Move it before the sweep', 'rue Saint-Denis (West) gets swept at 6:30 AM. Move it now and stay ticket-free.'],
  },
  drill: {
    eve: ['🧹 SWEEP DAY TOMORROW', 'rue Saint-Denis (East), 9 AM sharp. Consider yourself warned.'],
    morn: ['⏰ T-MINUS A FEW HOURS', 'rue Saint-Denis (East) sweeps at 9 AM. Move the vehicle.'],
    lead: ['🚨 20 min: move the car', 'rue Saint-Denis (East) sweeps at 9 AM. Go.'],
    leadLoud: ['🚨 20 MIN · NOT A DRILL', 'MOVE THE CAR. rue Saint-Denis (East) sweeps at 9 AM. NOW.'],
    tonight: ['🌙 MOVE THE CAR TONIGHT', 'rue Saint-Denis (West) sweeps at 6:30 AM. Do it before you sleep.'],
    early: ['🚨 MOVE THE CAR NOW', 'rue Saint-Denis (West) sweeps at 6:30 AM. Do it before then.'],
  },
  deadpan: {
    eve: ['Street cleaning tomorrow', 'rue Saint-Denis (East), 9 AM. Plan accordingly.'],
    morn: ['The truck comes at 9 AM', 'rue Saint-Denis (East) sweeps today. Just saying.'],
    lead: ['rue Saint-Denis sweeps in ~20 min', 'The truck is punctual. Are you?'],
    leadLoud: ['rue Saint-Denis sweeps in ~20 min', 'The truck is punctual. Are you?'],
    tonight: ['Street cleaning at 6:30 AM', 'rue Saint-Denis (West), overnight. Move it tonight.'],
    early: ['Street cleaning at 6:30 AM', 'rue Saint-Denis (West), this morning. Move it before then.'],
  },
};
test('an English watch on the same Montréal blocks reads exactly as before, with no lang or any value but "fr"', () => {
  for (const voice of VOICES) for (const lang of [undefined, 'en', 'FR', 'fr-CA']) {
    const P = sweepPushes(voice, lang === undefined ? {} : { lang });
    for (const [k, [title, body]] of Object.entries(ENGLISH_COPY[voice])) expect([P[k].title, P[k].body], `${voice}/${lang}/${k}`).toEqual([title, body]);
  }
});
