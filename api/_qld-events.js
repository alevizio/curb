// Queensland road event notices for Brisbane's and the Gold Coast's maps (a helper, not a routed function; api/qld-events.js
// serves it). TMR's QLDTraffic API v2 (https://api.qldtraffic.qld.gov.au/v2/events, the specification v1.10: a GeoJSON
// FeatureCollection, one Feature per road event, its geometry a GeometryCollection of LineStrings and Points), read with
// CURB's own key: QLDTRAFFIC_API_KEY (Vercel env, issued by TMR on 17 Dec 2026: 2,000 requests a second, 100,000 a day).
// The key is only ever in this request, never in the answer, a log line or the page.
//
// Kept: the events inside Brisbane's or the Gold Coast's bounds (city.json `bounds`) that are special events, closures (the
// event's impact, or one of its recurrences', is "Closures") or that mention parking; not one that has ended, starts more than
// 4 days out (the page shows 3), or a closure the feed marks Reopened. Each trimmed to what the page's line and its details
// need: its road geometry (lines, a point as a one point line; v2's area alert, the last geometry when area_alert is true, left
// out: it is an area, not the road), type, title (the event's description), advice, information, roads, start, end, days,
// times, last updated, a link, and whether its text says "parking restrictions". Parking restrictions are not in every notice, only where the event's text records them
// (TMR, 17 Dec 2026): the page says "parking restrictions" only where the text does.
//
// Read once per 10 minutes per warm instance (the answer is cached at the edge as long); a failed read serves the last good
// one for up to 6 hours (`stale: true`), else an empty answer (`fallback`). No key: an empty answer, nothing called. Never
// an error page: the map shows no line, which never says a street is clear.
// The data: QLDTraffic data © State of Queensland (Department of Transport and Main Roads), CC BY 4.0, commercial use too.

export const QLD_URL = 'https://api.qldtraffic.qld.gov.au/v2/events';
export const QLD_SITE = 'https://qldtraffic.qld.gov.au/';
export const QLD_LICENSE = 'https://creativecommons.org/licenses/by/4.0/';
export const QLD_CREDIT = 'QLDTraffic data © State of Queensland (Department of Transport and Main Roads), licensed under Creative Commons Attribution 4.0 International (CC BY 4.0)';
export const USER_AGENT = 'CURB event notices (+https://curb.guide)';
// the maps' bounds, [[south, west], [north, east]], as data/<id>/city.json has them (api/_qld-events.test.mjs checks)
export const QLD_CITIES = {
  brisbane: [[-27.6598, 152.807], [-27.2885, 153.1929]],
  'gold-coast': [[-28.1702, 153.3054], [-27.8536, 153.5497]],
};
export const TTL_MS = 10 * 60e3;
export const STALE_MS = 6 * 3600e3;
const AHEAD_MS = 4 * 864e5;
const FETCH_MS = 8000;
const MAX_EVENTS = 300;

const PARKING = /\bparking\b/i, RESTRICTIONS = /\bparking restrictions?\b/i;
// a text from the feed: control characters out, spaces collapsed, at most `max` characters; "N/A" and "-" are nothing
function clean(s, max = 600) {
  const t = String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || /^(n\/a|null|-)$/i.test(t)) return '';
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}
const iso = (s) => (typeof s === 'string' && Number.isFinite(Date.parse(s)) ? s : null);
// a link people can follow: http(s) only (never javascript:), as the URL parser writes it
function linkOf(u) {
  try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) && x.href.length <= 300 ? x.href : ''; } catch { return ''; }
}

// an event's recurrences, its impacts (its own, then its recurrences'), the closure among them, and its words in one string
const recurrencesOf = (p) => (Array.isArray(p.duration && p.duration.recurrences) ? p.duration.recurrences.filter(Boolean) : []);
const impactsOf = (p) => [p.impact, ...recurrencesOf(p).map((r) => r.impact)].filter(Boolean);
const closureOf = (p) => impactsOf(p).find((i) => i.impact_type === 'Closures');
const textOf = (p) => [p.description, p.advice, p.information, p.alert_message, ...recurrencesOf(p).map((r) => r.description)].join(' ');

/** Why an event is kept: 'event' (a special event), 'closure', 'parking' (its text mentions parking), or null. */
export function kindOf(p) {
  if (!p) return null;
  if (p.event_type === 'Special event') return 'event';
  if (closureOf(p)) return 'closure';
  return PARKING.test(textOf(p)) ? 'parking' : null;
}

/** The road geometry as lines of [lng, lat] (6 decimals): LineStrings, MultiLineStrings, a Point as a one point line. v2's area
 *  alert (the last geometry when area_alert is true) is left out. */
