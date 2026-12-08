#!/usr/bin/env node
// Emails the owner when the night parking refresh stops (owner pick 2026-12-08: "Private email if it stops", rather than the
// monitor's public issues). The refresh (api/winter-refresh.js, Vercel Cron every 15 minutes, November to April) records each
// run and each City's source in curb:cron `winter`, which /api/send-notifications?status=1 returns (Bearer CRON_SECRET, read
// only, no sends). A problem: no run for an hour, or a source unread for an hour (Ottawa, Sherbrooke, Trois-Rivières; the map
// and the alerts keep its last good nights meanwhile). One email when a problem starts, one when it clears. Run by
// .github/workflows/winter-watch.yml every 30 minutes.
//
//   node scripts/cities/winter-refresh-check.mjs --seen .winter-watch/seen-refresh.json [--dry-run] [--test]
//
// --seen: the problems already emailed and how many status reads failed in a row (Actions cache). --dry-run: print the email,
// send and remember nothing; with it, --status <file> reads a saved ?status=1 answer and --now <ISO time> judges as of then.
// --test: email a sample now. Needs CRON_SECRET; sending needs GMAIL_USER, GMAIL_APP_PASSWORD and WATCH_TO, like the watch.
import fs from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildEml, sendEml } from '../weekly/send.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const LATE_MIN = 60;   // four missed runs
const SITE = process.env.MONITOR_SITE || 'https://curb.guide';

/** The refresh's months, from its Vercel Cron schedule ("*\/15 * * 11,12,1,2,3,4 *" → [11, 12, 1, 2, 3, 4]). */
export function cronMonths(vercel) {
  const c = ((vercel && vercel.crons) || []).find((x) => x.path === '/api/winter-refresh');
  const f = c && c.schedule.trim().split(/\s+/)[3];
  if (!f) return [];
  return f === '*' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : f.split(',').map(Number);
}
/** Whether the refresh has been scheduled for at least LATE_MIN at `now` (Vercel Cron runs in UTC). */
export function scheduled(now, months) {
  const d = new Date(now), m = d.getUTCMonth() + 1;
  if (!months.includes(m)) return false;
  if (months.includes(m === 1 ? 12 : m - 1)) return true;
  return now - Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) >= LATE_MIN * 6e4;   // the season's first hour: no run due yet
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Dec 8, 5:00 PM UTC" */
export function utc(iso) {
  const d = new Date(iso), h = d.getUTCHours();
  return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} UTC`;
}

/** What's wrong at `now`, from the ?status=1 answer's `winter` record: [{ key, text }], empty when all is well. names: id →
 *  the city's name. */
export function refreshProblems(winter, now, names = {}) {
  const late = (iso) => !iso || now - Date.parse(iso) > LATE_MIN * 6e4;
  if (!winter || !winter.at) return [{ key: 'run', text: 'The night parking refresh has no run on record.' }];
  if (late(winter.at)) return [{ key: 'run', text: `The night parking refresh last ran ${utc(winter.at)}. It runs every 15 minutes: check the cron jobs of CURB's Vercel project and the logs of api/winter-refresh.js.` }];
  const out = [];
  for (const [id, c] of Object.entries(winter.cities || {})) {
    if (!c || c.ok !== false || !late(c.lastOk)) continue;
    out.push({ key: 'source:' + id, text: `${names[id] || id}: the City's source hasn't been read ${c.lastOk ? `since ${utc(c.lastOk)}` : 'yet'} (${c.fails} tries in a row; the last said: ${c.error || 'nothing'}). The map and the alerts keep its last good nights. See lib/winter-sources.js and docs/multi-city/${id}.md.` });
  }
  return out;
}

