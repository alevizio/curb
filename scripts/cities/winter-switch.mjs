#!/usr/bin/env node
// Follows Winnipeg's winter route parking ban by itself. The City publishes every winter parking ban as dated data (Snow
// Parking Bans, data.winnipeg.ca mfzv-893p, refreshed daily), and switchFromBans() (scripts/cities/winnipeg.mjs) says what
// CURB's switch (data/winnipeg/winter.json) should be from it: on from the annual ban's first morning, paused while a
// residential ban suspends it, waiting otherwise. When that differs from the file, this writes it (switchTo, as
// scripts/cities/winter.mjs does), commits it, pushes it to main (the push is the deploy, and the alert sender reads the
// file), then emails the owner what it did. A residential or extended ban, whose shifts the map shows only after a rebuild,
// is emailed once and changes nothing. Run by .github/workflows/winter-switch.yml every 30 minutes, November to April.
//
//   node scripts/cities/winter-switch.mjs winnipeg --seen .winter-switch/seen-winnipeg.json [--dry-run]
//
// --seen: what was already emailed (dated bans, unknown ban types, a ban outside the season) and how many reads failed in a
// row, kept between runs in the Actions cache. --dry-run: print what it would write, commit and email; write, push and send
// nothing. With --dry-run, --bans <file> reads a saved bans file and --at YYYY-MM-DDTHH:MM decides as of that Winnipeg time.
// Never force pushes: when the push races another commit it rebases once and tries again, else emails and stops.
// Sending needs GMAIL_USER, GMAIL_APP_PASSWORD and WATCH_TO (comma separated), like the winter watch.
//
// Edmonton's Phase 1 parking ban follows its switch the same way (owner, 2026-12-08: "Flip it automatically"), from the
// status line on the City's seasonal parking ban page and its Media Releases open data (edmontonDecide below):
//
//   node scripts/cities/winter-switch.mjs edmonton --seen .winter-switch/seen-edmonton.json [--dry-run]
//
// With --dry-run, --page <file> and --releases <file> read saved copies and --today YYYY-MM-DD decides as of that day.
//
// Minneapolis's snow emergency (owner pick 2026-12-15, the Day counter) follows the banner the City puts at the top of every page of
// minneapolismn.gov when it declares one: the site-wide notices file every page reads (snowNotices, emergencyAt in
// scripts/cities/minneapolis.mjs), whose "snow-emergency" entries say none is in effect, or schedule the emergency's stages, Day 1
// from 9 PM to Day 3's 8 PM (minneapolisDecide below): on from Day 1's date while they run, waiting once they have run out or say
// none is in effect.
//
//   node scripts/cities/winter-switch.mjs minneapolis --seen .winter-switch/seen-minneapolis.json [--dry-run]
//
// With --dry-run, --notices <file> reads a saved copy and --at <ISO time> decides as of that moment.
import fs from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildEml, sendEml } from '../weekly/send.mjs';
import { readBan, localNow, switchFromBans, SODA, INPUTS } from './winnipeg.mjs';
import { statusLine, banRelease, BAN_PAGE } from './edmonton.mjs';
import { snowNotices, emergencyAt, NOTICES } from './minneapolis.mjs';
import { switchTo } from './winter.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const BANS_URL = `${SODA}${INPUTS.bans.id}.json?$limit=1000`;
export const FILE = 'data/winnipeg/winter.json';
const KEEP = 200;   // keys remembered

const NAMES = { annual: 'Annual winter route parking ban', extended: 'Extended winter route parking ban',
  residential: 'Residential parking ban (Know Your Zone)' };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A Winnipeg wall clock time "YYYY-MM-DDTHH:MM" as people say it: "Thu Dec 3, 2 AM" (with the year: "Thu Dec 3 2026, 2 AM");
 *  day only: "Thu Dec 3". */
export function when(s, { year = false, time = true } = {}) {
  const d = new Date(s.slice(0, 10) + 'T12:00:00Z'), h = Number(s.slice(11, 13)), m = Number(s.slice(14, 16));
  const day = `${DOW[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()}${year ? ' ' + d.getUTCFullYear() : ''}`;
  return time ? `${day}, ${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}` : day;
}
/** A ban as the email says it: "Annual winter route parking ban: from Wed Dec 3 2025, 2 AM to Thu Apr 2 2026, 7 AM". */
export const banLine = (b) => `${NAMES[b.type]}: from ${when(b.start, { year: true })}${b.end ? ` to ${when(b.end, { year: true })}` : ', until further notice'}`;
const banKey = (b) => `${b.id}|${b.start}|${b.end || ''}`;
const live = (b, at) => b.start <= at && (!b.end || at < b.end);

