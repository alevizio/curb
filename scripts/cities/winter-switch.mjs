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
import fs from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildEml, sendEml } from '../weekly/send.mjs';
import { readBan, localNow, switchFromBans, SODA, INPUTS } from './winnipeg.mjs';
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

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
// git's own reason: its "! [rejected]", "error:", "fatal:" or "CONFLICT" line, not the hints after it
const gitError = (e) => {
  const lines = String((e && (e.stderr || e.message)) || e).trim().split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.find((l) => /^(! \[|error:|fatal:|CONFLICT)/.test(l)) || lines.pop() || 'unknown';
};
/** Commits the switch file and pushes it to main; when another commit got there first, rebases on it and pushes once more.
 *  Never forces. Returns the short commit id; throws with the reason when it can't. */
function commitAndPush(message) {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  if (branch !== 'main') throw new Error(`on ${branch}, not main`);
  git('add', FILE);
  git('commit', '-m', message);
  try { git('push', 'origin', 'HEAD:main'); } catch (e) {
    console.log(`winnipeg: push refused (${gitError(e)}), rebasing on main and trying once more`);
    try { git('pull', '--rebase', 'origin', 'main'); } catch (e2) {
      try { git('rebase', '--abort'); } catch { /* nothing to abort */ }
      throw new Error(`the rebase on main failed: ${gitError(e2)}`);
    }
    try { git('push', 'origin', 'HEAD:main'); } catch (e3) { throw new Error(`the push failed twice: ${gitError(e3)}`); }
  }
  return git('rev-parse', '--short', 'HEAD');
}

const readJSON = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } };

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [id, ...rest] = process.argv.slice(2);
  const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  const dryRun = rest.includes('--dry-run'), bansFile = opt('--bans'), atArg = opt('--at');
  if (id !== 'winnipeg') { console.error('usage: node scripts/cities/winter-switch.mjs winnipeg --seen <file> [--dry-run] [--bans <file>] [--at YYYY-MM-DDTHH:MM]'); process.exit(2); }
  if ((bansFile || atArg) && !dryRun) { console.error('--bans and --at work only with --dry-run'); process.exit(2); }
  const city = readJSON(`${ROOT}data/winnipeg/city.json`, {}), current = readJSON(ROOT + FILE, { state: 'waiting' });
  const seenFile = opt('--seen');
  const memory = { told: [], fails: 0, ...(seenFile ? readJSON(seenFile, {}) : {}) };
  // a real run keeps what it emailed and how many reads failed in a row; a dry run keeps nothing
  const remember = () => {
    if (!seenFile || dryRun) return;
    fs.mkdirSync(dirname(seenFile), { recursive: true });
    fs.writeFileSync(seenFile, JSON.stringify(memory));
  };
  let rows = null;
  try {
    if (bansFile) rows = JSON.parse(fs.readFileSync(bansFile, 'utf8'));
    else {
      const r = await fetch(BANS_URL, { headers: { 'user-agent': 'CURB winter switch (curb.guide)' }, signal: AbortSignal.timeout(20000) });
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
  const at = atArg || localNow();
  const d = decide(rows, at, current, city.winter, memory.told);
  console.log(`winnipeg: ${rows.length} bans at ${at}; the switch says "${d.was}", the City's data says "${d.want.state}"${d.want.from ? ` from ${d.want.from}` : ''}`
    + `${d.change ? ': switching' : ': no change'}${d.season ? `; annual ban from ${d.season} is outside the season` : ''}`
    + `${d.dated.length ? `; ${d.dated.length} new dated ban(s)` : ''}${d.unknown.length ? `; ${d.unknown.length} unknown ban type(s)` : ''}`);
  let commit = null, failure = null;
  if (d.change) {
    const out = switchTo(d.want.state, { from: d.want.from, reason: d.want.reason, city });
    const message = commitMessage(d);
    if (dryRun) console.log(`dry run, not written: ${FILE} ${JSON.stringify(out)}\ndry run, not committed or pushed:\n${message}`);
    else {
      try {
        fs.writeFileSync(ROOT + FILE, JSON.stringify(out, null, 1) + '\n');
        commit = commitAndPush(message);
        console.log(`winnipeg: pushed ${commit}: ${message.split('\n')[0]}`);
      } catch (e) { failure = (e && e.message) || String(e); console.log(`winnipeg: not pushed (${failure})`); }
    }
  }
  const msg = switchEmail(d, { commit, failure, dryRun, season: city.winter });
  if (msg && dryRun) console.log(`dry run, not sent:\n${msg.subject}\n\n${msg.text}`);
  else if (msg) {
    const rcpts = String(process.env.WATCH_TO || '').split(',').map((s) => s.trim()).filter(Boolean);
    const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
    if (!GMAIL_USER || !GMAIL_APP_PASSWORD || !rcpts.length) throw new Error('sending needs GMAIL_USER, GMAIL_APP_PASSWORD and WATCH_TO');
    await sendEml(buildEml({ from: `CURB winter switch <${GMAIL_USER}>`, to: rcpts, ...msg }), { user: GMAIL_USER, password: GMAIL_APP_PASSWORD, rcpts });
    console.log(`winnipeg: emailed "${msg.subject}"`);
  }
  memory.told = [...new Set([...d.told, ...memory.told])].slice(0, KEEP);
  remember();
  if (failure) process.exit(1);
}
