// "I moved my car" on the page (index.html: MOVED … movedBanner; owner pick 2026-12-01, Option 1): a sweep push opens the
// map on its side with the sweep (&sw=), and the banner there offers what the push's button does where it shows none. Run
// in a VM with the real time core and a fake browser: when the banner shows, what a tap sends (the web's subscription, the
// iPhone app's bridge, the app's car), the words it answers with (the server's, lib/notify-core.js movedCopy), Undo, and
// the saved side's movedFor that the Sweep alerts panel reads.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { movedCopy } from './lib/notify-core.js';

const HTML = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const CORE = readFileSync(new URL('./lib/sweep-core.js', import.meta.url), 'utf8');
const slice = (from, to) => {
  const a = HTML.indexOf(from), b = HTML.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`index.html no longer contains ${JSON.stringify(from)}`);
  return HTML.slice(a, b + to.length);
};
const BANNER = slice('const MOVED=', "paintMoved(); track('moved_banner');\n})();");
const HELPERS = [slice('const alertId=', ';\n'), slice('const sideOf=', '});'), slice('function pingDay(t){', '\n}'), slice('function pingTime(t)', "' PM');}"), slice('function pingLine(spot,level,moved){', '\n}')].join('\n');

// Kansas St, West side: swept Tuesdays 9 to 11 AM. The push is for Tue Dec 8 2026, 9 AM PST (17:00Z).
const RULE = { weekday: 'Tue', fromhour: '9', tohour: '11', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
const SWEEP = '2026-12-08T17:00:00.000Z', SW = Date.parse(SWEEP) / 1000;
const ALERT = { cnn: '7735000', sideKey: 'West', corridor: 'Kansas St', limits: '', blockside: 'West', level: 'normal', voice: 'cheeky', armedAt: 0, v: 2 };
const EVE = Date.parse('2026-12-08T04:05:00Z');   // Mon 8:05 PM: the night-before push just landed

function page({ search = `?b=7735000&side=West&sw=${SW}`, alerts = [ALERT], app = null, car = null, answer = { status: 200, body: { ok: true, state: 'muted' } }, lang = '' } = {}) {
  const store = { curbAlert: JSON.stringify(Object.fromEntries(alerts.map((a) => [`${a.cnn}|${a.sideKey}`, a]))) };
  const els = Object.fromEntries(['movedBar', 'mbText', 'mbGo', 'mbX'].map((id) => [id, { id, hidden: true, textContent: '', onclick: null,
    classList: { set: new Set(), toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); }, contains(c) { return this.set.has(c); } } }]));
  const did = { posts: [], native: [], cleared: 0, tracked: [], reports: [] };
  const g = {
    Date, console, URLSearchParams, JSON, Promise, setTimeout,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    document: { getElementById: (id) => els[id], ...(lang ? { documentElement: { lang } } : {}) },   // <html lang>: lib/i18n-fr.js sets 'fr'
    CITY: 'sf', AP: { park: null },
    savedAlerts: () => JSON.parse(store.curbAlert || '{}'),
    liveAlerts: () => Object.values(JSON.parse(store.curbAlert || '{}')),
    getAlertLevel: () => 'normal',
    alertSides: async (list) => ({ [vm.runInContext('alertId', g)(list[0])]: { spot: { rules: [RULE], rule: RULE } } }),
    renderAlertsPanel() {}, track: (n) => did.tracked.push(n), curbReport: (k, v) => did.reports.push(k + ' ' + v),
    pushSupported: () => true, webQueue: (fn) => Promise.resolve().then(fn),
    navigator: { serviceWorker: { ready: Promise.resolve({ pushManager: { getSubscription: async () => ({ toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: { auth: 'a' } }) }) } }) } },
    fetch: async (url, init) => {
      const body = JSON.parse(init.body); did.posts.push({ url, body });
      const a = body.spot.undo && answer.status === 200 ? { status: 200, body: { ok: true, state: 'unmuted' } } : answer;   // the server echoes an Undo
      return { ok: a.status === 200, status: a.status, json: async () => a.body };
    },
    nativeDenied: (m) => /^denied/.test(m),
    ownCar() {}, apCar: () => (g.AP.park && g.AP.park.car ? { cnn: g.AP.park.car.cnn, sideKey: g.AP.park.car.blockside, corridor: g.AP.park.car.corridor, limits: '', blockside: g.AP.park.car.blockside } : null),
    parkStatus: async () => (car ? { car: { ...car } } : {}),
  };
  g.window = g;
  if (app) {
    g.__curbNativePush = true;
    g.nativePush = async (spot) => { did.native.push(spot); return app(spot); };
    if (car !== null) g.__curbAutoPark = { clear: async () => { did.cleared++; } };
  }
  vm.createContext(g);
  vm.runInContext(CORE, g);
  g.QS = new URLSearchParams(search);
  vm.runInContext(HELPERS + '\n' + BANNER, g);
  const settle = () => new Promise((r) => setTimeout(r, 0)).then(() => new Promise((r) => setTimeout(r, 0)));
  const tap = async () => { await els.mbGo.onclick(); };
  return { g, els, did, store: () => JSON.parse(store.curbAlert), settle, tap, shown: () => !els.movedBar.hidden };
}
const words = (st, o) => { const c = movedCopy(st, ALERT, o); return (c.title + '. ' + c.body).replace(/\. $/, '.'); };
const nbsp = (s) => s.replace(/ (\S+)$/, ' $1');

