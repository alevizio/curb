#!/usr/bin/env node
// Watches a city's news for the announcement that turns its winter rule on (Madison: a declared snow emergency or its
// first general plowing; Toronto: a Major Snowstorm Condition declared, and the release that ends it; Calgary: a snow route
// parking ban declared or lifted, on the status card on calgary.ca/snow or in a newsroom release), and emails the owner
// so the switch (data/<id>/winter.json, scripts/cities/winter.mjs) flips the same day. Run by
// .github/workflows/winter-watch.yml in season (Madison every two hours, Toronto and Calgary every 30 minutes); it never
// flips the switch.
//
//   node scripts/cities/winter-watch.mjs madison|toronto|calgary --seen .winter-watch/seen.json [--dry-run] [--test]
//
// --seen: the announcements already emailed (kept between runs in the Actions cache), so each is emailed once.
// --dry-run: print the email, send nothing, remember nothing. --test: email a sample notice now (to check delivery).
// --listing <file> --today YYYY-MM-DD: read a saved news page as of that day (with --dry-run: a past storm, offline but for
// the releases' leads). Calgary: --listing is a saved snow page (or the City's card alone), --feed a saved newsroom feed.
// Sending needs GMAIL_USER, GMAIL_APP_PASSWORD and WATCH_TO (comma separated), like the weekly report.
import fs from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildEml, sendEml } from '../weekly/send.mjs';
import { statusCard, banNews, SNOW_PAGE, NEWS_RSS } from './calgary.mjs';
import { statusLine, banRelease, BAN_PAGE as EDMONTON_PAGE } from './edmonton.mjs';

// Edmonton's Media Releases open data (r9z6-7mh8), newest first: every parking ban has a release with its headline
export const EDMONTON_RELEASES = 'https://data.edmonton.ca/resource/r9z6-7mh8.json?$select=date_issued,headline,release_url&$order=date_issued%20DESC&$limit=25';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
// Per city: its news listing and the words of an announcement worth a look. Over-matching costs an email; missing one
// costs a night of alerts, so the words are broad (a reminder about winter parking also matches).
export const WATCH = {
  madison: { name: 'Madison', site: 'https://www.cityofmadison.com', news: 'https://www.cityofmadison.com/news',
    words: /snow emergenc|general plow|plowing operation|alternate side|winter parking/i,
    reason: 'Madison declared a snow emergency.' },
  // toronto.ca/news lists releases as a table (absolute links, "Feb 10, 2026"); each one worth a look is read for its lead
  // (the page's description), which says whether it declares a Major Snowstorm Condition or ends one. Every winter from
  // 2022 to 2026 the City said both in releases like these (scripts/cities/winter-watch.test.mjs has them).
  toronto: { name: 'Toronto', site: 'https://www.toronto.ca', news: 'https://www.toronto.ca/news/',
    words: /snow ?storm|snow route|major snow|snow event|winter storm/i,
    reason: 'Toronto declared a Major Snowstorm Condition.',
    items: tableItems, classify: (item) => snowstormKind(item.title, item.lead), mail: torontoEmail },
  // calgary.ca/snow shows one of two status cards ("Parking ban not declared" / "Parking ban declared": statusCard() in
  // calgary.mjs), emailed when it changes; the newsroom's RSS releases about a ban (banNews()) are emailed as they appear.
  // Whether the card turns at the announcement (a day or two ahead) or when the ban starts is not known yet.
  calgary: { name: 'Calgary', site: 'https://www.calgary.ca', news: SNOW_PAGE, feed: NEWS_RSS,
    words: /snow route|parking ban/i,
    reason: 'Calgary declared a snow route parking ban.', mail: calgaryEmail },
  // edmonton.ca's seasonal parking ban page has one status line ("There is no parking ban in effect at this time.": statusLine()
  // in edmonton.mjs), emailed when its phase changes; the City's Media Releases open data, a headline for every ban
  // (banRelease()), is emailed as releases appear. CURB maps the Phase 1 ban only (major roads and bus routes); a Phase 2 ban
  // (residential roads) is emailed as news. Added 2026-12-08 with the Edmonton preview: nothing else watched its switch.
  edmonton: { name: 'Edmonton', site: 'https://www.edmonton.ca', news: EDMONTON_PAGE, releases: EDMONTON_RELEASES,
    reason: 'Edmonton declared a Phase 1 parking ban.', mail: edmontonEmail },
};
const DAYS_BACK = 3;   // a notice older than this is not news any more (and a lost cache can't resend old ones)
const KEEP = 200;      // announcements remembered

