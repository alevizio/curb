// lib/notify-core.js snowPlan: Montréal's snow loading pushes for a watch turned on from the preview (spot.snow): one when the
// City plans a window for the side, one an hour before it when the first came early enough, one when loading starts on a side
// CURB never warned about; none for a side cleared or not scheduled; in the watch's language; never for another city.
import { describe, it, expect } from 'vitest';
import { snowPlan, SNOW_LEAD, SWEEP_KEYS } from './notify-core.js';
import { sanitizeSpot } from '../api/_spot.js';

const min = (iso) => Date.parse(iso) / 60000;
// Thursday Dec 10, 2026: a window from 7 PM to 7 AM in Montréal (00:00 to 12:00 UTC on Dec 11)
const START = '2026-12-11T00:00:00Z', END = '2026-12-11T12:00:00Z';
const planned = [2, min(START), min(END)];
const spot = (extra = {}) => ({ city: 'montreal', cnn: '1010001', sideKey: 'East', blockside: 'East', corridor: 'avenue Adhémar-Mailhiot',
  nextSweepISO: '2027-04-06T14:00:00.000Z', snow: 10100011, voice: 'cheeky', level: 'normal', ...extra });
const at = (iso) => Date.parse(iso);

describe('the first push: as soon as CURB sees the window', () => {
  it('in English, with the street, its side, the hours and the credit; marked with the window and when it went', () => {
    const now = at('2026-12-10T21:00:00Z');   // 4 PM
    const { due } = snowPlan(spot(), {}, now, planned);
    expect(due.key).toBe('snow');
    expect(due.tag).toBe('curb-snow');
    expect(due.title).toBe('❄️ Snow loading tonight');
    expect(due.body).toBe('No parking on avenue Adhémar-Mailhiot (East) from 7 PM to 7 AM while the City clears the snow. Move your car or it may be towed. Source: Ville de Montréal.');
    expect(due.mark).toBe(`${new Date(START).toISOString()}|${new Date(now).toISOString()}`);
    expect(due.expiresAt).toBe(at(START));
    expect(due.urgent).toBe(false);
    expect(SWEEP_KEYS).not.toContain(due.key);   // no "I moved my car" button: that mutes a sweep
  });
  it('in French for a French watch', () => {
    const { due } = snowPlan(spot({ lang: 'fr' }), {}, at('2026-12-10T21:00:00Z'), planned);
    expect(due.title).toBe('❄️ Chargement de la neige ce soir');
    expect(due.body).toBe('Stationnement interdit de 19\u00a0h à 7\u00a0h : avenue Adhémar-Mailhiot (côté est). Déplacez l’auto pour éviter le remorquage. Source : Ville de Montréal.');
  });
  it('urgent when the window is under an hour away; tomorrow\'s window says so', () => {
    expect(snowPlan(spot(), {}, at('2026-12-10T23:30:00Z'), planned).due.urgent).toBe(true);
    const tomorrow = [2, min('2026-12-12T00:00:00Z'), min('2026-12-12T12:00:00Z')];
    expect(snowPlan(spot(), {}, at('2026-12-10T21:00:00Z'), tomorrow).due.title).toBe('❄️ Snow loading tomorrow night');
  });
});

