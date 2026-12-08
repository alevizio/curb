// lib/winter-sources.js: each City's own word on a night, read from saved samples (scripts/cities/fixtures/winter/), and the
// rules that keep it safe: a night turns on or off only by the City's words, an unreadable answer changes nothing, a night set
// by hand is never touched, and the refresh's nights merge over the deployed file.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { CITIES } from './cities.js';
import {
  banPost, banSentence, ottawaPosts, readState, statusPage, closureLine, applyOttawa, applySherbrooke, applyTroisRivieres,
  mergeNights, prune, readSource, SOURCES, USER_AGENT,
} from './winter-sources.js';

const fixture = (f) => readFileSync(new URL(`../scripts/cities/fixtures/winter/${f}`, import.meta.url), 'utf8');
const W = (id) => CITIES[id].place.winter;
const ottawaWindow = (iso, w) => CITIES.ottawa.place.ruleWindow({ fromhour: String(W('ottawa').nightly.windows[w][0]), tohour: String(W('ottawa').nightly.windows[w][1]) }, iso);
// last winter's posts, moved into this season (the season's dates are the city's: November 15 to April 1)
const thisSeason = (feed) => JSON.parse(JSON.stringify(feed).replace(/2025-12-/g, '2026-12-').replace(/2026-01-/g, '2027-01-').replace(/2026-02-/g, '2027-02-'));

