// site.js, the nav and footer of every page next to the map, run against a stub page (owner, 2026-11-30: "lets re-structure
// this so its not all san francisco only, same structure for all cities"): Cities and About everywhere, then More; on a
// city's pages its name opens that city's own menu (its landing page, Neighborhoods, Holidays, Map; San Francisco adds
// Tickets, Boston its map fixes), and the phone menu and the footer follow the same list.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../site.js', import.meta.url), 'utf8');

function render(path, attrs = {}) {
  const html = [];
  const el = () => ({ hidden: true, setAttribute() {}, addEventListener() {}, classList: { add() {}, remove() {} }, querySelector: el });
  const document = {
    referrer: '',
    body: { getAttribute: (k) => attrs[k] ?? null, insertAdjacentHTML: (_, h) => html.push(h) },
    head: { appendChild() {} }, createElement: () => ({}),
    querySelector: el, querySelectorAll: () => [], addEventListener() {},
  };
  const window = { si() {}, pageYOffset: 0, addEventListener() {} };
  vm.runInNewContext(SRC, { document, window, location: { pathname: path }, sessionStorage: { getItem: () => null }, requestAnimationFrame() {} });
  const [nav, foot] = html;
  const items = (h) => [...(h || '').matchAll(/<a href="([^"]+)"( class="sn-on")?[^>]*>(?:<svg[\s\S]*?<\/svg>)?<span>([^<]+)<\/span><\/a>/g)]
    .map(([, href, on, label]) => (on ? [href, label, 'on'] : [href, label]));
  const city = /<div class="sn-more sn-city"><button class="sn-morebtn( sn-on)?"[^>]*><span>([^<]+)<\/span>[\s\S]*?<div class="sn-pop" hidden>([\s\S]*?)<\/div><\/div>/.exec(nav);
  const phone = /<div class="sn-menu" hidden>([\s\S]*?)<\/div><\/div><\/header>/.exec(nav)[1];
  const top = nav.replace(/<div class="sn-more[\s\S]*?<\/div><\/div>/g, '').replace(/<div class="sn-menu"[\s\S]*$/, '');
  const fcols = [...foot.matchAll(/<nav class="sn-fcol" aria-label="([^"]+)"><h4>[^<]+<\/h4>([\s\S]*?)<\/nav>/g)]
    .map(([, h, body]) => [h, [...body.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]])]);
  return { nav, foot, top: items(top), city: city && { on: !!city[1], name: city[2], items: items(city[3]) },
    phoneLabel: (/<div class="sn-mlbl">([^<]+)<\/div>/.exec(phone) || [])[1] || null, phone: items(phone), fcols };
}
const plain = (list) => list.map((x) => x.slice(0, 2));

describe('the nav on CURB\'s own pages (/about, /cities, …)', () => {
  const p = render('/about');
  it('shows Cities and About, then More, and no city menu', () => {
    expect(p.top).toEqual([['/cities', 'Cities'], ['/about', 'About', 'on']]);
    expect(p.city).toBe(null);
    expect(p.nav).toContain('<span>More</span>');
  });
  it('keeps San Francisco\'s pages out of the nav (they live under San Francisco now)', () => {
    for (const h of ['/n/', '/tickets', '/holidays', '/san-francisco']) expect(p.nav, h).not.toContain(`href="${h}"`);
  });
  it('More holds Support, Press kit, Changelog and Privacy; the phone menu has the map, Cities, About, then those', () => {
    const more = /<div class="sn-more"><button[\s\S]*?<div class="sn-pop" hidden>([\s\S]*?)<\/div><\/div>/.exec(p.nav)[1];
    expect(more).toContain('<span>Support</span>');
    expect(more).toContain('<span>Privacy</span>');
    expect(plain(p.phone).slice(0, 7)).toEqual([['/', 'Map'], ['/cities', 'Cities'], ['/about', 'About'], ['/support', 'Support'], ['/press', 'Press kit'], ['/changelog', 'Changelog'], ['/privacy', 'Privacy']]);
    expect(p.phoneLabel).toBe(null);
  });
  it('the footer: Explore (the map, Cities, About), More, Open', () => {
    expect(p.fcols.map((c) => c[0])).toEqual(['Explore', 'More', 'Open']);
    expect(p.fcols[0][1]).toEqual([['/', 'Map'], ['/cities', 'Cities'], ['/about', 'About']]);
  });
});

describe('San Francisco\'s pages', () => {
  const SF = [['/san-francisco', 'San Francisco'], ['/n/', 'Neighborhoods'], ['/holidays', 'Holidays'], ['/', 'Map'], ['/tickets', 'Tickets']];
  for (const [path, current] of [['/san-francisco', '/san-francisco'], ['/n/', '/n/'], ['/n/mission', '/n/'], ['/holidays', '/holidays'], ['/tickets', '/tickets'], ['/b/12120000', null]]) {
    it(`${path}: "San Francisco" opens its landing page, Neighborhoods, Holidays, Map and Tickets`, () => {
      const p = render(path);
      expect(p.city.name).toBe('San Francisco');
      expect(plain(p.city.items)).toEqual(SF);
      expect(p.city.items.filter((x) => x[2]).map((x) => x[0])).toEqual(current ? [current] : []);
      expect(p.city.on).toBe(!!current);
      expect(plain(p.top)).toEqual([['/cities', 'Cities'], ['/about', 'About']]);
      expect(p.phoneLabel).toBe('San Francisco');
      expect(plain(p.phone).slice(0, 5)).toEqual(SF);
      expect(p.fcols.map((c) => c[0])).toEqual(['San Francisco', 'Explore', 'More', 'Open']);
      expect(p.fcols[0][1]).toEqual(SF);
      expect(p.fcols[1][1]).toEqual([['/cities', 'Cities'], ['/about', 'About']]);
      expect(p.nav).toContain('class="sn-cta sn-ghost"');   // the iOS app: San Francisco's
    });
  }
});

