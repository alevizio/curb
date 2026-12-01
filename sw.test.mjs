// sw.js run in a bare VM with an in-memory Cache Storage: which requests it answers from cache, what the
// install / activate steps keep, and the offline fallback to the app shell.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SW = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://curb.guide';

// Minimal Response / Cache Storage: enough for the handlers, keyed by pathname.
const res = (body, status = 200) => ({ body, status, ok: status >= 200 && status < 300, type: 'basic', clone() { return res(body, status); } });
const key = (r) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).pathname;
function worker({ online = true, net = (path) => res('net ' + path), stores = {} } = {}) {
  const handlers = {}, fetched = [];
  const cacheOf = (name) => (stores[name] ||= new Map());
  const caches = {
    open: async (name) => {
      const m = cacheOf(name);
      return {
        match: async (r) => m.get(key(r)),
        put: async (r, v) => { m.set(key(r), v); },
        addAll: async (list) => { for (const p of list) m.set(key(p), res('shell ' + key(p))); },
      };
    },
    keys: async () => Object.keys(stores),
    delete: async (name) => delete stores[name],
  };
  const g = {
    self: { addEventListener: (t, fn) => { handlers[t] = fn; }, skipWaiting() {}, clients: { claim: async () => {} } },
    caches, URL, location: { origin: ORIGIN }, Response: { error: () => ({ type: 'error', status: 0, ok: false }) },
    setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a),  // late-bound: fake timers apply
    fetch: async (r) => { fetched.push(key(r)); if (!online) throw new TypeError('Failed to fetch'); return net(key(r)); },
  };
  vm.createContext(g);
  vm.runInContext(SW, g);
  const lifecycle = async (type) => { let p; handlers[type]({ waitUntil: (x) => { p = x; } }); await p; };
  // Resolves to the response the worker answered with, or 'network' when it let the browser handle it.
  const request = async (path, method = 'GET', mode = 'navigate') => {
    let answered = null;
    handlers.fetch({ request: { url: new URL(path, ORIGIN).href, method, mode }, respondWith: (p) => { answered = p; }, waitUntil() {} });
    return answered ? await answered : 'network';
  };
  return { stores, fetched, lifecycle, request, set online(v) { online = v; } };
}

