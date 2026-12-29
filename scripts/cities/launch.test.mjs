// The multi-city launch (owner, 2026-10-20), checked on the committed files: every public city (scripts/cities/public.mjs) is
// indexable, routed, in the sitemap, on /cities and in index.html's CITY_MAPS; so is Boston, built by hand and public since
// 2026-11-12 (owner), with /boston/notes still unlisted; every preview stays hidden; the generated readable pages and the hub
// are what their generator writes now.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { gzipSync } from 'node:zlib';
import { PUBLIC, BOSTON, IN_PROGRESS, seoWords, ruleTerm, signFirst, fahrenheit } from './public.mjs';
import { cityFacts, aboutPage, hubPage } from './city-pages.mjs';
import { hoodLinks } from './city-hoods.mjs';
import { project, W, H, CONTINENTS, PICTURES, continentOf, pictureOf, outside } from './hub-map.mjs';
import { LIVE } from '../../api/_live-cities.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (f) => readFileSync(ROOT + f, 'utf8');
const json = (f) => JSON.parse(read(f));
const BUILT = readdirSync(ROOT + 'data', { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(`${ROOT}data/${d.name}/city.json`) && existsSync(`${ROOT}data/${d.name}/segments.json`)).map((d) => d.name);
const PREVIEWS = BUILT.filter((id) => !PUBLIC.includes(id));   // any city built but not public
const sitemap = read('sitemap.xml'), vercel = json('vercel.json'), hub = read('cities.html'), home = read('index.html');
const routed = (src) => vercel.rewrites.find((r) => r.source === src);
const dataDate = (id) => String(json(`data/${id}/segments.json`)._meta.generated).slice(0, 10);

describe('the list', () => {
  it('names only built cities, once each; Boston, built by hand, is public on its own', () => {
    expect(new Set(PUBLIC).size).toBe(PUBLIC.length);
    for (const id of PUBLIC) expect(BUILT, id).toContain(id);
    expect(PUBLIC).not.toContain('boston');
    expect(PREVIEWS).not.toContain('boston');
    expect(BOSTON.id).toBe('boston');
  });
});

describe('a public city', () => {
  for (const id of PUBLIC) {
    it(`${id}: an indexable map with its own title, description, canonical, card and JSON-LD`, () => {
      const page = read(`${id}.html`), c = json(`data/${id}/city.json`), seo = seoWords(c);
      expect(page).not.toMatch(/<meta name="robots" content="noindex">/);
      expect(page).not.toMatch(/\(preview\)|a CURB preview|This preview/i);
      expect(page).toContain(`<title>${seo.title.replace(/&/g, '&amp;')}</title>`);
      expect(seo.title.length).toBeLessThanOrEqual(60);
      expect(page).toContain(`<link rel="canonical" href="https://curb.guide/${id}">`);
      expect(page).toContain(`<meta property="og:image" content="https://curb.guide/og-${id}.png?v=1">`);
      expect(existsSync(`${ROOT}og-${id}.png`)).toBe(true);
      const ld = JSON.parse(page.match(/<script type="application\/ld\+json">\n([^\n]+)\n<\/script>/)[1]);
      expect(ld).toMatchObject({ '@type': 'WebApplication', url: `https://curb.guide/${id}`, name: `CURB ${c.name}` });
      expect(page).not.toContain('apple-itunes-app');   // the San Francisco app's banner
      expect(page).toContain(`<a class="wabout" href="/${id}/about">`);
      expect(json(`manifest-${id}.json`).name).toBe(`CURB ${c.name}`);
    });
    it(`${id}: routed, with a readable page, in the sitemap dated by its data`, () => {
      expect(routed(`/${id}`)).toEqual({ source: `/${id}`, destination: `/${id}.html` });
      expect(routed(`/${id}/about`)).toEqual({ source: `/${id}/about`, destination: `/${id}/about.html` });
      const about = read(`${id}/about.html`);
      expect(about).not.toContain('noindex');
      expect(about).toContain(`<link rel="canonical" href="https://curb.guide/${id}/about">`);
      expect(about).toContain(`<a class="btn" href="/${id}">Open the map →</a>`);
      for (const loc of [`https://curb.guide/${id}`, `https://curb.guide/${id}/about`])
        expect(sitemap, loc).toMatch(new RegExp(`<loc>${loc}</loc>\\s*<lastmod>${dataDate(id)}</lastmod>`));
    });
  }
});

describe('the weather in the bottom bar', () => {
  it('is the city\'s own, in Celsius in Canada, Spain, the UK, Sweden, the Netherlands, Belgium, France, Italy, Portugal, Denmark, Switzerland, Austria, Australia and Brazil and Fahrenheit in the US (owner, 2026-11-11)', () => {
    for (const id of PUBLIC) {
      const page = read(`${id}.html`), c = json(`data/${id}/city.json`);
      const asked = page.match(/api\.open-meteo\.com\/v1\/forecast\?([^']+)'/)[1];
      const celsius = ['Alberta', 'British Columbia', 'Manitoba', 'Ontario', 'Quebec', 'Saskatchewan', 'Nova Scotia', 'Spain', 'United Kingdom', 'Sweden', 'Netherlands', 'Belgium', 'France', 'Italy', 'Portugal', 'Denmark', 'Switzerland', 'Austria', 'Australia', 'Czech Republic', 'Brazil'].includes(c.region);   // Canada by province, Europe's countries, Australia and Brazil
      expect(asked, id).toBe(`latitude=${c.center[0]}&longitude=${c.center[1]}&current=temperature_2m,weather_code${celsius ? '' : '&temperature_unit=fahrenheit'}`);
    }
    expect(home).toContain('latitude=37.7749&longitude=-122.4194&current=temperature_2m,weather_code&temperature_unit=fahrenheit');
  });
  it('is in Fahrenheit in the US alone: Celsius in Canada, Argentina, Brazil, Europe and Australia (scripts/cities/public.mjs fahrenheit)', () => {
    for (const region of ['California', 'New York', 'District of Columbia', 'Texas', 'Minnesota']) expect(fahrenheit({ region }), region).toBe(true);
    for (const region of ['Quebec', 'Ontario', 'Alberta', 'Argentina', 'Spain', 'France', 'United Kingdom', 'Italy', 'Portugal', 'Denmark', 'Switzerland', 'Austria', 'Australia', 'Czech Republic', 'Brazil']) expect(fahrenheit({ region }), region).toBe(false);
  });
});

describe('Boston (public since 2026-11-12, owner)', () => {
  const page = read('boston.html');
  it('an indexable map with its own title, description, canonical, card and JSON-LD', () => {
    expect(page).not.toContain('noindex');
    expect(page).not.toMatch(/\(preview\)|a CURB preview|This preview/i);
    const title = page.match(/<title>([^<]+)<\/title>/)[1];
    expect(title).toBe('Boston Street Cleaning Map: Schedules by Block | CURB');
    expect(title.length).toBeLessThanOrEqual(60);
    expect(page).toContain('<link rel="canonical" href="https://curb.guide/boston">');
    expect(page).toContain('<meta property="og:image" content="https://curb.guide/og-boston.png?v=1">');
    expect(existsSync(`${ROOT}og-boston.png`)).toBe(true);
    const ld = JSON.parse(page.match(/<script type="application\/ld\+json">\n([^\n]+)\n<\/script>/)[1]);
    expect(ld).toMatchObject({ '@type': 'WebApplication', url: 'https://curb.guide/boston', name: 'CURB Boston' });
    expect(page).not.toContain('apple-itunes-app');   // the San Francisco app's banner
    expect(json('manifest-boston.json').name).toBe('CURB Boston');
  });
  it('routed, with its readable pages, in the sitemap dated by its data', () => {
    for (const f of ['about', 'fixes']) {
      expect(routed(`/boston/${f}`)).toEqual({ source: `/boston/${f}`, destination: `/boston/${f}.html` });
      const t = read(`boston/${f}.html`);
      expect(t, f).not.toContain('noindex');
      expect(t, f).not.toMatch(/\(preview\)|a CURB preview|This preview/i);
      expect(t, f).toContain(`<link rel="canonical" href="https://curb.guide/boston/${f}">`);
    }
    expect(routed('/boston')).toEqual({ source: '/boston', destination: '/boston.html' });
    for (const loc of ['https://curb.guide/boston', 'https://curb.guide/boston/about', 'https://curb.guide/boston/fixes'])
      expect(sitemap, loc).toMatch(new RegExp(`<loc>${loc}</loc>\\s*<lastmod>${dataDate('boston')}</lastmod>`));
  });
  it('/boston/notes, written for the City, stays noindex and out of the sitemap and /cities', () => {
    expect(read('boston/notes.html')).toContain('<meta name="robots" content="noindex">');
    expect(sitemap).not.toContain('https://curb.guide/boston/notes');
    expect(hub).not.toContain('/boston/notes');
  });
  it('has its card and pin on /cities, under Massachusetts', () => {
    expect(hub).toContain('<article class="ccard" id="boston">');
    expect(hub).toContain('href="/boston/about">How it works</a>');
    expect(hub).toMatch(/<a class="pin[^"]*" href="\/boston"/);
  });
});

describe('a preview (any city built but not public yet)', () => {
  it('is exactly what lib/city-configs.js marks preview, so "Request a city" never calls it live (none since Lodi, 2026-11-19)', () => {
    const marked = Object.values(globalThis.CITY_CONFIGS).filter((c) => c.preview).map((c) => c.id);
    expect(marked.sort()).toEqual([...PREVIEWS].sort());
  });
  for (const id of PREVIEWS) {
    it(`${id}: noindex, unlisted, not in the sitemap, /cities or CITY_MAPS`, () => {
      expect(read(`${id}.html`)).toMatch(/<meta name="robots" content="noindex">/);
      expect(sitemap).not.toContain(`<loc>https://curb.guide/${id}</loc>`);
      expect(sitemap).not.toContain(`https://curb.guide/${id}/`);
      expect(hub).not.toContain(`href="/${id}"`);
      // never a live map (CITY_MAPS); a city in progress may have a "soon" pin (CITY_SOON), which opens /cities, never the preview
      expect(home.match(/\/\* cities:start \*\/\n([\s\S]*?)\/\* cities:end \*\//)[1]).not.toContain(`"id":"${id}"`);
      expect(home).not.toContain(`"path":"/${id}"`);
    });
  }
});

describe('a share-alike source (owner, 2026-12-14: "share alike", the data files marked)', () => {
  // a city whose blocks are drawn from a share-alike source (city.json source `derived`: Camden's streets from OpenStreetMap)
  // offers its segments.json under that licence and says so in its _meta, naming the licence and the source
  const ALIKE = /ODbL|BY-SA|share.?alike/i;
  for (const id of BUILT) {
    const derived = (json(`data/${id}/city.json`).sources || []).filter((s) => s.derived && ALIKE.test(s.license || ''));
    if (!derived.length) continue;
    it(`${id}: segments.json carries the licence of ${derived.map((s) => s.license).join(', ')}`, () => {
      const meta = json(`data/${id}/segments.json`)._meta || {};
      for (const s of derived) expect(meta.license, id).toContain(s.license.match(ALIKE)[0]);
      expect(meta.license).toMatch(/OpenStreetMap|contributors/);
    });
  }
});

describe('/cities', () => {
  it('is routed, in the sitemap, and lists San Francisco, Boston and every public city with its map and page', () => {
    expect(routed('/cities')).toEqual({ source: '/cities', destination: '/cities.html' });
    expect(sitemap).toContain('<loc>https://curb.guide/cities</loc>');
    expect(hub).toContain(`Know where to park in ${PUBLIC.length + 2} cities`);
    for (const id of PUBLIC) {
      expect(hub, id).toContain(`<article class="ccard" id="${id}">`);
      expect(hub, id).toContain(`href="/${id}/about">How it works</a>`);
      expect(hub, id).toMatch(new RegExp(`<a class="pin[^"]*" href="/${id}"`));
    }
    expect(hub).toMatch(/<a class="pin home" href="\/"/);
  });
  it('shows the cities in progress until they are public, and never a person\'s name', () => {
    for (const x of IN_PROGRESS) {
      if (PUBLIC.includes(x.id)) expect(hub).not.toContain(`<b>${x.name}, ${x.region}</b>`);
      else expect(hub).toContain(`<b>${x.name}, ${x.region}</b>`);
    }
  });
  it('a pin sits where its city is on the map', () => {
    const [x, y] = project(-122.4194, 37.7749);   // San Francisco, on the west coast
    expect(x / W).toBeLessThan(0.15); expect(y / H).toBeGreaterThan(0.3); expect(y / H).toBeLessThan(0.75);
    const [mx, my] = project(-73.5901, 45.5249);   // Montréal, top right, inside the frame
    expect(mx / W).toBeGreaterThan(0.7); expect(mx).toBeLessThan(W); expect(my).toBeGreaterThan(0);
  });
  it('shows Europe once a city there is public (Barcelona, Camden, Stockholm, Amsterdam, Den Haag, Gent, Valencia, Madrid, Strasbourg, Rennes, Paris, Brussels, Florence, Lisbon, Copenhagen, Malmö and Geneva, 2026-12-15; Vienna, Prague, then Rotterdam and Utrecht): its section, picture, pins and countries (owner, 2026-12-14)', () => {
    expect(PUBLIC.filter((id) => continentOf(json(`data/${id}/city.json`).center[1], json(`data/${id}/city.json`).center[0]) === 'europe'))
      .toEqual(['barcelona', 'camden', 'stockholm', 'amsterdam', 'den-haag', 'gent', 'valencia', 'madrid', 'strasbourg', 'rennes', 'paris', 'brussels', 'florence', 'lisbon', 'copenhagen', 'malmo', 'geneva', 'vienna', 'prague', 'rotterdam', 'utrecht']);
    expect(hub).toContain('<section class="wrap sec" id="europe">');
    expect(hub).toMatch(/<img src="\/basemap\/europe\.svg\?v=[0-9a-f]{8}"/);
    expect(hub).toContain('<a href="#europe">Europe</a><a href="#oceania">Oceania</a><a href="#south-america">South America</a></nav>');
    expect(hub).toMatch(/<a class="pin" href="\/barcelona" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Barcelona"/);
    expect(hub.slice(hub.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-spain">\s*<h3>Spain<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="barcelona">/);
    expect(hub).toMatch(/<a class="pin" href="\/camden" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Camden"/);
    expect(hub.slice(hub.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-united-kingdom">\s*<h3>United Kingdom<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="camden">/);
    expect(hub).toMatch(/<a class="pin" href="\/stockholm" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Stockholm"/);
    expect(hub.slice(hub.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-sweden">\s*<h3>Sweden<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="malmo">/);
    const sweden = hub.slice(hub.indexOf('id="in-sweden"'), hub.indexOf('<div class="region"', hub.indexOf('id="in-sweden"')));
    expect([...sweden.matchAll(/<article class="ccard" id="([a-z-]+)">/g)].map((m) => m[1])).toEqual(['malmo', 'stockholm']);   // Malmö beside Stockholm
    for (const [id, name] of [['amsterdam', 'Amsterdam'], ['den-haag', 'Den Haag'], ['gent', 'Gent'], ['strasbourg', 'Strasbourg'], ['rennes', 'Rennes'], ['paris', 'Paris'], ['brussels', 'Brussels'], ['florence', 'Florence'], ['lisbon', 'Lisbon'], ['copenhagen', 'Copenhagen'], ['malmo', 'Malmö'], ['geneva', 'Geneva'], ['rotterdam', 'Rotterdam'], ['utrecht', 'Utrecht']]) {
      expect(hub).toMatch(new RegExp(`<a class="pin" href="/${id}" style="left:\\d+\\.\\d\\d%;top:\\d+\\.\\d\\d%" data-name="${name}"`));
    }
    expect(hub.slice(hub.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-netherlands">\s*<h3>Netherlands<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="(amsterdam|den-haag)">/);
    // Rotterdam and Utrecht, a zone fill: their cards say what they cover
    const netherlands = hub.slice(hub.indexOf('id="in-netherlands"'), hub.indexOf('<div class="region"', hub.indexOf('id="in-netherlands"')));
    expect([...netherlands.matchAll(/<article class="ccard" id="([a-z-]+)">/g)].map((m) => m[1]).sort()).toEqual(['amsterdam', 'den-haag', 'rotterdam', 'utrecht']);
    expect(netherlands).toContain("The City's paid parking areas: hours and prices on streets with parking along them");
    expect(hub.slice(hub.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-belgium">\s*<h3>Belgium<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="brussels">/);
    const belgium = hub.slice(hub.indexOf('id="in-belgium"'), hub.indexOf('<div class="region"', hub.indexOf('id="in-belgium"')));
    expect([...belgium.matchAll(/<article class="ccard" id="([a-z-]+)">/g)].map((m) => m[1])).toEqual(['brussels', 'gent']);
    for (const [id, name] of [['valencia', 'Valencia'], ['madrid', 'Madrid']]) {
      expect(hub).toMatch(new RegExp(`<a class="pin" href="/${id}" style="left:\\d+\\.\\d\\d%;top:\\d+\\.\\d\\d%" data-name="${name}"`));
    }
    const spain = hub.slice(hub.indexOf('id="in-spain"'), hub.indexOf('<div class="region"', hub.indexOf('id="in-spain"')));
    expect([...spain.matchAll(/<article class="ccard" id="([a-z-]+)">/g)].map((m) => m[1])).toEqual(['barcelona', 'madrid', 'valencia']);
    expect(hub.slice(hub.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-france">\s*<h3>France<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="(strasbourg|rennes|paris)">/);
    expect(hub.slice(hub.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-italy">\s*<h3>Italy<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="florence">/);
    expect(hub.slice(hub.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-portugal">\s*<h3>Portugal<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="lisbon">/);
    expect(hub.slice(hub.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-denmark">\s*<h3>Denmark<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="copenhagen">/);
    expect(hub.slice(hub.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-switzerland">\s*<h3>Switzerland<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="geneva">/);
  });
  it('puts a European city on Europe\'s picture and its card under its country, never on North America\'s', () => {
    const eu = { id: 'barcelona', name: 'Barcelona', region: 'Spain', c: { center: [41.3874, 2.1686], sources: [{ name: 'Open Data BCN', url: 'https://opendata-ajuntament.barcelona.cat/', license: 'CC BY 4.0' }] },
      blocks: 10, sides: 20, generated: '2026-12-14', covers: ['Paid parking'], path: '/barcelona', about: '/barcelona/about' };
    const page = hubPage([eu]), cut = (id) => page.slice(page.indexOf(`id="${id}"`), page.indexOf('</div>', page.indexOf(`id="${id}"`)));
    expect(page).toContain('<section class="wrap sec" id="europe">');
    expect(cut('eumap')).toMatch(/<img src="\/basemap\/europe\.svg\?v=[0-9a-f]{8}" width="1000" height="\d+" alt="A map of western Europe/);
    expect(cut('eumap')).toMatch(/<a class="pin" href="\/barcelona" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Barcelona" aria-label="Barcelona, Spain: open the map">/);
    expect(cut('namap')).not.toContain('/barcelona');
    expect(cut('namap')).toContain('href="/boston"');
    const [x, y] = CONTINENTS.europe.map.project(2.1686, 41.3874);   // Barcelona, on the Mediterranean, inside the frame
    expect(x / W).toBeGreaterThan(0.3); expect(x / W).toBeLessThan(0.6); expect(y / CONTINENTS.europe.map.H).toBeGreaterThan(0.5); expect(y / CONTINENTS.europe.map.H).toBeLessThan(0.85);
    expect(page.slice(page.indexOf('id="europe"'))).toMatch(/<div class="region" id="in-spain">\s*<h3>Spain<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="barcelona">/);
    expect(page.slice(0, page.indexOf('id="europe"'))).not.toContain('id="in-spain"');   // not among the states and provinces
    expect(page).toContain('<a href="#europe">Europe</a></nav>');
    expect(page).toContain("var box=document.getElementById('eumap'); if(!box)return;");   // its pins merge and label like North America's
  });
  it('shows Oceania once a city there is public (Brisbane, then Sydney, 2026-12-15, then Perth, the Gold Coast, Melbourne, Darwin and Casey, 2026-12-16): its section, picture, pins and country', () => {
    expect(PUBLIC.filter((id) => continentOf(json(`data/${id}/city.json`).center[1], json(`data/${id}/city.json`).center[0]) === 'oceania')).toEqual(['brisbane', 'sydney', 'perth', 'gold-coast', 'melbourne', 'darwin', 'casey']);
    expect(hub).toContain('<section class="wrap sec" id="oceania">');
    expect(hub).toMatch(/<img src="\/basemap\/oceania\.svg\?v=[0-9a-f]{8}"/);
    expect(hub).toContain('<a href="#europe">Europe</a><a href="#oceania">Oceania</a><a href="#south-america">South America</a></nav>');
    expect(hub).toMatch(/<a class="pin" href="\/brisbane" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Brisbane"/);
    expect(hub.slice(hub.indexOf('id="oceania"'))).toMatch(/<div class="region" id="in-australia">\s*<h3>Australia<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="brisbane">/);
    expect(hub.slice(hub.indexOf('id="namap"'), hub.indexOf('id="europe"'))).not.toContain('href="/brisbane"');
    // Sydney's pin, and its card naming what it covers (city.json covers, cardNote)
    expect(hub).toMatch(/<a class="pin" href="\/sydney" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Sydney"/);
    const card = hub.slice(hub.indexOf('<article class="ccard" id="sydney">'), hub.indexOf('</article>', hub.indexOf('<article class="ccard" id="sydney">')));
    expect(card).toContain("<span>Waverley: Bondi, Bronte</span><span>Chatswood CBD</span><span>New Year's Eve clearways</span>");
    expect(card).toContain('Main road clearways left out until Transport for NSW refreshes its 2018 file');
    // Perth's pin, and its card: the City of Perth's own streets, mostly the CBD
    expect(hub).toMatch(/<a class="pin" href="\/perth" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Perth"/);
    const wa = hub.slice(hub.indexOf('<article class="ccard" id="perth">'), hub.indexOf('</article>', hub.indexOf('<article class="ccard" id="perth">')));
    expect(wa).toContain('<span>Perth CBD</span><span>Northbridge</span><span>East and West Perth</span>');
    expect(wa).toContain("The City of Perth's own streets, mostly the CBD");
    // the Gold Coast's pin, and its card: the City's parking bays
    expect(hub).toMatch(/<a class="pin" href="\/gold-coast" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Gold Coast"/);
    const gc = hub.slice(hub.indexOf('<article class="ccard" id="gold-coast">'), hub.indexOf('</article>', hub.indexOf('<article class="ccard" id="gold-coast">')));
    expect(gc).toContain('<span>Surfers Paradise</span><span>Southport</span><span>Broadbeach</span><span>Burleigh Heads</span><span>Coolangatta</span>');
    expect(gc).toContain("The City's parking bays: meters, time limits and loading zones");
    // Melbourne's pin, and its card: the City's meters and loading zones where its bay sensors place them
    expect(hub).toMatch(/<a class="pin" href="\/melbourne" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Melbourne"/);
    const vic = hub.slice(hub.indexOf('<article class="ccard" id="melbourne">'), hub.indexOf('</article>', hub.indexOf('<article class="ccard" id="melbourne">')));
    expect(vic).toContain('<span>Melbourne CBD</span><span>Carlton</span><span>East Melbourne</span><span>West Melbourne</span><span>Southbank</span>');
    expect(vic).toContain("The City of Melbourne's meters and loading zones where its bay sensors place them");
    // Darwin's pin, and its card: the City of Darwin's CBD bays
    expect(hub).toMatch(/<a class="pin" href="\/darwin" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Darwin"/);
    const nt = hub.slice(hub.indexOf('<article class="ccard" id="darwin">'), hub.indexOf('</article>', hub.indexOf('<article class="ccard" id="darwin">')));
    expect(nt).toContain('<span>Darwin CBD</span>');
    expect(nt).toContain("The City of Darwin's CBD bays: Zones A, B and C, 1/4P and loading zones");
    // Casey's pin, and its card: the whole City of Casey, its suburbs named
    expect(hub).toMatch(/<a class="pin" href="\/casey" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Casey"/);
    const cy = hub.slice(hub.indexOf('<article class="ccard" id="casey">'), hub.indexOf('</article>', hub.indexOf('<article class="ccard" id="casey">')));
    expect(cy).toContain('<span>Narre Warren</span><span>Berwick</span><span>Cranbourne</span><span>Hampton Park</span><span>Endeavour Hills</span><span>Clyde North</span>');
    expect(cy).toContain("The City of Casey's no stopping zones, school zones and time limits: Narre Warren, Berwick, Cranbourne and the rest of the City");
  });
  it('puts an Australian city on Oceania\'s picture and its card under its country (Brisbane, the first outside Europe and the Americas, 2026-12-15)', () => {
    const au = { id: 'brisbane', name: 'Brisbane', region: 'Australia', c: { center: [-27.4698, 153.0251], sources: [{ name: 'Parking — Clearways', url: 'https://data.brisbane.qld.gov.au/', license: 'CC BY 4.0' }] },
      blocks: 10, sides: 20, generated: '2026-12-15', covers: ['Clearways'], path: '/brisbane', about: '/brisbane/about' };
    const page = hubPage([au]), cut = (id) => page.slice(page.indexOf(`id="${id}"`), page.indexOf('</div>', page.indexOf(`id="${id}"`)));
    expect(page).toContain('<section class="wrap sec" id="oceania">');
    expect(page).not.toContain('id="europe"');
    expect(cut('ocmap')).toMatch(/<img src="\/basemap\/oceania\.svg\?v=[0-9a-f]{8}" width="1000" height="\d+" alt="A map of Australia and New Zealand/);
    expect(cut('ocmap')).toMatch(/<a class="pin" href="\/brisbane" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="Brisbane" aria-label="Brisbane, Australia: open the map">/);
    expect(cut('namap')).not.toContain('/brisbane');
    expect(page.slice(page.indexOf('id="oceania"'))).toMatch(/<div class="region" id="in-australia">\s*<h3>Australia<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="brisbane">/);
    expect(page).toContain('<a href="#oceania">Oceania</a></nav>');
    expect(page).toContain("var box=document.getElementById('ocmap'); if(!box)return;");
    // Brisbane, and the cities a later pass may add, inside the frame, clear of its edges; New Zealand on it too
    const { H: OH, project: op } = CONTINENTS.oceania.map;
    for (const [name, lng, lat] of [['Brisbane', 153.0251, -27.4698], ['Sydney', 151.2093, -33.8688], ['Melbourne', 144.9631, -37.8136], ['Perth', 115.8605, -31.9505],
      ['Hobart', 147.3272, -42.8821], ['Darwin', 130.8456, -12.4634], ['Auckland', 174.7633, -36.8485]]) {
      const [x, y] = op(lng, lat);
      expect(continentOf(lng, lat), name).toBe('oceania');
      expect(x / W, name).toBeGreaterThan(0.02); expect(x / W, name).toBeLessThan(0.95);
      expect(y / OH, name).toBeGreaterThan(0.02); expect(y / OH, name).toBeLessThan(0.98);
    }
    // index.html's window for its outlines is hub-map.mjs's
    const [w, s, e, n] = CONTINENTS.oceania.win;
    expect(home).toContain(`{id:'oceania',src:'/basemap/oceania.json?v=1',win:[[${s},${w}],[${n},${e}]]`);
  });
  it('shows South America once a city there is public (São Paulo): its section, picture, pin and country; the zoomed out view keeps the Americas\' outlines', () => {
    expect(PUBLIC.filter((id) => pictureOf(json(`data/${id}/city.json`).center[1], json(`data/${id}/city.json`).center[0]) === 'south-america')).toEqual(['sao-paulo']);
    expect(hub).toContain('<section class="wrap sec" id="south-america">');
    expect(hub).toMatch(/<img src="\/basemap\/south-america\.svg\?v=[0-9a-f]{8}" width="1000" height="\d+" alt="A map of Brazil/);
    expect(hub).toMatch(/<a class="pin" href="\/sao-paulo" style="left:\d+\.\d\d%;top:\d+\.\d\d%" data-name="São Paulo" aria-label="São Paulo, Brazil: open the map">/);
    expect(hub.slice(hub.indexOf('id="south-america"'))).toMatch(/<div class="region" id="in-brazil">\s*<h3>Brazil<\/h3>\s*<div class="cgrid">\s*<article class="ccard" id="sao-paulo">/);
    expect(hub.slice(hub.indexOf('id="namap"'), hub.indexOf('id="europe"'))).not.toContain('href="/sao-paulo"');
    expect(hub).toContain("var box=document.getElementById('samap'); if(!box)return;");
    // São Paulo and the Argentine cities in progress inside the picture's frame, clear of its edges; none of them leaves the Americas'
    // window for the maps' zoomed out outlines (index.html CONTINENTS and world.json are as before)
    const { H: SH, project: sp } = PICTURES['south-america'].map;
    for (const [name, lng, lat] of [['São Paulo', -46.656, -23.5615], ['Rio de Janeiro', -43.1729, -22.9068], ['Buenos Aires', -58.3816, -34.6037],
      ['Mendoza', -68.8458, -32.8895], ['Mar del Plata', -57.5426, -38.0055], ['Córdoba', -64.1888, -31.4201]]) {
      const [x, y] = sp(lng, lat);
      expect(pictureOf(lng, lat), name).toBe('south-america');
      expect(continentOf(lng, lat), name).toBe('north-america');
      expect(x / W, name).toBeGreaterThan(0.02); expect(x / W, name).toBeLessThan(0.9);
      expect(y / SH, name).toBeGreaterThan(0.02); expect(y / SH, name).toBeLessThan(0.98);
    }
    expect(pictureOf(2.1686, 41.3874)).toBe('europe');
    expect(pictureOf(-122.4194, 37.7749)).toBe('north-america');
    expect(existsSync(`${ROOT}basemap/south-america.svg`)).toBe(true);
  });
  it('fits Stockholm and the Nordic cities queued after it, Florence and Lisbon, on Europe\'s picture, clear of its edges (at 57° N Stockholm fell off the top)', () => {
    const { H: EH, project: ep } = CONTINENTS.europe.map;
    for (const [name, lng, lat] of [['Stockholm', 18.0686, 59.3293], ['Gothenburg', 11.9746, 57.7089], ['Malmö', 13.0038, 55.605], ['Copenhagen', 12.5683, 55.6761],
      ['Florence', 11.2558, 43.7696], ['Lisbon', -9.1393, 38.7223]]) {
      const [x, y] = ep(lng, lat);
      expect(continentOf(lng, lat), name).toBe('europe');
      expect(x / W, name).toBeGreaterThan(0.05); expect(x / W, name).toBeLessThan(0.85);   // its label, to the right of the pin, fits too
      expect(y / EH, name).toBeGreaterThan(0.05); expect(y / EH, name).toBeLessThan(0.95);
    }
  });
  it('has the request form, its honeypot, and says what becomes public', () => {
    expect(hub).toContain('<form class="reqform" id="reqform" action="/api/city-request" method="post" novalidate>');
    expect(hub).toMatch(/name="website" tabindex="-1"/);
    expect(hub).toContain('Only to tell you when it\'s live. Never published.');
    expect(hub).toMatch(/<input type="radio" name="publishes" value="unsure" checked> Not sure/);
  });
  it('answers a request for a city that already has a map with a link to it, and every such city has a card to land on', () => {
    // a city: "<City> is already on CURB."; a community on a live map: "<Community> is on CURB's <map> map."
    expect(hub).toContain("say(c.map?c.name+' is on CURB\\'s '+c.map+' map.':c.name+' is already on CURB.',true)");
    expect(hub).toContain("a.textContent='Open the '+(c.map||c.name)+' map'");
    expect(hub).toContain('if(x.r.ok&&x.d&&x.d.live){ sayLive(x.d.live); return; }');
    for (const c of LIVE) expect(hub, c.id).toContain(`<article class="ccard" id="${c.id}">`);   // /cities#<id>, the no-JavaScript answer
  });
});

describe('the generated pages are current', () => {
  const facts = PUBLIC.map(cityFacts);
  // One page per public city: 49 of them took 5.04 s on GitHub's runner (2026-12-15), so the 5 s default is too short.
  it('every <id>/about.html is what scripts/cities/city-pages.mjs writes now', () => {
    for (const f of facts) expect(read(`${f.id}/about.html`) === aboutPage(f), `${f.id}/about.html: run node scripts/cities/city-pages.mjs`).toBe(true);
  }, 60_000);
  it('cities.html is what it writes now', () => {
    expect(hub === hubPage(facts), 'cities.html: run node scripts/cities/city-pages.mjs').toBe(true);
  });
  it('index.html\'s CITY_MAPS is San Francisco then every public city and Boston, biggest map first (scripts/cities/configs.mjs)', () => {
    const block = home.match(/\/\* cities:start \*\/\n([\s\S]*?)\/\* cities:end \*\//)[1];
    const ids = [...block.matchAll(/"id":"([a-z-]+)"/g)].map((m) => m[1]);
    const all = [...PUBLIC, BOSTON.id];
    const blocks = Object.fromEntries(all.map((id) => [id, json(`data/${id}/segments.json`).b.length]));
    expect(ids).toEqual(all.sort((a, b) => blocks[b] - blocks[a] || a.localeCompare(b)));
    expect(block).toContain(JSON.stringify({ id: BOSTON.id, name: BOSTON.name, region: BOSTON.region, path: '/boston', center: BOSTON.center, bounds: BOSTON.bounds }));
    for (const id of PUBLIC) {
      const c = json(`data/${id}/city.json`);
      expect(block).toContain(JSON.stringify({ id, name: c.name, region: c.region, path: '/' + id, center: c.center, bounds: c.bounds, ...(c.area ? { area: c.area } : {}) }));
    }
    expect(home).toContain('const CITY_MAPS=[{"id":"sf","name":"San Francisco"');
  });
  it('index.html\'s outlines are hub-map.mjs\'s: the same continents, windows and files (owner, 2026-12-14: Europe\'s too)', () => {
    const page = vm.runInNewContext('(' + home.match(/const CONTINENTS=(\[[\s\S]*?\n\]);/)[1] + ')');
    expect(page.map((c) => c.id)).toEqual(Object.keys(CONTINENTS));
    for (const c of page) {
      const [w, s, e, n] = CONTINENTS[c.id].win;
      expect(c.win, c.id).toEqual([[s, w], [n, e]]);
      expect(c.src, c.id).toMatch(new RegExp(`^/basemap/${c.id}\\.json\\?v=\\d+$`));
      expect(existsSync(`${ROOT}basemap/${c.id}.json`) && existsSync(`${ROOT}basemap/${c.id}.svg`), c.id).toBe(true);
    }
    expect(continentOf(2.1686, 41.3874)).toBe('europe');            // Barcelona
    expect(continentOf(-58.3816, -34.6037)).toBe('north-america');   // Buenos Aires: the Americas' outlines
    expect(continentOf(139.65, 35.68)).toBe('north-america');        // anywhere else: North America's picture, as before
  });
  it('the rest of the world is under them, light: every country outside the windows, and inside each for a window with no map (owner, 2026-12-16)', () => {
    const world = json('basemap/world.json'), pts = (polys) => polys.flat(2), area = ([w, s, e, n]) => (e - w) * (n - s);
    const wins = Object.values(CONTINENTS).map((c) => c.win);
    expect(Object.keys(world.windows)).toEqual(Object.keys(CONTINENTS));
    expect(world.land.length).toBeGreaterThan(100);
    for (const [k, polys] of Object.entries(world.windows)) {
      const [w, s, e, n] = CONTINENTS[k].win;
      expect(polys.length, k).toBeGreaterThan(0);
      expect(pts(polys).every(([x, y]) => x >= w && x <= e && y >= s && y <= n), k).toBe(true);
      // the coarse land never pokes into a window from outside it (a country the continent skips, Greenland in Europe's, aside)
      if (!CONTINENTS[k].skip.length) expect(pts(world.land).some(([x, y]) => x > w && x < e && y > s && y < n), k).toBe(false);
    }
    // the strips outside the windows cover the rest of the world, and none of a window
    const cells = outside(wins);
    expect(cells.reduce((t, c) => t + area(c), 0)).toBe(360 * 180 - wins.reduce((t, c) => t + area(c), 0));
    for (const [w, s, e, n] of cells) for (const [W2, S2, E2, N2] of wins) expect(w < E2 && W2 < e && s < N2 && S2 < n).toBe(false);
    expect(gzipSync(readFileSync(`${ROOT}basemap/world.json`)).length).toBeLessThan(100_000);
    expect(home).toMatch(/\nconst WORLD='\/basemap\/world\.json\?v=\d+';\n/);
  });
  it('index.html\'s CITY_SOON is every city in progress that isn\'t public yet, a "soon" pin each (scripts/cities/configs.mjs)', () => {
    const block = home.match(/\/\* soon:start \*\/\n([\s\S]*?)\/\* soon:end \*\//)[1];
    const next = IN_PROGRESS.filter((x) => !PUBLIC.includes(x.id));
    expect([...block.matchAll(/"id":"([a-z-]+)"/g)].map((m) => m[1])).toEqual(next.map((x) => x.id));
    for (const x of next) {
      expect(x.center, `${x.id} needs a center in public.mjs IN_PROGRESS`).toHaveLength(2);
      expect(block).toContain(JSON.stringify({ id: x.id, name: x.name, region: x.region, center: x.center }));
    }
  });
  it('the words people search for each city\'s rule', () => {
    expect(ruleTerm(json('data/new-york/city.json'))).toBe('alternate side parking');
    expect(ruleTerm(json('data/philadelphia/city.json'))).toBe('street cleaning');
    expect(ruleTerm(json('data/milwaukee/city.json'))).toBe('night parking');
    expect(ruleTerm(json('data/oakland/city.json'))).toBe('street sweeping');
  });
  it('a fine in any currency reads "a €100 ticket", words "a ticket of up to $50" (a European city\'s fine, the sign first)', () => {
    const said = (fine) => seoWords({ name: 'Barcelona', fine, words: { rule: 'Pay at the meter.' } }).description;
    expect(said('€100')).toContain('A missed sweep is a €100 ticket.');
    expect(said('£80')).toContain('a £80 ticket');
    expect(said('$72.50')).toContain('a $72.50 ticket');
    expect(said('up to $50')).toContain('a ticket of up to $50');
    expect([signFirst('€100'), signFirst('100 €'), signFirst(''), signFirst(null)]).toEqual([true, false, false, false]);
  });
});

describe('the Android beta (owner, 2026-10-20)', () => {
  const page = read('android.html'), site = read('site.js'), press = read('press.html');
  it('/android: the three steps to join on Google Play, routed and in the sitemap', () => {
    expect(routed('/android')).toEqual({ source: '/android', destination: '/android.html' });
    expect(sitemap).toContain('<loc>https://curb.guide/android</loc>');
    expect(page).toContain('<link rel="canonical" href="https://curb.guide/android">');
    expect(page).not.toContain('noindex');
    expect(page).toContain('anyone can join');
    const steps = [...page.matchAll(/<li>\s*<h2>([^<]+)<\/h2>[\s\S]*?<a href="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    expect(steps).toEqual([
      ['Join the CURB Android beta group', 'https://groups.google.com/g/curb-android-beta'],
      ['Become a tester on Google Play', 'https://play.google.com/apps/testing/guide.curb.android'],
      ['Install CURB from Google Play', 'https://play.google.com/store/apps/details?id=guide.curb.android'],
    ]);
    expect(page).toContain('It needs a Google account.');
    expect(page).toContain('It\'s the same map with the same alerts. Send feedback to <a href="mailto:hello@curb.guide">hello@curb.guide</a>.');
    const text = page.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
    expect(text).not.toMatch(/\s[—–]\s|\s-\s|\w—\w/);
    expect(page).not.toMatch(/<em\b|<i>[^<]+<\/i>/);
  });
  it('every App Store link has "Android beta: join on Google Play" to /android under it', () => {
    expect(home).toMatch(/id="imGet"[\s\S]*?<\/a>\n\s*<a class="im-item" id="imPlay" style="display:none" href="\/android" role="menuitem">[\s\S]*?<b>Android beta<\/b><small>Join on Google Play<\/small>/);
    expect(home).toMatch(/id="iosGet"[^\n]*\n\s*<a class="ios-play" id="iosPlay" href="\/android">Android beta: join on Google Play<\/a>/);
    expect(home).toContain('Get the free iPhone app</a><a class="ios-play" href="/android">Android beta: join on Google Play</a></div>');
    expect(site).toContain("var ANDROID = '/android', BETA = 'Android beta: join on Google Play';");
    expect(site).toContain('+ links([[ANDROID, BETA]], 1)');   // the More and phone menus
    // the nav: its own tertiary button after the iOS app's, with the menu's play icon (owner, 2026-11-30); the footer: under the App Store link
    expect(site).toContain(`'<a class="sn-cta sn-tert" href="' + ANDROID + '">' + BTN_PLAY + 'Android beta</a>'`);
    expect(site.match(/'<a class="sn-fplay" href="' \+ ANDROID \+ '"/g)).toHaveLength(1);
    expect(press.match(/App Store<\/a>\.(?:<\/li>)?\s*(?:<li>)?<a href="\/android">Android beta: join on Google Play<\/a>/g)).toHaveLength(2);
    for (const [f, t] of [['index.html', home], ['site.js', site], ['press.html', press]]) expect(t, f).not.toMatch(/coming soon/i);
  });
});

describe('words a person reads', () => {
  it('no dash used as punctuation and no italics in what the launch wrote (the cities\' own words and source names aside)', () => {
    const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const theirs = PUBLIC.flatMap((id) => { const c = json(`data/${id}/city.json`);
      return [...Object.values(c.words || {}), ...(c.sources || []).flatMap((x) => [x.name, x.license]), c.agency, c.fineNote, ...Object.values(c.holidays || {}),
        ...hoodLinks(id).hoods.map((h) => h.name)]; })   // the landing page's neighborhoods: "Cory - Merrill" is Denver's name
      .filter(Boolean).map(esc).sort((a, b) => b.length - a.length);
    const texts = [hub, ...PUBLIC.map((id) => read(`${id}/about.html`))].map((h) => {
      let t = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
      expect(t).not.toMatch(/<em\b|<i>[^<]+<\/i>/);   // italics (a pin's dot is an empty <i>)
      for (const x of theirs) t = t.split(x).join(' ');
      return t.replace(/<[^>]+>/g, ' ');
    });
    for (const t of texts) expect(t).not.toMatch(/\s[—–]\s|\s-\s|\w—\w/);
  });
});
