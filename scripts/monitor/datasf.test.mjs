import { afterEach, describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { cityDown, cityDownLine, watchCity, SAVED_RULES } from './datasf.mjs';
import { readFileSync } from 'node:fs';

const SWEEP = 'https://data.sf.gov/resource/yhqp-riqs.json?$limit=1';

describe("cityDown: San Francisco's own server error, never one of ours", () => {
  it('a 5xx from data.sf.gov', () => {
    for (const s of [500, 502, 503, 504]) expect(cityDown(SWEEP, s)).toBe(true);
  });
  it('a 4xx is a request of ours it refused (Sep 2026: the unencoded % wildcard got a 400)', () => {
    for (const s of [400, 403, 404, 429]) expect(cityDown(SWEEP, s)).toBe(false);
  });
  it('a 5xx from anywhere else is ours', () => {
    for (const u of ['http://localhost:3077/data/zones.json', 'https://curb.guide/api/winter', 'https://data.sf.gov.evil.test/x', 'http://localhost/?u=data.sf.gov', '', undefined]) expect(cityDown(u, 503)).toBe(false);
  });
});

describe("cityDownLine: Chrome's console line about such an answer", () => {
  const line = (n) => `Failed to load resource: the server responded with a status of ${n} ()`;
  it('only for a 5xx at data.sf.gov', () => {
    expect(cityDownLine(line(503), SWEEP)).toBe(true);
    expect(cityDownLine(line(400), SWEEP)).toBe(false);
    expect(cityDownLine(line(503), 'http://localhost:3077/data/zones.json')).toBe(false);
  });
  it('never for a script error, whatever it says', () => {
    expect(cityDownLine('Uncaught TypeError: status of 503', 'http://localhost:3077/')).toBe(false);
    expect(cityDownLine('curb load failed: 503', SWEEP)).toBe(false);
  });
});

describe('watchCity: did a page see the server fail?', () => {
  afterEach(() => vi.restoreAllMocks());
  const visit = () => {
    const page = new EventEmitter(), city = watchCity(page);
    let now = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    return {
      city,
      at: (ms) => { now = ms; },
      req: (url) => ({ url: () => url }),
      ask: (r) => page.emit('request', r),
      drop: (r) => page.emit('requestfailed', r),
      answer: (r, status) => page.emit('response', { request: () => r, url: r.url, status: () => status }),
    };
  };
  it('a quick answer is a server that works', () => {
    const v = visit(), r = v.req(SWEEP); v.ask(r); v.at(900); v.answer(r, 200); v.at(60000);
    expect(v.city.down()).toBe('');
  });
  it('a 5xx, an answer slower than the map waits, and no answer at all are a server that fails', () => {
    const a = visit(), r = a.req(SWEEP); a.ask(r); a.at(100); a.answer(r, 503); expect(a.city.down()).toMatch(/503/);
    const b = visit(), s = b.req(SWEEP); b.ask(s); b.at(13000); b.answer(s, 200); expect(b.city.down()).toMatch(/13 s/);
    const c = visit(); c.ask(c.req(SWEEP)); c.at(3000); expect(c.city.down()).toBe(''); c.at(6000); expect(c.city.down()).toMatch(/no answer/);
  });
  it('a request the page dropped (it left for another city) is no sign of anything', () => {
    const v = visit(), r = v.req(SWEEP); v.ask(r); v.at(1000); v.drop(r); v.at(60000);
    expect(v.city.down()).toBe('');
  });
  it("our own requests never count", () => {
    const v = visit(), r = v.req('http://localhost:3077/data/zones.json'); v.ask(r); v.at(9000); v.answer(r, 503);
    expect(v.city.down()).toBe('');
  });
});

it('SAVED_RULES is the page\'s own message, and no other toast', () => {
  const notice = /const BAKED_NOTICE="([^"]+)"/.exec(readFileSync(new URL('../../index.html', import.meta.url), 'utf8'))[1];
  expect(SAVED_RULES.test(notice.replace('{date}', 'Dec 21'))).toBe(true);
  for (const t of ['', "CURB isn't in your area yet.", 'Search failed. Try again.']) expect(SAVED_RULES.test(t)).toBe(false);
});
