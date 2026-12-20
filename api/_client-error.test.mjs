// Tests for the anonymous client error log (api/client-error.js) with an in-memory Upstash mock.
import { describe, it, expect, beforeEach, vi } from 'vitest';

process.env.KV_REST_API_URL = 'https://fake.upstash.io';
process.env.KV_REST_API_TOKEN = 'fake-token';
process.env.CRON_SECRET = 'test-secret';

const lists = {};
const kv = {};
const ttl = {};
const cmds = { n: 0 }; // Redis commands issued (the error log shares its Upstash quota with the alerts store)
vi.mock('@upstash/redis', () => ({
  Redis: class {
    async lpush(k, v) { cmds.n++; (lists[k] || (lists[k] = [])).unshift(v); return lists[k].length; }
    async ltrim(k, a, b) { cmds.n++; if (lists[k]) lists[k] = lists[k].slice(a, b + 1); }
    async lrange(k, a, b) { cmds.n++; return (lists[k] || []).slice(a, b + 1); }
    async incr(k) { cmds.n++; kv[k] = (kv[k] || 0) + 1; return kv[k]; }
    async expire() { cmds.n++; return 1; }
    async set(k, v, opts) {
      cmds.n++;
      if (opts && opts.nx && (k in kv) && !(ttl[k] <= Date.now())) return null;
      kv[k] = v; if (opts && opts.px) ttl[k] = Date.now() + opts.px;
      return 'OK';
    }
  },
}));

const { default: handler, normalize, cleanSrc, coarseClient, isCrawler, staleDesktop, group } = await import('./client-error.js');

// A controllable clock: the per-client limit lives in module memory, so every test starts a minute later.
vi.useFakeTimers({ toFake: ['Date'] });
let clock = Date.parse('2026-09-27T12:00:00Z');
const later = (ms) => vi.setSystemTime(clock += ms);
const storedMsgs = () => (lists['curb:errors'] || []).map((e) => (typeof e === 'string' ? JSON.parse(e) : e).msg);

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

function mockRes() {
  const res = { statusCode: 200, body: undefined };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  res.end = () => res;
  return res;
}
const post = (body, ip = '1.2.3.4') => ({ method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'user-agent': IPHONE, 'x-forwarded-for': ip }, query: {} });
const REPORT = { k: 'error', msg: "TypeError: Cannot read properties of undefined (reading 'lat')", src: 'https://curb.guide/', line: 1234, col: 9, stack: 'at placeYou (https://curb.guide/:1234:9)', page: '/?b=123', app: 'ios-app' };

beforeEach(() => {
  for (const k of Object.keys(lists)) delete lists[k];
  for (const k of Object.keys(kv)) delete kv[k];
  for (const k of Object.keys(ttl)) delete ttl[k];
  cmds.n = 0;
  later(60000);
});

describe('normalize', () => {
  it('keeps a same-site error and never stores the raw user agent or IP', () => {
    const e = normalize(REPORT, IPHONE, 1000);
    expect(e).toMatchObject({ ts: 1000, k: 'error', src: '/', line: 1234, app: 'ios-app', client: 'iOS Safari', page: '/' });
    expect(JSON.stringify(e)).not.toContain('Mozilla');
  });
  it('drops noise: cross-origin "Script error.", ResizeObserver, extension scripts, bad kinds, empty messages', () => {
    expect(normalize({ ...REPORT, msg: 'Script error.' }, IPHONE)).toBeNull();
    expect(normalize({ ...REPORT, msg: 'ResizeObserver loop limit exceeded' }, IPHONE)).toBeNull();
    expect(normalize({ ...REPORT, src: 'chrome-extension://abc/content.js' }, IPHONE)).toBeNull();
    expect(normalize({ ...REPORT, k: 'rejection', src: '', msg: 'Invalid call to runtime.sendMessage(). Tab not found.' }, IPHONE)).toBeNull();
    expect(normalize({ ...REPORT, k: 'rejection', src: '', msg: 'x', stack: 'f@safari-web-extension://ABC/content.js:1:2' }, IPHONE)).toBeNull();
    expect(normalize({ ...REPORT, k: 'rejection', src: '', msg: 'Failed to fetch', stack: 'f@https://curb.guide/:9:1' }, IPHONE)).not.toBeNull();
    expect(normalize({ ...REPORT, k: 'drop table' }, IPHONE)).toBeNull();
    expect(normalize({ ...REPORT, msg: '   ' }, IPHONE)).toBeNull();
    expect(normalize(null, IPHONE)).toBeNull();
  });
  it('accepts app events like event:locate-failed and clips oversized fields', () => {
    const e = normalize({ k: 'event:locate-failed', msg: 'x'.repeat(5000), stack: 'y'.repeat(5000), app: 'bogus' }, IPHONE);
    expect(e.k).toBe('event:locate-failed');
    expect(e.msg).toHaveLength(300);
    expect(e.stack).toHaveLength(1200);
    expect(e.app).toBe('web');
  });
});

