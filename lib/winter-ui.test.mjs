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
   the hover card's head. */
async function cityPage(cfg, file, state) {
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
  return (local) => {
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
      const sh = W.sheet(group, s);
      out[P.winterSide(s.rows).parity || s.key] = [sh.kicker ? `${sh.kicker} ${sh.head}` : '', text(sh.sched), text(W.tip(group, s)).split(' | ')[0]];
    }
    return out;
  };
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