/** The news listing's items: { href, date, title }, newest first as the page lists them. */
export function newsItems(html) {
  const out = [], seen = new Set();
  for (const m of String(html).matchAll(/<a\s[^>]*href="(\/news\/(\d{4}-\d{2}-\d{2})\/[^"#?]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const title = m[3].replace(/<[^>]+>/g, ' ').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
      .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    if (!title || seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ href: m[1], date: m[2], title });
  }
  return out;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const plain = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/&#0?39;|&apos;|&#8217;|&rsquo;/g, "'").replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
  .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;| /g, ' ').replace(/&#8211;|&ndash;/g, '–').replace(/&hellip;/g, '…').replace(/\s+/g, ' ').trim();
/** A "Feb 10, 2026" or "February 10, 2026" date → "2026-02-10", or null. */
export function isoDate(s) {
  const m = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})$/.exec(String(s).trim());
  const mo = m && MONTHS.indexOf(m[1].toLowerCase());
  return m && mo >= 0 ? `${m[3]}-${String(mo + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}` : null;
}
/** toronto.ca's news listing (a table: link and title, date, type) → { href, date, title, type }, newest first. */
export function tableItems(html) {
  const out = [], seen = new Set();
  for (const m of String(html).matchAll(/<td>\s*<a\s[^>]*href="(https:\/\/www\.toronto\.ca\/news\/[^"#?]+)"[^>]*>([\s\S]*?)<\/a>\s*<\/td>\s*<td>([^<]*)<\/td>\s*<td>([^<]*)<\/td>/g)) {
    const date = isoDate(plain(m[3])), title = plain(m[2]);
    if (!date || !title || seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ href: m[1], date, title, type: plain(m[4]) });
  }
  return out;
}
const NEWS_HEAD = /^News Release\s+[A-Za-z]+ \d{1,2}, \d{4}\s*/;   // the line a release's lead starts with
/** A release page's lead: its description, the first lines of the release ("News Release January 15, 2026 The City ..."). */
export const releaseLead = (html) => { const m = /<meta name="description" content="([^"]*)"/.exec(String(html)); return m ? plain(m[1]).replace(NEWS_HEAD, '') : ''; };
/** What a Toronto release says of a Major Snowstorm Condition, by its title, then its lead: 'declared', 'ended', or
 *  'mentions' (snow routes or a storm, neither declared nor ended). */
export function snowstormKind(title, lead = '') {
  title = plain(title); lead = plain(lead).replace(NEWS_HEAD, '');
  const ended = (s) => /\b(declarations?|condition)\b[^.]{0,120}?\b(end|ends|ending|ended|lifted|cancell?ed|terminated)\b/i.test(s);
  const declared = (s) => /\b(declares?|declaring|declared|activates?|activating)\b[^.]{0,100}?\bmajor snow ?storm condition/i.test(s)
    || /\bmajor snow ?storm condition\b[^.]{0,80}?\bdeclared\s*$/i.test(s);
  const declaredLead = (s) => /\b(is declaring|has declared|declares|declaring a|declared a)\b[^.]{0,100}?\bmajor snow ?storm condition/i.test(s);
  if (ended(title)) return 'ended';
  if (declared(title)) return 'declared';
  if (ended(lead.split('.')[0] + '.')) return 'ended';
  if (declaredLead(lead.split('.')[0] + '.')) return 'declared';
  return 'mentions';
}

/** The items to email: worth a look, recent, and not emailed yet. */
export function toEmail(items, { words, today, seen = [] }) {
  const since = new Date(Date.parse(today + 'T12:00:00Z') - DAYS_BACK * 864e5).toISOString().slice(0, 10);
  return items.filter((i) => i.date >= since && !seen.includes(i.href) && words.test(i.title + ' ' + i.href));
}

