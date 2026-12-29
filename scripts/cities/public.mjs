// Which city maps are public, the one list (owner, 2026-10-20). A public city's page (scripts/cities/city-page.mjs) is
// indexed, with a real title, description, canonical URL and share card; it gets a readable page at /<id>/about
// (scripts/cities/city-pages.mjs), a place on curb.guide/cities and in sitemap.xml (scripts/build-hood-pages.mjs), and
// curb.guide sends a first visit there when the visitor is inside its bounds (index.html CITY_MAPS, written by
// scripts/cities/configs.mjs). Every other built city stays a preview: noindex, "(preview)" in its title, unlisted.
// Boston is public too (owner, 2026-11-12), but built by hand (boston-page.mjs, boston-pages.mjs), with no city.json: its
// place in CITY_MAPS, on /cities, in the sitemap and in "Request a city" comes from BOSTON below, never from PUBLIC.
//
// Making a built city public is one line here, then run, in order:
//   node scripts/cities/configs.mjs && node scripts/cities/city-page.mjs && node scripts/cities/boston-page.mjs \
//     && node scripts/cities/city-pages.mjs && node scripts/cities/city-hoods.mjs && npm run build:hoodpages
export const PUBLIC = [
  'berkeley', 'chicago', 'denver', 'glendale', 'hoboken', 'la-county', 'lodi', 'los-angeles', 'madison', 'milwaukee',
  'montreal', 'new-york', 'norfolk', 'oakland', 'paterson', 'philadelphia', 'pittsburgh', 'riverside', 'sacramento',
  'saint-paul', 'san-diego', 'san-jose', 'santa-monica', 'somerville', 'toronto', 'washington-dc',
  // owner, 2026-11-30: "lets make them public if we have the data" (Revere waits on its hours, West Hollywood on its terms)
  'everett', 'grand-rapids', 'malden', 'santa-ana', 'santa-barbara',
  // with their snow watches (Calgary emails, Winnipeg switches itself): owner, 2026-11-30
  'calgary', 'winnipeg',
  // owner, 2026-12-01: "Make it public", with its hours from 10 signs (8 AM to 2 PM) and its holidays still unknown
  'revere',
  // owner, 2026-12-02: "Make it public now", the day the City said its layer is public domain (night routes not yet)
  'culver-city',
  // owner, 2026-12-08: "All four now" (Edmonton with its own switch; Ottawa, Sherbrooke and Trois-Rivières with the night refresh)
  'edmonton', 'ottawa', 'sherbrooke', 'trois-rivieres',
  // owner, 2026-12-14: "as soon as we can build a city we build it and publish it"; the City's Parking Zones are Public Domain
  'austin',
  // owner, 2026-12-14: "as soon as we can build a city we build it and publish it"; the City's winter parking rule (Sec.
  // 11-6-49) on TIGER/Line (public domain) and OpenStreetMap (ODbL, credited)
  'rochester-mn',
  // owner, 2026-12-14: "as soon as we can build a city we build it and publish it", with the weekly view the owner picked that
  // day; the City's weekly calendar (Sec. 33-97.8) on TIGER/Line (public domain) and OpenStreetMap (ODbL, credited)
  'duluth',
  // owner, 2026-12-14: "as soon as we can build a city we build it and publish it"; Open Data Buffalo answered that day that its
  // data is free for public use (credit Open Data Buffalo): the winter night ban on bus routes (Ch. 479, Sec. 15.45) from the
  // City's NFTA Route Winter Parking Restrictions layer and 2026-27 list, its parking summonses (public domain) and TIGER/Line
  'buffalo',
  // owner, 2026-12-14: "as soon as we can build a city we build it and publish it", with the daily view the owner picked that
  // day; Open Data Syracuse said that day its parking violations data may be used with credit: odd/even parking (Sec.
  // 15-318(a)(2)) on the blocks its tickets place, on TIGER/Line (public domain) and OpenStreetMap (ODbL, credited)
  'syracuse',
  // owner, 2026-12-14: Barcelona, Europe's first, translated before launch (page and alerts in Spain's Spanish) with the paid
  // card "Hours + price"; the City's regulated parking sections (Open Data BCN, CC BY 4.0, credit Ajuntament de Barcelona) on
  // OpenStreetMap (ODbL, credited)
  'barcelona',
  // owner, 2026-12-15: Camden (London), Britain's first, in British English (its page, about pages and alerts) with the shared
  // paid card's prices and no maximum stay; Camden Council's parking bays (OGL v3.0, credit Camden Council) on OpenStreetMap
  // streets (ODbL, segments.json marked), its bay suspensions read live
  'camden',
  // owner, 2026-12-14: "as soon as we can build a city we build it and publish it" (its turn after Camden, 2026-12-15): Stockholm,
  // Sweden's first, in Swedish (its page, about pages and alerts; English a tap away); the City's service days (Servicedagar,
  // free to reuse with no licence, credited) on OpenStreetMap streets (ODbL, segments.json marked)
  'stockholm',
  // owner, 2026-12-14: translate before launch (its turn after Stockholm, 2026-12-15): Amsterdam, Den Haag and Gent, the first in
  // the Netherlands and Belgium, in Dutch (Gent in Belgium's words; English a tap away) with the shared paid card's prices; each
  // City's parking bays (Amsterdam and Den Haag CC0, with RDW's paid areas, CC0; Gent under the Modellicentie Gratis Hergebruik,
  // credit Stad Gent) on the countries' own road files (NWB, CC0; Gent's road segments), Gent's temporary bans read live
  'amsterdam', 'den-haag', 'gent',
  // owner, 2026-12-15 (their turn after the Dutch cities): Valencia and Madrid, in Spain's Spanish with the shared paid card;
  // Valencia's ORA blue and green zones from the colour of its road markings, its orange zone left out until the page has a
  // "paid, then residents only" view; Madrid's SER spaces, priced by environmental label. Each City's data (CC BY 4.0, credited)
  // on OpenStreetMap streets (ODbL, segments.json marked)
  'valencia', 'madrid',
  // owner, 2026-12-15: translate before launch (its turn after the Dutch cities): Strasbourg, Rennes and Paris, France's first, in
  // France's French (page and alerts; English a tap away) with the paid card "Hours + price"; Strasbourg's rows of marked parking
  // (Licence Ouverte 2.0, credited), Rennes Métropole's paid streets and bays and the Ville de Paris's parking placements (both
  // ODbL) on OpenStreetMap streets (ODbL, segments.json marked); Rennes only on the sides a 2024 paid bay backs
  'strasbourg', 'rennes', 'paris',
  // owner, 2026-12-14: "as soon as we can build a city we build it and publish it" (its turn after France, 2026-12-15): Brussels,
  // the Brussels-Capital Region, in French, Belgium's Dutch and English (the page picks one, the ⓘ menu offers the other two;
  // alerts in the page's language) with the shared paid card; parking.brussels's spaces and rule table (CC BY 4.0, credited) on
  // OpenStreetMap streets (ODbL, segments.json marked); its blue (disc) zones left out
  'brussels',
  // owner, 2026-12-14: "as soon as we can build a city we build it and publish it" (its turn after Brussels, 2026-12-15): Florence,
  // in Italian, the Comune's street cleaning schedule (Alia's, CC BY-NC-SA 4.0, credited with the operator) on its own segments,
  // both sides; "settimane dispari/pari" read as the weekday on odd or even dates (Alia's FAQ and lookup, the signs)
  'florence',
  // owner, 2026-12-14: "as soon as we can build a city we build it and publish it" (its turn after Florence, 2026-12-15): Lisbon,
  // in Portugal's Portuguese (page and alerts; English a tap away) with the shared paid card; EMEL's paid and residents' lines (CC
  // BY-SA, credited) on OpenStreetMap streets (ODbL, segments.json marked), a side drawn only along its lines where they cover part
  // of it; the curbs paid by day and residents' at night left out, as Valencia's orange zone
  'lisbon',
  // owner, 2026-12-14: translate before launch (its turn after Lisbon, 2026-12-15): Copenhagen, Denmark's first, in Danish (page,
  // readable pages and alerts; English a tap away) with the shared paid card, the zone's rates and the residents' licence; the
  // Kommune's parking stretches by side of the street (CC BY 4.0, "Indeholder data fra data.kk.dk") on its own street centerlines;
  // the 3 hour zones left out until a time limit kind exists
  'copenhagen',
  // owner, 2026-12-14: "as soon as we can build a city we build it and publish it" (its turn after Copenhagen, 2026-12-15): Malmö,
  // Sweden's second, in Swedish with the City's own word (miljöparkering) on its page, readable pages and alerts; the City's
  // Miljöparkering lines (CC0, credit "Malmö stad"; the City pointed us to them on 15 December), a ban once a month on a date, on
  // OpenStreetMap streets (ODbL, segments.json marked); 11 of 11 signs read in Street View agree (malmo.md)
  'malmo',
  // owner, 2026-12-14: translate before launch (its turn after Malmö, 2026-12-15): Geneva, Switzerland's first, in Switzerland's French
  // (page and alerts; English a tap away) with the shared paid card, its Blue Zone a kind of its own (rule flag 512: free with the
  // parking disc, Monday to Saturday 8 to 19, the macaron zone on its card) in its own cerulean, on the map and on the share card's
  // sign (owner pick 2026-12-15, "Launch with blue"); the Canton's map of street parking (SITG, access level A, credited with its
  // extraction date) on OpenStreetMap streets (ODbL, segments.json marked); the free white zones whose disc limit holds at any hour
  // left out until a time limit kind exists
  'geneva',
  // owner, 2026-12-15: data + licence + gates = publish (Street View 11 of 11): Brisbane, Australia's first and the first outside
  // Europe and the Americas, in Australian English (page, readable pages and alerts; "Clearway", "8:30am"); Brisbane City Council's
  // clearways, no stopping yellow lines and meters (CC BY 4.0, monthly, credited), each clearway at its own signs' hours from the
  // Council's sign register, on OpenStreetMap streets (ODbL, segments.json marked); Oceania's map on /cities
  'brisbane',
  // owner, 2026-12-15 (UTC): data + licence + gates = publish (Street View 9 of 10, the tenth fixed): Sydney, Australia's second, in
  // Australian English, without Transport for NSW's 2018 clearway file (owner pick "A": Street View found clearways extended since);
  // Waverley's kerbs and the Chatswood CBD's signs (Waverley and Willoughby councils, CC BY 4.0 on the Transport for NSW Open Data Hub),
  // the New Year's Eve and Australia Day special event clearways typed from Transport for NSW's pages, on OpenStreetMap streets (ODbL,
  // segments.json marked); its title, about page and /cities card name what it covers
  'sydney',
  // owner, 2026-12-16 (UTC): data + licence + gates + Street View = publish (10 sides read: of the 9 drawn, 8 agree, 1 differs on
  // Sunday's fee alone, the map asking a fee the sign doesn't): Perth, Australia's third and Western Australia's first, in Australian
  // English; the City of Perth's Parking Bays Restrictions (CC BY 4.0, credited) on OpenStreetMap streets (ODbL, segments.json
  // marked), the fee schedule's rates by area, holidays by Road Traffic Code r 303; its title, about page and /cities card say it
  // covers the City of Perth's own streets, mostly the CBD
  'perth',
  // owner, 2026-12-16 (UTC): data + licence + gates + Street View = publish (10 sides read: 9 agree; the tenth, Hedges Avenue's "P NO
  // LIMIT" signs typed as 3 hour bays, the map the stricter, now left out): the Gold Coast, Australia's fourth and Queensland's second,
  // in Australian English; the City of Gold Coast's Parking Bays (CC BY 4.0, credited) on OpenStreetMap streets (ODbL, segments.json
  // marked), its meters at the City's published fees by area, its Traffic Areas' limits, loading zones; no clearways or no stopping
  // (the City publishes none, and its about page says so); its title, about page and /cities card say it covers the City's parking bays
  'gold-coast',
  // owner, 2026-12-16 (UTC), "Launch without them": data + licence + gates + Street View = publish (18 sides read: the 13 drawn all
  // agree; the 5 that disagreed are in what is now left out: plain "2P" and "1P" codes signed METER, sensors silent for months, and MP3P,
  // twice signed "2P METER", until the City confirms it): Melbourne, Australia's fifth and Victoria's first, in Australian English;
  // the City of Melbourne's parking zones and sign plates (CC BY 4.0 on its own portal, credited) placed by its bay sensors on
  // OpenStreetMap streets (ODbL, segments.json marked), its meters at the City's fees by area and hour, its loading zones (most on
  // kerbs metered after 4pm); no clearways (no open data has them, and its about page says so); its title, about page and /cities card
  // say it covers the City's metered kerbs and loading zones where its sensors place them
  'melbourne',
  // owner, 2026-12-16 (UTC), "Fix and recheck": data + licence + gates + Street View = publish (12 drawn sides read, all agree; the 2
  // that disagreed, a school's Kiss & Go kerb and a stretch signed Zone C over bays typed Zone B, are left out now with every paid bay
  // along the CBD's schools and the four stretches whose sign plate names another zone): Darwin, Australia's sixth and the Northern
  // Territory's first, in Australian English; the City of Darwin's CBD bays (CC BY 4.0, credited) on OpenStreetMap streets (ODbL,
  // segments.json marked), Zones A, B and C at the City's Fees and Charges 2026/27, free 1/4P bays and loading zones; no yellow lines
  // or clearways (no data, and its about page says so); its title, about page and /cities card say it covers the CBD
  'darwin',
  // owner, 2026-12-16 (UTC): data + licence + gates + Street View = publish (11 sides read, all agree, 2 in part): Casey, Australia's
  // seventh and Victoria's second, in Australian English; the City of Casey's Parking Restriction Zones ("CC BY 3" on its own portal,
  // credited) on OpenStreetMap streets (ODbL, segments.json marked): no stopping zones and yellow lines, bus zones, school zones on the
  // government school terms' days, time limits, loading zones, worded "No stopping"; its No Parking signs, car parks, accessible bays and
  // permit zones left out (its about page says so); its title, about page and /cities card say it covers the whole City
  'casey',
  // prepared 2026-12-18 on build/vienna-launch for the owner's go (data + licence + gates + Street View, 7 of 13 agree, in
  // docs/multi-city/vienna.md): Vienna, Austria's first, in Austria's German (page and alerts; English a tap away), a zone fill on the
  // City's own data (CC BY 4.0, "Datenquelle: Stadt Wien – data.wien.gv.at"): the short-stay zone on the kerbs its map shows parking
  // along, the shopping streets' own hours, loading zones and residents' spots, on the City's street graph
  'vienna',
  // owner, 2026-12-18: build Prague now, public the day TSK posts the 2027 block cleaning dates, or sooner with the paid zones and a
  // confirmed licence (this entry is the prepared launch): Prague, the Czech Republic's first and CURB's first city in Czech; TSK's
  // block cleaning (LUK: public data about a public service, credited, TSK's email of 18 December 2026) and the paid zones (TSK's
  // sections and tariffs from Golemio; Prague's open data catalogue: no copyrighted work, not a protected database) on OpenStreetMap
  // streets (ODbL, segments.json marked); its page, readable pages and alerts in Czech
  'prague',
  // 2026-12-19, the owner's standing rule, data + licence + gates + Street View = publish (three Street View rechecks; the third: hours
  // and sides agree on all 8 sides read, short stretches no layer places listed in docs/multi-city/sao-paulo.md): São Paulo, CURB's first city in South America and Brazil's first, in Brazil's Portuguese (page, readable
  // pages and alerts; English a tap away) with the shared paid card; the City's Zona Azul layer on GeoSampa (CC BY-SA 4.0, credited
  // "GeoSampa / Prefeitura de São Paulo", source CET) on OpenStreetMap streets (ODbL, segments.json marked for both), each side by
  // its parity; holidays stop the Zona Azul but where its signs give holiday hours, as the City's notices list them
  'sao-paulo',
  // owner pick 2026-12-18, "Yes, on January 1" (2027), parking kerbs only: public since 2027-01-01, the launch prepared on
  // build/rotterdam-utrecht-launch (data + licence + gates + Street View: Rotterdam 7 of 10 sides agree, 1 partly, 2 inconclusive;
  // Utrecht 8 of 12, 1 partly, 3 inconclusive; docs/multi-city/rotterdam.md, utrecht.md): Rotterdam and Utrecht, in Dutch, a zone fill
  // (scripts/cities/dutch-zones.mjs): the national parking register's paid areas (RDW, public domain) on the kerbs Rijkswaterstaat's
  // WKD (CC0) has parking along, on NWB streets (CC0), since neither City publishes its bays with their rules; the stretch of a weekly
  // market left out (parking banned around the market); their title, about page and /cities card say they cover the paid areas
  'rotterdam', 'utrecht',
];