describe('crawlers are not visitors', () => {
  const META = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 (compatible; meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))';
  const CRAWLERS = [
    META,
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0 (compatible; meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))',
    'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 (compatible; GoogleOther)',
    'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot) Chrome/119.0.6045.214 Safari/537.36',
    'Mozilla/5.0 (Linux; Android 7.0;) AppleWebKit/537.36 (HTML, like Gecko) Mobile Safari/537.36 (compatible; PetalBot;+https://webmaster.petalsearch.com/site/petalbot)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
    'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    // the same crawlers without a contact URL (Meta documents both forms)
    'meta-externalagent/1.1',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 (compatible; meta-externalagent/1.1)',
    'meta-externalfetcher/1.1',
    'meta-webindexer/1.1',
    'facebookexternalhit/1.1',
    // renderers with neither a contact URL nor a "bot/" token
    'Mozilla/5.0 (compatible; Google-InspectionTool/1.0)',
    'Mozilla/5.0 (X11; Linux x86_64; Storebot-Google/1.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Linux; Android 7.0; Moto G (4)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/98.0.4695.0 Mobile Safari/537.36 Chrome-Lighthouse',
    'Mozilla/5.0 (Windows NT 6.1; WOW64) AppleWebKit/534+ (KHTML, like Gecko) BingPreview/1.0b',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 GTmetrix',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Amzn-User/0.1) Chrome/119.0.6045.214 Safari/537.36',
    'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; TikTokSpider; ttspider-feedback@tiktok.com)',
    'Mozilla/5.0 (Linux; Android 7.0;) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; AspiegelBot)',
    'Mozilla/5.0 (Windows NT 6.1) AppleWebKit/537.1 (KHTML, like Gecko) Chrome/21.0.1180.89 Safari/537.1; 360Spider',
    'ChatGPT-User/1.0',
    'Screaming Frog SEO Spider/21.0',
    'ExampleCrawler/1.0',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/140.0.0.0 Safari/537.36',
  ];
  const VISITORS = [
    IPHONE,
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:143.0) Gecko/20100101 Firefox/143.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15',
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
    // a phone brand with "bot" in its name
    'Mozilla/5.0 (Linux; Android 11; CUBOT NOTE 20 PRO) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 9; CUBOT_X19 Build/PPR1.180610.011) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.0.0 Mobile Safari/537.36',
    // the same brand as in-app browsers print it
    'Mozilla/5.0 (Linux; Android 12; KINGKONG 9 Build/SP1A.210812.016; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 Instagram 398.0.0.20.80 Android (31/12; 320dpi; 720x1560; CUBOT; KINGKONG 9; KINGKONG_9; mt6765; en_US; 780000000)',
    'Mozilla/5.0 (Linux; Android 11; CUBOT NOTE S Build/RP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0.0;FBMF/CUBOT;FBBD/CUBOT;FBDV/CUBOT NOTE S;]',
    // in-app browsers: people, not crawlers (CURB is shared on Instagram and Facebook)
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22G86 Instagram 398.0.0.20.80 (iPhone15,2; iOS 18_6; en_US; en; scale=3.00; 1179x2556; 780000000)',
    'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0.0;]',
    '',
  ];

  it('isCrawler: self-declared crawlers and headless browsers yes, every real browser no', () => {
    for (const ua of CRAWLERS) expect(isCrawler(ua), ua).toBe(true);
    for (const ua of VISITORS) expect(isCrawler(ua), ua).toBe(false);
    expect(isCrawler(undefined)).toBe(false);
  });

  it('normalize drops a crawler report that would otherwise be labelled "Windows Chrome"', () => {
    expect(coarseClient(META)).toBe('Windows Chrome'); // why the monitor read it as a real desktop visitor
    expect(normalize(REPORT, META)).toBeNull();
    expect(normalize(REPORT, VISITORS[1])).toMatchObject({ client: 'Windows Chrome' });
  });
});

