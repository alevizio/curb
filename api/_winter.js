// The night parking refresh's I/O (a helper, not a routed function): for each per night city (city.json `winter.nightly`:
// Ottawa, Sherbrooke, Trois-Rivières), read the City's own source once (lib/winter-sources.js SOURCES), read it into nights,
// keep them in the store (api/_store.js, curb:winter), and record each city's outcome where the monitor sees it (curb:cron
// `winter`). Run by api/winter-refresh.js (Vercel Cron, every 15 minutes, November to April).
//
// Fails safe: an answer that can't be fetched or read keeps the last good nights (nothing is written for that city) and counts a
// failure in a row; nothing here can turn a ban off or invent one (lib/winter-sources.js). The alert sender only READS the store
// (freshenPlaces, bounded by a timeout, never throwing): this file's fetches are never on its path.
import { readFileSync } from 'node:fs';
import { CITIES } from '../lib/cities.js';
import { SOURCES, USER_AGENT, readSource, mergeNights, prune, shiftIso } from '../lib/winter-sources.js';
import { loadWinterNights, saveWinterNights, saveWinterRun, loadWinterRun, storeReady } from './_store.js';

const FETCH_MS = 8000;
// A promise that gives up after `ms` (its timer cleared either way, so nothing is left pending)
function withTimeout(p, ms, what) {
  let t;
  return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(what + ' timed out')), ms); })]).finally(() => clearTimeout(t));
}
const isoDay = (p) => `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.da).padStart(2, '0')}`;

/** The per night cities (lib/cities.js places whose winter rule is nightly). */
export const NIGHTLY = () => Object.values(CITIES).filter((c) => c.place && c.place.nightly).map((c) => c.id);

/** data/<id>/winter.json as deployed (vercel.json includeFiles), or null. */
export function fileState(id) {
  try { return JSON.parse(readFileSync(new URL(`../data/${id}/winter.json`, import.meta.url), 'utf8')); } catch { return null; }
}

/** Is the city's season on at `now`: its local date from the day before its first night through its last. */
export function inSeason(id, now = Date.now()) {
  const c = CITIES[id], W = c && c.place && c.place.winter;
  if (!W) return false;
  const today = isoDay(c.core.parts(new Date(now)));
  return today >= shiftIso(W.from, -1) && today <= W.to;
}

/** One city's refresh: fetch its source once, read it over `prev` (the nights kept before). → { ok: true, nights, unread? } or
 *  { ok: false, error } (prev stays as it is). */
export async function refreshCity(id, { prev = {}, now = Date.now(), fetchImpl = fetch } = {}) {
  const src = SOURCES[id], c = CITIES[id], place = c && c.place, W = place && place.winter;
  if (!src || !W || !W.nightly) return { ok: false, error: 'not a per night city' };
  let body;
  try {
    const r = await fetchImpl(src.url, { headers: { 'user-agent': USER_AGENT, accept: src.type === 'json' ? 'application/json' : 'text/html' }, signal: AbortSignal.timeout(FETCH_MS) });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status} from ${src.what}` };
    body = src.type === 'json' ? await r.json() : await r.text();
  } catch (e) { return { ok: false, error: `${src.what}: ${String((e && e.message) || e).slice(0, 120)}` }; }
  try {
    const windowAt = (iso, w) => place.ruleWindow({ fromhour: W.nightly.windows[w][0], tohour: W.nightly.windows[w][1] }, iso);
    const got = readSource(id, body, { prev, W, tz: c.tz, now, windowAt });
    const nights = prune(got.nights, isoDay(c.core.parts(new Date(now))));
    return { ok: true, nights, ...(got.unread && got.unread.length ? { unread: got.unread.slice(0, 5) } : {}) };
  } catch (e) { return { ok: false, error: String((e && e.message) || e).slice(0, 160) }; }
}

/** The refresh: every per night city in season, one after the other. Each good read is kept (curb:winter); each outcome is
 *  recorded (curb:cron `winter`) with its failures in a row. A store error on one city is that city's failure. */
export async function refreshAll({ now = Date.now(), fetchImpl = fetch } = {}) {
  if (!storeReady()) throw new Error('store not configured (set KV_REST_API_URL / KV_REST_API_TOKEN)');
  const ids = NIGHTLY(), kept = (await loadWinterNights(ids)) || {}, before = ((await loadWinterRun()) || {}).cities || {};
  const at = new Date(now).toISOString(), cities = {};
  for (const id of ids) {
    const was = before[id] || {};
    if (!inSeason(id, now)) { cities[id] = { at, ok: true, skipped: 'off season', fails: 0, ...(was.lastOk ? { lastOk: was.lastOk } : {}) }; continue; }
    const r = await refreshCity(id, { prev: (kept[id] && kept[id].nights) || {}, now, fetchImpl });
    if (r.ok) {
      try { await saveWinterNights(id, { nights: r.nights, at }); } catch (e) { r.ok = false; r.error = 'store: ' + String((e && e.message) || e).slice(0, 120); }
    }
    cities[id] = r.ok ? { at, ok: true, fails: 0, lastOk: at, nights: Object.keys(r.nights).length, ...(r.unread ? { unread: r.unread } : {}) }
      : { at, ok: false, error: r.error, fails: (was.fails || 0) + 1, ...(was.lastOk ? { lastOk: was.lastOk } : {}) };
    if (!r.ok) console.error(`winter refresh ${id}: ${r.error} (${cities[id].fails} in a row)`);
  }
  const status = { at, cities };
  try { await saveWinterRun(status); } catch (e) { console.error('winter refresh: status not saved:', (e && e.message) || e); }
  return status;
}

/** For the alert sender, at the start of a run: each per night city's place set from the store's nights over the deployed file
 *  (mergeNights). Bounded by `ms`; any failure leaves the places as they are (the file's, or the last good merge on a warm
 *  instance). Never throws. → the cities set, or 0. */
export async function freshenPlaces({ ms = 1500, load = loadWinterNights } = {}) {
  try {
    const ids = NIGHTLY();
    if (!ids.length) return 0;
    const store = await withTimeout(load(ids), ms, 'store read');
    if (!store) return 0;
    for (const id of ids) CITIES[id].place.setWinter(mergeNights(fileState(id), store[id] || null));
    return ids.length;
  } catch (e) {
    console.error('winter nights not read (the deployed file stands):', String((e && e.message) || e).slice(0, 160));
    return 0;
  }
}

/** For the page (api/winter.js): one city's nights, the store's over the file's; the file alone when the store can't be read. */
export async function stateFor(id, { ms = 2000, load = loadWinterNights } = {}) {
  let store = null, fallback = false;
  try {
    const got = await withTimeout(load([id]), ms, 'store read');
    store = (got && got[id]) || null;
    if (!got) fallback = true;
  } catch { fallback = true; }
  return { ...mergeNights(fileState(id), store), ...(fallback ? { fallback: true } : {}) };
}