// On curb.guide/cities under "In progress" until the city is public (a public city leaves this list by itself), and as a
// dashed "soon" pin on the maps zoomed out (index.html CITY_SOON, written by configs.mjs; owner, 2026-11-30).
export const IN_PROGRESS = [
  { id: 'toronto', name: 'Toronto', region: 'Ontario', center: [43.6532, -79.3832], note: 'Being built now.' },
  { id: 'cambridge', name: 'Cambridge', region: 'Massachusetts', center: [42.3736, -71.1097], note: 'Built from the City\'s 2026 schedule. Being checked before it opens.' },
  { id: 'san-mateo', name: 'San Mateo', region: 'California', center: [37.563, -122.3255], note: 'Which streets have posted sweeping signs isn\'t known yet.' },
  // owner, 2026-12-13: "In progress, with South America" (built as private previews, each City asked the same day)
  { id: 'buenos-aires', name: 'Buenos Aires', region: 'Argentina', center: [-34.6037, -58.3816], note: 'Built. Waiting on the City\'s yes to use its curb data.' },
  { id: 'mendoza', name: 'Mendoza', region: 'Argentina', center: [-32.8895, -68.8458], note: 'Paid parking downtown is built. Waiting on the City\'s data.' },
  { id: 'mar-del-plata', name: 'Mar del Plata', region: 'Argentina', center: [-38.0055, -57.5426], note: 'Paid parking and the no parking streets are built. Being checked with the Municipio.' },
  { id: 'cordoba', name: 'Córdoba', region: 'Argentina', center: [-31.4201, -64.1888], note: 'Paid parking and the left side rule downtown are built. Waiting on the City\'s data.' },
];

