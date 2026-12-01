// scripts/cities/calgary.mjs: reading the City's snow route lines, placing them on the Street Centreline, the status card on
// calgary.ca/snow, and the built data/calgary/ (snow routes, both sides, while the City declares a snow route parking ban).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { banType, streetName, streetKey, placeName, statusCard, banNews, routeLines, placeRoutes, joinAtLanes, sideOf, compass,
  snowDates, snowRules, SNOW, SNOW_FLAGS, WORDS, HOLIDAYS } from './calgary.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, ROOT), 'utf8'));

// Metres to degrees around Calgary (51.05 N), for drawing test streets
const KX = Math.cos(51.05 * Math.PI / 180) * 111320, KY = 111132;
const at = (x, y) => [-114.07 + x / KX, 51.04 + y / KY];

describe('the City\'s words', () => {
  it('reads the two ban types, in the open data and in the map layers', () => {
    expect(banType('Snow Route Parking Bans - 72 hr')).toBe('72 hr');
    expect(banType('Snow Route Parking Bans - Night')).toBe('night');
    expect(banType('PERMANENT')).toBe('72 hr');
    expect(banType('TEMPORARY')).toBe('night');
    expect(() => banType('Snow Route Parking Bans - 48 hr')).toThrow(/changed shape/);
  });
  it('writes streets as people do, and matches them on the City\'s own form', () => {
    expect(streetName('16', 'AV', 'NW')).toBe('16 Ave NW');
    expect(streetName('MACLEOD', 'TR', 'SE')).toBe('Macleod Trail SE');
    expect(streetName('MCKNIGHT', 'BV', 'NE')).toBe('McKnight Blvd NE');
    expect(streetName('25A', 'ST', 'SW')).toBe('25A St SW');
    expect(streetName("TSUUT'INA", 'TR', 'SW')).toBe("Tsuut'ina Trail SW");
    expect(streetName('CENTRE', 'ST', 'N')).toBe('Centre St N');
    expect(streetName('', 'ST', 'SW')).toBe('');
    expect(streetKey('16', 'AV', 'NW')).toBe('16 AV NW');
    expect(streetKey('16 ', 'av', 'nw')).toBe(streetKey('16', 'AV', 'NW'));
    expect(placeName('HOUNSFIELD HEIGHTS/BRIAR HILL')).toBe('Hounsfield Heights/Briar Hill');
    expect(placeName('UNIVERSITY OF CALGARY')).toBe('University of Calgary');
    expect(placeName('MCKENZIE TOWNE')).toBe('McKenzie Towne');
  });
});

describe('the status card on calgary.ca/snow', () => {
  // the card as served on 2026-11-30 (fragment no-snow-ban), trimmed
  const notDeclared = `<div class="background-image" style=" background-image: url('/content/experience-fragments/www/snow/snow-route-parking-ban-alert/no-snow-ban/_jcr_content/root/maincontentpar/card_set_copy/cards/card_item_copy_copy_/image.img.85.640.jpg');"></div>
    <div class="card-body"><div class="card-header-wrapper"><h3 class="card-title">
        Parking is allowed on Snow Routes
    </h3><span class="card-context-title">Current status: Parking ban not declared</span></div>`;
  // the City's other fragment, snow-ban-in-effect, as served on 2026-11-30 (the page shows it during a ban)
  const declared = notDeclared.replace('no-snow-ban', 'snow-ban-in-effect').replace('Parking is allowed', 'Parking is not allowed')
    .replace('Parking ban not declared', 'Parking ban declared');
  it('says not declared, declared, or that it can\'t tell', () => {
    expect(statusCard(notDeclared)).toEqual({ fragment: 'no-snow-ban', title: 'Parking is allowed on Snow Routes', status: 'Current status: Parking ban not declared', declared: false });
    expect(statusCard(declared)).toEqual({ fragment: 'snow-ban-in-effect', title: 'Parking is not allowed on Snow Routes', status: 'Current status: Parking ban declared', declared: true });
    expect(statusCard('<html>no card here</html>')).toEqual({ fragment: null, title: null, status: null, declared: null });
  });
  it('reads the cached page the build fetched', () => {
    const f = new URL('private/cache/calgary/snow-route-parking-bans.html', ROOT);
    if (!fs.existsSync(f)) return;
    const s = statusCard(fs.readFileSync(f, 'utf8'));
    expect(s.status).toMatch(/^Current status: Parking ban/);
    expect(typeof s.declared).toBe('boolean');
  });
  it('sorts the newsroom\'s ban releases (2013 to 2019 titles)', () => {
    expect(banNews('City announces snow route parking ban to begin Saturday')).toBe('declared');
    expect(banNews('Snow route parking ban to come into effect at 10 a.m. on Wednesday, Oct 3')).toBe('declared');
    expect(banNews('Snow Route Parking Ban called as Calgary receives record snowfall')).toBe('declared');
    expect(banNews('City announces snow route parking ban in effect as of 12 pm on Monday, February 18')).toBe('declared');
    expect(banNews('Snow route parking ban to be lifted at 6 a.m. on Friday, October 5')).toBe('lifted');
    expect(banNews('Snow Route Parking Ban: Update')).toBe('mentions');
    expect(banNews('Water use stays in the green zone as Bearspaw connection work continues')).toBe(null);
  });
});

