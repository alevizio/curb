#!/usr/bin/env node
// Lisbon (Lisboa, Portugal) for CURB, public since 2026-12-15 (research in docs/multi-city/lisbon.md), in European Portuguese
// (lib/i18n-pt.js, 'pt-PT'). Builds data/lisbon/ from:
//
//   1. EMEL's "Lugares de estacionamento na via pública para residentes ou público em geral" (dados.emel.pt, CC BY-SA, EMEL, the
//      City's parking company): 11,979 lines drawn along the curb of the paid zones (ZEDL) and the historic quarters' restricted
//      access zones (ZAAC), each with its street, type (tipologia: Tarifado, Residente, Tarifado + Residente noturno), hours
//      (horario), parish (freguesia), zone (zonaNr), tariff (produto) and number of spaces.
//   2. OpenStreetMap (ODbL) for the street centerlines: a block is an OSM road cut at every junction, its id the OSM nodes at its
//      two ends. Each EMEL line is cut into 5 m pieces, each piece put on the nearest block of its street, on the side it lies.
//      data/lisbon/segments.json is a derived database of OpenStreetMap and of EMEL's lines (its _meta says so).
//   3. Portugal's public holidays and Lisbon's own (13 June, Santo António), computed.
//
// The rules (docs/multi-city/lisbon.md): the Regulamento Geral de Estacionamento e Paragem na Via Pública (Boletim Municipal,
// 30 December 2020), art. 8: paid « de segunda-feira a sexta-feira, exceto feriados, das 9h00 às 19h00 », its Annex V the streets
// paid to 1 AM and on Saturday mornings; art. 16: at most 2 hours in the red and brown tariffs, 4 in the green and yellow;
// EMEL's tariffs page (the prices since 4 August 2026, its chart): green €0.85, yellow €1.25, red €1.70, brown €2.10 an hour,
// the daily ticket €2.15 (green) and €3.15 (yellow). A residents' curb is theirs at every hour. A curb paid by day and residents'
// only at night ("Tarifado + Residente noturno", "2ª A 6ª 9-19H E RESIDENTES 19-9H") is paid in its hours and the residents' every
// night, weekends and holidays included, as its signs read (no days on the residents' plate): free by day on weekends and holidays.
// The page's "paid, then residents only" view (owner pick 2026-12-15, Valencia's orange zone's). Left out, with the reason in report.json:
// the ZAAC (the historic quarters' restricted car access zones, RGEPVP art. 17) and a line whose hours aren't EMEL's usual ones. A
// side whose lines cover only part of its block is drawn only along them, its block cut into pieces (sideSpans, cutsOf).
//
// Run: node scripts/cities/lisbon.mjs [--refresh]   (inputs cached in private/cache/lisbon/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ws, r6, tally, easter, projector, lenOf, compass, blocksOf, piecesOf, cacheIn, fetchRetry, overpass } from './france.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/lisbon/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/lisbon/';
const log = (...a) => console.error('[lisbon]', ...a);
const cached = cacheIn(CACHE, log);

const OSM_BOX = '38.688,-9.218,38.799,-9.088';   // the lines (38.692 to 38.795, -9.214 to -9.092), a little wider
const API = 'https://dados.emel.pt/api/3/action/datastore_search?resource_id=e7c83496-2e88-4926-81b6-422fa6a089e7&limit=20000';
export const SOURCES = {
  lines: { url: API, file: 'emel-lines.json', page: 'https://dados.emel.pt/dataset/regulatedandresidentsparkingspaces' },
  osm: { file: 'osm-ways.json', page: 'https://www.openstreetmap.org/copyright' },
};
// EMEL's and the City's pages behind the rules (read 15 December 2026)
export const PAGES = {
  tariffs: 'https://www.emel.pt/pt/onde-estacionar/via-publica/tarifarios/',
  tariffChart: 'https://www.emel.pt/fotos/editor2/imagem_tarifario_low.png',
  rules: 'https://www.emel.pt/fotos/legislacao/bm_5%C2%BAsupl_regulamento_emel_e_anexos_30_12_2020_5860625706018458d6913f.pdf',
  law: 'https://www.emel.pt/pt/a-emel/legislacao-e-regulamentacao/',
  towFees: 'https://www.emel.pt/fotos/legislacao/taxas_de_bloqueamento_27022026_44589882769a196ba580f3.pdf',
  code: 'https://www.emel.pt/fotos/legislacao/codigo_da_estrada_148921037459d3bcaa45e9e.pdf',
  holidays: 'https://diariodarepublica.pt/dr/legislacao-consolidada/lei/2009-34546475-49761875',
  odbl: 'https://opendatacommons.org/licenses/odbl/1-0/',
};

// ---------- a line's rule ---------------------------------------------------------------------------------------------------

// EMEL's tariffs since 4 August 2026 (its tariffs page's chart, PAGES.tariffChart): the price an hour and the longest stay
// (RGEPVP art. 16), and the daily ticket's price where a zone's meters sell one
export const TARIFFS = {
  verde: { rate: '€0.85', max: 240, en: 'Green' },
  amarela: { rate: '€1.25', max: 240, en: 'Yellow' },
  vermelha: { rate: '€1.70', max: 120, en: 'Red' },
  castanha: { rate: '€2.10', max: 120, en: 'Brown' },
};
export const DAILY = { verde: '€2.15', amarela: '€3.15' };
export const PRICES_CHECKED = '2026-12-15';   // when TARIFFS and DAILY were last read against EMEL's page (lisbon.test.mjs)

const MON_FRI = [1, 2, 3, 4, 5];
/**
 * EMEL's hours ("2ª A 6ª 9-19H", "2ª A 6ª 9-1H DIA SEGUINTE | SAB. 9-13H", "24 HORAS") → { windows: [{ days, from, to }] } for a
 * paid curb, { always: true } for "24 HORAS", its paid windows and `night` for a curb that is residents' only at night ("2ª A 6ª
 * 9-19H E RESIDENTES 19-9H": paid weekdays 9 to 19, then the residents'; "9-1H E RESIDENTES 1-9H" to 1 AM), or null when
 * unreadable. A window ending "DIA SEGUINTE" (the next day) crosses midnight: to < from.
 */
