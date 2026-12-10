// Montréal snow loading (Info-Neige), the refresh's I/O (a helper, not a routed function). The night parking refresh's cron
// (api/winter-refresh.js, every 15 minutes, November to April) runs refreshSnow after the night bans: one call to the City's
// API for the sides changed since the last good read (a few calls at the first read of a season: 2,500 to 10,000 sides a
// page), merged into the sides kept in the store (api/_store.js curb:snow), its outcome recorded in curb:cron `snow`.
//
// The key: INFO_NEIGE_KEY (Vercel env; the City issues one a season, valid November 15 to April 15, renewed by request).
// Without it, or out of season, the refresh records `skipped` and calls nothing. The API allows one call a key every 5
// minutes (its specification) or 40 (its documentation): a run every 15 minutes stays under both.
//
// Fails safe: a call that fails (the City's gateway answers "Site en maintenance" with HTTP 403 for hours some days) keeps the
// last good sides and counts a failure in a row; the alert sender reads only the store, bounded, and pushes nothing from sides
// older than FRESH_MS (lib/notify-core.js snowPlan gets null). The data is the Ville de Montréal's (CC BY 4.0).
import '../lib/snow-core.js';
import { loadSnow, saveSnow, saveSnowRun, loadSnowRun } from './_store.js';

const S = globalThis.SNOW_CORE;
export const SNOW_CITY = 'montreal';
export const SNOW_URL = 'https://api.montreal.ca/api/public-works/operations/snow-removal/v1/street-planning';
export const USER_AGENT = 'CURB snow loading refresh (+https://curb.guide)';
const LIMIT = 10000, MAX_PAGES = 8, FETCH_MS = 15000;
const OVERLAP_MS = 2 * 60000;     // each call re-reads the last 2 minutes: a change written as the last call ran isn't lost
export const FRESH_MS = 2 * 3600000;  // the sender ignores sides older than this (a refresh that stopped)

function withTimeout(p, ms, what) {
  let t;
  return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(what + ' timed out')), ms); })]).finally(() => clearTimeout(t));
}
const localDate = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));

/** Inside the keys' season (Montréal dates November 15 to April 15)? */
export function inSnowSeason(now = Date.now()) {
  const md = localDate(now).slice(5);
  return md >= '11-15' || md <= '04-15';
}
/** The season's first moment, the first read's fromDate: November 15, midnight in Montréal (05:00 UTC). */
export function seasonStart(now = Date.now()) {
  const d = localDate(now), y = Number(d.slice(0, 4)) - (d.slice(5) < '07-01' ? 1 : 0);
  return `${y}-11-15T05:00:00Z`;
}
// the API's date: UTC, YYYY-MM-DDTHH:MI:SSZ (no milliseconds)
const apiDate = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Every side changed since `since`, page by page. → { ok: true, items } or { ok: false, error } (nothing partial). */
export async function fetchChanges({ since, key, fetchImpl = fetch }) {
  if (!Number.isFinite(Date.parse(since))) return { ok: false, error: `not a date to read from: ${String(since).slice(0, 40)}` };
  const items = [];
  for (let page = 0, offset = 0; ; page++, offset += LIMIT) {
    if (page >= MAX_PAGES) return { ok: false, error: `more than ${MAX_PAGES * LIMIT} changes in one read` };
    const u = new URL(SNOW_URL);
    u.searchParams.set('fromDate', apiDate(Date.parse(since) - OVERLAP_MS));
    u.searchParams.set('limit', String(LIMIT));
    u.searchParams.set('offset', String(offset));
    u.searchParams.set('apikey', key);
    let r, body;
    try {
      r = await fetchImpl(u, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(FETCH_MS) });
      if (r.status === 204) break;
      if (!r.ok) {
        const html = /html/.test((r.headers && r.headers.get && r.headers.get('content-type')) || '');
        return { ok: false, error: `HTTP ${r.status} from Info-Neige${html ? ' (an HTML page: the City\'s maintenance page)' : ''}` };
      }
      body = await r.json();
    } catch (e) { return { ok: false, error: 'Info-Neige: ' + String((e && e.message) || e).slice(0, 120) }; }
    const got = Array.isArray(body && body.items) ? body.items : null;
    if (!got) return { ok: false, error: 'Info-Neige: an answer without items' };
    items.push(...got);
    const total = body.paging && Number(body.paging.totalCount);
    if (got.length < LIMIT || (Number.isFinite(total) && offset + got.length >= total)) break;
  }
  return { ok: true, items };
}

