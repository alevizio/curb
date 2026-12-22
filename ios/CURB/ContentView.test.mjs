// Tests for the JavaScript bridge the iOS app injects into curb.guide (the WKUserScripts in ContentView.swift):
// the geolocation/permissions shim and the push bridge, run in a bare VM with a fake window.webkit.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { userScripts } from '../user-scripts.mjs';

const SWIFT = readFileSync(new URL('./ContentView.swift', import.meta.url), 'utf8');
const PLIST = readFileSync(new URL('./Info.plist', import.meta.url), 'utf8');
const JS = userScripts(SWIFT);

// A page-like global: window === globalThis, plus the native message handlers the scripts talk to.
function page({ curbLocOK = false } = {}) {
  const posted = { curbLocation: [], curbPush: [] };
  const store = curbLocOK ? { curbLocOK: '1' } : {};
  const g = {
    navigator: { permissions: { query: async (d) => ({ name: d.name, state: 'webview-own' }) } },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    webkit: { messageHandlers: {
      curbLocation: { postMessage: (m) => posted.curbLocation.push(m) },
      curbPush: { postMessage: (m) => posted.curbPush.push(m) },
    } },
    setTimeout, clearTimeout, console,
  };
  g.window = g;
  vm.createContext(g);
  return { g, posted, run: (src) => vm.runInContext(src, g) };
}

afterEach(() => { vi.useRealTimers(); });

describe('geolocation shim (nativeLocationScript)', () => {
  it('extracts the injected scripts from ContentView.swift', () => {
    expect(Object.keys(JS)).toEqual(expect.arrayContaining(['nativeLocationScript', 'appChromeScript', 'pushScript']));
  });

  it('answers permissions.query with the native status, not a stale curbLocOK grant', async () => {
    // curbLocOK=1 is left behind by any past success, including an Allow Once that has since lapsed.
    const { g, posted, run } = page({ curbLocOK: true });
    run(JS.nativeLocationScript);
    const q = g.navigator.permissions.query({ name: 'geolocation' });
    expect(posted.curbLocation).toEqual([{ type: 'status' }]);
    g.__curbNativeGeoStatus('prompt');
    expect((await q).state).toBe('prompt');
  });

  it('reports granted / denied when native says so', async () => {
    const { g, run } = page();
    run(JS.nativeLocationScript);
    for (const state of ['granted', 'denied']) {
      const q = g.navigator.permissions.query({ name: 'geolocation' });
      g.__curbNativeGeoStatus(state);
      expect((await q).state).toBe(state);
    }
  });

  it('falls back to the last known state if native never answers (launch auto-locate must not hang)', async () => {
    vi.useFakeTimers();
    const { g, run } = page({ curbLocOK: true });
    run(JS.nativeLocationScript);
    const q = g.navigator.permissions.query({ name: 'geolocation' });
    vi.advanceTimersByTime(1000);
    expect((await q).state).toBe('prompt');
  });

  it('leaves non-geolocation queries to the WebView', async () => {
    const { g, run } = page();
    run(JS.nativeLocationScript);
    expect((await g.navigator.permissions.query({ name: 'camera' })).state).toBe('webview-own');
  });

  it('forwards every option to native, including the silent launch flag', () => {
    const { g, posted, run } = page();
    run(JS.nativeLocationScript);
    const opts = { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000, curbSilent: true };
    g.navigator.geolocation.getCurrentPosition(() => {}, () => {}, opts);
    expect(posted.curbLocation).toEqual([{ id: '1', options: opts }]);
  });

  it('relays a fix with its accuracy and the reduced-accuracy flag', () => {
    const { g, run } = page();
    run(JS.nativeLocationScript);
    const ok = vi.fn();
    g.navigator.geolocation.getCurrentPosition(ok, () => {}, {});
    g.__curbNativeLocationResult('1', { ok: true, latitude: 37.76, longitude: -122.41, accuracy: 4800, reduced: true, timestamp: 1 });
    expect(ok).toHaveBeenCalledOnce();
    const p = ok.mock.calls[0][0];
    expect(p.coords).toMatchObject({ latitude: 37.76, longitude: -122.41, accuracy: 4800 });
    expect(p.curbReduced).toBe(true);
  });

  it('relays errors with their code and native message', () => {
    const { g, run } = page();
    run(JS.nativeLocationScript);
    const err = vi.fn();
    g.navigator.geolocation.getCurrentPosition(() => {}, err, {});
    g.__curbNativeLocationResult('1', { ok: false, code: 3, message: 'Location timed out.' });
    expect(err.mock.calls[0][0]).toMatchObject({ code: 3, message: 'Location timed out.', TIMEOUT: 3 });
  });

  it('a success / a denial update the fallback permission state', async () => {
    vi.useFakeTimers();
    const { g, run } = page();
    run(JS.nativeLocationScript);
    const state = async () => { const q = g.navigator.permissions.query({ name: 'geolocation' }); vi.advanceTimersByTime(1000); return (await q).state; };
    g.navigator.geolocation.getCurrentPosition(() => {}, () => {}, {});
    g.__curbNativeLocationResult('1', { ok: true, latitude: 1, longitude: 2, accuracy: 5 });
    expect(await state()).toBe('granted');
    g.navigator.geolocation.getCurrentPosition(() => {}, () => {}, {});
    g.__curbNativeLocationResult('2', { ok: false, code: 1, message: 'off' });
    expect(await state()).toBe('denied');
  });
});

