// A side a declared rule closes (city.json winter.declared: a snow route while the City's declaration lasts), on its city's map
// page: the sheet's facts say "No parking", never "Sweeps"; an all day rule says "All day", with no end time of its own (it ends
// when the City says so), and a rule with hours keeps them and its real start or end; the pill of a car parked there says no
// parking while the side is closed. Until 2026-12-29 Toronto's read "Sweeps Tue 12 to 12AM · Ends in 9 hr", and its pill "Move by
// Tue night" from a side already closed. Each page is its generated <id>.html run in a VM (lib/fixtures/city-page-vm.mjs).
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { cityPage, El, parse, words } from './lib/fixtures/city-page-vm.mjs';

const ON = { state: 'on', from: '2026-12-15', at: '2026-12-15T14:00:00Z', reason: 'Declared.' }, SOON = { ...ON, from: '2026-12-16' }, OFF = { state: 'waiting' };
const DAY = [2026, 12, 15, 15, 0], NIGHT = [2026, 12, 16, 3, 30];   // Tue 3 PM and Wed 3:30 AM on the city's own clock (Alberta's and Manitoba's offsets depend on the runtime's time zone data)
const ALL = 'No parking All day', SHUT = 'No parking now', NONE = '';
const BAN = ['No parking Wed 2 to 6AM ¦ When tonight', 'Move by Tue night tonight'], BAN_ON = ['No parking Wed 2 to 6AM ¦ Ends in 2 hr 30 min', 'No parking now now'];

/* per city, by a side's rules ("declared 0-24"): the facts before the fine and the car pill, on a declared day, that night, the day
   before a declaration, and with none */
const SAYS = {
  toronto: {
    'declared 0-24': { day: [ALL, SHUT], night: [ALL, SHUT], soon: [`${ALL} ¦ When tonight`, 'Move by Tue night tonight'], off: [NONE, NONE] },
    'declared 0-24 + weekly 2-6': { day: [ALL, SHUT], night: [ALL, SHUT], soon: BAN, off: BAN, offNight: BAN_ON },
    'weekly 2-6': { day: BAN, night: BAN_ON, soon: BAN, off: BAN, offNight: BAN_ON },   // no declared rule: as ever
  },
  edmonton: { 'declared 0-24': { day: [ALL, SHUT], night: [ALL, SHUT], soon: [`${ALL} ¦ When tonight`, 'Move by Tue night tonight'], off: [NONE, NONE] } },
  calgary: {
    'declared 0-24': { day: [ALL, SHUT], night: [ALL, SHUT], soon: [`${ALL} ¦ When tonight`, 'Move by Tue night tonight'], off: [NONE, NONE] },
    'declared 21-6': { day: ['No parking Tue 9PM to 6AM ¦ In 6 hr', 'Move by Tue 9PM 6 hr'], night: ['No parking Tue 9PM to 6AM ¦ Ends in 2 hr 30 min', SHUT], off: [NONE, NONE] },
  },
  winnipeg: { 'declared 2-7': { day: ['No parking Wed 2 to 7AM ¦ When tonight', 'Move by Tue night tonight'], night: ['No parking Wed 2 to 7AM ¦ Ends in 3 hr 30 min', SHUT], off: [NONE, NONE] } },
};
const AT = { day: [ON, DAY], night: [ON, NIGHT], soon: [SOON, DAY], off: [OFF, DAY], offNight: [OFF, NIGHT] };

/* A city's page, ready to open a side by its rules: show(kind, switch, wall clock) opens the sheet of the first such side and gives
   the block and the side as the page names them */
async function pageOf(id) {
  const P = cityPage(id, 'en'), { g, run, clock } = P;
  g.__blocks = await run('PLACE.load()');
  run(`globalThis.__kind = (rows) => [...new Set(rows.map((r) => (r.dates ? 'declared ' : 'weekly ') + (+r.fromhour) + '-' + (+r.tohour) + (r.zone ? ' ' + r.zone : '')))].sort().join(' + ');
    globalThis.__find = (k) => { for (const b of __blocks) { const rows = PLACE.rowsOf(b), key = [...new Set(rows.map(sideKeyOf))].find((x) => __kind(rows.filter((r) => sideKeyOf(r) === x)) === k); if (key) return [b, key]; } };`);
  const show = (kind, state, at) => {
    Object.assign(g, { __state: state, __at: g.__find(kind) });
    clock.now = +run('PLACE.core.wallToInstant')(...at);
    run('PLACE.setWinter(__state); if (__at[0].n) rangeCache[__at[0].c] = { lo: __at[0].n[0], hi: __at[0].n[1] }; drawSegments(PLACE.rowsOf(__at[0])); globalThis.__o = segCache.find((x) => x.side.key === __at[1]); openSheet(__o.group, __o.side.key);');
  };
  return { ...P, show };
}

