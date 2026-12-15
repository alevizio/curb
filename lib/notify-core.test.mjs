// Tests for lib/notify-core.js — run with the repo runner: `npm run test` (vitest).
// Frozen-clock proofs that each intensity level fires EXACTLY the right touchpoints with the right
// copy, de-dupes, and degrades gracefully. No store, no network — pure.
import { test, expect, vi } from 'vitest';
import './fixtures/city-buenos-aires.mjs';   // Buenos Aires's config, while its data stays out of the repo
import { CITIES } from './cities.js';
import {
  dueAlert, plannedTimeline, renderOne, sfHour, touchpointsFor, winterPlan, alertsLeft, movedCopy, sweepWhen, SWEEP_KEYS,
  LEVELS, VOICES, normLevel, normVoice, VALID_LEVELS, VALID_VOICES,
} from './notify-core.js';

// Steiner St, swept 9:00 AM PDT Thu Jun 19 2026. eve = 8pm PDT the night before; morn = 7am PDT.
const BASE = {
  corridor: 'Steiner St', blockside: 'North',
  nextSweepISO: '2026-06-19T16:00:00.000Z', // 9:00 AM PDT
  eveningISO:   '2026-06-19T03:00:00.000Z', // 8:00 PM PDT Jun 18
  morningISO:   '2026-06-19T14:00:00.000Z', // 7:00 AM PDT Jun 19
  leadMinutes: 30, tip: '9:11am',
};
const spot = (over = {}) => ({ ...BASE, ...over });
const at = (iso) => Date.parse(iso);

const T_EVE     = at('2026-06-19T03:05:00Z'); // inside eve window
const T_MORN    = at('2026-06-19T14:05:00Z'); // inside morn window
const T_LEAD    = at('2026-06-19T15:40:00Z'); // 20 min before sweep
const T_BETWEEN = at('2026-06-19T10:00:00Z'); // no window
const T_AFTER   = at('2026-06-19T16:30:00Z'); // sweep already passed

// ---- time formatting ----
test('sfHour renders SF wall-clock and trims :00', () => {
  expect(sfHour('2026-06-19T16:00:00Z')).toBe('9 AM');
  expect(sfHour('2026-06-19T16:30:00Z')).toBe('9:30 AM');
  expect(sfHour('2026-06-19T19:00:00Z')).toBe('12 PM');
  expect(sfHour('not-a-date')).toBe('');
});

// ---- cadence: which touchpoints each level plans ----
test('level → planned touchpoints', () => {
  expect(plannedTimeline(spot({ level: 'light' })).map(t => t.key)).toEqual(['lead']);
  expect(plannedTimeline(spot({ level: 'normal' })).map(t => t.key)).toEqual(['eve', 'lead']);
  expect(plannedTimeline(spot({ level: 'intense' })).map(t => t.key)).toEqual(['eve', 'morn', 'lead']);
});

test('plannedTimeline is sorted by fire time', () => {
  const times = plannedTimeline(spot({ level: 'intense' })).map(t => Date.parse(t.fireAtISO));
  expect(times).toEqual([...times].sort((a, b) => a - b));
});

// ---- dueAlert: night-before window ----
test('eve fires for normal + intense, not light', () => {
  expect(dueAlert(spot({ level: 'normal' }), {}, T_EVE)?.key).toBe('eve');
  expect(dueAlert(spot({ level: 'intense' }), {}, T_EVE)?.key).toBe('eve');
  expect(dueAlert(spot({ level: 'light' }), {}, T_EVE)).toBe(null);
});

// ---- dueAlert: morning-of window ----
test('morn fires only for intense', () => {
  expect(dueAlert(spot({ level: 'intense' }), {}, T_MORN)?.key).toBe('morn');
  expect(dueAlert(spot({ level: 'normal' }), {}, T_MORN)).toBe(null);
  expect(dueAlert(spot({ level: 'light' }), {}, T_MORN)).toBe(null);
});

// ---- dueAlert: 30-min lead window (all levels) ----
test('lead fires at every level with a sane countdown', () => {
  for (const level of VALID_LEVELS) {
    const due = dueAlert(spot({ level }), {}, T_LEAD);
    expect(due?.key, `lead should fire for ${level}`).toBe('lead');
    expect(`${due.title} ${due.body}`).toMatch(/min/); // countdown lives in title (intense) or body
    expect(`${due.title} ${due.body}`).toMatch(/20/);  // ~20 min before the 9 AM sweep
  }
});

test('lead boundary: fires at exactly leadMinutes out, not a minute earlier', () => {
  expect(dueAlert(spot(), {}, at('2026-06-19T15:30:00Z'))?.key).toBe('lead'); // delta == 30m
  expect(dueAlert(spot(), {}, at('2026-06-19T15:29:00Z'))).toBe(null);        // delta == 31m, no window
});

// ---- de-dupe ----
test('a touchpoint does not re-fire once notified for this sweep', () => {
  expect(dueAlert(spot({ level: 'normal' }), { lead: BASE.nextSweepISO }, T_LEAD)).toBe(null);
  expect(dueAlert(spot({ level: 'normal' }), { eve: BASE.nextSweepISO }, T_EVE)).toBe(null);
  // a stale dedupe value (a different/old sweep) still allows firing
  expect(dueAlert(spot({ level: 'normal' }), { lead: '2020-01-01T00:00:00Z' }, T_LEAD)?.key).toBe('lead');
});

// ---- nothing fires outside windows / after the sweep ----
test('null between windows and after the sweep', () => {
  for (const level of VALID_LEVELS) {
    expect(dueAlert(spot({ level }), {}, T_BETWEEN)).toBe(null);
    expect(dueAlert(spot({ level }), {}, T_AFTER)).toBe(null);
  }
});

test('at most one push is due on any given tick (mutual exclusivity)', () => {
  const s = spot({ level: 'intense' });
  for (const t of [T_EVE, T_MORN, T_LEAD]) {
    const keys = ['eve', 'morn', 'lead'].filter(k => {
      const d = dueAlert(s, {}, t);
      return d && d.key === k;
    });
    expect(keys.length, `exactly one due at ${new Date(t).toISOString()}`).toBe(1);
  }
});

// ---- voice personality ----
test('voice colours the copy', () => {
  expect(dueAlert(spot({ level: 'intense', voice: 'drill' }), {}, T_LEAD).title).toMatch(/NOT A DRILL/);
  expect(dueAlert(spot({ level: 'normal', voice: 'cheeky' }), {}, T_LEAD).title).toBe('🚗 Move the car');
  expect(dueAlert(spot({ level: 'normal', voice: 'deadpan' }), {}, T_EVE).body).toMatch(/9:11am/);
});

test('intense escalates the lead copy vs normal (same voice)', () => {
  const normal = dueAlert(spot({ level: 'normal', voice: 'cheeky' }), {}, T_LEAD).title;
  const intense = dueAlert(spot({ level: 'intense', voice: 'cheeky' }), {}, T_LEAD).title;
  expect(normal).not.toBe(intense);
});

// ---- ticket-data flex ----
test('tip is woven in when present, gracefully absent otherwise', () => {
  expect(dueAlert(spot({ level: 'normal', voice: 'deadpan' }), {}, T_EVE).body).toMatch(/Tickets here usually land ~9:11am/);
  const noTip = dueAlert(spot({ level: 'normal', voice: 'deadpan', tip: undefined }), {}, T_EVE).body;
  expect(noTip).not.toMatch(/~/);
  expect(noTip).toMatch(/Plan accordingly/);
});

// ---- graceful degradation ----
test('no eveningISO → eve never fires', () => {
  const s = spot({ level: 'normal', eveningISO: undefined });
  expect(dueAlert(s, {}, T_EVE)).toBe(null);
  expect(plannedTimeline(s).map(t => t.key)).toEqual(['lead']);
});

test('no morningISO → morn never fires', () => {
  const s = spot({ level: 'intense', morningISO: undefined });
  expect(dueAlert(s, {}, T_MORN)).toBe(null);
  expect(plannedTimeline(s).map(t => t.key)).toEqual(['eve', 'lead']);
});

test('unknown level/voice coerce to defaults', () => {
  expect(normLevel('zzz')).toBe('normal');
  expect(normVoice('zzz')).toBe('cheeky');
  expect(dueAlert(spot({ level: 'zzz' }), {}, T_EVE)?.key).toBe('eve'); // behaves as normal
});

test('missing/invalid spot is safe', () => {
  expect(dueAlert(null, {}, T_LEAD)).toBe(null);
  expect(dueAlert({}, {}, T_LEAD)).toBe(null);
  expect(dueAlert({ nextSweepISO: 'nope' }, {}, T_LEAD)).toBe(null);
  expect(plannedTimeline(null)).toEqual([]);
});

// ---- push payload sanity (lock-screen length budget) ----
test('every rendered push has a title and a body under the length budget', () => {
  for (const level of VALID_LEVELS) for (const voice of VALID_VOICES) {
    for (const tp of plannedTimeline(spot({ level, voice }))) {
      expect(tp.title.length, `${level}/${voice}/${tp.key} title`).toBeGreaterThan(0);
      expect(tp.body.length, `${level}/${voice}/${tp.key} body len=${tp.body.length}`).toBeGreaterThan(0);
      expect(tp.body.length, `${level}/${voice}/${tp.key} body len=${tp.body.length}`).toBeLessThan(178);
      expect(tp.tag).toBeTruthy();
    }
  }
});

// ---- renderOne (the test-push endpoint) ----
test('renderOne renders a chosen touchpoint with an explicit countdown', () => {
  const r = renderOne(spot(), 'lead', { level: 'intense', voice: 'drill', mins: 30 });
  expect(r.title).toMatch(/30/);
  expect(r.title).toMatch(/NOT A DRILL/);
  expect(r.tag).toBe('curb-sweep');
});

test('metadata lists are coherent', () => {
  expect(VALID_LEVELS).toEqual(Object.keys(LEVELS));
  expect(VALID_VOICES).toEqual(Object.keys(VOICES));
});

// ---- night sweeps (start before 07:00 SF): ONE "move it tonight" push, every level ----
// Midnight Fri Jun 19 2026 PDT = 07:00Z; 6 AM = 13:00Z. Tonight anchor = 9 PM PDT Jun 18 = 04:00Z Jun 19.
const NIGHT = (h, over = {}) => ({
  corridor: 'Mission St', blockside: 'East', leadMinutes: 30,
  nextSweepISO: new Date(Date.UTC(2026, 5, 19, 7 + h)).toISOString(),
  // what an old client / pre-fix re-arm stored for a night sweep: 8pm eve + a start−2h "morning-of"
  eveningISO: '2026-06-19T03:00:00.000Z', morningISO: new Date(Date.UTC(2026, 5, 19, 5 + h)).toISOString(),
  ...over,
});

test('night sweep: every level plans only the 9 PM tonight push', () => {
  for (const h of [0, 2, 6]) for (const level of VALID_LEVELS) {
    const plan = plannedTimeline(NIGHT(h, { level }));
    expect(plan.map((t) => t.key), `${h} AM ${level}`).toEqual(['tonight']);
    expect(plan[0].fireAtISO).toBe('2026-06-19T04:00:00.000Z');
  }
});

test('night sweep: tonight fires from 9 PM, not the 8 PM eve, not the 30-min lead, not a 10 PM "sweep today"', () => {
  const s = NIGHT(0, { level: 'intense' });
  expect(dueAlert(s, {}, at('2026-06-19T03:10:00Z'))).toBe(null);            // 8:10 PM: no eve
  const due = dueAlert(s, {}, at('2026-06-19T04:05:00Z'));                    // 9:05 PM
  expect(due.key).toBe('tonight');
  expect(due.title).toBe('🌙 Move it tonight');
  expect(due.body).toMatch(/midnight/);
  expect(dueAlert(s, { tonight: s.nextSweepISO }, at('2026-06-19T05:05:00Z'))).toBe(null); // 10:05 PM, already sent
  expect(dueAlert(s, { tonight: s.nextSweepISO }, at('2026-06-19T06:35:00Z'))).toBe(null); // 11:35 PM: no lead
});

test('night sweep: a late arm still gets it until shortly before the sweep', () => {
  const s = NIGHT(6, { level: 'light' });
  expect(dueAlert(s, {}, at('2026-06-19T09:00:00Z'))?.key).toBe('tonight');   // 2 AM
  expect(dueAlert(s, {}, at('2026-06-19T12:54:00Z'))?.key).toBe('tonight');   // 5:54 AM, 6 min left
  expect(dueAlert(s, {}, at('2026-06-19T12:57:00Z'))).toBe(null);             // 3 min left: too late
  expect(dueAlert(s, {}, at('2026-06-19T13:30:00Z'))).toBe(null);             // sweeping
});

