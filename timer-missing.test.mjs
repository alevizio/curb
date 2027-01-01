// The parking timer's code in index.html with lib/curb-timer.js not loaded (a dropped network, the page answered from the
// service worker's cache, the script not): the sheet must still open, without a timer, and the Sweep alerts panel too.
// Before, timerHtml called curbTimer and the ReferenceError stopped openSheet at syncCarPick.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const HTML = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const slice = (from, to) => {
  const a = HTML.indexOf(from), b = HTML.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('not found: ' + from);
  return HTML.slice(a, b + to.length);
};
const SYNC = slice('function syncTimer(){', '\n}');
const AP = slice('function apTimer(){', '\n}');

function page(timer) {
  const els = { timerSlot: { innerHTML: 'x' }, timerLow: { hidden: false }, timerLowBody: { innerHTML: 'x' } };
  const g = {
    window: {}, CITY: 'sf', LIMITS: {}, CAR: {}, TMR: { sheet: { cnn: 1, key: 'L' } },
    document: { getElementById: (id) => els[id] || null, querySelector: () => null },
    savedTimer: () => timer, timerHere: () => true, loadLimits() {},
    timerHtml: () => { throw new ReferenceError('curbTimer is not defined'); },
    esc: (s) => String(s), alertLabel: () => 'Guerrero St', fmtLimits: (s) => s, ICONS: { bell: '' }, cityLabel: (c) => c,
  };
  g.window = g;
  vm.createContext(g);
  vm.runInContext(SYNC + '\n' + AP, g);
  return { g, els };
}

describe('the parking timer without lib/curb-timer.js', () => {
  it('syncTimer draws no timer and does not throw', () => {
    const { g, els } = page(null);
    expect(() => g.syncTimer()).not.toThrow();
    expect(els.timerSlot.innerHTML).toBe('');
    expect(els.timerLow.hidden).toBe(true);
  });
  it('the alerts panel leaves a running timer out instead of throwing', () => {
    const { g } = page({ endsISO: new Date(Date.now() + 36e5).toISOString(), corridor: 'Guerrero St' });
    expect(g.apTimer()).toBe('');
  });
});