describe('the sources', () => {
  it('one address per city, a plain descriptive user agent', () => {
    expect(Object.keys(SOURCES).sort()).toEqual(['ottawa', 'sherbrooke', 'trois-rivieres']);
    for (const s of Object.values(SOURCES)) expect(s.url).toMatch(/^https:\/\//);
    expect(USER_AGENT).toMatch(/^CURB .*curb\.guide/);
    expect(USER_AGENT).not.toMatch(/Mozilla|Chrome|Safari/);
  });
});

describe('Ottawa: the City\'s posts', () => {
  const feed = JSON.parse(fixture('ottawa-feed.json'));
  it('reads the feed as the City\'s own posts, oldest first, without reposts', () => {
    const posts = ottawaPosts(feed);
    expect(posts.length).toBe(16);   // 3 live + 13 ban posts; the two reposts left out
    expect(posts.map((p) => p.at)).toEqual([...posts.map((p) => p.at)].sort());
    expect(posts.some((p) => /January 20/.test(p.text))).toBe(false);
    expect(posts.find((p) => /January 15, between 7 pm/.test(p.text))).toMatchObject({ local: '2026-01-15' });
    expect(() => ottawaPosts({ error: 'InvalidRequest' })).toThrow(/unexpected answer/);
    expect(() => ottawaPosts(null)).toThrow();
  });
  it('a post\'s date and window, the sentence quoted', () => {
    expect(banPost('A winter weather parking ban will be in effect tonight, January 15, between 7 pm until 7 am tomorrow morning.', '2026-01-15'))
      .toEqual({ kind: 'declared', window: 'overnight', date: '2026-01-15' });
    expect(banPost('A winter weather parking ban will be in effect starting tomorrow, January 11 from 10 am until 7 pm.', '2026-01-10'))
      .toEqual({ kind: 'declared', window: 'daytime', date: '2026-01-11' });
    expect(banPost('The winter weather parking ban is now lifted.', '2026-01-16').kind).toBe('lifted');
    expect(banPost('A winter weather parking ban is not in effect but if you are able, please remove your vehicle.', '2026-02-21').kind).toBe('mentions');
    expect(banPost('Learn more about the Holiday Food Drive', '2026-12-07')).toBe(null);
    expect(banSentence('REMINDER - A winter weather parking ban will be in effect tonight, January 15, at 7 pm.\n\nPlease do not park on #OttCity streets. https://bit.ly/x'))
      .toBe('A winter weather parking ban will be in effect tonight, January 15, at 7 pm.');
  });
  it('each declared window on its own date, its words and when it was called; a lift ends nothing under way', () => {
    const nights = readSource('ottawa', thisSeason(feed), { prev: {}, W: W('ottawa'), tz: 'America/Toronto', windowAt: ottawaWindow }).nights;
    expect(nights['2026-12-10']).toMatchObject({ state: 'on', windows: ['overnight'], at: '2026-12-10T14:00:44.202Z',
      words: 'A winter weather parking ban will be in effect tonight, December 10, from 7 pm to 7 am tomorrow morning.' });
    expect(nights['2027-01-11']).toMatchObject({ state: 'on', windows: ['daytime'] });   // posted the day before, 3:35 PM
    expect(nights['2027-01-15']).toMatchObject({ state: 'on', windows: ['overnight'] });
    expect(nights['2027-01-26']).toMatchObject({ state: 'on', windows: ['daytime'] });
    expect(Object.keys(nights).sort()).toEqual(['2026-12-10', '2027-01-11', '2027-01-15', '2027-01-26']);   // no ban from a mention
    // the same feed read again: the same nights
    expect(applyOttawa(nights, ottawaPosts(thisSeason(feed)), W('ottawa'), ottawaWindow)).toEqual(nights);
  });
  it('a lift before its window calls it off; a later post declares it again; the other window is added', () => {
    const at = (s, text) => ({ at: s, local: s.slice(0, 10), text });
    const posts = [at('2027-01-20T14:00:00.000Z', 'A winter weather parking ban will be in effect tonight, January 20, from 7 pm to 7 am tomorrow morning.'),
      at('2027-01-20T20:00:00.000Z', 'The winter weather parking ban is now lifted.')];
    expect(applyOttawa({}, posts, W('ottawa'), ottawaWindow)['2027-01-20']).toMatchObject({ state: 'lifted' });
    const again = [...posts, at('2027-01-20T21:00:00.000Z', 'A winter weather parking ban will be in effect tonight, January 20, from 7 pm to 7 am tomorrow morning.')];
    expect(applyOttawa({}, again, W('ottawa'), ottawaWindow)['2027-01-20']).toMatchObject({ state: 'on', windows: ['overnight'] });
    const both = [posts[0], at('2027-01-20T16:00:00.000Z', 'A winter weather parking ban will be in effect today, January 20, between 10 am and 7 pm.')];
    expect(applyOttawa({}, both, W('ottawa'), ottawaWindow)['2027-01-20'].windows).toEqual(['daytime', 'overnight']);
    // lifted during the window: it ends at its own hours (the ban stays on the map until 7 AM)
    const during = [posts[0], at('2027-01-21T01:00:00.000Z', 'The winter weather parking ban is now lifted.')];
    expect(applyOttawa({}, during, W('ottawa'), ottawaWindow)['2027-01-20']).toMatchObject({ state: 'on', windows: ['overnight'] });
    // a night set by hand is never touched, and a date outside the season never turns on
    const hand = { '2027-01-20': { state: 'lifted', hand: true } };
    expect(applyOttawa(hand, posts.slice(0, 1), W('ottawa'), ottawaWindow)['2027-01-20']).toEqual({ state: 'lifted', hand: true });
    expect(applyOttawa({}, [at('2027-06-02T14:00:00.000Z', 'A winter weather parking ban will be in effect tonight, June 2, from 7 pm to 7 am.')], W('ottawa'), ottawaWindow)).toEqual({});
  });
});

describe('Sherbrooke: the night parking state', () => {
  const answer = JSON.parse(fixture('sherbrooke-state.json'));
  it('reads the City\'s answer: the night by its morning, and its state', () => {
    expect(readState(answer)).toEqual({ night: '2026-12-09', state: 'pending' });   // 2026-12-08, before 4 PM
    expect(readState({ ...answer, response: { ...answer.response, state: 0 } }).state).toBe('lifted');
    expect(readState({ ...answer, response: { ...answer.response, state: 1 } }).state).toBe('in effect');
    for (const bad of [{ success: false }, { success: true, response: { date: '2026-12-09T05:00:00Z', state: 7 } }, { success: true, response: { state: 1 } },
      { success: true, response: { date: 'tomorrow', state: 1 } }, null, 'Pardon Our Interruption']) expect(() => readState(bad)).toThrow(/unexpected answer/);
  });
  it('one night at a time: pending, then the City\'s call; the time it was learned kept while it stays', () => {
    const now = Date.parse('2026-12-08T16:23:00Z'), later = Date.parse('2026-12-08T21:07:00Z');
    let n = readSource('sherbrooke', answer, { prev: {}, W: W('sherbrooke'), tz: 'America/Toronto', now }).nights;
    expect(n).toEqual({ '2026-12-09': { state: 'pending', at: '2026-12-08T16:23:00.000Z' } });
    expect(applySherbrooke(n, { night: '2026-12-09', state: 'pending' }, W('sherbrooke'), later)['2026-12-09'].at).toBe('2026-12-08T16:23:00.000Z');
    n = applySherbrooke(n, { night: '2026-12-09', state: 'in effect' }, W('sherbrooke'), later);
    expect(n['2026-12-09']).toEqual({ state: 'on', at: '2026-12-08T21:07:00.000Z' });
    expect(applySherbrooke(n, { night: '2026-12-09', state: 'lifted' }, W('sherbrooke'), later)['2026-12-09'].state).toBe('lifted');
    expect(applySherbrooke({ '2026-12-09': { state: 'on', hand: true } }, { night: '2026-12-09', state: 'lifted' }, W('sherbrooke'), later)['2026-12-09'])
      .toEqual({ state: 'on', hand: true });
    expect(applySherbrooke({}, { night: '2027-06-01', state: 'in effect' }, W('sherbrooke'), later)).toEqual({});   // out of season
  });
});

describe('Trois-Rivières: "Dernières fermetures"', () => {
  const page = fixture('trois-rivieres-page.html');
  it('reads the box as served: November 2026, no closure, updated November 19', () => {
    expect(statusPage(page)).toEqual({ banner: 'Règlementation sur le stationnement de nuit en vigueur.', readable: true,
      months: [{ month: 'Novembre 2026', lines: ['Aucune fermeture'] }], updated: '19 novembre 2026' });
    expect(readSource('trois-rivieres', page, { prev: {}, W: W('trois-rivieres'), now: 0 })).toEqual({ nights: {}, unread: [] });
    expect(() => readSource('trois-rivieres', '<html>Access denied</html>', { prev: {}, W: W('trois-rivieres'), now: 0 })).toThrow(/no "Dernières fermetures"/);
  });
  it('a closure line: its nights by their mornings, and its zones', () => {
    expect(closureLine('Aucune fermeture', 'Décembre 2026')).toEqual([]);
    expect(closureLine('Nuit du 8 au 9 décembre : zones A et C', 'Décembre 2026')).toEqual([{ night: '2026-12-09', zones: ['A', 'C'] }]);
    expect(closureLine('8 décembre : zone B', 'Décembre 2026')).toEqual([{ night: '2026-12-09', zones: ['B'] }]);   // the night that evening begins
    expect(closureLine('Fermeture des zones A, B et C les 14 et 15 décembre', 'Décembre 2026')).toEqual([{ night: '2026-12-15', zones: ['A', 'B', 'C'] }, { night: '2026-12-16', zones: ['A', 'B', 'C'] }]);
    expect(closureLine('Nuit du 31 décembre au 1er janvier : toutes les zones', 'Décembre 2026')).toEqual([{ night: '2027-01-01', zones: ['A', 'B', 'C'] }]);
    expect(closureLine('Le 5 : zone A', 'Janvier 2027')).toEqual([{ night: '2027-01-06', zones: ['A'] }]);
    expect(closureLine('Fermeture le 12 février', 'Février 2027')).toEqual([{ night: '2027-02-13', zones: [] }]);   // no zone named: every zone
    expect(closureLine('Fermeture de la zone A', 'Décembre 2026')).toBe(null);   // no date: can't be placed
    expect(closureLine('30 février : zone A', 'Février 2027')).toBe(null);
  });
  it('closures join on their night, a line without a date is kept for the owner, nothing is ever turned off', () => {
    const html = page.replace('<li>Aucune fermeture</li>', '<li>Nuit du 8 au 9 décembre : zone A</li><li>Nuit du 8 au 9 décembre : zone C</li><li>Fermeture de la zone B</li>')
      .replace('Novembre 2026', 'Décembre 2026');
    const now = Date.parse('2026-12-08T22:10:00Z');
    const got = readSource('trois-rivieres', html, { prev: { '2026-12-07': { state: 'on', zones: ['B'], at: 'x' } }, W: W('trois-rivieres'), now });
    expect(got.nights['2026-12-09']).toEqual({ state: 'on', zones: ['A', 'C'], words: 'Nuit du 8 au 9 décembre : zone C', at: '2026-12-08T22:10:00.000Z' });
    expect(got.nights['2026-12-07']).toEqual({ state: 'on', zones: ['B'], at: 'x' });
    expect(got.unread).toEqual(['Fermeture de la zone B']);
    // set by hand: left alone
    const hand = applyTroisRivieres({ '2026-12-09': { state: 'lifted', hand: true } }, statusPage(html), W('trois-rivieres'), now);
    expect(hand.nights['2026-12-09']).toEqual({ state: 'lifted', hand: true });
  });
});

describe('the nights, merged and kept small', () => {
  it('the refresh\'s nights over the file\'s; a night set by hand wins; a pause by hand pauses all', () => {
    const file = { nights: { '2026-12-09': { state: 'on', hand: true }, '2026-12-10': { state: 'lifted' } } };
    const store = { nights: { '2026-12-09': { state: 'lifted' }, '2026-12-10': { state: 'on' }, '2026-12-11': { state: 'pending' } }, at: '2026-12-08T21:00:00.000Z' };
    expect(mergeNights(file, store)).toEqual({ nights: { '2026-12-09': { state: 'on', hand: true }, '2026-12-10': { state: 'on' }, '2026-12-11': { state: 'pending' } }, at: '2026-12-08T21:00:00.000Z' });
    expect(mergeNights(file, null)).toEqual({ nights: file.nights });   // no store: the file
    expect(mergeNights(null, null)).toEqual({ nights: {} });
    expect(mergeNights({ ...file, state: 'paused', reason: 'Paused by hand.' }, store)).toMatchObject({ state: 'paused', reason: 'Paused by hand.' });
  });
  it('nights more than three days back are dropped', () => {
    expect(Object.keys(prune({ '2026-12-04': {}, '2026-12-05': {}, '2026-12-09': {} }, '2026-12-08'))).toEqual(['2026-12-05', '2026-12-09']);
  });
});