export const isPublic = (id) => PUBLIC.includes(id);

/** A city's blocks as the readable pages count and list them: a block its map cut into pieces (Lisbon's `<block>.1`, `.2`, each
 *  with the sides drawn along it: scripts/cities/lisbon.mjs) is one block again, its sides joined (a side's rules are the same on
 *  every piece). Every other city's blocks pass through unchanged. */
export function wholeBlocks(blocks) {
  const out = [], cut = new Map();
  for (const b of blocks) {
    const id = /^(.+)\.\d+$/.exec(String(b.c))?.[1];
    if (!id) { out.push(b); continue; }
    let w = cut.get(id);
    if (!w) { w = { ...b, c: id, g: [], d: [] }; cut.set(id, w); out.push(w); }
    w.g.push(...b.g);
    for (const side of b.d) if (!w.d.some((x) => x[0] === side[0])) w.d.push(side);
  }
  for (const w of cut.values()) w.d.sort((x, y) => x[0].localeCompare(y[0]));
  return out;
}

/** Boston's entry among the maps: what a built city's city.json says, kept here by hand. The bounds are its swept blocks'
 *  box (data/boston/segments.json), which also holds Cambridge and Brookline; Somerville's own, smaller box wins there. */
export const BOSTON = { id: 'boston', name: 'Boston', region: 'Massachusetts', center: [42.3550, -71.0656], bounds: [[42.24, -71.18], [42.40, -70.99]] };