/** What to do now. rows: the bans file as served; at: Winnipeg's wall clock; current: winter.json as it stands; season:
 *  city.json `winter` ({ from, to }); told: the keys emailed before.
 *  → { want: { state, from?, reason? }, was (the file's state), change, cause (the ban behind want), annual (on or ahead, or
 *  null), season (an annual ban's start outside the season, or null), dated (residential and extended bans on or ahead, not
 *  emailed yet), unknown (rows of a type CURB doesn't know, on or ahead, not emailed yet), told (this run's keys) } */
export function decide(rows, at, current, season, told = []) {
  const bans = [], unknown = [];
  for (const r of rows) {
    // a type CURB doesn't know (a snow emergency ban?) stops nothing: it is emailed while it is on or ahead
    try { bans.push(readBan(r)); } catch { if (!r.ban_end || String(r.ban_end).slice(0, 16) > at) unknown.push(r); }
  }
  const s = switchFromBans(bans, at);
  const want = { state: s.state, ...(s.from ? { from: s.from } : {}), ...(s.reason ? { reason: s.reason } : {}) };
  const was = (current && current.state) || 'waiting';
  let change = was !== want.state || (want.state === 'on' && current.from !== want.from);
  // the switch lists one season's nights (city.json winter): a ban starting outside it needs a rebuild first
  let outside = null;
  if (change && want.from && (want.from < season.from || want.from > season.to)) { outside = want.from; change = false; }
  const lastAnnual = bans.filter((b) => b.type === 'annual' && b.start <= at).sort((a, b) => b.start.localeCompare(a.start))[0] || null;
  const cause = want.state === 'on' ? s.annual : want.state === 'paused' ? s.residential.find((b) => live(b, at)) : lastAnnual;
  const keys = { dated: [...s.residential, ...s.extended].map(banKey), unknown: unknown.map((r) => 'unknown:' + r.id),
    season: outside ? ['season:' + outside] : [] };
  return {
    want, was, change, cause: cause || null, annual: s.annual,
    season: outside && !told.includes(keys.season[0]) ? outside : null,
    dated: [...s.residential, ...s.extended].filter((b) => !told.includes(banKey(b))),
    unknown: unknown.filter((r) => !told.includes('unknown:' + r.id)),
    told: [...keys.dated, ...keys.unknown, ...keys.season],
  };
}

