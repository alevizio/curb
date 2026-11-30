// /san-francisco (san-francisco.html, built by scripts/build-sf-page.mjs): San Francisco's landing page, the same structure as
// every city's /<id>/about. The committed page must be what a fresh build makes; it is routed, in the sitemap and linked from
// /cities, /about, llms.txt and the map; its neighborhood grid links only pages that exist; its questions are its FAQPage;
// and San Francisco's other pages (/holidays, /n/, /tickets) start their breadcrumb at it.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import '../lib/sweep-core.js';
import { renderSfPage, PATH, NEXT } from './build-sf-page.mjs';
import { pagedHoods, slug } from '../lib/hoods.js';

const { HOL_DAY, HOL_NIGHT, HOL_NAMES } = globalThis;
const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const page = read('san-francisco.html');
const un = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const visible = un(page.split('<body')[1].replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' '));
const section = (id) => page.match(new RegExp(`<section class="[^"]*" id="${id}">([\\s\\S]*?)</section>`))[1];

afterEach(() => { vi.useRealTimers(); });

describe('san-francisco.html', () => {
  it('is exactly what the build makes (after changing the script, the holiday tables, site.js or site.css: npm run build:sf)', () => {
    expect(page === renderSfPage(), 'san-francisco.html: run npm run build:sf').toBe(true);
  });

  it('is routed, in the sitemap, and written by the monthly build too (build-hood-pages.mjs, which data-refresh runs)', () => {
    expect(JSON.parse(read('vercel.json')).rewrites).toContainEqual({ source: PATH, destination: '/san-francisco.html' });
    expect(read('sitemap.xml')).toContain('<loc>https://curb.guide/san-francisco</loc>');
    const hoodBuild = read('scripts/build-hood-pages.mjs');
    expect(hoodBuild).toContain("put('san-francisco.html', renderSfPage());");
    expect(hoodBuild).toContain("['https://curb.guide/san-francisco', 'weekly', '0.8', 'san-francisco.html']");
    expect(read('.github/workflows/data-refresh.yml')).toMatch(/git add [^\n]*san-francisco\.html/);
  });

  it('has a search title under 60 characters like the cities\', a description under 160, its canonical and SF\'s card', () => {
    const title = un(page.match(/<title>(.*?)<\/title>/)[1]);
    expect(title).toBe('San Francisco Street Sweeping Schedule and Rules | CURB');
    expect(title.length).toBeLessThan(60);
    expect(un(page.match(/name="description" content="(.*?)"/)[1]).length).toBeLessThanOrEqual(160);
    expect(page).toContain('<link rel="canonical" href="https://curb.guide/san-francisco">');
    expect(page).toContain('<meta property="og:image" content="https://curb.guide/og.png?v=3">');
    expect(page).not.toContain('noindex');
    expect(page).toContain('<h1 class="rise d1" style="margin-top:12px">Street sweeping&nbsp;in San&nbsp;Francisco<span class="dot">.</span></h1>');   // never "Francisco." alone on a line
  });

  it('has the cities\' sections in their order, then San Francisco\'s research before the sources', () => {
    const ids = [...page.matchAll(/<section class="wrap[^"]*" id="([a-z]+)">/g)].map((m) => m[1]);
    expect(ids).toEqual(['rules', 'neighborhoods', 'holidays', 'research', 'data']);
    const oakland = [...read('oakland/about.html').matchAll(/<section class="wrap[^"]*" id="([a-z]+)">/g)].map((m) => m[1]);
    expect(ids.filter((x) => x !== 'research')).toEqual(oakland);
  });

  it('answers its questions as FAQPage JSON-LD, word for word, under a breadcrumb CURB › Cities › San Francisco', () => {
    const ld = JSON.parse(page.match(/<script type="application\/ld\+json">\n([^\n]+)\n<\/script>/)[1]);
    const crumbs = ld['@graph'].find((x) => x['@type'] === 'BreadcrumbList');
    expect(crumbs.itemListElement.map((x) => [x.name, x.item])).toEqual([['CURB', 'https://curb.guide/'], ['Cities', 'https://curb.guide/cities'], ['San Francisco', 'https://curb.guide/san-francisco']]);
    const faq = ld['@graph'].find((x) => x['@type'] === 'FAQPage');
    const shown = [...section('rules').matchAll(/<h3>([^<]+)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)];
    expect(faq.mainEntity.map((q) => q.name)).toEqual(shown.map((m) => un(m[1])));
    expect(faq.mainEntity.length).toBeGreaterThanOrEqual(6);
    for (const [i, q] of faq.mainEntity.entries()) {
      const words = un(shown[i][2].replace(/<[^>]+>/g, '')).replace(/\s*[↗↓]$/, '').trim();
      expect(q.acceptedAnswer.text, q.name).toBe(words);
    }
    const holidays = faq.mainEntity.find((q) => q.name === 'Is there street sweeping on holidays?').acceptedAnswer.text;
    expect(holidays).toContain("except on New Year's Day, Thanksgiving and Christmas, when nothing is swept");
  });

  it('links every San Francisco neighborhood page, and only pages that exist', () => {
    const hrefs = [...section('neighborhoods').matchAll(/href="(\/n\/[^"]*)"/g)].map((m) => m[1]);
    for (const h of hrefs) expect(existsSync(new URL(h === '/n/' ? 'n/index.html' : `${h.slice(1)}.html`, ROOT)), h).toBe(true);
    const want = pagedHoods(JSON.parse(read('data/stats.json'))).map((h) => `/n/${slug(h.hood)}`);
    expect([...new Set(hrefs.filter((h) => h !== '/n/'))].sort()).toEqual(want.sort());
    expect(hrefs).toContain('/n/');
  });

  it('lists every holiday of the tables (the script shows the next ones) and links /holidays and SFMTA', () => {
    const rows = [...section('holidays').matchAll(/<tr data-iso="([^"]+)"><td><b>([^<]+)<\/b>(<small>[^<]*<\/small>)?<\/td>/g)];
    expect(rows.map((r) => r[1])).toEqual([...HOL_DAY].sort());
    for (const [, iso, name, night] of rows) {
      expect(un(name), iso).toBe(HOL_NAMES[iso]);
      expect(!!night, iso).toBe(HOL_NIGHT.has(iso));
    }
    expect(section('holidays')).toContain('<a href="/holidays">San Francisco street sweeping holidays</a>');
    expect(section('holidays')).toContain('https://www.sfmta.com/getting-around/drive-park/holiday-enforcement-schedule');
  });

  it('links the ticket research (/tickets, /about#sf) and its sources', () => {
    expect(section('research')).toContain('<a class="btn" href="/tickets">');
    expect(section('research')).toContain('href="/about#sf"');
    expect(section('data')).toContain('https://data.sf.gov/d/yhqp-riqs');
  });

  it('follows the copy rules: no dashes as punctuation, no italics', () => {
    expect(visible).not.toMatch(/[—–]|\s-\s/);
    expect(page).not.toMatch(/<(i|em)\b|font-style:italic/);
  });
});

// The page's script against a minimal DOM: the today line and the holiday rows, as the page renders them.
function runPage(nowMs) {
  vi.useFakeTimers(); vi.setSystemTime(new Date(nowMs));
  const js = page.match(/<script>\n(\(function\(\)\{\n  var H=[\s\S]*?)<\/script>/)[1];
  const rows = [...page.matchAll(/<tr data-iso="([^"]+)">/g)].map((m) => ({ dataset: { iso: m[1] }, hidden: false, cls: new Set(), classList: { add(c) { this.owner.cls.add(c); } } }));
  for (const r of rows) r.classList.owner = r;
  const els = { today: { textContent: '', hidden: true }, holtbl: { hidden: false } };
  const document = { getElementById: (id) => els[id] || null, querySelectorAll: () => rows };
  vm.runInNewContext(js, { document, Date });
  return { today: els.today, shown: rows.filter((r) => !r.hidden).map((r) => r.dataset.iso), next: rows.filter((r) => r.cls.has('next')).map((r) => r.dataset.iso), table: els.holtbl };
}

describe('san-francisco.html script', () => {
  it('on a regular day: sweeping runs on the posted schedule, and the next holidays show', () => {
    const p = runPage(Date.UTC(2026, 10, 30, 20, 0));   // Mon Nov 30 2026, noon PST
    expect(p.today.hidden).toBe(false);
    expect(p.today.textContent).toBe('Today, Monday, November 30, is not a holiday: street sweeping runs on the posted schedule. Tap your curb on the map for your side.');
    expect(p.shown).toHaveLength(NEXT);
    expect(p.shown[0]).toBe('2026-12-25');
    expect(p.next).toEqual(['2026-12-25']);
  });
  it('on a minor holiday: regular sweeping stops, holiday schedules sweep', () => {
    const p = runPage(Date.UTC(2026, 10, 11, 20, 0));   // Veterans Day
    expect(p.today.textContent).toBe('Today is Veterans Day: regular sweeping stops. Blocks with a posted holiday schedule are swept at those hours.');
    expect(p.next).toEqual(['2026-11-11']);
  });
  it('on Christmas: nothing is swept, and it uses San Francisco\'s date', () => {
    expect(runPage(Date.UTC(2026, 11, 25, 20, 0)).today.textContent).toBe('Today is Christmas: no street sweeping at all, holiday schedules included.');
    expect(runPage(Date.UTC(2026, 11, 26, 6, 0)).today.textContent).toBe('Today is Christmas: no street sweeping at all, holiday schedules included.');   // Dec 26 in UTC, 10 PM Dec 25 in SF
  });
  it('after the last listed date the table hides', () => {
    const p = runPage(Date.UTC(2029, 0, 2, 20, 0));
    expect(p.shown).toEqual([]);
    expect(p.table.hidden).toBe(true);
  });
});

describe('links to /san-francisco', () => {
  it('from /cities (San Francisco\'s How it works) and /about (its row), like every city', () => {
    expect(read('cities.html')).toMatch(/<article class="ccard" id="sf">[\s\S]*?<a href="\/san-francisco">How it works<\/a>/);
    expect(read('about.html')).toContain('<a class="ca" href="/san-francisco" aria-label="How it works in San Francisco">How it works</a>');
  });
  it('from llms.txt, San Francisco\'s line', () => {
    expect(read('llms.txt')).toMatch(/- \[San Francisco, California\]\(https:\/\/curb\.guide\/\)[^\n]*\n[^\n]*Rules in plain words: https:\/\/curb\.guide\/san-francisco\./);
  });
  it('from the map: first in the menu\'s San Francisco group ("Rules & holidays", like a city\'s) and the welcome card\'s How it works', () => {
    const home = read('index.html');
    expect(home).toMatch(/<div class="im-sec" role="presentation">San Francisco<\/div>\s*<a class="im-item" href="\/san-francisco" role="menuitem">[\s\S]*?<b>Rules &amp; holidays<\/b>/);
    expect(home).toContain('<a class="wabout" href="/san-francisco">How it works →</a>');
  });
  it('as the first step of the breadcrumb on /n/, every neighborhood page and /tickets', () => {
    const crumb = (html) => html.match(/<nav class="crumbs?[^"]*" aria-label="Breadcrumb">(.*?)<\/nav>/)[1];
    for (const f of ['n/index.html', 'n/mission.html', 'n/marina.html']) expect(crumb(read(f)), f).toMatch(/^<a href="\/san-francisco">San Francisco<\/a> <span aria-hidden="true">›<\/span> /);
    expect(crumb(read('tickets.html'))).toBe('<a href="/san-francisco">San Francisco</a> <span aria-hidden="true">›</span> The ticket economy');
    const ld = JSON.parse(read('n/mission.html').match(/<script type="application\/ld\+json">\n?([\s\S]*?)\n?<\/script>/)[1])['@graph'].find((x) => x['@type'] === 'BreadcrumbList');
    expect(ld.itemListElement.map((x) => x.name)).toEqual(['CURB', 'San Francisco', 'Neighborhoods', 'Mission']);
  });
});