// The US states and DC (a city's city.json `region`): a city there reads the bottom bar's temperature in Fahrenheit, every
// other city in Celsius (Canada since 2026-11-11, owner; Argentina; Europe)
const US_STATES = new Set(['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware',
  'District of Columbia', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana',
  'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada',
  'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon',
  'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia',
  'Washington', 'West Virginia', 'Wisconsin', 'Wyoming']);
export const fahrenheit = (c) => US_STATES.has(c.region);
/** Whether a city's map is about street sweeping (every city so far) or another rule (Milwaukee: words.what). */
export const sweepsIn = (c) => !(c.words && c.words.what && c.words.what !== 'street sweeping');
/** The words people search for a city's rule, from its own facts: Milwaukee's "night parking" (words.what), "alternate side
 *  parking" or "street cleaning" when the City's rule sentence says so, else "street sweeping". */
export function ruleTerm(c) {
  const rule = String((c.words && c.words.rule) || '');
  if (!sweepsIn(c)) return c.words.what;
  if (/alternate side/i.test(rule)) return 'alternate side parking';
  if (/street cleaning/i.test(rule) && !/sweep/i.test(rule)) return 'street cleaning';
  return 'street sweeping';
}
/** Whether a fine (city.json `fine`) is an amount with its sign first, as English writes money in any currency ("$72", "€100",
 *  "£80"), so it reads "a €100 ticket"; otherwise it is words ("a ticket of up to $50": Lodi's). */
