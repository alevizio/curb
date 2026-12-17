// api/_qld-events.js and api/qld-events.js: QLDTraffic's v2 events for Brisbane's and the Gold Coast's maps. The fixture
// (lib/fixtures/qld-events-v2.json) is the specification's shape: real features of QLDTraffic's public events.geojson re-dated to
// December 2026 with v2's area_alert, and four made for the cases it lacks. A fake fetch: never the real API, never a real key.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { QLD_CITIES, QLD_CREDIT, QLD_URL, USER_AGENT, TTL_MS, STALE_MS, kindOf, linesOf, trim, byCity, eventsFor, cacheFor, resetQldEvents } from './_qld-events.js';
import handler from './qld-events.js';

const FC = JSON.parse(readFileSync(new URL('../lib/fixtures/qld-events-v2.json', import.meta.url), 'utf8'));
const feature = (id) => FC.features.find((f) => f.properties.id === id);
const T = Date.parse('2026-12-17T09:00:00+10:00');   // Thursday 9am in Brisbane
const KEY = 'test-key-not-real';
// answers in order: a FeatureCollection, a status number, or an Error
function fakeFetch(...answers) {
  const calls = [];
  const f = async (url, opts) => {
    calls.push({ url: new URL(url), ua: opts && opts.headers && opts.headers['user-agent'] });
    const a = answers.length > 1 ? answers.shift() : answers[0];
    if (a instanceof Error) throw a;
    if (typeof a === 'number') return { ok: a < 300, status: a, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => a };
  };
  f.calls = calls;
  return f;
}
const ids = (events) => events.map((e) => e.id).sort((a, b) => a - b);

beforeEach(() => resetQldEvents());

describe('which events are kept', () => {
  it('the two maps\' bounds are their city.json\'s', () => {
    for (const id of Object.keys(QLD_CITIES)) {
      const c = JSON.parse(readFileSync(new URL(`../data/${id}/city.json`, import.meta.url), 'utf8'));
      expect(QLD_CITIES[id], id).toEqual(c.bounds);
    }
  });
  it('special events, closures (its own or a recurrence\'s) and notices that mention parking; nothing else', () => {
    expect(kindOf(feature(107967).properties)).toBe('event');
    expect(kindOf(feature(81115).properties)).toBe('closure');
    expect(kindOf({ event_type: 'Roadworks', impact: { impact_type: 'Lanes affected' }, duration: { recurrences: [{ impact: { impact_type: 'Closures' } }] } })).toBe('closure');
    expect(kindOf(feature(64473).properties)).toBe('parking');     // "Lane, footpath, parking and shoulder closure"
    expect(kindOf(feature(900003).properties)).toBe('parking');    // its advice: "No parking in the kerbside lane"
    expect(kindOf(feature(108141).properties)).toBe(null);         // roadworks, nothing about parking
    expect(kindOf(feature(108395).properties)).toBe(null);         // congestion
  });
  it('by map: inside its bounds, not ended, not more than 4 days out, not a Reopened closure', () => {
    const c = byCity(FC.features, T);
    // Brisbane: Suncorp on Friday, the Gabba on Saturday, the Sunday markets; QSAC next Wednesday is 6 days out, the closure on
    // Illaweena Street ended at 5am, the one on Charlotte Street is Reopened, the roadworks on Old Cleveland Road say nothing of parking
    expect(ids(c.brisbane)).toEqual([107819, 107967, 900001]);
    // the Gold Coast: Southport's roadworks (parking), Surfers Paradise's hazard (no end) and Saturday's street festival; never
    // Townsville's markets
    expect(ids(c['gold-coast'])).toEqual([64473, 900003, 900004]);
    expect(ids(byCity(FC.features, Date.parse('2026-12-21T09:00:00+10:00')).brisbane)).toContain(108214);
  });
  it('trims each to the page\'s fields: the road (no area alert), its text, times, days, last update, an http(s) link only', () => {
    const e = trim(feature(107967), T);
    expect(Object.keys(e).sort()).toEqual(['advice', 'alert', 'days', 'end', 'g', 'id', 'impact', 'info', 'kind', 'link', 'place', 'restrictions', 'road', 'start', 'times', 'title', 'type', 'updated']);
    expect(e).toMatchObject({ id: 107967, kind: 'event', type: 'Special event', title: 'At Suncorp Stadium 15 minute parking restrictions apply on match day',
      start: '2026-12-18T17:00:00+10:00', end: '2026-12-18T23:00:00+10:00', days: ['Friday'], times: ['Friday, 5 PM to 11 PM'], updated: '2026-12-16T15:42:10.123456+10:00',
      road: 'Castlemaine Street / Caxton Street / Hale Street / Milton Road' });
    expect(e.g).toHaveLength(5);   // its point and four lines
    expect(e.g[0]).toEqual([[153.009588, -27.467119]]);
    const m = trim(feature(900001), T);
    expect(m.g).toHaveLength(1);   // the area alert's polygon left out
    expect(m.link).toBe('');       // javascript: never
    expect(trim(feature(64473), T).link).toBe('https://www.goldcoast.qld.gov.au/');
    expect(linesOf({ type: 'GeometryCollection', geometries: [{ type: 'Polygon', coordinates: [[[1, 2], [3, 4]]] }] }, true)).toEqual([]);
    const long = trim({ ...feature(64473), properties: { ...feature(64473).properties, information: 'x '.repeat(500) + '\u0007' } }, T);
    expect(long.info.length).toBeLessThanOrEqual(600);
    expect(long.info.endsWith('…')).toBe(true);
    // "parking restrictions" read from the whole text: QSAC's are past the 600 characters the page gets
    const qsac = trim(feature(108214), Date.parse('2026-12-21T09:00:00+10:00'));
    expect([qsac.restrictions, /parking restrictions/i.test(qsac.info), trim(feature(64473), T).restrictions]).toEqual([true, false, false]);
  });
});

