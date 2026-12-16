// Perth's page (perth.html, scripts/cities/city-page.mjs) in a VM (lib/fixtures/city-page-vm.mjs), in Australian English, at Perth's
// wall time (UTC+8): a side paid in set hours and free with a time limit in others (owner pick 2026-12-16, "paid, then time limited":
// the CBD's weekdays and Saturdays paid, Sunday afternoons free for an hour; East Perth's weekdays paid, weekends free for 3 hours)
// reads as a paid side in its paid hours, as the time limit kind in its time limited ones (its stay never past the next paid hours),
// and "Free until" whichever comes first in a free hour; a loading zone (owner pick 2026-12-16) reads "Loading zone" with its limit,
// its fine and its line, never "Clearway", Perth's word for its no parking hours.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { cityPage, El, parse, words } from './lib/fixtures/city-page-vm.mjs';

const city = JSON.parse(readFileSync(new URL('./data/perth/city.json', import.meta.url), 'utf8'));

// The sheet of the first side `pick` takes, opened at `at`, with the parking timer's first chip, as the page shows it
async function sheet(pick, at) {
  const P = cityPage('perth', 'en');
  P.g.__all = await P.run('PLACE.load()');
  P.g.__pick = pick;
  const found = P.run('(() => { for (const b of __all) for (const [, k, rules] of b.d) if (__pick(rules)) return { c: String(b.c), k }; return null; })()');
  if (!found) throw new Error('perth: no side to pick');
  P.clock.now = Date.parse(at);
  Object.assign(P.g, { __c: found.c, __k: found.k });
  P.run('drawSegments(PLACE.rowsOf(__all.find((b) => String(b.c) === __c))); globalThis.__o = segCache.find((x) => String(x.group.cnn) === __c && x.side.key === __k); openSheet(__o.group, __o.side.key);');
  const side = P.run('(() => { const { armNs } = armFor(__o.side, new Date()); return { kind: __o.side.kind || null, alerts: !!armNs, tip: previewHtml(__o.group, __o.side).replace(/<[^>]+>/g, " ").replace(/\\s+/g, " ").trim() }; })()');
  const body = new El('body', {}, null), s = parse(P.els.sheetBody.innerHTML, new El('div', {}, body));
  const timer = parse(P.run('timerHtml(TMR.sheet, null, Date.now())'), new El('div', {}, body));
  body.childNodes.push(s, timer);
  P.translate(body);
  const t = (sel) => words(s.querySelector(sel));
  const chip = timer.querySelector('.tsug');
  return { ...side, verdict: t('.verdict'), price: t('.pprice'), hours: t('.phours'), facts: t('.facts'), sched: t('.asched'), after: t('.afterpass'), hol: t('.holcard'),
    chip: chip ? chip.getAttribute('data-min') : null };
}

// the CBD's: Monday to Saturday 8am to 6pm paid, Sunday noon to 6pm free for an hour ("1 HOUR FEE PAYABLE, MON-SAT 8AM-6PM, SUN 12PM-6PM NO
// FEE"); East Perth's: Monday to Friday 8am to 6pm paid, weekends 9am to 9pm free for 3 hours
const sundays = (rules) => rules.some((r) => r[5] === 128 && r[1] === 8 && r[2] === 18) && rules.some((r) => r[5] === 512 && r[0] === 0 && r[1] === 12 && r[2] === 18);
const weekends = (rules) => rules.some((r) => r[5] === 128 && r[0] === 5) && rules.some((r) => r[5] === 512 && r[0] === 6 && r[1] === 9 && r[2] === 21);