describe('sw.js', () => {
  it('leaves /b/ block pages to the network, so "Next sweeps" dates and retired-block 404s are never stale', async () => {
    const w = worker();
    await w.lifecycle('install');
    expect(await w.request('/b/8753101')).toBe('network');
    expect(await w.request('/b/8753101')).toBe('network');
    expect([...Object.values(w.stores)].some((m) => [...m.keys()].some((k) => k.startsWith('/b/')))).toBe(false);
  });

  it('still leaves API, map tiles and non-GETs to the network', async () => {
    const w = worker();
    for (const p of ['/api/config', '/basemap/parchment/15/1/2.png']) expect(await w.request(p)).toBe('network');
    expect(await w.request('/', 'POST')).toBe('network');
  });

  it('activate purges older caches, and with them the /b/ and /n/ pages v3 cached', async () => {
    const stores = { 'curb-v3': new Map([['/b/123', res('Sep 1 page')], ['/n/presidio', res('retired hood')], ['/', res('old shell')]]) };
    const w = worker({ stores });
    await w.lifecycle('install');
    await w.lifecycle('activate');
    expect(Object.keys(stores)).toHaveLength(1);
    expect(Object.keys(stores)[0]).not.toBe('curb-v3');
    expect([...Object.values(stores)[0].keys()]).toEqual(['/', '/index.html', '/manifest.json', '/lib/sweep-core.js', '/icons/icon-192.png', '/icons/icon-512.png']);
  });

  it('pages are network first: the first load after a deploy is the new build, the cached shell when offline', async () => {
    const w = worker();
    await w.lifecycle('install');
    expect((await w.request('/')).body).toBe('net /');           // not the 'shell /' cached at install
    w.online = false;
    expect((await w.request('/')).body).toBe('net /');           // offline: the copy the last visit cached
    expect((await w.request('/n/mission')).body).toBe('net /');  // never cached → the shell
    expect((await w.request('/?b=870000')).body).toBe('net /');  // a deep link offline still opens the app
  });

  it('/holidays is a page like the others: the network answers while online, the cached copy only offline', async () => {
    const w = worker({ stores: { 'curb-v5': new Map([['/holidays', res('last year\'s list')]]) } });
    expect((await w.request('/holidays')).body).toBe('net /holidays');
    w.online = false;
    expect((await w.request('/holidays')).body).toBe('net /holidays');  // the copy the online visit refreshed
  });

  it('data files are network first too, so a monthly data refresh reaches returning visitors', async () => {
    const w = worker({ stores: { 'curb-v5': new Map([['/data/overview.json', res('old data')]]) } });
    expect((await w.request('/data/overview.json', 'GET', 'cors')).body).toBe('net /data/overview.json');
    w.online = false;
    expect((await w.request('/data/overview.json', 'GET', 'cors')).body).toBe('net /data/overview.json');
  });

  it('the site nav (site.js, site.css) is network first: a new nav shows on the first load after a deploy (2026-11-30)', async () => {
    const w = worker({ stores: { 'curb-v5': new Map([['/site.js', res('old nav')], ['/site.css', res('old styles')]]) } });
    expect((await w.request('/site.js', 'GET', 'no-cors')).body).toBe('net /site.js');
    expect((await w.request('/site.css', 'GET', 'no-cors')).body).toBe('net /site.css');
    w.online = false;
    expect((await w.request('/site.js', 'GET', 'no-cors')).body).toBe('net /site.js');   // offline: the copy just refreshed
  });

  it('a slow network falls back to the cached page after 3 s instead of hanging', async () => {
    vi.useFakeTimers();
    const w = worker({ net: () => new Promise(() => {}), stores: { 'curb-v5': new Map([['/', res('cached /')]]) } });
    const p = w.request('/');
    await vi.advanceTimersByTimeAsync(3000);
    expect((await p).body).toBe('cached /');
  });

  it('icons and scripts stay stale-while-revalidate: cached copy first, refreshed in the background', async () => {
    const w = worker();
    await w.lifecycle('install');
    expect((await w.request('/icons/icon-192.png', 'GET', 'no-cors')).body).toBe('shell /icons/icon-192.png');
    await new Promise((r) => setTimeout(r, 0)); // the background refresh lands
    expect((await w.request('/icons/icon-192.png', 'GET', 'no-cors')).body).toBe('net /icons/icon-192.png');
  });

  it('precaches the time core at the exact URL index.html loads, so one visit is enough to work offline', async () => {
    const tag = readFileSync(new URL('./index.html', import.meta.url), 'utf8').match(/<script src="(\/lib\/sweep-core\.js[^"]*)"><\/script>/)[1];
    const shell = SW.match(/const SHELL = \[([^\]]*)\]/)[1];
    expect(shell).toContain(`'${tag}'`);
  });

  it('a script or icon with no cached copy and no network fails cleanly, never the app shell HTML', async () => {
    const w = worker({ online: false });
    await w.lifecycle('install');
    const r = await w.request('/config.js', 'GET', 'no-cors');
    expect(r.type).toBe('error');
    expect(r.body).toBeUndefined();
    // a page load offline still gets the cached shell, and the precached time core with it
    expect((await w.request('/', 'GET', 'navigate')).body).toBe('shell /');
    expect((await w.request('/lib/sweep-core.js?v=8', 'GET', 'no-cors')).body).toBe('shell /lib/sweep-core.js');
  });

  it('a notification tap opens its deep link with the push_clicked marker, after a ?side= the link already has', async () => {
    const opened = [];
    const handlers = {};
    const g = {
      self: { addEventListener: (t, fn) => { handlers[t] = fn; }, skipWaiting() {}, clients: { claim: async () => {} } },
      clients: { matchAll: async () => [], openWindow: async (u) => { opened.push(u); } },
      caches: { open: async () => ({}) }, URL, location: { origin: ORIGIN },
    };
    vm.createContext(g);
    vm.runInContext(SW, g);
    for (const url of ['/b/8753101?side=North', '/b/8753101', undefined]) {
      let p;
      handlers.notificationclick({ notification: { close() {}, data: url === undefined ? {} : { url } }, waitUntil: (x) => { p = x; } });
      await p;
    }
    expect(opened).toEqual(['/b/8753101?side=North&p=1', '/b/8753101?p=1', '/?p=1']);
  });

  // "I moved my car" (api/send-notifications.js puts the button, the sweep and the side in every sweep push)
  const SWEEP = '2026-12-08T17:00:00.000Z';
  const SIDE = { cnn: '7735000', sideKey: 'West', corridor: 'Kansas St', limits: '', blockside: 'West' };
  const URL_ = '/?b=7735000&side=West&sw=1796749200';
  function pusher({ answer = { status: 200, body: { ok: true, state: 'muted', title: 'Got it', body: 'No more alerts for Kansas St (West) this sweep. Next sweep: Tue 12/8, 9 AM.' } }, shown = [] } = {}) {
    const handlers = {}, opened = [], posts = [], closed = [];
    const note = (title, opts) => ({ title, ...opts, close() { closed.push(opts.tag); } });
    const g = {
      self: { addEventListener: (t, fn) => { handlers[t] = fn; }, skipWaiting() {}, clients: { claim: async () => {} },
        registration: {
          showNotification: async (title, opts) => { shown.push(note(title, opts)); },
          getNotifications: async () => shown.slice(),
          pushManager: { getSubscription: async () => ({ toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } }) }) },
        } },
      clients: { matchAll: async () => [], openWindow: async (u) => { opened.push(u); } },
      caches: { open: async () => ({}) }, URL, location: { origin: ORIGIN },
      fetch: async (url, init) => {
        posts.push({ url, body: JSON.parse(init.body) });
        if (answer instanceof Error) throw answer;
        return { ok: answer.status === 200, status: answer.status, json: async () => answer.body };
      },
    };
    vm.createContext(g);
    vm.runInContext(SW, g);
    const fire = async (type, ev) => { let p; handlers[type]({ ...ev, waitUntil: (x) => { p = x; } }); await p; };
    return { g, shown, opened, posts, closed, fire };
  }
  const payload = (over = {}) => ({ data: { json: () => ({ title: '🧹 Sweep day tomorrow', body: 'Kansas St (West) gets cleaned at 9 AM.', url: URL_, tag: 'curb-sweep-eve',
    sweep: SWEEP, side: SIDE, actions: [{ action: 'moved', title: 'I moved my car' }], ...over }) } });

  it('a sweep push shows "I moved my car" and keeps its sweep and side; any other push shows no button', async () => {
    const w = pusher();
    await w.fire('push', payload());
    expect(w.shown[0].actions).toEqual([{ action: 'moved', title: 'I moved my car' }]);
    expect(w.shown[0].data).toEqual({ url: URL_, sweep: SWEEP, side: SIDE });
    await w.fire('push', payload({ sweep: undefined, side: undefined, tag: 'curb-winter' }));
    expect(w.shown[1].actions).toBeUndefined();
    expect(w.shown[1].data).toEqual({ url: URL_ });
  });

  it('the button mutes the sweep with this browser\'s own subscription, clears that sweep\'s pushes and says so quietly, with no window', async () => {
    const w = pusher();
    await w.fire('push', payload());
    await w.fire('push', payload({ tag: 'curb-sweep-morn' }));
    await w.fire('push', payload({ tag: 'curb-sweep-eve-1', side: { ...SIDE, sideKey: 'East', blockside: 'East' } }));   // the other side stays
    await w.fire('notificationclick', { action: 'moved', notification: w.shown[0] });
    expect(w.posts).toEqual([{ url: '/api/save-subscription', body: { subscription: { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } },
      spot: { ...SIDE, moved: true, sweep: SWEEP } } }]);
    expect(w.closed).toEqual(['curb-sweep-eve', 'curb-sweep-eve', 'curb-sweep-morn']);
    const done = w.shown[w.shown.length - 1];
    expect(done).toMatchObject({ title: 'Got it', body: 'No more alerts for Kansas St (West) this sweep. Next sweep: Tue 12/8, 9 AM.', tag: 'curb-sweep-eve',
      silent: true, renotify: false, data: { url: URL_ + '&mv=1' } });
    expect(done.actions).toBeUndefined();
    expect(w.opened).toEqual([]);
    // a tap on that note opens the map with the banner done (mv=1), offering Undo
    await w.fire('notificationclick', { action: '', notification: done });
    expect(w.opened).toEqual([URL_ + '&mv=1&p=1']);
  });

  it('when CURB can\'t be reached (or says no), the push\'s own link opens, whose banner offers the button again', async () => {
    for (const answer of [new TypeError('Failed to fetch'), { status: 500, body: { error: 'internal error' } }, { status: 404, body: { error: 'no alerts on this side' } }]) {
      const w = pusher({ answer });
      await w.fire('push', payload());
      await w.fire('notificationclick', { action: 'moved', notification: w.shown[0] });
      expect(w.opened).toEqual([URL_ + '&p=1']);
      expect(w.shown).toHaveLength(1);
    }
  });

  it('a plain tap on a sweep push opens its link as before', async () => {
    const w = pusher();
    await w.fire('push', payload());
    await w.fire('notificationclick', { action: '', notification: w.shown[0] });
    expect(w.opened).toEqual([URL_ + '&p=1']);
    expect(w.posts).toEqual([]);
  });
});
afterEach(() => { vi.useRealTimers(); });