// 2026-10-30 to 11-01: a scraper on residential proxies (~40 countries) loaded the map all night; its failed DataSF
// loads were 668 of the week's 677 reports. Its agents, exactly as the request log recorded them:
describe('the late-2023 scraper and other reports that are not CURB visitors', () => {
  const AT = Date.parse('2026-11-01T07:27:00Z');
  const SCRAPER = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 Edg/119.0.0.0',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0',
  ];
  // Visitors the same week, current browsers and an old phone that can't update its Chrome
  const PEOPLE = [
    IPHONE,
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:157.0) Gecko/20100101 Firefox/157.0',
    'Mozilla/5.0 (Android 17; Mobile; rv:157.0) Gecko/157.0 Firefox/157.0',
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/156.0.8078.54 Mobile/15E148 Safari/604.1',
  ];
  const LOAD = { k: 'event:data-load', msg: 'Failed to fetch', page: '/', app: 'web' };

  it('staleDesktop: the scraper\'s desktops yes, current browsers and phones no', () => {
    for (const ua of SCRAPER) expect(staleDesktop(ua, AT), ua).toBe(true);
    for (const ua of PEOPLE) expect(staleDesktop(ua, AT), ua).toBe(false);
    // a desktop counts as stale from 30 versions back: Chrome 129 (Sep 2024) is fine in Sep 2026, not in mid-2027
    const C129 = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
    expect(staleDesktop(C129, Date.parse('2026-09-27T12:00:00Z'))).toBe(false);
    expect(staleDesktop(C129, Date.parse('2027-06-01T12:00:00Z'))).toBe(true);
    expect(staleDesktop(undefined, AT)).toBe(false);
  });

  it('drops the scraper\'s app events, Lightpanda\'s included, and keeps a person\'s', () => {
    for (const ua of SCRAPER) expect(normalize(LOAD, ua, AT, 'US'), ua).toBeNull();
    expect(normalize({ ...LOAD, msg: 'fetch error' }, 'Lightpanda/1.0', AT, 'US')).toBeNull();
    expect(normalize({ k: 'event:block-open-timeout', msg: 'link', page: '/santa-monica' }, SCRAPER[4], AT, 'ID')).toBeNull();
    for (const ua of PEOPLE) expect(normalize(LOAD, ua, AT, 'US'), ua).toMatchObject({ k: 'event:data-load' });
  });

  it('keeps a script error from an old desktop browser: that can be a real bug', () => {
    expect(normalize(REPORT, SCRAPER[0], AT, 'US')).toMatchObject({ k: 'error' });
  });

  it('drops app events sent from outside the US, Canada, Spain, the UK, Sweden, the Netherlands, Belgium, France, Italy, Portugal, Denmark, Switzerland, Austria, Australia, the Czech Republic and Brazil, never a script error', () => {
    expect(normalize(LOAD, PEOPLE[1], AT, 'PK')).toBeNull();
    expect(normalize(LOAD, PEOPLE[1], AT, 'CA')).not.toBeNull();
    expect(normalize(LOAD, PEOPLE[1], AT, 'ES')).not.toBeNull();   // Barcelona
    expect(normalize(LOAD, PEOPLE[1], AT, 'GB')).not.toBeNull();   // Camden
    expect(normalize(LOAD, PEOPLE[1], AT, 'SE')).not.toBeNull();   // Stockholm
    expect(normalize(LOAD, PEOPLE[1], AT, 'NL')).not.toBeNull();   // Amsterdam, Den Haag
    expect(normalize(LOAD, PEOPLE[1], AT, 'BE')).not.toBeNull();   // Gent
    expect(normalize(LOAD, PEOPLE[1], AT, 'FR')).not.toBeNull();   // Strasbourg, Rennes, Paris
    expect(normalize(LOAD, PEOPLE[1], AT, 'IT')).not.toBeNull();   // Florence
    expect(normalize(LOAD, PEOPLE[1], AT, 'PT')).not.toBeNull();   // Lisbon
    expect(normalize(LOAD, PEOPLE[1], AT, 'DK')).not.toBeNull();   // Copenhagen
    expect(normalize(LOAD, PEOPLE[1], AT, 'CH')).not.toBeNull();   // Geneva
    expect(normalize(LOAD, PEOPLE[1], AT, 'AT')).not.toBeNull();   // Vienna
    expect(normalize(LOAD, PEOPLE[1], AT, 'AU')).not.toBeNull();   // Brisbane
    expect(normalize(LOAD, PEOPLE[1], AT, 'CZ')).not.toBeNull();   // Prague
    expect(normalize(LOAD, PEOPLE[1], AT, 'BR')).not.toBeNull();   // São Paulo
    expect(normalize(LOAD, PEOPLE[1], AT, 'DE')).toBeNull();
    expect(normalize(LOAD, PEOPLE[1], AT, '')).not.toBeNull(); // no country header (a preview, a test): kept
    expect(normalize(REPORT, PEOPLE[1], AT, 'PK')).toMatchObject({ k: 'error' });
  });

  it('drops a script error the browser pinned on a page\'s line 1 (its own injected code), not one in our scripts', () => {
    const wallet = { k: 'error', msg: "TypeError: undefined is not an object (evaluating 'window.ethereum.emit')", src: 'https://curb.guide/', line: 1, col: 16, stack: 'global code@https://curb.guide/:1:16', page: '/' };
    expect(normalize(wallet, IPHONE, AT, 'US')).toBeNull();
    expect(normalize({ ...wallet, msg: 'SyntaxError: No identifiers allowed directly after numeric literal', src: 'https://curb.guide/san-diego' }, IPHONE, AT, 'US')).toBeNull();
    expect(normalize({ ...wallet, line: 3362 }, IPHONE, AT, 'US')).not.toBeNull();
    expect(normalize({ ...wallet, src: 'https://curb.guide/lib/city.js' }, IPHONE, AT, 'US')).not.toBeNull();
  });

  it('drops a failure of the browser\'s own push service, keeps CURB\'s own save failures', () => {
    const push = { k: 'event:push-save-failed', msg: 'web Registration failed - push service error', page: '/san-jose' };
    expect(normalize(push, PEOPLE[1], AT, 'US')).toBeNull();
    expect(normalize({ ...push, msg: 'web Registration failed - push service not available' }, PEOPLE[1], AT, 'US')).toBeNull();
    expect(normalize({ ...push, msg: 'web save failed (500)' }, PEOPLE[1], AT, 'US')).toMatchObject({ k: 'event:push-save-failed' });
  });
});

