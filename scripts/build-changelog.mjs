#!/usr/bin/env node
// Generate the changelog history from the real git commit log, grouped by date, categorized
// by conventional-commit type. Injects between the <!-- changelog:start/end --> markers in
// changelog.html (leaving the design-timelapse + chrome untouched). Run: npm run build:changelog
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

// %x09 = a tab between the fields (commit subjects don't contain tabs). A commit prepared ahead of the day it ships names that day in a
// Changelog-Date trailer (Rotterdam's and Utrecht's launch, written in December for 1 January 2027) and is listed under it.
const log = execSync("git log --no-merges --date=short --pretty='format:%ad%x09%(trailers:key=Changelog-Date,valueonly,separator=%x20)%x09%s'", { encoding: 'utf8' });

const TAGMAP = {
  feat: ['New', 'new'], data: ['Data', 'data'], fix: ['Fix', 'fix'], perf: ['Fix', 'fix'],
  redesign: ['Design', 'fix'], refactor: ['Design', 'fix'], content: ['New', 'new'], style: ['Design', 'fix'],
};
const SKIP = new Set(['chore', 'docs', 'test', 'ci', 'build']);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// A commit's scope names its city ("data(copenhagen): 2027's prices"), so its entry does too, unless the text already says it.
const CITIES = { boston: 'Boston', sf: 'San Francisco' };
for (const id of readdirSync(new URL('../data/', import.meta.url))) {
  const file = new URL(`../data/${id}/city.json`, import.meta.url);
  if (existsSync(file)) CITIES[id] = JSON.parse(readFileSync(file, 'utf8')).name;
}
const cityOf = (scope) => { const names = scope.split(/,\s*/).map((s) => CITIES[s]); return names.every(Boolean) ? names.join(' and ') : ''; };

const byDate = new Map();
for (const line of log.split('\n')) {
  const [authored, shipped, ...rest] = line.split('\t');
  if (!rest.length) continue;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(shipped) ? shipped : authored;
  const subject = rest.join('\t');
  const m = subject.match(/^(\w+)(?:\(([^)]+)\))?!?:\s*(.+)$/);
  const type = m ? m[1].toLowerCase() : 'feat';
  let text = m ? m[3] : subject;
  if (SKIP.has(type)) continue;
  let [tag, cls] = TAGMAP[type] || ['New', 'new'];
  if (/\b(ios|apns|wkwebview|xcode|app ?store|swift)\b/i.test(subject)) { tag = 'iOS'; cls = 'ios'; }
  text = text.replace(/\s*\[(?:ci|skip) (?:skip|ci)\]/gi, '').replace(/\s*\((?:WEB|ALE)-[\d-]+\)\s*$/i, '').trim();   // [ci skip] is for Xcode Cloud, not readers
  const city = cityOf(m?.[2] || '');
  text = city && !text.includes(city) ? `${city}: ${text}` : cap(text);
  if (!byDate.has(date)) byDate.set(date, []);
  byDate.get(date).push({ tag, cls, text });
}

const fmt = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// The design timelapse: the map on the day each design shipped (icons/timelapse/, 420x760 at 1x for June, 2x after).
// Desktop: a sticky phone beside the log shows the design of the dates being read. Phones: each screen sits inline
// at its date (owner, 2026-12-01: "show these images next to the change log instead of the top"). Add a frame here
// after a design change: serve that commit, screenshot it at 420x760, then npm run build:changelog.
const FRAMES = [
  ['2026-06-08', '01-2026-06-08.png'], ['2026-06-10', '02-2026-06-10.png'], ['2026-06-12', '03-2026-06-12.png'],
  ['2026-06-13', '04-2026-06-13.png'], ['2026-06-16', '05-2026-06-16.png'], ['2026-06-22', '06-2026-06-22.png'],
  ['2026-06-29', '07-2026-06-29.png'], ['2026-09-27', '08-2026-09-27.jpg'], ['2026-10-18', '09-2026-10-18.jpg'],
  ['2026-10-31', '10-2026-10-31.jpg'], ['2026-11-09', '11-2026-11-09.jpg'], ['2026-12-01', '12-2026-12-01.jpg'],
];
const dates = [...byDate.keys()].sort();
const inlineAt = new Map();   // entry date -> frames shown inline there (the first day with entries on or after the frame)
for (const [d, f] of FRAMES) {
  const at = dates.find((x) => x >= d);
  if (at) inlineAt.set(at, [...(inlineAt.get(at) || []), [d, f]]);
}
const src = (f) => `/icons/timelapse/${f}`;

let html = '';
for (const date of [...dates].reverse()) {
  html += `    <div class="entry" data-date="${date}">\n      <h2 class="date">${fmt(date)}</h2>\n`;
  for (const [d, f] of inlineAt.get(date) || [])
    html += `      <figure class="tlf"><img src="${src(f)}" alt="CURB's map on ${fmt(d)}" width="420" height="760" loading="lazy"><figcaption>The map on ${fmt(d)}</figcaption></figure>\n`;
  for (const { tag, cls, text } of byDate.get(date))
    html += `      <div class="cl"><span class="tag ${cls}">${esc(tag)}</span><p>${esc(text)}</p></div>\n`;
  html += '    </div>\n';
}
const newest = FRAMES[FRAMES.length - 1][0];
const frames = FRAMES.map(([d, f]) => `        <img src="${src(f)}" alt="" data-date="${d}" data-cap="${fmt(d)}"${d === newest ? ' class="on"' : ' loading="lazy"'}>\n`).join('');

const file = new URL('../changelog.html', import.meta.url);
let doc = readFileSync(file, 'utf8');
for (const m of ['changelog', 'frames']) {
  if (!new RegExp(`<!-- ${m}:start -->[\\s\\S]*<!-- ${m}:end -->`).test(doc)) {
    console.error(`changelog.html is missing the <!-- ${m}:start/end --> markers`); process.exit(1);
  }
}
doc = doc.replace(/<!-- changelog:start -->[\s\S]*?<!-- changelog:end -->/, `<!-- changelog:start -->\n${html}    <!-- changelog:end -->`);
doc = doc.replace(/<!-- frames:start -->[\s\S]*?<!-- frames:end -->/, `<!-- frames:start -->\n${frames}        <!-- frames:end -->`);
doc = doc.replace(/(<p class="tla-cap" id="tlCap"[^>]*>)[^<]*(<\/p>)/, `$1${fmt(newest)}$2`);
writeFileSync(file, doc);
const n = [...byDate.values()].reduce((a, b) => a + b.length, 0);
console.log(`changelog: ${n} entries across ${byDate.size} days`);
