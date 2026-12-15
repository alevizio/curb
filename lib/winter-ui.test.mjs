// lib/winter-ui.js, the winter views on a city's page: what the plate, the sheet and the hover card say at each hour. Run in a
// VM with the real time core (lib/sweep-core.js), lib/city.js, the city's config (lib/city-configs.js) and a block of its own
// rules and date lists (data/<id>/segments.json, its sides renamed North and South), a fake clock and a fake page.
//
// A side-switching window that runs into the day (Grand Rapids's 1 AM to 6 PM; Rochester, MN's 2 AM to 3 PM) is today's from
// 6 AM, where the page's night words turn to the day's (lib/sweep-core.js NIGHT_WORDS_BEFORE_H), so the next closing is
// tonight's. Until 2026-12-14 those hours read "Park until 1 AM tomorrow night" and "Tomorrow night: even side" a night late.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const CORE = read('./sweep-core.js'), CITY = read('./city.js'), UI = read('./winter-ui.js');
const CONFIGS = vm.createContext({});
vm.runInContext(read('./city-configs.js'), CONFIGS);
const config = (id) => CONFIGS.CITY_CONFIGS[id];
const winterFile = (id) => JSON.parse(read(`../data/${id}/winter.json`));

// A block of the city's data with the file's date lists, its sides named North and South
function realBlock(id, pick) {
  const d = JSON.parse(read(`../data/${id}/segments.json`)), b = d.b.find(pick);
  b.s = 'Test St'; b.l = 'A St - B St'; b.d.forEach((s, i) => { s[1] = ['North', 'South'][i]; });
  return { dates: d.dates, b: [b] };
}
// two sides that switch, each on its own list (not a ban on both sides)
const switching = (b) => b.d.length === 2 && b.d.every((s) => s[2].length === 1 && s[2][0][5] & 4 && !(s[2][0][5] & 8)) && b.d[0][2][0][6] !== b.d[1][2][0][6];

// The city's wall clock, "2026-12-15T07:00", as an instant (this runtime's time zone data)
function wall(tz, local) {
  const t0 = Date.parse(local + ':00Z');
  const off = (t) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric',
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - t; };
  return t0 - off(t0 - off(t0));
}
// an element's words, its lines split by " | "
const text = (h) => String(h || '').replace(/<\/span><b>|<\/div>/g, ' | ').replace(/<br>/g, ' ').replace(/<[^>]+>/g, '')
  .replace(/\s+/g, ' ').replace(/( \| )+/g, ' | ').replace(/ \| $/, '').trim();

/* A city's page with the block loaded and the City's switch as `state`. Returns at(local): the words at that wall clock, the
   plate, the legend's green word, and per side (by its house numbers, else its name) the sheet's verdict, its schedule line and
   the hover card's head; with `more`, also per side (out.more) the sheet's facts, its cards, the map's color and the car pill.
   at.ctx holds the page (WINTER, PLACE) for the rest. */
async function cityPage(cfg, file, state, more = false) {
  const plate = { hidden: true, className: '', innerHTML: '' };
  // the legend's green word is its button's last text; the red one ends in a span (" · under 3h"), as on the page
  const legend = { green: { lastChild: { nodeType: 3, data: 'Clear' } }, red: { lastChild: { nodeType: 1 } } };
  const g = {
    CURB_CITY: cfg.id, CITY_CONFIGS: { [cfg.id]: cfg },
    // the page's names lib/winter-ui.js reads
    getCSS: (n) => n, esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    statusFor: () => ({ rank: 0, color: '--gray' }), relPhrase: () => ({ short: '', txt: '', cls: 'green', rel: '' }),
    fmtRange: () => '', fmtLimits: (l) => l, ICONS: { bell: '' }, pingLine: () => '', statusOn: { red: true, amber: true, green: true },
    // PLACE.load(): the block and the City's switch
    fetch: async (u) => ({ ok: true, status: 200, json: async () => (u.includes('segments.json') ? file : state) }),
    document: { createElement: () => ({}), head: { appendChild() {} }, addEventListener() {},
      getElementById: (id) => (id === 'wPlate' ? plate : null),
      querySelector: (sel) => legend[(/data-st="(\w+)"/.exec(sel) || [])[1]] || null },
  };
  g.window = g;
  vm.createContext(g);
  vm.runInContext('{ const D = Date; let t = 0; globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } }; globalThis.setClock = (x) => { t = x; }; }', g);
  for (const src of [CORE, CITY, UI]) vm.runInContext(src, g);
  const P = g.PLACE, W = g.WINTER, [block] = await P.load();
  const at = (local) => {
    g.setClock(wall(cfg.tz, local));
    // the page's sides (index.html sideNext): each side's soonest window
    const rows = P.rowsOf(block), names = [...new Set(rows.map((r) => r.blockside))];
    const sides = names.map((k) => { const mine = rows.filter((r) => r.blockside === k); let ns = null, row = mine[0];
      for (const r of mine) { const n = P.core.nextSweep(r); if (n && (!ns || +n.start < +ns.start)) { ns = n; row = r; } }
      return { key: k, blockside: k, rows: mine, ns, row }; });
    const group = { cnn: block.c, corridor: block.s, limits: block.l, sides };
    W.paint();
    const out = { plate: plate.hidden ? '' : text(plate.innerHTML), legend: legend.green.lastChild.data };
    for (const s of sides) {
      const sh = W.sheet(group, s), k = P.winterSide(s.rows).parity || s.key;
      out[k] = [sh.kicker ? `${sh.kicker} ${sh.head}` : '', text(sh.sched), text(W.tip(group, s)).split(' | ')[0]];
      if (more) (out.more ||= {})[k] = { facts: sh.facts, cards: text(sh.sides), color: W.statusFor(s.row, s.ns).color, pill: W.carPill(s.rows), side: s };
    }
    at.ctx.group = group;
    return out;
  };
  at.ctx = { W, P, g, block };
  return at;
}

