// api/_snow.js, Montréal's snow loading refresh: the City's API read page by page with CURB's own user agent and the key only
// in the request, a good read merged and kept, a failed one (the City's maintenance page) keeping the last good sides and
// counted in a row, nothing called without a key or out of season; the sender's and the page's reads bounded and never
// throwing, and stale sides never reaching an alert. In-memory Upstash, a fake fetch: no real call.
import { describe, it, expect, beforeEach, vi } from 'vitest';

Object.assign(process.env, { KV_REST_API_URL: 'https://fake.upstash.io', KV_REST_API_TOKEN: 'fake' });
const mem = {};
let failStore = false;
vi.mock('@upstash/redis', () => ({
  Redis: class {
    async hget(k, f) { if (failStore) throw new Error('upstash down'); return mem[k] && mem[k][f]; }
    async hset(k, obj) { if (failStore) throw new Error('upstash down'); (mem[k] || (mem[k] = {})); Object.assign(mem[k], obj); }
    async hgetall(k) { return mem[k] ? { ...mem[k] } : null; }
  },
}));
const { refreshSnow, fetchChanges, freshenSnow, snowEntry, snowForPage, inSnowSeason, seasonStart, SNOW_URL, FRESH_MS } = await import('./_snow.js');
await import('../lib/snow-core.js');
const S = globalThis.SNOW_CORE;
const { default: snowHandler } = await import('./snow.js');

const T = Date.parse('2026-12-10T21:00:00Z');   // 4 PM in Montréal
const KEY = 'test-key-not-real';
const item = (id, state, s = null, e = null, u = '2026-12-10T20:00:00Z') => ({ streetSideId: id, state, stateName: 'X', startsAt: s, endsAt: e, updatedAt: u });
// answers in order: an object (JSON), a number (that status), 'html403' (the City's maintenance page) or an Error
function fakeFetch(...answers) {
  const calls = [];
  const f = async (url, opts) => {
    calls.push({ url: new URL(url), ua: opts.headers['user-agent'] });
    const a = answers.shift();
    if (a instanceof Error) throw a;
    if (a === 'html403') return { ok: false, status: 403, headers: { get: () => 'text/html; charset=UTF-8' } };
    if (typeof a === 'number') return { ok: a < 300, status: a, headers: { get: () => '' }, json: async () => ({}) };
    return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => a };
  };
  f.calls = calls;
  return f;
}
const page = (items, total = items.length, offset = 0) => ({ paging: { offset, limit: 10000, totalCount: total }, items });

beforeEach(() => { for (const k of Object.keys(mem)) delete mem[k]; failStore = false; });

describe('the season', () => {
  it('November 15 to April 15 in Montréal, the first read from November 15', () => {
    expect(inSnowSeason(T)).toBe(true);
    expect(inSnowSeason(Date.parse('2026-11-14T12:00:00Z'))).toBe(false);
    expect(inSnowSeason(Date.parse('2027-04-15T12:00:00Z'))).toBe(true);
    expect(inSnowSeason(Date.parse('2027-04-16T12:00:00Z'))).toBe(false);
    expect(seasonStart(T)).toBe('2026-11-15T05:00:00Z');
    expect(seasonStart(Date.parse('2027-02-01T12:00:00Z'))).toBe('2026-11-15T05:00:00Z');
  });
});

describe('fetchChanges', () => {
  it('asks from 2 minutes before the last read, UTC without milliseconds, 10,000 a page, with CURB\'s user agent', async () => {
    const f = fakeFetch(page([item(10100011, 2)]));
    const r = await fetchChanges({ since: '2026-12-10T20:00:00.000Z', key: KEY, fetchImpl: f });
    expect(r).toEqual({ ok: true, items: [item(10100011, 2)] });
    const u = f.calls[0].url;
    expect(u.origin + u.pathname).toBe(SNOW_URL);
    expect(u.searchParams.get('fromDate')).toBe('2026-12-10T19:58:00Z');
    expect(u.searchParams.get('limit')).toBe('10000');
    expect(u.searchParams.get('apikey')).toBe(KEY);
    expect(f.calls[0].ua).toMatch(/^CURB .*\(\+https:\/\/curb\.guide\)$/);
  });
  it('reads every page, and stops at the total', async () => {
    const full = Array.from({ length: 10000 }, (_, i) => item(10000001 + i * 10, 0));
    const f = fakeFetch(page(full, 10003), page([item(1, 0), item(2, 0), item(3, 0)], 10003, 10000));
    const r = await fetchChanges({ since: '2026-11-15T05:00:00Z', key: KEY, fetchImpl: f });
    expect(r.items.length).toBe(10003);
    expect(f.calls.map((c) => c.url.searchParams.get('offset'))).toEqual(['0', '10000']);
  });
  it('204 is no change; a 403 HTML page or a network error is a failure, never a partial read', async () => {
    expect(await fetchChanges({ since: '2026-12-10T20:00:00Z', key: KEY, fetchImpl: fakeFetch(204) })).toEqual({ ok: true, items: [] });
    expect((await fetchChanges({ since: 'x', key: KEY, fetchImpl: fakeFetch(204) })).ok).toBe(false);
    expect((await fetchChanges({ since: '2026-12-10T20:00:00Z', key: KEY, fetchImpl: fakeFetch('html403') })).error).toMatch(/403.*maintenance/);
    expect((await fetchChanges({ since: '2026-12-10T20:00:00Z', key: KEY, fetchImpl: fakeFetch(new Error('ECONNRESET')) })).error).toMatch(/ECONNRESET/);
    const full = Array.from({ length: 10000 }, () => item(10100011, 0));
    const r = await fetchChanges({ since: '2026-12-10T20:00:00Z', key: KEY, fetchImpl: fakeFetch(page(full, 20000), 'html403') });
    expect(r.ok).toBe(false);
  });
});

