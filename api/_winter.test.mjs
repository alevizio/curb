// api/_winter.js, the night parking refresh: one request per city per run with CURB's own user agent, a good read kept in the
// store, a failed one keeping the last good nights and counted in a row where the monitor reads it (curb:cron `winter`), the
// season respected; the sender's and the page's reads bounded and never throwing. In-memory Upstash, a fake fetch.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

Object.assign(process.env, { KV_REST_API_URL: 'https://fake.upstash.io', KV_REST_API_TOKEN: 'fake', CRON_SECRET: 'cron-s3cret' });
const mem = {};
let failStore = false;
vi.mock('@upstash/redis', () => ({
  Redis: class {
    async hget(k, f) { if (failStore) throw new Error('upstash down'); return mem[k] && mem[k][f]; }
    async hmget(k, ...fs) { if (failStore) throw new Error('upstash down'); return fs.map((f) => (mem[k] && f in mem[k] ? mem[k][f] : null)); }
    async hset(k, obj) { if (failStore) throw new Error('upstash down'); (mem[k] || (mem[k] = {})); Object.assign(mem[k], obj); }
    async hgetall(k) { if (failStore) throw new Error('upstash down'); return mem[k] ? { ...mem[k] } : null; }
  },
}));
const { refreshAll, refreshCity, freshenPlaces, stateFor, inSeason, NIGHTLY } = await import('./_winter.js');
const { CITIES } = await import('../lib/cities.js');
const { default: refreshHandler } = await import('./winter-refresh.js');
const { default: readHandler } = await import('./winter.js');

const fixture = (f) => readFileSync(new URL(`../scripts/cities/fixtures/winter/${f}`, import.meta.url), 'utf8');
const T = Date.parse('2026-12-08T21:07:00Z');   // 4:07 PM in Sherbrooke
const answer = (state) => JSON.stringify({ success: true, response: { date: '2026-12-09T05:00:00Z', state } });
// a fetch that answers each source from `by` (url part → body, an HTTP status, or an Error) and records what it was asked
function fakeFetch(by) {
  const calls = [];
  const f = async (url, opts) => {
    calls.push({ url, ua: opts && opts.headers && opts.headers['user-agent'] });
    const k = Object.keys(by).find((x) => url.includes(x)), v = k ? by[k] : 404;
    if (v instanceof Error) throw v;
    if (typeof v === 'number') return { ok: false, status: v, json: async () => ({}), text: async () => '' };
    return { ok: true, status: 200, json: async () => JSON.parse(v), text: async () => v };
  };
  f.calls = calls;
  return f;
}
const GOOD = { sherbrooke: answer(1), 'bsky.app': fixture('ottawa-feed.json'), 'v3r.net': fixture('trois-rivieres-page.html') };
const kept = (id) => JSON.parse(mem['curb:winter'][id]);
const run = () => JSON.parse(mem['curb:cron'].winter);

beforeEach(() => { for (const k of Object.keys(mem)) delete mem[k]; failStore = false; });
afterEach(() => { for (const id of NIGHTLY()) CITIES[id].place.setWinter({ nights: {} }); vi.useRealTimers(); });

