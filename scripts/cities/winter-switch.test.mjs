// scripts/cities/winter-switch.mjs: Winnipeg's switch following the City's bans by itself (what it writes, commits and emails).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { decide, commitMessage, switchEmail, when, banLine, edmontonDecide, edmontonCommit, edmontonEmail, minneapolisDecide, minneapolisCommit, minneapolisEmail } from './winter-switch.mjs';
import { snowNotices, SEASON as MPLS_SEASON } from './minneapolis.mjs';
import { statusLine } from './edmonton.mjs';
import { switchTo } from './winter.mjs';

// Rows of the Snow Parking Bans file (data.winnipeg.ca mfzv-893p) for the 2023-24 and 2025-26 winters, as the City publishes them
const ROWS = [
  { id: '32668581', description: 'EXTENDED SNOW ROUTE', ban_type_id: '2', ban_start: '2024-01-12T00:00:00.000', ban_end: '2024-01-14T07:00:00.000', residential_ban_id: '0' },
  { id: '32671933', description: 'RESIDENTIAL (KNOW YOUR ZONE)', ban_type_id: '4', ban_start: '2024-01-14T19:00:00.000', ban_end: '2024-01-17T07:00:00.000', residential_ban_id: '32663573' },
  { id: '32710684', description: 'ANNUAL SNOW ROUTE', ban_type_id: '1', ban_start: '2024-01-18T02:00:00.000', ban_end: '2024-03-20T07:00:00.000', residential_ban_id: '0' },
  { id: '37277097', description: 'ANNUAL SNOW ROUTE', ban_type_id: '1', ban_start: '2025-12-03T02:00:00.000', ban_end: '2026-04-02T07:00:00.000', residential_ban_id: '0' },
  { id: '37458073', description: 'RESIDENTIAL (KNOW YOUR ZONE)', ban_type_id: '4', ban_start: '2025-12-21T07:00:00.000', ban_end: '2025-12-23T19:00:00.000', residential_ban_id: '37453003' },
  { id: '37817514', description: 'RESIDENTIAL (KNOW YOUR ZONE)', ban_type_id: '4', ban_start: '2026-02-26T07:00:00.000', ban_end: '2026-02-28T19:00:00.000', residential_ban_id: '37813437' },
];
// last winter's season, as city.json `winter` would have listed it
const SEASON = { from: '2025-11-01', to: '2026-04-30', start: 2, end: 7, declared: true };
const ON = { state: 'on', from: '2025-12-03', at: '2025-11-26T18:00:00.000Z', reason: 'Winnipeg\'s winter route parking ban is on from 2 AM 2025-12-03.' };
const PAUSED = { state: 'paused', at: '2025-12-21T13:30:00.000Z', reason: 'A residential parking ban suspends the winter route ban until 7 PM 2025-12-23.' };
const WAITING = { state: 'waiting' };
const keyOf = (r) => `${r.id}|${r.ban_start.slice(0, 16)}|${r.ban_end ? r.ban_end.slice(0, 16) : ''}`;
// The file as it stood at a moment: the bans starting within 8 days (the City announced last winter's annual ban 8 days
// ahead, its December residential ban 3 days ahead)
const fileAt = (at) => ROWS.filter((r) => Date.parse(r.ban_start.slice(0, 10)) <= Date.parse(at.slice(0, 10)) + 8 * 864e5);