describe('app chrome script', () => {
  it('no longer overrides the page\'s locate-failure copy', () => {
    // It used to swap window.locateFail for a blanket "allow CURB in Settings" toast on every failure.
    expect(JS.appChromeScript).not.toMatch(/locateFail/);
  });
});

describe('push bridge (pushScript)', () => {
  it('keeps the legacy boolean contract for __curbRequestPush', async () => {
    const { g, posted, run } = page();
    run(JS.pushScript);
    const spot = { corridor: 'Valencia St' };
    const a = g.__curbRequestPush(spot);
    expect(posted.curbPush).toEqual([{ spot }]);
    g.__curbNativePushResult({ ok: false, status: 429, message: 'slow down', reason: 'save-failed' });
    expect(await a).toBe(false);
    const b = g.__curbRequestPush(spot);
    g.__curbNativePushResult({ ok: true, status: 200, message: 'saved', reason: 'saved' });
    expect(await b).toBe(true);
  });

  it('__curbRequestPushDetail resolves {ok, status, message, reason} so a failed save is not a permission problem', async () => {
    const { g, run } = page();
    run(JS.pushScript);
    const r = g.__curbRequestPushDetail({ corridor: 'Valencia St' });
    g.__curbNativePushResult({ ok: false, status: 503, message: 'store not configured', reason: 'save-failed' });
    expect(await r).toEqual({ ok: false, status: 503, message: 'store not configured', reason: 'save-failed' });
  });

  it('never leaves the promise hanging on an empty native result', async () => {
    const { g, run } = page();
    run(JS.pushScript);
    const r = g.__curbRequestPushDetail(null);
    g.__curbNativePushResult();
    expect(await r).toMatchObject({ ok: false });
  });

  it('__curbOpenSettings (1.0.5) posts {settings:true} and leaves a pending save alone', async () => {
    const { g, posted, run } = page();
    run(JS.pushScript);
    const save = g.__curbRequestPushDetail({ corridor: 'Valencia St' });
    g.__curbOpenSettings();
    expect(posted.curbPush).toEqual([{ spot: { corridor: 'Valencia St' } }, { settings: true }]);
    g.__curbNativePushResult({ ok: true, status: 200, message: 'saved', reason: 'saved' });
    expect(await save).toMatchObject({ ok: true, reason: 'saved' });   // the save still gets its own answer
    // native handles it first, before any permission prompt or pending call, and opens CURB's notification settings
    expect(SWIFT).toMatch(/body\["settings"\] as\? Bool\) == true \{\s*if let url = URL\(string: UIApplication\.openNotificationSettingsURLString\)/);
    expect(SWIFT.indexOf('body["settings"]')).toBeLessThan(SWIFT.indexOf('body["test"]'));
  });
});

