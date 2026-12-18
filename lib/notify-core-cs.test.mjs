// Czech alerts (Prague): a watch turned on from a page showing Czech (lib/i18n-cs.js sets <html lang="cs">; the city page puts
// lang:'cs' in the spot it saves) gets every push in Czech, in the words of TSK's block cleaning (blokové čištění, přeparkujte,
// pokuta, odtah), in "vy" and never with a past tense about the person, with the window as TSK writes it ("8:00–15:00"). A watch
// without it reads exactly as before.
import { test, expect, vi, afterEach } from 'vitest';
import { CITIES } from './cities.js';
import { dueAlert, plannedTimeline, timerCopy, movedCopy, sweepWhen, localHour, csClock, fineIn, VALID_LEVELS } from './notify-core.js';
import { sanitizeSpot, sanitizeTimer, langField } from '../api/_spot.js';

afterEach(() => { vi.useRealTimers(); });
const VOICES = ['cheeky', 'drill', 'deadpan'];
const NB = '\u00a0';
const at = (iso) => Date.parse(iso);
const none = { week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0' };
// Kafkova, north side: TSK's block cleaning on its listed dates, 8:00 to 15:00, both sides alike (a "Zákaz zastavení" sign with the
// plate "ČIŠTĚNÍ KOMUNIKACE"); Wed 7 April 2027, 8:00 in Prague (CEST, UTC+2, since the last Sunday of March)
const D = { weekday: '', fromhour: '8', tohour: '15', ...none, flags: 1, dates: ['2027-04-07', '2027-10-05'] };
const side = { corridor: 'Kafkova', blockside: 'North side', city: 'prague', cnn: 'p-kafkova-1', sideKey: 'L', leadMinutes: 30 };
const DAY = { ...side, rule: D, rules: [D], nextSweepISO: '2027-04-07T06:00:00.000Z', eveningISO: '2027-04-06T18:00:00.000Z', morningISO: '2027-04-07T04:00:00.000Z' };
// a night's cleaning from midnight, the night of Tuesday 6 into Wednesday 7 April, and one from 2:00, whose push sent after
// midnight is worded for that morning ("early")
const N0 = { ...D, fromhour: '0', tohour: '6', dates: ['2027-04-07'] };
const NIGHT = { ...side, rule: N0, rules: [N0], nextSweepISO: '2027-04-06T22:00:00.000Z' };
const N2 = { ...D, fromhour: '2', tohour: '6', dates: ['2027-04-07'] };
const EARLY = { ...side, rule: N2, rules: [N2], nextSweepISO: '2027-04-07T00:00:00.000Z' };
const T = { tonight: at('2027-04-06T19:05:00Z'), early: at('2027-04-06T22:30:00Z'), eve: at('2027-04-06T18:05:00Z'), morn: at('2027-04-07T04:05:00Z'), lead: at('2027-04-07T05:40:00Z') };
function pushes(voice, over = {}) {
  const s = (level, base) => ({ ...base, voice, level, ...over });
  return { tonight: dueAlert(s('normal', NIGHT), {}, T.tonight), early: dueAlert(s('normal', EARLY), {}, T.early), eve: dueAlert(s('normal', DAY), {}, T.eve),
    morn: dueAlert(s('intense', DAY), {}, T.morn), lead: dueAlert(s('normal', DAY), {}, T.lead), leadLoud: dueAlert(s('intense', DAY), {}, T.lead) };
}
const ENGLISH = /\b(the|tow|towed|tickets?|sweeps?|swept|sweeping|move|tonight|side|street cleaning|car|minutes|parking)\b|\b(AM|PM)\b/i;
const CZECH = /čištění|přeparkujte|vozidlo|pokut|odtah|strana|zákaz/i;
// formal ("vy": přeparkujte, never přeparkuj) and gender neutral (no past tense about the person: never "jste", "přeparkoval")
const NOT_NEUTRAL = /\bjste\b|přeparkuj(?!te)|přeparkoval|zaparkoval/i;
function czech(p, label) {
  expect(p, label).toBeTruthy();
  const text = `${p.title} ${p.body}`;
  expect(text, label).toMatch(CZECH);
  expect(text, label).not.toMatch(ENGLISH);
  // nor the short words the page's own check reads as English (sweep-window-words.test.mjs), Czech's "to" among them
  expect(text, label).not.toMatch(/\b(to|in|for|and|now|until|night|before|No)\b/);
  expect(text, label).not.toMatch(/\d{1,2}(:\d\d)?\s?[AP]\.?M\b/i);   // no English clock ("12:00 PM")
  expect(text, label).not.toMatch(/\b0\d:\d\d|\b\d{1,2}\.\d\d\b/);   // TSK's clock, "8:00", never "08:00" or "8.00"
  expect(text, label).not.toMatch(NOT_NEUTRAL);
  expect(text, label).not.toMatch(/ - |—|<\/?(i|em)>|\*/);   // no dashes as punctuation, no italics
  expect(p.body.length, `${label} body`).toBeLessThan(178);
}

test('Prague: every push in every voice reads in Czech, with the window as TSK writes it', () => {
  expect(CITIES.prague).toMatchObject({ tz: 'Europe/Prague', fine: 'CZK 1,500', tow: 'sometimes' });
  for (const voice of VOICES) {
    const P = pushes(voice, { lang: 'cs' });
    for (const [k, p] of Object.entries(P)) {
      czech(p, `${voice}/${k}`);
      expect(`${p.title} ${p.body}`, `${voice}/${k}`).toContain('Kafkova');
    }
    expect(`${P.tonight.title} ${P.tonight.body}`).toContain('0:00–6:00');
    expect(`${P.early.title} ${P.early.body}`).toContain('2:00–6:00');
    for (const k of ['eve', 'morn']) expect(`${P[k].title} ${P[k].body}`, `${voice}/${k}`).toContain('8:00–15:00');
    expect(P.tonight.body).toContain('Kafkova (severní strana)');
  }
  // the words, read once in full
  const cheeky = pushes('cheeky', { lang: 'cs' });
  expect(cheeky.tonight).toMatchObject({ title: '🌙 Přeparkujte dnes večer',
    body: `Kafkova (severní strana): čištění dnes v${NB}noci 0:00–6:00. Přeparkujte před spaním a${NB}ráno vás nečeká pokuta.` });
  expect(cheeky.eve).toMatchObject({ title: '🧹 Zítra blokové čištění',
    body: `Kafkova (severní strana): čištění 8:00–15:00. Přeparkujte už dnes večer a${NB}zítra máte klid.` });
  expect(cheeky.lead).toMatchObject({ title: '🚗 Přeparkujte auto', body: `Kafkova (severní strana): čištění za ~20${NB}min. Pokuty tu padají rychle.` });
  // the fine as Czech writes it, and the tow the City may make (city.json tow 'sometimes')
  expect(cheeky.leadLoud).toMatchObject({ title: `🚗 Přeparkujte · ~20${NB}min`,
    body: `Kafkova (severní strana): čištění 8:00–15:00. Poslední snadná šance vyhnout se pokutě 1${NB}500${NB}Kč a${NB}odtahu.` });
  expect(cheeky.early).toMatchObject({ title: '🚗 Přeparkujte před čištěním', body: `Kafkova (severní strana): čištění 2:00–6:00. Přeparkujte hned a${NB}pokuta vás mine.` });
  expect(pushes('drill', { lang: 'cs' }).leadLoud).toMatchObject({ title: `🚨 20${NB}MIN · TOTO NENÍ CVIČENÍ`, body: 'PŘEPARKUJTE. Kafkova (severní strana): čištění 8:00–15:00. HNED.' });
  expect(pushes('deadpan', { lang: 'cs' }).lead).toMatchObject({ title: `Čištění za ~20${NB}min: Kafkova`, body: `Zametací vůz je dochvilný. A${NB}vy?` });
  expect(pushes('deadpan', { lang: 'cs' }).morn).toMatchObject({ title: 'Čištění 8:00–15:00', body: 'Kafkova (severní strana), dnes. Jen aby se neřeklo.' });
  // the sides as the page labels them
  const eve = (blockside, corridor = 'Kafkova') => dueAlert({ ...DAY, blockside, corridor, lang: 'cs', voice: 'cheeky', level: 'normal' }, {}, T.eve).body;
  expect(eve('Odd side')).toMatch(/^Kafkova \(lichá strana\): čištění 8:00–15:00\./);
  expect(eve('Even side')).toMatch(/^Kafkova \(sudá strana\): /);
  expect(eve('Southeast side')).toMatch(/^Kafkova \(jihovýchodní strana\): /);
  expect(eve('', '')).toMatch(/^Vaše ulice: čištění 8:00–15:00\./);
});

test('Czech changes the words only: the same push, tag, expiry and urgency at the same moment as in English', () => {
  for (const voice of VOICES) {
    const en = pushes(voice), s = pushes(voice, { lang: 'cs' });
    for (const k of Object.keys(en)) {
      const strip = ({ title, body, ...rest }) => rest;
      expect(strip(s[k]), `${voice}/${k}`).toEqual(strip(en[k]));
      expect(s[k].title, `${voice}/${k}`).not.toBe(en[k].title);
    }
  }
  for (const level of VALID_LEVELS) for (const base of [DAY, NIGHT]) {
    const plan = (spot) => plannedTimeline(spot).map((p) => [p.key, p.tag, p.fireAtISO]);
    expect(plan({ ...base, level, lang: 'cs' }), level).toEqual(plan({ ...base, level }));
    for (const p of plannedTimeline({ ...base, level, lang: 'cs' })) czech(p, `planned ${level}/${p.key}`);
  }
  // by Prague's clock in summer time: 20:00 the evening before, 6:00, 7:30
  expect(plannedTimeline({ ...DAY, level: 'intense', lang: 'cs' }).map((p) => [p.key, p.fireAtISO]))
    .toEqual([['eve', '2027-04-06T18:00:00.000Z'], ['morn', '2027-04-07T04:00:00.000Z'], ['lead', '2027-04-07T05:30:00.000Z']]);
});

test('the night push lands at 9 PM the evening before, by Prague\'s clock in summer time and in winter time', () => {
  expect(dueAlert({ ...NIGHT, lang: 'cs' }, {}, at('2027-04-06T18:55:00Z'))).toBeNull();   // 20:55 CEST
  expect(dueAlert({ ...NIGHT, lang: 'cs' }, {}, at('2027-04-06T19:00:00Z'))).toMatchObject({ key: 'tonight', title: '🌙 Přeparkujte dnes večer' });
  // the autumn cleaning after the clocks go back (31 October 2027): the night of Tuesday 9 into Wednesday 10 November, CET
  const W = { ...N0, dates: ['2027-11-10'] }, autumn = { ...NIGHT, rule: W, rules: [W], nextSweepISO: '2027-11-09T23:00:00.000Z', lang: 'cs' };
  expect(dueAlert(autumn, {}, at('2027-11-09T19:55:00Z'))).toBeNull();   // 20:55 CET
  expect(dueAlert(autumn, {}, at('2027-11-09T20:00:00Z'))).toMatchObject({ key: 'tonight',
    body: `Kafkova (severní strana): čištění dnes v${NB}noci 0:00–6:00. Přeparkujte před spaním a${NB}ráno vás nečeká pokuta.` });
});

test('a no parking rule (flag 32) in Czech: the sign\'s words in every voice, and the tow the City may make', () => {
  const B = { ...D, flags: 32 }, ban = { ...DAY, rule: B, rules: [B], lang: 'cs' };
  for (const voice of VOICES) {
    const eve = dueAlert({ ...ban, voice, level: 'normal' }, {}, T.eve), lead = dueAlert({ ...ban, voice, level: 'normal' }, {}, T.lead);
    expect(eve, voice).toMatchObject({ key: 'eve', title: 'Zítra zákaz stání od 8:00',
      body: 'Kafkova (severní strana): zákaz stání 8:00–15:00. Přeparkujte do té doby. Auto může být odtaženo.' });
    expect(lead, voice).toMatchObject({ key: 'lead', title: `🚗 Přeparkujte · ~20${NB}min`, body: 'Kafkova (severní strana): zákaz stání 8:00–15:00.' });
    czech(eve, `ban ${voice}/eve`); czech(lead, `ban ${voice}/lead`);
  }
  const NB0 = { ...N0, flags: 32 };
  expect(dueAlert({ ...NIGHT, rule: NB0, rules: [NB0], lang: 'cs' }, {}, T.tonight))
    .toMatchObject({ key: 'tonight', title: 'Přeparkujte dnes večer', body: 'Kafkova (severní strana): zákaz stání 0:00–6:00.' });
});

test('the clock, the date, the fine and "I moved my car" in Czech', () => {
  expect([csClock(8), csClock(15), csClock(7.5), csClock(0), csClock(21)]).toEqual(['8:00', '15:00', '7:30', '0:00', '21:00']);
  expect(localHour('2027-04-07T06:00:00.000Z', 'Europe/Prague', 'cs')).toBe('8:00');   // CEST, UTC+2
  expect(localHour('2027-11-10T07:00:00.000Z', 'Europe/Prague', 'cs')).toBe('8:00');   // CET, UTC+1
  expect(localHour('2027-04-06T19:00:00.000Z', 'Europe/Prague', 'cs')).toBe('21:00');
  expect(localHour('2027-04-07T06:00:00.000Z', 'Europe/Prague')).toBe('8 AM');   // English, as before
  expect(fineIn('CZK 1,500', 'cs')).toBe(`1${NB}500${NB}Kč`);
  expect(fineIn('CZK 40', 'cs')).toBe(`40${NB}Kč`);
  expect(fineIn('CZK 1,500')).toBe('CZK 1,500');   // English: as written
  const spot = { ...DAY, lang: 'cs' };
  expect(sweepWhen(at('2027-04-07T06:00:00Z'), spot)).toBe(`st 7.${NB}4. v${NB}8:00`);
  expect(sweepWhen(at('2027-10-05T06:00:00Z'), spot)).toBe(`út 5.${NB}10. v${NB}8:00`);
  expect(sweepWhen(at('2027-04-07T11:00:00Z'), spot)).toBe(`st 7.${NB}4. ve${NB}13:00`);   // "ve" before "třináct"
  // a window from midnight is named by its night; from 2:00, with its hour
  expect(sweepWhen(at('2027-11-09T23:00:00Z'), spot)).toBe(`v${NB}noci z${NB}út na${NB}st 10.${NB}11.`);
  expect(sweepWhen(at('2027-04-07T00:00:00Z'), spot)).toBe(`v${NB}noci z${NB}út na${NB}st 7.${NB}4., ve${NB}2:00`);
  // "ze" before středa, čtvrtek and sobota, as Czech says them: "ze středy", "ze soboty"
  expect(sweepWhen(at('2027-04-07T22:00:00Z'), spot)).toBe(`v${NB}noci ze${NB}st na${NB}čt 8.${NB}4.`);
  expect(sweepWhen(at('2027-04-10T22:00:00Z'), spot)).toBe(`v${NB}noci ze${NB}so na${NB}ne 11.${NB}4.`);
  expect(sweepWhen(at('2027-04-11T22:00:00Z'), spot)).toBe(`v${NB}noci z${NB}ne na${NB}po 12.${NB}4.`);
  expect(movedCopy('muted', spot, { left: 1, next: at('2027-10-05T06:00:00Z') })).toEqual({ title: 'Rozumím',
    body: `Kafkova (severní strana): k${NB}tomuto čištění už další upozornění nepřijdou. Příští čištění: út 5.${NB}10. v${NB}8:00.` });
  // a night's date ends the sentence with its own period, never two
  expect(movedCopy('muted', spot, { left: 0, next: at('2027-11-09T23:00:00Z') })).toEqual({ title: 'Hotovo', body: `Příští čištění: v${NB}noci z${NB}út na${NB}st 10.${NB}11.` });
  expect(movedCopy('over', spot)).toEqual({ title: 'Toto čištění už skončilo', body: `Upozornění zůstávají zapnutá i${NB}pro příští.` });
  expect(movedCopy('unmuted', spot)).toEqual({ title: 'Vráceno zpět', body: 'Kafkova (severní strana): upozornění zůstávají zapnutá.' });
  expect(movedCopy('cleared', spot)).toEqual({ title: 'Uložené místo smazáno', body: 'CURB vás upozorní tam, kde zaparkujete příště.' });
  for (const st of ['muted', 'over', 'unmuted', 'cleared']) {
    const m = movedCopy(st, spot, { left: 1, next: at('2027-10-05T06:00:00Z') }), text = `${m.title} ${m.body}`;
    expect(text, st).not.toMatch(ENGLISH);
    expect(text, st).not.toMatch(NOT_NEUTRAL);
  }
  expect(movedCopy('muted', { ...DAY }, { left: 1 }).title).toBe('Got it');   // an English watch as before
});

test('the parking timer in Czech, its length counted as Czech counts it', () => {
  const t = { kind: 'timer', city: 'prague', corridor: 'Kafkova', endsISO: '2026-12-15T14:40:00.000Z', lang: 'cs' };   // 15:40 CET
  expect(timerCopy({ ...t, mins: 120 })).toEqual({ title: '⏱ Čas brzy vyprší', body: `Vaše 2 hodiny parkování v${NB}ulici Kafkova končí v${NB}15:40.` });
  expect(timerCopy({ ...t, mins: 60 }).body).toBe(`Vaše hodina parkování v${NB}ulici Kafkova končí v${NB}15:40.`);
  expect(timerCopy({ ...t, mins: 90 }).body).toBe(`Vaše hodina a${NB}půl parkování v${NB}ulici Kafkova končí v${NB}15:40.`);
  expect(timerCopy({ ...t, mins: 150 }).body).toBe(`Vaše 2,5 hodiny parkování v${NB}ulici Kafkova končí v${NB}15:40.`);
  expect(timerCopy({ ...t, mins: 240 }).body).toBe(`Vaše 4 hodiny parkování v${NB}ulici Kafkova končí v${NB}15:40.`);
  expect(timerCopy({ ...t, mins: 300 }).body).toBe(`Vašich 5 hodin parkování v${NB}ulici Kafkova končí v${NB}15:40.`);
  expect(timerCopy({ ...t, mins: 30 }).body).toBe(`Vašich 30 minut parkování v${NB}ulici Kafkova končí v${NB}15:40.`);
  expect(timerCopy({ ...t, paid: 1 }).body).toBe(`Zaplacené parkování v${NB}ulici Kafkova končí v${NB}15:40.`);
  expect(timerCopy({ ...t, paid: 1, endsISO: '2026-12-15T13:40:00.000Z' }).body).toBe(`Zaplacené parkování v${NB}ulici Kafkova končí ve${NB}14:40.`);
  // a square or an embankment takes "na", as the page says it
  expect(timerCopy({ ...t, mins: 120, corridor: 'Václavské náměstí' }).body).toBe(`Vaše 2 hodiny parkování na Václavském náměstí končí v${NB}15:40.`);
  expect(timerCopy({ ...t, mins: 120, corridor: 'náměstí Míru' }).body).toBe(`Vaše 2 hodiny parkování na náměstí Míru končí v${NB}15:40.`);
  expect(timerCopy({ ...t, mins: 120, lang: undefined }).body).toBe('Your 2 hours on Kafkova end at 3:40 PM.');   // English, as before
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
  expect(sanitizeTimer({ ...t, mins: 120 })).toMatchObject({ lang: 'cs' });
});

test('a saved watch keeps the Czech and its listed dates; the server finds the next date TSK lists', () => {
  expect(langField('cs')).toEqual({ lang: 'cs' });
  const s = sanitizeSpot({ ...DAY, lang: 'cs', level: 'normal', voice: 'cheeky' });
  expect(s.lang).toBe('cs');
  expect(s.rules[0]).toMatchObject({ fromhour: '8', tohour: '15', dates: ['2027-04-07', '2027-10-05'], flags: 1 });
  vi.useFakeTimers(); vi.setSystemTime(new Date('2027-04-08T10:00:00Z'));
  expect(CITIES.prague.core.nextSweep(s.rules[0]).start.toISOString()).toBe('2027-10-05T06:00:00.000Z');   // 8:00, still CEST
});

test('the "send me a test" push of a Czech watch: its label, day and hour in Czech', async () => {
  const { default: handler } = await import('../api/test-notification.js');
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2027-04-05T10:00:00Z'));
  const call = async (spot) => { const r = { status() { return this; }, json(b) { this.body = b; return this; } };
    await handler({ method: 'POST', query: { dryRun: '1' }, body: { which: 'all', level: 'intense', spot } }, r); return r.body.plan; };
  const plan = await call({ ...DAY, lang: 'cs' });
  expect(plan.map((p) => p.title)).toEqual(['Test · Večer předem (út 20:00)', 'Test · Ráno v den čištění (st 6:00)', 'Test · 30 min předem (st 7:30)']);
  expect(plan[0].body).toBe(`🧹 Zítra blokové čištění. Kafkova (severní strana): čištění 8:00–15:00. Přeparkujte už dnes večer a${NB}zítra máte klid.`);
  expect((await call(DAY))[0].title).toBe('Test · Night before (Tue 8 PM)');   // English, as before
});