describe('a public city\'s pages (body data-city)', () => {
  const OAK = [['/oakland/about', 'Oakland'], ['/oakland/n', 'Neighborhoods'], ['/oakland/about#holidays', 'Holidays'], ['/oakland', 'Map']];
  for (const [path, current] of [['/oakland/about', '/oakland/about'], ['/oakland/n', '/oakland/n'], ['/oakland/n/rockridge', '/oakland/n']]) {
    it(`${path}: "Oakland" opens its landing page, Neighborhoods, Holidays and Map; no Tickets, no apps`, () => {
      const p = render(path, { 'data-city': 'oakland', 'data-city-name': 'Oakland' });
      expect(p.city.name).toBe('Oakland');
      expect(plain(p.city.items)).toEqual(OAK);
      expect(p.city.items.filter((x) => x[2]).map((x) => x[0])).toEqual([current]);
      expect(plain(p.top)).toEqual([['/cities', 'Cities'], ['/about', 'About']]);
      expect(plain(p.phone).slice(0, 4)).toEqual(OAK);
      expect(p.fcols[0]).toEqual(['Oakland', OAK]);
      expect(p.nav).not.toContain('href="/tickets"');
      expect(p.nav).not.toContain('apps.apple.com');
      expect(p.nav).toMatch(/<a class="sn-cta" href="\/oakland"><svg[^>]*>[\s\S]*?<\/svg>Open the map<\/a>/);
    });
  }
  it('a city with no neighborhood pages calls its streets page "Every street" (data-city-hoods="0")', () => {
    const p = render('/berkeley/about', { 'data-city': 'berkeley', 'data-city-name': 'Berkeley', 'data-city-hoods': '0' });
    expect(p.city.items[1]).toEqual(['/berkeley/n', 'Every street']);
  });
});

describe('Boston\'s pages', () => {
  it('"Boston" opens its about page, holidays, map fixes and the map', () => {
    const p = render('/boston/fixes');
    expect(p.city.name).toBe('Boston');
    expect(plain(p.city.items)).toEqual([['/boston/about', 'Boston'], ['/boston/about#holidays', 'Holidays'], ['/boston/fixes', 'Map fixes'], ['/boston', 'Map']]);
    expect(p.city.items[2][2]).toBe('on');
    expect(plain(p.top)).toEqual([['/cities', 'Cities'], ['/about', 'About']]);
    expect(p.nav).toContain('<a class="sn-logo" href="/boston"');
  });
});

describe('the header buttons (owner, 2026-11-30: "primary, secondary and tertiary from left to right and add icons")', () => {
  const buttons = (nav) => [...nav.matchAll(/<a class="(sn-cta[^"]*)" href="([^"]+)"[^>]*>(<svg[^>]*>[\s\S]*?<\/svg>)?([^<]+)<\/a>/g)]
    .map(([, cls, href, icon, label]) => ({ cls, href, label, icon: icon || '' }));
  it('San Francisco and CURB\'s pages: Open the map (filled), iOS app (outlined), Android beta (text), each with its icon', () => {
    const b = buttons(render('/about').nav);
    expect(b.map((x) => [x.cls, x.label])).toEqual([['sn-cta', 'Open the map'], ['sn-cta sn-ghost', 'iOS app'], ['sn-cta sn-tert', 'Android beta']]);
    expect(b.map((x) => x.href)).toEqual(['/', 'https://apps.apple.com/us/app/curb-sf-street-parking/id6780998238', '/android']);
    for (const x of b) expect(x.icon, x.label).toMatch(/^<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"/);
    // the Apple logo and the play triangle are the map menu's own (index.html #imGet, #imPlay)
    const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const pathOf = (svg) => /<path d="([^"]+)"/.exec(svg)[1];
    expect(home).toMatch(new RegExp(`id="imGet"[\\s\\S]*?<path d="${pathOf(b[1].icon).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
    expect(home).toMatch(new RegExp(`id="imPlay"[\\s\\S]*?<path d="${pathOf(b[2].icon).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
  });
  it('a city\'s pages: only Open the map, to its own map (the apps are San Francisco\'s)', () => {
    const b = buttons(render('/oakland/about', { 'data-city': 'oakland', 'data-city-name': 'Oakland' }).nav);
    expect(b.map((x) => [x.cls, x.href, x.label])).toEqual([['sn-cta', '/oakland', 'Open the map']]);
  });
});
