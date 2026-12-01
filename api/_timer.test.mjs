// The parking timer on the server (owner pick 2026-12-01, Option B): its watch kind in the store (its own slot per device,
// Stop, Extend, freed once it ends, the 5 sweep watches and their limit untouched), its one push from the sender (13 minute
// lead, the timer's own words, never a sweep's), the save endpoints' timer branches, the optional QStash booking (off without
// QSTASH_TOKEN) and the iPhone Parked answer's time-limit line. In-memory Upstash, mocked web-push and APNs.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

Object.assign(process.env, {
  KV_REST_API_URL: 'https://fake.upstash.io', KV_REST_API_TOKEN: 'fake',
  VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv', CRON_SECRET: 'cron-s3cret',
});
delete process.env.QSTASH_TOKEN;

const mem = {}, kv = {};
vi.mock('@upstash/redis', () => ({
  Redis: class {
    async hget(k, f) { return mem[k] && mem[k][f]; }
    async hmget(k, ...fs) { return fs.map((f) => (mem[k] && f in mem[k] ? mem[k][f] : null)); }
    async hset(k, obj) { (mem[k] || (mem[k] = {})); Object.assign(mem[k], obj); }
    async hsetnx(k, f, v) { if (mem[k] && f in mem[k]) return 0; (mem[k] || (mem[k] = {}))[f] = v; return 1; }
    async hdel(k, ...fs) { if (mem[k]) for (const f of fs) delete mem[k][f]; }
    async hgetall(k) { return mem[k] ? { ...mem[k] } : null; }
    async hexists(k, f) { return mem[k] && f in mem[k] ? 1 : 0; }
    async set(k, v, opts) { if (opts && opts.nx && (k in kv)) return null; kv[k] = v; return 'OK'; }
    async del(k) { delete kv[k]; }
    // the store's two scripts: compare-and-set, and its compare-and-delete twin
    async eval(script, [k], [f, expected, next]) {
      if (!(mem[k] && mem[k][f] === expected)) return 0;
      if (/HDEL/.test(script)) delete mem[k][f]; else mem[k][f] = next;
      return 1;
    }
  },
}));
const send = vi.fn(async () => ({ statusCode: 201 }));
vi.mock('web-push', () => ({ default: { setVapidDetails: () => {}, sendNotification: (...a) => send(...a) } }));
const apnsSent = [];
vi.mock('./_apns.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, apnsConfigured: () => true, getProviderToken: () => 'jwt', openSession: () => ({ close() {} }),
    sendOne: (s, jwt, token, aps, tag) => { apnsSent.push({ token, aps, tag }); return Promise.resolve({ status: 200 }); } };
});
vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true })));

const { default: sender } = await import('./send-notifications.js');
const { default: web } = await import('./save-subscription.js');
const { default: ios } = await import('./save-ios-subscription.js');
const store = await import('./_store.js');
const { sanitizeTimer, sanitizeSpot } = await import('./_spot.js');
const { dueAlert, timerDue, timerCopy, timerDur, TIMER_LEAD, TIMER_EXACT_LEAD } = await import('../lib/notify-core.js');
const { bookTimer, SENDER_URL } = await import('./_timer.js');
const { parkedLimitLine } = await import('./_park.js');