describe('a side-switching window that runs into the day: from 6 AM, its next closing is tonight\'s', () => {
  // Grand Rapids's odd/even parking as the City runs it (city.json, winter.json, a block of data/grand-rapids): 1 AM to 6 PM,
  // on odd dates on the side with odd house numbers. Tue Dec 15, 2026 is odd: the even side is closed until 6 PM, and the odd
  // side closes at 1 AM Wed Dec 16, tonight once it is day.
  const GR_SUB = '1 AM to 6 PM · Alternate side parking, Nov 1 to Apr 1';
  const GR = {
    night: { plate: `Tonight · Mon Dec 14 into Tue Dec 15 | Park on the odd side | ${GR_SUB} | Tomorrow night: even side`, legend: 'Park here tonight',
      odd: ['Park until 1 AM tomorrow night', 'Odd side · OK tonight, no parking 1 AM to 6 PM tomorrow night', 'OK tonight'],
      even: ['No parking Until 6 PM', 'Even side · no parking until 6 PM', 'No parking until 6 PM'] },
    day: { plate: `Today · Tue Dec 15 | Park on the odd side | ${GR_SUB} | Tonight: even side`, legend: 'Clear',
      odd: ['Park until 1 AM tonight', 'Odd side · OK now, no parking 1 AM to 6 PM tonight', 'OK now'],
      even: ['No parking Until 6 PM', 'Even side · no parking until 6 PM', 'No parking until 6 PM'] },
    evening: { plate: `Tonight · Tue Dec 15 into Wed Dec 16 | Park on the even side | ${GR_SUB} | Tomorrow night: odd side`, legend: 'Park here tonight',
      odd: ['Move by 1 AM tonight', 'Odd side · no parking on this side 1 AM to 6 PM tonight, OK again tomorrow night', 'No parking tonight'],
      even: ['Park until 1 AM tomorrow night', 'Even side · OK tonight, no parking 1 AM to 6 PM tomorrow night', 'OK tonight'] },
  };
  // Rochester, MN's seasonal parking (City Code Sec. 11-6-49; docs/multi-city/rochester-mn.md): 2 AM to 3 PM, November 1 to
  // April 1, Central time, the odd side on odd dates. A block like its own: the west side has the odd house numbers.
  const days = (odd) => { const o = []; for (let t = Date.parse('2026-11-01T12:00Z'); t <= Date.parse('2027-04-01T12:00Z'); t += 864e5) {
    const iso = new Date(t).toISOString().slice(0, 10); if (+iso.slice(8, 10) % 2 === (odd ? 1 : 0)) o.push(iso); } return o; };
  const ROCHESTER = { id: 'rochester-mn', name: 'Rochester', tz: 'America/Chicago', center: [44.0121, -92.4802], zoom: 13, holidays: {},
    holidayRule: 'all', winter: { from: '2026-11-01', to: '2027-04-01', start: 2, end: 15 } };
  const rochesterFile = { dates: { odd: days(true), even: days(false) }, b: [{ c: '1', s: 'Test St', l: 'A St - B St', n: [100, 199], o: 'L',
    g: [[-92.4710, 44.0190], [-92.4700, 44.0199]], d: [['L', 'West', [[-1, 2, 15, 0, 0, 7, 'even']]], ['R', 'East', [[-1, 2, 15, 0, 0, 7, 'odd']]]] }] };
  const RO_SUB = '2 AM to 3 PM · Alternate side parking, Nov 1 to Apr 1';
  const RO_ODD_NIGHT = ['Park until 2 AM tomorrow night', 'Odd side · OK tonight, no parking 2 AM to 3 PM tomorrow night', 'OK tonight'];
  const RO_EVEN_SHUT = ['No parking Until 3 PM', 'Even side · no parking until 3 PM', 'No parking until 3 PM'];
  const RO = {
    // before its 2 AM start the night is the one people are in: the even side closes tonight, the odd side the next night
    night: { plate: `Tonight · Mon Dec 14 into Tue Dec 15 | Park on the odd side | ${RO_SUB} | Tomorrow night: even side`, legend: 'Park here tonight',
      odd: RO_ODD_NIGHT, even: ['Move by 2 AM tonight', 'Even side · no parking on this side 2 AM to 3 PM tonight, OK again tomorrow night', 'No parking tonight'] },
    window: { plate: `Tonight · Mon Dec 14 into Tue Dec 15 | Park on the odd side | ${RO_SUB} | Tomorrow night: even side`, legend: 'Park here tonight',
      odd: RO_ODD_NIGHT, even: RO_EVEN_SHUT },
    day: { plate: `Today · Tue Dec 15 | Park on the odd side | ${RO_SUB} | Tonight: even side`, legend: 'Clear',
      odd: ['Park until 2 AM tonight', 'Odd side · OK now, no parking 2 AM to 3 PM tonight', 'OK now'], even: RO_EVEN_SHUT },
    evening: { plate: `Tonight · Tue Dec 15 into Wed Dec 16 | Park on the even side | ${RO_SUB} | Tomorrow night: odd side`, legend: 'Park here tonight',
      odd: ['Move by 2 AM tonight', 'Odd side · no parking on this side 2 AM to 3 PM tonight, OK again tomorrow night', 'No parking tonight'],
      even: ['Park until 2 AM tomorrow night', 'Even side · OK tonight, no parking 2 AM to 3 PM tomorrow night', 'OK tonight'] },
  };
  let gr, ro;
  beforeAll(async () => {
    gr = await cityPage(config('grand-rapids'), realBlock('grand-rapids', switching), winterFile('grand-rapids'));
    ro = await cityPage(ROCHESTER, rochesterFile, { state: 'on', from: '2026-11-01' });
  });

  it.each([['01:00', 'night'], ['02:30', 'night'], ['07:00', 'day'], ['14:59', 'day'], ['15:01', 'day'], ['23:00', 'evening']])(
    'Grand Rapids, Tue Dec 15 at %s: %s', (h, k) => { expect(gr(`2026-12-15T${h}`)).toEqual(GR[k]); });
  it.each([['01:00', 'night'], ['02:30', 'window'], ['07:00', 'day'], ['14:59', 'day'], ['15:01', 'evening'], ['23:00', 'evening']])(
    'a Rochester-shaped rule, Tue Dec 15 at %s: %s', (h, k) => { expect(ro(`2026-12-15T${h}`)).toEqual(RO[k]); });
  it('turns at 6 AM, where the page\'s night words do, and back when the window ends', () => {
    expect(ro('2026-12-15T05:59').odd[0]).toBe('Park until 2 AM tomorrow night');
    expect(ro('2026-12-15T06:00').odd[0]).toBe('Park until 2 AM tonight');
    expect(ro('2026-12-15T15:00').odd[0]).toBe('Move by 2 AM tonight');
    expect(gr('2026-12-15T17:59').odd[0]).toBe('Park until 1 AM tonight');
    expect(gr('2026-12-15T18:00').odd[0]).toBe('Move by 1 AM tonight');
  });
  it('counts by the wall clock on the days the clocks change', () => {
    // Sun Mar 14, 2027 (even): 2 AM never comes, the window opens at 3 AM; 7 AM is day, the odd side closes tonight
    expect(ro('2027-03-14T01:00')).toMatchObject({ plate: `Tonight · Sat Mar 13 into Sun Mar 14 | Park on the even side | ${RO_SUB} | Tomorrow night: odd side`,
      even: ['Park until 2 AM tomorrow night', 'Even side · OK tonight, no parking 2 AM to 3 PM tomorrow night', 'OK tonight'] });
    expect(ro('2027-03-14T07:00')).toEqual({ plate: `Today · Sun Mar 14 | Park on the even side | ${RO_SUB} | Tonight: odd side`, legend: 'Clear',
      odd: ['No parking Until 3 PM', 'Odd side · no parking until 3 PM', 'No parking until 3 PM'],
      even: ['Park until 2 AM tonight', 'Even side · OK now, no parking 2 AM to 3 PM tonight', 'OK now'] });
    expect(ro('2027-03-14T15:01').plate).toBe(`Tonight · Sun Mar 14 into Mon Mar 15 | Park on the odd side | ${RO_SUB} | Tomorrow night: even side`);
    expect(gr('2027-03-14T07:00')).toMatchObject({ plate: `Today · Sun Mar 14 | Park on the even side | ${GR_SUB} | Tonight: odd side`,
      even: ['Park until 1 AM tonight', 'Even side · OK now, no parking 1 AM to 6 PM tonight', 'OK now'] });
    // Sun Nov 1, 2026 (odd), the season's first day: 1 AM comes twice, then the day runs to 3 PM
    expect(ro('2026-11-01T07:00')).toEqual({ plate: `Today · Sun Nov 1 | Park on the odd side | ${RO_SUB} | Tonight: even side`, legend: 'Clear',
      odd: ['Park until 2 AM tonight', 'Odd side · OK now, no parking 2 AM to 3 PM tonight', 'OK now'], even: RO_EVEN_SHUT });
    expect(ro('2026-11-01T23:00').plate).toBe(`Tonight · Sun Nov 1 into Mon Nov 2 | Park on the even side | ${RO_SUB} | Tomorrow night: odd side`);
  });
  it('the season\'s last day: nothing closes tonight', () => {
    expect(ro('2027-04-01T07:00')).toEqual({ plate: `Today · Thu Apr 1 | Park on the odd side | ${RO_SUB} | Tonight: either side`, legend: 'Clear',
      odd: ['Tonight OK to park', 'Odd side · OK tonight', 'OK tonight'], even: RO_EVEN_SHUT });
  });
});