describe('refreshSnow', () => {
  it('without the key or out of season: calls nothing, records the skip', async () => {
    const f = fakeFetch();
    expect(await refreshSnow({ now: T, fetchImpl: f, key: '' })).toMatchObject({ ok: true, skipped: 'no INFO_NEIGE_KEY' });
    expect(await refreshSnow({ now: Date.parse('2026-08-01T12:00:00Z'), fetchImpl: f, key: KEY })).toMatchObject({ skipped: 'off season' });
    expect(f.calls.length).toBe(0);
    expect(JSON.parse(mem['curb:cron'].snow).skipped).toBe('off season');
  });
  it('the first read of the season starts November 15 and keeps every side; the next reads from the latest change', async () => {
    const f1 = fakeFetch(page([item(10100011, 0, null, null, '2026-12-10T18:00:00Z'), item(10100012, 2, '2026-12-11T00:00:00Z', '2026-12-11T12:00:00Z', '2026-12-10T19:00:00Z')]));
    const r1 = await refreshSnow({ now: T, fetchImpl: f1, key: KEY });
    expect(r1).toMatchObject({ ok: true, fails: 0, sides: 2, changed: 2 });
    expect(f1.calls[0].url.searchParams.get('fromDate')).toBe('2026-11-15T04:58:00Z');
    const kept = JSON.parse(mem['curb:snow'].montreal);
    expect(kept.since).toBe('2026-12-10T19:00:00.000Z');
    expect(S.decodeGroups(kept.g).get(10100012)[0]).toBe(2);
    const f2 = fakeFetch(page([item(10100012, 5, null, null, '2026-12-11T00:30:00Z')]));
    const r2 = await refreshSnow({ now: T + 15 * 60000, fetchImpl: f2, key: KEY });
    expect(r2).toMatchObject({ ok: true, sides: 2, changed: 1 });
    expect(f2.calls[0].url.searchParams.get('fromDate')).toBe('2026-12-10T18:58:00Z');
    expect(S.decodeGroups(JSON.parse(mem['curb:snow'].montreal).g).get(10100012)).toEqual([5, null, null]);
  });
  it('a failed read keeps the last good sides and counts the failures in a row; a good one resets them', async () => {
    await refreshSnow({ now: T, fetchImpl: fakeFetch(page([item(10100011, 2, '2026-12-11T00:00:00Z', '2026-12-11T12:00:00Z')])), key: KEY });
    const before = mem['curb:snow'].montreal;
    const a = await refreshSnow({ now: T + 9e5, fetchImpl: fakeFetch('html403'), key: KEY });
    const b = await refreshSnow({ now: T + 18e5, fetchImpl: fakeFetch('html403'), key: KEY });
    expect(a).toMatchObject({ ok: false, fails: 1 });
    expect(b).toMatchObject({ ok: false, fails: 2, lastOk: new Date(T).toISOString() });
    expect(mem['curb:snow'].montreal).toBe(before);
    expect((await refreshSnow({ now: T + 27e5, fetchImpl: fakeFetch(204), key: KEY }))).toMatchObject({ ok: true, fails: 0 });
  });
  it('never throws, even with the store down', async () => {
    failStore = true;
    const r = await refreshSnow({ now: T, fetchImpl: fakeFetch(page([])), key: KEY });
    expect(r).toMatchObject({ ok: false, fails: 1 });
  });
  it('the key never lands in what it records', async () => {
    await refreshSnow({ now: T, fetchImpl: fakeFetch('html403'), key: KEY });
    expect(JSON.stringify(mem)).not.toContain(KEY);
  });
});

describe('the readers', () => {
  const kept = (at, map) => { mem['curb:snow'] = { montreal: JSON.stringify({ at: new Date(at).toISOString(), since: 'x', g: S.encodeGroups(map) }) }; };
  it('freshenSnow gives the sender the sides; snowEntry stops answering once they are older than 2 hours', async () => {
    kept(T, new Map([[10100011, [2, 1, 2]]]));
    expect(await freshenSnow()).toBe(1);
    expect(snowEntry(10100011, T + 60000)).toEqual([2, 1, 2]);
    expect(snowEntry('10100011', T + 60000)).toEqual([2, 1, 2]);
    expect(snowEntry(10100012, T + 60000)).toBe(null);
    expect(snowEntry(10100011, T + FRESH_MS + 1)).toBe(null);
  });
  it('freshenSnow never throws and keeps the last good sides when the store fails', async () => {
    kept(T, new Map([[10100011, [1, null, null]]]));
    await freshenSnow();
    failStore = true;
    expect(await freshenSnow()).toBe(0);
    expect(snowEntry(10100011, T + 60000)).toEqual([1, null, null]);
  });
  it('the page: the stored sides cached a minute at the edge; a fallback when the store fails; Montréal only', async () => {
    kept(T, new Map([[10100011, [1, null, null]]]));
    const res = () => { const r = { headers: {} }; r.setHeader = (k, v) => { r.headers[k] = v; }; r.status = (s) => { r.code = s; return r; }; r.json = (b) => { r.body = b; return r; }; return r; };
    const ok = res(); await snowHandler({ method: 'GET', query: { city: 'montreal' } }, ok);
    expect(ok.code).toBe(200);
    expect(ok.headers['Cache-Control']).toMatch(/s-maxage=60/);
    expect(S.decodeGroups(ok.body.g).get(10100011)).toEqual([1, null, null]);
    const no = res(); await snowHandler({ method: 'GET', query: { city: 'ottawa' } }, no);
    expect(no.code).toBe(404);
    failStore = true;
    expect(await snowForPage()).toEqual({ fallback: true, g: [] });
  });
});