describe('the Winnipeg switch, through last winter', () => {
  it('turns on when the annual ban is announced, from its first morning', () => {
    // announced November 25, 2025, with no end ("until further notice")
    const announced = fileAt('2025-11-26T12:00').map((r) => (r.id === '37277097' ? { ...r, ban_end: null } : r));
    const d = decide(announced, '2025-11-26T12:00', WAITING, SEASON);
    expect(d).toMatchObject({ change: true, was: 'waiting', want: { state: 'on', from: '2025-12-03', reason: ON.reason } });
    expect(d.cause.id).toBe('37277097');
    expect(d.dated).toEqual([]);
  });
  it('leaves it on while the ban lasts', () => {
    const d = decide(fileAt('2025-12-10T12:00'), '2025-12-10T12:00', ON, SEASON);
    expect(d).toMatchObject({ change: false, want: { state: 'on', from: '2025-12-03' }, dated: [] });
    expect(switchEmail(d, { season: SEASON })).toBe(null);   // nothing to say
  });
  it('pauses it for the residential ban of December 21 to 23, and turns it on again after', () => {
    // announced December 18: on, and the residential ban is emailed once (its shifts need a rebuild)
    const ahead = decide(fileAt('2025-12-18T12:00'), '2025-12-18T12:00', ON, SEASON);
    expect(ahead).toMatchObject({ change: false, want: { state: 'on' } });
    expect(ahead.dated.map((b) => b.id)).toEqual(['37458073']);
    const d = decide(ROWS, '2025-12-21T08:00', ON, SEASON, ahead.told);
    expect(d).toMatchObject({ change: true, want: { state: 'paused', reason: PAUSED.reason } });
    expect(d.cause.id).toBe('37458073');
    expect(d.dated.map((b) => b.id)).toEqual(['37817514']);   // the full file: February's is new, December's was told
    expect(decide(ROWS, '2025-12-22T20:00', PAUSED, SEASON)).toMatchObject({ change: false, want: { state: 'paused' } });
    const after = decide(ROWS, '2025-12-23T19:30', PAUSED, SEASON);
    expect(after).toMatchObject({ change: true, want: { state: 'on', from: '2025-12-03' } });   // the same first morning: no second push
  });
  it('turns it off once the City lifts it (April 2), and stays off', () => {
    const d = decide(ROWS, '2026-04-05T12:00', ON, SEASON);
    expect(d).toMatchObject({ change: true, want: { state: 'waiting' } });
    expect(d.want).toEqual({ state: 'waiting' });
    expect(d.cause.id).toBe('37277097');   // the ban that ended
    expect(decide(ROWS, '2026-11-30T15:00', WAITING, SEASON)).toMatchObject({ change: false, dated: [], unknown: [] });
  });
  it('mails an extended ban, and never switches for it', () => {
    const season = { ...SEASON, from: '2023-11-01', to: '2024-04-30' };
    const extended = ROWS.filter((r) => r.id === '32668581');
    const d = decide(extended, '2024-01-13T12:00', WAITING, season);
    expect(d).toMatchObject({ change: false, want: { state: 'waiting' } });
    expect(d.dated.map((b) => b.type)).toEqual(['extended']);
    expect(switchEmail(d, { season }).subject).toBe('Winnipeg extended winter route ban from Fri Jan 12, 12 AM: not on CURB\'s map');
  });
  it('follows the City over a switch set by hand', () => {
    expect(decide(ROWS, '2025-12-10T12:00', { ...ON, from: '2025-12-05' }, SEASON)).toMatchObject({ change: true, want: { from: '2025-12-03' } });
    expect(decide(ROWS, '2025-12-10T12:00', WAITING, SEASON)).toMatchObject({ change: true, want: { state: 'on' } });
    expect(decide(ROWS, '2025-12-10T12:00', null, SEASON)).toMatchObject({ change: true, was: 'waiting' });   // no file read
    expect(decide(ROWS, '2025-12-10T12:00', { ...ON, reason: 'Set by hand.' }, SEASON).change).toBe(false);   // a reason alone is no change
  });
  it('leaves the switch alone for a ban outside the season the map lists, and says so once', () => {
    const next = { ...SEASON, from: '2026-11-01', to: '2027-04-30' };
    const d = decide(fileAt('2025-12-10T12:00'), '2025-12-10T12:00', WAITING, next);
    expect(d).toMatchObject({ change: false, season: '2025-12-03' });
    expect(decide(fileAt('2025-12-10T12:00'), '2025-12-10T12:00', WAITING, next, d.told).season).toBe(null);
    expect(switchEmail(d, { season: next }).subject).toBe('Winnipeg\'s annual ban starts outside CURB\'s season');
  });
  it('a ban type CURB doesn\'t know is mailed while it lasts, and the rest still decide', () => {
    const rows = [...ROWS, { id: '9', description: 'SNOW EMERGENCY', ban_start: '2025-12-12T00:00:00.000', ban_end: '2025-12-13T00:00:00.000' }];
    const d = decide(rows, '2025-12-12T06:00', ON, SEASON);
    expect(d).toMatchObject({ change: false, want: { state: 'on' } });
    expect(d.unknown.map((r) => r.id)).toEqual(['9']);
    expect(decide(rows, '2025-12-12T06:00', ON, SEASON, d.told).unknown).toEqual([]);
    expect(decide(rows, '2026-01-05T06:00', ON, SEASON).unknown).toEqual([]);   // over
    expect(switchEmail(d, {}).text).toContain('"SNOW EMERGENCY" from 2025-12-12T00:00:00.000');
  });
  it('remembers each dated ban by its id and times, so a changed ban is mailed again', () => {
    const d = decide(ROWS, '2026-02-20T12:00', ON, SEASON);
    expect(d.told).toContain(keyOf(ROWS[5]));
    const moved = ROWS.map((r) => (r.id === '37817514' ? { ...r, ban_end: '2026-03-01T19:00:00.000' } : r));
    expect(decide(moved, '2026-02-20T12:00', ON, SEASON, d.told).dated.map((b) => b.id)).toEqual(['37817514']);
  });
  it('writes what winter.mjs writes', () => {
    const city = { tz: 'America/Winnipeg', winter: SEASON }, now = Date.parse('2025-11-26T18:00:00Z');
    const on = decide(ROWS, '2025-12-10T12:00', WAITING, SEASON).want;
    expect(switchTo(on.state, { from: on.from, reason: on.reason, now, city })).toEqual(ON);
    const paused = decide(ROWS, '2025-12-21T08:00', ON, SEASON).want;
    expect(switchTo(paused.state, { from: paused.from, reason: paused.reason, now: Date.parse(PAUSED.at), city })).toEqual(PAUSED);
    const off = decide(ROWS, '2026-04-05T12:00', ON, SEASON).want;
    expect(switchTo(off.state, { from: off.from, reason: off.reason, now, city })).toEqual(WAITING);
  });
});