export function hoursOf(horario) {
  const h = ws(horario).toUpperCase();
  if (/^24 ?H(ORAS)?$/.test(h)) return { always: true };
  if (/RESIDENTES/.test(h)) {
    const m = /^2ª A 6ª 9-(19|1)H E RESIDENTES (19|1)-9H$/.exec(h);   // the residents' night begins when the paid hours end
    return m && m[1] === m[2] ? { windows: [{ days: MON_FRI, from: 9, to: +m[1] }], night: true } : null;
  }
  const windows = [];
  for (const part of h.split('|').map((s) => s.trim())) {
    let m = /^2ª A 6ª (\d{1,2})-(\d{1,2})H( DIA SEGUINTE)?$/.exec(part);
    if (m) { const from = +m[1], to = +m[2]; if ((to < from) !== !!m[3]) return null; windows.push({ days: MON_FRI, from, to }); continue; }
    m = /^SAB\. (\d{1,2})-(\d{1,2})H$/.exec(part);
    if (m && +m[2] > +m[1]) { windows.push({ days: [6], from: +m[1], to: +m[2] }); continue; }
    return null;
  }
  return windows.length ? { windows } : null;
}
/** EMEL's product ("Tarifa Vermelha", "Bilhete Diário Tarifa Verde", "Tarifa Amarela + Residente Noturno", "Exclusivo para
 *  residentes") → { tariff, daily } or {}. */
export function tariffOf(produto) {
  const p = ws(produto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const m = /^(bilhete diario )?tarifa (verde|amarela|vermelha|castanha)( \+ residente noturno)?$/.exec(p);
  return m && !(m[1] && m[3]) ? { tariff: m[2], daily: !!m[1] } : {};
}
/**
 * One EMEL line → what the map makes of it: { use: 'paid', tariff, daily, hours, zone } (a paid curb), the same with use 'night'
 * (paid by day, residents' only at night), { use: 'residents' } (a curb for the zone's residents at every hour), or { use, why }
 * for a line left out: 'zaac' (a restricted access zone) or 'odd' (hours or a product this build doesn't read).
 */
export function useOf(row) {
  const tip = ws(row.tipologia), zone = ws(row.zonaNr), h = hoursOf(row.horario);
  if (ws(row.zonaTipo) === 'ZAAC') return { use: 'zaac', why: 'restricted car access zone (ZAAC, RGEPVP art. 18): entering and parking paid by its own tariff, 4 hours a day at most' };
  if (tip === 'Residente') return h && h.always ? { use: 'residents', zone } : { use: 'odd', why: `residents' hours "${row.horario}"` };
  if (tip !== 'Tarifado' && tip !== 'Tarifado + Residente noturno') return { use: 'odd', why: `type "${row.tipologia}"` };
  // (two rows typed Tarifado name the residents' nights in their hours and product: theirs too)
  const night = tip !== 'Tarifado' || !!(h && h.night) || /noturno/i.test(ws(row.produto)), use = night ? 'night' : 'paid', t = tariffOf(row.produto);
  if (!t.tariff || (t.daily && !DAILY[t.tariff])) return { use: 'odd', why: `product "${row.produto}"` };
  if (!h || !h.windows) return { use: 'odd', why: `paid hours "${row.horario}"` };
  return { use, ...t, hours: ws(row.horario).toUpperCase(), zone };
}

/** EMEL's rows → its lines: the rows sharing a line and a rule (type, product, hours, zone) once, their spaces summed. */
export function sectionsOf(rows) {
  const by = new Map();
  for (const r of rows) {
    const k = [JSON.stringify(r.coordenadas), ws(r.tipologia), ws(r.produto), ws(r.horario), ws(r.zonaNr), ws(r.zonaTipo)].join('|');
    if (by.has(k)) by.get(k).lugarQTD = (+by.get(k).lugarQTD || 0) + (+r.lugarQTD || 0);
    else by.set(k, { ...r });
  }
  return [...by.values()];
}

// ---------- the rule tuples (docs/multi-city/city-build.md) ---------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, NO_PARKING: 32, PAID: 128, PERMIT: 256 };
/** A paid curb's rules: one a day and window (flag 128: holidays stop them), its rate named at rule[7]. */
export const paidRules = (hours, key) => hoursOf(hours).windows.flatMap((w) => w.days.map((d) => [d, w.from, w.to, 31, 0, FLAG.PAID, 0, key]))
  .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
/** A residents' curb: theirs at every hour, holidays too (seven all-day rules, flag 1 | 32 | 256: "Permit holders only"). */
export const residentRules = () => [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | FLAG.PERMIT]);
/** A curb paid by day and residents' only at night ("2ª A 6ª 9-19H E RESIDENTES 19-9H"): its paid rules, then the residents' every
 *  night from the end of its paid hours to 9 AM, weekends and holidays included (permit rules, flag 1 | 32 | 256, split at
 *  midnight). Its signs read so: "PAGO DE SEGUNDA A SEXTA FEIRA DAS 9.00H ÀS 19.00H", then "EXCLUSIVO A RESIDENTES COM DÍSTICO DA
 *  ZONA DAS 19.00H ÀS 9.00H", no days (Street View: Rua Luciano Cordeiro, June 2026; Rua Carlos Ribeiro, April 2026). By day on a
 *  weekend or a holiday it is free: no rule. */
export function nightRules(hours, key) {
  const RES = FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | FLAG.PERMIT, end = hoursOf(hours).windows[0].to;
  const nights = [0, 1, 2, 3, 4, 5, 6].flatMap((d) => (end > 9 ? [[d, end, 24, 31, 0, RES], [d, 0, 9, 31, 0, RES]] : [[d, end, 9, 31, 0, RES]]));
  return [...paidRules(hours, key), ...nights];
}
/** The paid card's entry for a tariff in a zone: the price an hour and the longest stay, or the daily ticket's price; the zone. */
export function paidEntry(tariff, daily, zone) {
  const T = TARIFFS[tariff], z = zone ? ` · zone ${zone}` : '';
  return daily ? { zone: `${T.en} tariff, daily ticket: ${DAILY[tariff]} a day${z}` } : { rate: T.rate, max: T.max, zone: `${T.en} tariff${z}` };
}
export const paidKey = (tariff, daily, zone) => `${daily ? 'd' : ''}${tariff}-${zone || '0'}`;