describe('the read', () => {
  it('no key: an empty answer, nothing called', async () => {
    const f = fakeFetch(FC);
    const s = await eventsFor('brisbane', { now: T, key: '', fetchImpl: f });
    expect(s).toMatchObject({ city: 'brisbane', events: [], fallback: 'no key', credit: QLD_CREDIT });
    expect(f.calls).toHaveLength(0);
  });
  it('one read for both maps, the key only in the request, CURB\'s user agent, kept 10 minutes', async () => {
    const f = fakeFetch(FC);
    const b = await eventsFor('brisbane', { now: T, key: KEY, fetchImpl: f });
    const g = await eventsFor('gold-coast', { now: T + 60e3, key: KEY, fetchImpl: f });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url.origin + f.calls[0].url.pathname).toBe(QLD_URL);
    expect(f.calls[0].url.searchParams.get('apikey')).toBe(KEY);
    expect(f.calls[0].ua).toBe(USER_AGENT);
    expect(ids(b.events)).toEqual([107819, 107967, 900001]);
    expect(ids(g.events)).toEqual([64473, 900003, 900004]);
    expect(JSON.stringify([b, g])).not.toContain(KEY);
    expect(b.fallback).toBeUndefined();
    await eventsFor('brisbane', { now: T + TTL_MS, key: KEY, fetchImpl: f });
    expect(f.calls).toHaveLength(2);
  });
  it('a failing feed keeps the last good read for 6 hours (stale), then answers empty; never throws', async () => {
    await eventsFor('brisbane', { now: T, key: KEY, fetchImpl: fakeFetch(FC) });
    for (const bad of [503, new Error('socket hang up'), { type: 'Feature' }]) {
      const s = await eventsFor('brisbane', { now: T + TTL_MS + 1, key: KEY, fetchImpl: fakeFetch(bad) });
      expect(s.stale, String(bad)).toBe(true);
      expect(s.events).toHaveLength(3);
    }
    const late = await eventsFor('brisbane', { now: T + STALE_MS + 1, key: KEY, fetchImpl: fakeFetch(429) });
    expect(late).toMatchObject({ events: [], fallback: 'feed failed' });
    resetQldEvents();
    expect(await eventsFor('gold-coast', { now: T, key: KEY, fetchImpl: fakeFetch(403) })).toMatchObject({ events: [], fallback: 'feed failed' });
  });
  it('cached at the edge 10 minutes, less when stale or failed', () => {
    expect(cacheFor({ events: [] })).toBe('public, max-age=0, s-maxage=600, stale-while-revalidate=600');
    expect(cacheFor({ stale: true })).toMatch(/s-maxage=120\b/);
    expect(cacheFor({ fallback: 'feed failed' })).toMatch(/s-maxage=60\b/);
    expect(cacheFor({ fallback: 'no key' })).toMatch(/s-maxage=600\b/);
  });
});

describe('GET /api/qld-events', () => {
  const res = () => { const r = { headers: {}, code: 0, body: null };
    r.setHeader = (k, v) => { r.headers[k] = v; }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; return r; };
  const was = process.env.QLDTRAFFIC_API_KEY;
  afterEach(() => { vi.unstubAllGlobals(); if (was === undefined) delete process.env.QLDTRAFFIC_API_KEY; else process.env.QLDTRAFFIC_API_KEY = was; });
  it('a map\'s events, from the key in the environment', async () => {
    process.env.QLDTRAFFIC_API_KEY = KEY;
    vi.stubGlobal('fetch', fakeFetch(FC));
    const r = res();
    await handler({ method: 'GET', query: { city: 'gold-coast' } }, r);
    expect(r.code).toBe(200);
    expect(r.headers['Cache-Control']).toMatch(/s-maxage=600/);
    expect(r.body.events.length).toBeGreaterThan(0);
    expect(JSON.stringify(r.body)).not.toContain(KEY);
  });
  it('no key: 200 with no events, never an error page', async () => {
    delete process.env.QLDTRAFFIC_API_KEY;
    const r = res();
    await handler({ method: 'GET', query: { city: 'brisbane' } }, r);
    expect(r.code).toBe(200);
    expect(r.body).toMatchObject({ events: [], fallback: 'no key' });
  });
  it('another city or another method: a JSON answer saying so', async () => {
    const a = res(), b = res();
    await handler({ method: 'GET', query: { city: 'sydney' } }, a);
    await handler({ method: 'POST', query: { city: 'brisbane' } }, b);
    expect([a.code, b.code]).toEqual([404, 405]);
  });
});