describe('what the Winnipeg switch says', () => {
  it('the City\'s times as people say them', () => {
    expect(when('2025-12-03T02:00')).toBe('Wed Dec 3, 2 AM');
    expect(when('2025-12-23T19:00')).toBe('Tue Dec 23, 7 PM');
    expect(when('2026-01-01T00:30')).toBe('Thu Jan 1, 12:30 AM');
    expect(when('2025-12-03T02:00', { year: true })).toBe('Wed Dec 3 2025, 2 AM');
    expect(when('2025-12-03T02:00', { time: false })).toBe('Wed Dec 3');
    expect(banLine({ type: 'annual', start: '2025-12-03T02:00', end: null })).toBe('Annual winter route parking ban: from Wed Dec 3 2025, 2 AM, until further notice');
  });
  it('the commit: on, paused or off, and the City\'s ban', () => {
    const on = commitMessage(decide(ROWS, '2025-12-10T12:00', WAITING, SEASON));
    expect(on.split('\n')[0]).toBe('chore(winnipeg): winter route ban on from 2025-12-03');
    expect(on).toContain('Annual winter route parking ban: from Wed Dec 3 2025, 2 AM to Thu Apr 2 2026, 7 AM.');
    expect(on).toContain('data.winnipeg.ca mfzv-893p');
    expect(commitMessage(decide(ROWS, '2025-12-21T08:00', ON, SEASON)).split('\n')[0]).toBe('chore(winnipeg): winter route ban paused for a residential parking ban');
    expect(commitMessage(decide(ROWS, '2026-04-05T12:00', ON, SEASON)).split('\n')[0]).toBe('chore(winnipeg): winter route ban off');
  });
  it('the email: what it did, the City\'s ban, and how to hold it by hand', () => {
    const d = decide(fileAt('2025-12-10T12:00'), '2025-12-10T12:00', WAITING, SEASON);
    const sent = switchEmail(d, { commit: 'abc1234', season: SEASON });
    expect(sent.subject).toBe('Winnipeg winter route ban on, from Wed Dec 3');
    expect(sent.text).toContain('Annual winter route parking ban: from Wed Dec 3 2025, 2 AM to Thu Apr 2 2026, 7 AM');
    expect(sent.text).toContain('from "waiting" to "on" (from 2025-12-03) and pushed it to main (commit abc1234)');
    expect(sent.text).toContain('disable the winter-switch workflow');
    const failed = switchEmail(d, { failure: 'the push failed twice: rejected', season: SEASON });
    expect(failed.subject).toBe('Winnipeg winter route ban: CURB could not push "on"');
    expect(failed.text).toContain('Nothing changed on curb.guide');
    expect(failed.text).toContain('node scripts/cities/winter.mjs winnipeg on --from 2025-12-03 --reason "Winnipeg\'s winter route parking ban is on from 2 AM 2025-12-03."');
    const paused = switchEmail(decide(fileAt('2025-12-21T08:00'), '2025-12-21T08:00', ON, SEASON), { commit: 'def5678', season: SEASON });
    expect(paused.subject).toBe('Winnipeg winter route ban paused, until Tue Dec 23, 7 PM (and 1 more)');
    expect(paused.text).toContain('Residential parking ban (Know Your Zone): from Sun Dec 21 2025, 7 AM to Tue Dec 23 2025, 7 PM');
    expect(paused.text).toContain('node scripts/cities/winnipeg.mjs --refresh');
    expect(paused.text).toContain('The switch pauses the winter route ban by itself while it lasts.');
    const off = switchEmail(decide(ROWS, '2026-04-05T12:00', ON, SEASON), { commit: '0a1b2c3', season: SEASON });
    expect(off.subject).toBe('Winnipeg winter route ban off');
    const dry = switchEmail(d, { dryRun: true, season: SEASON });
    expect(dry.text).toContain('Dry run: CURB would set');
    for (const m of [sent, failed, paused, off, dry]) {
      expect(m.html).not.toMatch(/<script/);
      // its own words: no dashes as punctuation, no "~" before numbers
      expect(m.text.replace(/https?:\S+/g, '').replace(/ --\w+/g, '')).not.toMatch(/[—–~]| - /);
    }
  });
});