// ---------- street names ------------------------------------------------------------------------------------------------------

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[’'.]/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim();
// Portuguese street words and articles, left out when EMEL's name ("Rua Rodrigues Sampaio", "Av. da República") meets OSM's
const GENERIC = new Set(['RUA', 'R', 'AVENIDA', 'AV', 'TRAVESSA', 'TV', 'TRAV', 'CALCADA', 'CC', 'LARGO', 'LG', 'PRACA', 'PC', 'PCA', 'ESTRADA', 'EST',
  'BECO', 'ALAMEDA', 'AL', 'PRACETA', 'AZINHAGA', 'CAMINHO', 'ESCADINHAS', 'PATIO', 'VILA', 'QUINTA', 'RUELA', 'CALCADINHA', 'ROTUNDA', 'IMPASSE',
  'DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'D']);
export const nameKey = (s) => plain(s).split(' ').filter((w) => w && !GENERIC.has(w)).join(' ');

// ---------- each piece on its block side ----------------------------------------------------------------------------------------

/**
 * A grid of the blocks' segments, and `near(m, dir, key)`: the block whose line lies nearest the point `m` (metres), within `maxD`
 * m for one of the street `key`, `maxOther` m for another street, running within acos(cosMin) of `dir`. → { b, d, t (metres along
 * the block from its first node), off (+ left, - right looking along the block), named } or null.
 */
export function blockIndex(xy, blocks, CELL = 50) {
  const cell = (v) => Math.floor(v / CELL), grid = new Map();
  for (const b of blocks) {
    const p = b.coords.map(xy); b.key = nameKey(b.name); b.len = lenOf(p);
    let run = 0;
    for (let i = 1; i < p.length; i++) {
      const [x1, y1] = p[i - 1], [x2, y2] = p[i], at = run;
      run += Math.hypot(x2 - x1, y2 - y1);
      for (let cx = cell(Math.min(x1, x2)) - 1; cx <= cell(Math.max(x1, x2)) + 1; cx++)
        for (let cy = cell(Math.min(y1, y2)) - 1; cy <= cell(Math.max(y1, y2)) + 1; cy++) {
          const k = cx + ',' + cy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([x1, y1, x2, y2, b, at]);
        }
    }
  }
  function near(m, dir, key, { maxD = 30, maxOther = 10, cosMin = 0.8 } = {}) {
    let best = null;
    for (const [x1, y1, x2, y2, b, at] of grid.get(cell(m[0]) + ',' + cell(m[1])) || []) {
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      if (!l2) continue;
      if (dir && Math.abs((dx * dir[0] + dy * dir[1]) / Math.sqrt(l2)) < cosMin) continue;
      const s = Math.max(0, Math.min(1, ((m[0] - x1) * dx + (m[1] - y1) * dy) / l2)), d = Math.hypot(m[0] - x1 - s * dx, m[1] - y1 - s * dy);
      const named = !!key && b.key === key;
      if (d > (named ? maxD : maxOther)) continue;
      const score = d + (named ? 0 : 100);
      if (!best || score < best.score) best = { score, b, d, named, t: at + s * Math.sqrt(l2), off: (dx * (m[1] - y1) - dy * (m[0] - x1) > 0 ? 1 : -1) * d };
    }
    return best;
  }
  return { near };
}

/** The key of `o` with the most metres (ties by name, so every build picks the same). */
const topOf = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';

export const MIN_M = 5;          // a side's rule needs one space's worth of curb
export const MIN_SHARE = 0.25;   // and its lines along a quarter of the block (less the corners), or MIN_OWN m
export const MIN_OWN = 30;
/**
 * A side's lengths by use (and, for paid and night lines, by tariff, hours and zone: `len.night` for the night lines' own) → its
 * rule, or { skip }: the use with the most curb, kept when it has MIN_M m and covers MIN_SHARE of the block's curb or MIN_OWN m
 * (two residents' spaces don't make a 200 m block residents' only); a side whose most curb is left out (ZAAC) is left out.
 */
export function sideRule(len, blockLen) {
  const uses = Object.entries(len.use).sort((a, b) => b[1] - a[1]);
  if (!uses.length) return { skip: 'no lines' };
  const [use, own] = uses[0];
  if (own < MIN_M) return { skip: 'less than one space of curb' };
  if (own < MIN_OWN && own < MIN_SHARE * Math.max(blockLen - 20, blockLen / 2)) return { skip: 'a few spaces on a long block' };
  if (use === 'zaac' || use === 'odd') return { skip: `mostly ${use}` };
  if (use === 'residents') return { use, rules: residentRules() };
  // a paid side: its tariff (by length), then that tariff's hours and zone; a side paid by day and residents' only at night the
  // same from its night lines, then the residents' hours around them
  const by = use === 'night' ? len.night : len;
  const tk = topOf(by.tariff), [tariff, d] = tk.split('|'), daily = d === 'd';
  const hours = topOf(by.hours[tk]), zone = topOf(by.zone[tk]);
  const key = paidKey(tariff, daily, zone);
  return { use, tariff, daily, zone, key, share: by.tariff[tk] / Object.values(by.tariff).reduce((a, b) => a + b, 0),
    rules: use === 'night' ? nightRules(hours, key) : paidRules(hours, key) };
}

export const WHOLE = 0.6;   // a side whose own lines cover less of its curb than this is drawn only along them
export const GAP = 10;      // lines this close (a driveway, a corner's two spaces) draw as one stretch
export const SNAP = 5;      // one space: a stretch ends at the block's end when it stops within it, and is never shorter
/** Stretches [t0, t1] along a block (metres from its first node) clipped to it, sorted and joined where they overlap or lie
 *  within `gap` m of each other. */
export function spansOf(stretches, len, gap = GAP) {
  const out = [];
  for (const [a, b] of stretches.map(([p, q]) => [Math.max(0, p), Math.min(len, q)]).filter(([p, q]) => q > p).sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + gap) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  return out;
}
/** Where a kept side is drawn: all its block when its own lines cover WHOLE of its curb or more (the block less 20 m of corners,
 *  at least half of it, as sideRule measures), else only along them (EMEL's 40 m of Rua Garcia da Orta's 120 m north side, no
 *  stopping past them), so the map never shows a rule far past the end of EMEL's lines. */
export function sideSpans(stretches, len) {
  const own = spansOf(stretches, len, 0).reduce((t, [a, b]) => t + b - a, 0);
  if (own >= WHOLE * Math.max(len - 20, len / 2)) return [[0, len]];
  return spansOf(spansOf(stretches, len).map(([a, b]) => {
    if (a < SNAP) a = 0;
    if (len - b < SNAP) b = len;
    return b - a >= SNAP ? [a, b] : b === len ? [Math.max(0, len - SNAP), len] : [a, Math.min(len, a + SNAP)];
  }), len, 0);
}
/** Where a block is cut for its sides' stretches: its ends and the stretches' ends, no two cuts within SNAP of each other. */
export function cutsOf(len, spans) {
  const cuts = [0];
  for (const x of [...new Set(spans.flat())].sort((p, q) => p - q)) if (x - cuts[cuts.length - 1] >= SNAP && len - x >= SNAP) cuts.push(x);
  return [...cuts, len];
}
/** The part of a line (lon/lat points) from `a` to `b` metres along it. */
export function sliceLine(xy, coords, a, b) {
  const p = coords.map(xy), out = [];
  const at = (i, f) => [coords[i - 1][0] + f * (coords[i][0] - coords[i - 1][0]), coords[i - 1][1] + f * (coords[i][1] - coords[i - 1][1])];
  let run = 0;
  for (let i = 1; i < p.length && run < b; i++) {
    const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), s0 = run;
    run += d;
    if (!d || run <= a) continue;
    if (!out.length) out.push(at(i, Math.max(0, (a - s0) / d)));
    out.push(run <= b ? coords[i] : at(i, (b - s0) / d));
  }
  return out;
}

/** The cross streets at each block's two ends: the other named roads through each end node (its own street, by name key, left
 *  out). → Map(block → [name at its first end, name at its last]). */
export function crossNames(blocks) {
  const at = new Map();
  for (const b of blocks) for (const n of b.ends) { if (!at.has(n)) at.set(n, []); at.get(n).push(b); }
  const pick = (b, n) => [...new Set((at.get(n) || []).filter((o) => o !== b && o.name && nameKey(o.name) !== nameKey(b.name)).map((o) => o.name))].sort()[0] || '';
  return new Map(blocks.map((b) => [b, [pick(b, b.ends[0]), pick(b, b.ends[1])]]));
}

// ---------- Portugal's holidays (Código do Trabalho, art. 234) and Lisbon's (13 June) ------------------------------------------

const pad = (n) => String(n).padStart(2, '0');
const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** { "2026-06-13": "St Anthony's Day", ... }: the thirteen national holidays (Good Friday, Easter, Corpus Christi move with
 *  Easter) and the City's own, 13 June, in English (lib/i18n-pt.js names them in Portuguese). */
export function holidaysOf(years) {
  const out = {};
  for (const y of years) {
    const [mo, da] = easter(y), e = `${y}-${pad(mo)}-${pad(da)}`;
    Object.assign(out, {
      [`${y}-01-01`]: 'New Year\'s Day', [shift(e, -2)]: 'Good Friday', [e]: 'Easter Sunday', [`${y}-04-25`]: 'Freedom Day',
      [`${y}-05-01`]: 'Labour Day', [shift(e, 60)]: 'Corpus Christi', [`${y}-06-10`]: 'Portugal Day', [`${y}-06-13`]: 'St Anthony\'s Day',
      [`${y}-08-15`]: 'Assumption Day', [`${y}-10-05`]: 'Republic Day', [`${y}-11-01`]: 'All Saints\' Day',
      [`${y}-12-01`]: 'Restoration of Independence', [`${y}-12-08`]: 'Immaculate Conception', [`${y}-12-25`]: 'Christmas Day',
    });
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

// ---------- build ------------------------------------------------------------------------------------------------------------

const xy = projector(38.725, -9.15);   // metres around the Marquês de Pombal

async function main() {
  const refresh = process.argv.includes('--refresh');
  const api = JSON.parse(await cached(SOURCES.lines.file, async () => (await fetchRetry(API, {}, { log })).text(), refresh));
  const rows = (api.result && api.result.records) || [];
  const osm = JSON.parse(await cached(SOURCES.osm.file, () => overpass(OSM_BOX, log), refresh));
  if (rows.length < 10000 || rows.length !== api.result.total
    || !['localizacao', 'coordenadas', 'tipologia', 'horario', 'freguesia', 'zonaNr', 'zonaTipo', 'produto'].every((k) => k in rows[0]))
    throw new Error(`EMEL lines: ${rows.length} of ${api.result && api.result.total}, or a field is missing (the dataset changed)`);
  log(`${rows.length} EMEL lines, ${osm.elements.length} OSM ways`);

  const blocks = blocksOf(osm.elements), index = blockIndex(xy, blocks), blockById = new Map(blocks.map((b) => [b.id, b]));

  // 1. EMEL lists a stretch of curb as one row per group of spaces, each row with the stretch's whole line (Rua Rodrigues Sampaio's
  // 45 rows of one space each share one line): the rows of one line and rule count once, their spaces summed
  const lines = sectionsOf(rows);
  log(`${rows.length} rows → ${lines.length} lines (a line and its rule once)`);

  // 2. each line's pieces (5 m) on the nearest block of its street, on the side they lie
  const bySide = new Map(), lineUse = [], unplaced = [];
  let pieces = 0, placedPieces = 0, named = 0;
  for (const r of lines) {
    const u = useOf(r), key = nameKey(r.localizacao);
    lineUse.push(u);
    const ps = Array.isArray(r.coordenadas) && r.coordenadas.length > 1 ? piecesOf(xy, r.coordenadas, 5) : [];
    let got = 0;
    for (const p of ps) {
      pieces++;
      const a = xy(p.from), z = xy(p.to), m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], l = Math.hypot(z[0] - a[0], z[1] - a[1]);
      const hit = index.near(m, l ? [(z[0] - a[0]) / l, (z[1] - a[1]) / l] : null, key);
      if (!hit) continue;
      placedPieces++; got++; if (hit.named) named++;
      const k = hit.b.id + '|' + (hit.off > 0 ? 'L' : 'R');
      if (!bySide.has(k)) bySide.set(k, { use: {}, tariff: {}, hours: {}, zone: {}, hood: {}, street: {}, at: {}, night: { tariff: {}, hours: {}, zone: {} } });
      const s = bySide.get(k), add = (o, x, n = p.len) => { o[x] = (o[x] || 0) + n; };
      add(s.use, u.use); add(s.hood, ws(r.freguesia)); add(s.street, ws(r.localizacao));
      (s.at[u.use] ||= []).push([hit.t - p.len / 2, hit.t + p.len / 2]);
      if (u.use === 'paid' || u.use === 'night') {   // (a night line's tariff, hours and zone kept apart: sideRule)
        const by = u.use === 'paid' ? s : s.night, tk = u.tariff + '|' + (u.daily ? 'd' : 'h');
        add(by.tariff, tk); add(by.hours[tk] ||= {}, u.hours); add(by.zone[tk] ||= {}, u.zone);
      }
    }
    if (!got) unplaced.push(`${ws(r.localizacao)} (${ws(r.freguesia)}, ${u.use})`);
  }
  log(`${placedPieces} of ${pieces} pieces placed (${named} on their own street), ${bySide.size} sides; ${unplaced.length} lines not placed`);

  // 3. each side's rule
  const sideOut = new Map(), skipped = [];
  for (const [k, s] of bySide) {
    const b = blockById.get(k.split('|')[0]), r = sideRule(s, b.len);
    if (r.skip) { skipped.push({ side: k, street: b.name, why: r.skip }); continue; }
    sideOut.set(k, { ...r, s, spans: sideSpans(s.at[r.use], b.len) });
  }

  // 4. blocks out: names, cross streets, the parish; each paid side's rate in the file's `paid` table. A block with a side drawn
  // only along its lines is cut where its sides begin and end: each piece ("<block>.1", ".2", ...) carries the sides drawn along it
  // (a piece with one side draws it on the centerline, as a block with one side does)
  const cross = crossNames(blocks);
  const byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const out = [], paid = {}, counts = { paid: 0, residents: 0, night: 0 }, byTariff = {}, mixedTariff = [], partial = { paid: 0, residents: 0, night: 0, examples: [] };
  let unnamedStreet = 0, nSides = 0, cutBlocks = 0;
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id), [a, z] = cross.get(b);
    const hoodLen = {}, streetLen = {};
    for (const [, v] of sides) { for (const [h, n] of Object.entries(v.s.hood)) hoodLen[h] = (hoodLen[h] || 0) + n; for (const [h, n] of Object.entries(v.s.street)) streetLen[h] = (streetLen[h] || 0) + n; }
    if (!b.name) unnamedStreet++;
    sides.sort((x, y) => x[0].localeCompare(y[0]));
    for (const [lr, v] of sides) {
      nSides++; counts[v.use]++;
      if (v.use === 'paid' || v.use === 'night') {
        paid[v.key] = paidEntry(v.tariff, v.daily, v.zone);
        const t = (v.use === 'night' ? 'by day, residents at night ' : '') + (v.daily ? 'daily ' : '') + v.tariff; byTariff[t] = (byTariff[t] || 0) + 1;
        const own = v.use === 'night' ? v.s.night.tariff : v.s.tariff;
        if (v.share < 0.8) mixedTariff.push(`${b.name} (${id} ${lr}): ${Object.entries(own).map(([t2, n]) => `${t2} ${Math.round(n)} m`).join(', ')}`);
      }
    }
    const base = { s: b.name || topOf(streetLen), l: [...new Set([a, z].filter(Boolean))].join(' - '), ...(topOf(hoodLen) ? { h: topOf(hoodLen) } : {}) };
    const cuts = cutsOf(b.len, sides.flatMap(([, v]) => v.spans));
    if (cuts.length === 2) {   // every side drawn along all the block
      out.push({ c: id, ...base, g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d: sides.map(([lr, v]) => [lr, compass(xy, b.coords, lr) + ' side', v.rules]) });
      continue;
    }
    cutBlocks++;
    // a piece carries the sides whose stretches cover half of it; a side too short for any piece (two cuts within a space of
    // its ends) goes on the piece it overlaps most
    const pieces = cuts.slice(1).map((q, i) => ({ p: cuts[i], q, here: [] }));
    const over = (v, { p, q }) => v.spans.reduce((t, [s0, s1]) => t + Math.max(0, Math.min(q, s1) - Math.max(p, s0)), 0);
    for (const side of sides) {
      const mine = pieces.filter((x) => 2 * over(side[1], x) >= x.q - x.p);
      const on = mine.length ? mine : [pieces.reduce((best, x) => (over(side[1], x) > over(side[1], best) ? x : best))];
      on.forEach((x) => x.here.push(side));   // in the sides' order, L before R
      if (on.reduce((t, x) => t + x.q - x.p, 0) < b.len - 1) { partial[side[1].use]++; partial.examples.push(`${b.name} (${id} ${side[0]}): ${on.map((x) => `${Math.round(x.p)}-${Math.round(x.q)}`).join(', ')} of ${Math.round(b.len)} m`); }
    }
    let n = 0;
    for (const { p, q, here } of pieces) {
      if (!here.length) continue;
      const g = sliceLine(xy, b.coords, p, q);
      out.push({ c: `${id}.${++n}`, ...base, g: g.map(([lo, la]) => [r6(lo), r6(la)]),
        d: here.map(([lr, v]) => [lr, compass(xy, b.coords, lr) + ' side', v.rules]) });   // the block's own word for the side, on every piece
    }
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  log(`${out.length} blocks and pieces, ${nSides} sides: ${counts.paid} paid, ${counts.residents} residents only, ${counts.night} paid by day and residents' at night; ${partial.paid + partial.residents + partial.night} drawn only along their lines (${cutBlocks} blocks cut); ${skipped.length} sides left out`);

  // the welcome card's neighborhoods: the parishes (freguesias), framed by their blocks (2nd to 98th percentile)
  const byHood = {};
  for (const x of out) if (x.h) (byHood[x.h] ||= []).push(...x.g);
  const neighborhoods = Object.entries(byHood).filter(([, pts]) => pts.length >= 20).sort(([p], [q]) => p.localeCompare(q, 'pt')).map(([n, pts]) => {
    const sorted = (k) => pts.map((q) => q[k]).sort((p2, q2) => p2 - q2), at = (v, q) => v[Math.floor(q * (v.length - 1))];
    const lo = sorted(0), la = sorted(1);
    return { name: n, bbox: [at(lo, 0.02), at(la, 0.02), at(lo, 0.98), at(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
  });

  // 5. write
  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString(), fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [SOURCES.lines.page, SOURCES.osm.page],
      license: 'A derived database of OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright) and of EMEL\'s on-street parking spaces (dados.emel.pt, CC BY-SA, EMEL); this file is offered under the ODbL 1.0, and EMEL\'s content in it under CC BY-SA, crediting EMEL.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the OSM nodes at the block\'s two ends; paid sides (flag 128, holidays off; the rate named by rule[7] in `paid`), residents\' sides (seven all-day rules, flag 1 | 32 | 256), sides paid by day and residents\' at night (paid rules, then permit rules flagged 1 | 32 | 256 every night, from the end of the paid hours to 9 AM); a side not listed is not in the data' },
    paid: Object.fromEntries(Object.entries(paid).sort(([p], [q]) => p.localeCompare(q, 'en', { numeric: true }))),
    b: out }));
  const city = cityJson({ bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map((v) => +v.toFixed(4))),
    neighborhoods, fetched: { lines: fetched(SOURCES.lines.file), osm: fetched(SOURCES.osm.file) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const why = tally(lineUse.filter((u) => u.why), (u) => u.why);
  const report = {
    generated, preview: true,
    in: { rows: rows.length, lines: lines.length, spaces: rows.reduce((t, r) => t + (+r.lugarQTD || 0), 0), lastRecord: rows.map((r) => /^(\d\d)-(\d\d)-(\d{4})/.exec(r.cadastradoEm || '')).filter(Boolean).map((m) => `${m[3]}-${m[2]}-${m[1]}`).sort().pop(),
      byType: tally(rows, (r) => ws(r.tipologia)), byProduct: tally(rows, (r) => ws(r.produto)), byHours: tally(rows, (r) => ws(r.horario)),
      byZoneType: tally(rows, (r) => ws(r.zonaTipo)), parishes: new Set(rows.map((r) => ws(r.freguesia))).size, zones: new Set(rows.map((r) => ws(r.zonaNr))).size,
      osmWays: osm.elements.length, blocks: blocks.length },
    rules: {
      paid: 'Tarifado: paid in its hours (art. 8 of the RGEPVP and its Annex V: Monday to Friday 9 to 19, some streets to 1 AM and on Saturdays 9 to 13), holidays off, the rate and longest stay of its tariff (EMEL, since 4 August 2026)',
      residents: 'Residente, "24 HORAS": the zone\'s residents\' at every hour, holidays too (flag 1 | 32 | 256)',
      night: 'Tarifado + Residente noturno, "2ª A 6ª 9-19H E RESIDENTES 19-9H" (to 1 AM on some streets): paid in its hours, holidays off, at its tariff; the zone\'s residents\' every night, from the end of the paid hours to 9 AM, weekends and holidays included (permit rules, flag 1 | 32 | 256), as its signs read ("EXCLUSIVO A RESIDENTES COM DÍSTICO DA ZONA DAS 19.00H ÀS 9.00H", no days); free by day on weekends and holidays: the page\'s "paid, then residents only" view',
      leftOut: why,
    },
    placement: {
      method: 'The rows of one line and rule taken once. Each line cut into 5 m pieces; each piece on the nearest OSM block of its street (the name less its street words) within 30 m running within 37° of it, else any street within 10 m; its side by which side of the block\'s line it lies. A side takes the use with the most curb, kept with 5 m of it and a quarter of the block\'s curb (less 20 m of corners) or 30 m.',
      pieces, placedPieces, onOwnStreet: named, linesNotPlaced: unplaced.length, notPlacedExamples: unplaced.slice(0, 20),
    },
    sides: { placed: bySide.size, kept: nSides, skipped: tally(skipped, (x) => x.why), skippedExamples: skipped.slice(0, 15).map((x) => `${x.street} (${x.side}): ${x.why}`),
      mixedTariff: mixedTariff.length, mixedTariffExamples: mixedTariff.slice(0, 10),
      alongLines: { rule: `a side whose own lines cover under ${WHOLE * 100}% of its curb (the block less 20 m of corners, at least half) is drawn only along them (lines under ${GAP} m apart as one stretch), the block cut into pieces where its sides begin and end`,
        paid: partial.paid, residents: partial.residents, night: partial.night, blocksCut: cutBlocks, examples: partial.examples.slice(0, 15) } },
    out: { blocks: byBlock.size, entries: out.length, sides: nSides, bothSides: out.filter((x) => x.d.length === 2).length, ...counts, byTariff,
      paidKeys: Object.keys(paid).length, unnamedStreet, parishes: neighborhoods.length,
      byHours: tally([...sideOut.values()].filter((v) => v.use === 'paid').map((v) => v.rules), (rs) => [...new Set(rs.map((q) => `${q[1]}-${q[2]}`))].join(' ') + (rs.some((q) => q[0] === 6) ? ' +Sat' : '')),
      nightByHours: tally([...sideOut.values()].filter((v) => v.use === 'night').map((v) => v.rules.filter((q) => q[5] & FLAG.PAID)), (rs) => [...new Set(rs.map((q) => `${q[1]}-${q[2]}`))].join(' ')),
      segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(city.holidays).length, rule: 'Portugal\'s thirteen public holidays (Código do Trabalho, art. 234) and Lisbon\'s, 13 June (Santo António). The RGEPVP\'s art. 8 pays "de segunda-feira a sexta-feira, exceto feriados": every paid rule stops on them; residents\' curbs don\'t, and a curb paid by day and residents\' at night is free by day and theirs at night.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/lisbon/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

// ---------- the city's facts and words ---------------------------------------------------------------------------------------

export function cityJson({ bounds, neighborhoods = [], fetched }) {
  const read = '2026-12-15';
  return {
    id: 'lisbon', name: 'Lisbon', region: 'Portugal', tz: 'Europe/Lisbon',
    center: [38.733, -9.146], zoom: 15, bounds,   // Saldanha, the Avenidas Novas: red, yellow and brown tariffs, residents' curbs
    languages: ['pt-PT', 'en'],
    neighborhoods,
    holidays: holidaysOf([2026, 2027]), holidaysSource: PAGES.holidays, holidayRule: 'all',
    // the fine a residents' side shows (the sheet's facts: a paid side says its own in paidAfterpass): a space reserved by its signs
    // for some vehicles, Código da Estrada art. 50 n.º 1 f) and n.º 2, €60 to €300
    fine: '€60', tow: 'sometimes', fineSource: PAGES.code,
    // the about page's answer to "What does a ticket cost?" (a kinds city's fineNote is its whole list of fines)
    fineNote: 'In a residents\' space without the zone\'s permit: a fine (coima) of €60 to €300, and the car can be towed. Not paying at a paid curb, or staying past the time paid: €30 to €150; two hours past it, the car can be clamped (€87) or towed (€111, then €32 a day at the pound)',
    agency: 'EMEL (Câmara Municipal de Lisboa)', scheduleUrl: PAGES.tariffs,
    portal: SOURCES.lines.page, currency: 'EUR',
    kinds: true,   // paid and residents' sides (lib/city.js, index.html KIND)
    pricesChecked: PRICES_CHECKED,
    sources: [
      { name: 'Lugares de estacionamento na via pública para residentes ou público em geral (EMEL, dados.emel.pt)', url: SOURCES.lines.page, license: 'CC BY-SA, EMEL; data/lisbon/segments.json is offered under the ODbL and CC BY-SA', derived: true, fetched: fetched.lines },
      { name: 'OpenStreetMap streets (the blocks the lines are placed on)', url: SOURCES.osm.page, license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched.osm },
      { name: 'Tarifários: the four tariffs, their prices since 4 August 2026 and the daily ticket (emel.pt)', url: PAGES.tariffs, license: 'EMEL page', fetched: read },
      { name: 'Regulamento Geral de Estacionamento e Paragem na Via Pública: the paid hours, holidays and longest stays (Boletim Municipal, 30 December 2020)', url: PAGES.rules, license: 'Boletim Municipal', fetched: read },
      { name: 'Código da Estrada, articles 50, 71, 163 and 164: fines, clamping and towing', url: PAGES.code, license: 'Law', fetched: read },
      { name: 'Taxas de bloqueamento, remoção e depósito 2026 (EMEL)', url: PAGES.towFees, license: 'EMEL page', fetched: read },
      { name: 'Código do Trabalho, article 234: the public holidays (and Lisbon\'s own, 13 June)', url: PAGES.holidays, license: 'Law', fetched: read },
    ],
    credit: 'Parking data: EMEL (CC BY-SA). Streets: © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.lines.page,
    paidNote: 'Pay at the meter or in the ePark, Via Verde, EasyPark, MAKSU or PaySimplex app',
    paidAfterpass: 'Not paying, or staying past the time paid: a fine (coima) of €30 to €150. Two hours past it, the car can be clamped or towed.',
    // the line under the card of a curb paid by day and residents' at night, in its paid hours and outside them
    // (scripts/cities/city-page.mjs, the mixed edits)
    mixedAfterpass: 'Every night, from the end of the paid hours to 9 AM, weekends and holidays included, only the zone\'s residents may park: a car without its EMEL resident permit gets a fine (coima) of €60 to €300, and can be towed. By day on weekends and holidays, it is free.',
    words: {
      what: 'parking rules', tagline: 'the paid and residents\' curbs of every street',
      source: 'EMEL\'s open data',
      rule: 'Lisbon\'s street parking is run by EMEL: paid on weekdays, 9 AM to 7 PM (on some streets to 1 AM, and Saturday mornings), at one of four tariffs, green, yellow, red or brown, for 2 or 4 hours at most; free at night, on weekends and on holidays. Some curbs are for the zone\'s residents at every hour, and some are paid by day and for its residents only at night, every night.',
      afterpass: 'Residents only, at any hour: a car without the zone\'s EMEL resident permit gets a fine (coima) of €60 to €300, and can be towed.',
      dataNotes: 'The curbs come from EMEL\'s on-street parking spaces (dados.emel.pt), lines drawn along the curb with their type, hours, zone and tariff. Each was put on its side of the OpenStreetMap street it runs along, and a side shows the rule of most of its curb. The prices are EMEL\'s since August 4, 2026. A curb paid by day and for residents at night is theirs every night, weekends and holidays included, as its signs read. Left out: the historic quarters\' restricted access zones, and loading, disabled and other reserved spaces, which aren\'t in the data. A street the map leaves blank is not in the data, not free.',
      alerts: 'Alerts and calendar reminders run on Lisbon time. A paid curb has no alert: start the parking timer, and it pings you before your time runs out. A curb paid by day and for residents at night alerts you before its residents\' hours begin.',
      holidays: 'Paid curbs are free on Portugal\'s public holidays and on Lisbon\'s own, June 13 (Santo António); residents\' curbs stay theirs, and the curbs paid by day and for residents at night are free by day and theirs at night.',
    },
    words_pt: {
      name: 'Lisboa', hood: 'freguesia',   // the welcome card's and the street pages' neighborhoods are the City's parishes
      rule: 'O estacionamento na via pública em Lisboa é gerido pela EMEL: pago nos dias úteis, das 9h às 19h (em algumas ruas até à 1h, e ao sábado de manhã), numa de quatro tarifas, verde, amarela, vermelha ou castanha, por 2 ou 4 horas no máximo; gratuito à noite, aos fins de semana e nos feriados. Alguns lugares são só para os residentes da zona, a qualquer hora, e outros são pagos de dia e só para os seus residentes à noite, todas as noites.',
      afterpass: 'Só residentes, a qualquer hora: um carro sem o dístico de residente da zona, da EMEL, leva uma coima de 60 € a 300 € e pode ser rebocado.',
      mixedAfterpass: 'Todas as noites, do fim do horário pago às 9h, fins de semana e feriados incluídos, só os residentes da zona podem estacionar: um carro sem o dístico de residente da zona, da EMEL, leva uma coima de 60 € a 300 € e pode ser rebocado. De dia, aos fins de semana e feriados, é gratuito.',
      dataNotes: 'Os lugares vêm dos dados da EMEL sobre o estacionamento na via pública (dados.emel.pt), linhas desenhadas ao longo do passeio com o tipo, o horário, a zona e a tarifa. Cada uma foi posta no seu lado da rua do OpenStreetMap ao longo da qual corre, e cada lado mostra a regra da maior parte do seu passeio. Os preços são os da EMEL desde 4 de agosto de 2026. Um lugar pago de dia e só para residentes à noite é deles todas as noites, fins de semana e feriados incluídos, como dizem os seus sinais. Ficam de fora: as zonas de acesso condicionado dos bairros históricos, e os lugares de cargas e descargas, para pessoas com mobilidade reduzida e outros reservados, que não estão nos dados. Uma rua que o mapa deixa em branco não está nos dados; não quer dizer que seja gratuita.',
      alerts: 'Os alertas e os lembretes do calendário seguem a hora de Lisboa. Um lugar pago não tem alerta: ative o temporizador, e ele avisa-o antes de o seu tempo acabar. Um lugar pago de dia e só para residentes à noite avisa-o antes de começarem as horas dos residentes.',
      holidays: 'O estacionamento pago é gratuito nos feriados nacionais e no feriado de Lisboa, 13 de junho (Santo António); os lugares de residentes continuam só para eles, e os lugares pagos de dia e de residentes à noite são gratuitos de dia e deles à noite.',
      source: 'os dados abertos da EMEL',
      credit: 'Dados de estacionamento: EMEL (CC BY-SA). Ruas: © contribuidores do OpenStreetMap (ODbL).',
      fineNote: 'Num lugar de residentes sem o dístico da zona: coima de 60 € a 300 €, e a viatura pode ser rebocada. Não pagar num lugar pago, ou ficar além do tempo pago: 30 € a 150 €; duas horas depois, a viatura pode ser bloqueada (87 €) ou rebocada (111 €, mais 32 € por dia no parque)',
      paidNote: 'Pague no parquímetro ou nas apps ePark, Via Verde, EasyPark, MAKSU ou PaySimplex',
      paidAfterpass: 'Não pagar, ou ficar além do tempo pago: coima de 30 € a 150 €. Duas horas depois, a viatura pode ser bloqueada ou rebocada.',
      tagline: 'os lugares pagos e de residentes de cada rua',
      // the readable pages' own words for this city's sources (scripts/cities/city-pages.mjs portugueseOf)
      pages: {
        'Lugares de estacionamento na via pública para residentes ou público em geral (EMEL, dados.emel.pt)': 'Lugares de estacionamento na via pública para residentes ou público em geral (EMEL, dados.emel.pt)',
        'OpenStreetMap streets (the blocks the lines are placed on)': 'Ruas do OpenStreetMap (os quarteirões onde as linhas foram postas)',
        'Tarifários: the four tariffs, their prices since 4 August 2026 and the daily ticket (emel.pt)': 'Tarifários: as quatro tarifas, os preços desde 4 de agosto de 2026 e o bilhete diário (emel.pt)',
        'Regulamento Geral de Estacionamento e Paragem na Via Pública: the paid hours, holidays and longest stays (Boletim Municipal, 30 December 2020)': 'Regulamento Geral de Estacionamento e Paragem na Via Pública: o horário pago, os feriados e o tempo máximo (Boletim Municipal, 30 de dezembro de 2020)',
        'Código da Estrada, articles 50, 71, 163 and 164: fines, clamping and towing': 'Código da Estrada, artigos 50.º, 71.º, 163.º e 164.º: coimas, bloqueamento e reboque',
        'Taxas de bloqueamento, remoção e depósito 2026 (EMEL)': 'Taxas de bloqueamento, remoção e depósito 2026 (EMEL)',
        'Código do Trabalho, article 234: the public holidays (and Lisbon\'s own, 13 June)': 'Código do Trabalho, artigo 234.º: os feriados (e o de Lisboa, 13 de junho)',
        'CC BY-SA, EMEL; data/lisbon/segments.json is offered under the ODbL and CC BY-SA': 'CC BY-SA, EMEL; data/lisbon/segments.json é disponibilizado sob a ODbL e a CC BY-SA',
        'ODbL 1.0, © OpenStreetMap contributors': 'ODbL 1.0, © contribuidores do OpenStreetMap', 'Boletim Municipal': 'Boletim Municipal',
      },
    },
    // the share card (scripts/cities/og-city.mjs) in Portuguese, as Stockholm's is in Swedish: a paid curb's sign and the verdict
    og: { h1: 'Saiba onde<br>estacionar<br>em Lisboa', h1Size: 62, sub: 'O estacionamento pago e de residentes de cada rua, com o preço e o horário.',
      from: 'com dados da EMEL', no: 'ESTACIONAMENTO<br>TARIFADO', days: '2.ª A 6.ª', time: '9 <span class="to">–</span> 19 <small>H</small>', tow: '',
      plate: 'Pago <em>até às 19h</em>' },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