describe('placing the routes', () => {
  it('keeps each route line once', () => {
    const row = (t, c) => ({ parking_ban_type: t, multiline: { type: 'MultiLineString', coordinates: [c] } });
    const a = [at(0, 0), at(0, 100)], b = [at(50, 0), at(50, 100)];
    const r = routeLines([row('Snow Route Parking Bans - 72 hr', a), row('Snow Route Parking Bans - 72 hr', a), row('Snow Route Parking Bans - Night', b), row('Snow Route Parking Bans - Night', b)]);
    expect(r.lines.map((l) => l.type)).toEqual(['72 hr', 'night']);
    expect(r.dupes).toBe(2);
  });
  it('a street along a route, not its cross street, not a road beside it, and the closer of two', () => {
    const route = { type: '72 hr', c: [at(2, -100), at(2, 200)] };                         // 2 m east of Main
    const seg = (id, key, c) => ({ id, key, name: key, c });
    const main = seg('1', 'MAIN ST', [at(0, 0), at(0, 100)]);
    const cross = seg('2', 'CROSS AV', [at(-50, 50), at(50, 50)]);
    const service = seg('3', 'SERVICE RD', [at(20, 0), at(20, 100)]);                      // 18 m off the route
    const close = seg('4', 'FRONTAGE RD', [at(8, 0), at(8, 100)]);                         // 6 m off, Main is 2 m
    const half = seg('5', 'MAIN ST', [at(0, 160), at(0, 260)]);                            // 40 of its 100 m along
    const { chosen } = placeRoutes([main, cross, service, close, half], [route]);
    expect([...chosen.keys()]).toEqual(['1']);
    expect(chosen.get('1').type).toBe('72 hr');
    // both carriageways of a divided road share a name: both keep the route drawn between them
    const nb = seg('6', 'BIG TR', [at(-6, 0), at(-6, 100)]), sb = seg('7', 'BIG TR', [at(6, 100), at(6, 0)]);
    expect([...placeRoutes([nb, sb], [{ type: 'night', c: [at(0, -10), at(0, 110)] }]).chosen.keys()].sort()).toEqual(['6', '7']);
  });
  it('joins a street\'s segments where only a lane meets them, not past a cross street', () => {
    const s = (id, key, c, type = '72 hr') => ({ id, key, name: key, type, c });
    const a = s('10', 'MAIN ST', [at(0, 0), at(0, 50)]), b = s('11', 'MAIN ST', [at(0, 100), at(0, 50)]), c = s('12', 'MAIN ST', [at(0, 100), at(0, 150)]);
    const cross = s('20', 'CROSS AV', [at(-50, 100), at(0, 100)]);
    // a lane meets Main at 50 (lanes are not in the street list); Cross Av meets it at 100
    const out = joinAtLanes([a, b, c], [a, b, c, cross]);
    expect(out.map((x) => x.ids)).toEqual([['10', '11'], ['12']]);
    expect(out[0].c[0]).toEqual(at(0, 0));
    expect(out[0].c[out[0].c.length - 1]).toEqual(at(0, 100));
    // another type does not join
    expect(joinAtLanes([a, { ...b, type: 'night' }], [a, b]).length).toBe(2);
  });
  it('sides: left and right of the line\'s direction, and their compass names', () => {
    const c = [at(0, 0), at(0, 100)];                // drawn northward
    expect(sideOf(c, at(-10, 50))).toMatchObject({ side: 'L' });
    expect(sideOf(c, at(10, 50))).toMatchObject({ side: 'R' });
    expect(sideOf(c, at(10, 130))).toBe(null);      // past the end
    expect(compass(c, 'L')).toBe('West');
    expect(compass(c, 'R')).toBe('East');
  });
  it('the season\'s dates: October 1 to May 31, in lists a saved alert can keep', () => {
    const d = snowDates(), lists = Object.values(d), all = lists.flat();
    expect(Object.keys(d)).toEqual(['snow1', 'snow2', 'snow3']);
    for (const l of lists) expect(l.length).toBeLessThanOrEqual(96);
    expect(all.length).toBe(243);
    expect(all[0]).toBe(SNOW.from);
    expect(all[all.length - 1]).toBe(SNOW.to);
    expect(new Set(all).size).toBe(all.length);
    expect(snowRules()).toEqual([[-1, 0, 24, 0, 0, 15, 'snow1'], [-1, 0, 24, 0, 0, 15, 'snow2'], [-1, 0, 24, 0, 0, 15, 'snow3']]);
    // a downtown or business area route: 9 PM to 6 AM on the same dates ("Parking is not permitted ... from 9 p.m. to 6 a.m.")
    expect(snowRules(undefined, 'night')).toEqual([[-1, 21, 6, 0, 0, 15, 'snow1'], [-1, 21, 6, 0, 0, 15, 'snow2'], [-1, 21, 6, 0, 0, 15, 'snow3']]);
  });
});