/** One refresh: read the changes, merge them into the kept sides, keep them, record the run. Never throws. → the run's status:
 *  { at, ok, skipped?, error?, fails, lastOk?, sides?, changed? } */
export async function refreshSnow({ now = Date.now(), fetchImpl = fetch, key = process.env.INFO_NEIGE_KEY,
  load = loadSnow, save = saveSnow, saveRun = saveSnowRun, loadRun = loadSnowRun } = {}) {
  const at = new Date(now).toISOString();
  let was = {};
  try { was = (await loadRun()) || {}; } catch { /* a first run, or the store: the failure counts below */ }
  const keep = was.lastOk ? { lastOk: was.lastOk } : {};
  let status;
  if (!key) status = { at, ok: true, skipped: 'no INFO_NEIGE_KEY', fails: 0, ...keep };
  else if (!inSnowSeason(now)) status = { at, ok: true, skipped: 'off season', fails: 0, ...keep };
  else {
    try {
      const prev = (await load(SNOW_CITY)) || {};
      const since = prev.since || seasonStart(now);
      const r = await fetchChanges({ since, key, fetchImpl });
      if (!r.ok) throw new Error(r.error);
      const m = S.mergeItems(S.decodeGroups(prev.g), r.items, since);
      await save(SNOW_CITY, { at, since: m.since, g: S.encodeGroups(m.map) });
      status = { at, ok: true, fails: 0, lastOk: at, sides: m.map.size, changed: m.applied, ...(m.skipped ? { unread: m.skipped } : {}) };
    } catch (e) {
      status = { at, ok: false, error: String((e && e.message) || e).slice(0, 160), fails: (was.fails || 0) + 1, ...keep };
      console.error(`snow refresh: ${status.error} (${status.fails} in a row)`);
    }
  }
  try { await saveRun(status); } catch (e) { console.error('snow refresh: status not saved:', (e && e.message) || e); }
  return status;
}

// ---- the readers: the page (api/snow.js) and the alert sender ----
let SIDES = new Map(), SIDES_AT = 0;
/** For the sender, at the start of a run: the kept sides, bounded by `ms`; on any failure the last good ones stay. Never
 *  throws. → the number of sides, or 0. */
export async function freshenSnow({ ms = 1500, load = loadSnow } = {}) {
  try {
    const got = await withTimeout(load(SNOW_CITY), ms, 'store read');
    if (!got) return 0;
    SIDES = S.decodeGroups(got.g);
    SIDES_AT = Date.parse(got.at) || 0;
    return SIDES.size;
  } catch (e) {
    console.error('snow sides not read:', String((e && e.message) || e).slice(0, 160));
    return 0;
  }
}
/** One side's entry for an alert, or null when there is none or the sides are older than FRESH_MS. */
export function snowEntry(id, now = Date.now()) {
  if (!id || !SIDES_AT || now - SIDES_AT > FRESH_MS) return null;
  return SIDES.get(Number(id)) || null;
}
/** For the page: the kept sides as stored, or { fallback: true } when the store can't be read in `ms`. */
export async function snowForPage({ ms = 2000, load = loadSnow } = {}) {
  try {
    const got = await withTimeout(load(SNOW_CITY), ms, 'store read');
    return got ? { at: got.at, since: got.since, g: got.g || [] } : { fallback: true, g: [] };
  } catch { return { fallback: true, g: [] }; }
}
