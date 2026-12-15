// The "send me a test" endpoint must be unmistakably a test and never make a false day claim, and the
// service worker must keep only act-now pushes on screen.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import '../lib/fixtures/city-buenos-aires.mjs';   // Buenos Aires's config, while its data stays out of the repo
import '../lib/fixtures/city-swiss-german.mjs';   // a Swiss German city (Basel's id, Geneva's facts) while Basel stays on its branch
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const send = vi.fn(async () => ({ statusCode: 201 }));
vi.mock('web-push', () => ({ default: { setVapidDetails: () => {}, sendNotification: (...a) => send(...a) } }));
// APNs without a key or network: every send is recorded and answers 200
const apnsSent = [];
vi.mock('./_apns.js', async (importOriginal) => ({ ...(await importOriginal()),
  apnsConfigured: () => true, getProviderToken: () => 'jwt', openSession: () => ({ close() {} }),
  sendOne: async (session, jwt, token, payload) => { apnsSent.push(payload); return { status: 200, reason: '' }; } }));
const { default: handler } = await import('./test-notification.js');

const res = () => ({ code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const call = async (body, query = { dryRun: '1' }) => { const r = res(); await handler({ method: 'POST', body, query }, r); return r.body; };
const SAT = Date.parse('2026-10-03T17:00:00Z'); // Sat Oct 3, 10 AM PDT
const TUE9 = '2026-10-06T16:00:00.000Z';        // the user's real next sweep: Tue 9 AM PDT

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(SAT); send.mockClear(); });
afterEach(() => { vi.useRealTimers(); });

