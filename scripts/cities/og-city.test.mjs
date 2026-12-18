// The share card's screws (scripts/cities/og-city.mjs SCREWS): the plate's and the sign's screw sit at the top, in the middle, and
// where an accented capital of the line under one would sit under it (Lisbon's "PAGO ATÉ ÀS 19H": the É), that line moves down
// until the accent clears the screw. Every other card is drawn as before. Its script runs here in a VM on a card laid out by hand:
// each capital 8 px wide, the line centered under the screw, an accent 7 px above a capital's top.
import { describe, it, expect } from 'vitest';
import vm from 'node:vm';
import { SCREWS } from './og-city.mjs';

// a card's plate (100 px from the left, 200 across: its screw spans 195 to 205, its bottom at 66) and its sign (500 px, 260 across)
function card(plate, sign = 'NO PARKING') {
  const el = (box, lines, top) => {
    const parent = { getBoundingClientRect: () => box };
    const nodes = lines.map((t, l) => ({ data: t, line: l }));
    return { parentNode: parent, style: {}, nodes, x0: (t) => box.left + box.width / 2 - (t.length * 8) / 2, top };
  };
  const P = el({ left: 100, width: 200, top: 50 }, [plate], 58), S = el({ left: 500, width: 260, top: 40 }, sign.split('\n'), 50);
  const turned = [{ style: { transform: '' } }, { style: { transform: '' } }, { style: { transform: '' } }];
  const document = {
    fonts: { ready: Promise.resolve() },
    querySelectorAll: () => turned,
    querySelector: (s) => (s === '.plate .t' ? P : s === '.sign .s-no' ? S : null),
    createTreeWalker: (line) => { let i = 0; return { nextNode: () => line.nodes[i++] || null }; },
    createRange: () => {
      let at = null;
      return { setStart: (n, i) => { at = [n, i]; }, setEnd() {},
        getBoundingClientRect: () => { const [n, i] = at, line = n.line === 0 ? (P.nodes.includes(n) ? P : S) : S, x = line.x0(n.data) + i * 8, y = line.top + n.line * 40;
          return { left: x, right: x + 8, top: y, bottom: y + 28 }; } };
    },
    createElement: () => ({ getContext: () => ({ measureText: (ch) => ({ fontBoundingBoxDescent: 6, actualBoundingBoxAscent: /[\u0300-\u030f]/.test(ch.normalize('NFD')) ? 21 : 14 }) }) }),
  };
  const g = { document, NodeFilter: { SHOW_TEXT: 4 }, getComputedStyle: () => ({ font: '19px Anton' }) };
  vm.createContext(g);
  return { g, P, S, turned };
}
async function draw(plate, sign) {
  const c = card(plate, sign);
  vm.runInContext(SCREWS.replace(/<\/?script>/g, ''), c.g);
  await new Promise((r) => setTimeout(r, 0));
  return { plate: c.P.style.paddingTop || '', sign: c.S.style.paddingTop || '', transforms: c.turned.map((t) => t.style.transform) };
}

describe('the share card\'s screws never sit on an accent', () => {
  it('Lisbon\'s plate: the É under the screw, so the line moves down until it clears it (8 px); the sign stays', async () => {
    expect(await draw('Pago até às 19h', 'ESTACIONAMENTO\nTARIFADO')).toEqual({ plate: '8px', sign: '', transforms: ['', '', ''] });
  });
  it('an accent away from the screw changes nothing: Paris\'s "jusqu’à", Barcelona\'s "Àrea", Malmö\'s "Miljö"', async () => {
    expect(await draw('Payant jusqu’à 20 h', 'PAYANT')).toMatchObject({ plate: '', sign: '' });
    expect(await draw('De pago hasta 20 h', 'ÀREA\nVERDA')).toMatchObject({ plate: '', sign: '' });
    expect(await draw('Parkera till den 24:e kl. 8', 'MILJÖPARKERING')).toMatchObject({ plate: '', sign: '' });
  });
  it('the sign\'s first line too, and only its first: an accent under the screw on the next line is clear of it', async () => {
    expect(await draw('Park until Mon 8 am', 'DÉJÀ\nPAYANT')).toMatchObject({ plate: '', sign: '8px' });
    expect(await draw('Park until Mon 8 am', 'PAYANT\nDÉJÀ')).toMatchObject({ plate: '', sign: '' });
  });
});
