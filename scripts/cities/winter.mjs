#!/usr/bin/env node
// Switches a city's winter rule (city.json `winter`: Madison's alternate side parking) on, off or paused, in
// data/<id>/winter.json: the file its page reads before drawing (lib/city.js) and the alert server reads for its pushes
// (lib/cities.js). Nothing changes on curb.guide until the file is committed and deployed.
//
//   node scripts/cities/winter.mjs madison on [--from YYYY-MM-DD] [--reason "Madison called its first plowing."]
//   node scripts/cities/winter.mjs madison paused [--reason "…"]
//   node scripts/cities/winter.mjs madison waiting
//
// A declared sequence of days (city.json winter.sequence: Minneapolis's snow emergency) is switched on from its Day 1, --from (by
// default today), and back to waiting when the City ends it; scripts/cities/winter-switch.mjs minneapolis does both by itself.
//
// on: enforced from the night whose window falls on --from (the morning's date, as the ordinance counts them); by default
// the coming night (tonight's window, or this morning's while it is still open), or the season's first if that is later.
// Watches with the rule get one "starts tonight" push (the reason, then which side to park on) until that first night is
// over, then the night push of every night their side closes. paused / waiting: no winter pushes, and the page says so.
//
// A city whose City calls each night (city.json winter.nightly: Ottawa, Sherbrooke, Trois-Rivières) is followed by the night
// parking refresh (api/winter-refresh.js, every 15 minutes); a night set here, by hand, wins over it (lib/winter-sources.js
// mergeNights), and `clear` hands the night back to it. A night is named by the date its window starts on (Sherbrooke's and
// Trois-Rivières's by the morning, Ottawa's overnight ban by its evening):
//
//   node scripts/cities/winter.mjs trois-rivieres night 2026-12-09 on --zones A,C [--words "8 décembre : zones A et C"]
//   node scripts/cities/winter.mjs ottawa night 2027-01-15 on --window overnight
//   node scripts/cities/winter.mjs sherbrooke night 2026-12-09 lifted
//   node scripts/cities/winter.mjs sherbrooke night 2026-12-09 clear
//   node scripts/cities/winter.mjs sherbrooke paused [--reason "…"]   ·   node scripts/cities/winter.mjs sherbrooke resume
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import '../../lib/sweep-core.js';
import '../../lib/city.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** The morning date ("YYYY-MM-DD") of the night people are in at `now`, in the city's time zone: today's until the
 *  window ends, then tomorrow's (lib/city.js winterNight). */
export const comingNight = (now, city) => globalThis.makeCity(city).winterNight(now).iso;

/** The switch file's content for a state, or throws on a bad request. */
export function switchTo(state, { from, reason, now = Date.now(), city }) {
  if (!['on', 'paused', 'waiting'].includes(state)) throw new Error(`state must be on, paused or waiting, not "${state}"`);
  if (!city || !city.winter) throw new Error('this city has no winter rule (city.json winter)');
  if (city.winter.nightly) throw new Error('this city\'s City calls each night: set a night with `night <date> on|lifted|pending|clear`, or `paused` / `resume`');
  const out = { state };
  if (state === 'on') {
    // a declared sequence of days (Minneapolis's snow emergency) is named by its Day 1, by default the day it is declared
    const coming = city.winter.sequence ? new Intl.DateTimeFormat('en-CA', { timeZone: city.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now))
      : comingNight(now, city);
    out.from = from || (coming < city.winter.from ? city.winter.from : coming);   // switched on early: from the season's first night
    if (!/^\d{4}-\d{2}-\d{2}$/.test(out.from)) throw new Error(`--from must be YYYY-MM-DD, not "${out.from}"`);
    if (out.from < city.winter.from || out.from > city.winter.to) throw new Error(`--from ${out.from} is outside the season (${city.winter.from} to ${city.winter.to})`);
  }
  if (state !== 'waiting') out.at = new Date(now).toISOString();
  if (reason) out.reason = String(reason).trim().slice(0, 140);
  return out;
}

const shiftIso = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** A per night city's file with one night set by hand (on, lifted or pending; its zones or windows, the City's words), or
 *  cleared (handed back to the refresh); nights set by hand more than a week before `now` are dropped. Throws on a bad request. */