// A side's posted holiday schedule (a 'holiday' rule) sweeps on minor holidays at its own hours: the push says so
// and leaves out the ticket tip, an average of the block's weekly sweeps at other hours.
test('holiday-schedule sweep: the push says "holiday hours" and never quotes the weekly ticket time', () => {
  const MON = { weekday: 'mon', fromhour: '2', tohour: '6', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
  const HOL = { ...MON, weekday: 'holiday', fromhour: '4', tohour: '6' };
  const hol = { corridor: 'Columbus Ave', blockside: 'Southwest', nextSweepISO: '2026-10-12T11:00:00.000Z', leadMinutes: 30, tip: '2:15am', rule: HOL, rules: [MON, HOL] };
  for (const voice of VALID_VOICES) for (const level of VALID_LEVELS) {
    const due = dueAlert({ ...hol, voice, level }, {}, at('2026-10-12T04:05:00Z'));       // Sun 10/11 9:05 PM PDT
    const text = `${due.title} ${due.body}`;
    expect(due.key, `${voice} ${level}`).toBe('tonight');
    expect(text, `${voice} ${level}`).toContain('4 AM (holiday hours)');
    expect(text, `${voice} ${level}`).not.toMatch(/2:15/);
    expect(due.body.length).toBeLessThan(178);
  }
  // the same watch on an ordinary Monday: its weekly sweep, the tip, no holiday words
  const mon = dueAlert({ ...hol, voice: 'deadpan', nextSweepISO: '2026-10-19T09:00:00.000Z' }, {}, at('2026-10-19T04:05:00Z'));
  expect(`${mon.title} ${mon.body}`).toMatch(/2 AM/);
  expect(mon.body).toContain('~2:15am');
  expect(`${mon.title} ${mon.body}`).not.toMatch(/holiday/);
  // a watch without a holiday rule is never worded as one, whatever the date
  expect(`${dueAlert({ ...hol, rules: [MON], rule: MON, voice: 'deadpan' }, {}, at('2026-10-12T04:05:00Z')).title}`).not.toMatch(/holiday/);
});

test('night sweep: a push already sent for it by the old cadence blocks a second one', () => {
  const s = NIGHT(0);
  for (const k of ['eve', 'morn', 'lead']) expect(dueAlert(s, { [k]: s.nextSweepISO }, at('2026-06-19T04:05:00Z')), k).toBe(null);
});

test('tonight copy per voice stays on budget and never says "today" or "tomorrow"', () => {
  for (const voice of VALID_VOICES) for (const h of [0, 4]) {
    const t = plannedTimeline(NIGHT(h, { voice, tip: '12:40am' }))[0];
    expect(t.title.length).toBeGreaterThan(0);
    expect(t.body.length).toBeLessThan(178);
    expect(`${t.title} ${t.body}`).not.toMatch(/today|tomorrow/i);
    expect(`${t.title} ${t.body}`).toMatch(h === 0 ? /midnight/ : /4 AM/);
  }
});

test('night sweep sent after SF midnight: the same push, worded for that morning in every voice', () => {
  for (const voice of VALID_VOICES) {
    // a 6 AM sweep armed late (the 5:00 AM tick) and a 1 AM sweep (a 12:30 AM tick)
    for (const [h, when] of [[6, '2026-06-19T12:00:00Z'], [1, '2026-06-19T07:30:00Z']]) {
      const s = NIGHT(h, { voice, level: 'light', tip: '6:20am' });
      const due = dueAlert(s, {}, at(when));
      expect(due, `${voice} ${h} AM`).toMatchObject({ key: 'tonight', tag: 'curb-sweep', urgent: true, expiresAt: Date.parse(s.nextSweepISO) });
      const text = `${due.title} ${due.body}`;
      expect(text).not.toMatch(/tonight|bed|sleep|overnight|tomorrow/i);
      expect(text).toContain(`${h} AM`);
      expect(text).toContain('Mission St');
      expect(due.body.length).toBeLessThan(178);
      expect(dueAlert(s, { tonight: s.nextSweepISO }, at(when))).toBe(null);   // de-dupe unchanged
    }
    // before midnight it is still the tonight copy, up to a midnight sweep's last eligible minute
    const nine = dueAlert(NIGHT(6, { voice }), {}, at('2026-06-19T04:05:00Z'));  // 9:05 PM
    expect(`${nine.title} ${nine.body}`).toMatch(/tonight/i);
    const late = dueAlert(NIGHT(0, { voice }), {}, at('2026-06-19T06:54:00Z'));  // 11:54 PM, midnight sweep
    expect(`${late.title} ${late.body}`).toMatch(/tonight/i);
  }
});

// Every push this module can render: each voice × level × touchpoint, plus the after-midnight
// `early` copy, with and without a ticket tip.
const everyPush = () => {
  const out = [];
  for (const voice of VALID_VOICES) for (const level of VALID_LEVELS) for (const tip of ['9:11am', undefined]) {
    const t = tip ? 'tip' : 'no tip';
    for (const tp of ['eve', 'morn', 'lead', 'tonight']) out.push({ id: `${voice}/${level}/${tp}/${t}`, ...renderOne(spot({ tip }), tp, { level, voice }) });
    out.push({ id: `${voice}/${level}/early/${t}`, ...dueAlert(NIGHT(1, { voice, level, tip }), {}, at('2026-06-19T07:30:00Z')) });
  }
  return out;
};

test('push copy uses the canonical numbers: $105 fine, ~77% in the first 45 min', () => {
  const all = everyPush();
  for (const p of all) expect(`${p.title} ${p.body}`, p.id).not.toMatch(/\$108|87%|22 min|659/);
  expect(all.find((p) => p.id === 'cheeky/intense/lead/tip').body).toMatch(/\$105 ticket/);
  expect(all.find((p) => p.id === 'deadpan/normal/morn/no tip').body).toMatch(/~77% of tickets land in the first 45 min/);
});

test('push copy has no dashes (no em/en dash, no spaced hyphen)', () => {
  for (const p of everyPush()) expect(`${p.title} ${p.body}`, p.id).not.toMatch(/[—–]| - /);
  for (const m of [...Object.values(LEVELS), ...Object.values(VOICES)]) expect(`${m.label} ${m.blurb}`).not.toMatch(/[—–]| - /);
});

// ---- morning-of only when start−2h lands 06:00-21:59 SF on the sweep day (send-time guard) ----
test('7 AM sweep: a stored 5 AM morning-of never fires; 8 AM keeps its 6 AM one', () => {
  const s7 = spot({ level: 'intense', nextSweepISO: '2026-06-19T14:00:00.000Z', morningISO: '2026-06-19T12:00:00.000Z' });
  expect(dueAlert(s7, {}, at('2026-06-19T12:05:00Z'))).toBe(null);
  expect(plannedTimeline(s7).map((t) => t.key)).toEqual(['eve', 'lead']);
  const s8 = spot({ level: 'intense', nextSweepISO: '2026-06-19T15:00:00.000Z', morningISO: '2026-06-19T13:00:00.000Z' });
  expect(dueAlert(s8, {}, at('2026-06-19T13:05:00Z'))?.key).toBe('morn');
});

// ---- widened night-before window + late-lead skip ----
test('eve stays eligible until 11 PM (a late tick still delivers it), not after', () => {
  expect(dueAlert(spot(), {}, at('2026-06-19T05:50:00Z'))?.key).toBe('eve'); // 10:50 PM
  expect(dueAlert(spot(), {}, at('2026-06-19T06:05:00Z'))).toBe(null);       // 11:05 PM
});

test('lead is skipped with under 5 min to go', () => {
  expect(dueAlert(spot(), {}, at('2026-06-19T15:55:00Z'))?.key).toBe('lead'); // 5 min left
  expect(dueAlert(spot(), {}, at('2026-06-19T15:56:00Z'))).toBe(null);        // 4 min left
});

// ---- delivery deadline + urgency (web TTL / apns-expiration) ----
test('expiresAt: lead + tonight at the sweep, morn when the lead window opens, eve at SF midnight', () => {
  for (const leadMinutes of [15, 30, 60]) {
    const s = spot({ level: 'intense', leadMinutes });
    const sweep = at(BASE.nextSweepISO), leadMs = leadMinutes * 60000;
    expect(dueAlert(s, {}, sweep - leadMs + 60000).expiresAt).toBe(sweep);
    expect(dueAlert(s, {}, T_MORN).expiresAt).toBe(sweep - leadMs);
    expect(dueAlert(s, {}, T_EVE).expiresAt).toBe(at('2026-06-19T07:00:00Z')); // midnight PDT
  }
  const n = NIGHT(0);
  expect(dueAlert(n, {}, at('2026-06-19T04:05:00Z')).expiresAt).toBe(at(n.nextSweepISO));
});

test('urgent (high urgency + stays on screen) only for lead and tonight', () => {
  const s = spot({ level: 'intense' });
  expect(dueAlert(s, {}, T_LEAD).urgent).toBe(true);
  expect(dueAlert(s, {}, T_MORN).urgent).toBe(false);
  expect(dueAlert(s, {}, T_EVE).urgent).toBe(false);
  expect(dueAlert(NIGHT(0), {}, at('2026-06-19T04:05:00Z')).urgent).toBe(true);
});

test('DST fall-back weekend: eve Sun 8 PM PST expires at Mon 00:00 PST', () => {
  // Mon 2026-11-02 8 AM PST = 16:00Z; eve Sun 11-01 8 PM PST = 04:00Z Nov 2
  const s = spot({ nextSweepISO: '2026-11-02T16:00:00.000Z', eveningISO: '2026-11-02T04:00:00.000Z', morningISO: '2026-11-02T14:00:00.000Z', level: 'intense' });
  const eve = dueAlert(s, {}, at('2026-11-02T04:05:00Z'));
  expect(eve.key).toBe('eve');
  expect(eve.expiresAt).toBe(at('2026-11-02T08:00:00Z'));
  expect(dueAlert(s, {}, at('2026-11-02T14:05:00Z'))?.key).toBe('morn'); // 6:05 AM PST
});

test('touchpointsFor: the level cadence, or just tonight for a night sweep', () => {
  expect(touchpointsFor('intense', BASE.nextSweepISO)).toEqual(['eve', 'morn', 'lead']);
  expect(touchpointsFor('light', NIGHT(0).nextSweepISO)).toEqual(['tonight']);
  // 7 AM: start−2h is 5 AM, which never fires — the test push must not preview it
  expect(touchpointsFor('intense', '2026-06-19T14:00:00.000Z')).toEqual(['eve', 'lead']);
  expect(touchpointsFor('intense', '2026-06-19T15:00:00.000Z')).toEqual(['eve', 'morn', 'lead']); // 8 AM keeps 6 AM
});

// ---- Boston spots (city: 'boston'): Eastern time, Boston's fine, no SF ticket statistics ----
// A St, swept 9 AM EST Tue Nov 3 2026 (14:00Z); an overnight block swept at midnight Tue Oct 27 (04:00Z, EDT).
const BOS_DAY = { corridor: 'A St', blockside: 'Southeast', city: 'boston', nextSweepISO: '2026-11-03T14:00:00.000Z',
  eveningISO: '2026-11-03T01:00:00.000Z', morningISO: '2026-11-03T12:00:00.000Z', leadMinutes: 30, level: 'intense', voice: 'cheeky' };
const BOS_NIGHT = { corridor: 'Boylston St', blockside: 'North', city: 'boston', nextSweepISO: '2026-10-27T04:00:00.000Z', leadMinutes: 30, level: 'normal', voice: 'cheeky' };

test('Boston: the lead push names the sweep in Boston time and Boston\'s fine', () => {
  const p = dueAlert(BOS_DAY, {}, Date.parse('2026-11-03T13:35:00Z'));   // 8:35 AM in Boston
  expect(p.key).toBe('lead');
  expect(p.body).toContain('at 9 AM');
  expect(p.body).toContain('$40 ticket');
  expect(p.body).not.toContain('$105');
});
test('a city with no published fine: the lead push says "a ticket", never "a  ticket"', () => {
  CITIES.nofine = { ...CITIES.boston, id: 'nofine', fine: '' };
  try {
    const p = dueAlert({ ...BOS_DAY, city: 'nofine' }, {}, Date.parse('2026-11-03T13:35:00Z'));
    expect(p.key).toBe('lead');
    expect(p.body).toBe('A St (Southeast) sweeps at 9 AM. Last easy chance before a ticket.');
  } finally { delete CITIES.nofine; }
});
test('Boston: no SF ticket statistic in the deadpan morning push', () => {
  const p = dueAlert({ ...BOS_DAY, voice: 'deadpan' }, {}, Date.parse('2026-11-03T12:05:00Z'));   // 7:05 AM in Boston
  expect(p.key).toBe('morn');
  expect(p.body).not.toContain('77%');
  expect(p.body).toBe('A St (Southeast) sweeps today. Just saying.');
});
test('Boston: an overnight sweep gets one push from 9 PM Boston time, worded for midnight', () => {
  expect(dueAlert(BOS_NIGHT, {}, Date.parse('2026-10-27T00:55:00Z'))).toBeNull();      // 8:55 PM in Boston
  const p = dueAlert(BOS_NIGHT, {}, Date.parse('2026-10-27T01:05:00Z'));               // 9:05 PM in Boston
  expect(p.key).toBe('tonight');
  expect(p.body).toContain('at midnight');
  expect(touchpointsFor('intense', BOS_NIGHT.nextSweepISO, BOS_NIGHT)).toEqual(['tonight']);
  expect(plannedTimeline(BOS_NIGHT)[0].fireAtISO).toBe('2026-10-27T01:00:00.000Z');
});
test('Boston: after midnight in Boston the same push says "before the sweep", not "tonight"', () => {
  const late = { ...BOS_NIGHT, nextSweepISO: '2026-10-27T08:00:00.000Z' };              // a 4 AM sweep
  expect(dueAlert(late, {}, Date.parse('2026-10-27T04:30:00Z')).title).toBe('🚗 Move it before the sweep');   // 12:30 AM in Boston
});

// ---- winter alternate side parking (Madison, city.json `winter`): quiet until the City turns it on ----
const seasonDays = (odd) => { const o = []; for (let t = Date.parse('2026-11-15T12:00Z'); t <= Date.parse('2027-03-15T12:00Z'); t += 864e5) { const iso = new Date(t).toISOString().slice(0, 10); if (+iso.slice(8, 10) % 2 === (odd ? 1 : 0)) o.push(iso); } return o.slice(0, 64); };
// Jenifer St, its even side: closed 1 to 7 AM on odd dates (park on the odd side then); saved for the night of Nov 30
const WINTER_RULE = { dates: seasonDays(true), fromhour: '1', tohour: '7', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 5 };
const MAD = (over = {}) => ({ corridor: 'Jenifer St', blockside: 'North', city: 'madison', cnn: 'ST1', sideKey: 'North', leadMinutes: 30, level: 'normal', voice: 'drill',
  rule: WINTER_RULE, rules: [WINTER_RULE], nextSweepISO: '2026-12-01T07:00:00.000Z', ...over });   // Tue Dec 1, 1 AM in Madison
const ON = { state: 'on', from: '2026-12-01', at: '2026-11-30T22:10:00Z', reason: 'Madison called its first plowing.' };
const withWinter = (st, t, fn) => {
  const place = CITIES.madison.place;
  place.setWinter(st); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(t);
  try { fn(); } finally { place.setWinter({ state: 'waiting' }); vi.useRealTimers(); }
};

test('winter: a night Madison does not enforce sends nothing, though its stored night is due', () => {
  const t = at('2026-12-01T03:30:00Z');   // 9:30 PM Nov 30 in Madison
  withWinter({ state: 'waiting' }, t, () => {
    expect(dueAlert(MAD(), {}, t)).toMatchObject({ key: 'tonight' });   // what the gate holds back
    expect(winterPlan(MAD(), {}, t)).toEqual({ due: null });
  });
  withWinter({ state: 'paused' }, t, () => expect(winterPlan(MAD(), {}, t)).toEqual({ due: null }));
});

test('winter: once the City turns it on, one "starts tonight" push, then the night push in parking words', () => {
  const t = at('2026-11-30T22:20:00Z');   // 4:20 PM Nov 30, ten minutes after the switch
  withWinter(ON, t, () => {
    const start = winterPlan(MAD(), {}, t).due;
    expect(start).toMatchObject({ key: 'winter', tag: 'curb-winter', urgent: false, mark: '2026-12-01',
      title: 'Alternate side parking starts tonight', body: 'Madison called its first plowing. Tonight, park on the odd side, 1 to 7 AM.' });
    expect(start.expiresAt).toBe(at('2026-12-01T13:00:00Z'));   // the end of that first night, 7 AM
    // sent once: the switch's first night is the de-dupe value
    expect(winterPlan(MAD(), { winter: '2026-12-01' }, t)).toBe(null);
  });
  const nine = at('2026-12-01T03:30:00Z');   // 9:30 PM: the side closes tonight
  withWinter(ON, nine, () => {
    expect(winterPlan(MAD(), { winter: '2026-12-01' }, nine)).toBe(null);
    const p = dueAlert(MAD(), { winter: '2026-12-01' }, nine);
    expect(p).toMatchObject({ key: 'tonight', title: 'Move to the odd side tonight', body: 'Jenifer St, even side: no parking 1 to 7 AM.', urgent: true });
    for (const s of [p.title, p.body]) expect(s).not.toMatch(/[—–]| - |swept|sweep/i);
  });
  const late = at('2026-12-01T06:10:00Z');   // 12:10 AM: the same push, worded for that morning
  withWinter(ON, late, () => expect(dueAlert(MAD(), { winter: '2026-12-01' }, late)).toMatchObject({ key: 'tonight', title: 'Move to the odd side by 1 AM' }));
});

test('winter: no "starts tonight" push once that first night is over', () => {
  const t = at('2026-12-01T14:00:00Z');   // 8 AM Dec 1
  withWinter(ON, t, () => {
    const plan = winterPlan(MAD(), {}, t);
    expect(plan && plan.due && plan.due.key).not.toBe('winter');
  });
});

test('winter: a watch with no winter rule is left to the sweeping cadence', () => {
  expect(winterPlan(spot(), {}, T_LEAD)).toBe(null);
  expect(winterPlan({ ...BOS_DAY }, {}, Date.parse('2026-11-03T13:35:00Z'))).toBe(null);
});

test('winter: the "send me a test" render and the planned timeline use the parking words', () => {
  expect(renderOne(MAD(), 'tonight')).toMatchObject({ title: 'Move to the odd side tonight' });
  expect(plannedTimeline(MAD())[0]).toMatchObject({ key: 'tonight', title: 'Move to the odd side tonight' });
});

// ---- Milwaukee: the side named by the evening's date, all year, and a winter ban on both sides of bus routes ----
const MKE_ALT = { dates: ['2026-12-02', '2026-12-04'], fromhour: '2', tohour: '6', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 4 };
const MKE_BAN = { ...MKE_ALT, dates: ['2026-12-01', '2026-12-02', '2026-12-03'], flags: 12 };
const MKE = (rules, over = {}) => ({ corridor: 'S Clement Ave', blockside: 'West', city: 'milwaukee', cnn: '16956', sideKey: 'West', leadMinutes: 30, level: 'normal', voice: 'cheeky',
  rule: rules[0], rules, nextSweepISO: '2026-12-02T08:00:00.000Z', ...over });   // Wed Dec 2, 2 AM in Milwaukee

test('Milwaukee: the night of Dec 1 (odd) into Dec 2 parks on the odd side, by the evening\'s date', () => {
  const t = at('2026-12-02T03:30:00Z');   // 9:30 PM Dec 1
  const p = dueAlert(MKE([MKE_ALT]), {}, t);
  expect(p).toMatchObject({ key: 'tonight', title: 'Move to the odd side tonight', body: 'S Clement Ave, even side: no parking 2 to 6 AM.' });
});

test('Milwaukee: a night both sides close says to leave the street', () => {
  const t = at('2026-12-02T03:30:00Z');
  const p = dueAlert(MKE([MKE_BAN, MKE_ALT]), {}, t);
  expect(p).toMatchObject({ key: 'tonight', title: 'Move off S Clement Ave tonight', body: 'No parking on either side, 2 to 6 AM. Park on a side street.' });
  for (const s of [p.title, p.body]) expect(s).not.toMatch(/[—–]| - |swept|sweep/i);
});

// ---- Rochester, MN (public 2026-12-14): City Code Sec. 11-6-49, 2 AM to 3 PM from November 1 to April 1, by the date's
// parity, holidays too (flags 5 as stored); the switch is on all season (data/rochester-mn/winter.json) ----
const roDays = (odd) => { const o = []; for (let t = Date.parse('2026-11-01T12:00Z'); t <= Date.parse('2027-04-01T12:00Z'); t += 864e5) { const iso = new Date(t).toISOString().slice(0, 10); if (+iso.slice(8, 10) % 2 === (odd ? 1 : 0)) o.push(iso); } return o; };
// 6th Ave SW: the east side has the even numbers and closes on odd dates, the west side the odd numbers and closes on even dates
const RO_RULE = (east) => ({ dates: roDays(east), fromhour: '2', tohour: '15', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 5 });
const RO = (east, iso, over = {}) => ({ corridor: '6th Ave SW', blockside: east ? 'East' : 'West', city: 'rochester-mn', cnn: '30552808', sideKey: east ? 'L' : 'R',
  leadMinutes: 30, level: 'normal', voice: 'cheeky', rule: RO_RULE(east), rules: [RO_RULE(east)], nextSweepISO: iso, ...over });

test('Rochester: one push around 9 PM before a date the side closes, in parking words, at every level and voice', () => {
  const nine = at('2026-12-15T03:30:00Z');   // 9:30 PM Mon Dec 14; Tue Dec 15 is odd, so the even side closes 2 AM to 3 PM
  const TUE = '2026-12-15T08:00:00.000Z';
  expect(winterPlan(RO(true, TUE), {}, nine)).toBe(null);   // on since Nov 1: no "starts tonight" push now
  for (const voice of ['cheeky', 'drill', 'deadpan']) for (const level of ['light', 'normal', 'intense']) {
    const p = dueAlert(RO(true, TUE, { voice, level }), {}, nine);
    expect(p).toMatchObject({ key: 'tonight', title: 'Move to the odd side tonight', body: '6th Ave SW, even side: no parking 2 AM to 3 PM.', urgent: true });
    for (const s of [p.title, p.body]) expect(s).not.toMatch(/[—–~]| - |swept|sweep/i);
  }
  expect(dueAlert(RO(true, TUE), {}, at('2026-12-15T06:30:00Z'))).toMatchObject({ title: 'Move to the odd side by 2 AM' });   // 12:30 AM
  expect(dueAlert(RO(false, '2026-12-16T08:00:00.000Z'), {}, at('2026-12-16T03:30:00Z')))
    .toMatchObject({ title: 'Move to the even side tonight', body: '6th Ave SW, odd side: no parking 2 AM to 3 PM.' });
  // Dec 31 and Jan 1 are both odd: the even side closes both mornings, and the second gets its push too
  expect(dueAlert(RO(true, '2027-01-01T08:00:00.000Z'), {}, at('2027-01-01T03:30:00Z'))).toMatchObject({ title: 'Move to the odd side tonight' });
  // the test push and the planned timeline say the same
  expect(touchpointsFor('intense', TUE, RO(true, TUE))).toEqual(['tonight']);
  expect(renderOne(RO(true, TUE), 'tonight')).toMatchObject({ title: 'Move to the odd side tonight' });
  expect(plannedTimeline(RO(true, TUE))).toMatchObject([{ key: 'tonight', fireAtISO: '2026-12-15T03:00:00.000Z', title: 'Move to the odd side tonight' }]);
});

// ---- Duluth (public 2026-12-14; owner pick "Weekly view"): City Code Sec. 33-97.8, the City's calendar names each week ODD or
// EVEN; a side closes from 8 PM on each Sunday of its list until 4 PM a week later (city.json winter.weekly). One push a week,
// Sunday from 3 PM, for a watched side that closes that evening; nothing on the other days, nothing while it stays closed. The
// switch is on all year (data/duluth/winter.json) ----
const DU_W = () => CITIES.duluth.place.weekly;
// E 5th St, N 16th to N 17th Ave E: the northwest side has the odd numbers, so its rule names the EVEN weeks (it closes then);
// a watch carries the dates from the day it was saved (Mon Dec 14), flags 5 as stored
const DU_RULE = (odd) => ({ dates: DU_W()[odd ? 'even' : 'odd'].filter((d) => d >= '2026-12-14'), fromhour: '20', tohour: '24', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 5 });
const DU = (odd, over = {}) => ({ corridor: 'E 5th St', blockside: odd ? 'Northwest' : 'Southeast', city: 'duluth', cnn: '163212434', sideKey: odd ? 'Northwest' : 'Southeast',
  leadMinutes: 30, level: 'normal', voice: 'cheeky', rule: DU_RULE(odd), rules: [DU_RULE(odd)], nextSweepISO: dulWall(odd ? '2026-12-27T20:00' : '2026-12-20T20:00'), ...over });
// every 15 minutes from `from` to `to` (Duluth's wall clock), as the sender's ticks: the pushes a watch gets, each sent once
function duPushes(spot, from, to) {
  const out = [], notified = {};
  for (let t = Date.parse(dulWall(from)); t <= Date.parse(dulWall(to)); t += 15 * 60000) {
    const plan = winterPlan(spot, notified, t);
    expect(plan, new Date(t).toISOString()).not.toBe(null);   // never left to the sweeping cadence (its nightly pushes)
    if (plan.due) { out.push({ at: new Date(t).toISOString(), ...plan.due }); notified[plan.due.key] = plan.due.mark; }
  }
  return out;
}

test('Duluth: one push a week, Sunday from 3 PM, for the side that closes at 8 PM; none on the other days nor while it stays closed', () => {
  // three weeks, Mon Dec 14 to Sun Jan 3, every 15 minutes: the even side closes at 8 PM Sun Dec 20 and Sun Jan 3 (the ODD weeks),
  // the odd side at 8 PM Sun Dec 27; each closing gets its one push, at 3 PM that Sunday
  const even = duPushes(DU(false), '2026-12-14T00:00', '2027-01-03T23:45');
  expect(even[0]).toEqual({ at: dulWall('2026-12-20T15:00'), key: 'winter', tag: 'curb-winter', title: 'Switch to the odd side by 8 PM tonight',
    body: 'E 5th St, even side: no parking from 8 PM tonight to Sun Dec 27, 4 PM.', expiresAt: Date.parse(dulWall('2026-12-20T20:00')), urgent: true, mark: dulWall('2026-12-20T20:00') });
  expect(even.map((p) => [p.at, p.body])).toEqual([[dulWall('2026-12-20T15:00'), 'E 5th St, even side: no parking from 8 PM tonight to Sun Dec 27, 4 PM.'],
    [dulWall('2027-01-03T15:00'), 'E 5th St, even side: no parking from 8 PM tonight to Sun Jan 10, 4 PM.']]);
  const odd = duPushes(DU(true), '2026-12-14T00:00', '2027-01-03T23:45');
  expect(odd.map((p) => [p.at, p.title, p.body])).toEqual([[dulWall('2026-12-27T15:00'), 'Switch to the even side by 8 PM tonight', 'E 5th St, odd side: no parking from 8 PM tonight to Sun Jan 3, 4 PM.']]);
  // the same words at every level and voice, never a sweep's nor a dash
  for (const voice of ['cheeky', 'drill', 'deadpan']) for (const level of ['light', 'normal', 'intense']) {
    const p = winterPlan(DU(false, { voice, level }), {}, Date.parse(dulWall('2026-12-20T15:00'))).due;
    expect(p).toMatchObject({ title: 'Switch to the odd side by 8 PM tonight', body: 'E 5th St, even side: no parking from 8 PM tonight to Sun Dec 27, 4 PM.' });
    for (const s of [p.title, p.body]) expect(s).not.toMatch(/[—–~]| - |swept|sweep/i);
  }
});

test('Duluth: the Sunday push\'s edges: not before 3 PM, not in the last 5 minutes, once, nothing while paused or past the calendar', () => {
  const t = (h) => Date.parse(dulWall(`2026-12-20T${h}`));
  expect(winterPlan(DU(false), {}, t('14:59'))).toEqual({ due: null });
  expect(winterPlan(DU(false), {}, t('19:54')).due).toMatchObject({ key: 'winter' });          // late: still before the switch
  expect(winterPlan(DU(false), {}, t('19:56'))).toEqual({ due: null });                       // under 5 minutes left
  expect(winterPlan(DU(false), { winter: dulWall('2026-12-20T20:00') }, t('16:00'))).toEqual({ due: null });   // sent already
  expect(winterPlan(DU(true), {}, t('15:00'))).toEqual({ due: null });                        // the odd side opens that afternoon
  const place = CITIES.duluth.place, was = place.getWinter();
  try {
    place.setWinter({ state: 'paused' });
    expect(winterPlan(DU(false), {}, t('15:00'))).toEqual({ due: null });
  } finally { place.setWinter(was); }
  // a Sunday the calendar doesn't name (Nov 7, 2027, past its last week): nothing, whatever the watch's dates say
  const past = { ...DU_RULE(false), dates: ['2027-11-07'] };
  expect(winterPlan(DU(false, { rule: past, rules: [past], nextSweepISO: dulWall('2027-11-07T20:00') }), {}, Date.parse(dulWall('2027-11-07T15:30')))).toEqual({ due: null });
});

test('Duluth: the Sundays the clocks change, the push comes at 3 PM on the wall clock', () => {
  // Sun Mar 14, 2027 (clocks forward at 2 AM): the ODD week begins at 8 PM CDT, so the even side closes
  const spot = DU(false, { nextSweepISO: dulWall('2027-03-14T20:00') });
  expect(duPushes(spot, '2027-03-13T12:00', '2027-03-15T12:00').map((p) => [p.at, p.title, p.expiresAt]))
    .toEqual([[dulWall('2027-03-14T15:00'), 'Switch to the odd side by 8 PM tonight', Date.parse(dulWall('2027-03-14T20:00'))]]);
  // Sun Nov 7, 2027 (back at 2 AM) is past this calendar: with next year's switch typed in, 3 PM CST
  const real = CITIES.duluth.place, D = globalThis.CITY_CONFIGS.duluth;
  try {
    CITIES.duluth.place = globalThis.makeCity({ ...D, winter: { ...D.winter, weekly: { ...D.winter.weekly, odd: [...D.winter.weekly.odd, '2027-11-07'] } } });
    CITIES.duluth.place.setWinter(real.getWinter());
    const rule = { ...DU_RULE(false), dates: ['2027-11-07'] }, nov = DU(false, { rule, rules: [rule], nextSweepISO: dulWall('2027-11-07T20:00') });
    expect(duPushes(nov, '2027-11-06T12:00', '2027-11-08T12:00').map((p) => [p.at, p.body, p.expiresAt]))
      .toEqual([[dulWall('2027-11-07T15:00'), 'E 5th St, even side: no parking from 8 PM tonight to Sun Nov 14, 4 PM.', Date.parse(dulWall('2027-11-07T20:00'))]]);
  } finally { CITIES.duluth.place = real; }
});

test('Duluth: the test push, the planned timeline and the touchpoints are the Sunday push', () => {
  expect(touchpointsFor('intense', DU(false).nextSweepISO, DU(false))).toEqual(['winter']);
  expect(renderOne(DU(false), 'lead')).toMatchObject({ key: 'winter', title: 'Switch to the odd side by 8 PM tonight', urgent: true, at: dulWall('2026-12-20T15:00') });
  expect(plannedTimeline(DU(true))).toEqual([{ key: 'winter', tag: 'curb-winter', fireAtISO: dulWall('2026-12-27T15:00'),
    title: 'Switch to the even side by 8 PM tonight', body: 'E 5th St, odd side: no parking from 8 PM tonight to Sun Jan 3, 4 PM.' }]);
});

// ---- Syracuse (2026-12-14; owner pick "the daily view"): City Code Sec. 15-318(a)(2), 24 hour periods from 6 PM, the side the
// date's parity names (city.json winter.daily). One push at 5 PM the day a watched side closes at 6 PM; none the 1st after the
// 31st (both odd), when the side is closed already. The switch is on all year (data/syracuse/winter.json) ----
const SY_W = () => CITIES.syracuse.place.weekly;
// Lancaster Ave, Euclid Ave to Stratford St: the east side has the odd numbers, so its rule names the dates whose period allows
// the even side (it closes then); a watch carries the dates from the day it was saved, 96 at most, flags 5 as stored
const SY_RULE = (odd, from = '2026-12-14') => ({ dates: SY_W().switches.filter((x) => x.park === (odd ? 'even' : 'odd') && x.iso >= from).map((x) => x.iso).slice(0, 96),
  fromhour: '18', tohour: '24', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 5 });
const SY = (odd, over = {}) => ({ corridor: 'Lancaster Ave', blockside: odd ? 'East' : 'West', city: 'syracuse', cnn: '46573478', sideKey: odd ? 'East' : 'West',
  leadMinutes: 30, level: 'normal', voice: 'cheeky', rule: SY_RULE(odd), rules: [SY_RULE(odd)], nextSweepISO: syrWall(odd ? '2026-12-14T18:00' : '2026-12-15T18:00'), ...over });
function syrWall(local) {
  const guess = Date.parse(local + ':00Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  return new Date(guess - (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - guess)).toISOString();
}
function syPushes(spot, from, to) {
  const out = [], notified = {};
  for (let t = Date.parse(syrWall(from)); t <= Date.parse(syrWall(to)); t += 15 * 60000) {
    const plan = winterPlan(spot, notified, t);
    expect(plan, new Date(t).toISOString()).not.toBe(null);
    if (plan.due) { out.push({ at: new Date(t).toISOString(), ...plan.due }); notified[plan.due.key] = plan.due.mark; }
  }
  return out;
}

test('Syracuse: one push at 5 PM the day the watched side closes at 6 PM, in the approved words; none the 1st after the 31st', () => {
  // three weeks, Mon Dec 14 to Sun Jan 3, every 15 minutes: the odd side closes at 6 PM on the even dates, the even side on the
  // odd ones, and from 6 PM Dec 31 to 6 PM Sat Jan 2 (the 31st and the 1st, both odd): one push, on the 31st
  const odd = syPushes(SY(true), '2026-12-14T00:00', '2027-01-03T23:45');
  expect(odd[0]).toEqual({ at: syrWall('2026-12-14T17:00'), key: 'winter', tag: 'curb-winter', title: 'Switch to the even side by 6 PM',
    body: 'Lancaster Ave, odd side: no parking from 6 PM today to 6 PM tomorrow.', expiresAt: Date.parse(syrWall('2026-12-14T18:00')), urgent: true, mark: syrWall('2026-12-14T18:00') });
  expect(odd.map((p) => p.at)).toEqual(['12-14', '12-16', '12-18', '12-20', '12-22', '12-24', '12-26', '12-28', '12-30'].map((d) => syrWall(`2026-${d}T17:00`)).concat(syrWall('2027-01-02T17:00')));
  expect(new Set(odd.map((p) => p.title + ' / ' + p.body))).toEqual(new Set(['Switch to the even side by 6 PM / Lancaster Ave, odd side: no parking from 6 PM today to 6 PM tomorrow.']));
  const even = syPushes(SY(false), '2026-12-14T00:00', '2027-01-03T23:45');
  expect(even.map((p) => p.at)).toEqual(['12-15', '12-17', '12-19', '12-21', '12-23', '12-25', '12-27', '12-29', '12-31'].map((d) => syrWall(`2026-${d}T17:00`)).concat(syrWall('2027-01-03T17:00')));
  expect(even[8]).toMatchObject({ title: 'Switch to the odd side by 6 PM', body: 'Lancaster Ave, even side: no parking from 6 PM today to Sat Jan 2, 6 PM.' });
  expect(even[9]).toMatchObject({ title: 'Switch to the odd side by 6 PM', body: 'Lancaster Ave, even side: no parking from 6 PM today to 6 PM tomorrow.' });
  // the same words at every level and voice, never a sweep's nor a dash
  for (const voice of ['cheeky', 'drill', 'deadpan']) for (const level of ['light', 'normal', 'intense']) {
    const p = winterPlan(SY(true, { voice, level }), {}, Date.parse(syrWall('2026-12-16T17:00'))).due;
    expect(p).toMatchObject({ title: 'Switch to the even side by 6 PM', body: 'Lancaster Ave, odd side: no parking from 6 PM today to 6 PM tomorrow.' });
    for (const x of [p.title, p.body]) expect(x).not.toMatch(/[—–~]| - |swept|sweep/i);
  }
});

test('Syracuse: the 5 PM push\'s edges: not before, not in the last 5 minutes, once, not for a side closed already, a season, paused', () => {
  const t = (h) => Date.parse(syrWall(`2026-12-16T${h}`));
  expect(winterPlan(SY(true), {}, t('16:59'))).toEqual({ due: null });
  expect(winterPlan(SY(true), {}, t('17:54')).due).toMatchObject({ key: 'winter' });
  expect(winterPlan(SY(true), {}, t('17:56'))).toEqual({ due: null });                        // under 5 minutes left
  expect(winterPlan(SY(true), { winter: syrWall('2026-12-16T18:00') }, t('17:10'))).toEqual({ due: null });   // sent already
  expect(winterPlan(SY(false), {}, t('17:00'))).toEqual({ due: null });                       // the even side opens at 6 PM
  // a watch saved on the 1st (its dates from that day on): the even side has been closed since 6 PM on the 31st, no push
  const jan = SY_RULE(false, '2027-01-01');
  expect(winterPlan(SY(false, { rule: jan, rules: [jan] }), {}, Date.parse(syrWall('2027-01-01T17:00')))).toEqual({ due: null });
  expect(winterPlan(SY(false, { rule: jan, rules: [jan] }), {}, Date.parse(syrWall('2027-01-03T17:00'))).due).toMatchObject({ key: 'winter' });
  // a side whose sign gives dates (E Division St, November 1 to April 1): its last closing in March, none after
  const winterEven = CITIES.syracuse.place.weekly.switches.filter((x) => x.park === 'even' && (x.iso.slice(5) >= '10-31' || x.iso.slice(5) <= '04-01')).map((x) => x.iso);
  const sea = { ...SY_RULE(true, '2027-03-27'), dates: winterEven.filter((d) => d >= '2027-03-27').slice(0, 96) };
  const seaSpot = SY(true, { corridor: 'E Division St', rule: sea, rules: [sea], nextSweepISO: syrWall('2027-03-28T18:00') });
  expect(syPushes(seaSpot, '2027-03-27T00:00', '2027-04-06T23:45').map((p) => p.at)).toEqual([syrWall('2027-03-28T17:00'), syrWall('2027-03-30T17:00')]);
  const place = CITIES.syracuse.place, was = place.getWinter();
  try {
    place.setWinter({ state: 'paused' });
    expect(winterPlan(SY(true), {}, t('17:00'))).toEqual({ due: null });
  } finally { place.setWinter(was); }
});

test('Syracuse: the days the clocks change, the push comes at 5 PM on the wall clock', () => {
  // Sun Mar 14, 2027 (clocks forward at 2 AM): an even date, the odd side closes at 6 PM EDT; Sun Nov 7, 2027 (back at 2 AM): odd
  expect(syPushes(SY(true, { rule: SY_RULE(true, '2027-03-13'), rules: [SY_RULE(true, '2027-03-13')] }), '2027-03-13T12:00', '2027-03-15T12:00').map((p) => [p.at, p.expiresAt]))
    .toEqual([[syrWall('2027-03-14T17:00'), Date.parse(syrWall('2027-03-14T18:00'))]]);
  expect(syrWall('2027-03-14T17:00')).toBe('2027-03-14T21:00:00.000Z');
  const nov = SY_RULE(false, '2027-11-06');
  expect(syPushes(SY(false, { rule: nov, rules: [nov] }), '2027-11-06T12:00', '2027-11-08T12:00').map((p) => [p.at, p.body]))
    .toEqual([[syrWall('2027-11-07T17:00'), 'Lancaster Ave, even side: no parking from 6 PM today to 6 PM tomorrow.']]);
  expect(syrWall('2027-11-07T17:00')).toBe('2027-11-07T22:00:00.000Z');
});

test('Syracuse: the test push, the planned timeline and the touchpoints are the 5 PM push', () => {
  expect(touchpointsFor('intense', SY(false).nextSweepISO, SY(false))).toEqual(['winter']);
  expect(renderOne(SY(true), 'lead')).toMatchObject({ key: 'winter', title: 'Switch to the even side by 6 PM', urgent: true, at: syrWall('2026-12-14T17:00') });
  expect(plannedTimeline(SY(false, { nextSweepISO: syrWall('2026-12-31T18:00') }))).toEqual([{ key: 'winter', tag: 'curb-winter', fireAtISO: syrWall('2026-12-31T17:00'),
    title: 'Switch to the odd side by 6 PM', body: 'Lancaster Ave, even side: no parking from 6 PM today to Sat Jan 2, 6 PM.' }]);
  // stored the 1st (the closing that carries on the 31st's): the push planned is the next one, the 3rd
  expect(plannedTimeline(SY(false, { nextSweepISO: syrWall('2027-01-01T18:00') }))).toMatchObject([{ fireAtISO: syrWall('2027-01-03T17:00') }]);
});

// ---- Toronto: a snow route is a declared rule (city.json winter.declared): one push when the City declares a Major
// Snowstorm Condition, none while it lasts or while none is; the North York ban is a no parking rule (flag 32) ----
const torDays = (from, n) => { const o = []; for (let t = Date.parse(from + 'T12:00Z'), i = 0; i < n; i++, t += 864e5) o.push(new Date(t).toISOString().slice(0, 10)); return o; };
const T_S1 = { dates: torDays('2026-11-01', 91), fromhour: '0', tohour: '24', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 13 };
const T_S2 = { ...T_S1, dates: torDays('2027-01-31', 90) };
const T_NIGHT = (d) => ({ weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d], fromhour: '2', tohour: '6', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', months: [1, 2, 3, 12], flags: 33 });
const TOR_SNOW = (over = {}) => ({ corridor: 'Queen St W', blockside: 'South', city: 'toronto', cnn: '10784605', sideKey: 'L', leadMinutes: 30, level: 'normal', voice: 'drill',
  rule: T_S1, rules: [T_S1, T_S2], nextSweepISO: '2027-01-26T05:00:00.000Z', ...over });   // Tue Jan 26 2027, midnight in Toronto
const TOR_NY = (over = {}) => ({ corridor: 'Kenneth Ave', blockside: 'West', city: 'toronto', cnn: '437100', sideKey: 'L', leadMinutes: 30, level: 'intense', voice: 'cheeky',
  rule: T_NIGHT(3), rules: [0, 1, 2, 3, 4, 5, 6].map(T_NIGHT), nextSweepISO: '2026-12-02T07:00:00.000Z', ...over });   // Wed Dec 2, 2 AM in Toronto
const TOR_ON = { state: 'on', from: '2027-01-26', at: '2027-01-26T15:00:00Z', reason: 'Toronto declared a Major Snowstorm Condition.' };
const withToronto = (st, t, fn) => {
  const place = CITIES.toronto.place;
  place.setWinter(st); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(t);
  try { fn(); } finally { place.setWinter({ state: 'waiting' }); vi.useRealTimers(); }
};

test('Toronto: a snow route sends nothing while no snowstorm is declared, though its stored day comes up', () => {
  const t = at('2027-01-26T02:30:00Z');   // 9:30 PM Jan 25
  withToronto({ state: 'waiting' }, t, () => expect(winterPlan(TOR_SNOW(), {}, t)).toEqual({ due: null }));
  withToronto({ state: 'paused' }, t, () => expect(winterPlan(TOR_SNOW(), {}, t)).toEqual({ due: null }));
});

test('Toronto: one push when the City declares it (what happened, move off this snow route, towing), then none while it lasts', () => {
  const t = at('2027-01-26T15:10:00Z');   // 10:10 AM, ten minutes after the switch
  withToronto(TOR_ON, t, () => {
    const p = winterPlan(TOR_SNOW(), {}, t).due;
    expect(p).toMatchObject({ key: 'winter', tag: 'curb-winter', urgent: true, mark: '2027-01-26', title: 'Move your car off Queen St W',
      body: 'Toronto declared a Major Snowstorm Condition. Queen St W is a snow route: no parking until the City ends it. Parked cars get towed.' });
    expect(p.expiresAt).toBe(at('2027-01-27T15:00:00Z'));   // a day after the switch
    for (const s of [p.title, p.body]) expect(s).not.toMatch(/[—–~]| - |swept|sweep/i);
    expect(winterPlan(TOR_SNOW(), { winter: '2027-01-26' }, t)).toEqual({ due: null });   // once
  });
  // the evening after: no "move it tonight" for the next day of the declaration
  const eve = at('2027-01-27T02:30:00Z');
  withToronto(TOR_ON, eve, () => expect(winterPlan(TOR_SNOW({ nextSweepISO: '2027-01-27T05:00:00.000Z' }), { winter: '2027-01-26' }, eve)).toEqual({ due: null }));
  // switched on at 11:50 PM: a day to reach every watch, not ten minutes
  const late = at('2027-01-27T12:00:00Z');
  withToronto({ ...TOR_ON, at: '2027-01-27T04:50:00Z' }, late, () => expect(winterPlan(TOR_SNOW(), {}, late).due).toMatchObject({ key: 'winter' }));
  // a switch with no reason: the City's name says it
  withToronto({ state: 'on', from: '2027-01-26', at: '2027-01-26T15:00:00Z' }, t, () => expect(winterPlan(TOR_SNOW(), {}, t).due.body).toMatch(/^Toronto declared a Major Snowstorm Condition\. /));
  // another declaration, another day: again
  const feb = at('2027-02-10T15:10:00Z');
  withToronto({ state: 'on', from: '2027-02-10', at: '2027-02-10T15:00:00Z' }, feb, () =>
    expect(winterPlan(TOR_SNOW({ nextSweepISO: '2027-02-10T05:00:00.000Z' }), { winter: '2027-01-26' }, feb).due).toMatchObject({ key: 'winter', mark: '2027-02-10' }));
  // its test push is that push
  expect(renderOne(TOR_SNOW(), 'tonight')).toMatchObject({ key: 'winter', title: 'Move your car off Queen St W' });
});

test('Toronto: the North York ban gets the one night push of a 2 AM rule, in no parking words, at every level and voice', () => {
  const nine = at('2026-12-02T02:30:00Z');   // 9:30 PM Dec 1
  withToronto({ state: 'waiting' }, nine, () => {
    expect(winterPlan(TOR_NY(), {}, nine)).toBe(null);
    for (const voice of ['cheeky', 'drill', 'deadpan']) for (const level of ['light', 'normal', 'intense']) {
      const p = dueAlert(TOR_NY({ voice, level }), {}, nine);
      expect(p).toMatchObject({ key: 'tonight', title: 'Move your car tonight', body: 'Kenneth Ave (West): no parking 2 to 6 AM.', urgent: true });
      for (const s of [p.title, p.body]) expect(s).not.toMatch(/[—–~]| - |swept|sweep/i);
    }
  });
  const late = at('2026-12-02T05:30:00Z');   // 12:30 AM: worded for that morning
  withToronto({ state: 'waiting' }, late, () => expect(dueAlert(TOR_NY(), {}, late)).toMatchObject({ key: 'tonight', title: 'Move your car by 2 AM' }));
  expect(touchpointsFor('intense', TOR_NY().nextSweepISO, TOR_NY())).toEqual(['tonight']);
  expect(plannedTimeline(TOR_NY())[0]).toMatchObject({ key: 'tonight', title: 'Move your car tonight' });
  expect(renderOne(TOR_NY(), 'tonight')).toMatchObject({ title: 'Move your car tonight' });
  // a side with both rules, before any declaration: its ban night is the push
  withToronto({ state: 'waiting' }, nine, () => {
    const both = TOR_NY({ rules: [T_S1, T_S2, ...TOR_NY().rules] });
    expect(winterPlan(both, {}, nine)).toBe(null);
    expect(dueAlert(both, {}, nine)).toMatchObject({ title: 'Move your car tonight' });
  });
});

// The night the clocks skip 2 AM (Sun Mar 14, 2027), a 2 AM window opens at 3 AM (lib/sweep-core.js wallToInstant) and its push
// keeps the rule's words; until 2026-12-14 both read as a sweep, "6th Ave SW (West) gets swept at 3 AM"
test('the spring-forward night: a 2 AM window opens at 3 AM and keeps its words (Rochester, the North York ban), or its quiet (Winnipeg)', () => {
  const ro = CITIES['rochester-mn'].core.nextSweep(RO_RULE(false), new Date('2027-03-13T22:00:00Z'));   // after 4 PM Sat Mar 13
  expect(ro.start.toISOString()).toBe('2027-03-14T08:00:00.000Z');   // 3 AM CDT
  expect(dueAlert(RO(false, ro.start.toISOString()), {}, at('2027-03-14T03:30:00Z')))   // 9:30 PM Sat, CST
    .toMatchObject({ key: 'tonight', title: 'Move to the even side tonight', body: '6th Ave SW, odd side: no parking 2 AM to 3 PM.' });
  const ny = CITIES.toronto.core.nextSweep(T_NIGHT(0), new Date('2027-03-13T22:00:00Z'));
  expect(ny.start.toISOString()).toBe('2027-03-14T07:00:00.000Z');   // 3 AM EDT
  const nine = at('2027-03-14T02:30:00Z');   // 9:30 PM Sat, EST
  withToronto({ state: 'waiting' }, nine, () => expect(dueAlert(TOR_NY({ rule: T_NIGHT(0), nextSweepISO: ny.start.toISOString() }), {}, nine))
    .toMatchObject({ key: 'tonight', title: 'Move your car tonight', body: 'Kenneth Ave (West): no parking 2 to 6 AM.' }));
  // a Winnipeg winter route ban declared over that night: its one push was the declaration's, so nothing more (it sent "gets
  // swept at 3 AM"). Milwaukee has no window that night: its Sunday mornings are free.
  const wpg = CITIES.winnipeg.place;
  const W_RULE = { dates: torDays('2027-03-10', 10), fromhour: '2', tohour: '7', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 13 };
  wpg.setWinter({ state: 'on', from: '2027-03-13', at: '2027-03-13T15:00:00Z' });
  try {
    const w = CITIES.winnipeg.core.nextSweep(W_RULE, new Date('2027-03-13T22:00:00Z'));
    // Manitoba springs forward only on time zone data before 2026e; from 2026e it keeps UTC-5 all year, so 2 AM exists that night
    const wpgOffset = (iso) => {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Winnipeg', hourCycle: 'h23', year: 'numeric', month: '2-digit',
        day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
      return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Date.parse(iso);
    };
    const springs = wpgOffset('2027-01-15T12:00:00Z') !== wpgOffset('2027-07-15T12:00:00Z');
    expect(w.start.toISOString()).toBe(springs ? '2027-03-14T08:00:00.000Z' : '2027-03-14T07:00:00.000Z');   // 3 AM CDT, or 2 AM at UTC-5
    const spot = { corridor: 'Portage Ave', blockside: 'North', city: 'winnipeg', cnn: '1', sideKey: 'L', leadMinutes: 30, level: 'normal', voice: 'cheeky',
      rule: W_RULE, rules: [W_RULE], nextSweepISO: w.start.toISOString() };
    expect(winterPlan(spot, { winter: '2027-03-13' }, at('2027-03-14T03:30:00Z'))).toEqual({ due: null });
  } finally { wpg.setWinter({ state: 'waiting' }); }
});

// Calgary's wall clock as an instant, from this runtime's own time zone data: Alberta kept UTC-6 all year from 2026-11-01
// (tzdata 2026c), so a hard-coded UTC instant reads an hour apart on older and newer Node. Not for a clock-change hour.
function calWall(local) {
  const guess = Date.parse(local + ':00Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Edmonton', hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  return new Date(guess - (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - guess)).toISOString();
}
// Duluth's wall clock the same way (Central time). Not for the hour the clocks change.
function dulWall(local) {
  const guess = Date.parse(local + ':00Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  return new Date(guess - (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - guess)).toISOString();
}
// ---- Calgary: a declared rule with hours of its own. Downtown and business area snow routes close 9 PM to 6 AM during a ban
// ([-1, 21, 6, ...]: the night of each listed date), the other snow routes all day, as Toronto's ----
const C_NIGHT = { dates: torDays('2026-12-21', 81), fromhour: '21', tohour: '6', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 15 };
const C_DAY = { ...C_NIGHT, fromhour: '0', tohour: '24' };
const CAL = (rule, over = {}) => ({ corridor: '17 Ave SW', blockside: 'North', city: 'calgary', cnn: '1', sideKey: 'L', leadMinutes: 30, level: 'normal', voice: 'drill',
  rule, rules: [rule], nextSweepISO: rule === C_NIGHT ? calWall('2027-01-26T21:00') : calWall('2027-01-26T00:00'), ...over });   // Tue Jan 26 2027, 9 PM / midnight in Calgary
const CAL_ON = { state: 'on', from: '2027-01-26', at: calWall('2027-01-26T10:00'), reason: 'Calgary declared a snow route parking ban.' };
const withCalgary = (st, t, fn) => {
  const place = CITIES.calgary.place;
  place.setWinter(st); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(t);
  try { fn(); } finally { place.setWinter({ state: 'waiting' }); vi.useRealTimers(); }
};

test('Calgary: a night route\'s stored 9 PM is its ban night, so nothing is sent while no ban is declared', () => {
  const t = at(calWall('2027-01-26T20:30'));   // 8:30 PM Jan 26, half an hour before its night
  withCalgary({ state: 'waiting' }, t, () => {
    expect(winterPlan(CAL(C_NIGHT), {}, t)).toEqual({ due: null });
    expect(winterPlan(CAL(C_DAY), {}, t)).toEqual({ due: null });
  });
});

test('Calgary: one push when a ban is declared, with a night route\'s own hours, then none while it lasts', () => {
  const t = at(calWall('2027-01-26T10:10'));   // 10:10 AM, ten minutes after the switch
  withCalgary(CAL_ON, t, () => {
    const night = winterPlan(CAL(C_NIGHT), {}, t).due;
    expect(night).toMatchObject({ key: 'winter', tag: 'curb-winter', urgent: true, mark: '2027-01-26', title: 'Move your car off 17 Ave SW',
      body: 'Calgary declared a snow route parking ban. 17 Ave SW is a snow route: no parking 9 PM to 6 AM until the City ends it. Parked cars get towed.' });
    expect(winterPlan(CAL(C_DAY), {}, t).due.body)
      .toBe('Calgary declared a snow route parking ban. 17 Ave SW is a snow route: no parking until the City ends it. Parked cars get towed.');
    for (const s of [night.title, night.body]) expect(s).not.toMatch(/[—–~]| - |swept|sweep/i);
    expect(winterPlan(CAL(C_NIGHT), { winter: '2027-01-26' }, t)).toEqual({ due: null });   // once
  });
  // that evening, before its night: no sweeping cadence for the stored 9 PM
  const eve = at(calWall('2027-01-26T20:30'));
  withCalgary(CAL_ON, eve, () => expect(winterPlan(CAL(C_NIGHT), { winter: '2027-01-26' }, eve)).toEqual({ due: null }));
  // a switch with no reason: the City's ban by its name
  withCalgary({ ...CAL_ON, reason: undefined }, t, () => expect(winterPlan(CAL(C_NIGHT), {}, t).due.body).toMatch(/^Calgary declared a Snow Route Parking Ban\. 17 Ave SW is a snow route: no parking 9 PM to 6 AM /));
  // its test push is that push
  expect(renderOne(CAL(C_NIGHT), 'tonight')).toMatchObject({ key: 'winter', body: expect.stringContaining('no parking 9 PM to 6 AM until the City ends it') });
});

// ---- Edmonton (2026-12-08): a declared rule all day, in the City's own words: its streets are Phase 1 roads (city.json
// winter.route), never snow routes; Toronto, Calgary and Winnipeg keep "snow route" (the tests above) ----
test('Edmonton: the declared push names a Phase 1 road', () => {
  const EDM = { corridor: '109 St NW', blockside: 'East', city: 'edmonton', cnn: '1', sideKey: 'R', leadMinutes: 30, level: 'normal', voice: 'drill',
    rule: C_DAY, rules: [C_DAY], nextSweepISO: calWall('2027-01-26T00:00') };   // Edmonton and Calgary share a time zone
  const t = at(calWall('2027-01-26T10:10')), place = CITIES.edmonton.place;
  place.setWinter({ state: 'on', from: '2027-01-26', at: calWall('2027-01-26T10:00') }); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(t);
  try {
    const due = winterPlan(EDM, {}, t).due;
    expect(due).toMatchObject({ key: 'winter', title: 'Move your car off 109 St NW',
      body: 'Edmonton declared a Phase 1 Parking Ban. 109 St NW is a Phase 1 road: no parking until the City ends it. Parked cars get towed.' });
    expect(due.body).not.toMatch(/snow/i);
  } finally { place.setWinter({ state: 'waiting' }); vi.useRealTimers(); }
});

// ---- per night rules (2026-12-08, city.json winter.nightly): one push for each night the City calls on for the watched street,
// in the City's words with that night's hours and the street's zone, after the call and before the window; none for a night
// lifted, not declared or pending; de-duped per night ----
const days = (a, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(a + 'T12:00:00Z') + i * 864e5).toISOString().slice(0, 10));
const nightRule = (from, to, extra = {}) => ({ dates: days('2026-12-01', 40), fromhour: String(from), tohour: String(to), week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 13, ...extra });
const withNights = (id, st, t, fn) => {
  const place = CITIES[id].place;
  place.setWinter(st); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(t);
  try { fn(); } finally { place.setWinter({ nights: {} }); vi.useRealTimers(); }
};
const noDash = (p) => { for (const s of [p.title, p.body]) expect(s).not.toMatch(/[—–~]| - |swept|sweep/i); };

test('Sherbrooke: one push when the City keeps the ban for the night, none while pending or lifted, once a night', () => {
  const R = nightRule(0, 7), SH = (over = {}) => ({ corridor: 'rue King Ouest', blockside: 'North', city: 'sherbrooke', cnn: '1', sideKey: 'L', leadMinutes: 30,
    level: 'normal', voice: 'cheeky', rule: R, rules: [R], nextSweepISO: '2026-12-09T05:00:00.000Z', ...over });   // midnight Dec 9
  const two = at('2026-12-08T19:00:00Z'), four = at('2026-12-08T21:07:00Z');   // 2 PM, 4:07 PM
  // no word yet, or pending: the map shows the ban, the push waits for the City
  withNights('sherbrooke', { nights: {} }, two, () => expect(winterPlan(SH(), {}, two)).toEqual({ due: null }));
  withNights('sherbrooke', { nights: { '2026-12-09': { state: 'pending', at: '2026-12-08T14:00:00Z' } } }, two, () => expect(winterPlan(SH(), {}, two)).toEqual({ due: null }));
  withNights('sherbrooke', { nights: { '2026-12-09': { state: 'lifted', at: '2026-12-08T21:00:00Z' } } }, four, () => expect(winterPlan(SH(), {}, four)).toEqual({ due: null }));
  const ON = { nights: { '2026-12-09': { state: 'on', at: '2026-12-08T21:00:00Z' } } };
  withNights('sherbrooke', ON, four, () => {
    for (const voice of ['cheeky', 'drill', 'deadpan']) for (const level of ['light', 'normal', 'intense']) {
      const p = winterPlan(SH({ voice, level }), {}, four).due;
      expect(p).toMatchObject({ key: 'winter', tag: 'curb-winter', urgent: true, mark: '2026-12-09T05:00:00.000Z', title: 'Move your car by midnight tonight',
        body: 'The overnight street parking ban is maintained tonight. rue King Ouest: no parking midnight to 7 AM.' });
      expect(p.expiresAt).toBe(at('2026-12-09T12:00:00Z'));   // 7 AM: useless after
      expect(p.body.length).toBeLessThan(178);
      noDash(p);
    }
    expect(winterPlan(SH(), { winter: '2026-12-09T05:00:00.000Z' }, four)).toEqual({ due: null });   // once
  });
  // the next night, kept too: its own push, and the mark keeps both nights
  const next = { nights: { ...ON.nights, '2026-12-10': { state: 'on', at: '2026-12-09T21:00:00Z' } } }, t2 = at('2026-12-09T21:10:00Z');
  withNights('sherbrooke', next, t2, () => {
    const p = winterPlan(SH({ nextSweepISO: '2026-12-10T05:00:00.000Z' }), { winter: '2026-12-09T05:00:00.000Z' }, t2).due;
    expect(p).toMatchObject({ key: 'winter', mark: '2026-12-09T05:00:00.000Z,2026-12-10T05:00:00.000Z' });
  });
  // the sender down from 4 PM to 1 AM: still sent, "now", until half an hour before the end; never after
  withNights('sherbrooke', ON, at('2026-12-09T06:00:00Z'), () => expect(winterPlan(SH(), {}, at('2026-12-09T06:00:00Z')).due)
    .toMatchObject({ title: 'Move your car now', body: 'The overnight street parking ban is maintained tonight. rue King Ouest: no parking until 7 AM.' }));
  withNights('sherbrooke', ON, at('2026-12-09T11:45:00Z'), () => expect(winterPlan(SH(), {}, at('2026-12-09T11:45:00Z'))).toEqual({ due: null }));
  // paused by hand: nothing
  withNights('sherbrooke', { ...ON, state: 'paused' }, four, () => expect(winterPlan(SH(), {}, four)).toEqual({ due: null }));
  // the stored occurrence is never left to the sweeping cadence
  withNights('sherbrooke', { nights: {} }, at('2026-12-09T02:30:00Z'), () => expect(winterPlan(SH(), {}, at('2026-12-09T02:30:00Z'))).toEqual({ due: null }));
});

test('Trois-Rivières: one push when the City closes the street\'s zone, with the zone; none for another zone', () => {
  const A = nightRule(1, 7, { zone: 'A' }), B = nightRule(1, 7, { zone: 'B' }), AB = nightRule(1, 7, { zone: 'BA' });
  const TR = (r, over = {}) => ({ corridor: 'rue des Forges', blockside: 'North', city: 'trois-rivieres', cnn: '1', sideKey: 'L', leadMinutes: 30,
    level: 'normal', voice: 'drill', rule: r, rules: [r], nextSweepISO: '2026-12-09T06:00:00.000Z', ...over });   // 1 AM Dec 9
  const t = at('2026-12-08T22:10:00Z');   // 5:10 PM Dec 8
  const ON = { nights: { '2026-12-09': { state: 'on', zones: ['A', 'C'], words: '8 décembre : zones A et C', at: '2026-12-08T21:30:00Z' } } };
  withNights('trois-rivieres', ON, t, () => {
    const p = winterPlan(TR(A), {}, t).due;
    expect(p).toMatchObject({ key: 'winter', urgent: true, mark: '2026-12-09T06:00:00.000Z', title: 'Move your car by 1 AM tonight',
      body: 'Trois-Rivières closed zones A and C for the night. rue des Forges (zone A): no parking 1 to 7 AM.' });   // the City's French words stay on the page
    noDash(p);
    expect(winterPlan(TR(B), {}, t)).toEqual({ due: null });                                  // zone B is open
    expect(winterPlan(TR(AB), {}, t).due.body).toMatch(/\(zones B and A\): no parking 1 to 7 AM\.$/);   // on the zone line: closes with A
  });
  withNights('trois-rivieres', { nights: {} }, t, () => expect(winterPlan(TR(A), {}, t)).toEqual({ due: null }));   // none posted
  // its test push names its zone
  expect(renderOne(TR(A), 'tonight')).toMatchObject({ key: 'winter', title: 'Move your car by 1 AM tonight', body: expect.stringContaining('closed zone A for the night') });
});

test('Ottawa: one push per declared window, in the City\'s own words and that window\'s hours; two windows, two pushes in order', () => {
  const OV = nightRule(19, 7), DY = nightRule(10, 19), OT = (over = {}) => ({ corridor: 'Bank St', blockside: 'East', city: 'ottawa', cnn: '1', sideKey: 'L',
    leadMinutes: 30, level: 'normal', voice: 'cheeky', rule: OV, rules: [OV, DY], nextSweepISO: '2026-12-10T00:00:00.000Z', ...over });
  const words = 'A winter weather parking ban will be in effect tonight, December 9, from 7 pm to 7 am tomorrow morning.';
  const nine = at('2026-12-09T14:07:00Z');   // 9:07 AM Dec 9
  withNights('ottawa', { nights: {} }, nine, () => expect(winterPlan(OT(), {}, nine)).toEqual({ due: null }));   // none declared
  const both = { nights: { '2026-12-09': { state: 'on', windows: ['overnight'], words, at: '2026-12-09T14:00:00Z' }, '2026-12-10': { state: 'on', windows: ['daytime'], at: '2026-12-09T20:35:00Z' } } };
  const t = at('2026-12-09T20:40:00Z');   // 3:40 PM Dec 9: both called
  withNights('ottawa', both, t, () => {
    const first = winterPlan(OT(), {}, t).due;
    expect(first).toMatchObject({ key: 'winter', title: 'Move your car by 7 PM tonight', mark: '2026-12-10T00:00:00.000Z', body: `${words} Bank St: no parking 7 PM to 7 AM.` });
    expect(first.body.length).toBeLessThan(178);
    const second = winterPlan(OT(), { winter: first.mark }, t).due;
    expect(second).toMatchObject({ title: 'Move your car by 10 AM tomorrow', body: 'Ottawa declared a Winter Weather Parking Ban. Bank St: no parking 10 AM to 7 PM.',
      mark: '2026-12-10T00:00:00.000Z,2026-12-10T15:00:00.000Z' });
    expect(winterPlan(OT(), { winter: second.mark }, t)).toEqual({ due: null });
    noDash(first); noDash(second);
  });
  // only the overnight window declared: never a push for the daytime hours
  withNights('ottawa', { nights: { '2026-12-09': both.nights['2026-12-09'] } }, nine, () => {
    const p = winterPlan(OT({ rules: [DY], rule: DY }), {}, nine);
    expect(p).toEqual({ due: null });
  });
  expect(plannedTimeline(OT())).toEqual([]);   // nothing to plan: the City calls each night
});

// Toronto's two new kinds of rule are its own: no other city's data has a declared winter rule or a no parking rule (flag
// 32), so their alerts run exactly as before (the tests above for San Francisco, Boston, Madison and Milwaukee are unchanged).
// A declared rule's push (winterPlan's declared branch) was written for Toronto; a city that joins it is reviewed first and
// listed here (Calgary and Winnipeg, 2026-11-30: their own ban words through winter.name / ends / while; Edmonton, 2026-12-08:
// its streets' own name too, through winter.route; Ottawa, Sherbrooke and Trois-Rivières, 2026-12-08: per night, the tests above).
const DECLARED = ['toronto', 'calgary', 'winnipeg', 'edmonton', 'ottawa', 'sherbrooke', 'trois-rivieres',
  'minneapolis'];   // Minneapolis (2026-12-15): a declared sequence of days, its own branch (seqPlan), read below
// No parking rules (flag 32): Toronto's North York ban, and Chicago's winter overnight ban (2026-12-01, the test below)
const BANS = ['toronto', 'chicago', 'buenos-aires',   // Buenos Aires: the avenues' business day rule (flag 32), a local preview since 2026-12-13
  'austin',   // Austin (public 2026-12-14): permit, loading and no parking hours; eve, morning, lead and 9 PM pushes read, the test below
  'buffalo',   // Buffalo (2026-12-14): the winter night ban on bus routes, 1:30 to 7 AM on listed mornings; its 9 PM push read, the test below
  'barcelona',   // Barcelona (2026-12-15): residents-only hours, 8 AM to 8 PM every day; eve, morning and lead read in English and Spain's Spanish (notify-core-es-es.test.mjs)
  'camden',   // Camden (a preview, 2026-12-15): permit holders' (flag 256) and loading hours, in British English; read in lib/notify-core-gb.test.mjs
  // Amsterdam, Den Haag and Gent (public 2026-12-15): permit holders' (flag 256), loading and no parking hours; read in Dutch in
  // lib/notify-core-nl.test.mjs
  'amsterdam', 'den-haag', 'gent'];
// A weekly rule's push (winterPlan's weekly branch, owner pick 2026-12-14) was written for Duluth and read above, at every level and
// voice, on both sides and the Sundays the clocks change; a city that joins it is reviewed first and listed here (Syracuse,
// 2026-12-14: its daily kind, the 5 PM push read above)
const WEEKLY = ['duluth', 'syracuse',
  'buffalo'];   // Buffalo (2026-12-14): its half weeks, the Monday or Thursday 5 PM push read below
test('only the reviewed cities have a declared or weekly winter rule or no parking rules', async () => {
  const { readFileSync, readdirSync, existsSync } = await import('node:fs');
  for (const [id, c] of Object.entries(CITIES)) if (!DECLARED.includes(id)) expect(Boolean(c.place && c.place.winter && c.place.winter.declared), id).toBe(false);
  for (const [id, c] of Object.entries(CITIES)) expect(Boolean(c.place && c.place.weekly), id).toBe(WEEKLY.includes(id));
  const data = new URL('../data/', import.meta.url);
  for (const id of readdirSync(data)) {
    const f = new URL(`${id}/segments.json`, data);
    if (BANS.includes(id) || !existsSync(f)) continue;
    const seg = JSON.parse(readFileSync(f, 'utf8'));
    if (!Array.isArray(seg.b) || !seg.b.length || !Array.isArray(seg.b[0].d)) continue;   // Boston's own format
    expect(seg.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => r[5] & 32))), id).toBe(false);
  }
});

// Chicago's winter overnight ban (flags 35: holidays, towed, no parking): the night push says "no parking", never a sweep,
// from its weekly rules and from the April 1 morning listed as a date (2026-12-01)
test('Chicago: the winter ban gets the one night push of a 3 AM rule, in no parking words', () => {
  const ban = (d) => ({ weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d], fromhour: '3', tohour: '7', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', months: [1, 2, 3, 12], flags: 35 });
  const april = { dates: ['2027-04-01', '2028-04-01'], fromhour: '3', tohour: '7', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 35 };
  const CHI = (over = {}) => ({ corridor: 'N Clark St', blockside: 'West', city: 'chicago', cnn: '100027', sideKey: 'West', leadMinutes: 30, level: 'normal', voice: 'cheeky',
    rule: ban(3), rules: [...[0, 1, 2, 3, 4, 5, 6].map(ban), april], nextSweepISO: '2026-12-02T09:00:00.000Z', ...over });   // Wed Dec 2, 3 AM in Chicago
  const nine = at('2026-12-02T03:30:00Z');   // 9:30 PM Dec 1
  const p = dueAlert(CHI(), {}, nine);
  expect(p).toMatchObject({ key: 'tonight', title: 'Move your car tonight', body: 'N Clark St (West): no parking 3 to 7 AM.' });
  for (const s of [p.title, p.body]) expect(s).not.toMatch(/[—–~]| - |swept|sweep/i);
  const mar31 = at('2027-04-01T02:30:00Z');   // 9:30 PM Mar 31: the April 1 morning, a listed date
  expect(dueAlert(CHI({ rule: april, nextSweepISO: '2027-04-01T08:00:00.000Z' }), {}, mar31)).toMatchObject({ body: 'N Clark St (West): no parking 3 to 7 AM.' });
});

// ---- "I moved my car" (owner pick 2026-12-01): `notified.moved` = the sweep the user moved the car for ----
test('moved: nothing more for that sweep at any level, in any window; another sweep alerts as usual', () => {
  const s = spot({ level: 'intense' });
  const moved = { moved: s.nextSweepISO };
  for (const t of [T_EVE, T_MORN, T_LEAD]) expect(dueAlert(s, moved, t)).toBe(null);
  expect(dueAlert(s, { eve: s.nextSweepISO, ...moved }, T_LEAD)).toBe(null);
  expect(dueAlert(NIGHT(0), { moved: NIGHT(0).nextSweepISO }, at('2026-06-19T04:05:00Z'))).toBe(null);
  // a mute that names last week's sweep blocks nothing (like every de-dupe entry)
  expect(dueAlert(s, { moved: '2026-06-12T16:00:00.000Z' }, T_LEAD).key).toBe('lead');
});

test('alertsLeft: what a mute would stop, so "Got it" is never said when nothing was left', () => {
  const iso = BASE.nextSweepISO;
  // Normal, at the 8 PM push (sent): the 30 min push is left
  expect(alertsLeft(spot({ level: 'normal' }), { eve: iso }, T_EVE)).toBe(1);
  // Intense, at the 8 PM push: morning and 30 min
  expect(alertsLeft(spot({ level: 'intense' }), { eve: iso }, T_EVE)).toBe(2);
  // Intense, at the morning push (sent): the 30 min push
  expect(alertsLeft(spot({ level: 'intense' }), { eve: iso, morn: iso }, T_MORN)).toBe(1);
  // the 30 min push is the last: nothing left, at every level
  for (const level of VALID_LEVELS) expect(alertsLeft(spot({ level }), { eve: iso, morn: iso, lead: iso }, T_LEAD), level).toBe(0);
  // Light, before its only push: one left; after the sweep: none
  expect(alertsLeft(spot({ level: 'light' }), {}, T_BETWEEN)).toBe(1);
  expect(alertsLeft(spot({ level: 'light' }), {}, T_AFTER)).toBe(0);
  // a night sweep: its one 9 PM push, then nothing
  const n = NIGHT(0);
  expect(alertsLeft(n, {}, at('2026-06-19T03:00:00Z'))).toBe(1);
  expect(alertsLeft(n, { tonight: n.nextSweepISO }, at('2026-06-19T04:05:00Z'))).toBe(0);
});

test('movedCopy: the words for each answer, in the city\'s time', () => {
  const s = spot({ corridor: 'Kansas St', blockside: 'West' });
  const next = new Date('2026-12-08T17:00:00Z');   // Tue 12/8, 9 AM in San Francisco
  expect(sweepWhen(next, s)).toBe('Tue 12/8, 9 AM');
  expect(movedCopy('muted', s, { left: 1, next })).toEqual({ title: 'Got it', body: 'No more alerts for Kansas St (West) this sweep. Next sweep: Tue 12/8, 9 AM.' });
  expect(movedCopy('muted', s, { left: 0, next })).toEqual({ title: "You're set", body: 'Next sweep: Tue 12/8, 9 AM.' });
  expect(movedCopy('cleared', s)).toEqual({ title: 'Parking spot cleared', body: 'CURB will alert you where you park next.' });
  expect(movedCopy('over', s)).toEqual({ title: 'That sweep is over', body: 'Alerts stay on for the next one.' });
  expect(movedCopy('unmuted', s)).toEqual({ title: 'Undone', body: 'Alerts stay on for Kansas St (West).' });
  expect(sweepWhen(next, { city: 'boston' })).toBe('Tue 12/8, 12 PM');   // Boston's own clock
  // no dashes in any of it
  for (const st of ['muted', 'cleared', 'over', 'unmuted']) expect(JSON.stringify(movedCopy(st, s, { left: 1, next }))).not.toMatch(/[–—]/);
});

test('the sweep pushes carry the action, the winter switch\'s one-off pushes don\'t', () => {
  expect(SWEEP_KEYS).toEqual(['eve', 'morn', 'lead', 'tonight']);
  for (const tp of SWEEP_KEYS) expect(renderOne(BASE, tp).tag).toMatch(/^curb-sweep/);
});

// ---- a daytime no parking rule (flag 32 without 4: Buenos Aires's avenues, business days 7 AM to 9 PM; the page saves its
// flags 34 as 32): its eve, morn and lead say no parking, never a sweep, in the same words in every voice, like the night ban ----
const BA_RULE = (d, from = '7') => ({ weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d], fromhour: from, tohour: '21',
  week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags: 32 });
// Tue Dec 15 2026, 7 AM in Buenos Aires (UTC-3); eve Mon 8 PM; a stored 5 AM morning-of never fires
const BA = (over = {}) => ({ corridor: 'Av. Santa Fe', blockside: 'Even side', city: 'buenos-aires', cnn: '4185', sideKey: 'L', leadMinutes: 30,
  level: 'intense', voice: 'cheeky', rule: BA_RULE(2), rules: [1, 2, 3, 4, 5].map((d) => BA_RULE(d)),
  nextSweepISO: '2026-12-15T10:00:00.000Z', eveningISO: '2026-12-14T23:00:00.000Z', morningISO: '2026-12-15T08:00:00.000Z', ...over });
// a 9 AM start (no such avenue; it shows the morning-of words)
const BA9 = (over = {}) => BA({ rule: BA_RULE(2, '9'), rules: [BA_RULE(2, '9')], nextSweepISO: '2026-12-15T12:00:00.000Z', morningISO: '2026-12-15T10:00:00.000Z', ...over });
const SWEEP_WORDS = /sweep|swept|clean|truck|ticket|scramble/i;

test('Buenos Aires: a daytime no parking rule gets its eve and lead in no parking words, at every level and voice', () => {
  for (const voice of VALID_VOICES) for (const level of VALID_LEVELS) {
    const l = `${voice}/${level}`, s = BA({ voice, level });
    const eve = dueAlert(s, {}, at('2026-12-14T23:05:00Z')), lead = dueAlert(s, {}, at('2026-12-15T09:40:00Z'));
    if (level === 'light') expect(eve, l).toBe(null);
    else expect(eve, l).toMatchObject({ key: 'eve', tag: 'curb-sweep-eve', urgent: false, title: 'No parking from 7 AM tomorrow',
      body: 'Av. Santa Fe (Even side): no parking 7 AM to 9 PM. Move your car before then.' });
    expect(lead, l).toMatchObject({ key: 'lead', tag: 'curb-sweep', urgent: true, title: '🚗 Move your car · ~20 min',
      body: 'Av. Santa Fe (Even side): no parking from 7 AM to 9 PM.' });
    for (const p of [eve, lead].filter(Boolean)) expect(`${p.title} ${p.body}`, l).not.toMatch(SWEEP_WORDS);
    // a 7 AM start has no morning-of (5 AM), at any level
    expect(dueAlert(s, {}, at('2026-12-15T08:05:00Z')), l).toBe(null);
  }
  expect(touchpointsFor('intense', BA().nextSweepISO, BA())).toEqual(['eve', 'lead']);
  expect(plannedTimeline(BA()).map((p) => [p.key, p.title, p.body])).toEqual([
    ['eve', 'No parking from 7 AM tomorrow', 'Av. Santa Fe (Even side): no parking 7 AM to 9 PM. Move your car before then.'],
    ['lead', '🚗 Move your car · ~30 min', 'Av. Santa Fe (Even side): no parking from 7 AM to 9 PM.'],
  ]);
});

test('Buenos Aires: a 9 AM no parking start gets a morning-of in no parking words; the test push ("Send me a test") says no parking too', () => {
  for (const voice of VALID_VOICES) {
    expect(dueAlert(BA9({ voice }), {}, at('2026-12-15T10:05:00Z')), voice).toMatchObject({ key: 'morn', tag: 'curb-sweep-morn', title: 'No parking from 9 AM today',
      body: 'Av. Santa Fe (Even side): no parking 9 AM to 9 PM. Move your car before then.' });
    // renderOne: the sheet's and the panel's test, each touchpoint
    expect(renderOne(BA({ voice }), 'eve')).toMatchObject({ key: 'eve', title: 'No parking from 7 AM tomorrow' });
    expect(renderOne(BA({ voice }), 'lead', { mins: 30 })).toMatchObject({ key: 'lead', title: '🚗 Move your car · ~30 min', body: 'Av. Santa Fe (Even side): no parking from 7 AM to 9 PM.' });
    expect(renderOne(BA9({ voice }), 'morn', { mins: 120 })).toMatchObject({ key: 'morn', title: 'No parking from 9 AM today' });
    for (const tp of SWEEP_KEYS) { const p = renderOne(BA({ voice }), tp); expect(`${p.title} ${p.body}`, `${voice}/${tp}`).not.toMatch(SWEEP_WORDS); }
  }
  expect(plannedTimeline(BA9()).map((p) => p.key)).toEqual(['eve', 'morn', 'lead']);
});

// Austin (public 2026-12-14): residents' permit, loading and no parking hours (flags 33, holidays too) in the same no parking
// words; a window that ends at midnight says both halves of the day, and a whole day's one push says "all day"
test('Austin: a window to midnight reads "10 AM to 12 AM", a whole day "all day", in no parking words', () => {
  const r = (d, from, to) => ({ weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d], fromhour: String(from), tohour: String(to),
    week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags: 33 });
  const AUS = (rule, iso) => ({ corridor: 'Spence St', blockside: 'North side', city: 'austin', cnn: '1', sideKey: 'L', leadMinutes: 30,
    level: 'normal', voice: 'drill', rule, rules: [rule], nextSweepISO: iso });
  // Sat Dec 19 2026, 10 AM in Austin (UTC-6), 20 minutes before
  expect(dueAlert(AUS(r(6, 10, 24), '2026-12-19T16:00:00.000Z'), {}, at('2026-12-19T15:40:00Z')))
    .toMatchObject({ key: 'lead', title: '🚗 Move your car · ~20 min', body: 'Spence St (North side): no parking from 10 AM to 12 AM.' });
  // Mon Dec 21, all day: a midnight start gets the one push around 9 PM the evening before
  expect(dueAlert(AUS(r(1, 0, 24), '2026-12-21T06:00:00.000Z'), {}, at('2026-12-21T03:05:00Z')))
    .toMatchObject({ key: 'tonight', title: 'Move your car tonight', body: 'Spence St (North side): no parking all day.' });
});