describe('the other winter views read as before', () => {
  let madison, milwaukee, toronto, ottawa;
  beforeAll(async () => {
    madison = await cityPage(config('madison'), realBlock('madison', switching), { state: 'on', from: '2026-11-15' });
    milwaukee = await cityPage(config('milwaukee'), realBlock('milwaukee', switching), winterFile('milwaukee'));
    toronto = await cityPage(config('toronto'), realBlock('toronto', (b) => b.d.length === 2 && b.d.every((s) => s[2].length && s[2].every((r) => r[5] & 4 && r[1] === 0 && r[2] === 24))),
      { state: 'on', from: '2026-12-15', at: '2026-12-15T12:00:00Z' });
    ottawa = await cityPage(config('ottawa'), realBlock('ottawa', (b) => b.d.length === 2), { nights: { '2026-12-15': { state: 'on', windows: ['overnight'] } } });
  });

  // Madison's alternate side parking, 1 to 7 AM: Tue Dec 15 is odd, its night is Mon Dec 14 into Tue Dec 15 until 7 AM
  const MAD_SUB = '1 to 7 AM · Alternate side parking, Nov 15 to Mar 15';
  const MAD = {
    night: { plate: `Tonight · Mon Dec 14 into Tue Dec 15 | Park on the odd side | ${MAD_SUB} | Tomorrow night: even side`, legend: 'Park here tonight',
      even: ['No parking Until 7 AM', 'Even side · no parking until 7 AM', 'No parking until 7 AM'],
      odd: ['Park until 1 AM tomorrow night', 'Odd side · OK tonight, no parking 1 to 7 AM tomorrow night', 'OK tonight'] },
    after: { plate: `Tonight · Tue Dec 15 into Wed Dec 16 | Park on the even side | ${MAD_SUB} | Tomorrow night: odd side`, legend: 'Park here tonight',
      even: ['Park until 1 AM tomorrow night', 'Even side · OK tonight, no parking 1 to 7 AM tomorrow night', 'OK tonight'],
      odd: ['Move by 1 AM tonight', 'Odd side · no parking on this side 1 to 7 AM tonight, OK again tomorrow night', 'No parking tonight'] },
  };
  it.each([['01:00', 'night'], ['02:30', 'night'], ['07:00', 'after'], ['14:59', 'after'], ['15:01', 'after'], ['23:00', 'after']])(
    'Madison, Tue Dec 15 at %s', (h, k) => { expect(madison(`2026-12-15T${h}`)).toEqual(MAD[k]); });
  it('Madison\'s last hour of the window, from 6 AM, words the next closing as tonight\'s like the page\'s night words', () => {
    expect(madison('2026-12-15T06:30')).toEqual({ plate: `Today · Tue Dec 15 | Park on the odd side | ${MAD_SUB} | Tonight: even side`, legend: 'Clear',
      even: MAD.night.even, odd: ['Park until 1 AM tonight', 'Odd side · OK now, no parking 1 to 7 AM tonight', 'OK now'] });
  });

  // Milwaukee's night parking, 2 to 6 AM by the evening's date, all year, with a permit; free Sunday mornings
  const MKE_SUB = 'With a night parking permit, 2 to 6 AM. Without one, no parking.';
  const MKE = {
    night: { plate: `Tonight · Mon Dec 14 into Tue Dec 15 | Park on the even side | ${MKE_SUB} | Tomorrow night: odd side`, legend: 'Park here tonight',
      even: ['Park until 2 AM tomorrow night', 'Even side · OK tonight, no parking 2 to 6 AM tomorrow night', 'OK tonight'],
      odd: ['Move by 2 AM tonight', 'Odd side · no parking on this side 2 to 6 AM tonight, OK again tomorrow night', 'No parking tonight'] },
    window: { plate: `Tonight · Mon Dec 14 into Tue Dec 15 | Park on the even side | ${MKE_SUB} | Tomorrow night: odd side`, legend: 'Park here tonight',
      even: ['Park until 2 AM tomorrow night', 'Even side · OK tonight, no parking 2 to 6 AM tomorrow night', 'OK tonight'],
      odd: ['No parking Until 6 AM', 'Odd side · no parking until 6 AM', 'No parking until 6 AM'] },
    after: { plate: `Tonight · Tue Dec 15 into Wed Dec 16 | Park on the odd side | ${MKE_SUB} | Tomorrow night: even side`, legend: 'Park here tonight',
      even: ['Move by 2 AM tonight', 'Even side · no parking on this side 2 to 6 AM tonight, OK again tomorrow night', 'No parking tonight'],
      odd: ['Park until 2 AM tomorrow night', 'Odd side · OK tonight, no parking 2 to 6 AM tomorrow night', 'OK tonight'] },
  };
  it.each([['01:00', 'night'], ['02:30', 'window'], ['06:30', 'after'], ['07:00', 'after'], ['14:59', 'after'], ['15:01', 'after'], ['23:00', 'after']])(
    'Milwaukee, Tue Dec 15 at %s', (h, k) => { expect(milwaukee(`2026-12-15T${h}`)).toEqual(MKE[k]); });
  it('Milwaukee\'s free Sunday morning', () => {
    expect(milwaukee('2026-12-19T23:00')).toEqual({ plate: 'Tonight · Sat Dec 19 into Sun Dec 20 | Park on either side | Sunday morning: no permit needed, 2 to 6 AM | Tomorrow night: even side',
      legend: 'Park here tonight', even: ['Park until 2 AM Mon night', 'Even side · OK tonight, no parking 2 to 6 AM Mon night', 'OK tonight'],
      odd: ['Park until 2 AM tomorrow night', 'Odd side · OK tonight, no parking 2 to 6 AM tomorrow night', 'OK tonight'] });
  });

  it.each(['01:00', '07:00', '14:59', '23:00'])('Toronto\'s snow routes, declared, at %s', (h) => {
    const side = (s) => ['Snow route No parking', `${s} side · no parking on either side until the City ends the snowstorm declaration`, 'No parking: snow route'];
    expect(toronto(`2026-12-15T${h}`)).toEqual({ plate: 'Major Snowstorm Condition | No parking on snow routes | Both sides, all day, until the City ends it | Since Tue Dec 15',
      legend: 'Clear', North: side('North'), South: side('South') });
  });
  it.each([['01:00', 'tonight'], ['07:00', 'tonight'], ['14:59', 'tonight'], ['23:00', 'now']])('Ottawa\'s overnight ban of Tue Dec 15, at %s: %s', (h, when) => {
    const side = (s) => [when === 'now' ? 'No parking Until 7 AM' : '', `${s} side · no parking 7 PM to 7 AM, ${when}`, when === 'now' ? 'No parking until 7 AM' : 'No parking tonight'];
    expect(ottawa(`2026-12-15T${h}`)).toEqual({ plate: `${when === 'now' ? 'Now' : 'Tonight'} · Tue Dec 15 | Overnight ban | No parking 7 PM to 7 AM`, legend: 'Clear',
      odd: side('North'), even: side('South') });
  });
});