/** The email for this run, or null: the problems that started, and those that cleared. open: key → when it was emailed. */
export function refreshEmail(problems, open = {}, names = {}) {
  const started = problems.filter((p) => !open[p.key]), keys = new Set(problems.map((p) => p.key));
  const cleared = Object.keys(open).filter((k) => !keys.has(k))
    .map((k) => (k === 'run' ? 'The night parking refresh runs again.' : `${names[k.slice(7)] || k.slice(7)}: the City's source is read again.`));
  if (!started.length && !cleared.length) return null;
  const subject = started.length ? (started[0].key === 'run' ? 'CURB night parking refresh stopped' : `CURB night parking refresh: ${started.length === 1 ? 'a City\'s source is unread' : `${started.length} sources unread`}`)
    : 'CURB night parking refresh is back';
  const parts = [...started.map((p) => p.text), ...cleared];
  const text = `${parts.join('\n\n')}\n\nCURB night refresh check, ${SITE}/api/send-notifications?status=1 (needs CRON_SECRET)`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const html = parts.map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('') + '<p style="color:#4A4536">CURB night refresh check</p>';
  return { subject, text, html };
}

const readJSON = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } };

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const rest = process.argv.slice(2);
  const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  const dryRun = rest.includes('--dry-run'), test = rest.includes('--test'), statusFile = opt('--status');
  if ((statusFile || opt('--now')) && !dryRun) { console.error('--status and --now work only with --dry-run'); process.exit(2); }
  const now = opt('--now') ? Date.parse(opt('--now')) : Date.now();
  const seenFile = opt('--seen');
  const memory = { open: {}, fails: 0, ...(seenFile ? readJSON(seenFile, {}) : {}) };
  const remember = () => {
    if (!seenFile || dryRun || test) return;
    fs.mkdirSync(dirname(seenFile), { recursive: true });
    fs.writeFileSync(seenFile, JSON.stringify(memory));
  };
  const send = async (msg) => {
    if (dryRun) { console.log(`dry run, not sent:\n${msg.subject}\n\n${msg.text}`); return; }
    const rcpts = String(process.env.WATCH_TO || '').split(',').map((s) => s.trim()).filter(Boolean);
    const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
    if (!GMAIL_USER || !GMAIL_APP_PASSWORD || !rcpts.length) throw new Error('sending needs GMAIL_USER, GMAIL_APP_PASSWORD and WATCH_TO');
    await sendEml(buildEml({ from: `CURB night refresh check <${GMAIL_USER}>`, to: rcpts, ...msg }), { user: GMAIL_USER, password: GMAIL_APP_PASSWORD, rcpts });
    console.log(`nights: emailed "${msg.subject}"`);
  };
  if (test) {
    await send({ subject: 'Test: the CURB night refresh check can reach you', text: 'A test of the night parking refresh check. Nothing is wrong.', html: '<p>A test of the night parking refresh check. Nothing is wrong.</p>' });
    process.exit(0);
  }
  if (!scheduled(now, cronMonths(readJSON(ROOT + 'vercel.json', {})))) { console.log('nights: the refresh is not scheduled now, nothing to check'); process.exit(0); }
  let status = null;
  try {
    if (statusFile) status = JSON.parse(fs.readFileSync(statusFile, 'utf8'));
    else {
      if (!process.env.CRON_SECRET) throw new Error('CRON_SECRET not set');
      const r = await fetch(`${SITE}/api/send-notifications?status=1`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}`, 'user-agent': 'CURB night refresh check' }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      status = await r.json();
    }
  } catch (e) { console.log(`nights: status unreadable (${(e && e.message) || e})`); }
  if (!status || !status.ok) {
    // the site or the status is down: the monitor covers the site; say so here after 1.5 hours (3 runs), then every 6 hours
    memory.fails = (memory.fails || 0) + 1;
    remember();
    console.log(`nights: no status read (${memory.fails} runs in a row)`);
    process.exit(memory.fails % 12 === 3 ? 1 : 0);
  }
  memory.fails = 0;
  const ids = Object.keys((status.winter && status.winter.cities) || {});
  const names = Object.fromEntries(ids.map((id) => [id, readJSON(`${ROOT}data/${id}/city.json`, {}).name || id]));
  const problems = refreshProblems(status.winter, now, names);
  console.log(`nights: last run ${status.winter && status.winter.at ? utc(status.winter.at) : 'none'}; ${problems.length ? problems.map((p) => p.key).join(', ') : 'all well'}`);
  const msg = refreshEmail(problems, memory.open, names);
  if (msg) await send(msg);
  memory.open = Object.fromEntries(problems.map((p) => [p.key, memory.open[p.key] || new Date(now).toISOString()]));
  remember();
}