/** The email: subject, plain text and HTML. */
export function email(city, items, { site, state }) {
  const flip = `node scripts/cities/winter.mjs ${city.id} on --reason "${city.reason}"`;
  const subject = items.length === 1 ? `${city.name}: ${items[0].title}` : `${city.name}: ${items.length} winter parking notices`;
  const lines = items.map((i) => `${i.title} (${i.date})\n${site}${i.href}`);
  const text = `The City of ${city.name} posted:\n\n${lines.join('\n\n')}\n\n`
    + `CURB's switch says "${state}". If this turns alternate side parking on, tell Claude "${city.name} winter on", or run\n`
    + `${flip}\nthen commit and push data/${city.id}/winter.json: the page and the alerts follow the deploy.\n\nCURB winter watch, curb.guide/${city.id}`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const html = `<p>The City of ${esc(city.name)} posted:</p><ul>${items.map((i) => `<li><a href="${esc(site + i.href)}">${esc(i.title)}</a> (${esc(i.date)})</li>`).join('')}</ul>`
    + `<p>CURB's switch says <b>${esc(state)}</b>. If this turns alternate side parking on, tell Claude "${esc(city.name)} winter on", or run</p>`
    + `<pre>${esc(flip)}</pre><p>then commit and push <code>data/${esc(city.id)}/winter.json</code>: the page and the alerts follow the deploy.</p>`
    + `<p style="color:#4A4536">CURB winter watch, <a href="https://curb.guide/${esc(city.id)}">curb.guide/${esc(city.id)}</a></p>`;
  return { subject, text, html };
}

/** Toronto's email: what each release says (declared, ended, or a mention), and the command for the switch. */
export function torontoEmail(city, items, { state }) {
  const kinds = new Set(items.map((i) => i.kind));
  const on = `node scripts/cities/winter.mjs ${city.id} on --reason "${city.reason}"`, off = `node scripts/cities/winter.mjs ${city.id} waiting`;
  const head = kinds.has('declared') ? 'Toronto declared a Major Snowstorm Condition' : kinds.has('ended') ? 'Toronto ended its Major Snowstorm Condition'
    : 'Toronto mentions snow routes';
  const subject = items.length === 1 ? `${head}: ${items[0].title}` : `${head} (${items.length} releases)`;
  const said = { declared: 'Declares a Major Snowstorm Condition.', ended: 'Ends the Major Snowstorm Condition.', mentions: 'Mentions snow routes or a storm; declares and ends nothing, as CURB reads it.' };
  const lines = items.map((i) => `${i.title} (${i.date})\n${i.href}\n${said[i.kind] || said.mentions}${i.lead ? `\n"${i.lead}"` : ''}`);
  const what = kinds.has('declared')
    ? `To turn the snow route rule on, tell Claude "Toronto winter on", or run\n${on}\n(add --from YYYY-MM-DD when it starts on a later day)`
    : kinds.has('ended') ? `To turn the snow route rule off, tell Claude "Toronto winter off", or run\n${off}` : 'Nothing to switch unless a release declares or ends one.';
  const text = `The City of Toronto posted:\n\n${lines.join('\n\n')}\n\nCURB's switch says "${state}". ${what}\nthen commit and push data/${city.id}/winter.json: the page and the alerts follow the deploy.\n\nCURB winter watch, curb.guide/${city.id}`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const html = `<p>The City of Toronto posted:</p><ul>${items.map((i) => `<li><a href="${esc(i.href)}">${esc(i.title)}</a> (${esc(i.date)})<br><b>${esc(said[i.kind] || said.mentions)}</b>${i.lead ? `<br>${esc(i.lead)}` : ''}</li>`).join('')}</ul>`
    + `<p>CURB's switch says <b>${esc(state)}</b>.</p><pre>${esc(what)}</pre><p>then commit and push <code>data/${esc(city.id)}/winter.json</code>: the page and the alerts follow the deploy.</p>`
    + `<p style="color:#4A4536">CURB winter watch, <a href="https://curb.guide/${esc(city.id)}">curb.guide/${esc(city.id)}</a></p>`;
  return { subject, text, html };
}

/** A newsroom RSS feed's items (Calgary's): { href, date (the city's date of its pubDate), title, lead (the description's
 *  first sentence) }, as listed. */