describe('test push', () => {
  it('is labelled "Test", names each alert and when it really fires, and makes no false day claim', async () => {
    const { plan } = await call({ which: 'all', level: 'normal', spot: { corridor: 'Haight St', blockside: 'North', nextSweepISO: TUE9 } });
    expect(plan.map((p) => p.title)).toEqual(['Test · Night before (Mon 8 PM)', 'Test · 30 min before (Tue 8:30 AM)']);
    for (const p of plan) expect(p.title).not.toMatch(/today|tomorrow|min( ·|:)/i);
    for (const p of plan) expect(`${p.title} ${p.body}`).not.toMatch(/[—–]| - /);  // no dashes in user copy
    expect(plan[0].body).toMatch(/^🧹 Sweep day tomorrow\. Haight St \(North\) gets cleaned at 9 AM/);
    expect(plan.every((p) => p.tag.startsWith('curb-test-'))).toBe(true);
  });

  it('replays a night sweep as its single tonight push, at every level', async () => {
    const { plan } = await call({ which: 'all', level: 'intense', spot: { corridor: 'Mission St', nextSweepISO: '2026-10-06T07:00:00.000Z' } });
    expect(plan.map((p) => [p.key, p.title])).toEqual([['tonight', 'Test · Night before (Mon 9 PM)']]);
  });

  it('Intense on a 7 AM sweep previews no 5 AM morning-of (the real sender never sends it)', async () => {
    const { plan } = await call({ which: 'all', level: 'intense', spot: { corridor: 'Kansas St', nextSweepISO: '2026-10-06T14:00:00.000Z' } });
    expect(plan.map((p) => p.title)).toEqual(['Test · Night before (Mon 8 PM)', 'Test · 30 min before (Tue 6:30 AM)']);
  });

  it('a city curb reads its own clock (Madison: 8 AM, not San Francisco\'s 6 AM)', async () => {
    const { plan } = await call({ which: 'eve', spot: { corridor: 'Jenifer St', city: 'madison', nextSweepISO: '2026-10-06T13:00:00.000Z' } });
    expect(plan[0].title).toBe('Test · Night before (Mon 8 PM)');
    expect(plan[0].body).toContain('gets cleaned at 8 AM');
  });

  it('a winter night (Madison) previews the parking words', async () => {
    const R = { dates: ['2026-12-01', '2026-12-03'], fromhour: '1', tohour: '7', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 5 };
    vi.setSystemTime(Date.parse('2026-11-30T18:00:00Z'));
    const { plan } = await call({ which: 'all', spot: { corridor: 'Jenifer St', city: 'madison', rules: [R], nextSweepISO: '2026-12-01T07:00:00.000Z' } });
    expect(plan.map((p) => [p.key, p.body])).toEqual([['tonight', 'Move to the odd side tonight. Jenifer St, even side: no parking 1 to 7 AM.']]);
  });

  it('a French watch (Montréal, spot.lang fr) previews in French: the label, the day and the hour as the page writes them', async () => {
    const { plan } = await call({ which: 'all', level: 'normal', spot: { corridor: 'rue Saint-Denis', blockside: 'East', city: 'montreal', nextSweepISO: TUE9, lang: 'fr' } });
    expect(plan.map((p) => p.title)).toEqual(['Test · La veille (lun. 20\u00a0h)', 'Test · 30 min avant (mar. 11\u00a0h\u00a030)']);   // noon in Montréal
    expect(plan[0].body).toBe('🧹 Nettoyage demain. Le balai passe à 12\u00a0h : rue Saint-Denis (côté est). Déplacez l’auto ce soir et dormez sur vos deux oreilles.');
    // any other value is English, as before
    const en = await call({ which: 'eve', spot: { corridor: 'rue Saint-Denis', city: 'montreal', nextSweepISO: TUE9, lang: 'en' } });
    expect(en.plan[0].title).toBe('Test · Night before (Mon 8 PM)');
  });

  it('a Buenos Aires avenue previews its no parking words; a Spanish watch (spot.lang es) previews them in Spanish', async () => {
    // the avenue's rule as the page saves it (no parking 7 to 21 on business days), Tue Oct 6, 7 AM in Buenos Aires
    const rules = [1, 2, 3, 4, 5].map((d) => ({ weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d], fromhour: '7', tohour: '21',
      week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags: 34 }));
    const spot = { corridor: 'Av. Santa Fe', blockside: 'Even side', city: 'buenos-aires', rules, nextSweepISO: '2026-10-06T10:00:00.000Z' };
    const en = await call({ which: 'all', level: 'intense', spot });
    expect(en.plan.map((p) => [p.title, p.body])).toEqual([
      ['Test · Night before (Mon 8 PM)', 'No parking from 7 AM tomorrow. Av. Santa Fe (Even side): no parking 7 AM to 9 PM. Move your car before then.'],
      ['Test · 30 min before (Tue 6:30 AM)', '🚗 Move your car · ~30 min. Av. Santa Fe (Even side): no parking from 7 AM to 9 PM.'],
    ]);
    const { plan } = await call({ which: 'all', level: 'intense', spot: { ...spot, lang: 'es' } });
    expect(plan.map((p) => [p.title, p.body])).toEqual([
      ['Prueba · La noche anterior (lun. 20 h)', 'Prohibido estacionar mañana desde las 7 h. Av. Santa Fe (Mano par): prohibido estacionar de 7 a 21 h. Mové el auto antes de las 7 h. Te puede llevar la grúa.'],
      ['Prueba · 30 min antes (mar. 6:30 h)', '🚗 Mové el auto · ~30 min. Av. Santa Fe (Mano par): prohibido estacionar de 7 a 21 h. Te puede llevar la grúa.'],
    ]);
    // any other value is English, as before
    expect((await call({ which: 'eve', spot: { ...spot, lang: 'es-AR' } })).plan[0].title).toBe('Test · Night before (Mon 8 PM)');
  });

  it('a Swedish watch (Stockholm, spot.lang sv) previews in Swedish: the label, the day and the window as the page writes them', async () => {
    // Bergviksvägen, Tuesday 8 to 16 from 1 November to 15 May: Tue 22 Dec 2026, 8 AM in Stockholm
    const rule = { weekday: 'tue', fromhour: '8', tohour: '16', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags: 1,
      months: [1, 2, 3, 4, 5, 11, 12], season: '11-01/05-15' };
    const spot = { corridor: 'Bergviksvägen', blockside: 'Northeast side', city: 'stockholm', rules: [rule], nextSweepISO: '2026-12-22T07:00:00.000Z' };
    const { plan } = await call({ which: 'all', level: 'normal', spot: { ...spot, lang: 'sv' } });
    expect(plan.map((p) => [p.title, p.body])).toEqual([
      ['Test · Kvällen före (mån kl. 20)', '🧹 Servicetid i morgon. Bergviksvägen (nordöstra sidan): servicetid kl.\u00a08–16. Flytta bilen i kväll och slipp stressen i morgon.'],
      ['Test · 30 min före (tis kl. 7.30)', '🚗 Flytta bilen. Bergviksvägen (nordöstra sidan): servicetid om ~30\u00a0min. Här kommer p-boten snabbt.'],
    ]);
    expect((await call({ which: 'eve', spot })).plan[0].title).toBe('Test · Night before (Mon 8 PM)');   // English, as before
  });

  it('a German watch (Basel, spot.lang de) previews in German: the label, the day and the hour as the page writes them, Switzerland\'s', async () => {
    // a no parking rule Tuesday 7 AM to 8 PM (Basel's own sides have no alerts; the words are any German watch's): Tue 22 Dec 2026
    const rule = { weekday: 'tue', fromhour: '7', tohour: '20', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags: 32 };
    const spot = { corridor: 'Steinenvorstadt', blockside: 'East side', city: 'basel', rules: [rule], nextSweepISO: '2026-12-22T06:00:00.000Z' };
    const { plan } = await call({ which: 'all', level: 'normal', spot: { ...spot, lang: 'de' } });
    expect(plan.map((p) => [p.title, p.body])).toEqual([
      ['Test · Am Vorabend (Mo 20\u00a0Uhr)', 'Parkverbot morgen ab 7\u00a0Uhr. Steinenvorstadt (Ostseite): Parkverbot 7–20\u00a0Uhr. Fahr das Auto vorher weg. Es kann abgeschleppt werden.'],
      ['Test · 30 Min. vorher (Di 6.30\u00a0Uhr)', '🚗 Auto wegfahren · ~30\u00a0Min. Steinenvorstadt (Ostseite): Parkverbot 7–20\u00a0Uhr.'],
    ]);
    expect((await call({ which: 'eve', spot })).plan[0].title).toBe('Test · Night before (Mon 8 PM)');   // English, as before
  });

  it('with no future sweep, previews a demo sweep tomorrow at 9 AM (round, real-looking times)', async () => {
    const { plan } = await call({ which: 'lead', spot: { nextSweepISO: '2020-01-01T00:00:00Z' } });
    expect(plan[0].title).toBe('Test · 30 min before (Sun 8:30 AM)');
  });

  it('on iPhone, the act-now test push is Time Sensitive like the real one (the night-before test stays active)', async () => {
    apnsSent.length = 0;
    const out = await call({ which: 'all', level: 'normal', token: 'ef'.repeat(32), spot: { corridor: 'Haight St', nextSweepISO: TUE9 } }, {});
    expect(out).toMatchObject({ ok: true, transport: 'apns' });
    expect(apnsSent.map((p) => [p.aps.alert.title, p.aps['interruption-level'] ?? 'active'])).toEqual([
      ['Test · Night before (Mon 8 PM)', 'active'], ['Test · 30 min before (Tue 8:30 AM)', 'time-sensitive']]);
    const { plan } = await call({ which: 'all', spot: { corridor: 'Mission St', nextSweepISO: '2026-10-06T07:00:00.000Z' } });
    expect(plan.map((p) => [p.key, p.urgent])).toEqual([['tonight', true]]);   // a night sweep's one push is act-now too
  });

  it('web delivery expires after 5 min instead of the 4-week default', async () => {
    process.env.VAPID_PUBLIC_KEY = 'pub'; process.env.VAPID_PRIVATE_KEY = 'priv';
    const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'p', auth: 'a' } };
    await call({ which: 'lead', subscription: sub, spot: { nextSweepISO: TUE9 } }, {});
    expect(send.mock.calls[0][2]).toEqual({ TTL: 300 });
  });
});