export function linesOf(geometry, areaAlert) {
  const all = !geometry ? [] : geometry.type === 'GeometryCollection' ? geometry.geometries || [] : [geometry];
  const road = areaAlert ? all.slice(0, -1) : all;
  const pt = (c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90;
  const r6 = (c) => [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6];
  const out = [];
  for (const g of road) {
    if (!g || !Array.isArray(g.coordinates)) continue;
    const lines = g.type === 'Point' ? [[g.coordinates]] : g.type === 'MultiPoint' ? g.coordinates.map((c) => [c])
      : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    for (const l of lines) { const ok = (Array.isArray(l) ? l : []).filter(pt).map(r6); if (ok.length) out.push(ok); }
  }
  return out;
}
const inside = (lines, [[s, w], [n, e]]) => lines.some((l) => l.some(([lo, la]) => la >= s && la <= n && lo >= w && lo <= e));

/** One feature, trimmed for the page, or null when it isn't kept (kind, ended, too far ahead, Reopened closure, no road). */
export function trim(f, now = Date.now()) {
  const p = f && f.properties, kind = kindOf(p);
  if (!kind) return null;
  const d = p.duration || {}, start = iso(d.start), end = iso(d.end);
  if (!start || (end && Date.parse(end) <= now) || Date.parse(start) > now + AHEAD_MS) return null;
  if (kind === 'closure' && /^reopened$/i.test(String(p.status || ''))) return null;
  const g = linesOf(f.geometry, p.area_alert === true);
  if (!g.length) return null;
  const impact = closureOf(p) || p.impact || {}, road = p.road_summary || {};
  return {
    id: Number.isFinite(+p.id) ? +p.id : clean(p.id, 40), kind, type: clean(p.event_type, 40),
    impact: clean(impact.impact_subtype, 80) || clean(impact.impact_type, 40),
    title: clean(p.description, 300), advice: clean(p.advice, 200), info: clean(p.information), alert: clean(p.alert_message, 300),
    road: clean(road.road_name, 200), place: clean(road.locality, 200),
    start, end, days: (Array.isArray(d.active_days) ? d.active_days : []).map((x) => clean(x, 12)).filter(Boolean),
    times: recurrencesOf(p).map((r) => clean(r.description, 120)).filter(Boolean),
    updated: iso(p.last_updated), link: linkOf(p.web_link), g,
    // whether its text, whole, says "parking restrictions" (the page's line says so only then; a long text is cut above)
    restrictions: RESTRICTIONS.test(textOf(p)),
  };
}

/** The feed's features, trimmed, by city: { brisbane: [...], 'gold-coast': [...] } (an event on both maps on both). */
export function byCity(features, now = Date.now()) {
  const out = Object.fromEntries(Object.keys(QLD_CITIES).map((id) => [id, []]));
  for (const f of features || []) {
    const e = trim(f, now);
    if (!e) continue;
    for (const [id, b] of Object.entries(QLD_CITIES)) if (out[id].length < MAX_EVENTS && inside(e.g, b)) out[id].push(e);
  }
  return out;
}

/** The feed, read once. → { ok: true, features } or { ok: false, error } (never the key in an error). */
export async function readFeed({ key, fetchImpl = fetch }) {
  let r;
  try {
    r = await fetchImpl(`${QLD_URL}?apikey=${encodeURIComponent(key)}`, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(FETCH_MS) });
  } catch (e) { return { ok: false, error: 'QLDTraffic: ' + (e && e.name === 'TimeoutError' ? 'timed out' : 'no answer') }; }
  if (!r || !r.ok) return { ok: false, error: `QLDTraffic: HTTP ${r && r.status}` };
  let j;
  try { j = await r.json(); } catch { return { ok: false, error: 'QLDTraffic: not JSON' }; }
  if (!j || j.type !== 'FeatureCollection' || !Array.isArray(j.features)) return { ok: false, error: 'QLDTraffic: not a FeatureCollection' };
  return { ok: true, features: j.features };
}

let memo = null;      // { at, cities }: the last good read
let reading = null;   // the read under way, shared by the requests that wait on it
/** Forget the last read (tests). */
export function resetQldEvents() { memo = null; reading = null; }

/** A city's events for its page. Never throws. → { city, at, events, credit, source, license, stale?, fallback? } */
export async function eventsFor(city, { now = Date.now(), key = process.env.QLDTRAFFIC_API_KEY, fetchImpl = fetch } = {}) {
  const answer = (m, more) => ({ city, at: m ? new Date(m.at).toISOString() : null, events: m ? m.cities[city] || [] : [],
    credit: QLD_CREDIT, source: QLD_SITE, license: QLD_LICENSE, ...more });
  if (!key) return answer(null, { fallback: 'no key' });
  if (memo && now - memo.at < TTL_MS) return answer(memo);
  if (!reading) reading = readFeed({ key, fetchImpl }).finally(() => { reading = null; });
  const r = await reading;
  if (r.ok) { memo = { at: now, cities: byCity(r.features, now) }; return answer(memo); }
  if (memo && now - memo.at < STALE_MS) return answer(memo, { stale: true });
  return answer(null, { fallback: 'feed failed' });
}

/** The answer's edge cache: 10 minutes for a good read, 2 for a stale one, 1 after a failure, 10 without a key. */
export function cacheFor(state) {
  const s = state.fallback === 'feed failed' ? 60 : state.stale ? 120 : 600;
  return `public, max-age=0, s-maxage=${s}, stale-while-revalidate=600`;
}
