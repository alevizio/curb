// lib/qld-events.js: QLDTraffic's event notices on a Brisbane or Gold Coast street's card (the place of SF's temporary no-parking
// line), from the events api/qld-events.js answers: the fixture (lib/fixtures/qld-events-v2.json, the v2 specification's shape)
// trimmed by the function's own code, then matched to test streets. Queensland time throughout; no network.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { byCity } from '../api/_qld-events.js';

let S, Q;
beforeAll(async () => { await import('./qld-events.js'); S = globalThis; Q = globalThis.qldEvents; });
beforeEach(() => Q.reset());

const FC = JSON.parse(readFileSync(new URL('./fixtures/qld-events-v2.json', import.meta.url), 'utf8'));
const T = Date.parse('2026-12-17T09:00:00+10:00');   // Thursday 9am in Brisbane
const at = (iso) => new Date(iso);
const feed = (now = T) => byCity(FC.features, now);
const KX = Math.cos((27.47 * Math.PI) / 180) * 111320, KY = 111250;
// a street running east from 153.02, -27.47 for 100 m, and points x m east, y m north of its start
const P = (x, y) => [153.02 + x / KX, -27.47 + y / KY];
const street = { c: 't1', s: 'Test Street', g: [P(0, 0), P(100, 0)], d: [['L', 'North side', []], ['R', 'South side', []]] };
const ev = (o) => ({ id: 1, kind: 'event', type: 'Special event', impact: '', title: 'A test', advice: '', info: '', alert: '', road: 'Test Street', place: 'Brisbane City',
  start: '2026-12-18T17:00:00+10:00', end: '2026-12-18T23:00:00+10:00', days: [], times: [], updated: '2026-12-16T15:42:00+10:00', link: '', g: [[P(10, 10), P(90, 10)]], ...o });
const lineOf = (events, now, side = 'North side') => { const pick = S.towPick(events, side, now); return pick && S.towLine(pick.main.p, now); };