describe('a side closed for the week the City names (city.json winter.weekly: Duluth; owner pick 2026-12-14, "Weekly view")', () => {
  // A Duluth-shaped config and block (like its E 5th St, N 16th to N 17th Ave E: the North, left, side has the odd house numbers).
  // Its calendar's switches (scripts/cities/duluth.mjs CALENDAR, checked in scripts/cities/duluth.test.mjs) alternate a week apart,
  // EVEN weeks from Sunday Nov 1, 2026, the last ODD one from Oct 24, 2027: Dec 14 to 20 is EVEN (the odd side is closed from 8 PM
  // Sun Dec 13 to 4 PM Sun Dec 20), Dec 21 to 27 ODD (the even side from 8 PM Sun Dec 20 to 4 PM Sun Dec 27), Dec 28 to Jan 3 EVEN.
  const sundays = (from, to) => { const o = []; for (let t = Date.parse(from + 'T12:00Z'); t <= Date.parse(to + 'T12:00Z'); t += 14 * 864e5) o.push(new Date(t).toISOString().slice(0, 10)); return o; };
  const LISTS = { odd: sundays('2026-11-08', '2027-10-24'), even: sundays('2026-11-01', '2027-10-17') };
  const DULUTH = { id: 'duluth', name: 'Duluth', tz: 'America/Chicago', center: [46.8051, -92.0866], zoom: 15, holidays: {}, holidayRule: 'all', fine: '$36', tow: 'sometimes',
    winter: { from: '2026-11-01', to: '2027-10-31', start: 20, end: 24, weekly: { from: 16, to: 20, alert: 15, ...LISTS } } };
  const file = () => ({ dates: { ...LISTS }, b: [{ c: '163212434', s: 'Test St', l: 'A St - B St', n: [1600, 1699], o: 'L', g: [[-92.083831, 46.805584], [-92.082498, 46.806475]],
    d: [['L', 'North', [[-1, 20, 24, 0, 0, 7, 'even']]], ['R', 'South', [[-1, 20, 24, 0, 0, 7, 'odd']]]] }] });
  let du;
  beforeAll(async () => { du = await cityPage(DULUTH, file(), { state: 'on', from: '2026-11-01' }, true); });
  const week = (park, sun) => `Duluth · Alternate side | This week: park on the ${park} side | Switch ${sun}, 4 to 8 PM`;
  const CHANGE = 'Duluth · Changeover | Either side until 8 PM | From 8 PM: park on the odd side';
  const ODD_CLOSED = 'Odd side · no parking Sun Dec 13, 8 PM to Sun Dec 20, 4 PM';
  const EVEN_OPEN = 'Even side · OK until Sun Dec 20, 8 PM, then no parking to Sun Dec 27, 4 PM';
  const ODD_OPEN = 'Odd side · OK until Sun Dec 27, 8 PM, then no parking to Sun Jan 3, 4 PM';
  const EVEN_CLOSED = 'Even side · no parking Sun Dec 20, 8 PM to Sun Dec 27, 4 PM';
  const words = (x) => ({ plate: x.plate, legend: x.legend, odd: x.odd, even: x.even });
  const flat = (t) => t.replace(/(\s*\|\s*)+/g, ' | ').replace(/ \| $/, '');   // the cards' nested lines, one separator each

  it('a Wednesday: this week\'s side, the switch, one side closed until Sunday 4 PM and the other open until Sunday 8 PM', () => {
    const x = du('2026-12-16T10:00');
    expect(words(x)).toEqual({ plate: week('even', 'Sun Dec 20'), legend: 'Park here this week',
      odd: ['No parking until Sun 4 PM', ODD_CLOSED, 'No parking until Sun 4 PM'],
      even: ['Park until Sun 8 PM', EVEN_OPEN, 'Park until Sun 8 PM'] });
    expect(x.more.odd).toMatchObject({ color: '--red', facts: [['This week', 'Even side', ''], ['Switch', 'in 4 days', ''], ['Fine', '$36', ''], ['Other side', 'Open', 'green']],
      pill: { t: 'No parking until Sun 4 PM', c: 'now', cls: 'red' } });
    expect(x.more.even).toMatchObject({ color: '--green', facts: [['This week', 'Even side', ''], ['Switch', 'in 4 days', ''], ['Fine', '$36', ''], ['Other side', 'Closed', 'red']],
      pill: { t: 'Move by Sun 8 PM', c: '4 days', cls: 'green' } });
    expect(flat(x.more.odd.cards)).toBe('This week | No parking this week | Odd side · where you are | Closed until Sun 4 PM, then OK for a week. | '
      + 'OK this week | Even side · across the street | OK until Sun 8 PM, then closed for a week.');
  });
  it.each([['15:59', 'week'], ['16:00', 'change'], ['19:59', 'change'], ['20:00', 'next']])('Sunday Dec 20 at %s: %s', (h, k) => {
    const x = du(`2026-12-20T${h}`);
    const want = {
      week: { plate: week('even', 'Sun Dec 20'), legend: 'Park here this week', odd: ['No parking until 4 PM today', ODD_CLOSED, 'No parking until 4 PM today'],
        even: ['Park until 8 PM tonight', EVEN_OPEN, 'Park until 8 PM tonight'] },
      // the changeover: both sides legal; the even side closes at 8 PM (amber), the odd side is the coming week's
      change: { plate: CHANGE, legend: 'Park here this week', odd: ['Park until next Sun 8 PM', ODD_OPEN, 'Park until next Sun 8 PM'],
        even: ['Move by 8 PM tonight', EVEN_OPEN, 'Move by 8 PM tonight'] },
      next: { plate: week('odd', 'Sun Dec 27'), legend: 'Park here this week', odd: ['Park until next Sun 8 PM', ODD_OPEN, 'Park until next Sun 8 PM'],
        even: ['No parking until next Sun 4 PM', EVEN_CLOSED, 'No parking until next Sun 4 PM'] },
    }[k];
    expect(words(x)).toEqual(want);
    expect([x.more.odd.color, x.more.even.color]).toEqual(k === 'week' ? ['--red', '--green'] : k === 'change' ? ['--green', '--amber'] : ['--green', '--red']);
    if (k === 'change') {
      expect(x.more.even.facts).toEqual([['From 8 PM', 'Odd side', ''], ['Ends', h === '16:00' ? 'in 4 hr' : 'in <1 hr', 'amber'], ['Fine', '$36', ''], ['Other side', 'Open', 'green']]);
      expect(x.more.odd.facts.at(-1)).toEqual(['Other side', 'Open to 8 PM', 'amber']);
      expect(flat(x.more.even.cards)).toMatch(/^Changeover \| OK to 8 PM \| Even side · where you are \| OK until 8 PM tonight, then closed for a week\. \| OK all week \| Odd side · across the street \| OK now and all week, until next Sun 8 PM\.$/);
      expect(x.more.even.pill).toEqual({ t: 'Move by 8 PM tonight', c: h === '16:00' ? '4 hr' : '<1 hr', cls: 'amber' });
    }
  });
  it('Monday: the new week, as on any weekday', () => {
    expect(words(du('2026-12-21T09:00'))).toEqual({ plate: week('odd', 'Sun Dec 27'), legend: 'Park here this week',
      odd: ['Park until Sun 8 PM', ODD_OPEN, 'Park until Sun 8 PM'], even: ['No parking until Sun 4 PM', EVEN_CLOSED, 'No parking until Sun 4 PM'] });
  });
  it('counts on the wall clock the Sunday the clocks spring forward (Mar 14, 2027: the EVEN week ends, the ODD week begins)', () => {
    expect(du('2027-03-14T15:59')).toMatchObject({ plate: week('even', 'Sun Mar 14'), odd: ['No parking until 4 PM today', 'Odd side · no parking Sun Mar 7, 8 PM to Sun Mar 14, 4 PM', 'No parking until 4 PM today'] });
    expect(du('2027-03-14T16:00').plate).toBe(CHANGE);
    expect(du('2027-03-14T20:00')).toMatchObject({ plate: week('odd', 'Sun Mar 21'), even: ['No parking until next Sun 4 PM', 'Even side · no parking Sun Mar 14, 8 PM to Sun Mar 21, 4 PM', 'No parking until next Sun 4 PM'] });
  });
  it('runs out with the calendar: no next week in the last changeover, then the plate says the weeks ran out and the sides wait', () => {
    expect(du('2027-10-31T17:00').plate).toBe('Duluth · Changeover | Either side until 8 PM | Duluth hasn\'t posted the next week');
    const x = du('2027-10-31T21:00');
    expect(x.plate).toMatch(/^No weeks listed ?Alternate side parking \| This map lists Duluth's weeks through October 31\. Check the City's calendar/);
    expect(x.legend).toBe('Clear');
    expect(x.odd).toEqual(['Alternate side No weeks listed', 'Odd side · no parking in EVEN weeks, Sunday 8 PM to the next Sunday 4 PM', 'Alternate side · no weeks listed']);
    expect([x.more.odd.color, x.more.even.color, x.more.odd.pill]).toEqual(['--winter-dash', '--winter-dash', null]);
  });
  it('paused by hand: dashed, the plate and the sheet say so, alerts can stay on', async () => {
    const p = await cityPage(DULUTH, file(), { state: 'paused', reason: 'Duluth suspended alternate side parking.' }, true);
    const x = p('2026-12-16T10:00');
    expect(x.plate).toMatch(/^Paused ?Alternate side parking \| Duluth suspended alternate side parking\.$/);
    expect(x.even).toEqual(['Alternate side Paused', 'Even side · no parking in ODD weeks, Sunday 8 PM to the next Sunday 4 PM', 'Alternate side · paused']);
    expect(x.more.even.color).toBe('--winter-dash');
    const W = p.ctx.W;
    expect(W.arm(x.more.even.side, new Date())).toMatchObject({ waiting: true, armNs: { fromH: 20, toH: 24 } });
  });
  it('the alert\'s toast, the alerts panel, the calendar, the Share texts and the hover card\'s color', () => {
    const x = du('2026-12-16T10:00'), { W } = du.ctx, group = du.ctx.group, odd = x.more.odd.side, even = x.more.even.side;
    const spot = (s) => ({ corridor: 'Test St', rules: s.rows.map((r) => ({ dates: r.dates.filter((d) => d >= '2026-12-16'), fromhour: '20', tohour: '24', flags: 5 })) });
    expect(W.armedToast(spot(even))).toBe('Alert set for Test St. We\'ll ping you Sun Dec 20, 3 PM, before this side closes at 8 PM.');
    expect(W.armedToast(spot(odd))).toBe('Alert set for Test St. We\'ll ping you Sun Dec 27, 3 PM, before this side closes at 8 PM.');
    const ap = (s) => text(W.apNext({ rows: s.rows, armNs: s.ns, spot: {} }));
    expect(ap(even)).toBe('Closes Sun 8 PM | Pings you Sun Dec 20, 3 PM');
    expect(ap(odd)).toBe('No parking until Sun 4 PM | Pings you Sun Dec 27, 3 PM');
    W.sheet(group, even);
    expect([W.calTitle('Test St'), W.calDesc()]).toEqual(['🚗 Move car by 8 PM: alternate side (Test St)',
      'Alternate side parking: from 8 PM this side is closed until 4 PM the next Sunday. Move your car to the other side, fine from 4 PM.']);
    expect(W.shareText(group, odd)).toBe('Test St (A St - B St), odd side: no parking in EVEN weeks, Sunday 8 PM to the next Sunday 4 PM, by Duluth\'s calendar.');
    expect([W.shareText(group, even, 'parked'), W.shareText(group, odd, 'parked')]).toEqual([' Alternate side: move it by Sun Dec 20, 8 PM.', ' Alternate side: no parking on this side until Sun Dec 20, 4 PM.']);
    expect(W.shareText(group, odd, 'report')).toBe('Alternate side: no parking in EVEN weeks, Sunday 8 PM to the next Sunday 4 PM');
    expect([W.tipClass(odd), W.tipClass(even)]).toEqual(['now', 'ok']);
    // on the Sunday, the alert's words say today
    const s = du('2026-12-20T12:00').more.even.side;
    expect(text(W.apNext({ rows: s.rows, armNs: s.ns, spot: {} }))).toBe('Closes 8 PM tonight | Pings you today from 3 PM');
  });
  it('leaves the other winter pages\' new names empty', async () => {
    const madison = await cityPage(config('madison'), realBlock('madison', switching), { state: 'on', from: '2026-11-15' }, true);
    const x = madison('2026-12-15T23:00');
    expect([x.more.odd.pill, madison.ctx.W.tipClass(x.more.odd.side), madison.ctx.W.shareText(madison.ctx.group, x.more.odd.side)]).toEqual([null, null, null]);
    expect(x.more.odd.facts).toBeUndefined();
  });
});

