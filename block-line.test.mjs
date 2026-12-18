// A block's line after its street, on the card, the hover card, the share texts and the calendar's place: " · " and its cross
// streets where the block has them, the street alone where it has none (a city's segments.json `l` empty: 2,184 of Brisbane's
// 10,467 blocks, and 55 other cities' too). Until 2026-12-16 such a block read "Caxton Street ·", "Caxton Street (): sweeps" and
// "Caxton Street · " in a calendar event. Brisbane's generated page in a VM (lib/fixtures/city-page-vm.mjs).
import { describe, it, expect } from 'vitest';
import { cityPage, El, parse, words } from './lib/fixtures/city-page-vm.mjs';

// What the page shows for the first Caxton Street block with (or without) cross streets, on its first side
async function caxton(withCross) {
  const P = cityPage('brisbane', 'en');
  P.g.__all = await P.run('PLACE.load()');
  P.g.__with = withCross;
  const b = P.run('globalThis.__b = __all.find((b) => b.s === "Caxton Street" && !!b.l === __with)');
  P.run('drawSegments(PLACE.rowsOf(__b)); globalThis.__o = segCache.find((x) => String(x.group.cnn) === String(__b.c)); openSheet(__o.group, __o.side.key);');
  const box = (html) => parse(html, new El('div', {}, null));
  const card = words(box(P.els.sheetBody.innerHTML).querySelector('.wtxt'));
  const hover = words(box(P.run('previewHtml(__o.group, __o.side)')).querySelector('.tip-where'));
  // the share sheet and the calendars, caught where they leave the page
  const out = {};
  P.g.shareOut = (text) => { out.share = text; };
  P.g.open = (u) => { out.google = new URL(u).searchParams.get('location'); };
  P.g.Blob = class { constructor(parts) { out.ics = parts.join('').match(/^LOCATION:(.*)$/m)[1]; } };
  P.g.URL = { createObjectURL: () => '' };
  await P.els.shareBlockBtn.onclick();
  const block = out.share;
  P.els.parkShareBtn.onclick();
  P.run('openGoogleCal(__o.group.corridor, fmtLimits(__o.group.limits), { start: new Date(), end: new Date() }); downloadICS(__o.group.corridor, fmtLimits(__o.group.limits), { start: new Date(), end: new Date() });');
  return { b, card, hover, block, parked: out.share, google: out.google, ics: out.ics };
}

describe('a block\'s line after its street', () => {
  it('without cross streets: the street alone, no dot, no empty brackets', async () => {
    const s = await caxton(false);
    expect(s.b.l).toBe('');
    expect(s.card).toBe('Caxton Street');
    expect(s.hover).toBe('Caxton Street');
    expect(s.block).toMatch(/^Caxton Street: /);
    expect(s.parked).toMatch(/^I parked on Caxton Street, /);
    expect(s.google).toBe('Caxton Street');
    expect(s.ics).toBe('Caxton Street');
  });

  it('with cross streets: the street, a dot and its cross streets, as before', async () => {
    const s = await caxton(true);
    expect(s.b.l).toBe('Petrie Terrace - Weetman Street');
    expect(s.card).toBe('Caxton Street · Petrie Terrace to Weetman Street');
    expect(s.hover).toBe('Caxton Street · Petrie Terrace to Weetman Street');
    expect(s.block).toMatch(/^Caxton Street \(Petrie Terrace to Weetman Street\): /);
    expect(s.parked).toMatch(/^I parked on Caxton Street \(Petrie Terrace to Weetman Street\), /);
    expect(s.google).toBe('Caxton Street · Petrie Terrace to Weetman Street');
    expect(s.ics).toBe('Caxton Street · Petrie Terrace to Weetman Street');
  });
});
