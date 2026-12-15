// Danish alerts (Copenhagen): a watch turned on from a page showing Danish (lib/i18n-da.js sets <html lang="da">; the city page
// puts lang:'da' in the spot it saves) gets every push in Danish, in the words of Copenhagen's signs and the Kommune (parkering
// forbudt, flyt bilen, P-afgift), with the window as the signs give it ("kl. 15–18"). A watch without it reads exactly as before.
import { test, expect, vi, afterEach } from 'vitest';
import { CITIES } from './cities.js';
import { dueAlert, plannedTimeline, timerCopy, movedCopy, sweepWhen, localHour, daClock, fineIn, VALID_LEVELS } from './notify-core.js';
import { sanitizeSpot, sanitizeTimer } from '../api/_spot.js';

afterEach(() => { vi.useRealTimers(); });
const VOICES = ['cheeky', 'drill', 'deadpan'];
const at = (iso) => Date.parse(iso);
const none = { week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
// Islevhusvej, the odd side: "Standsningsforbud 7-9 15-18" (Monday to Friday; it stops on a public holiday), flag 32
const R1 = { weekday: 'wed', fromhour: '15', tohour: '18', ...none, flags: 32 };
const R0 = { weekday: 'wed', fromhour: '7', tohour: '9', ...none, flags: 32 };
const BAN = { corridor: 'Islevhusvej', blockside: 'Odd side', city: 'copenhagen', cnn: 'k5722683-0-8', sideKey: 'L', leadMinutes: 30,
  rule: R1, rules: [R0, R1], nextSweepISO: '2026-12-16T14:00:00.000Z',   // Wed 16 Dec, 15:00 in Copenhagen
  eveningISO: '2026-12-15T19:00:00.000Z', morningISO: '2026-12-16T12:00:00.000Z' };
const T = { eve: at('2026-12-15T19:05:00Z'), morn: at('2026-12-16T12:05:00Z'), lead: at('2026-12-16T13:40:00Z') };
function pushes(voice, over = {}) {
  const s = (level) => ({ ...BAN, voice, level, ...over });
  return { eve: dueAlert(s('normal'), {}, T.eve), morn: dueAlert(s('intense'), {}, T.morn), lead: dueAlert(s('normal'), {}, T.lead), leadLoud: dueAlert(s('intense'), {}, T.lead) };
}
const ENGLISH = /\b(the|tow|towed|tickets?|sweeps?|swept|sweeping|move|tonight|side street|parking|car|minutes|no parking)\b|\b(AM|PM)\b|\d:\d\d/i;
const DANISH = /\b(parkering forbudt|flyt|bilen|kl\.|i morgen|i dag|i aften)\b/i;
function danish(p, label) {
  expect(p, label).toBeTruthy();
  const text = `${p.title} ${p.body}`;
  expect(text, label).toMatch(DANISH);
  expect(text, label).not.toMatch(ENGLISH);
  expect(text, label).not.toMatch(/ - |—|<\/?(i|em)>|\*/);   // no dashes as punctuation, no italics
  expect(p.body.length, `${label} body`).toBeLessThan(178);
}

test('Copenhagen: every push in every voice reads in Danish, with the window as the sign gives it', () => {
  for (const voice of VOICES) {
    const P = pushes(voice, { lang: 'da' });
    for (const [k, p] of Object.entries(P)) {
      danish(p, `${voice}/${k}`);
      expect(p.body, `${voice}/${k}`).toContain('Islevhusvej (ulige side): parkering forbudt kl.\u00a015–18.');
    }
  }
  // the words, read once in full: the same in every voice, as a no parking rule's are in English
  expect(pushes('cheeky', { lang: 'da' }).eve).toMatchObject({ title: 'Parkering forbudt fra kl.\u00a015 i morgen',
    body: 'Islevhusvej (ulige side): parkering forbudt kl.\u00a015–18. Flyt bilen inden da.' });
  expect(pushes('drill', { lang: 'da' }).morn).toMatchObject({ title: 'Parkering forbudt fra kl.\u00a015 i dag' });
  expect(pushes('deadpan', { lang: 'da' }).lead).toMatchObject({ title: '🚗 Flyt bilen · ~20\u00a0min.', body: 'Islevhusvej (ulige side): parkering forbudt kl.\u00a015–18.' });
});

test('Danish changes the words only: the same push, tag, expiry and urgency at the same moment as in English', () => {
  for (const voice of VOICES) {
    const en = pushes(voice), s = pushes(voice, { lang: 'da' });
    for (const k of Object.keys(en)) {
      const strip = ({ title, body, ...rest }) => rest;
      expect(strip(s[k]), `${voice}/${k}`).toEqual(strip(en[k]));
      expect(s[k].title, `${voice}/${k}`).not.toBe(en[k].title);
    }
  }
  for (const level of VALID_LEVELS) {
    expect(plannedTimeline({ ...BAN, level, lang: 'da' }).map((p) => [p.key, p.fireAtISO])).toEqual(plannedTimeline({ ...BAN, level }).map((p) => [p.key, p.fireAtISO]));
    for (const p of plannedTimeline({ ...BAN, level, lang: 'da' })) danish(p, `planned ${level}/${p.key}`);
  }
});

test('a rule without flag 32 (a sweep) reads in Danish too, its night in Danish', () => {
  const S0 = { weekday: 'wed', fromhour: '0', tohour: '6', ...none, flags: 0 };
  const night = { ...BAN, rule: S0, rules: [S0], nextSweepISO: '2026-12-15T23:00:00.000Z', lang: 'da', voice: 'cheeky', level: 'normal' };
  const p = dueAlert(night, {}, at('2026-12-15T20:05:00Z'));
  expect(p).toMatchObject({ title: '🌙 Flyt bilen i aften', body: 'Islevhusvej (ulige side): fejning i nat kl.\u00a00–6. Flyt den, før du går i seng, og vågn uden P-afgift.' });
});

test('the clock, the date, the fine and "I moved my car" in Danish', () => {
  expect(daClock(7)).toBe('7'); expect(daClock(7.5)).toBe('7.30'); expect(daClock(0)).toBe('0'); expect(daClock(21)).toBe('21');
  expect(localHour('2026-12-16T14:00:00.000Z', 'Europe/Copenhagen', 'da')).toBe('15');
  expect(fineIn('DKK 510', 'da')).toBe('510\u00a0kr.');
  expect(fineIn('DKK 1,020', 'da')).toBe('1.020\u00a0kr.');
  expect(fineIn('DKK 510')).toBe('DKK 510');   // English: as written
  const spot = { ...BAN, lang: 'da' };
  expect(sweepWhen(at('2026-12-16T14:00:00Z'), spot)).toBe('ons. 16/12 kl.\u00a015');
  expect(sweepWhen(at('2026-12-15T23:00:00Z'), spot)).toBe('natten til\u00a0ons. 16/12');
  expect(movedCopy('muted', spot, { left: 1, next: at('2026-12-17T06:00:00Z') }))
    .toEqual({ title: 'Modtaget', body: 'Ikke flere påmindelser for Islevhusvej (ulige side) denne gang. Næste forbud: tors. 17/12 kl.\u00a07.' });
  expect(movedCopy('over', spot).title).toBe('Det forbud er slut');
  expect(movedCopy('muted', { ...BAN }, { left: 1 }).title).toBe('Got it');   // an English watch as before
});

test('the parking timer in Danish', () => {
  const t = { kind: 'timer', city: 'copenhagen', corridor: 'Gothersgade', endsISO: '2026-12-15T14:40:00.000Z', lang: 'da' };
  expect(timerCopy({ ...t, mins: 120 })).toEqual({ title: '⏱ Tiden er snart gået', body: 'Dine 2 timer på Gothersgade udløber kl.\u00a015.40.' });
  expect(timerCopy({ ...t, mins: 60 }).body).toBe('Din time på Gothersgade udløber kl.\u00a015.40.');
  expect(timerCopy({ ...t, mins: 30 }).body).toBe('Dine 30 minutter på Gothersgade udløber kl.\u00a015.40.');
  expect(timerCopy({ ...t, paid: 1 }).body).toBe('Din tid på Gothersgade udløber kl.\u00a015.40.');
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
  expect(sanitizeTimer({ ...t, mins: 120 })).toMatchObject({ lang: 'da' });
});

test('a saved watch keeps the Danish; the server skips a public holiday for a weekday sign', () => {
  const s = sanitizeSpot({ ...BAN, lang: 'da', level: 'normal', voice: 'cheeky' });
  expect(s.lang).toBe('da');
  expect(s.rules[1]).toMatchObject({ fromhour: '15', tohour: '18', flags: 32 });
  // Friday 25 December 2026 is Juledag and Friday 1 January Nytårsdag: a Monday to Friday sign holds on neither, so a Friday's
  // window comes back on 8 January
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-24T18:00:00Z'));
  const next = CITIES.copenhagen.core.nextSweep({ ...R1, weekday: 'fri' });
  expect([next.y, next.mo, next.da]).toEqual([2027, 1, 8]);
});