export const signFirst = (fine) => /^\p{Sc}/u.test(String(fine || ''));
/** A public city page's title and description, from its city.json (the title drops its second half past 60 characters).
 *  A rule that isn't about sides uses the city's own words for what the map shows (Toronto: words.tagline). */
export function seoWords(c) {
  const term = ruleTerm(c), sweeps = sweepsIn(c), Term = term.replace(/\b\w/g, (ch) => ch.toUpperCase());
  const tagline = !sweeps && c.words.tagline;
  const long = `${c.name} ${Term} Map: ${sweeps ? 'Schedules by Block' : 'Tonight\'s Side by Block'} | CURB`;
  // (a city that covers only some of its streets names them, city.json words.title: Sydney's Bondi, Chatswood and its New Year's Eve
  // clearways)
  const title = (c.words && c.words.title) || (!tagline && long.length <= 60 ? long : `${c.name} ${Term} Map | CURB`);
  const ticket = c.fine && (signFirst(c.fine) ? `a ${c.fine} ticket` : `a ticket of ${c.fine}`);
  const fine = ticket && !tagline ? (sweeps ? `A missed sweep is ${ticket}. ` : `The wrong side is ${ticket}. `) : '';
  // where the schedule comes from: the City's open data, or city.json words.source (Lodi's "the Borough's parking code")
  const description = `${c.name} ${term}, block by block: ${sweeps ? 'every curb colored by its next sweep' : tagline || 'tonight\'s side of every street'}. ${fine}Free, with alerts, from ${(c.words && c.words.source) || 'the City\'s open data'}.`;
  return { term, Term, title, description };
}
/** JSON for a <script type="application/ld+json">: the HTML delimiters as \u escapes, so no value can close the element. */
export const jsonLd = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