describe('the switch', () => {
  it('Brisbane\'s and the Gold Coast\'s city.json load this file and credit QLDTraffic, the licence linked', () => {
    for (const id of ['brisbane', 'gold-coast']) {
      const c = JSON.parse(readFileSync(new URL(`../data/${id}/city.json`, import.meta.url), 'utf8'));
      expect(c.suspensions, id).toEqual({ page: 'https://qldtraffic.qld.gov.au/', license: 'CC BY 4.0', script: 'qld-events' });
      expect(c.sources.find((s) => /^QLDTraffic/.test(s.name)), id).toMatchObject({ url: 'https://qldtraffic.qld.gov.au/', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        license: 'QLDTraffic data © State of Queensland (Department of Transport and Main Roads), licensed under Creative Commons Attribution 4.0 International (CC BY 4.0)' });
    }
  });
  it('only their map pages load it, with the details left in the event\'s words', () => {
    const pages = readdirSync(new URL('../', import.meta.url)).filter((f) => f.endsWith('.html'));
    const loading = pages.filter((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes('/lib/qld-events.js?v='));
    expect(loading.sort()).toEqual(['brisbane.html', 'gold-coast.html']);
    for (const f of loading) expect(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).toContain('<div class="towdet" id="towDet" data-no-i18n hidden>');
  });
});

describe('near the street', () => {
  it('a road within 40 m of the street, beside it, is on it; one further, or only past its ends, is not', () => {
    expect(Q.near([[P(10, 30), P(90, 30)]], street.g)).toBe(true);
    expect(Q.near([[P(10, -39), P(90, -39)]], street.g)).toBe(true);
    expect(Q.near([[P(10, 45), P(90, 45)]], street.g)).toBe(false);
    expect(Q.near([[P(150, 0), P(300, 0)]], street.g)).toBe(false);                 // the same road, the next street along
    expect(Q.near([[P(100, 0), P(100, 200)]], street.g)).toBe(false);               // a road that only crosses its end
    expect(Q.near([[P(50, -300), P(50, 300)]], street.g)).toBe(true);               // one crossing its middle (vertices far apart)
    expect(Q.near([[P(50, 20)]], street.g)).toBe(true);                             // a point beside it
    expect(Q.near([[P(-20, 0)]], street.g)).toBe(false);                            // a point before its start
  });
  it('the fixture\'s Suncorp roads match a street along Caxton Street and not one across town', () => {
    const caxton = { c: 'cx', g: [[153.009003, -27.467226], [153.010006, -27.466889]] };   // 10 m off the event's first line
    const far = { c: 'fr', g: [[153.03, -27.48], [153.031, -27.48]] };
    const b = feed().brisbane;
    expect(S.qldEvents.fromFeed(b, caxton).map((e) => e.id)).toEqual([107967]);
    expect(S.qldEvents.fromFeed(b, far)).toEqual([]);
  });
});

describe('the line', () => {
  const one = (o, now) => lineOf(Q.fromFeed([ev(o)], street), now);
  it('the event\'s day and hours, in Queensland time and Australian English', () => {
    expect(one({}, at('2026-12-17T09:00:00+10:00'))).toBe('Special event · Fri 18 Dec, 5pm to 11pm');
    expect(one({}, at('2026-12-18T18:30:00+10:00'))).toBe('Special event · now until 11pm');
    expect(one({ end: '2026-12-20T15:30:00+10:00' }, at('2026-12-18T18:30:00+10:00'))).toBe('Special event · now until Sun 20 Dec, 3:30pm');
    expect(one({ end: '2026-12-19T00:00:00+10:00' }, at('2026-12-17T09:00:00+10:00'))).toBe('Special event · Fri 18 Dec, 5pm to midnight');
    expect(one({ start: '2026-12-18T08:30:00+10:00', end: '2026-12-19T12:00:00+10:00' }, at('2026-12-17T09:00:00+10:00'))).toBe('Special event · Fri 18 Dec, 8:30am to Sat 19 Dec, noon');
    // 2:30pm UTC on the 18th is 12:30am on the 19th in Queensland
    expect(one({ start: '2026-12-18T14:30:00Z', end: '2026-12-18T19:00:00Z' }, at('2026-12-17T09:00:00+10:00'))).toBe('Special event · Sat 19 Dec, 12:30am to 5am');
    expect(one({ end: null, start: '2026-12-17T06:00:00+10:00' }, at('2026-12-17T09:00:00+10:00'))).toBe('Special event · now, no end time given');
    expect(one({ end: '2027-02-26T17:00:00+10:00', start: '2026-11-30T07:00:00+10:00' }, at('2026-12-17T09:00:00+10:00'))).toBe('Special event · now until Fri 26 Feb 2027, 5pm');
  });
  it('"parking restrictions" only where the event\'s text says so', () => {
    expect(one({ title: 'At the Gabba Stadium 15 minute parking restrictions apply' }, T)).toMatch(/ · parking restrictions$/);
    expect(one({ info: 'Parking restrictions take place from 8pm to midnight.' }, T)).toMatch(/ · parking restrictions$/);
    expect(one({ title: 'Lane, footpath, parking and shoulder closure', kind: 'parking', type: 'Roadworks' }, T)).toBe('Roadworks · Fri 18 Dec, 5pm to 11pm');
    expect(one({ advice: 'No parking in the kerbside lane', kind: 'parking', type: 'Hazard' }, T)).not.toMatch(/restrictions/);
  });
  it('a closure says its impact', () => {
    expect(one({ kind: 'closure', type: 'Roadworks', impact: 'Road closed to all traffic' }, T)).toBe('Road closed to all traffic · Fri 18 Dec, 5pm to 11pm');
  });
  it('the fixture\'s events as the page words them', () => {
    const b = feed(T).brisbane, caxton = { c: 'cx', g: [[153.009003, -27.467226], [153.010006, -27.466889]] };
    expect(lineOf(Q.fromFeed(b, caxton), at('2026-12-17T09:00:00+10:00'))).toBe('Special event · Fri 18 Dec, 5pm to 11pm · parking restrictions');
    const g = feed(T)['gold-coast'], north = { c: 'ns', g: [[153.4111, -27.96087], [153.41028, -27.96132]] };   // North Street, Southport
    expect(lineOf(Q.fromFeed(g, north), at('2026-12-17T09:00:00+10:00'))).toBe('Roadworks · now until Fri 26 Feb 2027, 5pm');
    const spb = { c: '13701118924-246707978.1', g: [[153.42871, -27.997973], [153.4287, -27.998001], [153.428676, -27.998087], [153.428652, -27.998212], [153.428644, -27.998258]] };
    expect(lineOf(Q.fromFeed(g, spb), at('2026-12-17T09:00:00+10:00'))).toBe('Special event · Sat 19 Dec, 4pm to 11:30pm · parking restrictions');
    const qsac = feed(Date.parse('2026-12-21T09:00:00+10:00')).brisbane.find((e) => e.id === 108214);
    const mains = { c: 'mr', g: qsac.g.find((l) => l.length > 3).slice(0, 3) };
    expect(lineOf(Q.fromFeed([qsac], mains), at('2026-12-21T09:00:00+10:00'))).toBe('Special event · Wed 23 Dec, 5pm to midnight · parking restrictions');
  });
});

describe('the 3 day window', () => {
  const one = (o, now) => lineOf(Q.fromFeed([ev(o)], street), now);
  it('on now or starting within 3 days; never once it has ended', () => {
    expect(one({}, at('2026-12-15T18:00:00+10:00'))).toBe('Special event · Fri 18 Dec, 5pm to 11pm');   // 71 hours ahead
    expect(one({}, at('2026-12-15T16:00:00+10:00'))).toBe(null);                                         // 73 hours ahead
    expect(one({}, at('2026-12-18T23:00:00+10:00'))).toBe(null);
  });
  it('an event over weeks that names its days shows only when one of them is within 3 days', () => {
    const market = { start: '2026-11-01T06:00:00+10:00', end: '2027-06-27T15:00:00+10:00', days: ['Sunday'], times: ['Sunday, 6 AM to 3 PM'] };
    expect(one(market, at('2026-12-17T09:00:00+10:00'))).toBe('Special event · Sunday, 6am to 3pm, until Sun 27 Jun 2027');   // Thursday: Sunday is 3 days on
    expect(one(market, at('2026-12-21T09:00:00+10:00'))).toBe(null);                                                    // Monday: none till Sunday
    expect(one({ ...market, days: ['Saturday', 'Sunday'], times: ['Saturday, 6 AM to 1 PM', 'Sunday, 6 AM to 3 PM'] }, at('2026-12-17T09:00:00+10:00')))
      .toBe('Special event · Sat and Sun, until Sun 27 Jun 2027');
  });
  it('the events on now first, then the soonest; the rest are more', () => {
    const pick = S.towPick(Q.fromFeed([ev({ id: 2, start: '2026-12-19T10:00:00+10:00', end: '2026-12-19T12:00:00+10:00' }), ev({ id: 3, start: '2026-12-17T08:00:00+10:00' })], street), '', T);
    expect([pick.main.p.id, ...pick.more.map((m) => m.p.id)]).toEqual([3, 2]);
  });
});

describe('the details and the source', () => {
  it('the event\'s own text, its times, its last update, its link, the credit TMR asks for', () => {
    const b = feed(T).brisbane, caxton = { c: 'cx', g: [[153.009003, -27.467226], [153.010006, -27.466889]] };
    const p = Q.fromFeed(b, caxton)[0], d = Object.fromEntries(S.towDetail(p, T));
    expect(d).toMatchObject({ What: 'Special event', Notice: 'At Suncorp Stadium 15 minute parking restrictions apply on match day', Advice: 'Allow extra travel time',
      When: 'Fri 18 Dec, 5pm to Fri 18 Dec, 11pm', Times: 'Friday, 5 PM to 11 PM', Updated: 'Wed 16 Dec, 3:42pm', Ref: 'QLDTraffic event 107967',
      Where: 'Castlemaine Street / Caxton Street / Hale Street / Milton Road, Milton / Paddington / Petrie Terrace' });
    expect(d.Details).toMatch(/15 minute parking restriction/);
    expect(S.towSource(p, p.updated)).toEqual({ href: 'https://qldtraffic.qld.gov.au/',
      text: 'QLDTraffic data © State of Queensland (Department of Transport and Main Roads), licensed under Creative Commons Attribution 4.0 International (CC BY 4.0).' });
    const hazard = Q.fromFeed(feed(T)['gold-coast'], { c: 'sp', g: [[153.4294, -27.9991], [153.4298, -27.9987]] })[0];
    expect(Object.fromEntries(S.towDetail(hazard, T)).When).toBe('Thu 17 Dec, 6am to no end time given');
  });
});

describe('loading', () => {
  const blocks = [street];
  beforeEach(() => { globalThis.PLACE = { id: 'brisbane', load: async () => blocks }; });
  it('one read of the map\'s events for every street, through CURB\'s function', async () => {
    const asked = [], get = async (u) => { asked.push(u); return { ok: true, json: async () => ({ events: [ev({})] }) }; };
    expect((await S.towLoad('t1', get)).map((e) => e.id)).toEqual([1]);
    expect(await S.towLoad('nope', get)).toEqual([]);
    expect(asked).toEqual(['/api/qld-events?city=brisbane']);
  });
  it('no key (an empty answer) or a failed read: no line, never a line that says the street is clear', async () => {
    expect(S.towPick(await S.towLoad('t1', async () => ({ ok: true, json: async () => ({ events: [], fallback: 'no key' }) })), '', T)).toBe(null);
    Q.reset();
    await expect(S.towLoad('t1', async () => ({ ok: false, status: 404 }))).rejects.toThrow(/404/);
    expect(S.towPick([], '', T)).toBe(null);
  });
});
