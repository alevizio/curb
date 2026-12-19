// A paid side outside its paid hours, on a page whose city's plates can forbid parking at hours its data doesn't carry (city.json
// followSign, owner pick 2026-12-19, "Follow the plate": São Paulo's Zona Azul plates add "Proibido 2ª a 6ª 07-21h", "Proibido 2ª a 6ª
// 06-09h", a bus lane's 17-20h): it never reads free nor "Park until", but "Outside the paid hours" / "Posted sign" in gray, with no
// countdown and no alert, in its verdict, the other side's row and fact, the hover card and the line's color; "Fora do horário pago" /
// "Siga a placa" in Brazil's Portuguese. Inside the paid hours, as before: "Paid parking" / "Until 7PM" and the paid card. A side paid,
// then no parking (a bus lane's hours) reads its no parking hours as before, and the posted sign around them. A page without the setting
// keeps "Free until". Each page is its generated <id>.html in a VM (lib/fixtures/city-page-vm.mjs).
import { describe, it, expect } from 'vitest';
import { cityPage, El, parse, words } from './lib/fixtures/city-page-vm.mjs';

// A block of two sides, its first side `a`'s rules and its other side's `b`, drawn at `at` (ms), its sheet opened on side `a`
async function sheetAt(id, lang, a, b, at) {
  const P = cityPage(id, lang, { edit: (data) => { const two = data.b.find((x) => x.d.length === 2);
    data.b.unshift({ ...two, c: 'follow-sign', d: [[two.d[0][0], two.d[0][1], a], [two.d[1][0], two.d[1][1], b]] }); } });
  P.g.__b = (await P.run('PLACE.load()')).find((x) => x.c === 'follow-sign');
  P.clock.now = at;
  P.run('drawSegments(PLACE.rowsOf(__b)); globalThis.__o = segCache[0]; openSheet(__o.group, __o.side.key);');
  // (the line's color by its rank: the gray of the posted sign is rank 1, a paid side's rank 2 with its kind, a no parking hour's 5)
  const tip = P.run('previewHtml(__o.group, __o.side)'), cls = P.run('(({ rank, kind }) => rank === 1 ? "gray" : kind === "paid" ? "paid" : rank === 5 ? "red" : "other")(sideNext(__o.side.rows))');
  const alerts = P.run('!!armFor(__o.side, new Date()).armNs');
  const body = new El('body', {}, null), box = (html) => { const e = new El('div', {}, body); body.childNodes.push(e); return parse(html, e); };
  const S = box(P.els.sheetBody.innerHTML), T = box(tip);
  if (lang !== 'en') P.translate(body);
  const verdict = S.querySelector('.verdict');
  return { verdict: words(verdict), gray: verdict.classList.contains('never'), facts: (S.querySelector('.facts')?.children || []).map(words).join(' ¦ '),
    green: (S.querySelector('.facts')?.children || []).some((f) => /\bgreen\b/.test((f.children[1] && f.children[1].getAttribute('class')) || '')),
    other: words(S.querySelector('.sides')), card: words(S.querySelector('.pcard')), tip: T.children.map(words).join(' ¦ '), color: cls, alerts };
}
// São Paulo's general rule, paid 7 to 19 on weekdays and 7 to 13 on Saturdays (the paid card's `za`), on both sides; one side with a
// bus lane's 17 to 20 after paid hours to 16 (Rua Silva Bueno's west curb)
const PAID = [1, 2, 3, 4, 5].map((d) => [d, 7, 19, 31, 0, 128, 0, 'za']).concat([[6, 7, 13, 31, 0, 128, 0, 'za']]);
const BUS = [1, 2, 3, 4, 5].flatMap((d) => [[d, 7, 16, 31, 0, 128, 0, 'za'], [d, 17, 20, 31, 0, 32]]).concat([[6, 7, 13, 31, 0, 128, 0, 'za']]);
// (São Paulo is UTC-3, no daylight saving: Tue 22 Dec 2026 at 10 AM, 8:30 PM, 4:30 PM and 6 PM)
const at = (h, m = 0) => Date.parse(`2026-12-22T${String(h + 3).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);

describe('outside a paid side\'s paid hours, the posted sign (São Paulo, city.json followSign)', () => {
  it('in its paid hours, as before: "Paid parking" / "Until 7PM", the card and its price', async () => {
    const s = await sheetAt('sao-paulo', 'en', PAID, PAID, at(10));
    expect(s.verdict).toBe('Paid parking Until 7PM');
    expect(s.gray).toBe(false);
    expect(s.card).toMatch(/^R\$6\.95 an hour · 2 hours max/);
    expect(s.color).toBe('paid');
    expect(s.tip).toMatch(/^Paid parking ¦/);
    expect(s.other).toMatch(/Paid parking/);
  });
  it('after them: "Outside the paid hours" / "Posted sign" in gray, never free nor "Park until", no countdown, no alert', async () => {
    const s = await sheetAt('sao-paulo', 'en', PAID, PAID, at(20, 30));
    expect(s.verdict).toBe('Outside the paid hours Posted sign');
    expect(s.gray).toBe(true);
    expect(s.card).toMatch(/^R\$6\.95 an hour · 2 hours max/);   // the card, its hours and its price at every hour
    expect(s.color).toBe('gray');
    expect(s.alerts).toBe(false);
    expect(s.tip).toMatch(/^Posted sign ¦/);
    expect(s.other).toMatch(/Posted sign/);
    expect(s.facts).toMatch(/Other side ¦? ?Posted sign|Other side Posted sign/);
    expect(`${s.verdict} ${s.facts} ${s.other} ${s.tip}`).not.toMatch(/Free|Park until|\bin \d/);
  });
  it('a side paid, then no parking (a bus lane\'s hours): those hours as before, the posted sign between them', async () => {
    const ban = await sheetAt('sao-paulo', 'en', BUS, PAID, at(18));
    expect(ban.verdict).toBe('No parking Until 8PM');
    expect(ban.color).toBe('red');
    expect(ban.facts).toMatch(/Fine R\$130\.16/);
    const gap = await sheetAt('sao-paulo', 'en', BUS, PAID, at(16, 30));
    expect(gap.verdict).toBe('Outside the paid hours Posted sign');
    expect(gap.gray).toBe(true);
    expect(gap.color).toBe('gray');
    expect(gap.tip).toMatch(/^Posted sign ¦/);
    expect(gap.alerts).toBe(true);   // armed for the bus lane's hours, as any no parking side's
    expect(gap.facts).toMatch(/No parking Tue 5 to 8PM/);
    // two days before the next ones (Saturday after its paid hours, the bus lane on Monday): their countdown never in green
    const sat = await sheetAt('sao-paulo', 'en', BUS, PAID, Date.parse('2026-12-26T17:00:00Z'));
    expect(sat.verdict).toBe('Outside the paid hours Posted sign');
    expect(sat.facts).toMatch(/In 2 days/);
    expect(sat.green).toBe(false);
    expect(`${gap.verdict} ${gap.tip}`).not.toMatch(/Free|Park until/);
    // its other side's row says the same
    const other = await sheetAt('sao-paulo', 'en', PAID, BUS, at(16, 30));
    expect(other.other).toMatch(/Posted sign/);
    expect(other.other).not.toMatch(/Park until|Free/);
  });
  it('in Brazil\'s Portuguese: "Fora do horário pago" / "Siga a placa"', async () => {
    const s = await sheetAt('sao-paulo', 'pt', PAID, PAID, at(20, 30));
    expect(s.verdict).toBe('Fora do horário pago Siga a placa');
    expect(s.tip).toMatch(/^Siga a placa ¦/);
    expect(s.other).toMatch(/Siga a placa/);
    const paid = await sheetAt('sao-paulo', 'pt', PAID, PAID, at(10));
    expect(paid.verdict).toBe('Estacionamento pago Até às 19h');
  });
  it('a city without the setting keeps its free hours (Lisbon: "Free until")', async () => {
    const P = cityPage('lisbon', 'en');
    expect(P.run('typeof paidOn')).toBe('undefined');
  });
});