describe('sw.js push handler', () => {
  function pushOnce(payload) {
    const listeners = {}, shown = [];
    const self = {
      addEventListener: (t, fn) => { listeners[t] = fn; },
      registration: { showNotification: (title, opts) => { shown.push({ title, opts }); return Promise.resolve(); } },
    };
    vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, caches: {}, clients: {}, location: {}, URL });
    listeners.push({ data: { json: () => payload }, waitUntil: () => {} });
    return shown[0].opts;
  }
  it('keeps lead / tonight on screen, lets night-before, morning-of and tests go', () => {
    expect(pushOnce({ title: 'x', tag: 'curb-sweep', requireInteraction: true }).requireInteraction).toBe(true);
    expect(pushOnce({ title: 'x', tag: 'curb-sweep-eve', requireInteraction: false }).requireInteraction).toBe(false);
    expect(pushOnce({ title: 'x', tag: 'curb-test-lead' }).requireInteraction).toBe(false);
  });
});

describe('test push for a Boston curb', () => {
  it('names when each alert really fires in Boston time, and opens the Boston map', async () => {
    const { plan } = await call({ which: 'all', level: 'normal', spot: { corridor: 'A St', blockside: 'Southeast', city: 'boston', nextSweepISO: '2026-10-06T13:00:00.000Z' } });
    expect(plan.map((p) => p.title)).toEqual(['Test · Night before (Mon 8 PM)', 'Test · 30 min before (Tue 8:30 AM)']);   // 9 AM EDT sweep
    expect(plan[0].body).toContain('gets cleaned at 9 AM');
    await call({ which: 'lead', spot: { corridor: 'A St', city: 'boston', nextSweepISO: '2026-10-06T13:00:00.000Z' },
      subscription: { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'p', auth: 'a' } } }, {});
    expect(JSON.parse(send.mock.calls[0][1]).url).toBe('/boston');
  });
  it('replays an overnight Boston sweep as its 9 PM push, Boston time', async () => {
    const { plan } = await call({ which: 'all', level: 'intense', spot: { corridor: 'Boylston St', city: 'boston', nextSweepISO: '2026-10-06T04:00:00.000Z' } });
    expect(plan.map((p) => [p.key, p.title])).toEqual([['tonight', 'Test · Night before (Mon 9 PM)']]);
  });
});