describe('the refresh', () => {
  it('reads each per night city once, as CURB, and keeps what it read', async () => {
    expect(NIGHTLY().sort()).toEqual(['ottawa', 'sherbrooke', 'trois-rivieres']);
    const f = fakeFetch(GOOD);
    const st = await refreshAll({ now: T, fetchImpl: f });
    expect(f.calls.length).toBe(3);
    expect(new Set(f.calls.map((c) => c.url)).size).toBe(3);
    for (const c of f.calls) expect(c.ua).toBe('CURB night parking refresh (+https://curb.guide)');
    expect(kept('sherbrooke')).toEqual({ nights: { '2026-12-09': { state: 'on', at: '2026-12-08T21:07:00.000Z' } }, at: '2026-12-08T21:07:00.000Z' });
    expect(kept('trois-rivieres').nights).toEqual({});
    expect(st.cities.sherbrooke).toMatchObject({ ok: true, fails: 0, lastOk: '2026-12-08T21:07:00.000Z', nights: 1 });
    expect(run()).toEqual(st);
  });
  it('a source that fails keeps its last good nights, and counts its failures in a row until a good read', async () => {
    await refreshAll({ now: T, fetchImpl: fakeFetch(GOOD) });
    const before = kept('sherbrooke');
    for (const [i, bad] of [503, new Error('The operation was aborted due to timeout'), '<html>Pardon Our Interruption</html>', answer(9)].entries()) {
      const st = await refreshAll({ now: T + (i + 1) * 9e5, fetchImpl: fakeFetch({ ...GOOD, sherbrooke: bad }) });
      expect(kept('sherbrooke')).toEqual(before);   // never turned off, never invented
      expect(st.cities.sherbrooke).toMatchObject({ ok: false, fails: i + 1, lastOk: '2026-12-08T21:07:00.000Z' });
      expect(st.cities.sherbrooke.error).toBeTruthy();
      expect(st.cities.ottawa).toMatchObject({ ok: true, fails: 0 });   // the others go on
    }
    const ok = await refreshAll({ now: T + 6 * 9e5, fetchImpl: fakeFetch({ ...GOOD, sherbrooke: answer(0) }) });
    expect(ok.cities.sherbrooke).toMatchObject({ ok: true, fails: 0 });
    expect(kept('sherbrooke').nights['2026-12-09'].state).toBe('lifted');   // the City lifted it: its own word turns it off
  });
  it('a Trois-Rivières line it can\'t place is recorded for the owner, and nothing is invented', async () => {
    const html = fixture('trois-rivieres-page.html').replace('<li>Aucune fermeture</li>', '<li>Fermeture de la zone B</li>');
    const st = await refreshAll({ now: T, fetchImpl: fakeFetch({ ...GOOD, 'v3r.net': html }) });
    expect(st.cities['trois-rivieres']).toMatchObject({ ok: true, unread: ['Fermeture de la zone B'] });
    expect(kept('trois-rivieres').nights).toEqual({});
  });
  it('asks nothing out of season', async () => {
    const june = Date.parse('2027-06-15T16:00:00Z'), f = fakeFetch(GOOD);
    expect(inSeason('sherbrooke', june)).toBe(false);
    expect(inSeason('sherbrooke', Date.parse('2026-11-14T16:00:00Z'))).toBe(true);   // the day before the first night
    const st = await refreshAll({ now: june, fetchImpl: f });
    expect(f.calls).toEqual([]);
    expect(st.cities.ottawa).toMatchObject({ ok: true, skipped: 'off season' });
  });
  it('one city alone: its error, and the nights it was given back untouched', async () => {
    const prev = { '2026-12-09': { state: 'on', at: 'x' } };
    expect(await refreshCity('sherbrooke', { prev, now: T, fetchImpl: fakeFetch({ sherbrooke: 403 }) })).toEqual({ ok: false, error: "HTTP 403 from the City's night parking state" });
    expect(prev).toEqual({ '2026-12-09': { state: 'on', at: 'x' } });
    expect(await refreshCity('toronto', { now: T })).toMatchObject({ ok: false });
  });
});

describe('the cron function', () => {
  const res = () => ({ code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, setHeader() {} });
  it('runs only with CRON_SECRET, and answers 200 when a source fails (it is recorded)', async () => {
    const r1 = res(); await refreshHandler({ headers: {} }, r1);
    expect(r1.code).toBe(401);
    vi.stubGlobal('fetch', fakeFetch({ ...GOOD, sherbrooke: 500 }));
    try {
      vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(T);
      const r2 = res(); await refreshHandler({ headers: { authorization: 'Bearer cron-s3cret' } }, r2);
      expect(r2.code).toBe(200);
      expect(r2.body.cities.sherbrooke).toMatchObject({ ok: false, fails: 1 });
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('the reads', () => {
  it('the sender: the store\'s nights over the file\'s; a store that fails or hangs leaves the places as they were, never throwing', async () => {
    mem['curb:winter'] = { sherbrooke: JSON.stringify({ nights: { '2026-12-09': { state: 'lifted' } }, at: 'x' }) };
    expect(await freshenPlaces()).toBe(3);
    expect(CITIES.sherbrooke.place.nightOf('2026-12-09').state).toBe('lifted');
    failStore = true;
    expect(await freshenPlaces()).toBe(0);
    expect(CITIES.sherbrooke.place.nightOf('2026-12-09').state).toBe('lifted');   // the last good merge stands
    expect(await freshenPlaces({ ms: 20, load: () => new Promise(() => {}) })).toBe(0);
  });
  it('the page: one city\'s nights, the file alone when the store can\'t answer; 404 for any other city; cached at the edge', async () => {
    mem['curb:winter'] = { sherbrooke: JSON.stringify({ nights: { '2026-12-09': { state: 'on' } }, at: '2026-12-08T21:00:00.000Z' }) };
    expect(await stateFor('sherbrooke')).toEqual({ nights: { '2026-12-09': { state: 'on' } }, at: '2026-12-08T21:00:00.000Z' });
    failStore = true;
    expect(await stateFor('sherbrooke')).toEqual({ nights: {}, fallback: true });
    failStore = false;
    const headers = {}, r = { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, setHeader(k, v) { headers[k] = v; } };
    await readHandler({ method: 'GET', query: { city: 'sherbrooke' } }, r);
    expect(r.code).toBe(200);
    expect(r.body.nights['2026-12-09'].state).toBe('on');
    expect(headers['Cache-Control']).toMatch(/s-maxage=60/);
    const r404 = { ...r, code: 0 }; await readHandler({ method: 'GET', query: { city: 'toronto' } }, r404);
    expect(r404.code).toBe(404);
    const rx = { ...r, code: 0 }; await readHandler({ method: 'GET', query: { city: '__proto__' } }, rx);
    expect(rx.code).toBe(404);
  });
});