describe('the hour before', () => {
  const firstAt = at('2026-12-10T15:00:00Z');
  const sent = { snow: `${new Date(START).toISOString()}|${new Date(firstAt).toISOString()}` };
  it('an hour before the window, when the first push came 90 minutes or more before it', () => {
    expect(snowPlan(spot(), sent, at('2026-12-10T22:30:00Z'), planned)).toBe(null);     // 90 min before: not yet
    const { due } = snowPlan(spot(), sent, at('2026-12-10T23:05:00Z'), planned);
    expect(due.key).toBe('snowlead');
    expect(due.title).toBe('❄️ Move your car by 7 PM');
    expect(due.mark).toBe(new Date(START).toISOString());
    expect(due.urgent).toBe(true);
    expect(SNOW_LEAD).toBe(36e5);
  });
  it('once; never when the first push came late; never in the last 5 minutes', () => {
    expect(snowPlan(spot(), { ...sent, snowlead: new Date(START).toISOString() }, at('2026-12-10T23:30:00Z'), planned)).toBe(null);
    const late = { snow: `${new Date(START).toISOString()}|${new Date(at('2026-12-10T23:00:00Z')).toISOString()}` };
    expect(snowPlan(spot(), late, at('2026-12-10T23:20:00Z'), planned)).toBe(null);
    expect(snowPlan(spot(), sent, at('2026-12-10T23:57:00Z'), planned)).toBe(null);
  });
  it('a window moved to another time is a new window: a new first push', () => {
    const moved = [4, min('2026-12-11T02:00:00Z'), min('2026-12-11T14:00:00Z')];
    expect(snowPlan(spot(), sent, at('2026-12-10T22:00:00Z'), moved).due.key).toBe('snow');
  });
});

describe('loading now', () => {
  it('on a side CURB never warned about: one urgent push, then none', () => {
    const now = at('2026-12-11T03:00:00Z');
    const { due } = snowPlan(spot(), {}, now, [5, null, null]);
    expect(due.title).toBe('❄️ Snow loading now');
    expect(due.body).toMatch(/^The City is clearing avenue Adhémar-Mailhiot \(East\): no parking\. /);
    expect(due.urgent).toBe(true);
    expect(snowPlan(spot(), { snow: due.mark }, now + 9e5, [5, null, null])).toBe(null);
  });
  it('inside a window it already warned about: nothing more', () => {
    const sent = { snow: `${new Date(START).toISOString()}|${new Date(at('2026-12-10T15:00:00Z')).toISOString()}` };
    expect(snowPlan(spot(), sent, at('2026-12-11T01:00:00Z'), planned)).toBe(null);
    expect(snowPlan(spot(), sent, at('2026-12-11T01:00:00Z'), [5, min(START), min(END)])).toBe(null);
  });
  it('inside a window it missed: the now push, with the end', () => {
    const { due } = snowPlan(spot({ lang: 'fr' }), {}, at('2026-12-11T01:00:00Z'), planned);
    expect(due.title).toBe('❄️ Chargement de la neige en cours');
    expect(due.body).toContain('jusqu’à 7\u00a0h');
  });
});

describe('nothing to say', () => {
  it('cleared, not scheduled yet, rescheduled without a window, a window over, no entry', () => {
    const now = at('2026-12-10T21:00:00Z');
    for (const e of [[1, null, null], [0, null, null], [4, null, null], [9, null, null], [2, min('2026-12-10T00:00:00Z'), min('2026-12-10T12:00:00Z')], null])
      expect(snowPlan(spot(), {}, now, e)).toBe(null);
  });
  it('a watch without the side\'s id (the public page), or another city', () => {
    const now = at('2026-12-10T21:00:00Z');
    expect(snowPlan(spot({ snow: undefined }), {}, now, planned)).toBe(null);
    expect(snowPlan(spot({ city: 'ottawa' }), {}, now, planned)).toBe(null);
  });
});

describe('api/_spot.js keeps the side\'s id only for the Montréal side it names', () => {
  const base = { city: 'montreal', cnn: '1010001', sideKey: 'East', nextSweepISO: '2027-04-06T14:00:00.000Z',
    rule: { weekday: 'Tue', fromhour: 9, tohour: 10, week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '1', months: '2040' } };
  it('kept', () => expect(sanitizeSpot({ ...base, snow: 10100011 }).snow).toBe(10100011));
  it('dropped for another block, a bad side digit, another city, or none', () => {
    expect(sanitizeSpot({ ...base, snow: 10100021 }).snow).toBeUndefined();
    expect(sanitizeSpot({ ...base, snow: 10100013 }).snow).toBeUndefined();
    expect(sanitizeSpot({ ...base, city: 'ottawa', snow: 10100011 }).snow).toBeUndefined();
    expect(sanitizeSpot({ ...base, snow: 'x' }).snow).toBeUndefined();
    expect('snow' in sanitizeSpot(base)).toBe(false);
  });
});