export function setNight(file, { iso, state, zones, windows, words, now = Date.now(), city }) {
  const N = city && city.winter && city.winter.nightly;
  if (!N) throw new Error('this city has no per night winter rule (city.json winter.nightly)');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) throw new Error(`the night must be YYYY-MM-DD (the date its window starts on), not "${iso}"`);
  if (iso < city.winter.from || iso > city.winter.to) throw new Error(`${iso} is outside the season (${city.winter.from} to ${city.winter.to})`);
  if (!['on', 'lifted', 'pending', 'clear'].includes(state)) throw new Error(`a night is on, lifted, pending or clear, not "${state}"`);
  const z = zones ? String(zones).toUpperCase().split(/[,\s]+/).filter(Boolean) : [], w = windows ? String(windows).split(/[,\s]+/).filter(Boolean) : [];
  for (const x of z) if (!(N.zones || []).includes(x)) throw new Error(`no zone "${x}" here (${(N.zones || []).join(', ') || 'this city has no zones'})`);
  for (const x of w) if (!Object.keys(N.windows || {}).includes(x)) throw new Error(`no window "${x}" here (${Object.keys(N.windows || {}).join(', ') || 'this city has one window'})`);
  const today = new Date(now).toISOString().slice(0, 10), nights = {};
  for (const [k, v] of Object.entries((file && file.nights) || {})) if (k >= shiftIso(today, -7) && k !== iso) nights[k] = v;
  if (state !== 'clear') nights[iso] = { state, ...(z.length ? { zones: [...new Set(z)].sort() } : {}), ...(w.length ? { windows: [...new Set(w)] } : {}),
    ...(words ? { words: String(words).trim().slice(0, 240) } : {}), at: new Date(now).toISOString(), hand: true };
  return { ...(file && file.state === 'paused' ? { state: 'paused', ...(file.reason ? { reason: file.reason } : {}), ...(file.at ? { at: file.at } : {}) } : {}),
    nights: Object.fromEntries(Object.entries(nights).sort(([a], [b]) => a.localeCompare(b))) };
}
/** A per night city paused by hand (nothing applies, the page says so), or resumed. */
export function pauseNights(file, { pause, reason, now = Date.now() }) {
  const nights = (file && file.nights) || {};
  return pause ? { state: 'paused', at: new Date(now).toISOString(), ...(reason ? { reason: String(reason).trim().slice(0, 140) } : {}), nights } : { nights };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [id, state, ...rest] = process.argv.slice(2);
  const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  if (!id || !state) { console.error('usage: node scripts/cities/winter.mjs <id> on|paused|waiting [--from YYYY-MM-DD] [--reason "…"]\n       node scripts/cities/winter.mjs <id> night YYYY-MM-DD on|lifted|pending|clear [--zones A,C] [--window overnight] [--words "…"]   (per night cities)\n       node scripts/cities/winter.mjs <id> paused|resume [--reason "…"]   (per night cities)'); process.exit(2); }
  const city = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8'));
  if (city.winter && city.winter.nightly) {
    const f = `${ROOT}data/${id}/winter.json`, file = JSON.parse(fs.readFileSync(f, 'utf8'));
    const out = state === 'night' ? setNight(file, { iso: rest[0], state: rest[1], zones: opt('--zones'), windows: opt('--window'), words: opt('--words'), city })
      : state === 'paused' || state === 'resume' ? pauseNights(file, { pause: state === 'paused', reason: opt('--reason') })
        : switchTo(state, { city });
    fs.writeFileSync(f, JSON.stringify(out, null, 1) + '\n');
    console.error(`[winter] data/${id}/winter.json: ${JSON.stringify(out)}. Commit and push it: a night set by hand wins over the City's source once deployed.`);
    process.exit(0);
  }
  const out = switchTo(state, { from: opt('--from'), reason: opt('--reason'), city });
  fs.writeFileSync(`${ROOT}data/${id}/winter.json`, JSON.stringify(out, null, 1) + '\n');
  console.error(`[winter] data/${id}/winter.json: ${JSON.stringify(out)}. Commit and push it: the page and the alerts follow the deploy.`);
}
