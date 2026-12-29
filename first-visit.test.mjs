// curb.guide's first visit (index.html: CITY_MAPS, mapAt, IS_BOT, firstVisitCity; owner 2026-10-20) run in a VM with a fake
// browser: which map a location opens, who is never asked or sent anywhere, and that a visit is asked once. The real-browser
// check is scripts/check-first-visit.mjs (Chrome, the real page).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const HTML = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const slice = (from, to) => {
  const a = HTML.indexOf(from), b = HTML.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`index.html no longer contains ${JSON.stringify(from)}`);
  return HTML.slice(a, b + to.length);
};
const MAPS = slice('const CITY_MAPS=[', 'const CITY_FIX_MAX=20000;');
const FIRST = slice('const FIRST_VISIT=', '\n})();\n');
const SHOW_ALL = slice('function showAllCities(', '\n}\n');

const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const AT = { sf: [37.7596, -122.4148], chicago: [41.8818, -87.6278], hoboken: [40.744, -74.0305], newark: [40.7357, -74.1724], santaMonica: [34.0195, -118.4912],
  eastLA: [34.0239, -118.172], hollywood: [34.0928, -118.3287], montreal: [45.5017, -73.5673], boston: [42.3601, -71.0589], miami: [25.7617, -80.1918],
  berkeley: [37.8716, -122.2727], oakland: [37.8044, -122.2712], lodi: [40.8779, -74.0834],
  culverCity: [34.0219, -118.3965], palms: [34.0222, -118.4045], marVista: [34.0024, -118.431],
  barcelona: [41.3851, 2.1734], camden: [51.5390, -0.1426], stockholm: [59.3293, 18.0686], amsterdam: [52.3728, 4.8936], denHaag: [52.0799, 4.3113],
  rotterdam: [51.9195, 4.4772], utrecht: [52.0907, 5.1186],
  gent: [51.0543, 3.7174], valencia: [39.4699, -0.3763], madrid: [40.4168, -3.7038], strasbourg: [48.5833, 7.7458], rennes: [48.1113, -1.68],
  paris: [48.8606, 2.3376], brussels: [50.8467, 4.3525], florence: [43.7731, 11.256], lisbon: [38.7369, -9.1427], copenhagen: [55.6786, 12.5737], malmo: [55.605, 13.0038], geneva: [46.2044, 6.1432], vienna: [48.2082, 16.3738], prague: [50.0755, 14.4378], lyon: [45.764, 4.8357], buenosAires: [-34.6037, -58.3816], tokyo: [35.6762, 139.6503],
  brisbane: [-27.4698, 153.0251], sydney: [-33.8688, 151.2093], melbourne: [-37.8136, 144.9631], perth: [-31.9523, 115.8613],
  goldCoast: [-28.0026, 153.4310], adelaide: [-34.9285, 138.6007], darwin: [-12.4628, 130.8418],
  casey: [-38.0362, 145.3478], saoPaulo: [-23.5615, -46.656], rio: [-22.9068, -43.1729] };

function maps(src = MAPS) {
  const g = {}; vm.createContext(g);
  vm.runInContext(src + '\nthis.mapAt=mapAt; this.CITY_MAPS=CITY_MAPS; this.CITY_SOON=CITY_SOON; this.continentAt=continentAt;', g);
  return g;
}