describe('"I moved my car" banner', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(EVE); });
  afterEach(() => vi.useRealTimers());

  it('shows on the side a sweep push opened, while that sweep is still ahead, for a side this device has on', async () => {
    const p = page();
    await p.settle();
    expect(p.shown()).toBe(true);
    expect(p.els.mbText.textContent).toBe('Moved your\u00a0car?');
    expect(p.els.mbGo.textContent).toBe('I moved my car');
    expect(p.els.mbGo.hidden).toBe(false);
    for (const search of [`?b=7735000&side=West`, `?b=7735000&side=East&sw=${SW}`, `?b=999&side=West&sw=${SW}`, `?b=7735000&side=West&sw=12x`, `?b=<x>&sw=${SW}`]) {
      const q = page({ search });
      await q.settle();
      expect(q.shown(), search).toBe(false);
    }
    const none = page({ alerts: [] }); await none.settle(); expect(none.shown()).toBe(false);
    // a side named by its blockside in another case matches too
    const lc = page({ search: `?b=7735000&side=west&sw=${SW}` }); await lc.settle(); expect(lc.shown()).toBe(true);
  });

  it('not once the sweep has ended, nor for an instant the side\'s rules don\'t have', async () => {
    vi.setSystemTime(Date.parse('2026-12-08T19:05:00Z'));   // 11:05 AM: the 9 to 11 sweep is over
    const p = page(); await p.settle(); expect(p.shown()).toBe(false);
    vi.setSystemTime(EVE);
    const q = page({ search: `?b=7735000&side=West&sw=${SW + 3600}` }); await q.settle(); expect(q.shown()).toBe(false);
  });

  it('web: a tap posts the mute with this browser\'s subscription, says what it stopped, offers Undo and remembers it', async () => {
    const p = page();
    await p.settle();
    await p.tap();
    expect(p.did.posts).toEqual([{ url: '/api/save-subscription', body: { subscription: { endpoint: 'https://fcm.googleapis.com/x', keys: { auth: 'a' } },
      spot: { cnn: '7735000', sideKey: 'West', corridor: 'Kansas St', limits: '', blockside: 'West', moved: true, sweep: SWEEP } } }]);
    const next = new Date('2026-12-15T17:00:00Z');
    expect(p.els.mbText.textContent).toBe(nbsp(words('muted', { left: 1, next })));
    expect(p.els.mbText.textContent).toBe('Got it. No more alerts for Kansas St (West) this sweep. Next sweep: Tue 12/15, 9 AM.');
    expect(p.els.mbGo.textContent).toBe('Undo');
    expect(p.store()['7735000|West'].movedFor).toBe(SWEEP);
    expect(p.did.tracked).toContain('push_moved');
    // Undo
    await p.tap();
    expect(p.did.posts[1].body.spot).toMatchObject({ moved: true, sweep: SWEEP, undo: true });
    expect(p.els.mbText.textContent).toBe(nbsp(words('unmuted')));
    expect(p.els.mbGo.textContent).toBe('I moved my car');
    expect(p.store()['7735000|West'].movedFor).toBeUndefined();
  });

  it('on a page showing French (lib/i18n-fr.js sets <html lang="fr">) the request says so, for the server\'s French words; an English page sends none', async () => {
    const p = page({ lang: 'fr' });
    await p.settle(); await p.tap();
    expect(p.did.posts[0].body.spot).toMatchObject({ moved: true, sweep: SWEEP, lang: 'fr' });
    const q = page({ lang: 'en' });
    await q.settle(); await q.tap();
    expect(q.did.posts[0].body.spot).not.toHaveProperty('lang');
  });

  it('at the last push of the sweep it claims nothing more: "You\'re set."', async () => {
    vi.setSystemTime(Date.parse('2026-12-08T16:35:00Z'));   // 8:35 AM: the 30 min push landed
    const p = page(); await p.settle(); await p.tap();
    expect(p.els.mbText.textContent).toBe(nbsp(words('muted', { left: 0, next: new Date('2026-12-15T17:00:00Z') })));
    expect(p.els.mbText.textContent).toBe("You're set. Next sweep: Tue 12/15, 9 AM.");
  });

  it('the server\'s other answers: over, not on any more, and a failure that keeps the button', async () => {
    const over = page({ answer: { status: 200, body: { ok: true, state: 'over' } } }); await over.settle(); await over.tap();
    expect(over.els.mbText.textContent).toBe(nbsp(words('over')));
    expect(over.els.mbGo.hidden).toBe(true);
    const gone = page({ answer: { status: 404, body: { error: 'no alerts on this side' } } }); await gone.settle(); await gone.tap();
    expect(gone.els.mbText.textContent).toBe("Alerts aren't on for this curb anymore.");
    const fail = page({ answer: { status: 500, body: {} } }); await fail.settle(); await fail.tap();
    expect(fail.els.mbText.textContent).toBe("Couldn't reach CURB. Try again.");
    expect(fail.els.mbGo.textContent).toBe('I moved my car');
    expect(fail.did.reports).toEqual(['push-moved-failed web']);
  });

  it('mv=1 (the push\'s button already did it): opens done, with Undo, and nothing is posted', async () => {
    const p = page({ search: `?b=7735000&side=West&sw=${SW}&mv=1` });
    await p.settle();
    expect(p.els.mbText.textContent).toMatch(/^Got it\. No more alerts for Kansas St \(West\) this sweep\./);
    expect(p.els.mbGo.textContent).toBe('Undo');
    expect(p.did.posts).toEqual([]);
    expect(p.store()['7735000|West'].movedFor).toBe(SWEEP);
  });

  it('the iPhone app (1.0.8): through the bridge, the side in the spot; a 404 from the save says alerts are off', async () => {
    const p = page({ app: () => ({ ok: true, message: 'saved' }) });
    await p.settle(); await p.tap();
    expect(p.did.native).toEqual([{ cnn: '7735000', sideKey: 'West', corridor: 'Kansas St', limits: '', blockside: 'West', moved: true, sweep: SWEEP }]);
    expect(p.els.mbText.textContent).toMatch(/^Got it\./);
    const q = page({ app: () => ({ ok: false, message: 'save-failed:404 no alerts on this side' }) });
    await q.settle(); await q.tap();
    expect(q.els.mbText.textContent).toBe("Alerts aren't on for this curb anymore.");
    const d = page({ app: () => ({ ok: false, message: 'denied-settings' }) });
    await d.settle(); await d.tap();
    expect(d.els.mbText.textContent).toBe('Turn notifications on for CURB in Settings, then try again.');
  });

  it('the app\'s car (Save Parking Spot): the banner clears it as Clear Parking Spot does, with no Undo', async () => {
    const car = { cnn: '7735000', blockside: 'West', corridor: 'Kansas St', covered: false };
    const p = page({ alerts: [], app: () => ({ ok: true }), car });
    await p.settle();
    expect(p.shown()).toBe(true);
    await p.tap();
    expect(p.did.cleared).toBe(1);
    expect(p.did.native).toEqual([]);   // Clear Parking Spot turns the car's watch off itself
    expect(p.els.mbText.textContent).toBe(nbsp(words('cleared')));
    expect(p.els.mbGo.hidden).toBe(true);
    // covered: the side's own watch alerted, so it is muted, and the saved spot there goes too
    const q = page({ app: () => ({ ok: true }), car: { ...car, covered: true } });
    await q.settle(); await q.tap(); await q.settle();
    expect(q.did.native).toHaveLength(1);
    expect(q.did.cleared).toBe(1);
    expect(q.els.mbGo.textContent).toBe('Undo');
  });

  it('the Sweep alerts panel\'s line knows about a mute made here', async () => {
    const p = page();
    const spot = { nextSweepISO: SWEEP, eveningISO: '2026-12-08T04:00:00.000Z' };
    expect(p.g.pingLine(spot, 'normal', SWEEP)).toBe('You moved your car: no more pings this sweep');
    expect(p.g.pingLine(spot, 'normal', '2026-12-01T17:00:00.000Z')).toMatch(/^Pings you /);   // last week's mute
    expect(p.g.pingLine(spot, 'normal')).toMatch(/^Pings you /);
  });
});