// Buffalo (2026-12-14): the winter night ban on bus routes (Chapter 479, Section 15.45; flags 33: holidays too, no parking, no
// tow), 1:30 to 7 AM on the season's mornings listed as dates: the one push around 9 PM the evening before, in no parking words, at
// every level and voice, Christmas morning too; after midnight it names the hour; nothing at 8 PM
test('Buffalo: the bus route ban gets the one night push of a 1:30 AM rule, in no parking words', () => {
  const ban = { weekday: '', fromhour: '1:30', tohour: '7', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 33,
    dates: ['2026-12-15', '2026-12-16', '2026-12-25', '2026-12-26'] };
  const BUF = (over = {}) => ({ corridor: 'Elmwood Ave', blockside: 'East', city: 'buffalo', cnn: '2659', sideKey: 'R', leadMinutes: 30, level: 'normal',
    voice: 'cheeky', rule: ban, rules: [ban], nextSweepISO: '2026-12-15T06:30:00.000Z', ...over });   // Tue Dec 15, 1:30 AM in Buffalo
  for (const level of VALID_LEVELS) for (const voice of VALID_VOICES) {
    const p = dueAlert(BUF({ level, voice }), {}, at('2026-12-15T02:05:00Z'));   // 9:05 PM Monday
    expect(p, `${level} ${voice}`).toMatchObject({ key: 'tonight', title: 'Move your car tonight', body: 'Elmwood Ave (East): no parking 1:30 to 7 AM.' });
    for (const s of [p.title, p.body]) expect(s).not.toMatch(/[—–~]| - |swept|sweep|tow/i);
  }
  expect(dueAlert(BUF(), {}, at('2026-12-15T05:10:00Z'))).toMatchObject({ key: 'tonight', title: 'Move your car by 1:30 AM' });   // 12:10 AM
  expect(dueAlert(BUF({ nextSweepISO: '2026-12-25T06:30:00.000Z' }), {}, at('2026-12-25T02:05:00Z'))).toMatchObject({ title: 'Move your car tonight' });
  expect(dueAlert(BUF(), {}, at('2026-12-15T01:00:00Z'))).toBe(null);   // 8 PM: too early
});