describe('a side closed for the day from 6 PM, by the date (city.json winter.daily: Syracuse; owner pick 2026-12-14, "the daily view")', () => {
  // A Syracuse-shaped config and block (scripts/cities/syracuse.mjs; like its Lancaster Ave, Euclid Ave to Stratford St: the North,
  // left, side has the odd house numbers): a period from 6 PM on every date to 6 PM the next day, the date's parity naming the side
  // to park on, December 2026 to December 2027; a seasonal sign's lists hold the periods from 6 PM Oct 31 to the one from Apr 1.
  // Wed Dec 16, 2026 is even: until 6 PM the period from Tue Dec 15 (odd) allows the odd side, the owner's approved words.
  const LISTS = { odd: [], even: [], winterOdd: [], winterEven: [] };
  for (let t = Date.parse('2026-12-01T12:00Z'); t <= Date.parse('2027-12-31T12:00Z'); t += 864e5) {
    const iso = new Date(t).toISOString().slice(0, 10), p = +iso.slice(8, 10) % 2 ? 'odd' : 'even';
    LISTS[p].push(iso);
    if (iso.slice(5) >= '10-31' || iso.slice(5) <= '04-01') LISTS[p === 'odd' ? 'winterOdd' : 'winterEven'].push(iso);
  }
  const SYRACUSE = { id: 'syracuse', name: 'Syracuse', tz: 'America/New_York', center: [43.04, -76.129], zoom: 15, holidays: {}, holidayRule: 'all', fine: '$40 to $75',
    tow: 'sometimes', words: { what: 'odd/even parking' }, winter: { from: '2026-12-01', to: '2027-12-31', start: 18, end: 24, daily: { at: 18, alert: 17, season: 'November 1 to April 1' } } };
  const file = (season = '') => ({ dates: LISTS, b: [{ c: '46573478', s: 'Test St', l: 'A St - B St', n: [800, 901], o: 'L', g: [[-76.123168, 43.036602], [-76.122955, 43.034276]],
    d: [['L', 'North', [[-1, 18, 24, 0, 0, 7, season ? 'winterEven' : 'even']]], ['R', 'South', [[-1, 18, 24, 0, 0, 7, season ? 'winterOdd' : 'odd']]]] }] });
  const ON = { state: 'on', from: '2026-12-01' };
  let sy, sea;
  beforeAll(async () => {
    sy = await cityPage(SYRACUSE, file(), ON, true);
    sea = await cityPage(SYRACUSE, file('season'), ON, true);   // a sign that says NOVEMBER 1ST TO APRIL 1ST
  });
  const plate = (until, park, from, then) => `Syracuse · Odd/even parking | ${until}: park on the ${park} side | From ${from}: the ${then} side`;
  const words = (x) => ({ plate: x.plate, legend: x.legend, odd: x.odd, even: x.even });
  const flat = (t) => t.replace(/(\s*\|\s*)+/g, ' | ').replace(/ \| $/, '');

  it('an even date before 6 PM: the approved words, the odd side green until 6 PM, the even side red until 6 PM', () => {
    const x = sy('2026-12-16T10:00');
    expect(words(x)).toEqual({ plate: plate('Today until 6 PM', 'odd', '6 PM', 'even'), legend: 'Park here now',
      odd: ['Park until 6 PM', 'Odd side · OK until Wed Dec 16, 6 PM, then no parking to Thu Dec 17, 6 PM', 'Park until 6 PM'],
      even: ['No parking until 6 PM', 'Even side · no parking Tue Dec 15, 6 PM to Wed Dec 16, 6 PM', 'No parking until 6 PM'] });
    expect(x.more.odd).toMatchObject({ color: '--green', facts: [['Park on', 'Odd side', ''], ['Switch', 'in 8 hr', ''], ['Fine', '$40 to $75', ''], ['Other side', 'Closed', 'red']],
      pill: { t: 'Move by 6 PM', c: '8 hr', cls: 'green' } });
    expect(x.more.even).toMatchObject({ color: '--red', facts: [['Park on', 'Odd side', ''], ['Switch', 'in 8 hr', ''], ['Fine', '$40 to $75', ''], ['Other side', 'Open', 'green']],
      pill: { t: 'No parking until 6 PM', c: 'now', cls: 'red' } });
    expect(flat(x.more.odd.cards)).toBe('Now | OK now | Odd side · where you are | OK until 6 PM, then closed until 6 PM tomorrow. | '
      + 'No parking now | Even side · across the street | Closed until 6 PM, then OK until 6 PM tomorrow.');
  });
  it('an odd date before 6 PM: the other way round', () => {
    expect(words(sy('2026-12-15T10:00'))).toEqual({ plate: plate('Today until 6 PM', 'even', '6 PM', 'odd'), legend: 'Park here now',
      odd: ['No parking until 6 PM', 'Odd side · no parking Mon Dec 14, 6 PM to Tue Dec 15, 6 PM', 'No parking until 6 PM'],
      even: ['Park until 6 PM', 'Even side · OK until Tue Dec 15, 6 PM, then no parking to Wed Dec 16, 6 PM', 'Park until 6 PM'] });
  });
  it.each([['17:59', 'before'], ['18:00', 'after'], ['23:30', 'after']])('the 6 PM switch, Wed Dec 16 at %s: %s', (h, k) => {
    const x = sy(`2026-12-16T${h}`);
    expect(words(x)).toEqual(k === 'before' ? words(sy('2026-12-16T10:00')) : { plate: plate('Until 6 PM tomorrow', 'even', '6 PM tomorrow', 'odd'), legend: 'Park here now',
      odd: ['No parking until Thu 6 PM', 'Odd side · no parking Wed Dec 16, 6 PM to Thu Dec 17, 6 PM', 'No parking until Thu 6 PM'],
      even: ['Park until Thu 6 PM', 'Even side · OK until Thu Dec 17, 6 PM, then no parking to Fri Dec 18, 6 PM', 'Park until Thu 6 PM'] });
    expect([x.more.odd.color, x.more.even.color]).toEqual(k === 'before' ? ['--green', '--red'] : ['--red', '--green']);
    // the big head says tomorrow's weekday (one line on a phone), the sentences "tomorrow"
    if (k === 'after') expect(flat(x.more.odd.cards)).toBe('Now | No parking now | Odd side · where you are | Closed until 6 PM tomorrow, then OK until Fri 6 PM. | '
      + 'OK now | Even side · across the street | OK until 6 PM tomorrow, then closed until Fri 6 PM.');
  });
  it('after midnight, the same period: today until 6 PM', () => {
    expect(sy('2026-12-17T00:30').plate).toBe(plate('Today until 6 PM', 'even', '6 PM', 'odd'));
  });
  it('the 31st and the 1st, both odd: the odd side from 6 PM on the 31st until 6 PM on the 2nd, the even side closed as long', () => {
    expect(sy('2026-12-31T10:00').even).toEqual(['Park until 6 PM', 'Even side · OK until Thu Dec 31, 6 PM, then no parking to Sat Jan 2, 6 PM', 'Park until 6 PM']);
    const eve = sy('2026-12-31T20:00');
    expect(words(eve)).toEqual({ plate: plate('Until Sat 6 PM', 'odd', 'Sat 6 PM', 'even'), legend: 'Park here now',
      odd: ['Park until Sat 6 PM', 'Odd side · OK until Sat Jan 2, 6 PM, then no parking to Sun Jan 3, 6 PM', 'Park until Sat 6 PM'],
      even: ['No parking until Sat 6 PM', 'Even side · no parking Thu Dec 31, 6 PM to Sat Jan 2, 6 PM', 'No parking until Sat 6 PM'] });
    for (const h of ['2027-01-01T10:00', '2027-01-01T20:00']) {
      expect(words(sy(h))).toEqual({ plate: plate('Until 6 PM tomorrow', 'odd', '6 PM tomorrow', 'even'), legend: 'Park here now',
        odd: ['Park until Sat 6 PM', 'Odd side · OK until Sat Jan 2, 6 PM, then no parking to Sun Jan 3, 6 PM', 'Park until Sat 6 PM'],
        even: ['No parking until Sat 6 PM', 'Even side · no parking Thu Dec 31, 6 PM to Sat Jan 2, 6 PM', 'No parking until Sat 6 PM'] });
    }
    expect(sy('2027-01-02T10:00').plate).toBe(plate('Today until 6 PM', 'odd', '6 PM', 'even'));
  });
  it('counts 6 PM on the wall clock the days the clocks change', () => {
    expect(sy('2027-03-14T10:00').plate).toBe(plate('Today until 6 PM', 'odd', '6 PM', 'even'));   // Sat Mar 13 (odd), into Sun Mar 14, EDT
    expect(sy('2027-03-14T18:00').plate).toBe(plate('Until 6 PM tomorrow', 'even', '6 PM tomorrow', 'odd'));
    expect(sy('2027-11-07T18:00').plate).toBe(plate('Until 6 PM tomorrow', 'odd', '6 PM tomorrow', 'even'));
  });
  it('a side whose sign gives dates (November 1 to April 1) says so, and is open on both sides out of season', () => {
    const x = sea('2026-12-16T10:00');
    expect(flat(x.more.odd.cards)).toContain('OK until 6 PM, then closed until 6 PM tomorrow. Odd/even here November 1 to April 1; the posted sign wins.');
    expect(sea.ctx.W.shareText(sea.ctx.group, x.more.odd.side)).toBe('Test St (A St - B St), odd side: no parking from 6 PM on even dates to 6 PM the next day, November 1 to April 1, as posted.');
    // the last closing of the season: the even side from 6 PM on Wed Mar 31 and Thu Apr 1, both odd, the odd side back in November
    expect(sea('2027-03-31T10:00')).toMatchObject({ odd: ['No parking until 6 PM', 'Odd side · no parking Tue Mar 30, 6 PM to Wed Mar 31, 6 PM', 'No parking until 6 PM'],
      even: ['Park until 6 PM', 'Even side · OK until Wed Mar 31, 6 PM, then no parking to Fri Apr 2, 6 PM', 'Park until 6 PM'] });
    const june = sea('2027-06-15T10:00');
    expect([june.odd[0], june.even[0], june.more.odd.color, june.more.even.color]).toEqual(['Park until Nov 2, 6 PM', 'Park until Oct 31, 6 PM', '--green', '--green']);
  });
  it('paused by hand, and past the dates listed: dashed, the plate and the sheet say so', async () => {
    const p = await cityPage(SYRACUSE, file(), { state: 'paused' }, true);
    const x = p('2026-12-16T10:00');
    expect(x.plate).toBe('PausedOdd/even parking | Syracuse paused odd/even parking. Park on either side until it starts again; your alerts start again with it.');
    expect(x.odd).toEqual(['Odd/even parking Paused', 'Odd side · no parking from 6 PM on even dates to 6 PM the next day', 'Odd/even · paused']);
    expect([x.more.odd.color, x.legend]).toEqual(['--winter-dash', 'Clear']);
    expect(flat(x.more.odd.cards)).toBe('Both sides | even dates | Odd side · where you are | Closed from 6 PM on even dates to 6 PM the next day. | '
      + 'odd dates | Even side · across the street | Closed from 6 PM on odd dates to 6 PM the next day.');
    expect(sy('2028-01-02T10:00').plate).toBe('No dates listedOdd/even parking | This map lists the days through December 31. The posted sign has the side.');
  });
  it('the alert\'s toast, the alerts panel, the calendar, the Share texts and the hover card', () => {
    const x = sy('2026-12-16T10:00'), { W } = sy.ctx, group = sy.ctx.group, odd = x.more.odd.side, even = x.more.even.side;
    const spot = (s) => ({ corridor: 'Test St', rules: s.rows.map((r) => ({ dates: r.dates.filter((d) => d >= '2026-12-16'), fromhour: '18', tohour: '24', flags: 5 })) });
    expect(W.armedToast(spot(odd))).toBe('Alert set for Test St. We\'ll ping you today at 5 PM, before this side closes at 6 PM.');
    expect(W.armedToast(spot(even))).toBe('Alert set for Test St. We\'ll ping you tomorrow at 5 PM, before this side closes at 6 PM.');
    const ap = (s) => text(W.apNext({ rows: s.rows, armNs: s.ns, spot: {} }));
    expect([ap(odd), ap(even)]).toEqual(['Closes 6 PM | Pings you today at 5 PM', 'No parking until 6 PM | Pings you tomorrow at 5 PM']);
    W.sheet(group, odd);
    expect([W.calTitle('Test St'), W.calDesc()]).toEqual(['🚗 Move car by 6 PM: odd/even (Test St)',
      'Odd/even parking: from 6 PM this side is closed until 6 PM the next day. Move your car to the other side.']);
    expect(W.shareText(group, odd)).toBe('Test St (A St - B St), odd side: no parking from 6 PM on even dates to 6 PM the next day, as posted.');
    expect([W.shareText(group, odd, 'parked'), W.shareText(group, even, 'parked')]).toEqual([' Odd/even: move it by Wed Dec 16, 6 PM.', ' Odd/even: no parking on this side until Wed Dec 16, 6 PM.']);
    expect(W.shareText(group, even, 'report')).toBe('Odd/even: no parking from 6 PM on odd dates to 6 PM the next day');
    expect([W.tipClass(odd), W.tipClass(even)]).toEqual(['ok', 'now']);
    expect(text(W.tip(group, odd)).split(' | ').slice(2, 4)).toEqual(['Odd side · closed from 6 PM on even dates to 6 PM the next day', 'OK until 6 PM, then closed until 6 PM tomorrow.']);
  });
});