describe('a side paid, then time limited, reads by the hour', () => {
  it('in its paid hours: a metered side, its price, longest stay, hours and zone, no alerts', async () => {
    const s = await sheet(sundays, '2026-12-16T10:00:00+08:00');
    expect(s).toMatchObject({ kind: 'paid', verdict: 'Metered parking Until 6pm', hours: 'Mon to Sat, 8am to 6pm', after: city.paidAfterpass, alerts: false });
    expect(s.price).toMatch(/^\$\d\.\d\d an hour · 1 hour max$/);
  });
  it('in its time limited hours: the time limit kind, its card, the timer\'s chip at the limit, no alerts', async () => {
    const s = await sheet(sundays, '2026-12-20T13:00:00+08:00');
    // (no holiday card, as a time limited side has none: Christmas Day is the Friday after, its line says a holiday stops the sign)
    expect(s).toMatchObject({ kind: 'disc', verdict: 'Free for 1 hour Until 2pm', price: '1 hour max', hours: 'Sunday, noon to 6pm', after: city.discAfterpass, chip: '60', alerts: false, hol: '' });
    expect(s.tip).toMatch(/^Time limit /);
    // East Perth's weekend: three hours
    expect((await sheet(weekends, '2026-12-19T10:00:00+08:00')).verdict).toBe('Free for 3 hours Until 1pm');
  });
  it('a stay that outlasts the time limited hours lasts until the next ones, never past the next paid hours', async () => {
    expect((await sheet(sundays, '2026-12-20T17:30:00+08:00')).verdict).toBe('Free for 1 hour Until Mon 8am');
    expect((await sheet(weekends, '2026-12-19T19:30:00+08:00')).verdict).toBe('Free for 3 hours Until Sun 9am');
    expect((await sheet(weekends, '2026-12-20T19:30:00+08:00')).verdict).toBe('Free for 3 hours Until Mon 8am');
  });
  it('in a free hour: "Free until" whichever comes first, as that kind, green on the hover card, no alerts', async () => {
    const sun = await sheet(sundays, '2026-12-20T19:00:00+08:00');
    expect(sun).toMatchObject({ kind: 'paid', verdict: 'Free until Mon 8am', alerts: false });
    expect(sun.tip).toMatch(/^Free until Mon 8AM /);
    expect(await sheet(sundays, '2026-12-19T19:00:00+08:00')).toMatchObject({ kind: 'disc', verdict: 'Free until Sun noon', hours: 'Sunday, noon to 6pm' });
    // Christmas Eve's evening: Christmas, Boxing Day and the additional day are WA's public holidays (r 303), Sunday the 27th is not
    expect((await sheet(sundays, '2026-12-24T19:00:00+08:00')).verdict).toBe('Free until Sun noon');
  });
});

// a loading zone Monday to Saturday 8am to 6pm, 30 minutes ("LOADING ZONE 30 MIN MON-SAT 8AM-6PM"), and one at all times
const loadingMonSat = (rules) => rules.length === 6 && rules.every((r) => r[5] === 1056 && r[1] === 8 && r[2] === 18);
const loadingAlways = (rules) => rules.length === 7 && rules.every((r) => r[5] === 1057);

describe('a loading zone reads as one, never "Clearway"', () => {
  it('in its hours: "Loading zone / Until 6pm", its hours, fine, limit and line, alerts', async () => {
    const s = await sheet(loadingMonSat, '2026-12-16T10:00:00+08:00');
    expect(s).toMatchObject({ verdict: 'Loading zone Until 6pm', sched: '8am to 6pm · loading zone, 30 min for vehicles loading · now', after: city.loadingAfterpass, alerts: true });
    expect(s.facts).toMatch(/^Loading zone Wed 8am to 6pm Ends in 8 hr Fine \$100\b/);
    expect(s.tip).toMatch(/^Loading zone until 6PM .* loading zone WED 8AM to 6PM Loading zone now · until 6PM /);
    expect(`${s.verdict} ${s.facts} ${s.sched} ${s.after} ${s.tip}`).not.toMatch(/clearway|no parking/i);
  });
  it('after its hours: "Park until" they start again', async () => {
    expect((await sheet(loadingMonSat, '2026-12-16T19:00:00+08:00')).verdict).toBe('Park until Thu 8am');
  });
  it('at all times: its own kind, "Loading zone / At any time", its fine', async () => {
    const s = await sheet(loadingAlways, '2026-12-16T10:00:00+08:00');
    expect(s).toMatchObject({ kind: 'loading', verdict: 'Loading zone At any time', facts: 'Fine $100', alerts: false });
    expect(s.tip).toMatch(/^Loading zone, any time /);
  });
});