test('Buenos Aires: the same curb with no flag 32 reads as a sweep, exactly as before; a ban on another hour changes nothing', () => {
  const plain = (r) => { const { flags, ...rest } = r; return rest; };
  const sweep = BA({ rule: plain(BA_RULE(2)), rules: [1, 2, 3, 4, 5].map((d) => plain(BA_RULE(d))) });
  expect(dueAlert(sweep, {}, at('2026-12-14T23:05:00Z'))).toMatchObject({ title: '🧹 Sweep day tomorrow', body: 'Av. Santa Fe (Even side) gets cleaned at 7 AM. Move tonight and skip the scramble.' });
  expect(dueAlert({ ...sweep, level: 'normal' }, {}, at('2026-12-15T09:40:00Z'))).toMatchObject({ title: '🚗 Move the car' });
  // the stored occurrence is a 7 AM sweep; the side's ban starts at 9: the sweep keeps its sweep words
  const mixed = BA({ rules: [plain(BA_RULE(2)), BA_RULE(2, '9')] });
  expect(dueAlert(mixed, {}, at('2026-12-14T23:05:00Z')).title).toBe('🧹 Sweep day tomorrow');
});

// ---- Buffalo (2026-12-14; owner pick "the half-week view"): sides switch Monday and Thursday at 6 PM, which side closes from Monday
// read per block from the City's tickets (city.json winter.semiweekly). One push at 5 PM the Monday or Thursday a watched side
// closes, "Switch sides by 6 PM tonight"; none on other days. A bus route watch keeps its own 9 PM push (BANS, above) ----
// Lafayette Ave, Horton Pl to Harvard Pl: the north side closes from Monday (its sign, Street View 2026-12-14), the south from Thursday
const BF_RULE = (mon, from = '2026-12-14') => ({ dates: CITIES.buffalo.place.weekly.switches.filter((x) => x.park === (mon ? 'mon-thu' : 'thu-mon') && x.iso >= from).map((x) => x.iso).slice(0, 96),
  fromhour: '18', tohour: '24', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 5 });
