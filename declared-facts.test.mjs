// A side a declared rule closes (city.json winter.declared: a snow route while the City's declaration lasts), on its city's map
// page: the sheet's facts say "No parking", never "Sweeps"; an all day rule says "All day", with no end time of its own (it ends
// when the City says so), and a rule with hours keeps them and its real start or end; the pill of a car parked there says no
// parking while the side is closed. Until 2026-12-29 Toronto's read "Sweeps Tue 12 to 12AM · Ends in 9 hr", and its pill "Move by
// Tue night" from a side already closed. Each page is its generated <id>.html run in a VM (lib/fixtures/city-page-vm.mjs).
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

describe('a side a declared rule closes: no parking, never a sweep nor an end time that isn\'t real', () => {
  for (const [id, kinds] of Object.entries(SAYS)) it(id, async () => {
    const { g, els, run, clock } = cityPage(id, 'en');
    g.__blocks = await run('PLACE.load()');
    run(`globalThis.__kind = (rows) => [...new Set(rows.map((r) => (r.dates ? 'declared ' : 'weekly ') + (+r.fromhour) + '-' + (+r.tohour)))].sort().join(' + ');
      globalThis.__find = (k) => { for (const b of __blocks) { const rows = PLACE.rowsOf(b), key = [...new Set(rows.map(sideKeyOf))].find((x) => __kind(rows.filter((r) => sideKeyOf(r) === x)) === k); if (key) return [b, key]; } };`);
    for (const [kind, says] of Object.entries(kinds)) for (const [when, want] of Object.entries(says)) {
      const [state, at] = AT[when];
      Object.assign(g, { __state: state, __at: g.__find(kind) });
      clock.now = +run('PLACE.core.wallToInstant')(...at);
      run('PLACE.setWinter(__state); if (__at[0].n) rangeCache[__at[0].c] = { lo: __at[0].n[0], hi: __at[0].n[1] }; drawSegments(PLACE.rowsOf(__at[0])); globalThis.__o = segCache.find((x) => x.side.key === __at[1]); openSheet(__o.group, __o.side.key);');
      const facts = parse(els.sheetBody.innerHTML, new El('div', {}, null)).querySelector('.facts').children.map(words);
      await run("CAR.link = { cnn: String(__o.group.cnn), side: __o.side.key, style: 'd' }; CAR.on = ''; drawCar()");
      const pill = els.carPill.hidden ? '' : words(parse(els.carPill.innerHTML, new El('div', {}, null))).replace(/^The car /, '');
      expect([facts.slice(0, facts.findIndex((f) => /^Fine/.test(f))).join(' ¦ '), pill], `${id}, ${kind}, ${when}`).toEqual(want);
    }
  });
});
