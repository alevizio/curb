// The welcome card's key ("How CURB works", opened by the logo) on a city page with no sweeping (a city of kinds of curb whose rules
// are paid, time limited or no parking hours: Lisbon, Barcelona, Paris, Amsterdam): the rows the bottom bar's legend shows on that
// page, in its words and colors (scripts/cities/city-page.mjs legendKey), never the sweeping words ("sweeps soon", which Lisbon's
// Portuguese read as "limpeza em breve"). The legend is read by the page's own code: its rows and their order from the page, which
// show from what the page's legend code makes of the city's data, run in a VM (lib/fixtures/city-page-vm.mjs). Every other page
// keeps index.html's key (Toronto's and Buffalo's "no parking soon").
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { cityPage, El, parse, words } from './lib/fixtures/city-page-vm.mjs';
import './lib/city-configs.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const KEY = /<div class="wkey">\n([\s\S]*?)\n  <\/div>/;
const keyRows = (html) => [...html.match(KEY)[1].matchAll(/<span class="k"><i style="background:var\((--[\w-]+)\)"><\/i>([^<]+)<\/span>/g)].map((m) => [m[1], m[2]]);
const ids = Object.keys(globalThis.CITY_CONFIGS).filter((id) => existsSync(new URL(`./${id}.html`, import.meta.url)));
const sweepless = (id) => {
  const c = JSON.parse(read(`./data/${id}/city.json`)), data = JSON.parse(read(`./data/${id}/segments.json`));
  return !!c.kinds && !data.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => !(r[5] & (4 | 32 | 128 | 512)))));
};

// The rows the page's bottom bar legend shows: its curb colors (the legend's buttons) and kinds (the spans initMapBar adds), in
// order, each shown as the page's legend code decides from the city's rows
async function legendRows(id) {
  const html = read(`./${id}.html`), P = cityPage(id, 'en');
  const code = html.match(/PLACE\.load\(\)\.then\(bs=>\{(const has=new Set\(\);for\(const b of bs\)for\(const r of PLACE\.rowsOf\(b\)\)has\.add\(.*\);)\n\s*(const show=\{.*\};)\n/);
  const { has, show } = await P.run(`PLACE.load().then(bs=>{${code[1]}${code[2]}return {has:[...has],show};})`);
  const colors = [...html.match(/<div class="legend2"[^>]*>([\s\S]*?)<\/div>/)[1].matchAll(/data-st="(\w+)"[^>]*><i style="background:var\((--[\w-]+)\)"><\/i>([^<]+)/g)]
    .filter((m) => show[m[1]]).map((m) => [m[2], m[3]]);
  const kinds = [...html.match(/insertAdjacentHTML\('beforeend','(<span class="lst on" data-kind=[^']*)'\)/)[1].matchAll(/data-kind="(\w+)"><i style="background:var\((--[\w-]+)\)"><\/i>([^<]+)/g)]
    .filter((m) => has.includes(m[1])).map((m) => [m[2], m[3]]);
  return [...colors, ...kinds];
}

describe('the welcome card\'s key', () => {
  const none = ids.filter(sweepless);
  it('finds the cities with no sweeping: every city of kinds of curb but Sydney, whose Chatswood has sweeping bans', () => {
    expect(none).toEqual(expect.arrayContaining(['lisbon', 'barcelona', 'madrid', 'paris', 'amsterdam', 'brussels', 'copenhagen', 'brisbane', 'perth']));
    expect(none).not.toContain('sydney');
    expect(none).not.toContain('chicago');
  });
  for (const id of none) it(`${id}: no sweeping, so the key is the bottom bar's legend, in its words and colors`, async () => {
    const key = keyRows(read(`./${id}.html`));
    expect(key.length).toBeGreaterThan(0);
    expect(key).toEqual(await legendRows(id));
    expect(key.map(([, w]) => w).join(' ')).not.toMatch(/sweep|move it/i);
  });
  it('every page with sweeping keeps index.html\'s key, byte for byte (a page of no parking rules says "no parking soon")', () => {
    const own = read('./index.html').match(KEY)[0];
    for (const id of ids.filter((x) => !sweepless(x))) {
      const k = read(`./${id}.html`).match(KEY)[0];
      expect([own, own.replace('sweeps soon', 'no parking soon')], id).toContain(k);
    }
  });
  it('Lisbon reads it in Portuguese as the legend does, with no word of sweeping ("limpeza")', async () => {
    const P = cityPage('lisbon', 'pt'), body = new El('body', {}, null);
    const key = parse(read('./lisbon.html').match(KEY)[0], new El('div', {}, body));
    body.childNodes.push(key);
    P.translate(body);
    expect(words(key)).toBe('Agora Pago Nunca');
  });
});