// ---- Edmonton (owner, 2026-12-08: "Flip it automatically"): the ban page's status line and the City's Media Releases ----
describe('the Edmonton switch', () => {
  const page = (msg) => statusLine(`<main><div class="flex-alert flex-alert--info" role="alert"><p>${msg}</p></div></main>`);
  const NONE = page('There is no parking ban in effect at this time.');   // the page on 2026-12-08
  const ON = page('A Phase 1 parking ban is in effect on major roads and bus routes.');
  const P2 = page('A Phase 2 parking ban is in effect on residential roads.');
  const LOST = { text: null, phase: null };
  const rel = (date, headline, url = 'https://www.edmonton.ca/news/' + date + '-' + headline.length) => ({ date_issued: date + 'T00:00:00.000', headline, release_url: url });
  const START = rel('2026-12-16', 'Citywide Phase 1 parking ban (major roads and bus routes) takes effect December 17 at 7 p.m.');
  const END = rel('2026-12-19', 'Phase 1 parking ban ends Saturday at 7 a.m.');
  const PHASE2 = rel('2026-12-19', 'Phase 2 residential parking ban begins Monday at 7 a.m.');
  const SEASON = { from: '2026-10-15', to: '2027-04-15', start: 0, end: 24, declared: true };
  const WAITING = { state: 'waiting' }, ONFILE = { state: 'on', from: '2026-12-17', at: '2026-12-16T20:00:00.000Z', reason: 'Edmonton declared a Phase 1 parking ban.' };
  const run = (o) => edmontonDecide({ releases: [], current: WAITING, season: SEASON, ...o });

  it('turns on the day the City announces a ban, from the day it takes effect', () => {
    const d = run({ line: NONE, releases: [START], today: '2026-12-16' });
    expect(d.change).toBe(true);
    expect(d.want).toEqual({ state: 'on', from: '2026-12-17', reason: 'Edmonton declared a Phase 1 parking ban.' });
    expect(d.cause.text).toBe(START.headline);
  });
  it('turns on when the page shows a Phase 1 ban, even with no release yet (from today)', () => {
    const d = run({ line: ON, today: '2026-12-27' });
    expect(d.change).toBe(true);
    expect(d.want.from).toBe('2026-12-27');
    expect(d.cause.text).toBe(ON.text);
  });
  it('leaves it on while the ban lasts, and through a Phase 2 ban with no Phase 1 end', () => {
    expect(run({ line: ON, releases: [START], today: '2026-12-18', current: ONFILE }).change).toBe(false);
    expect(run({ line: NONE, releases: [START], today: '2026-12-17', current: ONFILE }).change).toBe(false);   // the page not updated yet
    expect(run({ line: P2, releases: [START], today: '2026-12-21', current: ONFILE }).change).toBe(false);
  });
  it('turns off when the page says no ban, or a Phase 1 end has come while the page shows Phase 2 or can\'t be read', () => {
    const off = run({ line: NONE, releases: [END, START], today: '2026-12-19', current: ONFILE });
    expect(off.change).toBe(true);
    expect(off.want).toEqual({ state: 'waiting' });
    expect(run({ line: P2, releases: [END, START], today: '2026-12-19', current: ONFILE }).want.state).toBe('waiting');
    expect(run({ line: LOST, releases: [END, START], today: '2026-12-19', current: ONFILE }).want.state).toBe('waiting');
    // Saturday's end is ahead on Friday: still on
    expect(run({ line: LOST, releases: [END, START], today: '2026-12-18', current: ONFILE }).change).toBe(false);
  });
  it('decides nothing from an unreadable page alone, nor from releases older than a week', () => {
    expect(run({ line: LOST, today: '2026-12-17', current: ONFILE })).toMatchObject({ want: null, change: false });
    expect(run({ line: LOST, releases: [START], today: '2026-12-30' })).toMatchObject({ want: null, change: false });
  });
  it('emails a Phase 2 release once, and never switches for it', () => {
    const d = run({ line: NONE, releases: [PHASE2], today: '2026-12-19' });
    expect(d.change).toBe(false);
    expect(d.news.map((e) => e.text)).toEqual([PHASE2.headline]);
    expect(run({ line: NONE, releases: [PHASE2], today: '2026-12-19', told: d.told }).news).toEqual([]);
  });
  it('leaves the switch alone for a ban outside the season the map lists, and says so once', () => {
    const d = run({ line: ON, today: '2027-04-20' });
    expect(d.change).toBe(false);
    expect(d.season).toBe('2027-04-20');
    expect(run({ line: ON, today: '2027-04-20', told: d.told }).season).toBe(null);
  });
  it('says what it did, in the City\'s words, with the command to do it by hand and no dashes', () => {
    const d = run({ line: NONE, releases: [START], today: '2026-12-16' });
    expect(edmontonCommit(d).split('\n')[0]).toBe('chore(edmonton): Phase 1 parking ban on from 2026-12-17');
    const m = edmontonEmail(d, { commit: 'abc1234', season: SEASON });
    expect(m.subject).toBe('Edmonton Phase 1 parking ban on, from Thu Dec 17');
    expect(m.text).toContain(START.headline);
    expect(m.text).toContain('pushed it to main (commit abc1234)');
    const failed = edmontonEmail(d, { failure: 'the push failed twice', season: SEASON });
    expect(failed.text).toContain('node scripts/cities/winter.mjs edmonton on --from 2026-12-17 --reason "Edmonton declared a Phase 1 parking ban."');
    const off = run({ line: NONE, releases: [END, START], today: '2026-12-19', current: ONFILE });
    expect(edmontonCommit(off).split('\n')[0]).toBe('chore(edmonton): Phase 1 parking ban off');
    expect(edmontonEmail(off, { failure: 'x', season: SEASON }).text).toContain('node scripts/cities/winter.mjs edmonton waiting');
    for (const x of [m, failed]) expect((x.text + x.html).replace(/https?:\S+/g, '').replace(/ --\w+/g, '')).not.toMatch(/[—–]| - /);
    expect(edmontonEmail(run({ line: NONE, today: '2026-12-08' }), { season: SEASON })).toBe(null);
  });
  it('writes what winter.mjs writes', () => {
    const d = run({ line: NONE, releases: [START], today: '2026-12-16' });
    const city = JSON.parse(fs.readFileSync(new URL('../../data/edmonton/city.json', import.meta.url), 'utf8'));
    const out = switchTo(d.want.state, { from: d.want.from, reason: d.want.reason, city, now: Date.parse('2026-12-16T20:00:00Z') });
    expect(out).toEqual({ state: 'on', from: '2026-12-17', at: '2026-12-16T20:00:00.000Z', reason: 'Edmonton declared a Phase 1 parking ban.' });
  });
});