describe('the built data/calgary/', () => {
  const seg = read('data/calgary/segments.json'), city = read('data/calgary/city.json'), report = read('data/calgary/report.json');
  const blocks = seg.b, byId = new Map(blocks.map((b) => [b.c, b]));
  const night = new Set(report.snowRoutes.nightOnlyBlocks.ids);
  it('has every block once, both sides closed during a ban: all day, or 9 PM to 6 AM on a night route', () => {
    expect(blocks.length).toBeGreaterThan(15000);
    expect(byId.size).toBe(blocks.length);
    const rules = JSON.stringify(snowRules()), nightRules = JSON.stringify(snowRules(undefined, 'night'));
    const LABEL = /^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/;
    const bad = blocks.filter((b) => !b.s || b.g.length < 2 || b.d.map(([s]) => s).join() !== 'L,R'
      || b.d.some(([, label, r]) => !LABEL.test(label) || JSON.stringify(r) !== (night.has(b.c) ? nightRules : rules)));
    expect(night.size).toBeGreaterThan(400);
    expect(bad.slice(0, 3)).toEqual([]);
    for (const l of Object.values(seg.dates)) expect(l.length).toBeLessThanOrEqual(96);
    expect(SNOW_FLAGS).toBe(15);
  });
  it('snow routes: 17 Ave SW through the Beltline is night only, Elbow Drive and Crowchild Trail are 72 hour routes', () => {
    const ave17 = blocks.filter((b) => b.s === '17 Ave SW' && ['Beltline', 'Lower Mount Royal', 'Cliff Bungalow', 'Mission'].includes(b.h));
    expect(ave17.length).toBeGreaterThan(15);
    expect(ave17.every((b) => night.has(b.c))).toBe(true);
    const elbow = blocks.filter((b) => b.s === 'Elbow Dr SW');
    expect(elbow.length).toBeGreaterThan(50);
    expect(elbow.some((b) => night.has(b.c))).toBe(false);
    expect(blocks.filter((b) => b.s === 'Crowchild Trail NW').length).toBeGreaterThan(50);
    for (const st of ['16 Ave NW', 'Centre St N', 'Edmonton Trail NE', 'Memorial Dr NW', 'Kensington Rd NW', '4 St SW'])
      expect(blocks.some((b) => b.s === st), st).toBe(true);
    // the night only routes are downtown and in the business areas
    const where = new Set(blocks.filter((b) => night.has(b.c)).map((b) => b.h));
    for (const h of ['Beltline', 'Downtown Commercial Core', 'Inglewood', 'Hillhurst', 'Bowness']) expect(where.has(h), h).toBe(true);
    // a cul-de-sac is almost never a snow route
    expect(blocks.filter((b) => / Bay (NE|NW|SE|SW)$/.test(b.s)).length).toBe(0);
  });
  it('house numbers: the odd side of a block where the address points say', () => {
    const withN = blocks.filter((b) => b.n);
    expect(withN.length).toBeGreaterThan(5000);
    for (const b of withN) expect(b.n[0]).toBeLessThanOrEqual(b.n[1]);
    expect(report.houseNumbers.bothSidesMixed).toBeLessThan(report.houseNumbers.bothSidesClean / 20);
  });
  it('city.json: the switch rule, its season, the fine and the words', () => {
    expect(city).toMatchObject({ id: 'calgary', tz: 'America/Edmonton', fine: '$120', tow: 'sometimes', holidayRule: 'all',
      winter: { from: SNOW.from, to: SNOW.to, start: 0, end: 24, declared: true, span: 'all day, or 9 PM to 6 AM downtown and in business areas' } });
    expect(city.holidays).toEqual(HOLIDAYS);
    expect(city.credit).toBe('Contains information licensed under the Open Government Licence - City of Calgary.');
    for (const s of city.sources) { expect(s.url).toMatch(/^https:/); expect(s.license).toBeTruthy(); expect(s.fetched).toMatch(/^\d{4}-\d{2}-\d{2}$/); }
    // the words a resident reads: no dashes as punctuation, no "~", no italics
    for (const [k, v] of Object.entries(WORDS)) expect(v, k).not.toMatch(/—|–|~| - |<\/?(i|em)>/);
    expect(JSON.stringify(city)).not.toMatch(/—|–/);
    expect(read('data/calgary/winter.json').state).toMatch(/^(waiting|on|paused)$/);
  });
  it('report.json: the routes placed, and the open data is the City\'s own map', () => {
    expect(report.snowRoutes.routeLengthOnBlocks['72 hr']).toBeGreaterThan(95);
    expect(report.snowRoutes.routeLengthOnBlocks.night).toBeGreaterThan(98);
    const m = report.cityMapCheck.summary;
    expect(m.sameType).toBeGreaterThanOrEqual(m.openDataLines - 5);
    expect(m.typeDiffers).toBe(0);
    expect(report.cityMapCheck.shiftMetres.max).toBeLessThan(3);
  });
});