export function rssItems(xml, tz) {
  const out = [], seen = new Set();
  for (const m of String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = (t) => { const x = new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(m[1]); return x ? x[1].trim().replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1') : ''; };
    const href = plain(tag('link')), title = plain(tag('title')), at = Date.parse(plain(tag('pubDate')));
    if (!href || !title || !Number.isFinite(at) || seen.has(href)) continue;
    seen.add(href);
    // the first sentence: a stop before a capital or the end ("at 10 a.m. on Wednesday" goes on)
    const text = plain(tag('description')), first = /^.{20,300}?[.!?](?=\s+["“A-Z]|$)/.exec(text);
    out.push({ href, date: cityToday(tz, new Date(at)), title, lead: first ? first[0] : text.slice(0, 300) });
  }
  return out;
}

/** Calgary's notices this run: the status card when it says something new (declared; not declared after declared, which
 *  lifts it), then the newsroom's recent ban releases not emailed yet. memory: { card: the card's last reading, 'declared' or
 *  'not declared', seen }. The first reading emails only a declared ban. An unreadable card (declared null) keeps the last
 *  reading. → { items, card } */
export function calgaryNotices({ card, news, today, memory = {} }) {
  const was = memory.card, now = card.declared === true ? 'declared' : card.declared === false ? 'not declared' : null;
  const items = [];
  if (now === 'declared' && was !== 'declared') items.push({ href: SNOW_PAGE, date: today, title: card.title, lead: card.status, kind: 'declared', card: true });
  if (now === 'not declared' && was === 'declared') items.push({ href: SNOW_PAGE, date: today, title: card.title, lead: card.status, kind: 'lifted', card: true });
  for (const i of toEmail(news, { words: WATCH.calgary.words, today, seen: memory.seen || [] })) {
    const kind = banNews(i.title);
    if (kind) items.push({ ...i, kind });
  }
  return { items, card: now || was };
}

/** Calgary's email: what the card or each release says (declared, lifted, or a mention), in the City's words, and the command
 *  for the switch. */
export function calgaryEmail(city, items, { state }) {
  const kinds = new Set(items.map((i) => i.kind));
  const on = `node scripts/cities/winter.mjs ${city.id} on --reason "${city.reason}"`, off = `node scripts/cities/winter.mjs ${city.id} waiting`;
  const head = kinds.has('declared') ? 'Calgary declared a snow route parking ban' : kinds.has('lifted') ? 'Calgary lifted its snow route parking ban'
    : 'Calgary mentions its snow route parking ban';
  const subject = items.length === 1 ? `${head}: ${items[0].title}` : `${head} (${items.length} notices)`;
  const said = { declared: 'Declares a snow route parking ban.', lifted: 'Lifts the snow route parking ban.',
    mentions: 'Mentions a snow route parking ban; declares and lifts nothing, as CURB reads it.' };
  const where = (i) => (i.card ? `The status card on calgary.ca/snow now says: ${i.title}. ${i.lead}` : `${i.title} (${i.date})`);
  const lines = items.map((i) => `${where(i)}\n${i.href}${i.card ? '' : `\n${said[i.kind] || said.mentions}${i.lead ? `\n"${i.lead}"` : ''}`}`);
  const what = kinds.has('declared')
    ? `To turn the snow route ban on, tell Claude "Calgary winter on", or run\n${on}\n(add --from YYYY-MM-DD when it starts on a later day: the City announces a ban a day or two ahead, and its release says when it begins)`
    : kinds.has('lifted') ? `To turn the snow route ban off, tell Claude "Calgary winter off", or run\n${off}` : '';
  const then = `then commit and push data/${city.id}/winter.json: the page and the alerts follow the deploy.`;
  const text = `The City of Calgary posted:\n\n${lines.join('\n\n')}\n\nCURB's switch says "${state}".${what ? ` ${what}\n${then}` : ' Nothing to switch unless the card or a release declares or lifts a ban.'}\n\nCURB winter watch, curb.guide/${city.id}`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const html = `<p>The City of Calgary posted:</p><ul>${items.map((i) => `<li>${i.card ? `The status card on <a href="${esc(i.href)}">calgary.ca/snow</a> now says: <b>${esc(i.title)}</b>. ${esc(i.lead)}`
    : `<a href="${esc(i.href)}">${esc(i.title)}</a> (${esc(i.date)})<br><b>${esc(said[i.kind] || said.mentions)}</b>${i.lead ? `<br>${esc(i.lead)}` : ''}`}</li>`).join('')}</ul>`
    + `<p>CURB's switch says <b>${esc(state)}</b>.</p>${what ? `<pre>${esc(what)}</pre><p>${esc(then)}</p>` : '<p>Nothing to switch unless the card or a release declares or lifts a ban.</p>'}`
    + `<p style="color:#4A4536">CURB winter watch, <a href="https://curb.guide/${esc(city.id)}">curb.guide/${esc(city.id)}</a></p>`;
  return { subject, text, html };
}

/** Edmonton's notices this run: the ban page's status line when its phase changes (1 declared, 2 a Phase 2 ban, 0 none after a
 *  ban, which lifts it; the first reading emails only a ban), then the recent ban releases not emailed yet. line: statusLine()'s
 *  { text, phase } (phase null: unreadable, the last reading stands); releases: the dataset's rows; memory: { phase, seen }.
 *  → { items, phase } */
export function edmontonNotices({ line, releases, today, memory = {} }) {
  const was = memory.phase ?? null, now = line && line.phase != null ? line.phase : null;
  const kindOf = (phase, end) => (phase === 2 ? 'phase2' : end ? 'lifted' : 'declared');
  const items = [];
  if (now !== null && now !== was && !(now === 0 && was === null)) {
    items.push({ href: EDMONTON_PAGE, date: today, title: line.text, kind: now === 0 ? 'lifted' : kindOf(now, false), card: true });
  }
  const since = new Date(Date.parse(today + 'T12:00:00Z') - DAYS_BACK * 864e5).toISOString().slice(0, 10), seen = memory.seen || [];
  for (const r of releases || []) {
    const date = String(r.date_issued || '').slice(0, 10), b = banRelease(r.headline, r.date_issued);
    const href = r.release_url || `https://data.edmonton.ca/d/r9z6-7mh8#${date}:${r.headline}`;
    if (!b || date < since || seen.includes(href)) continue;
    items.push({ href, date, title: String(r.headline).trim(), kind: kindOf(b.phase, b.kind === 'end'), from: b.kind === 'start' ? b.date : null, time: b.time });
  }
  return { items, phase: now ?? was };
}

/** Edmonton's email: what the page or each release says (Phase 1 declared or lifted, or a Phase 2 ban), in the City's words,
 *  and the command for the switch. */
export function edmontonEmail(city, items, { state }) {
  const kinds = new Set(items.map((i) => i.kind));
  const start = items.find((i) => i.kind === 'declared' && i.from);
  const on = `node scripts/cities/winter.mjs ${city.id} on --reason "${city.reason}"${start ? ` --from ${start.from}` : ''}`, off = `node scripts/cities/winter.mjs ${city.id} waiting`;
  const head = kinds.has('declared') ? 'Edmonton declared a Phase 1 parking ban' : kinds.has('lifted') ? 'Edmonton ended its Phase 1 parking ban'
    : 'Edmonton announced a Phase 2 parking ban';
  const subject = items.length === 1 ? `${head}: ${items[0].title}` : `${head} (${items.length} notices)`;
  const said = { declared: 'Declares a Phase 1 parking ban (major roads and bus routes).', lifted: 'Ends the Phase 1 parking ban.',
    phase2: 'A Phase 2 ban (residential roads), which CURB does not map. Check whether the Phase 1 ban still holds.',
    mentions: 'Mentions a parking ban; declares and ends nothing, as CURB reads it.' };
  const where = (i) => (i.card ? `The status line on the City's parking ban page now says: ${i.title}` : `${i.title} (${i.date})`);
  const lines = items.map((i) => `${where(i)}\n${i.href}\n${said[i.kind] || said.mentions}`);
  const what = kinds.has('declared')
    ? `To turn the Phase 1 ban on, tell Claude "Edmonton winter on", or run\n${on}${start && start.time ? `\n(the release says it takes effect ${start.from} at ${start.time})` : ''}`
    : kinds.has('lifted') ? `To turn the Phase 1 ban off, tell Claude "Edmonton winter off", or run\n${off}` : '';
  const then = `then commit and push data/${city.id}/winter.json: the page and the alerts follow the deploy.`;
  const text = `The City of Edmonton posted:\n\n${lines.join('\n\n')}\n\nCURB's switch says "${state}".${what ? ` ${what}\n${then}` : ' Nothing to switch unless the page or a release declares or ends a Phase 1 ban.'}\n`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const html = `<p>The City of Edmonton posted:</p><ul>${items.map((i) => `<li>${i.card ? `The status line on <a href="${esc(i.href)}">the City's parking ban page</a> now says: <b>${esc(i.title)}</b>`
    : `<a href="${esc(i.href)}">${esc(i.title)}</a> (${esc(i.date)})`}<br><b>${esc(said[i.kind] || said.mentions)}</b></li>`).join('')}</ul>`
    + `<p>CURB's switch says <b>${esc(state)}</b>.</p>${what ? `<pre>${esc(what)}</pre><p>${esc(then)}</p>` : '<p>Nothing to switch unless the page or a release declares or ends a Phase 1 ban.</p>'}`
    + `<p style="color:#4A4536">CURB winter watch, <a href="https://curb.guide/${esc(city.id)}">curb.guide/${esc(city.id)}</a></p>`;
  return { subject, text, html };
}

// The city's date today, "YYYY-MM-DD".
const cityToday = (tz, now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
const readJSON = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } };

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [id, ...rest] = process.argv.slice(2);
  const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  const dryRun = rest.includes('--dry-run'), test = rest.includes('--test');
  const watch = WATCH[id];
  if (!watch) { console.error(`usage: node scripts/cities/winter-watch.mjs <${Object.keys(WATCH).join('|')}> --seen <file> [--dry-run] [--test]`); process.exit(2); }
  const city = { id, ...watch }, cfg = readJSON(`${ROOT}data/${id}/city.json`, {});
  const state = readJSON(`${ROOT}data/${id}/winter.json`, {}).state || 'waiting';
  // --listing <file> reads a saved news page instead (with --today, the date it was saved: a dry run of a past storm)
  const listing = opt('--listing'), today = (listing && opt('--today')) || cityToday(cfg.tz || 'America/Chicago');
  const W = cfg.winter;
  // in season only: from a week before its first night to its last (a test or a dry run works any day)
  const opens = W && new Date(Date.parse(W.from + 'T12:00:00Z') - 7 * 864e5).toISOString().slice(0, 10);
  if (!test && !dryRun && (!W || today < opens || today > W.to)) { console.log(`${id}: outside the season (${opens} to ${W && W.to}), nothing to watch`); process.exit(0); }

  const seenFile = opt('--seen');
  const memory = seenFile ? readJSON(seenFile, { seen: [], fails: 0 }) : { seen: [], fails: 0 };
  // a real check keeps what it emailed and how many reads failed in a row; a test or a dry run keeps nothing
  const remember = () => {
    if (!seenFile || dryRun || test) return;
    fs.mkdirSync(dirname(seenFile), { recursive: true });
    fs.writeFileSync(seenFile, JSON.stringify(memory));
  };
  let items, cardFailed = false;
  // a saved copy (a dry run of a past storm) or the live page; '' when it can't be read (each branch decides what that means)
  const getText = async (file, url) => {
    try {
      if (file) return fs.readFileSync(file, 'utf8');
      const r = await fetch(url, { headers: { 'user-agent': 'CURB winter watch (curb.guide)' }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.text();
      console.log(`${id}: ${url} answered HTTP ${r.status}`);
    } catch (e) { console.log(`${id}: ${url} unreachable (${(e && e.message) || e})`); }
    return '';
  };
  if (test) items = [{ href: watch.items || watch.feed || watch.releases ? watch.news : '/news', date: today, title: 'Test: the CURB winter watch can reach you', kind: 'mentions' }];
  else if (watch.releases) {
    // Edmonton: the status line on its ban page, and the Media Releases dataset (--listing, --releases: saved copies)
    const line = statusLine(await getText(listing, watch.news));
    let releases = [];
    try { releases = JSON.parse((await getText(opt('--releases'), watch.releases)) || '[]'); } catch (e) { console.log(`${id}: releases unreadable (${(e && e.message) || e})`); }
    // an unreadable line (the page down or redesigned) is said after 1.5 hours (3 runs), then every 6 hours; releases still count
    cardFailed = line.phase === null;
    memory.fails = cardFailed ? (memory.fails || 0) + 1 : 0;
    const got = edmontonNotices({ line, releases: Array.isArray(releases) ? releases : [], today, memory });
    items = got.items;
    if (got.phase !== null) memory.phase = got.phase;
    console.log(`${id}: status line ${cardFailed ? `unreadable (${memory.fails} runs in a row)` : `"${line.text}" (phase ${line.phase})`}, ${releases.length} releases, `
      + `${items.length} to email${items.map((i) => ` [${i.kind}] ${i.title}`).join('')}`);
  }
  else if (watch.feed) {
    // Calgary: the status card on its snow page, and the newsroom's feed (--listing, --feed: saved copies)
    const card = statusCard(await getText(listing, watch.news)), news = rssItems(await getText(opt('--feed'), watch.feed), cfg.tz);
    // an unreadable card (the page down or redesigned) is said after 1.5 hours (3 runs), then every 6 hours; the feed still counts
    cardFailed = card.declared === null;
    memory.fails = cardFailed ? (memory.fails || 0) + 1 : 0;
    const got = calgaryNotices({ card, news, today, memory });
    items = got.items;
    if (got.card) memory.card = got.card;
    console.log(`${id}: card ${cardFailed ? `unreadable (${memory.fails} runs in a row)` : `"${card.status}" (${card.fragment})`}, ${news.length} newsroom items, `
      + `${items.length} to email${items.map((i) => ` [${i.kind}] ${i.title}`).join('')}`);
  }
  else {
    let found = [];
    const read = watch.items || newsItems;
    try {
      if (listing) found = read(fs.readFileSync(listing, 'utf8'));
      else {
        const r = await fetch(watch.news, { headers: { 'user-agent': 'CURB winter watch (curb.guide)' }, signal: AbortSignal.timeout(20000) });
        if (r.ok) found = read(await r.text());
      }
    } catch (e) { console.log(`${id}: news page unreachable (${(e && e.message) || e})`); }
    if (!found.length) {
      // the page is down or its layout changed: say so after 6 hours (3 runs), then once a day, not on every run
      memory.fails = (memory.fails || 0) + 1;
      remember();
      console.log(`${id}: no news items read (${memory.fails} runs in a row)`);
      process.exit(memory.fails % 12 === 3 ? 1 : 0);
    }
    memory.fails = 0;
    items = toEmail(found, { words: watch.words, today, seen: memory.seen });
    // a city whose releases say more than their titles (Toronto): read each one's lead, and what it says of the rule
    if (watch.classify) for (const i of items) {
      try {
        const r = await fetch(i.href, { headers: { 'user-agent': 'CURB winter watch (curb.guide)' }, signal: AbortSignal.timeout(20000) });
        if (r.ok) i.lead = releaseLead(await r.text());
      } catch (e) { console.log(`${id}: release unreachable, read by its title (${(e && e.message) || e})`); }
      i.kind = watch.classify(i);
    }
    console.log(`${id}: ${found.length} news items, ${items.length} to email${watch.classify ? items.map((i) => ` [${i.kind}] ${i.title}`).join('') : ''}`);
  }
  if (items.length) {
    const msg = (watch.mail || email)(city, items, { site: watch.site, state });
    const rcpts = String(process.env.WATCH_TO || '').split(',').map((s) => s.trim()).filter(Boolean);
    const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
    if (dryRun) console.log(`dry run, not sent:\n${msg.subject}\n\n${msg.text}`);
    else {
      if (!GMAIL_USER || !GMAIL_APP_PASSWORD || !rcpts.length) throw new Error('sending needs GMAIL_USER, GMAIL_APP_PASSWORD and WATCH_TO');
      await sendEml(buildEml({ from: `CURB winter watch <${GMAIL_USER}>`, to: rcpts, ...msg }), { user: GMAIL_USER, password: GMAIL_APP_PASSWORD, rcpts });
      console.log(`${id}: emailed ${items.length} notice(s)`);
    }
  }
  // Calgary's card is remembered by its reading (memory.card), not in the seen list
  memory.seen = [...items.filter((i) => !i.card).map((i) => i.href), ...memory.seen].slice(0, KEEP);
  remember();
  if (cardFailed) process.exit(memory.fails % 12 === 3 ? 1 : 0);
}