// One page load: storage, user agent and the answer to the prompt are the visitor's; what the page did is recorded.
function visit({ at = 'chicago', answer = 'allow', accuracy = 30, store = {}, ua = PHONE, webdriver = false, app = false, path = '/', search = '', city = 'sf',
  embed = false, moved = false, picked = false, storage = true, src = MAPS } = {}) {
  const did = { asked: [], replaced: null, toast: null, placed: null, tracked: [], allCities: false, allAt: null };
  const localStorage = storage ? { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }
    : { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  let dragHandler = null;
  const g = {
    localStorage, EMBED: embed, CITY: city, QS: new URLSearchParams(search), whereGen: 0,
    navigator: { userAgent: ua, webdriver, geolocation: { getCurrentPosition(ok, no, opts) {
      did.asked.push(opts);
      if (moved && dragHandler) dragHandler();
      if (picked) g.whereGen++;
      if (answer === 'deny') no({ code: 1 }); else ok({ coords: { latitude: AT[at][0], longitude: AT[at][1], accuracy } });
    } } },
    window: app ? { __curbNativeGeoInstalled: true } : {},
    location: { pathname: path, replace(p) { did.replaced = p; } },
    map: { once(ev, f) { dragHandler = f; }, off() {} },
    showAllCities: (lat, lng) => { did.allCities = true; did.allAt = [lat, lng]; }, track: (e) => did.tracked.push(e), toastLink: (m, href, label) => { did.toast = { m, href, label }; }, placeFix: (p, quiet) => { did.placed = { p, quiet }; },
  };
  vm.createContext(g);
  vm.runInContext(src + '\n' + FIRST, g);
  return { did, store };
}

// The view of every map (index.html showAllCities) for a visitor at `at`: the centers it frames and its zoom cap
function allView(at, src = MAPS) {
  const seen = {};
  const g = { L: { latLngBounds: (pts) => ({ pts, pad() { return this; } }) }, map: { fitBounds: (b, o) => { seen.ids = b.pts; seen.opts = o; } } };
  vm.createContext(g);
  vm.runInContext(src + '\n' + SHOW_ALL + '\nshowAllCities(' + AT[at].join(',') + ');\nthis.CITY_MAPS=CITY_MAPS;', g);
  return { ids: g.CITY_MAPS.filter((m) => seen.ids.includes(m.center)).map((m) => m.id), opts: seen.opts, all: g.CITY_MAPS.length };
}

describe('the map at a point', () => {
  const { mapAt } = maps();
  it('each public city, by its bounds; the smaller box when two overlap', () => {
    expect(mapAt(...AT.chicago)?.id).toBe('chicago');
    expect(mapAt(...AT.hoboken)?.id).toBe('hoboken');            // inside New York City's box too
    expect(mapAt(...AT.newark)?.id).toBe('new-york');            // New York City's box reaches into New Jersey
    expect(mapAt(...AT.santaMonica)?.id).toBe('santa-monica');   // inside Los Angeles' box
    expect(mapAt(...AT.eastLA)?.id).toBe('la-county');           // unincorporated, inside both LA boxes
    expect(mapAt(...AT.hollywood)?.id).toBe('los-angeles');
    expect(mapAt(...AT.montreal)?.id).toBe('montreal');
    expect(mapAt(...AT.boston)?.id).toBe('boston');              // public since 2026-11-12
    expect(mapAt(...AT.lodi)?.id).toBe('lodi');                  // public since 2026-11-19, inside New York's wide box
    expect(mapAt(...AT.berkeley)?.id).toBe('berkeley');
    expect(mapAt(...AT.sf)?.id).toBe('sf');
  });
  it('a map with an outline holds only the points inside it (Culver City, whose box is mostly Los Angeles)', () => {
    const culver = maps().CITY_MAPS.find((m) => m.id === 'culver-city');
    const inBox = ([lat, lng]) => { const [[s, w], [n, e]] = culver.bounds; return lat >= s && lat <= n && lng >= w && lng <= e; };
    expect(culver.area.length).toBeGreaterThan(20);
    expect(mapAt(...AT.culverCity)?.id).toBe('culver-city');                 // downtown, public since 2026-12-02
    for (const p of [AT.palms, AT.marVista]) { expect(inBox(p)).toBe(true); expect(mapAt(...p)?.id).toBe('los-angeles'); }
    expect(mapAt(...culver.center)?.id).toBe('culver-city');                 // its own opening view
  });
  it('places CURB doesn\'t map are none; a map can be left out', () => {
    expect(mapAt(...AT.miami)).toBe(null);
    expect(mapAt(...AT.oakland, 'oakland')).toBe(null);
  });
});

describe('the continents (index.html CONTINENTS: Natural Earth\'s outlines under the zoomed out pins)', () => {
  it('a point is on the continent whose window holds it, or none', () => {
    const { continentAt } = maps();
    expect(continentAt(...AT.chicago)?.id).toBe('north-america');
    expect(continentAt(...AT.buenosAires)?.id).toBe('north-america');   // the Americas' outlines reach South America
    expect(continentAt(...AT.barcelona)?.id).toBe('europe');
    expect(continentAt(...AT.lyon)?.id).toBe('europe');
    expect(continentAt(...AT.tokyo)).toBe(null);
  });
  it('Barcelona, Camden, Stockholm, Amsterdam, Den Haag, Gent, Valencia, Madrid, Strasbourg, Rennes, Paris, Brussels, Florence, Lisbon, Copenhagen, Malmö, Geneva, Vienna, Prague, Rotterdam and Utrecht are the maps in Europe, and no "soon" pin is there, so its outlines load for them alone (2026-12-15)', () => {
    const { CITY_MAPS, CITY_SOON, continentAt } = maps();
    expect([...CITY_MAPS, ...CITY_SOON].filter((m) => continentAt(...m.center)?.id === 'europe').map((m) => m.id))
      .toEqual(['vienna', 'brussels', 'amsterdam', 'prague', 'madrid', 'paris', 'stockholm', 'den-haag', 'lisbon', 'rotterdam', 'florence', 'copenhagen', 'barcelona', 'gent', 'geneva', 'strasbourg', 'utrecht', 'camden', 'malmo', 'rennes', 'valencia']);   // biggest map first (Brussels's blue zones and Copenhagen's 3 hour zones, 2026-12-15)
  });
  it('outside every map, the view of every map; on a continent with maps, of those alone', () => {
    // a visitor in Europe sees its maps, one in Florida North America's, one in Japan every map, at any zoom fitBounds picks
    // (never closer than 6)
    expect(allView('lyon').ids).toEqual(['vienna', 'brussels', 'amsterdam', 'prague', 'madrid', 'paris', 'stockholm', 'den-haag', 'lisbon', 'rotterdam', 'florence', 'copenhagen', 'barcelona', 'gent', 'geneva', 'strasbourg', 'utrecht', 'camden', 'malmo', 'rennes', 'valencia']);
    const us = allView('miami');
    for (const id of ['barcelona', 'camden', 'stockholm', 'amsterdam', 'den-haag', 'gent', 'valencia', 'madrid', 'strasbourg', 'rennes', 'paris', 'brussels', 'florence', 'lisbon', 'copenhagen', 'malmo', 'geneva', 'vienna', 'prague', 'rotterdam', 'utrecht', 'brisbane', 'sydney', 'perth', 'gold-coast', 'melbourne', 'darwin', 'casey']) expect(us.ids).not.toContain(id);
    expect(us.ids.length).toBe(us.all - 28);
    const jp = allView('tokyo');
    expect(jp.ids.length).toBe(jp.all);
    for (const v of [us, jp]) expect(v.opts).toEqual({ animate: false, maxZoom: 6 });
  });
});

describe('a European city (Barcelona, Camden, Stockholm, Amsterdam, Den Haag, Gent, Valencia, Madrid, Strasbourg, Rennes, Paris, Brussels, Florence, Lisbon, Copenhagen, Malmö and Geneva, public since 2026-12-15, Prague, Rotterdam and Utrecht)', () => {
  it('its map is found by its bounds, and nothing else changes', () => {
    const { mapAt } = maps();
    expect(mapAt(...AT.barcelona)?.id).toBe('barcelona');
    expect(mapAt(...AT.camden)?.id).toBe('camden');
    expect(mapAt(...AT.stockholm)?.id).toBe('stockholm');
    expect(mapAt(...AT.amsterdam)?.id).toBe('amsterdam');
    expect(mapAt(...AT.denHaag)?.id).toBe('den-haag');
    expect(mapAt(...AT.gent)?.id).toBe('gent');
    expect(mapAt(...AT.valencia)?.id).toBe('valencia');
    expect(mapAt(...AT.madrid)?.id).toBe('madrid');
    expect(mapAt(...AT.strasbourg)?.id).toBe('strasbourg');
    expect(mapAt(...AT.rennes)?.id).toBe('rennes');
    expect(mapAt(...AT.paris)?.id).toBe('paris');
    expect(mapAt(...AT.brussels)?.id).toBe('brussels');
    expect(mapAt(...AT.florence)?.id).toBe('florence');
    expect(mapAt(...AT.lisbon)?.id).toBe('lisbon');
    expect(mapAt(...AT.copenhagen)?.id).toBe('copenhagen');
    expect(mapAt(...AT.malmo)?.id).toBe('malmo');
    expect(mapAt(...AT.geneva)?.id).toBe('geneva');
    expect(mapAt(...AT.vienna)?.id).toBe('vienna');
    expect(mapAt(...AT.rotterdam)?.id).toBe('rotterdam');
    expect(mapAt(...AT.utrecht)?.id).toBe('utrecht');
    expect(mapAt(...AT.lyon)).toBe(null);
    expect(mapAt(...AT.chicago)?.id).toBe('chicago');
  });
  it('a first visit there opens it; one elsewhere in Europe stays and is shown Europe\'s maps', () => {
    expect(visit({ at: 'barcelona' }).did.replaced).toBe('/barcelona');
    expect(visit({ at: 'camden' }).did.replaced).toBe('/camden');
    expect(visit({ at: 'stockholm' }).did.replaced).toBe('/stockholm');
    expect(visit({ at: 'amsterdam' }).did.replaced).toBe('/amsterdam');
    expect(visit({ at: 'denHaag' }).did.replaced).toBe('/den-haag');
    expect(visit({ at: 'gent' }).did.replaced).toBe('/gent');
    expect(visit({ at: 'valencia' }).did.replaced).toBe('/valencia');
    expect(visit({ at: 'madrid' }).did.replaced).toBe('/madrid');
    expect(visit({ at: 'strasbourg' }).did.replaced).toBe('/strasbourg');
    expect(visit({ at: 'rennes' }).did.replaced).toBe('/rennes');
    expect(visit({ at: 'paris' }).did.replaced).toBe('/paris');
    expect(visit({ at: 'brussels' }).did.replaced).toBe('/brussels');
    expect(visit({ at: 'florence' }).did.replaced).toBe('/florence');
    expect(visit({ at: 'lisbon' }).did.replaced).toBe('/lisbon');
    expect(visit({ at: 'copenhagen' }).did.replaced).toBe('/copenhagen');
    expect(visit({ at: 'malmo' }).did.replaced).toBe('/malmo');
    expect(visit({ at: 'geneva' }).did.replaced).toBe('/geneva');
    expect(visit({ at: 'rotterdam' }).did.replaced).toBe('/rotterdam');
    expect(visit({ at: 'utrecht' }).did.replaced).toBe('/utrecht');
    const { did } = visit({ at: 'lyon' });
    expect(did.replaced).toBe(null);
    expect(did.allAt).toEqual(AT.lyon);   // showAllCities picks the visitor's continent from the fix
    expect(did.toast).toEqual({ m: 'CURB isn\'t in your area yet.', href: '/cities', label: 'See the cities, or request yours' });
  });
});

describe('a first visit', () => {
  it('in a public city: asked once, then that city\'s map', () => {
    const { did, store } = visit({ at: 'chicago' });
    expect(did.asked).toHaveLength(1);
    expect(did.asked[0].curbSilent).toBeUndefined();   // the browser's own prompt
    expect(did.replaced).toBe('/chicago');
    expect(store.curbCityAsk).toBe('1');
  });
  it('in San Francisco: stays, centered quietly on the visitor', () => {
    const { did } = visit({ at: 'sf' });
    expect(did.replaced).toBe(null);
    expect(did.toast).toBe(null);
    expect(did.placed.quiet).toBe(true);
  });
  it('outside every map: stays, zooms out to every city and offers the cities page (owner, 2026-11-30)', () => {
    const { did } = visit({ at: 'miami' });
    expect(did.replaced).toBe(null);
    expect(did.allCities).toBe(true);
    expect(visit({ at: 'miami', moved: true }).did.allCities).toBe(false);   // a map they've moved stays where they put it
    expect(did.toast).toEqual({ m: 'CURB isn\'t in your area yet.', href: '/cities', label: 'See the cities, or request yours' });
    expect(visit({ at: 'boston' }).did.replaced).toBe('/boston');
  });
  it('a refusal, or a fix too coarse to pick a city: stays, quietly', () => {
    for (const v of [visit({ answer: 'deny' }), visit({ accuracy: 50000 })]) {
      expect(v.did.replaced).toBe(null); expect(v.did.toast).toBe(null); expect(v.did.placed).toBe(null);
    }
  });
  it('someone who started using the map meanwhile is offered their city instead of being moved', () => {
    for (const v of [visit({ moved: true }), visit({ picked: true })]) {
      expect(v.did.replaced).toBe(null);
      expect(v.did.toast).toEqual({ m: 'You\'re in Chicago.', href: '/chicago', label: 'Open the Chicago map' });
    }
  });
});

describe('never asked, never sent anywhere', () => {
  const quiet = (v, why) => { expect(v.did.asked, why).toHaveLength(0); expect(v.did.replaced, why).toBe(null); };
  it('a later visit (asked before, or a visitor from before this)', () => {
    quiet(visit({ store: { curbCityAsk: '1' } }), 'asked before');
    quiet(visit({ store: { curbOnboarded: '1' } }), 'visited before');
  });
  it('crawlers and automated browsers', () => {
    for (const ua of ['Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/140.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Linux; Android 7.0; Moto G (4)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/98.0.4695.0 Mobile Safari/537.36 Chrome-Lighthouse',
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'])
      quiet(visit({ ua }), ua);
    quiet(visit({ webdriver: true }), 'webdriver');
  });
  it('people on phones that only look like a bot are still asked', () => {
    expect(visit({ ua: 'Mozilla/5.0 (Linux; Android 11; CUBOT NOTE 20 PRO) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' }).did.replaced).toBe('/chicago');
  });
  it('the iPhone app, a city\'s own page, a shared block, a neighborhood view, an embed', () => {
    quiet(visit({ app: true }), 'the iPhone app');
    quiet(visit({ city: 'oakland', path: '/oakland' }), 'a city page');
    quiet(visit({ city: 'boston', path: '/boston' }), 'Boston');
    quiet(visit({ search: '?b=13065000' }), 'a shared block');
    quiet(visit({ search: '?bbox=-122.43,37.75,-122.40,37.77' }), 'a neighborhood');
    quiet(visit({ embed: true }), 'an embed');
  });
  it('where storage can\'t remember the ask, it is never made', () => {
    quiet(visit({ storage: false }), 'blocked storage');
  });
});

// Brisbane (public 2026-12-15), the first map outside Europe and the Americas, on Oceania's outlines
describe('Oceania (Brisbane and Sydney, public since 2026-12-15, and Perth, the Gold Coast, Melbourne, Darwin and Casey, since 2026-12-16)', () => {
  it('Australia is on Oceania\'s outlines (index.html CONTINENTS), and Brisbane, Sydney, Perth, the Gold Coast, Melbourne, Darwin and Casey are its maps', () => {
    const { continentAt, CITY_MAPS, mapAt } = maps();
    expect(continentAt(...AT.brisbane)?.id).toBe('oceania');
    expect(continentAt(...AT.adelaide)?.id).toBe('oceania');
    expect(CITY_MAPS.filter((m) => continentAt(...m.center)?.id === 'oceania').map((m) => m.id)).toEqual(['brisbane', 'casey', 'sydney', 'perth', 'gold-coast', 'melbourne', 'darwin']);
    expect(mapAt(...AT.brisbane)?.id).toBe('brisbane');
    expect(mapAt(...AT.sydney)?.id).toBe('sydney');
    expect(mapAt(...AT.perth)?.id).toBe('perth');
    expect(mapAt(...AT.goldCoast)?.id).toBe('gold-coast');
    expect(mapAt(...AT.melbourne)?.id).toBe('melbourne');
    expect(mapAt(...AT.darwin)?.id).toBe('darwin');
    // (Casey, in Melbourne's south-east: its own box, apart from the City of Melbourne's)
    expect(mapAt(...AT.casey)?.id).toBe('casey');
    expect(mapAt(...AT.adelaide)).toBe(null);
  });
  it('a first visit in Brisbane, Sydney, Perth, the Gold Coast, Melbourne, Darwin or Casey opens it; one elsewhere in Australia stays and is shown Oceania\'s maps', () => {
    expect(visit({ at: 'brisbane' }).did.replaced).toBe('/brisbane');
    expect(visit({ at: 'sydney' }).did.replaced).toBe('/sydney');
    expect(visit({ at: 'perth' }).did.replaced).toBe('/perth');
    // (the Gold Coast, an hour south of Brisbane: each opens its own)
    expect(visit({ at: 'goldCoast' }).did.replaced).toBe('/gold-coast');
    expect(visit({ at: 'melbourne' }).did.replaced).toBe('/melbourne');
    expect(visit({ at: 'darwin' }).did.replaced).toBe('/darwin');
    expect(visit({ at: 'casey' }).did.replaced).toBe('/casey');
    const adelaide = visit({ at: 'adelaide' });
    expect(adelaide.did.replaced).toBe(null);
    expect(adelaide.did.allCities).toBe(true);
    expect(allView('adelaide').ids).toEqual(['brisbane', 'casey', 'sydney', 'perth', 'gold-coast', 'melbourne', 'darwin']);
    expect(allView('lyon').ids).not.toContain('sydney');
    expect(allView('lyon').ids).not.toContain('perth');
    expect(allView('lyon').ids).not.toContain('gold-coast');
    expect(allView('lyon').ids).not.toContain('melbourne');
    expect(allView('lyon').ids).not.toContain('darwin');
    expect(allView('lyon').ids).not.toContain('casey');
  });
});

describe('South America (São Paulo, at its launch)', () => {
  it('São Paulo is on the Americas\' outlines (index.html CONTINENTS: the Americas\' window reaches it) and is its own map', () => {
    const { continentAt, CITY_MAPS, mapAt } = maps();
    expect(continentAt(...AT.saoPaulo)?.id).toBe('north-america');
    expect(CITY_MAPS.some((m) => m.id === 'sao-paulo')).toBe(true);
    expect(mapAt(...AT.saoPaulo)?.id).toBe('sao-paulo');
    expect(mapAt(...AT.rio)).toBe(null);
  });
  it('a first visit in São Paulo opens it; one in Rio de Janeiro stays and is shown the Americas\' maps, São Paulo\'s among them', () => {
    expect(visit({ at: 'saoPaulo' }).did.replaced).toBe('/sao-paulo');
    const rio = visit({ at: 'rio' });
    expect(rio.did.replaced).toBe(null);
    expect(rio.did.allCities).toBe(true);
    expect(allView('rio').ids).toContain('sao-paulo');
    expect(allView('lyon').ids).not.toContain('sao-paulo');
  });
});