describe('a side a declared rule closes: no parking, never a sweep nor an end time that isn\'t real', () => {
  for (const [id, kinds] of Object.entries(SAYS)) it(id, async () => {
    const { els, run, show } = await pageOf(id);
    for (const [kind, says] of Object.entries(kinds)) for (const [when, want] of Object.entries(says)) {
      show(kind, ...AT[when]);
      const facts = parse(els.sheetBody.innerHTML, new El('div', {}, null)).querySelector('.facts').children.map(words);
      await run("CAR.link = { cnn: String(__o.group.cnn), side: __o.side.key, style: 'd' }; CAR.on = ''; drawCar()");
      const pill = els.carPill.hidden ? '' : words(parse(els.carPill.innerHTML, new El('div', {}, null))).replace(/^The car /, '');
      expect([facts.slice(0, facts.findIndex((f) => /^Fine/.test(f))).join(' ¦ '), pill], `${id}, ${kind}, ${when}`).toEqual(want);
    }
  });
});

/* What leaves the sheet, by a side's rules: the rule in its card's words, with none declared (or the City's rule paused), while it
   is, and declared from Thursday. Share this block, Share where I parked and the report prefill all say it. */
const NIGHT_BAN = 'No parking 2 to 6 AM, December to March', LATER = { ...ON, from: '2026-12-17' }, PAUSED = { state: 'paused' };
const declaredWords = (route, hours, when) => ({ off: `${route}: no parking ${hours}while ${when}`, on: `${route}: no parking ${hours}until the City ends it`, later: `${route}: from Thu Dec 17, no parking ${hours}until the City ends it` });
const SHARES = {
  toronto: { 'declared 0-24': declaredWords('Snow route', '', 'a snowstorm is declared'), 'declared 0-24 + weekly 2-6': { ...declaredWords('Snow route', '', 'a snowstorm is declared'), ban: NIGHT_BAN } },
  winnipeg: { 'declared 2-7': declaredWords('Snow route', '2 to 7 AM ', 'a winter route parking ban is on') },
  edmonton: { 'declared 0-24': declaredWords('Phase 1 road', '', 'a Phase 1 parking ban is on') },
  calgary: { 'declared 0-24': declaredWords('Snow route', '', 'a snow route parking ban is on'), 'declared 21-6': declaredWords('Snow route', '9 PM to 6 AM ', 'a snow route parking ban is on') },
};
// the cities whose rule is called night by night: the night called, else the rule
const night = (n) => ({ nights: { [n.windows ? '2026-12-15' : '2026-12-16']: n } });
const NIGHTLY = {
  ottawa: ['declared 10-19 + declared 19-7', { state: 'on', windows: ['overnight'], at: '2026-12-15T12:00:00Z' }, 'No parking 7 PM to 7 AM, Tue Dec 15',
    { nights: {} }, 'No parking while a winter weather parking ban is on, 7 PM to 7 AM overnight, or 10 AM to 7 PM in the day, as the City declares'],
  sherbrooke: ['declared 0-7', { state: 'on' }, 'No parking midnight to 7 AM, Tue Dec 15 into Wed Dec 16', night({ state: 'lifted' }), 'No parking midnight to 7 AM while the night parking ban is in effect'],
  'trois-rivieres': ['declared 1-7 A', { state: 'on', zones: ['A'] }, 'Zone A: no parking 1 to 7 AM, Tue Dec 15 into Wed Dec 16', { nights: {} }, 'Zone A: no parking 1 to 7 AM while the City closes your zone for snow removal'],
};
// the texts as the buttons send them: the block's, then where I parked, then the report form's field, without their street
async function sharesOf({ g, els, run }) {
  const sent = []; g.navigator.share = async (o) => { sent.push(o.text); };
  await els.shareBlockBtn.onclick(); els.parkShareBtn.onclick();
  const { street, side, abbr } = JSON.parse(run("JSON.stringify({ street: __o.group.corridor + (__o.group.limits ? ' (' + fmtLimits(__o.group.limits) + ')' : ''), side: __o.side.blockside, abbr: SIDE_ABBR[__o.side.blockside] || __o.side.blockside })"));
  return [sent[0].replace(`${street}, ${side} side. `, ''), sent[1].replace(`I parked on ${street}, ${abbr} side. `, ''), decodeURIComponent(els.sheetBody.innerHTML.match(/&app=([^"&]*)/)[1])];
}

describe('the Share texts and the report prefill of a declared side: its rule, in the city\'s own words, never a sweep', () => {
  for (const [id, kinds] of Object.entries(SHARES)) it(id, async () => {
    const P = await pageOf(id);
    for (const [kind, { off, on, later, ban }] of Object.entries(kinds)) for (const [name, state, at, rule, next] of [
      ['off', OFF, DAY, off, 'Next: Tue night 12/15 → Wed 2 to 6 AM'], ['off, at night', OFF, NIGHT, off, 'Now, until 6 AM'], ['on', ON, DAY, on],
      ['declared from Thursday', LATER, DAY, later, 'Next: Tue night 12/15 → Wed 2 to 6 AM'], ['paused', PAUSED, DAY, off, 'Next: Tue night 12/15 → Wed 2 to 6 AM']]) {
      P.show(kind, state, at);
      const text = ban ? `${rule}. ${ban}` : rule;
      expect(await sharesOf(P), `${id}, ${kind}, ${name}`).toEqual([`${text}.`, ban && next ? `${text}. ${next}.` : `${text}.`, text]);
    }
  });
  for (const [id, [kind, called, onText, none, offText]] of Object.entries(NIGHTLY)) it(`${id}, night by night`, async () => {
    const P = await pageOf(id);
    for (const [state, text] of [[night(called), onText], [none, offText]]) {
      P.show(kind, state, DAY);
      expect(await sharesOf(P), id).toEqual([`${text}.`, `${text}.`, text]);
    }
  });
  it('ottawa: a ban by day is named by its own day, not the night before', async () => {
    const P = await pageOf('ottawa');
    P.show(NIGHTLY.ottawa[0], { nights: { '2026-12-16': { state: 'on', windows: ['daytime'], at: '2026-12-15T12:00:00Z' } } }, DAY);
    expect((await sharesOf(P))[2]).toBe('No parking 10 AM to 7 PM, Wed Dec 16');
  });
  it('toronto: a side with only the night ban says it too, with its next night, whatever the City declares', async () => {
    const P = await pageOf('toronto');
    for (const [state, at, next] of [[OFF, DAY, 'Next: Tue night 12/15 → Wed 2 to 6 AM'], [OFF, NIGHT, 'Now, until 6 AM'], [ON, DAY, 'Next: Tue night 12/15 → Wed 2 to 6 AM'], [ON, NIGHT, 'Now, until 6 AM']]) {
      P.show('weekly 2-6', state, at);
      expect(await sharesOf(P), next).toEqual([`${NIGHT_BAN}.`, `${NIGHT_BAN}. ${next}.`, NIGHT_BAN]);
    }
  });
});

it('the welcome card of a city with only declared and no parking rules says "no parking soon", never "sweeps soon"', () => {
  for (const id of [...Object.keys(SHARES), ...Object.keys(NIGHTLY)]) expect(readFileSync(new URL(`./${id}.html`, import.meta.url), 'utf8').match(/<\/i>([a-z ]+ soon)<\/span>/)[1], id).toBe('no parking soon');
});

describe('a declared side\'s alerts: one when the City declares, no truck and no ping tonight', () => {
  it.each([['ottawa', 'one alert for each ban the City declares, with its hours'], ['sherbrooke', 'one alert each night the City keeps the ban, after its 4 PM notice'],
    ['trois-rivieres', 'one alert each night the City closes zone A']])('%s, night by night', async (id, words) => {
    const { g, els, show } = await pageOf(id);
    g.localStorage.removeItem('curbFirstSheet'); g.setTimeout = (f) => { f(); return 0; };
    show(NIGHTLY[id][0], { nights: {} }, DAY);
    expect(els.toast.textContent).toBe(`That's this curb's verdict. 🔔 Sweep alerts: ${words}.`);
  });
  it.each([['toronto', 'declared 0-24', 'Snow route', 'Major Snowstorm Condition'], ['winnipeg', 'declared 2-7', 'Snow route', 'Winter Route Parking Ban'],
    ['edmonton', 'declared 0-24', 'Phase 1 road', 'Phase 1 Parking Ban'], ['calgary', 'declared 21-6', 'Snow route', 'Snow Route Parking Ban']])('%s', async (id, kind, route, name) => {
    const { g, els, run, show } = await pageOf(id);
    // the first sheet's tip, which the page shows a moment later
    g.localStorage.removeItem('curbFirstSheet'); g.setTimeout = (f) => { f(); return 0; };
    show(kind, OFF, DAY);
    expect(els.toast.textContent).toBe(`That's this curb's verdict. 🔔 Sweep alerts: one alert when the City declares a ${name}.`);
    run('armedToast(sheetSpot)');
    expect(els.toast.textContent).toMatch(new RegExp(`^${route} alert set for .+\\. You get one alert when the City declares a ${name}\\.$`));
  });
});
