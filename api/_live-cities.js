// The cities CURB already has a map for, found by name: "Request a city" (api/city-request.js) answers a request for one
// with a link to its map instead of filing it. San Francisco, every public city in lib/city-configs.js and Boston (built
// by hand, so not in that file; public since 2026-11-12): a city that is built but not public yet carries `preview`
// there and is still a request like any other (Lodi, NJ, from 2026-11-11 until it went public on 2026-11-19)
// (scripts/cities/public.mjs; api/_live-cities.test.mjs checks both lists agree).
//
// A name matches without accents, case or punctuation, with Saint / St. the same, and by a few short names people type
// (NYC, LA, Philly). A state or province, typed in its own field or after the city ("Paterson, NJ", "Paterson New
// Jersey"), has to be the live city's: Glendale, Arizona is a request like any other. With none typed, the name alone
// decides. The folding matches scripts/cities/city-requests.mjs (the issue filer, which is not deployed, so it can't be
// imported here); the test holds the two together.
//
// The LA County map is not one city but the unincorporated communities around Los Angeles, and people ask for those by
// name ("Florence Graham, CA", 2026-11-11). New York City's map covers its boroughs, which people ask for the same way
// ("Queens, NY", 2026-12-03). PLACES holds the ones a map covers; a request for one is answered with that place's name
// and the map it is on.
import '../lib/city-configs.js';