describe('half weeks, the side by block (city.json winter.semiweekly: Buffalo; owner pick 2026-12-14, "the half-week view")', () => {
  // Buffalo's config and real blocks: Lafayette Ave, Horton Pl to Harvard Pl (its north side, even, closes from 6 PM Monday to
  // 6 PM Thursday: its sign, Street View 2026-12-14), and Berkshire Ave, Comstock Ave to Bailey Ave (block 745), a bus route whose
  // north side has both the night ban and alternate parking. Tue Dec 15, 2026: the period from Monday 6 PM is under way.
  let bf, both;
  beforeAll(async () => {
    bf = await cityPage(config('buffalo'), realBlock('buffalo', (b) => b.c === 'T48289729'), winterFile('buffalo'), true);
    both = await cityPage(config('buffalo'), realBlock('buffalo', (b) => b.c === '745'), winterFile('buffalo'), true);
  });
  const PLATE = (next) => `Buffalo · Alternate parking | Sides switch Mon and Thu at 6 PM | Next switch: ${next}`;
  it('a Tuesday: the approved plate, the even side red until Thu 6 PM, the odd side green until Thu 6 PM; the legend as before', () => {
    const x = bf('2026-12-15T12:00');
    expect({ plate: x.plate, legend: x.legend, even: x.even, odd: x.odd }).toEqual({ plate: PLATE('Thu 6 PM'), legend: 'Clear',
      even: ['No parking until Thu 6 PM', 'Even side · no parking Mon Dec 14, 6 PM to Thu Dec 17, 6 PM', 'No parking until Thu 6 PM'],
      odd: ['Park until Thu 6 PM', 'Odd side · OK until Thu Dec 17, 6 PM, then no parking to Mon Dec 21, 6 PM', 'Park until Thu 6 PM'] });
    expect(x.more.even).toMatchObject({ color: '--red', pill: { t: 'No parking until Thu 6 PM', c: 'now', cls: 'red' } });
    expect(x.more.odd).toMatchObject({ color: '--green', pill: { t: 'Move by Thu 6 PM', cls: 'green' } });
    expect(x.more.even.facts.map((f) => f[0])).toEqual(['Switch', 'Fine', 'Other side']);
    expect(x.more.even.facts.slice(1)).toEqual([['Fine', '$50', ''], ['Other side', 'Open', 'green']]);
  });
  it('the Thursday 6 PM switch: the sides trade at 6 PM, and the plate names Monday', () => {
    const before = bf('2026-12-17T17:59'), after = bf('2026-12-17T18:00');
    expect([before.plate, before.even[0], before.odd[0]]).toEqual([PLATE('6 PM today'), 'No parking until 6 PM today', 'Park until 6 PM today']);
    expect([after.plate, after.even[0], after.odd[0]]).toEqual([PLATE('Mon 6 PM'), 'Park until Mon 6 PM', 'No parking until Mon 6 PM']);
    expect([after.more.even.color, after.more.odd.color]).toEqual(['--green', '--red']);
    // a week on, "next Mon" never reads as today
    expect(bf('2026-12-21T19:00').even[0]).toBe('No parking until Thu 6 PM');
    expect(bf('2026-12-21T19:00').odd[0]).toBe('Park until Thu 6 PM');
  });
  it('a bus route side with alternate parking: the night ban\'s verdict while it comes first, the alternate one once the side closes, both lines', () => {
    both('2026-12-15T12:00');
    const { W, P, group } = both.ctx, north = group.sides.find((s) => s.key === 'North');
    expect(north.rows.some(P.isWinterRule) && north.rows.some((r) => !P.isWinterRule(r))).toBe(true);
    // Tuesday noon: open for alternate parking until Thu 6 PM, the ban comes first tonight at 1:30: the page's own verdict and line
    // (the ban's), the alternate line under them
    const tue = W.sheet(group, north);
    expect(tue.head).toBeUndefined();
    expect(text(tue.note)).toBe('Even side · OK until Thu Dec 17, 6 PM, then no parking to Mon Dec 21, 6 PM');
    // Thursday 7 PM: closed until 6 PM Monday, the stricter rule: its verdict, its line, then the ban's
    both('2026-12-17T19:00');
    const thu = W.sheet(both.ctx.group, both.ctx.group.sides.find((s) => s.key === 'North'));
    expect(`${thu.kicker} ${thu.head}`).toBe('No parking until Mon 6 PM');
    expect(text(thu.sched).split(' | ')[0]).toBe('Even side · no parking Thu Dec 17, 6 PM to Mon Dec 21, 6 PM');
    expect(text(thu.sched).split(' | ')[1]).toMatch(/1:30 to 7 ?AM · no parking/);
    // the south side has alternate parking only
    expect(both('2026-12-15T12:00').odd[0]).toBe('No parking until Thu 6 PM');
  });
});