const BF = (mon, over = {}) => ({ corridor: 'Lafayette Ave', blockside: mon ? 'North' : 'South', city: 'buffalo', cnn: 'T48289729', sideKey: mon ? 'North' : 'South',
  leadMinutes: 30, level: 'normal', voice: 'cheeky', rule: BF_RULE(mon), rules: [BF_RULE(mon)], nextSweepISO: syrWall(mon ? '2026-12-14T18:00' : '2026-12-17T18:00'), ...over });

test('Buffalo: one push at 5 PM the Monday or Thursday the watched side closes at 6 PM, in the approved words', () => {
  const pushes = (spot) => { const out = [], notified = {};
    for (let t = Date.parse(syrWall('2026-12-14T00:00')); t <= Date.parse(syrWall('2027-01-03T23:45')); t += 15 * 60000) {
      const plan = winterPlan(spot, notified, t);
      expect(plan, new Date(t).toISOString()).not.toBe(null);
      if (plan.due) { out.push({ at: new Date(t).toISOString(), ...plan.due }); notified[plan.due.key] = plan.due.mark; }
    }
    return out; };
  const north = pushes(BF(true)), south = pushes(BF(false));
  expect(north[0]).toEqual({ at: syrWall('2026-12-14T17:00'), key: 'winter', tag: 'curb-winter', title: 'Switch sides by 6 PM tonight',
    body: 'Lafayette Ave, north side: no parking from 6 PM tonight to Thu Dec 17, 6 PM.', expiresAt: Date.parse(syrWall('2026-12-14T18:00')), urgent: true, mark: syrWall('2026-12-14T18:00') });
  expect(north.map((p) => p.at)).toEqual(['2026-12-14', '2026-12-21', '2026-12-28'].map((d) => syrWall(`${d}T17:00`)));
  expect(south.map((p) => p.at)).toEqual(['2026-12-17', '2026-12-24', '2026-12-31'].map((d) => syrWall(`${d}T17:00`)));   // Christmas Eve too
  expect(south[2]).toMatchObject({ title: 'Switch sides by 6 PM tonight', body: 'Lafayette Ave, south side: no parking from 6 PM tonight to Mon Jan 4, 6 PM.' });
  for (const voice of ['cheeky', 'drill', 'deadpan']) for (const level of ['light', 'normal', 'intense']) {
    const p = winterPlan(BF(true, { voice, level }), {}, Date.parse(syrWall('2026-12-21T17:30'))).due;
    expect(p).toMatchObject({ title: 'Switch sides by 6 PM tonight', body: 'Lafayette Ave, north side: no parking from 6 PM tonight to Thu Dec 24, 6 PM.' });
    for (const x of [p.title, p.body]) expect(x).not.toMatch(/[—–~]| - |swept|sweep/i);
  }
  // not before 5 PM, not in the last 5 minutes, once, never on the other switch day
  const t = (iso) => Date.parse(syrWall(iso));
  expect(winterPlan(BF(true), {}, t('2026-12-21T16:59'))).toEqual({ due: null });
  expect(winterPlan(BF(true), {}, t('2026-12-21T17:56'))).toEqual({ due: null });
  expect(winterPlan(BF(true), { winter: syrWall('2026-12-21T18:00') }, t('2026-12-21T17:10'))).toEqual({ due: null });
  expect(winterPlan(BF(true), {}, t('2026-12-24T17:00'))).toEqual({ due: null });
});