const SHIFT = Date.parse('2026-12-15T00:00:00Z') - Date.parse('2020-12-23T00:00:00Z');
describe('Minneapolis: the snow emergency, from the banner on every page of the City\'s site', () => {
  const fx = (f) => snowNotices(fs.readFileSync(new URL(`fixtures/winter/${f}`, import.meta.url), 'utf8'));
  // the City's December 23, 2020 emergency (its notices file as archived that day), moved to December 15, 2026
  const dec = fx('minneapolis-notices-2020-12-23.json').map((n) => ({ ...n, publish: n.publish + SHIFT, expire: n.expire + SHIFT }));
  const none = fx('minneapolis-notices-2026-12-14.json');
  const season = { from: MPLS_SEASON.from, to: MPLS_SEASON.to };
  const run = (notices, iso, current = { state: 'waiting' }, told = []) => minneapolisDecide({ notices, now: Date.parse(iso), current, season, told });
  it('turns on from Day 1 when the City declares, and stays on while its notices run', () => {
    const d = run(dec, '2026-12-15T21:30:00Z');
    expect(d).toMatchObject({ want: { state: 'on', from: '2026-12-15', reason: 'Minneapolis declared a snow emergency.' }, was: 'waiting', change: true });
    expect(d.cause.text).toBe('The City has declared a Snow Emergency. Day 1 rules begin at 9 p.m. tonight.');
    expect(run(dec, '2026-12-16T15:00:00Z', { state: 'on', from: '2026-12-15' }).change).toBe(false);
    // a new declaration moves Day 1
    expect(run(dec, '2026-12-16T15:00:00Z', { state: 'on', from: '2026-12-01' })).toMatchObject({ change: true, want: { from: '2026-12-15' } });
  });
  it('turns off once the City says none is in effect, or the emergency\'s notices have run out', () => {
    expect(run(none, '2026-12-14T23:00:00Z', { state: 'on', from: '2026-12-10' })).toMatchObject({ want: { state: 'waiting' }, change: true });
    expect(run(dec, '2026-12-18T03:00:00Z', { state: 'on', from: '2026-12-15' })).toMatchObject({ want: { state: 'waiting' }, change: true });
    expect(run(none, '2026-12-14T23:00:00Z').change).toBe(false);
  });
  it('decides nothing when the banner can\'t be read; leaves a Day 1 outside the season alone, said once', () => {
    expect(run([], '2026-12-14T23:00:00Z')).toMatchObject({ want: null, change: false });
    const early = dec.map((n) => ({ ...n, publish: n.publish - 60 * 864e5, expire: n.expire - 60 * 864e5 }));
    const d = run(early, '2026-10-16T21:30:00Z');
    expect(d).toMatchObject({ change: false, season: '2026-10-16', told: ['season:2026-10-16'] });
    expect(run(early, '2026-10-16T21:30:00Z', { state: 'waiting' }, ['season:2026-10-16']).season).toBe(null);
  });
  it('commits and emails in the City\'s words', () => {
    const d = run(dec, '2026-12-15T21:30:00Z');
    expect(minneapolisCommit(d).split('\n')[0]).toBe('chore(minneapolis): snow emergency on, Day 1 2026-12-15');
    const m = minneapolisEmail(d, { commit: 'abc1234' });
    expect(m.subject).toBe('Minneapolis snow emergency on, Day 1 Tue Dec 15');
    expect(m.text).toContain('The City has declared a Snow Emergency. Day 1 rules begin at 9 p.m. tonight.');
    expect(m.text).toContain('pushed it to main (commit abc1234)');
    expect(m.text).toContain('disable the winter-switch workflow');
    expect(minneapolisEmail(run(none, '2026-12-14T23:00:00Z'))).toBe(null);
    expect(minneapolisEmail(run(none, '2026-12-14T23:00:00Z', { state: 'on', from: '2026-12-10' })).subject).toBe('Minneapolis snow emergency over');
  });
});