const plain = (s) => String(s || '').replace(/\./g, '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z\p{L}]+/gu, ' ').trim();
const cityKey = (s) => plain(s).split(' ').map((w) => ({ st: 'saint', ste: 'sainte', ft: 'fort', mt: 'mount' }[w] || w)).join(' ');

// the live cities' states and provinces → their postal codes; a country outside the US and Canada (a city's region in Europe)
// → its name, the way the issue filer writes it
const CODES = {
  Alberta: 'AB', California: 'CA', Colorado: 'CO', 'District of Columbia': 'DC', Illinois: 'IL', Manitoba: 'MB', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN',
  'New Jersey': 'NJ', 'New York': 'NY', Ontario: 'ON', Pennsylvania: 'PA', Quebec: 'QC', Texas: 'TX', Virginia: 'VA', Wisconsin: 'WI',
  Spain: 'spain', 'United Kingdom': 'united kingdom', Sweden: 'sweden', Netherlands: 'netherlands', Belgium: 'belgium', France: 'france',
  Italy: 'italy', Portugal: 'portugal', Denmark: 'denmark', Switzerland: 'switzerland', Australia: 'australia', Austria: 'austria',
  'Czech Republic': 'czech republic', Brazil: 'brazil',
};
const CANADA = new Set(['AB', 'MB', 'ON', 'QC']);
const COUNTRY_US = new Set(['us', 'usa', 'u s', 'u s a', 'united states', 'united states of america', 'america']);
// a country outside the US and Canada in the languages people type it in (Europe's, Australia), and the region its city.json (which
// names the country) doesn't
const COUNTRY_EU = { Spain: new Set(['spain', 'espana', 'espanya', 'es', 'esp']),
  'United Kingdom': new Set(['united kingdom', 'uk', 'gb', 'great britain', 'britain', 'england']),
  Sweden: new Set(['sweden', 'sverige', 'se', 'swe']),
  Netherlands: new Set(['netherlands', 'the netherlands', 'nederland', 'holland', 'nl', 'nld', 'pays bas', 'niederlande']),
  Belgium: new Set(['belgium', 'belgie', 'belgique', 'belgien', 'be', 'bel']),
  France: new Set(['france', 'fr', 'fra', 'frankreich', 'francia']),
  Italy: new Set(['italy', 'italia', 'it', 'ita', 'italien', 'italie']),
  Portugal: new Set(['portugal', 'pt', 'prt']),
  Denmark: new Set(['denmark', 'danmark', 'dk', 'dnk', 'danemark', 'dinamarca', 'danimarca']),
  Switzerland: new Set(['switzerland', 'suisse', 'schweiz', 'svizzera', 'svizra', 'ch', 'che', 'suiza', 'suica', 'zwitserland']),
  Australia: new Set(['australia', 'au', 'aus', 'australie', 'australien']),
  Austria: new Set(['austria', 'osterreich', 'oesterreich', 'at', 'aut', 'autriche', 'oostenrijk']),
  'Czech Republic': new Set(['czech republic', 'czechia', 'cesko', 'ceska republika', 'cz', 'cze', 'tschechien', 'tchequie', 'republique tcheque',
    'chequia', 'republica checa', 'repubblica ceca', 'tsjechie']),
  // in Portuguese, English, Spanish, German and French
  Brazil: new Set(['brazil', 'brasil', 'br', 'bra', 'brasilien', 'bresil']) };
// the province too; London for Camden, and Stockholm's county, "Stockholms län"
const REGION_EU = { barcelona: ['catalonia', 'catalunya', 'cataluna', 'barcelona'], camden: ['london', 'greater london'],
  stockholm: ['stockholm', 'stockholms lan', 'stockholm county'],
  // their provinces, in Dutch and English; Gent's Flanders too
  amsterdam: ['north holland', 'noord holland'], 'den-haag': ['south holland', 'zuid holland'],
  gent: ['east flanders', 'oost vlaanderen', 'flanders', 'vlaanderen'],
  // (Utrecht's province shares its name)
  rotterdam: ['south holland', 'zuid holland'], utrecht: ['utrecht', 'provincie utrecht', 'province of utrecht'],
  // the Region, in English, French and Dutch, and as people name it, by the city
  brussels: ['brussels capital region', 'brussels region', 'region de bruxelles capitale', 'bruxelles capitale', 'brussels hoofdstedelijk gewest',
    'brussels gewest', 'brussels', 'bruxelles', 'brussel'],
  // their autonomous communities in Spanish, Valencian and English, and Valencia's province
  valencia: ['comunitat valenciana', 'comunidad valenciana', 'valencian community', 'pais valencia', 'valencia'],
  madrid: ['comunidad de madrid', 'community of madrid', 'madrid'],
  // their départements and regions, Strasbourg's Alsace and Rennes's Brittany too
  paris: ['paris', 'ile de france'], strasbourg: ['bas rhin', 'grand est', 'alsace'], rennes: ['ille et vilaine', 'bretagne', 'brittany'],
  // Tuscany in Italian and English, and its province, by name and code
  florence: ['toscana', 'tuscany', 'firenze', 'fi'],
  // its district and metropolitan area, in Portuguese and English
  lisbon: ['lisboa', 'lisbon', 'distrito de lisboa', 'lisbon district', 'area metropolitana de lisboa', 'lisbon metropolitan area', 'grande lisboa'],
  // the Capital Region in Danish and English, and Greater Copenhagen (the folding keeps the ø: "københavn")
  copenhagen: ['hovedstaden', 'region hovedstaden', 'capital region', 'capital region of denmark', 'københavn', 'kobenhavn', 'copenhagen',
    'greater copenhagen', 'storkøbenhavn', 'storkobenhavn'],
  // its county and region, Skåne, in Swedish (folded: "Skåne län" is "skane lan") and English
  malmo: ['skane', 'skane lan', 'region skane', 'skane county', 'scania'],
  // the Canton (the République et canton de Genève) in French, English, German and Italian, and its code
  geneva: ['geneve', 'geneva', 'canton de geneve', 'canton of geneva', 'republique et canton de geneve', 'genf', 'kanton genf', 'ginevra',
    'cantone di ginevra', 'ge'],
  // its state, Queensland, by name and code, and South East Queensland (never "CA": Brisbane, California is a request like any other)
  brisbane: ['queensland', 'qld', 'south east queensland', 'seq', 'brisbane'],
  // its state, New South Wales, by name and code, and Greater Sydney (never "NS": Sydney, Nova Scotia is a request like any other)
  sydney: ['new south wales', 'nsw', 'greater sydney', 'sydney'],
  // its state, Western Australia, by name and code, and Greater Perth (never Perth, Scotland or Perth, Ontario: requests like any other)
  perth: ['western australia', 'wa', 'greater perth', 'perth'],
  // its state, Wien, a city and a state at once, in German and English
  vienna: ['wien', 'vienna'],
  // its state, Queensland, by name and code, and South East Queensland (never Gold Coast, Chicago or Long Island's: requests like any
  // other)
  'gold-coast': ['queensland', 'qld', 'south east queensland', 'seq', 'gold coast'],
  // its state, Victoria, by name and code, and Greater Melbourne (never "FL": Melbourne, Florida is a request like any other)
  melbourne: ['victoria', 'vic', 'greater melbourne', 'melbourne'],
  // its territory, the Northern Territory, by name and code, and the Top End (never "MN" or "CA": Darwin, Minnesota or California is a
  // request like any other)
  darwin: ['northern territory', 'nt', 'top end', 'darwin'],
  // its state, Victoria, by name and code, and Greater Melbourne and its south-east (never "IL" or "ACT": Casey, Illinois, and the
  // Canberra suburb are requests like any other)
  casey: ['victoria', 'vic', 'greater melbourne', 'melbourne', 'south east melbourne', 'south eastern melbourne'],
  // its region is the city itself, Hlavní město Praha, in Czech (folded) and English (never "OK" or "NE": Prague, Oklahoma or Nebraska
  // is a request like any other)
  prague: ['hlavni mesto praha', 'praha', 'prague', 'capital city of prague'],
  // its state, São Paulo, by name and code, and Greater São Paulo (folded without accents: "sao paulo")
  'sao-paulo': ['sao paulo', 'sp', 'estado de sao paulo', 'sao paulo state', 'grande sao paulo', 'greater sao paulo', 'regiao metropolitana de sao paulo'] };
// a name another place people ask for shares (Camden, New Jersey): answered only when the request names the city's own region
// or country, never by the name alone
// (Casey: a bare "Casey" is as likely Casey, Illinois)
const NEEDS_REGION = new Set(['camden', 'casey']);
// other names people type for a live city
const ALIASES = {
  sf: ['sf'],
  'new-york': ['new york', 'nyc'],
  'los-angeles': ['la'],
  'la-county': ['la county', 'los angeles county', 'unincorporated los angeles county'],
  'washington-dc': ['washington', 'dc', 'district of columbia'],
  philadelphia: ['philly'],
  // The Hague in English and French, and its formal name; Ghent in English and French
  'den-haag': ['the hague', 'hague', 's gravenhage', 'la haye'],
  gent: ['ghent', 'gand'],
  brussels: ['bruxelles', 'brussel', 'brussels capital region', 'region de bruxelles capitale', 'brussels hoofdstedelijk gewest'],   // French, Dutch, the Region
  strasbourg: ['strassburg', 'straßburg'],   // in German
  florence: ['firenze', 'florenz', 'florencia'],   // in Italian, German and Spanish
  lisbon: ['lisboa', 'lissabon', 'lisbonne', 'lisbona'],   // in Portuguese, German and Dutch, French and Italian
  // in Danish (and typed without its ø), German and Dutch, French and Spanish, Portuguese, Italian and Swedish
  copenhagen: ['københavn', 'kobenhavn', 'kopenhagen', 'copenhague', 'copenhaga', 'copenaghen', 'kopenhamn'],
  // in Danish and Norwegian, and its ö typed "oe" ("Malmo" is its own name folded)
  malmo: ['malmø', 'malmoe'],
  // in French (Genève, typed with or without its accent), German, Italian, Spanish and Portuguese
  geneva: ['geneve', 'genf', 'ginevra', 'ginebra', 'genebra'],
  // in German, French, Spanish and Portuguese ("Vienna" is its English and Italian name)
  vienna: ['wien', 'vienne', 'viena'],
  // as Australians shorten it
  brisbane: ['brissie'],
  // its council's name
  'gold-coast': ['city of gold coast'],
  // its council's name
  melbourne: ['city of melbourne'],
  // its council's name, and its CBD
  darwin: ['city of darwin', 'darwin city', 'darwin cbd'],
  // its council's name
  casey: ['city of casey'],
  // in Czech, German, and Italian, Spanish, Portuguese and Polish
  prague: ['praha', 'prag', 'praga'],
  // as Brazilians call it, and the city as against the state
  'sao-paulo': ['sampa', 'sao paulo capital', 'sao paulo city', 'city of sao paulo', 'cidade de sao paulo'],
};

export const LIVE = [
  { id: 'sf', name: 'San Francisco', region: 'California', url: '/' },
  ...Object.values(globalThis.CITY_CONFIGS).filter((c) => !c.preview)
    .map((c) => ({ id: c.id, name: c.name, region: c.region, url: `/${c.id}` })),
  { id: 'boston', name: 'Boston', region: 'Massachusetts', url: '/boston' },
].map((c) => ({
  ...c,
  code: CODES[c.region] || '',
  keys: new Set([cityKey(c.name), ...(ALIASES[c.id] || [])]),
}));

// The communities a map covers, by the neighborhood the map files them under, or the borough its neighborhoods name
// (data/<id>/city.json `neighborhoods`; the test checks each is there) → the names people type. `map` is how the answer
// names the map. Left out on purpose: the LA County areas named after a city CURB has no map for (Arcadia, the San
// Gabriel ones), so a request for that city is never mistaken for them; and Staten Island, 4 block sides with almost no
// alternate side parking.
const COMMUNITIES = {
  'la-county': {
    map: 'LA County',
    places: {
      'East Los Angeles': ['East Los Angeles', 'East LA'],
      'Florence-Firestone': ['Florence-Firestone', 'Florence-Graham'],
      'South Whittier': ['South Whittier'],
      'West Whittier/Los Nietos': ['West Whittier', 'Los Nietos', 'West Whittier-Los Nietos'],
      Willowbrook: ['Willowbrook'],
      'Hacienda Heights': ['Hacienda Heights'],
      'East Rancho Dominguez': ['East Rancho Dominguez'],
      'Rowland Heights': ['Rowland Heights'],
      'North Whittier': ['North Whittier'],
    },
  },
  'new-york': {
    map: 'New York City',
    places: {
      Queens: ['Queens'],
      Brooklyn: ['Brooklyn'],
      Bronx: ['Bronx', 'The Bronx'],
      Manhattan: ['Manhattan'],
    },
  },
};
export const PLACES = Object.entries(COMMUNITIES).flatMap(([id, { map, places }]) => {
  const { region, code, url } = LIVE.find((c) => c.id === id);
  return Object.entries(places).flatMap(([hood, names]) => names.map((name) => (
    { id, name, region, code, url, map, hood, keys: new Set([cityKey(name)]) })));
});
const FINDABLE = [...LIVE, ...PLACES];   // a city's own name wins over a community's

// A state or province typed a letter or two off ("Los angeles, Califirnia", 2026-12-13, issue #80, filed as a request for
// a city CURB has): 5 letters or more and one edit from the city's own name, two from 8 letters. No real state or province
// is that close to a live city's (the test holds it), so Glendale, Arizona stays a request.
function within(a, b, k) {
  if (Math.abs(a.length - b.length) > k) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...cur) > k) return false;
    prev = cur;
  }
  return prev[b.length] <= k;
}
export const nearRegion = (typed, name) => typed.length >= 5 && within(typed, name, typed.length >= 8 ? 2 : 1);
const isRegion = (p, c) => p === plain(c.region) || p === c.code.toLowerCase() || nearRegion(p, plain(c.region)) || (REGION_EU[c.id] || []).includes(p);
const isCountry = (p, c) => COUNTRY_US.has(p) || (p === 'canada' && CANADA.has(c.code)) || !!COUNTRY_EU[c.region]?.has(p);
// The typed state, province or country words agree with the city's: none typed (or only its country), or one of them is
// its state or province, by name or code.
function regionAgrees(parts, c) {
  const typed = parts.map(plain).filter((p) => p && !isCountry(p, c));
  return !typed.length || typed.some((p) => isRegion(p, c));
}

/** The live city a request names, as { id, name, url }, or the community on a live map, as { id, name, url, map } (id and
 *  url are the map's, name the community's), or null: the request is for somewhere CURB doesn't cover yet. */
export function liveCity(city, region = '') {
  const regionParts = String(region || '').split(',');
  // `tail`: words typed after the name with no comma. They must be the city's own state or country ("Paterson NJ"), so
  // "Oakland Park" is never Oakland.
  const find = (name, tail, parts) => FINDABLE.find((c) => c.keys.has(cityKey(name))
    && (!tail || isRegion(tail, c) || isCountry(tail, c)) && regionAgrees(parts, c)
    && (!NEEDS_REGION.has(c.id) || tail || parts.some(plain)));
  const [head, ...after] = String(city || '').split(',');
  const words = plain(head).split(' ');
  // the whole city field ("Washington, DC"), then the name before a comma, then before its last words
  let hit = find(city, '', regionParts);
  for (let k = words.length; !hit && k >= 1; k--) {
    hit = find(words.slice(0, k).join(' '), words.slice(k).join(' '), [...after, ...regionParts]);
  }
  return hit ? { id: hit.id, name: hit.name, url: hit.url, ...(hit.map ? { map: hit.map } : {}) } : null;
}