/** The commit: "chore(winnipeg): winter route ban on from 2026-12-03" (paused, off), then the City's ban. */
export function commitMessage(d) {
  const { want, cause } = d;
  const head = want.state === 'on' ? `chore(winnipeg): winter route ban on from ${want.from}`
    : want.state === 'paused' ? 'chore(winnipeg): winter route ban paused for a residential parking ban'
      : 'chore(winnipeg): winter route ban off';
  const why = cause ? `${banLine(cause)}.` : 'No annual ban on or ahead.';
  return `${head}\n\n${why}\nFrom the City's Snow Parking Bans (data.winnipeg.ca mfzv-893p), by .github/workflows/winter-switch.yml.`;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cmd = (want) => `node scripts/cities/winter.mjs winnipeg ${want.state}${want.from ? ` --from ${want.from}` : ''}${want.reason ? ` --reason "${want.reason}"` : ''}`;

/** The owner's email for this run, or null when there is nothing to say: what the switch did (or would do, or could not
 *  do), and any new residential, extended or unknown ban. { subject, text, html }. */
export function switchEmail(d, { commit = null, failure = null, dryRun = false, season = {} } = {}) {
  const parts = [], subjects = [];
  const { want, was, cause } = d;
  if (d.change) {
    const what = want.state === 'on' ? `on, from ${when(want.from, { time: false })}`
      : want.state === 'paused' ? `paused${cause && cause.end ? `, until ${when(cause.end)}` : ''}` : 'off';
    subjects.push(failure ? `Winnipeg winter route ban: CURB could not push "${want.state}"` : `Winnipeg winter route ban ${what}`);
    const head = want.state === 'on' ? `Winnipeg's winter route parking ban is on from ${when(want.from, { time: false })}.`
      : want.state === 'paused' ? 'A residential parking ban suspends Winnipeg\'s winter route parking ban while it lasts.'
        : 'Winnipeg\'s winter route parking ban is off: the City\'s data has no annual ban on or ahead.';
    const city = `The City's data (Snow Parking Bans, https://data.winnipeg.ca/d/mfzv-893p):\n${cause ? banLine(cause) : 'no annual ban'}`;
    const did = failure
      ? `CURB set data/winnipeg/winter.json from "${was}" to "${want.state}" but could not push it (${failure}). Nothing changed on curb.guide. To set it by hand, tell Claude "Winnipeg winter ${want.state === 'waiting' ? 'off' : want.state}", or run\n${cmd(want)}\nthen commit and push data/winnipeg/winter.json.`
      : dryRun ? `Dry run: CURB would set data/winnipeg/winter.json from "${was}" to "${want.state}", commit and push it to main.`
        : `CURB set data/winnipeg/winter.json from "${was}" to "${want.state}"${want.from ? ` (from ${want.from})` : ''} and pushed it to main (commit ${commit}): curb.guide/winnipeg and the alerts follow the deploy.`;
    const hold = 'The switch follows the City\'s data every 30 minutes, so a change made by hand is undone on the next run. To hold it by hand, disable the winter-switch workflow in GitHub Actions first.';
    parts.push(head, city, did, hold);
  }
  if (d.season) {
    subjects.push('Winnipeg\'s annual ban starts outside CURB\'s season');
    parts.push(`The City's data has an annual winter route parking ban from ${d.season}, outside the season CURB's Winnipeg map lists (${season.from} to ${season.to}). CURB left the switch alone. Rebuild Winnipeg for the new season (docs/multi-city/winnipeg.md, Rebuild); the next run then switches it.`);
  }
  for (const b of d.dated) {
    subjects.push(`Winnipeg ${b.type === 'residential' ? 'residential parking ban' : 'extended winter route ban'} from ${when(b.start)}: not on CURB's map`);
    parts.push(`The City's data has a new ban:\n${banLine(b)}\nCURB's map doesn't show it: ${b.type === 'residential' ? 'its zones\' 12 hour shifts' : 'its nights from midnight'} go on the map with a rebuild, and come off with another after it ends. Tell Claude "Rebuild Winnipeg for the ${b.type} ban", or run\nnode scripts/cities/winnipeg.mjs --refresh\nthen the steps in docs/multi-city/winnipeg.md (Rebuild), and commit data/winnipeg/.${b.type === 'residential' && d.annual ? ' The switch pauses the winter route ban by itself while it lasts.' : ''}`);
  }
  for (const r of d.unknown) {
    subjects.push('Winnipeg\'s bans file has a ban type CURB doesn\'t know');
    parts.push(`The City's data has a ban of a type CURB doesn't know, and left out: "${r.description}" from ${r.ban_start || 'no start'}${r.ban_end ? ` to ${r.ban_end}` : ''} (id ${r.id}). See docs/multi-city/winnipeg.md (Gaps, a snow emergency ban).`);
  }
  if (!parts.length) return null;
  const subject = subjects.length === 1 ? subjects[0] : `${subjects[0]} (and ${subjects.length - 1} more)`;
  const foot = 'CURB winter switch, curb.guide/winnipeg';
  const text = `${parts.join('\n\n')}\n\n${foot}`;
  const html = parts.map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
    + '<p style="color:#4A4536">CURB winter switch, <a href="https://curb.guide/winnipeg">curb.guide/winnipeg</a></p>';
  return { subject, text, html };
}

// ---- Edmonton: the Phase 1 parking ban (major roads and bus routes) ----------------------------------------------------
export const EDMONTON_FILE = 'data/edmonton/winter.json';
// The City's Media Releases open data (r9z6-7mh8), newest first: every parking ban has a release with its headline
export const EDMONTON_RELEASES = 'https://data.edmonton.ca/resource/r9z6-7mh8.json?$select=date_issued,headline,release_url&$order=date_issued%20DESC&$limit=25';
const EDMONTON_REASON = 'Edmonton declared a Phase 1 parking ban.';
const RECENT_DAYS = 7;   // a release older than this says nothing about now (Phase 1 bans run three to five days)
const shiftIso = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/** What Edmonton's switch should be now. line: statusLine() of the ban page ({ text, phase }: 0 no ban, 1 Phase 1, 2 Phase 2,
 *  null unreadable); releases: the dataset's rows; today: Edmonton's date; current: winter.json as it stands; season: city.json
 *  `winter`; told: the keys emailed before. The page wins: Phase 1 on it turns the switch on, no ban turns it off. A Phase 1
 *  release announcing a start today or ahead turns it on from that day even before the page says so (the City announces a ban a
 *  day ahead); a Phase 1 release ending it turns it off when the page is unreadable or shows Phase 2. Phase 2 alone (residential
 *  roads, not on CURB's map) changes nothing and is emailed once as news.
 *  → { want: { state, from?, reason? } | null (no opinion), was, change, cause: { text, href? }, season (a start outside the
 *  season, or null), news (Phase 2 releases not emailed yet), told (this run's keys) } */
export function edmontonDecide({ line, releases, today, current, season, told = [] }) {
  const was = (current && current.state) || 'waiting';
  const events = (releases || []).map((r) => {
    const b = banRelease(r.headline, r.date_issued), issued = String(r.date_issued || '').slice(0, 10);
    return b && { ...b, issued, text: String(r.headline).replace(/\s+/g, ' ').trim(), href: r.release_url || `https://data.edmonton.ca/d/r9z6-7mh8#${issued}` };
  }).filter((e) => e && e.issued >= shiftIso(today, -RECENT_DAYS));
  // the newest Phase 1 release (the dataset lists newest first; a sort keeps that order between releases of one day)
  const p1 = events.filter((e) => e.phase === 1).sort((a, b) => b.issued.localeCompare(a.issued))[0] || null;
  const ahead = p1 && p1.kind === 'start' && p1.date >= today ? p1 : null;
  const ended = p1 && p1.kind === 'end' && p1.date <= today ? p1 : null;
  const phase = line ? line.phase : null, page = line && line.text ? { text: line.text, href: BAN_PAGE } : null;
  let state = null, cause = null;
  if (phase === 1) { state = 'on'; cause = page; }
  else if (ahead) { state = 'on'; cause = ahead; }
  else if (phase === 0) { state = 'waiting'; cause = ended || page; }
  else if (ended) { state = 'waiting'; cause = ended; }
  const from = state === 'on' ? (ahead ? ahead.date : p1 && p1.kind === 'start' && p1.date <= today ? p1.date : today) : null;
  let change = state !== null && state !== was, outside = null;
  if (change && from && (from < season.from || from > season.to)) { outside = from; change = false; }
  const want = state && { state, ...(from ? { from, reason: EDMONTON_REASON } : {}) };
  const news = events.filter((e) => e.phase === 2 && !told.includes(e.href));
  return { want, was, change, cause, season: outside && !told.includes('season:' + outside) ? outside : null, news,
    told: [...news.map((e) => e.href), ...(outside ? ['season:' + outside] : [])] };
}

/** The commit: "chore(edmonton): Phase 1 parking ban on from 2026-12-17" (or off), then the City's words. */
export function edmontonCommit(d) {
  const head = d.want.state === 'on' ? `chore(edmonton): Phase 1 parking ban on from ${d.want.from}` : 'chore(edmonton): Phase 1 parking ban off';
  const why = d.cause ? `The City: "${d.cause.text}"` : 'The City\'s page and releases.';
  return `${head}\n\n${why}\nFrom the City's seasonal parking ban page and Media Releases (data.edmonton.ca r9z6-7mh8), by .github/workflows/winter-switch.yml.`;
}

/** The owner's email for this Edmonton run, or null: what the switch did (or would do, or could not do), a start outside the
 *  season, and any new Phase 2 release. { subject, text, html } */
export function edmontonEmail(d, { commit = null, failure = null, dryRun = false, season = {} } = {}) {
  const parts = [], subjects = [];
  const { want, was, cause } = d;
  if (d.change) {
    const on = want.state === 'on';
    subjects.push(failure ? `Edmonton Phase 1 parking ban: CURB could not push "${want.state}"`
      : on ? `Edmonton Phase 1 parking ban on, from ${when(want.from, { time: false })}` : 'Edmonton Phase 1 parking ban off');
    const head = on ? `Edmonton declared a Phase 1 parking ban (major roads and bus routes). CURB's map shows it from ${when(want.from, { time: false })}, all day.`
      : 'Edmonton\'s Phase 1 parking ban is over, as CURB reads the City.';
    const city = cause ? `The City says:\n${cause.text}${cause.href ? `\n${cause.href}` : ''}` : '';
    const hand = `node scripts/cities/winter.mjs edmonton ${want.state}${on ? ` --from ${want.from} --reason "${EDMONTON_REASON}"` : ''}`;
    const did = failure
      ? `CURB set data/edmonton/winter.json from "${was}" to "${want.state}" but could not push it (${failure}). Nothing changed on curb.guide. To set it by hand, tell Claude "Edmonton winter ${on ? 'on' : 'off'}", or run\n${hand}\nthen commit and push data/edmonton/winter.json.`
      : dryRun ? `Dry run: CURB would set data/edmonton/winter.json from "${was}" to "${want.state}", commit and push it to main.`
        : `CURB set data/edmonton/winter.json from "${was}" to "${want.state}"${on ? ` (from ${want.from})` : ''} and pushed it to main (commit ${commit}): curb.guide/edmonton and the alerts follow the deploy.`;
    const hold = 'The switch follows the City every 30 minutes, so a change made by hand is undone on the next run. To hold it by hand, disable the winter-switch workflow in GitHub Actions first.';
    parts.push(head, ...(city ? [city] : []), did, hold);
  }
  if (d.season) {
    subjects.push('Edmonton\'s Phase 1 ban starts outside CURB\'s season');
    parts.push(`The City announced a Phase 1 parking ban from ${d.season}, outside the season CURB's Edmonton map lists (${season.from} to ${season.to}). CURB left the switch alone. Rebuild Edmonton for the new season (docs/multi-city/edmonton.md); the next run then switches it.`);
  }
  for (const e of d.news) {
    subjects.push(`Edmonton Phase 2 parking ban: ${e.text}`);
    parts.push(`The City posted:\n${e.text} (${e.issued})\n${e.href}\nA Phase 2 ban covers residential roads, which CURB's map doesn't show. The Phase 1 switch follows the ban page and the Phase 1 releases.`);
  }
  if (!parts.length) return null;
  const subject = subjects.length === 1 ? subjects[0] : `${subjects[0]} (and ${subjects.length - 1} more)`;
  const text = `${parts.join('\n\n')}\n\nCURB winter switch, curb.guide/edmonton`;
  const html = parts.map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
    + '<p style="color:#4A4536">CURB winter switch, <a href="https://curb.guide/edmonton">curb.guide/edmonton</a></p>';
  return { subject, text, html };
}

// ---- Minneapolis: the snow emergency (owner pick 2026-12-15, the Day counter) ----------------------------------------------------
export const MINNEAPOLIS_FILE = 'data/minneapolis/winter.json';
const MINNEAPOLIS_REASON = 'Minneapolis declared a snow emergency.';

/** What Minneapolis's switch should be at `now`. notices: snowNotices() of the City's site-wide notices file; current: winter.json
 *  as it stands; season: city.json `winter`; told: the keys emailed before. The City's banner wins: while an emergency's entries run,
 *  on from its Day 1 (a new declaration moves `from`); once they have run out, or the banner says none is in effect, waiting. A file
 *  that can't be read, or an emergency whose Day 1 can't be told, decides nothing.
 *  → { want: { state, from?, reason? } | null, was, change, cause: { text, href }, season (a Day 1 outside the season, or null), told } */
export function minneapolisDecide({ notices, now = Date.now(), current, season, told = [] }) {
  const was = (current && current.state) || 'waiting', e = emergencyAt(notices || [], now);
  const want = e.state === 'on' ? { state: 'on', from: e.from, reason: MINNEAPOLIS_REASON } : e.state === 'none' ? { state: 'waiting' } : null;
  let change = !!want && (want.state !== was || (want.state === 'on' && (current || {}).from !== want.from)), outside = null;
  if (change && want.from && (want.from < season.from || want.from > season.to)) { outside = want.from; change = false; }
  return { want, was, change, cause: e.text ? { text: e.text, href: 'https://www.minneapolismn.gov/getting-around/snow/snow-emergencies/snow-updates/' } : null,
    season: outside && !told.includes('season:' + outside) ? outside : null, told: outside ? ['season:' + outside] : [] };
}
/** The commit: "chore(minneapolis): snow emergency on, Day 1 2026-12-15" (or over), then the City's words. */
export function minneapolisCommit(d) {
  const head = d.want.state === 'on' ? `chore(minneapolis): snow emergency on, Day 1 ${d.want.from}` : 'chore(minneapolis): snow emergency over';
  return `${head}\n\n${d.cause ? `The City: "${d.cause.text}"` : 'The City\'s site-wide notice.'}\nFrom the banner on every page of minneapolismn.gov (its site-wide notices file), by .github/workflows/winter-switch.yml.`;
}
/** The owner's email for this Minneapolis run, or null: what the switch did (or would do, or could not do), a Day 1 outside the season. */
export function minneapolisEmail(d, { commit = null, failure = null, dryRun = false, season = {} } = {}) {
  const parts = [], subjects = [];
  const { want, was, cause } = d;
  if (d.change) {
    const on = want.state === 'on';
    subjects.push(failure ? `Minneapolis snow emergency: CURB could not push "${want.state}"` : on ? `Minneapolis snow emergency on, Day 1 ${when(want.from + 'T00:00', { time: false })}` : 'Minneapolis snow emergency over');
    const head = on ? `Minneapolis declared a snow emergency. CURB's map counts its days from Day 1, ${when(want.from + 'T00:00', { time: false })}: snow emergency routes from 9 PM, the even side and parkways on Day 2, the odd side on Day 3.`
      : 'Minneapolis\'s snow emergency is over, as CURB reads the City\'s banner.';
    const city = cause ? `The City says:\n${cause.text}\n${cause.href}` : '';
    const hand = `node scripts/cities/winter.mjs minneapolis ${on ? `on --from ${want.from} --reason "${MINNEAPOLIS_REASON}"` : 'waiting'}`;
    const did = failure
      ? `CURB set data/minneapolis/winter.json from "${was}" to "${want.state}" but could not push it (${failure}). Nothing changed on curb.guide. To set it by hand, tell Claude "Minneapolis snow emergency ${on ? 'on' : 'off'}", or run\n${hand}\nthen commit and push data/minneapolis/winter.json.`
      : dryRun ? `Dry run: CURB would set data/minneapolis/winter.json from "${was}" to "${want.state}", commit and push it to main.`
        : `CURB set data/minneapolis/winter.json from "${was}" to "${want.state}"${on ? ` (Day 1 ${want.from})` : ''} and pushed it to main (commit ${commit}): curb.guide/minneapolis and the alerts follow the deploy.`;
    const hold = 'The switch follows the City every 30 minutes, so a change made by hand is undone on the next run. To hold it by hand, disable the winter-switch workflow in GitHub Actions first.';
    parts.push(head, ...(city ? [city] : []), did, hold);
  }
  if (d.season) {
    subjects.push('Minneapolis\'s snow emergency starts outside CURB\'s season');
    parts.push(`The City declared a snow emergency with Day 1 on ${d.season}, outside the season CURB's Minneapolis map lists (${season.from} to ${season.to}). CURB left the switch alone. Rebuild Minneapolis with the new season (docs/multi-city/minneapolis.md); the next run then switches it.`);
  }
  if (!parts.length) return null;
  const subject = subjects.length === 1 ? subjects[0] : `${subjects[0]} (and ${subjects.length - 1} more)`;
  const text = `${parts.join('\n\n')}\n\nCURB winter switch, curb.guide/minneapolis`;
  const html = parts.map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
    + '<p style="color:#4A4536">CURB winter switch, <a href="https://curb.guide/minneapolis">curb.guide/minneapolis</a></p>';
  return { subject, text, html };
}

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
// git's own reason: its "! [rejected]", "error:", "fatal:" or "CONFLICT" line, not the hints after it
const gitError = (e) => {
  const lines = String((e && (e.stderr || e.message)) || e).trim().split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.find((l) => /^(! \[|error:|fatal:|CONFLICT)/.test(l)) || lines.pop() || 'unknown';
};
/** Commits a city's switch file and pushes it to main; when another commit got there first, rebases on it and pushes once
 *  more. Never forces. Returns the short commit id; throws with the reason when it can't. */
function commitAndPush(message, file = FILE, id = 'winnipeg') {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  if (branch !== 'main') throw new Error(`on ${branch}, not main`);
  git('add', file);
  git('commit', '-m', message);
  try { git('push', 'origin', 'HEAD:main'); } catch (e) {
    console.log(`${id}: push refused (${gitError(e)}), rebasing on main and trying once more`);
    try { git('pull', '--rebase', 'origin', 'main'); } catch (e2) {
      try { git('rebase', '--abort'); } catch { /* nothing to abort */ }
      throw new Error(`the rebase on main failed: ${gitError(e2)}`);
    }
    try { git('push', 'origin', 'HEAD:main'); } catch (e3) { throw new Error(`the push failed twice: ${gitError(e3)}`); }
  }
  return git('rev-parse', '--short', 'HEAD');
}

const readJSON = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } };

// Edmonton's date today, "YYYY-MM-DD"
const edmontonToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Edmonton', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
const UA = { 'user-agent': 'CURB winter switch (curb.guide)' };
/** A saved copy (a dry run) or the live page; '' when it can't be read. */
async function getText(file, url, id) {
  try {
    if (file) return fs.readFileSync(file, 'utf8');
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
    if (r.ok) return await r.text();
    console.log(`${id}: ${url} answered HTTP ${r.status}`);
  } catch (e) { console.log(`${id}: ${url} unreachable (${(e && e.message) || e})`); }
  return '';
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [id, ...rest] = process.argv.slice(2);
  const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  const dryRun = rest.includes('--dry-run'), saved = id === 'edmonton' ? ['--page', '--releases', '--today'] : id === 'minneapolis' ? ['--notices', '--at'] : ['--bans', '--at'];
  if (!['winnipeg', 'edmonton', 'minneapolis'].includes(id)) { console.error('usage: node scripts/cities/winter-switch.mjs winnipeg|edmonton|minneapolis --seen <file> [--dry-run] [--bans <file>] [--at YYYY-MM-DDTHH:MM] (Winnipeg) [--page <file>] [--releases <file>] [--today YYYY-MM-DD] (Edmonton) [--notices <file>] [--at <ISO time>] (Minneapolis)'); process.exit(2); }
  if (saved.some(opt) && !dryRun) { console.error(`${saved.join(', ')} work only with --dry-run`); process.exit(2); }
  const file = id === 'edmonton' ? EDMONTON_FILE : id === 'minneapolis' ? MINNEAPOLIS_FILE : FILE;
  const city = readJSON(`${ROOT}data/${id}/city.json`, {}), current = readJSON(ROOT + file, { state: 'waiting' });
  const seenFile = opt('--seen');
  const memory = { told: [], fails: 0, ...(seenFile ? readJSON(seenFile, {}) : {}) };
  // a real run keeps what it emailed and how many reads failed in a row; a dry run keeps nothing
  const remember = () => {
    if (!seenFile || dryRun) return;
    fs.mkdirSync(dirname(seenFile), { recursive: true });
    fs.writeFileSync(seenFile, JSON.stringify(memory));
  };
  let d;
  if (id === 'winnipeg') {
    let rows = null;
    try {
      const bansFile = opt('--bans');
      if (bansFile) rows = JSON.parse(fs.readFileSync(bansFile, 'utf8'));
      else {
        const r = await fetch(BANS_URL, { headers: UA, signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        rows = await r.json();
      }
    } catch (e) { console.log(`winnipeg: bans file unreachable (${(e && e.message) || e})`); }
    if (!Array.isArray(rows) || !rows.length) {
      // the data is down or changed shape: the switch stays as it is; say so after 1.5 hours (3 runs), then every 6 hours
      memory.fails = (memory.fails || 0) + 1;
      remember();
      console.log(`winnipeg: no bans read (${memory.fails} runs in a row), the switch stays "${current.state}"`);
      process.exit(memory.fails % 12 === 3 ? 1 : 0);
    }
    memory.fails = 0;
    const at = opt('--at') || localNow();
    d = decide(rows, at, current, city.winter, memory.told);
    console.log(`winnipeg: ${rows.length} bans at ${at}; the switch says "${d.was}", the City's data says "${d.want.state}"${d.want.from ? ` from ${d.want.from}` : ''}`
      + `${d.change ? ': switching' : ': no change'}${d.season ? `; annual ban from ${d.season} is outside the season` : ''}`
      + `${d.dated.length ? `; ${d.dated.length} new dated ban(s)` : ''}${d.unknown.length ? `; ${d.unknown.length} unknown ban type(s)` : ''}`);
  } else if (id === 'minneapolis') {
    const now = opt('--at') ? Date.parse(opt('--at')) : Date.now(), W = city.winter;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: city.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
    // in season only: from a week before its first day to its last (a dry run works any day)
    if (!dryRun && (!W || today < shiftIso(W.from, -7) || today > W.to)) { console.log(`minneapolis: outside the season (${W && W.from} to ${W && W.to}), nothing to follow`); process.exit(0); }
    const notices = snowNotices(await getText(opt('--notices'), NOTICES, id));
    d = minneapolisDecide({ notices, now, current, season: W, told: memory.told });
    // nothing readable (the site down or the file changed shape) decides nothing; said after 1.5 hours (3 runs), then every 6 hours
    memory.fails = d.want ? 0 : (memory.fails || 0) + 1;
    console.log(`minneapolis: ${new Date(now).toISOString()}; ${notices.length} snow emergency notice(s), the City says ${d.want ? `"${d.want.state}"${d.want.from ? ` from ${d.want.from}` : ''}` : `nothing readable (${memory.fails} runs in a row)`}`
      + `${d.cause ? ` ("${d.cause.text.slice(0, 120)}")` : ''}; the switch says "${d.was}"${d.change ? ': switching' : ': no change'}${d.season ? `; Day 1 ${d.season} is outside the season` : ''}`);
  } else {
    const today = opt('--today') || edmontonToday(), W = city.winter;
    // in season only: from a week before its first day to its last (a dry run works any day)
    if (!dryRun && (!W || today < shiftIso(W.from, -7) || today > W.to)) { console.log(`edmonton: outside the season (${W && W.from} to ${W && W.to}), nothing to follow`); process.exit(0); }
    const line = statusLine(await getText(opt('--page'), BAN_PAGE, id));
    let releases = [];
    try { releases = JSON.parse((await getText(opt('--releases'), EDMONTON_RELEASES, id)) || '[]'); } catch (e) { console.log(`edmonton: releases unreadable (${(e && e.message) || e})`); }
    // an unreadable line (the page down or redesigned) decides nothing; said after 1.5 hours (3 runs), then every 6 hours
    memory.fails = line.phase === null ? (memory.fails || 0) + 1 : 0;
    d = edmontonDecide({ line, releases: Array.isArray(releases) ? releases : [], today, current, season: W, told: memory.told });
    console.log(`edmonton: ${today}; the page says ${line.phase === null ? `nothing readable (${memory.fails} runs in a row)` : `"${line.text}" (phase ${line.phase})`}, ${releases.length} releases; `
      + `the switch says "${d.was}", the City says ${d.want ? `"${d.want.state}"${d.want.from ? ` from ${d.want.from}` : ''}` : 'nothing new'}${d.change ? ': switching' : ': no change'}`
      + `${d.season ? `; a ban from ${d.season} is outside the season` : ''}${d.news.length ? `; ${d.news.length} Phase 2 release(s)` : ''}`);
  }
  let commit = null, failure = null;
  if (d.change) {
    const out = switchTo(d.want.state, { from: d.want.from, reason: d.want.reason, city });
    const message = id === 'edmonton' ? edmontonCommit(d) : id === 'minneapolis' ? minneapolisCommit(d) : commitMessage(d);
    if (dryRun) console.log(`dry run, not written: ${file} ${JSON.stringify(out)}\ndry run, not committed or pushed:\n${message}`);
    else {
      try {
        fs.writeFileSync(ROOT + file, JSON.stringify(out, null, 1) + '\n');
        commit = commitAndPush(message, file, id);
        console.log(`${id}: pushed ${commit}: ${message.split('\n')[0]}`);
      } catch (e) { failure = (e && e.message) || String(e); console.log(`${id}: not pushed (${failure})`); }
    }
  }
  const msg = (id === 'edmonton' ? edmontonEmail : id === 'minneapolis' ? minneapolisEmail : switchEmail)(d, { commit, failure, dryRun, season: city.winter });
  if (msg && dryRun) console.log(`dry run, not sent:\n${msg.subject}\n\n${msg.text}`);
  else if (msg) {
    const rcpts = String(process.env.WATCH_TO || '').split(',').map((s) => s.trim()).filter(Boolean);
    const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
    if (!GMAIL_USER || !GMAIL_APP_PASSWORD || !rcpts.length) throw new Error('sending needs GMAIL_USER, GMAIL_APP_PASSWORD and WATCH_TO');
    await sendEml(buildEml({ from: `CURB winter switch <${GMAIL_USER}>`, to: rcpts, ...msg }), { user: GMAIL_USER, password: GMAIL_APP_PASSWORD, rcpts });
    console.log(`${id}: emailed "${msg.subject}"`);
  }
  memory.told = [...new Set([...d.told, ...memory.told])].slice(0, KEEP);
  remember();
  if (failure) process.exit(1);
  if ((id === 'edmonton' || id === 'minneapolis') && memory.fails % 12 === 3) process.exit(1);
}