describe('the job', () => {
  const src = fs.readFileSync(new URL('./winter-switch.mjs', import.meta.url), 'utf8');
  const yml = fs.readFileSync(new URL('../../.github/workflows/winter-switch.yml', import.meta.url), 'utf8');
  it('pushes to main only, never by force, and only the switch file', () => {
    expect(src).not.toMatch(/'--force|'-f'|\+main|--force-with-lease/);
    expect(src).toMatch(/git\('push', 'origin', 'HEAD:main'\)/);
    expect(src).toMatch(/git\('add', file\)/);
    expect(src).toMatch(/!== 'main'/);
  });
  it('runs every 30 minutes, November to April, with write access to the repo for its one job', () => {
    expect(yml).toMatch(/cron: '12,42 \* \* 11,12,1,2,3,4 \*'/);
    expect(yml).toMatch(/permissions:\s*\n\s*contents: write/);
    expect(yml).toMatch(/node scripts\/cities\/winter-switch\.mjs winnipeg --seen \.winter-switch\/seen-winnipeg\.json \$FLAGS/);
    expect(yml).toMatch(/node scripts\/cities\/winter-switch\.mjs edmonton --seen \.winter-switch\/seen-edmonton\.json \$FLAGS/);
    expect(yml).toMatch(/node scripts\/cities\/winter-switch\.mjs minneapolis --seen \.winter-switch\/seen-minneapolis\.json \$FLAGS/);
    expect(yml).toMatch(/dry_run:/);
  });
});
