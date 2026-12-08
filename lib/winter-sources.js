// CURB · the Cities' own word on each night of a per night winter rule (city.json `winter.nightly`, lib/city.js nightApplies):
// what each City publishes, read into data/<id>/winter.json's `nights` shape. Pure (no clock, no network, no store): the
// refresh (api/_winter.js, every 15 minutes in season) fetches, these read and merge, and the build scripts reuse the readers.
//
// A night is named by the local date its window starts on: the morning's for Sherbrooke's midnight to 7 AM and
// Trois-Rivières's 1 to 7 AM (as both Cities count them), the evening's for Ottawa's 7 PM to 7 AM (its posts name it so).
//
// Safe by construction: an answer that can't be read changes nothing (the last good nights stay), a night is turned on only
// by the City's own words, and off only by the City's own words (Sherbrooke's "lifted", an Ottawa "lifted" post before its
// window). A night set by hand (scripts/cities/winter.mjs, `hand: true` in the deployed file) is never touched.
import './sweep-core.js';

export const USER_AGENT = 'CURB night parking refresh (+https://curb.guide)';
// One request per city per run (api/_winter.js)
export const SOURCES = {
  // The City's posts announce every ban with its date and window; ottawa.ca answers servers with a browser check
  ottawa: { url: 'https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=en.ottawa.ca&limit=30&filter=posts_no_replies',
    what: "the City's posts on Bluesky (@en.ottawa.ca)", type: 'json' },
  // The same answer the City's page widget reads: { success, response: { date, state } }
  sherbrooke: { url: 'https://www.sherbrooke.ca/api/content/get-night-parking-state', what: "the City's night parking state", type: 'json' },
  // "Dernières fermetures" on the City's page (geo.v3r.net, its zone map, answers servers with a firewall page)
  'trois-rivieres': { url: 'https://www.v3r.net/stationnementdenuit', what: "the City's page (Dernières fermetures)", type: 'text' },
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const shiftIso = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const localDate = (t, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
const plain = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/&#0?39;|&apos;|&#8217;|&rsquo;/g, "'")
  .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();

// ---------- Ottawa: the City's posts ----------------------------------------------------------------------------------------

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** A City post about the winter weather parking ban: { kind: 'declared', window: 'overnight'|'daytime'|null, date } (the date
 *  the window starts, from the post's "tonight, January 15" or "tomorrow, January 11", else the day posted) or { kind: 'lifted' },
 *  or { kind: 'mentions' } ("A winter weather parking ban is not in effect but ..."); null when not about the ban. `posted` is the
 *  post's local date "YYYY-MM-DD". */
export function banPost(text, posted) {
  const t = plain(text);
  if (!/winter weather parking ban|parking ban/i.test(t)) return null;
  if (/\b(is now lifted|has been lifted|lifted)\b/i.test(t)) return { kind: 'lifted', date: posted };
  if (/\bnot in effect\b/i.test(t) || !/\bwill be in effect|\bis in effect|\bin effect (tonight|today|starting|until)/i.test(t)) return { kind: 'mentions', date: posted };
  // its window: 10 AM to 7 PM, or "until 7 pm" today, is the daytime ban; 7 PM to 7 AM, "tonight" or "overnight" the overnight one
  const window = /\b10 ?am\b|\bdaytime\b|\buntil 7 ?pm\b/i.test(t) ? 'daytime'
    : /\b7 ?pm\b|\b7 ?am\b|\bovernight\b|\btonight\b/i.test(t) ? 'overnight' : null;
  let date = posted;
  const md = new RegExp(`\\b(${MONTHS.join('|')})\\s+(\\d{1,2})\\b`, 'i').exec(t);
  if (md && ISO.test(posted || '')) {
    const y = Number(posted.slice(0, 4)), mo = MONTHS.indexOf(md[1].toLowerCase()) + 1;
    date = `${mo < Number(posted.slice(5, 7)) - 6 ? y + 1 : y}-${String(mo).padStart(2, '0')}-${md[2].padStart(2, '0')}`;
  }
  return { kind: 'declared', window, date };
}
/** The sentence of a post that states the ban, as the City wrote it, without hashtags or links (the push and the sheet quote
 *  it): "A winter weather parking ban will be in effect tonight, January 15, between 7 pm until 7 am tomorrow morning." */
export function banSentence(text) {
  const t = plain(text).replace(/https?:\/\/\S+/g, '').replace(/#(\w+)/g, '$1').replace(/\s+/g, ' ').trim();
  const s = t.split(/(?<=[.!?])\s+/).find((x) => /parking ban/i.test(x)) || '';
  return s.replace(/^REMINDER\s*[-:]\s*/i, '').trim().slice(0, 240);
}
/** The City's own posts in the feed (Bluesky's getAuthorFeed answer) as [{ uri, at, local, text }], oldest first: not its
 *  reposts of others. Throws when the answer is not a feed: the API changed. */
export function ottawaPosts(j, tz = 'America/Toronto', actor = 'en.ottawa.ca') {
  if (!j || !Array.isArray(j.feed)) throw new Error(`Ottawa's posts: unexpected answer ${JSON.stringify(j).slice(0, 160)}`);
  const out = [];
  for (const item of j.feed) {
    const p = item && item.post, r = p && p.record;
    if (!r || item.reason || (p.author && p.author.handle && p.author.handle !== actor)) continue;
    if (typeof r.text !== 'string' || !Number.isFinite(Date.parse(r.createdAt))) continue;
    out.push({ uri: String(p.uri || ''), at: new Date(Date.parse(r.createdAt)).toISOString(), local: localDate(r.createdAt, tz), text: r.text });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

// ---------- Sherbrooke: the night parking state ------------------------------------------------------------------------------

export const SHERBROOKE_STATES = { 0: 'lifted', 1: 'in effect', 2: 'pending' };
/** The City's state for a night (its JSON): { night: "YYYY-MM-DD" (the morning it ends on, local: the window's start, midnight),
 *  state: 'lifted' | 'in effect' | 'pending' }. Throws when the answer is not one: the City changed it. */
export function readState(j, tz = 'America/Toronto') {
  const r = j && j.success && j.response;
  if (!r || !(r.state in SHERBROOKE_STATES) || !r.date || !Number.isFinite(Date.parse(r.date))) throw new Error(`night parking state: unexpected answer ${JSON.stringify(j).slice(0, 200)}`);
  return { night: localDate(r.date, tz), state: SHERBROOKE_STATES[r.state] };
}

// ---------- Trois-Rivières: "Dernières fermetures" ---------------------------------------------------------------------------

/** The "Dernières fermetures" box on the City's page: the month headings and their lines ("Aucune fermeture", or the
 *  closures), its "Dernière mise à jour" date and the banner across the site's header. On 2026-12-08: November 2026,
 *  "Aucune fermeture", updated 19 novembre 2026; banner "Règlementation sur le stationnement de nuit en vigueur." */
export function statusPage(html) {
  const s = String(html), txt = (x) => String(x).replace(/<[^>]+>/g, ' ').replace(/&rsquo;|&#8217;/g, '’').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const banner = (/<a class="info-alert"[^>]*>([\s\S]*?)<\/a>/.exec(s) || [])[1];
  const i = s.indexOf('Dernières fermetures'), box = i >= 0 ? s.slice(i, i + 20000) : '';
  const months = [];
  const re = /<h4[^>]*>([\s\S]*?)<\/h4>[\s\S]*?<ul[^>]*>([\s\S]*?)<\/ul>/g;
  let m;
  while ((m = re.exec(box))) months.push({ month: txt(m[1]), lines: [...m[2].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((x) => txt(x[1])) });
  const updated = (/Dernière mise à jour\s*:\s*([^<]+)</.exec(box) || [])[1];
  return { banner: banner ? txt(banner) : null, months, updated: updated ? txt(updated) : null, readable: i >= 0 };
}
const MOIS = { janvier: 1, février: 2, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, août: 8, aout: 8, septembre: 9,
  octobre: 10, novembre: 11, décembre: 12, decembre: 12 };
const MOIS_RE = Object.keys(MOIS).join('|');
const isoOf = (y, mo, d) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const realIso = (iso) => ISO.test(iso) && new Date(iso + 'T12:00:00Z').toISOString().slice(0, 10) === iso;
/** The closures a "Dernières fermetures" line names: [{ night, zones }] (zones [] when it names none: every zone, the safe
 *  reading), [] for "Aucune fermeture", null when it can't be read (no date). The City hasn't posted one yet this season, so
 *  the wording is read loosely: "Nuit du 8 au 9 décembre : zones A et C" names the night by its morning (9 December, as the
 *  bylaw's 1 to 7 AM window); a single date, "8 décembre : zone A", is the night that begins that evening (a closure called by
 *  5 PM is for the coming night; read the other way, it would already be over). `heading` is the line's month ("Décembre 2026"),
 *  for its year and for a day given alone. */
export function closureLine(line, heading) {
  const t = String(line || '').normalize('NFC').replace(/\s+/g, ' ').trim(), low = t.toLowerCase();
  if (!t || /aucune fermeture/i.test(t)) return [];
  const hm = new RegExp(`\\b(${MOIS_RE})\\s+(\\d{4})\\b`, 'i').exec(String(heading || ''));
  const hy = hm ? +hm[2] : null, hmo = hm ? MOIS[hm[1].toLowerCase()] : null;
  // zones: "zone A", "zones A et C", "zones A, B et C", "toutes les zones"
  let zones = [];
  if (/toutes les zones/i.test(t)) zones = ['A', 'B', 'C'];
  else for (const m of t.matchAll(/\bzones?\s+((?:[ABC]\b(?:\s*(?:,|et|&|\/)\s*)?)+)/gi)) zones.push(...m[1].toUpperCase().match(/[ABC]/g));
  zones = [...new Set(zones)].sort();
  // a year for a month: the heading's, the next one's for January after a December heading
  const yearOf = (mo) => (hy == null ? null : hmo === 12 && mo < 6 ? hy + 1 : hmo != null && hmo < 6 && mo > 9 ? hy - 1 : hy);
  const nights = [];
  // "nuit du 8 au 9 décembre", "nuit du 31 décembre au 1er janvier"
  const range = new RegExp(`\\bdu\\s+(\\d{1,2})(?:er)?(?:\\s+(${MOIS_RE}))?\\s+au\\s+(\\d{1,2})(?:er)?\\s+(${MOIS_RE})`, 'i').exec(low);
  if (range) {
    const mo2 = MOIS[range[4]], mo1 = range[2] ? MOIS[range[2]] : mo2, y2 = yearOf(mo2), y1 = yearOf(mo1);
    if (y1 == null || y2 == null) return null;
    const a = isoOf(y1, mo1, +range[1]), b = isoOf(y2, mo2, +range[3]);
    if (!realIso(a) || !realIso(b) || b <= a || Date.parse(b) - Date.parse(a) > 7 * 864e5) return null;
    // "nuit du" a night by its two dates: the morning; "du 8 au 10": every night between, by their mornings
    for (let d = shiftIso(a, 1); d <= b; d = shiftIso(d, 1)) nights.push(d);
  } else {
    // single dates: "8 décembre", "8 et 9 décembre", "le 8" under its month's heading
    const dm = [...low.matchAll(new RegExp(`\\b(\\d{1,2})(?:er)?((?:\\s*(?:,|et)\\s*\\d{1,2}(?:er)?)*)\\s+(${MOIS_RE})\\b`, 'g'))];
    const days = [];
    for (const m of dm) for (const d of [m[1], ...(m[2].match(/\d{1,2}/g) || [])]) days.push([+d, MOIS[m[3]]]);
    if (!days.length && hmo != null) { const d = /\ble\s+(\d{1,2})(?:er)?\b/.exec(low); if (d) days.push([+d[1], hmo]); }
    for (const [d, mo] of days) { const y = yearOf(mo), iso = y == null ? '' : isoOf(y, mo, d); if (realIso(iso)) nights.push(shiftIso(iso, 1)); }
  }
  if (!nights.length) return null;
  return [...new Set(nights)].map((night) => ({ night, zones }));
}

// ---------- the nights, merged ------------------------------------------------------------------------------------------------

const clone = (nights) => JSON.parse(JSON.stringify(nights && typeof nights === 'object' ? nights : {}));
const inSeason = (iso, W) => !!W && iso >= W.from && iso <= W.to;
/** Ottawa: the declared windows from the City's posts over the nights known before. A post that declares a ban turns its date and
 *  window on (a reminder that names no window adds none to one already known; a ban whose window no post names applies to both,
 *  the safe reading); a "lifted" post cancels the windows that hadn't started yet. A night stays once known: the feed keeps only
 *  the latest posts. `windowAt(iso, window)` → { start, end }. */
export function applyOttawa(prev, posts, W, windowAt) {
  const nights = clone(prev), names = Object.keys((W.nightly && W.nightly.windows) || {});
  for (const p of posts) {
    const b = banPost(p.text, p.local);
    if (!b || b.kind === 'mentions') continue;
    if (b.kind === 'declared') {
      if (!inSeason(b.date, W)) continue;
      const e = nights[b.date];
      if (e && e.hand) continue;
      if (!e || e.state !== 'on') {
        nights[b.date] = { state: 'on', ...(b.window ? { windows: [b.window] } : {}), ...(banSentence(p.text) ? { words: banSentence(p.text) } : {}), at: p.at };
      } else if (b.window && e.windows && !e.windows.includes(b.window)) e.windows = [...e.windows, b.window].sort();
      else if (!b.window && !e.windows) { /* both already */ }
      continue;
    }
    // lifted: a window that starts after the post is called off (one under way ends at its own hours)
    const at = Date.parse(p.at);
    for (const [iso, e] of Object.entries(nights)) {
      if (e.hand || e.state !== 'on' || Date.parse(e.at) > at) continue;
      const left = (e.windows || names).filter((w) => +windowAt(iso, w).start <= at);
      if (left.length === (e.windows || names).length) continue;
      if (left.length) e.windows = left; else nights[iso] = { state: 'lifted', ...(e.words ? { words: e.words } : {}), at: p.at };
    }
  }
  return nights;
}
/** Sherbrooke: the City's state for one night over the nights known before. The time it was first learned is kept while the
 *  state stays the same. */
export function applySherbrooke(prev, read, W, now) {
  const nights = clone(prev);
  if (!inSeason(read.night, W) || (nights[read.night] && nights[read.night].hand)) return nights;
  const state = read.state === 'in effect' ? 'on' : read.state === 'lifted' ? 'lifted' : 'pending', e = nights[read.night];
  nights[read.night] = { state, at: e && e.state === state && e.at ? e.at : new Date(now).toISOString() };
  return nights;
}
/** Trois-Rivières: the closures the box lists over the nights known before. A closure adds its zones to its night (zones from
 *  two lines join); the box is a record, so a night is never turned off by it. → { nights, unread: lines that name a closure
 *  but no date }. */
export function applyTroisRivieres(prev, status, W, now) {
  const nights = clone(prev), unread = [];
  for (const { month, lines } of status.months) for (const line of lines) {
    const got = closureLine(line, month);
    if (got === null) { if (/fermeture|zone/i.test(line) && !/aucune fermeture/i.test(line)) unread.push(line); continue; }
    for (const { night, zones } of got) {
      if (!inSeason(night, W) || (nights[night] && nights[night].hand)) continue;
      const e = nights[night];
      const all = !zones.length || (e && e.state === 'on' && !e.zones);
      const z = all ? null : [...new Set([...(e && e.state === 'on' ? e.zones || [] : []), ...zones])].sort();
      nights[night] = { state: 'on', ...(z ? { zones: z } : {}), words: line.slice(0, 240), at: e && e.state === 'on' && e.at ? e.at : new Date(now).toISOString() };
    }
  }
  return { nights, unread };
}
/** Nights more than `days` before `today` dropped (the state stays small; the page and the alerts look a night or two back). */
export function prune(nights, today, days = 3) {
  const floor = shiftIso(today, -days), out = {};
  for (const [iso, e] of Object.entries(nights || {})) if (iso >= floor) out[iso] = e;
  return out;
}
/** What the page and the alerts read: the refresh's nights (the store) over the deployed file's, a night set by hand in the
 *  file winning; the file's `state: 'paused'` (by hand) pauses it all. `store` may be null (not refreshed, unreadable). */
export function mergeNights(file, store) {
  const f = file && typeof file === 'object' ? file : {}, s = store && store.nights && typeof store.nights === 'object' ? store.nights : {};
  const nights = { ...s };
  for (const [iso, e] of Object.entries(f.nights && typeof f.nights === 'object' ? f.nights : {})) if (e && (e.hand || !nights[iso])) nights[iso] = e;
  return { ...(f.state === 'paused' ? { state: 'paused', ...(typeof f.reason === 'string' ? { reason: f.reason } : {}) } : {}),
    nights, ...(store && typeof store.at === 'string' ? { at: store.at } : {}) };
}

/** One city's refresh from its source's answer (parsed JSON, or the page's text): { nights, unread? } over `prev`, or throws
 *  when the answer can't be read (the caller keeps `prev`). `W` is city.json `winter`, `tz` its time zone, `windowAt` Ottawa's
 *  window times. */
export function readSource(id, body, { prev, W, tz, now, windowAt }) {
  if (id === 'ottawa') return { nights: applyOttawa(prev, ottawaPosts(body, tz), W, windowAt) };
  if (id === 'sherbrooke') return { nights: applySherbrooke(prev, readState(body, tz), W, now) };
  if (id === 'trois-rivieres') {
    const st = statusPage(body);
    if (!st.readable || !st.months.length) throw new Error('Trois-Rivières: no "Dernières fermetures" box on the page: the page changed');
    return applyTroisRivieres(prev, st, W, now);
  }
  throw new Error(`no source for ${id}`);
}