describe('a declared sequence of days, the Day counter (city.json winter.sequence: Minneapolis; owner pick 2026-12-15)', () => {
  // Minneapolis's snow emergency as its city.json says it (scripts/cities/minneapolis.mjs SEQUENCE), with two blocks like its own: a
  // street whose west side (even numbers) closes on Day 2 and east side (odd) on Day 3, and a snow emergency route, both sides Day 1.
  // A snow emergency declared for Tue Dec 15, 2026: Day 1 from 9 PM to 8 AM Wed, Day 2 Wed 8 AM to 8 PM, Day 3 Thu 8 AM to 8 PM.
  const MPLS = { id: 'minneapolis', name: 'Minneapolis', region: 'Minnesota', tz: 'America/Chicago', center: [44.959, -93.2765], zoom: 15, holidays: {}, holidayRule: 'all',
    winter: { from: '2026-11-01', to: '2027-04-30', start: 21, end: 8, declared: true, alert: 20, name: 'Snow emergency', normal: 'Normal parking rules',
      none: 'When the City declares one: snow emergency routes close on Day 1 from 9 PM, the even side of other streets and the parkways on Day 2, the odd side on Day 3. Tap a curb for its day.',
      sequence: [
        { from: 21, to: 8, what: 'snow emergency routes', hi: 'snow emergency routes', side: 'Snow route', short: 'snow emergency routes', off: 'snow emergency routes' },
        { from: 8, to: 20, what: 'the even side of non-route streets', hi: 'even side', side: 'Even side', short: 'the even side', off: 'the even side' },
        { from: 8, to: 20, what: 'the odd side of non-route streets', hi: 'odd side', side: 'Odd side', short: 'the odd side', off: 'the odd side' }] } };
  const s1 = []; for (let t = Date.parse('2026-11-01T12:00Z'); t <= Date.parse('2027-01-30T12:00Z'); t += 864e5) s1.push(new Date(t).toISOString().slice(0, 10));
  const rules = (day, flags) => [[-1, day === 1 ? 21 : 8, day === 1 ? 8 : 20, 0, 0, flags, 's1', 0, 0, day]];
  const evenOdd = { dates: { s1 }, b: [{ c: '20031', s: 'Pleasant Ave', l: '37th St W - 38th St W', n: [3700, 3799], o: 'R', g: [[-93.2814, 44.9338], [-93.2814, 44.9324]],
    d: [['L', 'West', rules(2, 7)], ['R', 'East', rules(3, 7)]] }] };
  const route = { dates: { s1 }, b: [{ c: '16800', s: 'Lyndale Ave S', l: '50th St W - 51st St W', n: [5000, 5099], o: 'L', g: [[-93.2884, 44.9123], [-93.2884, 44.9109]],
    d: [['L', 'East', rules(1, 15)], ['R', 'West', rules(1, 15)]] }] };
  const ON = { state: 'on', from: '2026-12-15', at: '2026-12-15T21:12:00.000Z', reason: 'Minneapolis declared a snow emergency.' };
  let quiet, street, snow;
  beforeAll(async () => {
    quiet = await cityPage(MPLS, evenOdd, { state: 'waiting' }, true);
    street = await cityPage(MPLS, evenOdd, ON, true);
    snow = await cityPage(MPLS, route, ON, true);
  });
  // the plate's key: [side, words, color] per row
  const key = () => [...String(street.ctx.g.document.getElementById('wPlate').innerHTML).matchAll(/<i class="(\w+)"[^>]*><\/i><b>([^<]*)<\/b><span>([^<]*)<\/span>/g)].map((m) => [m[2], m[3], m[1]]);
  const plateHead = (x) => x.plate.split(' | ').slice(0, 3).join(' | ');
  it('Day 2: the approved words, the key in its colors, the even side closed until 8 PM', () => {
    const x = street('2026-12-16T10:00');
    expect(plateHead(x)).toBe('Minneapolis · Snow emergency · Day 2 | No parking on the even side of non-route streets, 8 AM to 8 PM | Day 3 tomorrow: the odd side');
    expect(key()).toEqual([['Even side', 'No parking until 8 PM', 'red'], ['Odd side', 'Day 3: tomorrow 8 AM to 8 PM', 'amber'], ['Snow route', 'Open again since 8 AM', 'green']]);
    expect(x.even).toEqual(['No parking Until 8 PM', 'Even side · Day 2: no parking until 8 PM', 'No parking until 8 PM']);
    expect(x.odd).toEqual(['', 'Odd side · Day 3: no parking tomorrow, 8 AM to 8 PM', 'Park until tomorrow 8 AM']);   // the page's own verdict: Park until Thu 8AM
    expect(x.more.even.facts).toEqual([['Day 2', '8 AM to 8 PM', 'red'], ['Ends in', '10 hr', 'red'], ['Other side', 'Day 3', '']]);
    expect(x.more.even.cards).toBe('Right now | Day 2 now | Even side · where you are | No parking until 8 PM. | | | Day 3 tomorrow | Odd side · across the street | Day 3: tomorrow 8 AM to 8 PM. | | |');
    expect(x.more.even.pill).toEqual({ t: 'No parking until 8 PM', c: 'now', cls: 'red' });
    expect(x.more.odd.pill).toMatchObject({ t: 'Move by 8 AM', cls: 'amber' });
    expect(snow('2026-12-16T10:00').odd).toEqual(['Open again OK to park', 'East side · Day 1: open again since 8 AM', 'Open again since 8 AM']);
  });
  it('declared, before Day 1: what closes first and by when', () => {
    const x = street('2026-12-15T15:00');
    expect(plateHead(x)).toBe('Minneapolis · Snow emergency · Day 1 at 9 PM | No parking on snow emergency routes, 9 PM to 8 AM | Move off snow emergency routes by 9 PM');
    expect(key()).toEqual([['Snow route', 'Day 1: tonight 9 PM to 8 AM', 'amber'], ['Even side', 'Day 2: tomorrow 8 AM to 8 PM', 'amber'], ['Odd side', 'Day 3: Thu 8 AM to 8 PM', 'green']]);
    expect(x.even[1]).toBe('Even side · Day 2: no parking tomorrow, 8 AM to 8 PM');
  });
  it('Day 1 night: snow emergency routes closed until 8 AM, both sides; the even side next, at 8 AM', () => {
    const x = street('2026-12-15T22:00');
    expect(plateHead(x)).toBe('Minneapolis · Snow emergency · Day 1 | No parking on snow emergency routes, 9 PM to 8 AM | Day 2 tomorrow: the even side');
    expect(key()[0]).toEqual(['Snow route', 'No parking until 8 AM', 'red']);
    expect(snow('2026-12-15T22:00').odd).toEqual(['No parking Until 8 AM', 'East side · Day 1: no parking until 8 AM, both sides', 'No parking until 8 AM']);
    expect(plateHead(street('2026-12-16T05:00')).split(' | ')[2]).toBe('Day 2 today: the even side');
  });
  it('between Day 2 and Day 3, Day 3, and over: the odd side next, then closed, then normal rules', () => {
    const gap = street('2026-12-16T21:00');
    expect(plateHead(gap)).toBe('Minneapolis · Snow emergency · Day 3 tomorrow at 8 AM | No parking on the odd side of non-route streets, 8 AM to 8 PM | Move off the odd side by 8 AM');
    expect(gap.even[0]).toBe('Open again OK to park');
    const d3 = street('2026-12-17T10:00');
    expect(plateHead(d3)).toBe('Minneapolis · Snow emergency · Day 3 | No parking on the odd side of non-route streets, 8 AM to 8 PM | Normal parking rules from 8 PM');
    expect(key()).toEqual([['Odd side', 'No parking until 8 PM', 'red'], ['Even side', 'Open again since Wed 8 PM', 'green'], ['Snow route', 'Open again since Wed 8 AM', 'green']]);
    expect(d3.odd[0]).toBe('No parking Until 8 PM');
    const over = street('2026-12-17T20:00');
    expect(over.plate).toMatch(/^Normal parking rulesNo snow emergency \| When the City declares one/);
    expect(over.even[0]).toBe('Closes on Day 2');
  });
  it('no snow emergency: the plate says so, and each side which day it would close; dashed lines', () => {
    const x = quiet('2026-12-15T12:00');
    expect(x.plate).toBe('Normal parking rulesNo snow emergency | When the City declares one: snow emergency routes close on Day 1 from 9 PM, the even side of other streets and the parkways on Day 2, the odd side on Day 3. Tap a curb for its day.');
    expect(x.even).toEqual(['Closes on Day 2', 'Even side · no parking on Day 2 of a snow emergency, 8 AM to 8 PM', 'Closes on Day 2']);
    expect(x.odd).toEqual(['Closes on Day 3', 'Odd side · no parking on Day 3 of a snow emergency, 8 AM to 8 PM', 'Closes on Day 3']);
    expect(x.more.even.color).toBe('--winter-dash');
    expect(x.more.even.facts).toEqual([['Now', 'No snow emergency', 'green'], ['Closes', 'Day 2, 8 AM to 8 PM', ''], ['Other side', 'Day 3', '']]);
  });
  it('the alert\'s toast, the alerts panel, the calendar and the Share texts', () => {
    street('2026-12-15T15:00');
    const { W, group } = street.ctx, even = group.sides.find((s) => s.rows[0].day === 2);
    const spot = { corridor: group.corridor, rules: even.rows.map((r) => ({ dates: r.dates, fromhour: r.fromhour, tohour: r.tohour, flags: r.flags & 29, day: r.day })) };
    expect(W.armedToast(spot)).toBe('Alert set for Pleasant Ave. Snow emergency Day 2 here: tomorrow 8 AM to 8 PM. We\'ll remind you the evening before.');
    W.sheet(group, even);
    expect([W.calTitle('X St'), W.calDesc()]).toEqual(['🚗 Move car by 8 AM: snow emergency Day 2 (X St)', 'Snow emergency Day 2: no parking on this side 8 AM to 8 PM, or until it\'s fully plowed. Move your car.']);
    expect(W.shareText(group, even)).toBe('Pleasant Ave (37th St W - 38th St W), even side: no parking on Day 2 of a snow emergency, 8 AM to 8 PM.');
    expect(W.shareText(group, even, 'parked')).toBe(' Snow emergency Day 2: move it by Wed 8 AM.');
    quiet('2026-12-15T12:00');
    const q = quiet.ctx, qe = q.group.sides.find((s) => s.rows[0].day === 2);
    expect(q.W.armedToast(spot)).toBe('Alert set for Pleasant Ave. You get an alert when the City declares a snow emergency, and one the evening before Day 2.');
    expect(q.W.sheet(q.group, qe).noCal).toBe(true);
    expect(q.W.arm(qe, new q.g.Date()).armNs.start.toISOString()).toBe('2026-12-16T14:00:00.000Z');   // its next day as if declared: alerts can be on before
  });
});
