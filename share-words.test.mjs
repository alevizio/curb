// Share on a side whose rule isn't a sweep, pressed on its city's map page: "Share this block" and "Share where I parked" say the
// rule in the page's own words, never "sweeps" or "Next sweep". Until 2026-12-29 Madrid's paid sides were shared as "sweeps  12AM to
// 12AM", Buffalo's bus routes as "Next sweep Tue night", and a side called "East side" as "East side side". A side that is swept
// keeps its text. Each page is its generated <id>.html run in a VM (lib/fixtures/city-page-vm.mjs); a side is found by its rules.
import { describe, it, expect } from 'vitest';
import { cityPage } from './lib/fixtures/city-page-vm.mjs';

const AT = [2026, 12, 29, 15, 0];   // Tue 3 PM on the city's own clock
async function pageOf(id, lang = 'en') {
  const P = cityPage(id, lang), { g, els, run, clock } = P;
  g.__blocks = await run('PLACE.load()');
  // the first side whose rules (r: flags, hours, days, listed dates, kind) pass `find`, opened
  const show = (find, at = AT) => {
    clock.now = +run('PLACE.core.wallToInstant')(...at);
    run(`globalThis.__at = (() => { const find = ${find}; for (const b of __blocks) { const rows = PLACE.rowsOf(b); for (const k of new Set(rows.map(sideKeyOf))) if (find(rows.filter((r) => sideKeyOf(r) === k).map((r) => ({ ...r, from: toHours(r.fromhour), to: toHours(r.tohour) })))) return [b, k]; } })();
      if (__at[0].n) rangeCache[__at[0].c] = { lo: __at[0].n[0], hi: __at[0].n[1] }; drawSegments(PLACE.rowsOf(__at[0])); globalThis.__o = segCache.find((x) => x.side.key === __at[1]); openSheet(__o.group, __o.side.key);`);
  };
  // the two texts and the report form's field, STREET for the street and its cross streets
  const shares = async () => {
    const sent = []; g.navigator.share = async (o) => { sent.push(o.text); };
    await els.shareBlockBtn.onclick(); els.parkShareBtn.onclick();
    const street = run("__o.group.corridor + (__o.group.limits ? ' (' + fmtLimits(__o.group.limits) + ')' : '')");
    return [...sent.map((t) => t.replace(street, 'STREET')), decodeURIComponent(els.sheetBody.innerHTML.match(/&app=([^"&]*)/)[1])];
  };
  return { ...P, show, shares };
}
const every = (flags, from, to, n) => `(rs) => ${n ? `rs.length === ${n} && ` : ''}rs.every((r) => +r.flags === ${flags} && r.from === ${from} && r.to === ${to} && !r.kind && !r.mix && !r.dates)`;
const kind = (k, flag = 0) => `(rs) => rs[0].kind === '${k}'${flag ? ` && (rs[0].flags & ${flag}) !== 0` : ''}`;
const paid = (n, from, to) => `(rs) => rs[0].kind === 'paid' && rs[0].kindRules.length === ${n} && rs[0].kindRules.every((r) => toHours(r.fromhour) === ${from} && toHours(r.tohour) === ${to})`;

/* by kind of rule: a city, its side, "Share this block" and what follows the side in "Share where I parked" */
const SAYS = {
  'no parking at all times': ['austin', kind('never'), 'STREET: No parking, any time', 'No parking, any time.'],
  'no stopping, in the words of Brisbane\'s signs': ['brisbane', kind('nostop'), 'STREET: No stopping at any time', 'No stopping at any time.'],
  'no parking in set hours': ['amsterdam', every(33, 8, 19.5), 'STREET: No parking Tue 8AM to 7:30PM', 'No parking Wed 12/30, 8AM to 7:30PM.'],
  'no parking in set hours, Brisbane\'s clearway': ['brisbane', every(35, 7, 19), 'STREET: Clearway Tue 7am to 7pm', 'Clearway Wed 30 Dec, 7am to 7pm.'],
  'no parking at night, in its months': ['chicago', '(rs) => rs.every((r) => r.flags & 32)', 'STREET: No parking Wed 3AM to 7AM, December to March', 'No parking Tue night 12/29 → Wed 3 to 7 AM.'],
  'no stopping on listed dates, in the words of Casey\'s signs': ['casey', '(rs) => rs.every((r) => +r.flags === 32 && r.dates && r.dates.includes("2027-01-27") && r.from === 8 && r.to === 9)', 'STREET: No stopping 27 Jan 8am to 9am', 'No stopping Wed 27 Jan, 8am to 9am.'],
  'permit holders in set hours': ['camden', every(288, 8.5, 18, 5), 'STREET: Permit holders only Tue 8.30am to 6pm', 'Permit holders only Wed 30 Dec, 8.30am to 6pm.'],
  'permit holders at all times': ['lisbon', kind('never', 256), 'STREET: Permit holders only, any time', 'Permit holders only, any time.'],
  'a loading zone': ['vienna', every(1056, 6, 22), 'STREET: Loading zone Tue 6AM to 10PM', 'Loading zone Wed 12/30, 6AM to 10PM.'],
  'paid': ['prague', paid(5, 8, 20), 'STREET: Paid parking · Mon to Fri, 8AM to 8PM', 'Paid parking · Mon to Fri, 8AM to 8PM.'],
  'time limited': ['brussels', '(rs) => rs[0].kind === "disc" && rs[0].kindRules.length === 6 && rs[0].kindRules.every((r) => toHours(r.fromhour) === 9 && toHours(r.tohour) === 18)', 'STREET: Blue zone, with a parking disc · Mon to Sat, 9AM to 6PM', 'Blue zone, with a parking disc · Mon to Sat, 9AM to 6PM.'],
  'free': ['austin', kind('free'), 'STREET: Free all day', 'Free all day.'],
  'paid by day, permit holders at night': ['lisbon', '(rs) => rs[0].mix && rs.filter((r) => r.flags & 128).length === 5 && rs.every((r) => !(r.flags & 128) || (r.from === 9 && r.to === 19)) && rs.some((r) => (r.flags & 256) && r.from === 19)',
    'STREET: Paid parking · Mon to Fri, 9AM to 7PM. Permit holders only Tue 7PM to 12AM', 'Paid parking · Mon to Fri, 9AM to 7PM. Permit holders only Tue 12/29, 7PM to 12AM.'],
};

describe('Share on a side whose rule isn\'t a sweep says the rule', () => {
  const pages = {};
  for (const [what, [id, find, block, rule]] of Object.entries(SAYS)) it(`${what} (${id})`, async () => {
    const P = pages[id] ||= await pageOf(id); P.show(find);
    const [b, parked] = await P.shares();
    expect([b, parked.replace(/^I parked on STREET, [A-Z]\w*( side)\. /, '$1 ¦ ')]).toEqual([block, ` side ¦ ${rule}`]);
  });
  it('in French on Paris\'s page, in the page\'s own words', async () => {
    const P = await pageOf('paris', 'fr'), at = (s) => s.replace(/[\u2060]/g, '').replace(/[\u00a0\u202f]/g, ' ').replace(/^(.*?) \(entre .+? et .+?\)/, '$1 (entre A et B)').replace(/^(Je suis garé ici : )?.*? \(entre A/, '$1RUE (entre A');
    P.show(every(32, 7, 20));
    expect((await P.shares()).slice(0, 2).map(at)).toEqual(['RUE (entre A et B) : Stationnement interdit mar. 7 h–20 h', expect.stringMatching(/^Je suis garé ici : RUE \(entre A et B\), côté (im)?pair\. Stationnement interdit mer\. 30\/12, 7 h–20 h\.$/)]);
    P.show(paid(6, 9, 20));
    expect((await P.shares()).slice(0, 2).map(at)).toEqual(['RUE (entre A et B) : Stationnement payant · Du lun. au sam., 9 h–20 h', expect.stringMatching(/^Je suis garé ici : RUE \(entre A et B\), côté (im)?pair\. Stationnement payant · Du lun\. au sam\., 9 h–20 h\.$/)]);
  });
});

describe('Share in a winter city that switches sides', () => {
  const flags = (f) => `(rs) => rs.every((r) => +r.flags === ${f})`;
  it.each([
    ['milwaukee', flags(6), {}, 'STREET, even side: no parking 2 to 6 AM on nights with an odd date (the date before midnight).', 'No parking Tue night 12/29 → Wed 2 to 6 AM.', 'Wed 2AM to 6AM'],
    ['milwaukee', '(rs) => rs.some((r) => +r.flags === 6) && rs.some((r) => +r.flags === 14)', {}, 'STREET, even side: no parking 2 to 6 AM on nights with an odd date (the date before midnight). No night parking on either side, 2 to 6 AM, Dec 2 to Mar 1.', 'No parking Tue night 12/29 → Wed 2 to 6 AM.', 'Wed 2AM to 6AM'],
    ['grand-rapids', flags(7), { state: 'on', from: '2026-11-01' }, 'STREET, even side: no parking 1 AM to 6 PM on odd dates, Nov 1 to Apr 1.', 'No parking Wed night 12/30 → Thu 1AM to 6PM.', 'Tue 1AM to 6PM'],
    ['rochester-mn', flags(7), { state: 'on', from: '2026-11-01' }, 'STREET, even side: no parking 2 AM to 3 PM on odd dates, Nov 1 to Apr 1.', 'No parking Wed night 12/30 → Thu 2AM to 3PM.', 'Thu 2AM to 3PM'],
    ['madison', flags(7), { state: 'waiting' }, 'STREET, even side: no parking 1 to 7 AM on odd dates, Nov 15 to Mar 15. Not in effect yet.', 'No parking 1 to 7 AM on odd dates, Nov 15 to Mar 15. Not in effect yet.', 'No parking 1 to 7 AM on odd dates, Nov 15 to Mar 15. Not in effect yet'],
    ['madison', flags(7), { state: 'on', from: '2026-12-20' }, 'STREET, even side: no parking 1 to 7 AM on odd dates, Nov 15 to Mar 15.', 'No parking Wed night 12/30 → Thu 1 to 7 AM.', 'Thu 1AM to 7AM'],
    ['buffalo', '(rs) => rs.every((r) => +r.flags === 33)', {}, 'STREET: No parking every night from November 15 to April 1, 1:30 to 7 AM', 'No parking Tue night 12/29 → Wed 1:30 to 7 AM.', 'Wed 1:30AM to 7AM'],
  ])('%s, %s', async (id, find, state, block, rule, report) => {
    const P = await pageOf(id);
    if (state.state) { P.g.__state = state; P.run('PLACE.setWinter(__state)'); }
    // the even side: the one an odd date closes
    P.show(id === 'buffalo' ? find : `(rs) => (${find})(rs) && PLACE.winterSide(rs).parity === 'even'`);
    const [b, parked, rep] = await P.shares();
    expect([b, parked.replace(/^I parked on STREET, \w+ side\. /, ''), rep]).toEqual([block, rule, report]);
  });
  it('grand-rapids: a side the map closes on every date, its house numbers unsure, names no odd or even', async () => {
    const P = await pageOf('grand-rapids');
    P.g.__state = { state: 'on', from: '2026-11-01' }; P.run('PLACE.setWinter(__state)'); P.show('(rs) => rs.length === 2 && rs.every((r) => +r.flags === 7)');
    expect((await P.shares())[0]).toMatch(/^STREET, (north|south|east|west|northeast|northwest|southeast|southwest) side: no parking 1 AM to 6 PM every day, Nov 1 to Apr 1\.$/);
  });
  it.each([['duluth', 'one alert the Sunday your side closes, at 3 PM'], ['syracuse', 'one alert each day your side closes, at 5 PM'], ['buffalo', 'one alert the Monday or Thursday your side closes, at 5 PM']])('%s: the first sheet\'s tip says when its alert comes, before no truck', async (id, words) => {
    const { g, els, show } = await pageOf(id);
    g.localStorage.removeItem('curbFirstSheet'); g.setTimeout = (f) => { f(); return 0; };
    show('(rs) => rs.every(PLACE.isWinterRule)');
    expect(els.toast.textContent).toBe(`That's this curb's verdict. 🔔 Sweep alerts: ${words}.`);
  });
  it('madison: before the City turns the rule on, the tip says its alerts start then', async () => {
    const { g, els, run, show } = await pageOf('madison');
    g.localStorage.removeItem('curbFirstSheet'); g.setTimeout = (f) => { f(); return 0; }; g.__state = { state: 'waiting' }; run('PLACE.setWinter(__state)');
    show('(rs) => rs.every(PLACE.isWinterRule)');
    expect(els.toast.textContent).toBe("That's this curb's verdict. 🔔 Alerts start when Madison turns it on.");
  });
});

describe('Share on a side that is swept keeps its text', () => {
  it('oakland: the same words, "side" once where the City\'s name for the side has it', async () => {
    const P = await pageOf('oakland'); P.show('(rs) => rs.length === 1 && / side$/.test(rs[0].blockside) && !rs[0].dates');
    const [block, parked] = await P.shares();
    expect(block).toMatch(/^STREET: sweeps (Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+(:\d\d)?[AP]M to \d+(:\d\d)?[AP]M$/);
    expect(parked).toMatch(/^I parked on STREET, \w+ side\. Next sweep [^.]+\.$/);
  });
  it('chicago: a side that is swept and has the winter ban says the one that comes next', async () => {
    const P = await pageOf('chicago'), both = '(rs) => rs.some((r) => r.flags & 32) && rs.some((r) => !(r.flags & 32) && r.dates.includes("2026-09-08"))';
    P.show(both);
    expect((await P.shares())[0]).toBe('STREET: No parking Wed 3AM to 7AM, December to March');
    P.show(both, [2026, 9, 5, 12, 0]);
    const [block, parked] = await P.shares();
    expect([block, parked.replace(/^.* side\./, '')]).toEqual(['STREET: sweeps sep 8 9AM to 2PM', ' Next sweep Tue 9/8, 9AM to 2PM.']);
  });
});