describe('helpers', () => {
  it('cleanSrc keeps our paths and strips queries', () => {
    expect(cleanSrc('https://curb.guide/lib/sweep-core.js?v=2')).toBe('/lib/sweep-core.js');
    expect(cleanSrc('/lib/sweep-core.js?v=2')).toBe('/lib/sweep-core.js');
    expect(cleanSrc('https://evil.example/x.js')).toBe('https://evil.example');
  });
  it('coarseClient reduces the UA to OS + browser family', () => {
    expect(coarseClient(IPHONE)).toBe('iOS Safari');
    expect(coarseClient('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/128.0 Mobile Safari/537.36')).toBe('Android Chrome');
    expect(coarseClient('')).toBe('Other Other');
  });
  it('group counts per error and ignores entries older than since', () => {
    const a = normalize(REPORT, IPHONE, 5000);
    const b = normalize(REPORT, IPHONE, 6000);
    const old = normalize(REPORT, IPHONE, 10);
    const out = group([b, a, old], 1000);
    expect(out.total).toBe(2);
    expect(out.groups[0]).toMatchObject({ count: 2, first: 5000, last: 6000, apps: { 'ios-app': 2 } });
  });
});

describe('handler', () => {
  it('POST stores a report (beacon text/plain body) and answers 204', async () => {
    const res = mockRes();
    await handler(post(REPORT), res);
    expect(res.statusCode).toBe(204);
    expect(lists['curb:errors']).toHaveLength(1);
  });
  it('POST de-dupes the same error from the same client within a minute, but not across clients', async () => {
    await handler(post(REPORT, '1.1.1.1'), mockRes());
    later(6000); // past the per-client gap: only the per-error de-dupe can drop this one
    await handler(post(REPORT, '1.1.1.1'), mockRes());
    await handler(post(REPORT, '2.2.2.2'), mockRes());
    expect(lists['curb:errors']).toHaveLength(2);
  });
  it('POST: one client flooding distinct reports gets one stored, spends no Redis on the rest, and cannot lock out others', async () => {
    await handler(post({ ...REPORT, msg: 'junk 0' }, '6.6.6.6'), mockRes());
    const afterFirst = cmds.n;
    for (let i = 1; i < 400; i++) await handler(post({ ...REPORT, msg: 'junk ' + i }, '6.6.6.6'), mockRes());
    expect(cmds.n).toBe(afterFirst); // the flood never reached Upstash on this instance
    await handler(post({ ...REPORT, msg: 'TypeError: real bug' }, '7.7.7.7'), mockRes());
    expect(storedMsgs()).toEqual(['TypeError: real bug', 'junk 0']);
    expect(kv[`curb:errs:rate:${Math.floor(Date.now() / 60000)}`]).toBe(2); // the global cap only counted 2
  });
  it('POST: the per-client gap is shared across instances and reopens after 5 s', async () => {
    await handler(post({ ...REPORT, msg: 'first' }, '8.8.8.8'), mockRes());
    vi.resetModules(); // a second serverless instance: fresh memory, same Upstash
    const { default: other } = await import('./client-error.js');
    await other(post({ ...REPORT, msg: 'second' }, '8.8.8.8'), mockRes());
    expect(lists['curb:errors']).toHaveLength(1);
    later(5000);
    await other(post({ ...REPORT, msg: 'third' }, '8.8.8.8'), mockRes());
    expect(storedMsgs()).toEqual(['third', 'first']);
  });
  it('POST from a crawler answers 204, stores nothing and spends no Redis command', async () => {
    const req = post(REPORT, '9.9.9.9');
    req.headers['user-agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 (compatible; meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))';
    const res = mockRes();
    await handler(req, res);
    expect(res.statusCode).toBe(204);
    expect(storedMsgs()).toEqual([]);
    expect(cmds.n).toBe(0);
    // and it does not use up the address's slot: a visitor behind the same address still gets through
    await handler(post(REPORT, '9.9.9.9'), mockRes());
    expect(storedMsgs()).toHaveLength(1);
  });
  it('POST reads the request\'s country: an app event from abroad stores nothing and spends no Redis command', async () => {
    const event = { k: 'event:data-load', msg: 'Failed to fetch', page: '/', app: 'web' };
    const abroad = post(event, '7.7.7.7'); abroad.headers['x-vercel-ip-country'] = 'bd';
    await handler(abroad, mockRes());
    expect(storedMsgs()).toEqual([]);
    expect(cmds.n).toBe(0);
    const home = post(event, '7.7.7.8'); home.headers['x-vercel-ip-country'] = 'US';
    await handler(home, mockRes());
    expect(storedMsgs()).toEqual(['Failed to fetch']);
  });

  it('POST ignores oversized or malformed bodies without failing', async () => {
    const r1 = mockRes(); await handler(post('x'.repeat(5000)), r1);
    const r2 = mockRes(); await handler(post('{not json'), r2);
    expect([r1.statusCode, r2.statusCode]).toEqual([204, 204]);
    expect(lists['curb:errors']).toBeUndefined();
  });
  it('POST stops storing once the global per-minute cap is hit', async () => {
    for (let i = 0; i < 125; i++) await handler(post({ ...REPORT, msg: 'err ' + i }, '9.9.9.' + i), mockRes());
    expect(lists['curb:errors']).toHaveLength(120);
  });
  it('GET requires the cron secret and returns grouped errors', async () => {
    await handler(post(REPORT), mockRes());
    const denied = mockRes();
    await handler({ method: 'GET', headers: {}, query: {} }, denied);
    expect(denied.statusCode).toBe(401);
    const ok = mockRes();
    await handler({ method: 'GET', headers: { authorization: 'Bearer test-secret' }, query: { since: '0' } }, ok);
    expect(ok.statusCode).toBe(200);
    expect(ok.body.total).toBe(1);
    expect(ok.body.groups[0].msg).toContain('TypeError');
  });
});