// ---- Minneapolis's snow emergency, a declared sequence of days (city.json winter.sequence; owner pick 2026-12-15, "Day counter"):
// one push when the City declares, one at 8 PM the evening people must move by the side's day ("Snow emergency: move off the even
// side by 8 AM"), the same at every level and voice; nothing while none is declared, paused or over ----
const MP_DATES = []; for (let d = Date.parse('2026-12-01T12:00:00Z'); d <= Date.parse('2027-01-30T12:00:00Z'); d += 864e5) MP_DATES.push(new Date(d).toISOString().slice(0, 10));
const mpRule = (day, both = false) => ({ dates: MP_DATES, fromhour: day === 1 ? '21' : '8', tohour: day === 1 ? '8' : '20', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: both ? 15 : 7, day });
const MP = (day, over = {}) => ({ corridor: 'Pleasant Ave', blockside: 'West', city: 'minneapolis', cnn: '20031', sideKey: 'L', leadMinutes: 30, level: 'normal', voice: 'cheeky',
  rule: mpRule(day), rules: [mpRule(day)], nextSweepISO: '2026-12-16T14:00:00.000Z', ...over });
const MP_ON = { state: 'on', from: '2026-12-15', at: '2026-12-15T21:12:00.000Z', reason: 'Minneapolis declared a snow emergency.' };   // 3:12 PM Tue
const withMinneapolis = (st, fn) => { const place = CITIES.minneapolis.place, was = place.getWinter(); place.setWinter(st); try { fn(); } finally { place.setWinter(was); } };
// the sender's ticks every 15 minutes from Tue noon to Fri noon: the pushes a watch gets, with the Minneapolis time they go out
function mpPushes(watch, st = MP_ON) {
  const out = [], notified = {};
  withMinneapolis(st, () => {
    for (let t = at('2026-12-15T18:00:00Z'); t < at('2026-12-18T18:00:00Z'); t += 15 * 60000) {
      const p = winterPlan(watch, notified, t);
      if (p && p.due) { notified[p.due.key] = p.due.mark; out.push([new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit' }), p.due.title, p.due.body]); }
    }
  });
  return out;
}
test('Minneapolis: one push when declared and one at 8 PM the evening before the side\'s day, in its words', () => {
  expect(mpPushes(MP(2))).toEqual([
    ['Tue 3:15 PM', 'Snow emergency: move off the even side by 8 AM tomorrow', 'Minneapolis declared a snow emergency. Pleasant Ave, even side: no parking on Day 2, Wed Dec 16, 8 AM to 8 PM.'],
    ['Tue 8:00 PM', 'Snow emergency: move off the even side by 8 AM', 'Pleasant Ave, even side: no parking tomorrow, 8 AM to 8 PM (Day 2).']]);
  expect(mpPushes(MP(3, { blockside: 'East', nextSweepISO: '2026-12-17T14:00:00.000Z' }))).toEqual([
    ['Tue 3:15 PM', 'Snow emergency: move off the odd side by Thu 8 AM', 'Minneapolis declared a snow emergency. Pleasant Ave, odd side: no parking on Day 3, Thu Dec 17, 8 AM to 8 PM.'],
    ['Wed 8:00 PM', 'Snow emergency: move off the odd side by 8 AM', 'Pleasant Ave, odd side: no parking tomorrow, 8 AM to 8 PM (Day 3).']]);
  // a snow emergency route closes both sides from 9 PM: its second push is that evening, an hour before
  const route = MP(1, { corridor: 'Lyndale Ave S', rule: mpRule(1, true), rules: [mpRule(1, true)], nextSweepISO: '2026-12-16T03:00:00.000Z' });
  expect(mpPushes(route)).toEqual([
    ['Tue 3:15 PM', 'Snow emergency: move off Lyndale Ave S by 9 PM tonight', 'Minneapolis declared a snow emergency. No parking on either side of Lyndale Ave S on Day 1, Tue Dec 15, 9 PM to 8 AM.'],
    ['Tue 8:00 PM', 'Snow emergency: move off Lyndale Ave S by 9 PM tonight', 'No parking on either side of Lyndale Ave S tonight, 9 PM to 8 AM (Day 1).']]);
  for (const voice of Object.keys(VOICES)) for (const level of Object.keys(LEVELS))
    withMinneapolis(MP_ON, () => expect(winterPlan(MP(2, { voice, level }), {}, at('2026-12-16T02:05:00Z')).due.title).toBe('Snow emergency: move off the even side by 8 AM'));
});
test('Minneapolis: declared late, the first push says it all (no second one within 2 hours); a push after the day began says now', () => {
  expect(mpPushes(MP(2), { ...MP_ON, at: '2026-12-16T01:30:00.000Z' }).map((p) => p[0])).toEqual(['Tue 7:30 PM']);
  const late = mpPushes(MP(1, { rule: mpRule(1, true), rules: [mpRule(1, true)] }), { ...MP_ON, at: '2026-12-16T04:00:00.000Z' });
  expect(late).toEqual([['Tue 10:00 PM', 'Snow emergency: move off Pleasant Ave now', 'Minneapolis declared a snow emergency. No parking on either side of Pleasant Ave on Day 1, Tue Dec 15, 9 PM to 8 AM.']]);
});
test('Minneapolis: nothing while none is declared, paused, or once the side\'s day is over; never the sweeping cadence', () => {
  expect(mpPushes(MP(2), { state: 'waiting' })).toEqual([]);
  expect(mpPushes(MP(2), { state: 'paused' })).toEqual([]);
  withMinneapolis(MP_ON, () => expect(winterPlan(MP(2), {}, at('2026-12-17T03:00:00Z'))).toEqual({ due: null }));   // Wed 9 PM: Day 2 is over
  expect(plannedTimeline(MP(2))).toEqual([]);
  expect(touchpointsFor('intense', MP(2).nextSweepISO, MP(2))).toEqual(['winter']);
  // "send me a test": its evening push, as if declared the day before
  expect(renderOne(MP(2), 'lead')).toMatchObject({ key: 'winter', title: 'Snow emergency: move off the even side by 8 AM', body: 'Pleasant Ave, even side: no parking tomorrow, 8 AM to 8 PM (Day 2).', urgent: true });
  expect(renderOne(MP(1, { rule: mpRule(1, true), rules: [mpRule(1, true)] }), 'eve').title).toBe('Snow emergency: move off Pleasant Ave by 9 PM tonight');
});