const res = () => ({ code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const call = async (h, method, body, ip = '1.2.3.4') => { const r = res(); await h({ method, body, headers: { 'x-forwarded-for': ip } }, r); return r; };
const runSender = async () => { const r = res(); await sender({ method: 'GET', headers: { authorization: 'Bearer cron-s3cret' }, query: {} }, r); return r; };

const SUB = { endpoint: 'https://fcm.googleapis.com/fcm/send/xyz', keys: { p256dh: 'p'.repeat(20), auth: 'auth-secret' } };
const TOKEN = 'ab'.repeat(32);
const NOW = Date.parse('2026-12-01T21:40:00Z');                 // Tue 1:40 PM in San Francisco
const END = '2026-12-01T23:40:00.000Z';                         // 3:40 PM
const SIDE = { cnn: '6577101', sideKey: 'East', corridor: 'Guerrero St', limits: '15th St - 16th St', blockside: 'East' };
const TIMER = { kind: 'timer', endsISO: END, mins: 120, ...SIDE };
const RULE = { weekday: 'Wed', fromhour: '8', tohour: '10', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
const sweepSpot = (cnn) => ({ corridor: 'Haight St', nextSweepISO: '2026-12-02T16:00:00.000Z', leadMinutes: 30, multi: 1, rule: RULE, cnn, sideKey: 'North', blockside: 'North' });
const webT = () => (mem['curb:subs'] && mem['curb:subs'][SUB.endpoint + '#t'] ? JSON.parse(mem['curb:subs'][SUB.endpoint + '#t']) : null);
const iosT = () => (mem['curb:apns'] && mem['curb:apns'][TOKEN + '#t'] ? JSON.parse(mem['curb:apns'][TOKEN + '#t']) : null);

beforeEach(() => {
  for (const o of [mem, kv]) for (const k of Object.keys(o)) delete o[k];
  send.mockClear(); apnsSent.length = 0;
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW);
});
afterEach(() => { vi.useRealTimers(); delete process.env.QSTASH_TOKEN; });

describe('sanitizeTimer', () => {
  it('keeps the end, what was picked and the side, nothing else', () => {
    expect(sanitizeTimer({ ...TIMER, exactISO: '2026-12-01T23:30:00Z', junk: 1, leadMinutes: 1 }, NOW))
      .toEqual({ kind: 'timer', endsISO: END, mins: 120, ...SIDE });
    expect(sanitizeTimer({ ...TIMER, mins: undefined, paid: true }, NOW).paid).toBe(1);
  });
  it('refuses an end in the past, more than a day out, a missing side, or an unknown city', () => {
    expect(sanitizeTimer({ ...TIMER, endsISO: '2026-12-01T21:00:00Z' }, NOW)).toBe(null);
    expect(sanitizeTimer({ ...TIMER, endsISO: '2026-12-03T21:00:00Z' }, NOW)).toBe(null);
    expect(sanitizeTimer({ kind: 'timer', endsISO: END }, NOW)).toBe(null);
    expect(sanitizeTimer({ ...TIMER, city: 'atlantis' }, NOW)).toBe(null);
  });
  it('sanitizeSpot never takes a timer, so it can never land in a sweep watch slot', () => {
    expect(sanitizeSpot({ ...TIMER, nextSweepISO: END })).toBe(null);
  });
});

describe('the timer push (lib/notify-core.js)', () => {
  const at = (minBefore) => Date.parse(END) - minBefore * 60000;
  it(`is due from ${TIMER_LEAD} minutes before the end until 2 minutes before, once per end`, () => {
    expect(TIMER_LEAD).toBe(13);
    expect(timerDue(TIMER, {}, at(13.5))).toBe(null);
    expect(timerDue(TIMER, {}, at(13))).toMatchObject({ key: 'timer', tag: 'curb-timer', urgent: true, mark: END, expiresAt: Date.parse(END) });
    expect(timerDue(TIMER, {}, at(5))).not.toBe(null);
    expect(timerDue(TIMER, {}, at(1.9))).toBe(null);
    expect(timerDue(TIMER, { timer: END }, at(8))).toBe(null);                          // already sent for this end
    expect(timerDue(TIMER, { timer: '2026-12-01T23:10:00.000Z' }, at(8))).not.toBe(null); // an Extend is a new end
  });
  it('every tick pattern lands: with ticks 7 or 8 minutes apart, one falls 13 to 5 minutes before', () => {
    for (let off = 0; off < 8; off += 0.5) {
      const ticks = Array.from({ length: 6 }, (_, i) => at(20) + off * 60000 + i * 7.5 * 60000);
      const first = ticks.find((t) => timerDue(TIMER, {}, t));
      expect(first, `offset ${off}`).toBeDefined();
      expect((Date.parse(END) - first) / 60000).toBeGreaterThanOrEqual(5);
    }
  });
  it('a booked exact moment (QStash) holds it until then, and the cron stays the fallback after', () => {
    const t = { ...TIMER, exactISO: new Date(at(TIMER_EXACT_LEAD)).toISOString() };
    expect(timerDue(t, {}, at(12))).toBe(null);
    expect(timerDue(t, {}, at(10))).not.toBe(null);
    expect(timerDue(t, {}, at(4))).not.toBe(null);
  });
  it('dueAlert words it as the timer, never a sweep: no eve, morning or tonight, no "I moved my car"', () => {
    const due = dueAlert({ ...TIMER, eveningISO: '2026-12-01T04:00:00Z', level: 'intense' }, {}, at(10));
    expect(due).toEqual({ key: 'timer', tag: 'curb-timer', title: "⏱ Time's almost up", body: 'Your 2 hours on Guerrero St end at 3:40 PM.',
      expiresAt: Date.parse(END), urgent: true, mark: END });
    expect(dueAlert(TIMER, {}, at(200))).toBe(null);   // hours out: nothing, not an 8 PM "Sweep day tomorrow"
  });
  it('words the length picked, or the person\'s own time for "Paid until"', () => {
    expect(timerCopy({ ...TIMER, mins: 60 }).body).toBe('Your 1 hour on Guerrero St ends at 3:40 PM.');
    expect(timerCopy({ ...TIMER, mins: 150 }).body).toBe('Your 2.5 hours on Guerrero St end at 3:40 PM.');
    expect(timerCopy({ ...TIMER, mins: 30 }).body).toBe('Your 30 minutes on Guerrero St end at 3:40 PM.');
    expect(timerCopy({ ...TIMER, mins: undefined, paid: 1 }).body).toBe('Your time on Guerrero St ends at 3:40 PM.');
    expect(timerDur(45)).toEqual({ text: '45 minutes', one: false });
    for (const m of [30, 60, 90, 120, 240, 270]) expect(timerCopy({ ...TIMER, mins: m }).body).not.toMatch(/[–—]/);
  });
});

describe('the timer in the store', () => {
  it('lives in its own slot, <device>#t, outside the 5 watches; the 5 limit is untouched', async () => {
    for (let i = 0; i < 5; i++) expect((await call(web, 'POST', { subscription: SUB, spot: sweepSpot(String(100 + i)) })).code).toBe(200);
    expect((await call(web, 'POST', { subscription: SUB, spot: sweepSpot('999') })).code).toBe(409);   // full, as before
    const out = await call(web, 'POST', { subscription: SUB, spot: TIMER });
    expect(out.code).toBe(200);
    expect(webT().spot).toEqual({ kind: 'timer', endsISO: END, mins: 120, ...SIDE });
    expect(webT().subscription.endpoint).toBe(SUB.endpoint);
    for (let n = 0; n < 5; n++) expect(JSON.parse(mem['curb:subs'][n ? `${SUB.endpoint}#${n}` : SUB.endpoint]).spot.kind).toBeUndefined();
    expect((await call(web, 'POST', { subscription: SUB, spot: sweepSpot('999') })).code).toBe(409);   // still full: the timer took nothing
    expect(store.splitField(SUB.endpoint + '#t')).toEqual({ base: SUB.endpoint, slot: 't' });
  });
  it('Extend is a save with the later end, keeping the de-dupe; Stop removes it (web proven by keys.auth)', async () => {
    await call(web, 'POST', { subscription: SUB, spot: TIMER });
    await store.markNotified(SUB.endpoint + '#t', END, 'timer');
    const later = '2026-12-02T00:10:00.000Z';
    expect((await call(web, 'POST', { subscription: SUB, spot: { ...TIMER, endsISO: later, mins: 150 } })).code).toBe(200);
    expect(webT().spot.endsISO).toBe(later);
    expect(webT().notified).toEqual({ timer: END });   // names the old end, so the new one still gets its push
    const bad = await call(web, 'POST', { subscription: { ...SUB, keys: { ...SUB.keys, auth: 'guess' } }, spot: { kind: 'timer', stop: true } });
    expect(bad.code).toBe(403);
    expect(webT()).toBeTruthy();
    expect((await call(web, 'POST', { subscription: SUB, spot: { kind: 'timer', stop: true } })).body).toEqual({ ok: true, stopped: true });
    expect(webT()).toBe(null);
    expect((await call(web, 'POST', { subscription: SUB, spot: { kind: 'timer', stop: true } })).body).toEqual({ ok: true, stopped: false });
  });
  it('iPhone: start, extend and stop ride the spot through save-ios-subscription, like every 1.0.8 save', async () => {
    expect((await call(ios, 'POST', { token: TOKEN, spot: TIMER })).code).toBe(200);
    expect(iosT().spot.endsISO).toBe(END);
    expect(iosT().token).toBeUndefined();   // the field names the device, like watch n
    expect(mem['curb:apns'][TOKEN]).toBeUndefined();   // no sweep watch made
    expect((await call(ios, 'POST', { token: TOKEN, spot: { kind: 'timer', stop: true } })).code).toBe(200);
    expect(iosT()).toBe(null);
    expect((await call(ios, 'POST', { token: TOKEN, spot: { ...TIMER, endsISO: '2026-12-01T20:00:00Z' } })).code).toBe(400);
  });
  it('a dead device goes with its timer (deleteSub / deleteIosSub)', async () => {
    await call(web, 'POST', { subscription: SUB, spot: TIMER });
    await call(ios, 'POST', { token: TOKEN, spot: TIMER });
    await store.deleteSub(SUB.endpoint); await store.deleteIosSub(TOKEN);
    expect(webT()).toBe(null); expect(iosT()).toBe(null);
  });
  it('freeTimer deletes only what the run saw: an Extend landing meanwhile keeps it', async () => {
    await call(web, 'POST', { subscription: SUB, spot: TIMER });
    const seen = webT().spot;
    await call(web, 'POST', { subscription: SUB, spot: { ...TIMER, endsISO: '2026-12-02T00:10:00.000Z' } });
    expect(await store.freeTimer(SUB.endpoint + '#t', seen)).toBe(false);
    expect(webT()).toBeTruthy();
    expect(await store.freeTimer(SUB.endpoint + '#t', webT().spot)).toBe(true);
    expect(webT()).toBe(null);
  });
  it('Turn off all (an off naming no side) stops the timer too; a curb\'s own Turn off leaves it (owner, 2026-12-01)', async () => {
    const side = { cnn: '101', sideKey: 'North', corridor: 'Haight St', limits: '', blockside: 'North' };
    for (const cnn of ['101', '102']) await call(web, 'POST', { subscription: SUB, spot: sweepSpot(cnn) });
    await call(web, 'POST', { subscription: SUB, spot: TIMER });
    expect((await call(web, 'DELETE', { subscription: SUB, spot: side })).code).toBe(200);
    expect(webT()).toBeTruthy();
    expect((await call(web, 'DELETE', { subscription: { ...SUB, keys: { ...SUB.keys, auth: 'guess' } } })).code).toBe(403);
    expect(webT()).toBeTruthy();
    expect((await call(web, 'DELETE', { subscription: SUB })).code).toBe(200);
    expect(webT()).toBe(null);
    expect(JSON.parse(mem['curb:subs'][SUB.endpoint]).spot).toBe(null);   // the watches are off, kept for their de-dupe
    // a timer with no watch beside it: proven against the timer's own record
    await call(web, 'POST', { subscription: SUB, spot: TIMER });
    for (const f of Object.keys(mem['curb:subs'])) if (!f.endsWith('#t')) delete mem['curb:subs'][f];
    expect((await call(web, 'DELETE', { subscription: { ...SUB, keys: { ...SUB.keys, auth: 'guess' } } })).code).toBe(403);
    expect((await call(web, 'DELETE', { subscription: SUB })).code).toBe(200);
    expect(webT()).toBe(null);
    expect((await call(web, 'DELETE', { subscription: SUB })).code).toBe(404);
    // iPhone: { off: true } with no side, and DELETE { token }; one side's off leaves it
    await call(ios, 'POST', { token: TOKEN, spot: sweepSpot('101') });
    await call(ios, 'POST', { token: TOKEN, spot: TIMER });
    await call(ios, 'POST', { token: TOKEN, spot: { off: true, ...side } });
    expect(iosT()).toBeTruthy();
    expect((await call(ios, 'POST', { token: TOKEN, spot: { off: true } })).code).toBe(200);
    expect(iosT()).toBe(null);
    await call(ios, 'POST', { token: TOKEN, spot: TIMER });
    expect((await call(ios, 'DELETE', { token: TOKEN })).code).toBe(200);
    expect(iosT()).toBe(null);
  });
  it('"I moved my car" never touches the timer', async () => {
    await call(web, 'POST', { subscription: SUB, spot: TIMER });
    const r = await store.muteSub(SUB.endpoint, SUB.keys.auth, SIDE, END);
    expect(r.state).toBe('not-found');
    expect(webT().notified).toEqual({});
  });
});

describe('the sender', () => {
  it('sends the timer once, 13 minutes out, with its own tag and link and no sweep button, then frees it after the end', async () => {
    await call(web, 'POST', { subscription: SUB, spot: TIMER });
    await call(ios, 'POST', { token: TOKEN, spot: TIMER });
    vi.setSystemTime(Date.parse(END) - 20 * 60000);
    await runSender();
    expect(send).not.toHaveBeenCalled(); expect(apnsSent).toHaveLength(0);
    vi.setSystemTime(Date.parse(END) - 12 * 60000);
    const out = await runSender();
    expect(out.body.web.sent).toBe(1);
    const p = JSON.parse(send.mock.calls[0][1]);
    expect(p).toEqual({ title: "⏱ Time's almost up", body: 'Your 2 hours on Guerrero St end at 3:40 PM.', url: '/?b=6577101&side=East', tag: 'curb-timer', requireInteraction: true });
    expect(send.mock.calls[0][2]).toMatchObject({ urgency: 'high' });
    expect(apnsSent).toHaveLength(1);
    expect(apnsSent[0].tag).toBe('curb-timer');
    expect(apnsSent[0].aps.aps['interruption-level']).toBe('time-sensitive');
    expect(apnsSent[0].aps.aps.category).toBeUndefined();
    expect(webT().notified).toEqual({ timer: END });
    vi.setSystemTime(Date.parse(END) - 5 * 60000);
    await runSender();
    expect(send).toHaveBeenCalledTimes(1);   // not again
    vi.setSystemTime(Date.parse(END) + 60000);
    const after = await runSender();
    expect(after.body.web.freed).toBe(1); expect(after.body.ios.freed).toBe(1);
    expect(webT()).toBe(null); expect(iosT()).toBe(null);
  });
  it('a sweep watch next to it keeps its own cadence and slot', async () => {
    await call(web, 'POST', { subscription: SUB, spot: sweepSpot('123') });
    await call(web, 'POST', { subscription: SUB, spot: TIMER });
    vi.setSystemTime(Date.parse(END) - 10 * 60000);
    await runSender();
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(send.mock.calls[0][1]).tag).toBe('curb-timer');
    expect(JSON.parse(mem['curb:subs'][SUB.endpoint]).notified).toEqual({});
  });
});

describe('exact timing through QStash (off by default)', () => {
  it('books nothing without QSTASH_TOKEN', async () => {
    const publish = vi.fn();
    expect(await bookTimer(TIMER, 'dev', { now: NOW, publish })).toBe(null);
    expect(publish).not.toHaveBeenCalled();
    await call(web, 'POST', { subscription: SUB, spot: TIMER });
    expect(webT().spot.exactISO).toBeUndefined();
  });
  it('with the token, books one empty message to the sender 10 minutes before the end, once per device a while', async () => {
    process.env.QSTASH_TOKEN = 'qs';
    const publish = vi.fn(async () => ({ messageId: 'm1' }));
    const iso = await bookTimer(TIMER, 'dev', { now: NOW, publish });
    expect(iso).toBe('2026-12-01T23:30:00.000Z');
    expect(publish).toHaveBeenCalledWith({ url: SENDER_URL, notBefore: Date.parse(iso) / 1000, deduplicationId: expect.stringMatching(/^curb-timer-[0-9a-f]{32}$/) });
    expect(publish.mock.calls[0][0].body).toBeUndefined();
    expect(await bookTimer(TIMER, 'dev', { now: NOW, publish })).toBe(null);   // throttled: the cron covers it
    expect(await bookTimer({ ...TIMER, endsISO: new Date(NOW + 10.5 * 60000).toISOString() }, 'other', { now: NOW, publish })).toBe(null);   // too close
    expect(await bookTimer(TIMER, 'third', { now: NOW, publish: async () => { throw new Error('quota'); } })).toBe(null);
  });
  it('targets the URL the sender verifies QStash signatures against', () => {
    expect(readFileSync(new URL('./send-notifications.js', import.meta.url), 'utf8')).toContain(`const SELF_URL = '${SENDER_URL}';`);
  });
});

describe('the iPhone Parked answer (api/parked-ios.js)', () => {
  // 2 hr, except Area S (Guerrero St in data/curb-limits.json; its hours stay in the data and are never said)
  const LIM = { k: 't', w: [[30, 600, 1260, 120], [32, 480, 1260, 120]], p: 'S' }, METER = { k: 'm', w: [[62, 540, 1080, 350, 240]] };
  const OPEN = { k: 't', w: [[62, 480, 1080, 120]] };   // 2 hr, no permit area
  const D = { r: [LIM, METER, OPEN], b: { 1: { L: [[0, 90]], R: [[0, 100]] }, 2: { L: [[0, 90]], R: [[1, 80, 6, 0]] }, 3: { R: [[1, 80, 6, 0]] },
    4: { L: [[0, 90]], R: [[2, 100]] } } };
  it('adds the limit and permit areas, never the hours, "here" only when both sides share them, never a timer', () => {
    expect(parkedLimitLine('1', D)).toBe('2 hr limit here, except Area S. Open CURB to start a timer.');
    expect(parkedLimitLine('2', D)).toBe('2 hr limit on one side of this block, except Area S. Open CURB to start a timer.');
    expect(parkedLimitLine('4', D)).toBe('2 hr limit on one side of this block, except Area S. Open CURB to start a timer.');
    expect(parkedLimitLine('3', D)).toBe('');      // meters only: their apps remind
    expect(parkedLimitLine('nope', D)).toBe('');
    expect(parkedLimitLine('6577101')).toBe('2 hr limit on one side of this block, except Area S. Open CURB to start a timer.');   // Guerrero, the real file
  });
});