describe('auto-park bridge (autoParkScript, 1.0.6)', () => {
  const withAutoPark = () => {
    const p = page();
    p.posted.curbAutoPark = [];
    p.g.webkit.messageHandlers.curbAutoPark = { postMessage: (m) => p.posted.curbAutoPark.push(m) };
    p.run(JS.autoParkScript);
    return p;
  };

  it('is missing on a build without the handler, so the page shows no auto-park', () => {
    const { g, run } = page();
    run(JS.autoParkScript);
    expect(g.__curbAutoPark).toBeUndefined();
  });

  it('answers each call by its id, even out of order', async () => {
    const { g, posted } = withAutoPark();
    const status = g.__curbAutoPark.status(), prepare = g.__curbAutoPark.prepare();
    expect(posted.curbAutoPark).toEqual([{ op: 'status', id: '1' }, { op: 'prepare', id: '2' }]);
    g.__curbAutoParkResult('2', { notifications: 'authorized', location: 'whenInUse', token: true });
    g.__curbAutoParkResult('1', { notifications: 'notDetermined', location: 'notDetermined', token: false });
    expect(await prepare).toMatchObject({ token: true });
    expect(await status).toMatchObject({ token: false });
  });

  it('never leaves a call hanging on an empty answer, and opening Shortcuts waits for nothing', async () => {
    const { g, posted } = withAutoPark();
    const clear = g.__curbAutoPark.clear();
    g.__curbAutoParkResult('1');
    expect(await clear).toEqual({});
    expect(g.__curbAutoPark.openShortcuts()).toBeUndefined();
    expect(posted.curbAutoPark.at(-1)).toEqual({ op: 'shortcuts' });
  });

  it('hands the panel\'s Alert style to native, which keeps it for the car\'s next park', () => {
    const { g, posted } = withAutoPark();
    g.__curbAutoPark.status({ level: 'intense', voice: 'drill' });
    g.__curbAutoPark.prepare();
    expect(posted.curbAutoPark).toEqual([{ op: 'status', id: '1', level: 'intense', voice: 'drill' }, { op: 'prepare', id: '2' }]);
    expect(SWIFT).toMatch(/if let level = body\["level"\] as\? String, let voice = body\["voice"\] as\? String \{\s*CurbDevice\.saveStyle/);
  });

  it('native passes the id and the answer JSON-encoded, never spliced in raw', () => {
    expect(SWIFT).toMatch(/JSONSerialization\.data\(withJSONObject: \[id, result\]\)/);
    expect(SWIFT).toMatch(/__curbAutoParkResult\.apply\(null, \\\(args\)\)/);
  });
});

describe('entitlements', () => {
  it('Time Sensitive notifications (1.0.5): the server marks the act-now pushes time-sensitive', () => {
    const ent = readFileSync(new URL('./CURB.entitlements', import.meta.url), 'utf8');
    expect(ent).toMatch(/<key>com\.apple\.developer\.usernotifications\.time-sensitive<\/key>\s*<true\/>/);
    expect(ent).toMatch(/<key>aps-environment<\/key>/);
  });
});

describe('Info.plist', () => {
  it('declares the purpose string the temporary precise-location request names', () => {
    // A purpose key missing from NSLocationTemporaryUsageDescriptionDictionary means iOS silently never shows the sheet.
    const key = SWIFT.match(/precisePurposeKey = "(\w+)"/)[1];
    const dict = PLIST.match(/<key>NSLocationTemporaryUsageDescriptionDictionary<\/key>\s*<dict>([\s\S]*?)<\/dict>/)[1];
    expect(dict).toMatch(new RegExp(`<key>${key}</key>\\s*<string>[^<]{20,}</string>`));
  });

  it('declares every language a city page can show, so the App Store lists them (1.0.11)', () => {
    // An app with no .lproj folders gets the App Store's "Languages" line from CFBundleLocalizations (Apple DTS, developer
    // forum thread 836440); until 1.0.10 the store said English only. The pages already follow the phone's language without
    // it (iOS 27.2 simulator, 22 Dec 2026). Each lib/i18n-<lang>.js is a language a page can show (i18n-gb.js is British
    // English), so a new layer has to join the list.
    const list = PLIST.match(/<key>CFBundleLocalizations<\/key>\s*<array>([\s\S]*?)<\/array>/);
    expect(list).not.toBeNull();
    const declared = [...list[1].matchAll(/<string>([a-z]{2})<\/string>/g)].map((m) => m[1]);
    const layers = readdirSync(new URL('../../lib/', import.meta.url))
      .map((f) => f.match(/^i18n-([a-z]{2})\.js$/)?.[1]).filter((l) => l && l !== 'gb');
    expect(layers.length).toBeGreaterThan(8);
    expect(declared[0]).toBe('en');
    expect(new Set(declared)).toEqual(new Set(['en', ...layers]));
  });
});
