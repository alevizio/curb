#!/usr/bin/env node
// São Paulo (Brazil) for CURB, a preview (research in docs/multi-city/sao-paulo.md), in Brazil's Portuguese (lib/i18n-pt.js,
// 'pt-BR'). Builds data/sao-paulo/ from:
//
//   1. GeoSampa's Zona Azul layer (geoportal:zona_azul on the City's public WFS, CC BY-SA 4.0, the City's GeoSampa licence; source
//      CET, the City's traffic company): 4,595 lines along the curb, each a face of a block (face de quadra) with its side by house
//      number parity (tx_lado PAR / IMPAR), its spaces by kind (cars, trucks, charter, elderly, disabled) and its hours on weekdays,
//      Saturdays, Sundays and holidays. SIRGAS 2000 / UTM 23S (EPSG:31983).
//   2. OpenStreetMap (ODbL) for the street centerlines: a block is an OSM road cut at every junction, its id the OSM nodes at its two
//      ends. Each Zona Azul line is cut into 5 m pieces, each piece put on the nearest block of its street, on the side it lies; a
//      piece on the centerline takes the side its parity has on that block. data/sao-paulo/segments.json is a derived database of
//      both, offered under the ODbL and, for the City's content, CC BY-SA 4.0 (its _meta says so).
//   3. GeoSampa's districts (geoportal:distrito_municipal, CC BY-SA 4.0): each block's neighborhood, the district it lies in.
//   4. GeoSampa's lots (geoportal:lote_cidadao, CC BY-SA 4.0), those within 40 m of a line: each lot's street and door number say
//      which side of a block is odd, and a line the lots put on the other parity's curb is left out (read only for that, never
//      published). A street's lines can lie 5 m off their curb, so a block's lots settle its odd side before its lines do.
//   5. Brazil's national holidays, São Paulo State's (9 July) and the City's (25 January, Good Friday, Corpus Christi): the City's
//      2026 calendar (Decreto 64.862/2025), and the same laws for 2027.
//
// The rules (docs/multi-city/sao-paulo.md), from CET's and the City's own pages: a Zona Azul space is paid with a Cartão Azul
// Digital (CAD) bought in an app, R$ 6,95 since 20 January 2026 (Portaria SMT.SEMTRA nº 003/2026; the concession's page); one CAD
// is one hour and a car may stay two CADs at most (CET, "Tudo sobre Zona Azul Digital"); around the Ibirapuera and Aclimação parks
// one CAD is two hours, four at most, and at Praça Charles Miller (Pacaembu) three, six at most (CET, "Vagas especiais"). Without a
// CAD, or past its time: a serious infraction (CTB art. 181, XVII: "grave", R$ 195,23, 5 points) and the car can be towed. On a
// holiday the Zona Azul runs only where its signs give holiday hours (the City's holiday notices of 8 and 29 October 2026: the
// Mercado da Cantareira, the parks, Praça Charles Miller, the Museu do Ipiranga), which are the lines with holiday hours here.
// A side whose spaces are only for trucks, charter buses or permit holders (elderly, disabled) is left out, with the lines whose
// hours the layer leaves blank (most truck bays): report.json counts them.
//
// Run: node scripts/cities/sao-paulo.mjs [--refresh]   (inputs cached in private/cache/sao-paulo/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ws, r6, tally, easter, projector, lenOf, blocksOf, piecesOf, cacheIn, fetchRetry, OVERPASS, inPolys, polysOf } from './france.mjs';
import { spansOf, cutsOf, sliceLine, crossNames, GAP, SNAP } from './lisbon.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/sao-paulo/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/sao-paulo/';
const log = (...a) => console.error('[sao-paulo]', ...a);
const cached = cacheIn(CACHE, log);

const WFS = 'https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&typeNames=';
export const SOURCES = {
  zonaAzul: { url: WFS + 'geoportal:zona_azul', file: 'zona-azul.json', page: 'https://geosampa.prefeitura.sp.gov.br/' },
  districts: { url: WFS + 'geoportal:distrito_municipal', file: 'distritos.json', page: 'https://geosampa.prefeitura.sp.gov.br/' },
  lots: { url: 'https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/wfs', file: 'lotes.json', page: 'https://geosampa.prefeitura.sp.gov.br/' },
  // the bus lanes (faixas exclusivas, source CET) and the reserved spaces (vagas especiais), on the same WFS (CC BY-SA 4.0); the bus
  // corridors (geoportal:corredor_onibus, SPTrans) aren't read: « Situam-se à esquerda da pista », along the median, with no hours
  busLanes: { url: WFS + 'geoportal:faixa_onibus', file: 'faixa-onibus.json', page: 'https://geosampa.prefeitura.sp.gov.br/' },
  vagas: { url: WFS + 'geoportal:vaga_especial', file: 'vagas-especiais.json', page: 'https://geosampa.prefeitura.sp.gov.br/' },
  osm: { file: 'osm-ways.json', page: 'https://www.openstreetmap.org/copyright' },
  parks: { file: 'osm-parks.json', page: 'https://www.openstreetmap.org/copyright' },
  // OpenStreetMap's crosswalks (highway=crossing) and taxi ranks (amenity=taxi) around the lines
  curb: { file: 'osm-curb.json', page: 'https://www.openstreetmap.org/copyright' },
};
// CET's and the City's pages behind the rules (read 18 December 2026)
export const PAGES = {
  licence: 'https://prefeitura.sp.gov.br/web/licenciamento/w/licen%C3%A7a-para-uso-de-dados-do-geosampa',
  zonaAzul: 'https://www.cetsp.com.br/consultas/zona-azul.aspx',
  rules: 'https://www.cetsp.com.br/consultas/zona-azul/tudo-sobre-zona-azul-digital.aspx',
  special: 'https://www.cetsp.com.br/consultas/zona-azul/vagas-especiais.aspx',
  trucks: 'https://www.cetsp.com.br/consultas/zona-azul/vagas-especiais/vagas-caminhao.aspx',
  price: 'https://novazonaazulsp.estapar.com.br/',
  priceAct: 'https://diariodotransporte.com.br/2026/01/14/zona-azul-na-cidade-de-sao-paulo-fica-mais-cara-a-partir-de-20-de-janeiro-de-2026/',
  night: 'https://diariodotransporte.com.br/2023/01/19/video-regiao-do-theatro-municipal-de-sp-recebe-275-vagas-noturnas-de-zona-azul/',
  holidayOct12: 'https://prefeitura.sp.gov.br/w/rod%C3%ADzio-de-ve%C3%ADculos-n%C3%A3o-vigora-no-feriado-de-12-de-outubro',
  holidayNov2: 'https://prefeitura.sp.gov.br/w/rod%C3%ADzio-de-ve%C3%ADculos-n%C3%A3o-vigora-no-feriado-de-finados',
  calendar: 'https://prefeitura.sp.gov.br/web/gestao/w/calendario_2026',
  code: 'https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm',
  odbl: 'https://opendatacommons.org/licenses/odbl/1-0/',
  ccbysa: 'https://creativecommons.org/licenses/by-sa/4.0/',
};

// ---------- the City's coordinates ---------------------------------------------------------------------------------------------

/** SIRGAS 2000 / UTM zone 23S (EPSG:31983, GRS80) → [lon, lat]. SIRGAS 2000 and WGS84 agree to well under a metre. */
export function utmToLonLat(E, N, zone = 23) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const x = E - 500000, mu = (N - 10000000) / k0 / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const s = Math.sin(p1), c = Math.cos(p1), t = Math.tan(p1), N1 = a / Math.sqrt(1 - e2 * s * s), T1 = t * t, C1 = ep2 * c * c;
  const R1 = a * (1 - e2) / (1 - e2 * s * s) ** 1.5, D = x / (N1 * k0);
  const lat = p1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24
    + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = ((zone - 1) * 6 - 177) * Math.PI / 180 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / c;
  return [lon * 180 / Math.PI, lat * 180 / Math.PI];
}

// ---------- a line's rule ------------------------------------------------------------------------------------------------------

/** "07:00" → 7, "09:30" → "9:30", "23:59" (the end of the day) → 24, blank → null. */
export function hourOf(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(ws(s));
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  if (h === 23 && mi === 59) return 24;
  return mi ? `${h}:${m[2]}` : h;
}
const toH = (v) => (typeof v === 'number' ? v : +v.split(':')[0] + +v.split(':')[1] / 60);
/** One day kind's window from the layer's start and end ("07:00", "19:00"; "18:00", "02:00" past midnight), or null when blank;
 *  a start with no end, or the same hour twice, is unread (`bad`). */
export function windowOf(start, end) {
  const f = hourOf(start), t = hourOf(end);
  if (f == null && t == null) return null;
  if (f == null || t == null || toH(f) === toH(t)) return { bad: true };
  return { from: f, to: t };
}
/** A line's hours: { week, sat, sun, hol } (each a window or null), as the layer gives them. */
export function hoursOf(p) {
  return { week: windowOf(p.hr_inicio_segunda_sexta, p.hr_termino_segunda_sexta), sat: windowOf(p.hr_inicio_sabado, p.hr_termino_sabado),
    sun: windowOf(p.hr_inicio_domingo, p.hr_termino_domingo), hol: windowOf(p.hr_inicio_feriado, p.hr_termino_feriado) };
}
const winKey = (w) => (w ? `${w.from}-${w.to}` : '');
/** The hours as one key ("7-19|7-13||"), for a side to take the hours of most of its curb. */
export const hoursKey = (h) => [h.week, h.sat, h.sun, h.hol].map(winKey).join('|');
export const keyHours = (k) => { const [week, sat, sun, hol] = k.split('|').map((x) => { if (!x) return null; const [f, t] = x.split('-'); return { from: /:/.test(f) ? f : +f, to: /:/.test(t) ? t : +t }; }); return { week, sat, sun, hol }; };

/**
 * One line → what the map makes of it: { use: 'paid', hours, area } for a line with spaces any car may use with a CAD (whatever
 * else it holds: a few spaces for trucks, the elderly or the disabled), or a use the map leaves out, with its reason: 'truck' (only
 * truck spaces: Zona Azul Caminhão, for loading), 'charter' (only charter buses: Zona Azul Fretamento), 'reserved' (only elderly or
 * disabled permit holders), 'nohours' (no hours in the layer), 'odd' (hours it can't read).
 */
export function useOf(p, parkNear) {
  const n = (k) => +p[k] || 0, h = hoursOf(p);
  if (!n('qt_vaga_auto')) {
    if (n('qt_vaga_caminhao')) return { use: 'truck', why: 'truck spaces only (Zona Azul Caminhão, for loading)' };
    if (n('qt_vaga_fretamento')) return { use: 'charter', why: 'charter bus spaces only (Zona Azul Fretamento)' };
    return { use: 'reserved', why: 'elderly or disabled permit holders\' spaces only' };
  }
  if ([h.week, h.sat, h.sun, h.hol].some((w) => w && w.bad)) return { use: 'odd', why: 'hours it can\'t read' };
  if (!h.week && !h.sat && !h.sun && !h.hol) return { use: 'nohours', why: 'no hours in the layer' };
  return { use: 'paid', hours: hoursKey(h), area: areaOf(p, parkNear) };
}

// The special areas CET's page names ("Vagas especiais"): around the Ibirapuera and Aclimação parks one CAD is 2 hours and a car
// may stay 4; at Praça Charles Miller (the Pacaembu stadium) one CAD is 3 hours, 6 at most. Everywhere else the general rule: one
// CAD an hour, two at most ("Use 1 CAD para 1 hora e 2 CADs para 2 horas"). A park's line is one with Sunday hours, as the parks'
// signs have (the City's holiday notices name the same places), whose nearest named park is Ibirapuera or Aclimação.
export const PARKS = { ibirapuera: /^Parque (do )?Ibirapuera$/i, aclimacao: /^Parque da Aclimação$/i, bicicletas: /^Parque das Bicicletas$/i,
  aguaBranca: /^Parque (Estadual )?(da Água Branca|Fernando Costa)/i, piqueri: /^Parque (do )?Piqueri$/i, independencia: /^Parque da Independência$/i };
export const CAD_PARKS = ['ibirapuera', 'aclimacao'];
const crosses = (w) => !!w && w.from != null && w.to != null && toH(w.to) < toH(w.from);   // a window past midnight ("18:00" to "02:00")
// The night Zona Azul, the Theatro Municipal's (Praça Ramos de Azevedo, Rua Coronel Xavier de Toledo, the Viaduto do Chá): a line
// whose every window begins in the evening and ends past midnight, 18 to 2 every day in the layer. Its plates read "Rotativo pago,
// máximo 4h", "18-02h", "Proibido demais horários" (Street View, January 2024): a CAD is 2 hours there, 4 at most (CET, as Diário do
// Transporte reported it on 19 January 2023: "um crédito CAD dará direito a 2h de estacionamento e dois créditos a 4h"), and no parking
// at every other hour, which the layer doesn't carry (it has no field for it, nor for the longest stay).
export const isNight = (h) => { const ws_ = [h.week, h.sat, h.sun, h.hol].filter(Boolean); return ws_.length > 0 && ws_.every((w) => crosses(w) && toH(w.from) >= 17); };
/** `parkNear`: a line's properties → the nearest named park (a PARKS key) within 600 m, or null (main's, from OSM's parks). */
export function areaOf(p, parkNear = () => null) {
  if (/^PC CHARLES MILLER\b/.test(ws(p.nm_local))) return 'pacaembu';
  if (isNight(hoursOf(p))) return 'teatro';
  if (!hoursOf(p).sun) return 'za';
  const park = parkNear(p);
  return CAD_PARKS.includes(park) ? 'parque' : 'za';
}

// The price of a CAD since 20 January 2026 (Portaria SMT.SEMTRA nº 003/2026, published 14 January 2026; the concession's own page:
// "O valor da tarifa atual para a compra do Cartão Azul Digital (CAD) é de R$6,95")
export const CAD_PRICE = 'R$6.95';
export const PRICE_CHECKED = '2026-12-18';   // when CAD_PRICE was last read (sao-paulo.test.mjs: the price changes every January)
/** The paid card's entry for an area, the longest stay its lines' plates give: the general rule an hour and 2 hours at most; the
 *  parks', the Pacaembu's and the Theatro Municipal's nights' CADs by their time. */
export const PAID = {
  za: { rate: CAD_PRICE, max: 120, zone: 'Zona Azul' },
  parque: { max: 240, zone: `Zona Azul by the park: ${CAD_PRICE} a CAD, 2 hours each` },
  pacaembu: { max: 360, zone: `Zona Azul at Praça Charles Miller: ${CAD_PRICE} a CAD, 3 hours each` },
  teatro: { max: 240, zone: `Night Zona Azul by the Theatro Municipal: ${CAD_PRICE} a CAD, 2 hours each` },
};

// ---------- the rule tuples (docs/multi-city/city-build.md) --------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, NO_PARKING: 32, PAID: 128 };
const ruleOrder = (a, b) => (a[0] < 0) - (b[0] < 0) || a[0] - b[0] || toH(a[1]) - toH(b[1]);
const sameEveryDay = (h) => [h.sat, h.sun, h.hol].every((w) => w && winKey(w) === winKey(h.week));   // and on the holidays
/** A paid side's rules from its hours: weekdays, Saturday and Sunday each a weekly rule (flag 128: a holiday stops it), its holiday
 *  hours a rule on the holidays' dates (the list `hol` in segments.json `dates`, flag 128 | 1: it runs on them), the rate named at
 *  rule[7]. A window past midnight ("18:00" to "02:00") is cut there, as the page reads a weekly rule from its own day (lib/sweep-core.js
 *  nextSweep: at 1 AM it never finds the window begun the evening before): the evening to midnight on its day, a holiday stopping it,
 *  and its morning from midnight on the next day, flag 1, whatever that date is (the morning after a holiday reads paid until the
 *  window's end, the stricter reading); a holiday's evening runs on into the morning after it (the list `hol+1`). Hours the same every
 *  day and on the holidays, past midnight (the Theatro Municipal's nights, 18 to 2), are the evening and the morning every day, flag 1. */
export function paidRules(hours, key) {
  const h = typeof hours === 'string' ? keyHours(hours) : hours, out = [];
  const days = [[h.week, [1, 2, 3, 4, 5]], [h.sat, [6]], [h.sun, [0]]], { PAID: P, NOT_SUSPENDED: N } = FLAG;
  if (crosses(h.week) && sameEveryDay(h)) {
    for (let d = 0; d < 7; d++) out.push([d, 0, h.week.to, 31, 0, P | N, 0, key], [d, h.week.from, 24, 31, 0, P | N, 0, key]);
    return out.sort(ruleOrder);
  }
  for (const [w, ds] of days) if (w) for (const d of ds) {
    out.push([d, w.from, crosses(w) ? 24 : w.to, 31, 0, P, 0, key]);
    if (crosses(w)) out.push([(d + 1) % 7, 0, w.to, 31, 0, P | N, 0, key]);
  }
  if (h.hol) out.push([-1, h.hol.from, crosses(h.hol) ? 24 : h.hol.to, 0, 0, P | N, 'hol', key]);
  if (crosses(h.hol)) out.push([-1, 0, h.hol.to, 0, 0, P | N, 'hol+1', key]);
  return out.sort(ruleOrder);
}
/** The night Zona Azul's other hours (isNight: "Proibido demais horários" on its plates): no parking every day from the end of its
 *  window to its start, holidays too (flag 32 | 1), as its hours are the same every day; [] for any other line. */
export function nightBan(hours) {
  const h = typeof hours === 'string' ? keyHours(hours) : hours;
  if (!isNight(h) || !sameEveryDay(h)) return [];
  return [0, 1, 2, 3, 4, 5, 6].map((d) => [d, h.week.to, h.week.from, 31, 0, FLAG.NO_PARKING | FLAG.NOT_SUSPENDED]);
}

// ---------- street names -------------------------------------------------------------------------------------------------------

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[’'´`.]/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim();
// street words (the layer's abbreviations and OSM's words) and the articles a name leaves out
const TYPES = new Set(['R', 'RUA', 'AV', 'AVENIDA', 'AL', 'ALAMEDA', 'PC', 'PCA', 'PRACA', 'LRG', 'LGO', 'LARGO', 'VD', 'VIADUTO', 'TV', 'TRAVESSA', 'LD', 'LADEIRA',
  'PRQ', 'PQ', 'PARQUE', 'VLA', 'VL', 'VILA', 'EST', 'ESTRADA', 'BOLSAO', 'ESTACAO', 'PASSAGEM', 'ROTATORIA', 'RODOVIA', 'PONTE', 'COMPLEXO', 'ACESSO']);
const ARTICLES = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E']);
/** A name's words that tell it apart: "R DR EDUARDO DE S ARANHA" → ["DR", "EDUARDO", "S", "ARANHA"], "Rua Doutor Eduardo de Souza
 *  Aranha" → ["DOUTOR", "EDUARDO", "SOUZA", "ARANHA"]. */
export function nameWords(s) {
  const w = plain(s).split(' ').filter(Boolean);
  if (w.length > 1 && TYPES.has(w[0])) w.shift();
  return w.filter((x) => !ARTICLES.has(x));
}
// an abbreviation is the word's first letter and some of its letters in order: DR Doutor, CEL Coronel, STA Santa, S Souza, J Juscelino
const abbrev = (a, b) => { if (a === b) return true; if (a[0] !== b[0] || a.length > b.length) return false; let i = 0; for (const ch of b) if (ch === a[i]) i++; return i === a.length; };
/** Whether the layer's abbreviated street ("R DR EDUARDO DE S ARANHA") is OSM's ("Rua Doutor Eduardo de Souza Aranha"): its words, in
 *  order, each the whole word or an abbreviation of one of OSM's (`eq`), the last words alike, at most two of OSM's words left over. */
export function sameStreet(za, osm, eq = abbrev) {
  const a = Array.isArray(za) ? za : nameWords(za), b = Array.isArray(osm) ? osm : nameWords(osm);
  if (!a.length || !b.length || !eq(a[a.length - 1], b[b.length - 1])) return false;
  let j = 0, skipped = 0;
  for (const x of a) {
    while (j < b.length && !eq(x, b[j])) { j++; skipped++; }
    if (j >= b.length) return false;
    j++;
  }
  return skipped <= 2;
}
/** The street part of a face's place ("R DR EDUARDO DE S ARANHA (R B PAULISTA A AV PRES J KUBITSCHEK)" → "R DR EDUARDO DE S ARANHA"). */
export const streetOf = (nm) => ws(String(nm).split('(')[0]);

// ---------- each piece on its block side -------------------------------------------------------------------------------------

/**
 * A grid of the blocks' segments, and `near(m, dir, words)`: the block whose line lies nearest the point `m` (metres), within `maxD`
 * m for one of the street `words` (lineStreet), `maxOther` m for another street (a negative one: never), running within acos(cosMin)
 * of `dir`. → { b, d, t (metres along the block from its first node), off (+ left, - right looking along the block), named } or null.
 */
export function blockIndex(xy, blocks, CELL = 50, match = lineStreet) {
  const cell = (v) => Math.floor(v / CELL), grid = new Map(), same = new Map();
  for (const b of blocks) {
    const p = b.coords.map(xy); b.len = lenOf(p);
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
  const named = (za, b) => { if (!za || !b.name) return false; const k = za + '|' + b.name; if (!same.has(k)) same.set(k, match(za, b.name)); return same.get(k); };
  function near(m, dir, za, { maxD = 30, maxOther = 10, cosMin = 0.8 } = {}) {
    let best = null;
    for (const [x1, y1, x2, y2, b, at] of grid.get(cell(m[0]) + ',' + cell(m[1])) || []) {
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      if (!l2) continue;
      if (dir && Math.abs((dx * dir[0] + dy * dir[1]) / Math.sqrt(l2)) < cosMin) continue;
      const s = Math.max(0, Math.min(1, ((m[0] - x1) * dx + (m[1] - y1) * dy) / l2)), d = Math.hypot(m[0] - x1 - s * dx, m[1] - y1 - s * dy);
      const isNamed = named(za, b);
      if (d > (isNamed ? maxD : maxOther)) continue;
      const score = d + (isNamed ? 0 : 100);
      if (!best || score < best.score) best = { score, b, d, named: isNamed, t: at + s * Math.sqrt(l2), off: (dx * (m[1] - y1) - dy * (m[0] - x1) > 0 ? 1 : -1) * d };
    }
    return best;
  }
  return { near };
}

export const SURE = 2;    // a piece this far off the centerline (m) or more says which side it lies on
export const APART = 3;   // a block's odd and even curb lines whose offsets differ this much (m) or more say which is left
// A line along a median ("PC RAMOS DE AZEVEDO (CANTEIRO CENTRAL FRENTE AO TEATRO)", "AV SARG MARIO KOZEL FO (CANTEIRO CENTRAL DEFRONTE
// LADO PAR)"): its parity names the carriageway, not a curb its lots front, so it goes on the side it lies, SURE m or more off the line
// (nearer, left out), and never says which side of the block is odd.
export const MEDIAN = /\bCANT(EIRO)? CENTRAL\b/;
// A piece's side where nothing settles its block's odd side (nor a median's): the side it lies, LIES_M m or more off the line (the
// lots find 85% of the pieces 1 to 2 m off the line on their parity's side, 61% of those nearer it); nearer, left out, never guessed.
export const LIES_M = 1;
/**
 * The odd side of a block: a street's odd numbers are all on one side, so one side of each block. Where the block has both lines,
 * odd and even (10 m of each), the one further left is the left curb, even when OpenStreetMap's centerline runs off the middle of
 * the street and both lie on one side of it; else its pieces clearly off the line each say which side their parity is on (an IMPAR
 * piece lying left: odd is left; a PAR one lying left: odd is right), by length, 80% agreeing. → 'L', 'R' or null.
 */
export function oddSide(pieces) {
  return pairSide(pieces) || voteSide(pieces);
}
/** oddSide's first reading: a block's odd and even lines (10 m of each) 3 m or more apart, the one further left the left curb
 *  (GeoSampa's pairs agree with the City's lots on 99.8% of the blocks both settle). → 'L', 'R' or null. */
export function pairSide(pieces) {
  const m = { odd: [0, 0], even: [0, 0] };
  for (const p of pieces) { const k = p.odd ? 'odd' : 'even'; m[k][0] += p.off * p.len; m[k][1] += p.len; }
  if (m.odd[1] < 10 || m.even[1] < 10) return null;
  const o = m.odd[0] / m.odd[1], e = m.even[0] / m.even[1];
  return Math.abs(o - e) >= APART ? (o > e ? 'L' : 'R') : null;
}
/** oddSide's second: its pieces clearly off the line, each saying which side its parity is on, 80% agreeing. → 'L', 'R' or null. */
export function voteSide(pieces) {
  const v = { L: 0, R: 0 };
  for (const p of pieces) {
    if (Math.abs(p.off) < SURE) continue;
    const lies = p.off > 0 ? 'L' : 'R';
    v[p.odd ? lies : lies === 'L' ? 'R' : 'L'] += p.len;
  }
  const t = v.L + v.R;
  return !t ? null : v.L >= 0.8 * t ? 'L' : v.R >= 0.8 * t ? 'R' : null;
}
/** A piece's side: its parity's side on the block (`odd`, the block's odd side), else, where the block's odd side isn't settled,
 *  the side it lies on. */
export const pieceSide = (p, odd) => (odd ? (p.odd ? odd : odd === 'L' ? 'R' : 'L') : p.off > 0 ? 'L' : 'R');

// ---------- which side is odd: the City's lots and their door numbers --------------------------------------------------------------

// The cadastre's spellings and OpenStreetMap's: BALTHAZAR / BALTAZAR, YPIRANGA / IPIRANGA, MORAES / MORAIS, LUIZ / LUIS, BRAZ / BRÁS,
// numbers as words ("Rua 13 de Maio", "R TREZE DE MAIO"; "Rua 25 de Março", "R VINTE E CINCO DE MARCO")
const NUM = ['', 'UM', 'DOIS', 'TRES', 'QUATRO', 'CINCO', 'SEIS', 'SETE', 'OITO', 'NOVE', 'DEZ', 'ONZE', 'DOZE', 'TREZE', 'QUATORZE', 'QUINZE',
  'DEZESSEIS', 'DEZESSETE', 'DEZOITO', 'DEZENOVE', 'VINTE'];
const numWords = (n) => (n <= 20 ? [NUM[n]] : n < 30 ? ['VINTE', NUM[n - 20]] : n === 30 ? ['TRINTA'] : ['TRINTA', 'UM']);
const spelled = (w) => w.replace(/TH/g, 'T').replace(/PH/g, 'F').replace(/Y/g, 'I').replace(/AE/g, 'AI').replace(/Z/g, 'S').replace(/(.)\1/g, '$1');
export const lotWords = (s) => nameWords(s).flatMap((w) => (/^\d+$/.test(w) && +w >= 1 && +w <= 31 ? numWords(+w) : [w])).map(spelled);
/** Whether a lot's street (the cadastre's "R BALTHAZAR DA VEIGA") is a block's (OpenStreetMap's "Rua Baltazar da Veiga"). */
export function lotStreet(lot, osm) { const a = lotWords(lot), b = lotWords(osm); return sameStreet(a, b) || sameStreet(b, a); }
// A line's street as its own name gives it (nm_local's), against a block's: the cadastre's spellings (lotWords), a Roman numeral or an
// ordinal as its number ("AV IV CENTENARIO" is "Avenida Quarto Centenário", "R XV DE NOVEMBRO" "Rua 15 de Novembro"), a letter apart
// in a word of 4 or more ("AV SEN CASIMIRO DA ROCHA" and OSM's "Avenida Senador Casemiro da Rocha", "R JAIRO GOIS" and "Rua Jairo
// Góes"), and one of its words missing from OSM's in a name of 3 or more ("LRG N SRA DO BOM PARTO", "Largo Nossa Senhora do Parto")
const romanOf = (w) => { if (w.length < 2 || !/^[IVX]+$/.test(w)) return 0; const v = { I: 1, V: 5, X: 10 }; let n = 0;
  for (let i = 0; i < w.length; i++) n += v[w[i]] < (v[w[i + 1]] || 0) ? -v[w[i]] : v[w[i]]; return n <= 31 ? n : 0; };
const ORDINALS = ['', 'PRIMEIRO', 'SEGUNDO', 'TERCEIRO', 'QUARTO', 'QUINTO', 'SEXTO', 'SETIMO', 'OITAVO', 'NONO', 'DECIMO'];
const placeWords = (s) => lotWords(s).flatMap((w) => { const n = romanOf(w) || Math.max(0, ORDINALS.indexOf(w)); return n ? numWords(n).map(spelled) : [w]; });
const oneOff = (a, b) => {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++e > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return e + (a.length - i) + (b.length - j) <= 1;
};
const nearWord = (a, b) => abbrev(a, b) || oneOff(a, b);
/** Whether a line's street (nm_local's: "AV IV CENTENARIO") is a block's (OpenStreetMap's: "Avenida Quarto Centenário"). */
export function lineStreet(za, osm) {
  const a = placeWords(za), b = placeWords(osm), same = (x, y) => sameStreet(x, y, nearWord) || sameStreet(y, x, nearWord);
  return same(a, b) || (a.length >= 3 && a.some((_, i) => same(a.filter((__, k) => k !== i), b)));
}
/** A lot's door number, the first of "79 89"; null for none ("S/N"). */
export const doorOf = (s) => { const m = /^\s*(\d+)/.exec(ws(s)); return m ? +m[1] : null; };
// a point against a block's line (metres): how far along it (t) and off it (+ left, - right looking along it)
function along(p, m) {
  let best = null, run = 0;
  for (let i = 1; i < p.length; i++) {
    const [x1, y1] = p[i - 1], [x2, y2] = p[i], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    if (!l2) continue;
    const s = Math.max(0, Math.min(1, ((m[0] - x1) * dx + (m[1] - y1) * dy) / l2)), d = Math.hypot(m[0] - x1 - s * dx, m[1] - y1 - s * dy);
    if (!best || d < best.d) best = { d, t: run + s * Math.sqrt(l2), off: (dx * (m[1] - y1) - dy * (m[0] - x1) > 0 ? 1 : -1) * d };
    run += Math.sqrt(l2);
  }
  return { ...best, len: run };
}
export const LOT = { min: 3, agree: 0.8, near: 60, front: 25 };
/**
 * GeoSampa's lots (the cache's lotes.json: each lot's street, door number and outline) on a 100 m grid. `of(b)`: the lots of block b's
 * own street along it, each { k: its door number, off: its middle's offset (m, + left of the line), front: its nearest corner's }, the
 * middle 3 to 60 m off the line and 3 m or more inside the block's ends.
 */
export function lotIndex(xy, lots) {
  const CELL = 100, cell = (v) => Math.floor(v / CELL), grid = new Map(), same = new Map();
  for (const l of lots) {
    const k = doorOf(l.n);
    if (k == null || !Array.isArray(l.g) || l.g.length < 3) continue;
    const ring = l.g.map(([E, N]) => xy(utmToLonLat(E, N))), c = ring.reduce((m, q) => [m[0] + q[0] / ring.length, m[1] + q[1] / ring.length], [0, 0]);
    const key = cell(c[0]) + ',' + cell(c[1]);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push({ s: l.s, k, c, ring });
  }
  const named = (s, name) => { const k = s + '|' + name; if (!same.has(k)) same.set(k, lotStreet(s, name)); return same.get(k); };
  function of(b) {
    const out = [];
    if (!b.name) return out;
    const p = b.coords.map(xy), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    for (let cx = cell(Math.min(...xs) - LOT.near); cx <= cell(Math.max(...xs) + LOT.near); cx++)
      for (let cy = cell(Math.min(...ys) - LOT.near); cy <= cell(Math.max(...ys) + LOT.near); cy++)
        for (const l of grid.get(cx + ',' + cy) || []) {
          if (!named(l.s, b.name)) continue;
          const f = along(p, l.c);
          if (f.t < 3 || f.t > f.len - 3 || Math.abs(f.off) < 3 || Math.abs(f.off) > LOT.near) continue;
          const front = l.ring.map((q) => along(p, q).off).filter((o) => Math.sign(o) === Math.sign(f.off)).reduce((m, o) => (Math.abs(o) < Math.abs(m) ? o : m), f.off);
          out.push({ k: l.k, off: f.off, front });
        }
    return out;
  }
  return { of };
}
/**
 * A block's odd side from its lots (lotIndex): an odd door left of the line, or an even one right of it, says odd is left; 'L' or 'R'
 * where 3 or more say it and 80% agree, else null. `mid`: the street's middle (m off the line) between where each side's lots front
 * it (the median of their nearest corners within 25 m of the line); 0, the line, where a side has none.
 */
export function lotSide(lots) {
  let L = 0, R = 0;
  for (const l of lots) if ((l.k % 2 === 1) === (l.off > 0)) L++; else R++;
  const n = L + R, odd = n >= LOT.min && Math.max(L, R) >= LOT.agree * n ? (L > R ? 'L' : 'R') : null;
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const fL = med(lots.filter((l) => l.off > 0 && Math.abs(l.front) <= LOT.front).map((l) => l.front));
  const fR = med(lots.filter((l) => l.off < 0 && Math.abs(l.front) <= LOT.front).map((l) => l.front));
  return { odd, L, R, mid: fL != null && fR != null ? (fL + fR) / 2 : 0 };
}
/**
 * A block's odd side from the next blocks of its street, a street's odd numbers running on along it: each block of the same name
 * meeting it end to end, the street turning 45° or less there, whose odd side is settled (`strong`: id → 'L' | 'R' | null, by its
 * lots or by its odd and even lines) says it, the same side looking the same way along the street. → 'L' or 'R' where they all
 * agree, else null. `ends`: node → the blocks ending there.
 */
export function streetSide(b, ends, strong, xy) {
  if (!b.name) return null;
  const p = b.coords.map(xy), says = new Set();
  const tangent = (q, end) => { const [a, z] = end ? [q[q.length - 2], q[q.length - 1]] : [q[0], q[1]], l = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1; return [(z[0] - a[0]) / l, (z[1] - a[1]) / l]; };
  b.ends.forEach((node, i) => {
    for (const n of ends.get(node) || []) {
      const odd = n !== b && n.name === b.name && strong.get(n.id);
      if (!odd || n.ends[0] === n.ends[1]) continue;
      const j = n.ends[0] === node ? 0 : 1, same = i !== j;   // n runs the way b does along the street where it meets b's other end
      const t = tangent(p, i), u = tangent(n.coords.map(xy), j), k = same ? 1 : -1;
      if ((t[0] * u[0] + t[1] * u[1]) * k < Math.SQRT1_2) continue;   // a turn of more than 45°: a corner, not the street running on
      says.add(same ? odd : odd === 'L' ? 'R' : 'L');
    }
  });
  return says.size === 1 ? [...says][0] : null;
}
export const OPPOSITE = 6;   // two lines of one parity this far apart (m) lie on the street's two curbs (a block's odd and even lines: 6 to 14 m)
export const FAR = 5;        // a line this far (m) past the street's middle, toward the other parity's curb, lies on that curb
/**
 * The lines the City's own data contradicts on a block whose lots (or its street's next blocks) settle its odd side (`ls`, lotSide):
 * left out, never guessed. A GeoSampa line lies up to about 5 m off its curb (on the blocks with both lines, the middle between them
 * lies 3 m or more off the street's middle on a third, 4 m or more on a quarter, up to 9 m), so only a line clearly on the other curb
 * counts. → Map(line → why):
 * - 'other curb': a line 6 m or more from the one of its parity lying furthest toward that parity's curb (two lines of one parity on
 *   the street's two curbs: Rua Constantino de Sousa's even lines);
 * - 'swapped': the odd and even lines (10 m of each, 3 m apart or more) in the order the lots contradict;
 * - 'far': on a block without both, a line 5 m or more past the street's middle toward the other parity's curb.
 * pieces: [{ f: its line, odd, off, len }].
 */
export function misplaced(pieces, ls) {
  const by = new Map();
  for (const q of pieces) { if (!by.has(q.f)) by.set(q.f, { f: q.f, odd: q.odd, off: 0, len: 0 }); const l = by.get(q.f); l.off += q.off * q.len; l.len += q.len; }
  const lines = [...by.values()].map((l) => ({ ...l, off: l.off / l.len })), out = new Map();
  // how far a line lies from x toward the other parity's curb (negative: toward its own)
  const sideOf = (odd) => (odd ? ls.odd : ls.odd === 'L' ? 'R' : 'L'), toward = (l, x) => (sideOf(l.odd) === 'L' ? x - l.off : l.off - x);
  for (const odd of [true, false]) {
    const g = lines.filter((l) => l.odd === odd);
    if (g.length < 2) continue;
    const ref = g.reduce((a, l) => (toward(l, a.off) < 0 ? l : a));   // the line furthest toward its parity's curb
    for (const l of g) if (toward(l, ref.off) >= OPPOSITE) out.set(l.f, 'other curb');
  }
  const left = lines.filter((l) => !out.has(l.f));
  const mean = (odd) => { const g = left.filter((l) => l.odd === odd), t = g.reduce((s, l) => s + l.len, 0); return t >= 10 ? g.reduce((s, l) => s + l.off * l.len, 0) / t : null; };
  const o = mean(true), e = mean(false);
  if (o != null && e != null && Math.abs(o - e) >= APART) {
    if ((o > e ? 'L' : 'R') !== ls.odd) for (const l of left) out.set(l.f, 'swapped');
    return out;
  }
  for (const l of left) if (toward(l, ls.mid) >= FAR) out.set(l.f, 'far');
  return out;
}
export const TRUST = 4;   // a line this far (m) or more from the street's middle lies on that curb, whatever its parity says
/**
 * The lines the City's own data contradicts (`bad`, misplaced's) whose place says their curb: each whose pieces lie, by length, TRUST m
 * or more from the street's middle (`mid`: between its lots' fronts, else OpenStreetMap's line) goes on the curb it lies on, as its
 * line is drawn; CET's parity (tx_lado) is what is wrong there (Street View, 19 December 2026: Rua Silva Bueno's east curb is Zona
 * Azul, 7 to 19, where the City's second even line lies). The others, nearer the middle, stay out. → Map(line → 'L' | 'R').
 */
export function trustLines(pieces, bad, mid = 0) {
  const by = new Map();
  for (const q of pieces) {
    if (!bad.has(q.f)) continue;
    if (!by.has(q.f)) by.set(q.f, [0, 0]);
    const l = by.get(q.f); l[0] += q.off * q.len; l[1] += q.len;
  }
  const out = new Map();
  for (const [f, [o, n]] of by) { const off = o / n - mid; if (Math.abs(off) >= TRUST) out.set(f, off > 0 ? 'L' : 'R'); }
  return out;
}

const topOf = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
export const MIN_M = 5;          // a side's rule needs one space's worth of curb
export const MIN_SHARE = 0.25;   // and its lines along a quarter of the block (less the corners), or MIN_OWN m (Lisbon's rule)
export const MIN_OWN = 30;
/** A side's lengths by use, hours and area → its rule, or { skip }: the use with the most curb, kept when it has MIN_M m and covers
 *  MIN_SHARE of the block's curb or MIN_OWN m; a side mostly of a use the map leaves out is left out. */
export function sideRule(len, blockLen) {
  const uses = Object.entries(len.use).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (!uses.length) return { skip: 'no lines' };
  const [use, own] = uses[0];
  if (own < MIN_M) return { skip: 'less than one space of curb' };
  if (own < MIN_OWN && own < MIN_SHARE * Math.max(blockLen - 20, blockLen / 2)) return { skip: 'a few spaces on a long block' };
  if (use !== 'paid') return { skip: `mostly ${use}` };
  const hours = topOf(len.hours), area = topOf(len.area);
  // (the night Zona Azul: paid in its hours, no parking in the others, the page's "paid, then no parking" view)
  return { use, hours, area, rules: [...paidRules(hours, area), ...(area === 'teatro' ? nightBan(hours) : [])],
    label: (len.parity.odd || 0) > (len.parity.even || 0) ? 'Odd side' : 'Even side' };
}
export const CORNER = 20;   // a stretch this close (m) to its block's end runs to it: the cross street's half, the 5 m the CTB keeps clear at a corner (art. 181, I), a space
export const CROSS_M = 3;   // a crosswalk's half width and the space either side of it (m): the CTB forbids parking on it (art. 181, VIII)
export const TRIM = 30;     // a line's end short of its block's, less than this (m) past a crosswalk or a taxi rank, the rest of it longer, ends there
/** Where a kept side is drawn: along its lines (joined across GAP m, Lisbon's), cut where `cuts` lie on its curb ([{ a, b, trim }],
 *  metres along the block: a mid-block crosswalk, a taxi rank, a boarding or loading space; one with `trim`, a crosswalk's or a taxi
 *  rank's, also takes a stretch's head or tail that stops short of the block's end (CORNER m or more from it) less than TRIM m past it
 *  where the rest is longer: that is a line running on past its last bay, as GeoSampa's on Avenida Angélica, R7, ran 22 m past a
 *  crosswalk into a taxi rank, 33 m short of Rua Novo Horizonte; one running on to the corner keeps its stretch), each stretch run to
 *  the block's end where it stops within CORNER m of it with no cut between, a space (SNAP m) at least; all its block when that
 *  leaves none of it out. Stricter than Lisbon's sideSpans, which draws a side whole once its lines cover 60% of it: GeoSampa's lines
 *  end where the Zona Azul does (Rua Baltazar da Veiga's even side, its line 16 to 84 m of 122, "Proibido estacionar" from No. 634
 *  to Avenida Santo Amaro). */
export function zaSpans(stretches, len, cuts = []) {
  // (each stretch [a, b, a is its line's own end, b is]: a cut's ends are no line's)
  let sp = spansOf(stretches, len).map(([a, b]) => [a, b, true, true]);
  for (const c of [...cuts].sort((x, y) => x.a - y.a)) sp = sp.flatMap(([a, b, ha, hb]) => {
    if (c.b <= a || c.a >= b) return [[a, b, ha, hb]];
    const head = [a, Math.max(a, c.a), ha, false], tail = [Math.min(b, c.b), b, false, hb], n = (x) => x[1] - x[0];
    const cutHead = c.trim && ha && n(head) < TRIM && n(tail) >= TRIM && a >= CORNER, cutTail = c.trim && hb && n(tail) < TRIM && n(head) >= TRIM && len - b >= CORNER;
    return (cutHead ? [tail] : cutTail ? [head] : [head, tail]).filter((x) => n(x) >= SNAP);
  });
  return spansOf(sp.map(([a, b]) => {
    if (a < CORNER) a = Math.max(0, ...cuts.filter((c) => c.b <= a).map((c) => c.b));
    if (len - b < CORNER) b = Math.min(len, ...cuts.filter((c) => c.a >= b).map((c) => c.a));
    return b - a >= SNAP ? [a, b] : b === len ? [Math.max(0, len - SNAP), len] : [a, Math.min(len, a + SNAP)];
  }), len, 0);
}

// ---------- what cuts a side: crosswalks, taxi ranks, the City's reserved spaces ------------------------------------------------

/** A crosswalk on a block (OpenStreetMap's highway=crossing, a node of its way) more than CORNER m from its ends (a corner's is the
 *  corner's): a cut on both curbs, CROSS_M m either side. */
export const crossCut = (t, len) => (t > CORNER && t < len - CORNER ? { a: t - CROSS_M, b: t + CROSS_M, trim: true, why: 'crosswalk' } : null);
export const RANK_M = 6;   // a taxi rank's space (m): OpenStreetMap's capacity of them, else 2
/** A taxi rank on one curb (OpenStreetMap's amenity=taxi): a way's own stretch along the block, or a node's capacity of spaces about
 *  it (`t0`, `t1`: along the block). */
export const rankCut = (t0, t1, capacity) => {
  const half = t1 > t0 ? 0 : (Math.max(1, +capacity || 2) * RANK_M) / 2;
  return { a: t0 - half, b: t1 + half, trim: true, why: 'taxi rank' };
};
// GeoSampa's reserved spaces (geoportal:vaga_especial: an address, a type, the spaces signed, inside the Zona Azul or not). Its types
// are spaces for the disabled (DF), the elderly (ID), trucks (CA), charter buses (FR), motorcycles (MO), couriers (MF) and bicycles
// (BK), and PK, which its page doesn't name; none is a boarding and drop-off space (embarque e desembarque, Rua Tavares Bastos by the
// Hospital São Camilo: R8), which no layer of GeoSampa's carries. The two of them a car may only stop in, to load or to board, are cut
// out of a Zona Azul side: the trucks' loading bays (CET's « carga e descarga ») and the charter buses' (their passengers' boarding),
// a space's metres by type, about its point. The others are parking spaces for someone (a motorcycle bay beside the Zona Azul's, a
// disabled bay among them, as Street View found them), left as the Zona Azul's lines draw them.
export const VAGA_M = { CA: 10, FR: 12 };
/** A boarding or loading space's cut, `t` along its block: its spaces' length about it; null for any other reserved space. */
export function vagaCut(p, t) {
  const k = ws(p.cd_tipo_area), m = (VAGA_M[k] || 0) * (+p.qt_numero_vaga_sinalizada || 0);
  return m ? { a: t - m / 2, b: t + m / 2, trim: false, why: k === 'CA' ? 'loading bay' : 'charter bus bay' } : null;
}
/** A reserved space's address ("R TAVARES BASTOS 612 OP", "RUA BENTO FREITAS OP 336", "R LAERTE ASSUNCAO, 367") → its street, door
 *  number and whether it is opposite that door (OP, OPOSTO, the complement's "OPOSTO"); null without a number. */
export function vagaAddress(addr, complement = '') {
  const m = /^(.*?)[\s,]+(?:(OP|OPOSTO|PX|PROX|N[º°]?)\s+)?(\d+)\b\s*(.*)$/i.exec(ws(addr));
  if (!m) return null;
  const opp = /^(OP|OPOSTO)$/i.test(m[2] || '') || /^(OP|OPOSTO)\b/i.test(m[4]) || /^OPOSTO\b/i.test(ws(complement));
  return { street: ws(m[1]), n: +m[3], opp };
}

// ---------- the bus lanes (GeoSampa's faixa_onibus, source CET) -----------------------------------------------------------------

// A right-hand bus lane's hours ("2ª a 6ª das 06-09h(C) e das 17-20h(B); Sáb. das 06-14h"): no car may run in it then, and its plates
// forbid parking on its curb ("Proibido 2ª a 6ª 17-20h" on Rua Silva Bueno, "Só ônibus 2ª a 6ª 17-20h" on its lane: Street View, 19
// December 2026). A window names its direction where the lane runs both ways at other hours ("(C)", toward the Centro; "(B)", the
// bairro; "(O)", west), else the lane's own (tx_sentido_faixa_corredor). The City's holiday notices: on a holiday « as faixas
// exclusivas de ônibus também estarão liberadas ».
const BUS_DAYS = { '2ª a 6ª': [1, 2, 3, 4, 5], '2ª a sáb.': [1, 2, 3, 4, 5, 6], '2ª a dom.': [0, 1, 2, 3, 4, 5, 6], 'sáb.': [6], 'dom.': [0] };
const BUS_DIR = { C: 'CENTRO', B: 'BAIRRO', N: 'NORTE', S: 'SUL', L: 'LESTE', O: 'OESTE' };
/** A lane's hours → [{ days, from, to, dir }] ("05h30" is "5:30"); 'all' for a lane at every hour ("INTEGRAL"); null for hours it
 *  can't read ("BLOQUEIO NA AV PAULISTA"). */
export function busWindows(text) {
  const t = ws(text);
  if (/^INTEGRAL$/i.test(t)) return 'all';
  const out = [];
  for (const seg of t.split(';').map(ws).filter(Boolean)) {
    const m = /^(2ª a 6ª|2ª a sáb\.|2ª a dom\.|sáb\.|dom\.) (das .+)$/i.exec(seg), days = m && BUS_DAYS[m[1].toLowerCase()];
    if (!days) return null;
    for (const part of m[2].split(/ e (?=das )/)) {
      const w = /^das (\d{1,2})(?:[h:](\d{2}))?-(\d{1,2})(?:[h:](\d{2}))?h?(?:\(([A-Z])\))?$/i.exec(ws(part));
      if (!w || (w[5] && !BUS_DIR[w[5].toUpperCase()])) return null;
      const hm = (h, mi) => (mi && +mi ? `${+h}:${mi}` : +h), from = hm(w[1], w[2]), to = hm(w[3], w[4]);
      if (!(toH(to) > toH(from)) || toH(to) > 24) return null;
      out.push({ days, from, to, dir: w[5] ? BUS_DIR[w[5].toUpperCase()] : null });
    }
  }
  return out.length ? out : null;
}
/** OpenStreetMap's one way of a road: 1 the way it is drawn, -1 against it, 0 both ways. */
export const onewayOf = (t = {}) => (/^(yes|1|true)$/i.test(t.oneway || '') || t.junction === 'roundabout' || (/^motorway/.test(t.highway || '') && t.oneway !== 'no') ? 1
  : /^(-1|reverse)$/i.test(t.oneway || '') ? -1 : 0);
export const MARCO_ZERO = [-46.633956, -23.550385];   // the Praça da Sé's Marco Zero: a lane "CENTRO" runs toward it, "BAIRRO" away
const COMPASS_DIR = { NORTE: [0, 1], SUL: [0, -1], LESTE: [1, 0], OESTE: [-1, 0], NORDESTE: [1, 1], NOROESTE: [-1, 1], SUDESTE: [1, -1], SUDOESTE: [-1, -1] };
/** Which way a lane's traffic runs along a block (`v`, its unit direction; `toCentre`, the unit vector from its middle to the Marco
 *  Zero): 1 the way the block runs, -1 against it, null when nothing says it clearly. A one-way road's own (OpenStreetMap's `oneway`),
 *  unless the lane's direction clearly runs against it (the layers disagree: null); a two-way road's from the lane's direction,
 *  "CENTRO", "BAIRRO" or a compass point, within 45° of the block. */
export function laneWay(dir, oneway, v, toCentre) {
  const c0 = dir === 'CENTRO' ? toCentre : dir === 'BAIRRO' ? [-toCentre[0], -toCentre[1]] : COMPASS_DIR[dir];
  const l = c0 ? Math.hypot(c0[0], c0[1]) : 0, c = l ? (v[0] * c0[0] + v[1] * c0[1]) / l : 0, clear = Math.abs(c) >= Math.SQRT1_2 ? Math.sign(c) : 0;
  if (oneway) return clear && clear !== oneway ? null : oneway;
  return clear || null;
}
/** A lane's windows as a side's no parking rules (flag 32: a holiday stops them). */
export const busRules = (wins) => wins.flatMap((w) => w.days.map((d) => [d, w.from, w.to, 31, 0, FLAG.NO_PARKING]));
/** Whether two weekly rules' windows meet on a day, by their day and hours: a rule on the holidays' dates (day -1) never does. */
export const overlaps = (a, b) => a[0] >= 0 && a[0] === b[0] && toH(a[1]) < toH(b[2]) && toH(b[1]) < toH(a[2]);

// ---------- the holidays: Brazil's, São Paulo State's and the City's -----------------------------------------------------------

const pad = (n) => String(n).padStart(2, '0');
const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** { "2026-01-25": "São Paulo's Anniversary", ... }, in English (lib/i18n-pt.js names them in Portuguese): the national holidays
 *  (Lei 662/1949 and Lei 10.607/2002; 12 October, Lei 6.802/1980; 20 November, Lei 14.759/2023), the State's Data Magna, 9 July (Lei
 *  estadual 9.497/1997), and the City's, 25 January, Good Friday and Corpus Christi (Lei municipal 14.485/2007), as the City's 2026
 *  calendar lists them (Decreto 64.862/2025). Carnival is no holiday ("ponto facultativo"): the Zona Azul runs by its signs. */
export function holidaysOf(years) {
  const out = {};
  for (const y of years) {
    const [mo, da] = easter(y), e = `${y}-${pad(mo)}-${pad(da)}`;
    Object.assign(out, {
      [`${y}-01-01`]: 'New Year\'s Day', [`${y}-01-25`]: 'São Paulo\'s Anniversary', [shift(e, -2)]: 'Good Friday', [`${y}-04-21`]: 'Tiradentes',
      [`${y}-05-01`]: 'Labour Day', [shift(e, 60)]: 'Corpus Christi', [`${y}-07-09`]: 'Constitutionalist Revolution', [`${y}-09-07`]: 'Independence Day',
      [`${y}-10-12`]: 'Our Lady of Aparecida', [`${y}-11-02`]: 'All Souls\' Day', [`${y}-11-15`]: 'Republic Day', [`${y}-11-20`]: 'Black Consciousness Day',
      [`${y}-12-25`]: 'Christmas Day',
    });
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

// ---------- the districts (GeoSampa writes them in capitals without accents) -----------------------------------------------------

export const DISTRICTS = {
  'AGUA RASA': 'Água Rasa', 'ALTO DE PINHEIROS': 'Alto de Pinheiros', ANHANGUERA: 'Anhanguera', ARICANDUVA: 'Aricanduva', 'ARTUR ALVIM': 'Artur Alvim',
  'BARRA FUNDA': 'Barra Funda', 'BELA VISTA': 'Bela Vista', BELEM: 'Belém', 'BOM RETIRO': 'Bom Retiro', BRAS: 'Brás', BRASILANDIA: 'Brasilândia',
  BUTANTA: 'Butantã', CACHOEIRINHA: 'Cachoeirinha', CAMBUCI: 'Cambuci', 'CAMPO BELO': 'Campo Belo', 'CAMPO GRANDE': 'Campo Grande',
  'CAMPO LIMPO': 'Campo Limpo', CANGAIBA: 'Cangaíba', 'CAPAO REDONDO': 'Capão Redondo', CARRAO: 'Carrão', 'CASA VERDE': 'Casa Verde',
  'CIDADE ADEMAR': 'Cidade Ademar', 'CIDADE DUTRA': 'Cidade Dutra', 'CIDADE LIDER': 'Cidade Líder', 'CIDADE TIRADENTES': 'Cidade Tiradentes',
  CONSOLACAO: 'Consolação', CURSINO: 'Cursino', 'ERMELINO MATARAZZO': 'Ermelino Matarazzo', 'FREGUESIA DO O': 'Freguesia do Ó', GRAJAU: 'Grajaú',
  GUAIANASES: 'Guaianases', IGUATEMI: 'Iguatemi', IPIRANGA: 'Ipiranga', 'ITAIM BIBI': 'Itaim Bibi', 'ITAIM PAULISTA': 'Itaim Paulista',
  ITAQUERA: 'Itaquera', JABAQUARA: 'Jabaquara', JACANA: 'Jaçanã', JAGUARA: 'Jaguara', JAGUARE: 'Jaguaré', JARAGUA: 'Jaraguá',
  'JARDIM ANGELA': 'Jardim Ângela', 'JARDIM HELENA': 'Jardim Helena', 'JARDIM PAULISTA': 'Jardim Paulista', 'JARDIM SAO LUIS': 'Jardim São Luís',
  'JOSE BONIFACIO': 'José Bonifácio', LAJEADO: 'Lajeado', LAPA: 'Lapa', LIBERDADE: 'Liberdade', LIMAO: 'Limão', MANDAQUI: 'Mandaqui',
  MARSILAC: 'Marsilac', MOEMA: 'Moema', MOOCA: 'Mooca', MORUMBI: 'Morumbi', PARELHEIROS: 'Parelheiros', PARI: 'Pari', 'PARQUE DO CARMO': 'Parque do Carmo',
  PEDREIRA: 'Pedreira', PENHA: 'Penha', PERDIZES: 'Perdizes', PERUS: 'Perus', PINHEIROS: 'Pinheiros', PIRITUBA: 'Pirituba', 'PONTE RASA': 'Ponte Rasa',
  'RAPOSO TAVARES': 'Raposo Tavares', REPUBLICA: 'República', 'RIO PEQUENO': 'Rio Pequeno', SACOMA: 'Sacomã', 'SANTA CECILIA': 'Santa Cecília',
  SANTANA: 'Santana', 'SANTO AMARO': 'Santo Amaro', 'SAO DOMINGOS': 'São Domingos', 'SAO LUCAS': 'São Lucas', 'SAO MATEUS': 'São Mateus',
  'SAO MIGUEL': 'São Miguel', 'SAO RAFAEL': 'São Rafael', SAPOPEMBA: 'Sapopemba', SAUDE: 'Saúde', SE: 'Sé', SOCORRO: 'Socorro', TATUAPE: 'Tatuapé',
  TREMEMBE: 'Tremembé', TUCURUVI: 'Tucuruvi', 'VILA ANDRADE': 'Vila Andrade', 'VILA CURUCA': 'Vila Curuçá', 'VILA FORMOSA': 'Vila Formosa',
  'VILA GUILHERME': 'Vila Guilherme', 'VILA JACUI': 'Vila Jacuí', 'VILA LEOPOLDINA': 'Vila Leopoldina', 'VILA MARIA': 'Vila Maria',
  'VILA MARIANA': 'Vila Mariana', 'VILA MATILDE': 'Vila Matilde', 'VILA MEDEIROS': 'Vila Medeiros', 'VILA PRUDENTE': 'Vila Prudente', 'VILA SONIA': 'Vila Sônia',
};

// ---------- fetching --------------------------------------------------------------------------------------------------------------

const ROADS = 'motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|service|pedestrian';
const boxesOf = (cells) => [...cells].sort().map((c) => { const [x, y] = c.split(',').map(Number), S = 0.005, M = 0.0015;
  return [(y * S - M).toFixed(4), (x * S - M).toFixed(4), ((y + 1) * S + M).toFixed(4), ((x + 1) * S + M).toFixed(4)].join(','); });
/** The roads around the lines: one box per 0.005° cell (about 550 m) a line touches, 0.0015° wider each way. */
export function roadsQuery(cells) {
  return `[out:json][timeout:300];(${boxesOf(cells).map((b) => `way["highway"~"^(${ROADS})$"](${b});`).join('')});out body geom;`;
}
/** The crosswalks (nodes of the roads) and the taxi ranks (nodes or ways) in the same boxes. */
export function curbQuery(cells) {
  return `[out:json][timeout:300];(${boxesOf(cells).map((b) => `node["highway"="crossing"](${b});node["amenity"="taxi"](${b});way["amenity"="taxi"](${b});`).join('')});out body geom;`;
}
const PARKS_QUERY = '[out:json][timeout:120];(way["leisure"="park"]["name"~"Ibirapuera|Aclimação|Bicicletas|Água Branca|Piqueri|Independência"](-23.66,-46.75,-23.48,-46.50);relation["leisure"="park"]["name"~"Ibirapuera|Aclimação|Bicicletas|Água Branca|Piqueri|Independência"](-23.66,-46.75,-23.48,-46.50););out geom;';
async function overpassQuery(q) {
  for (const url of OVERPASS) {
    try {
      const r = await fetchRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: q }) }, { tries: 2, log });
      const t = await r.text(), j = JSON.parse(t);
      if (Array.isArray(j.elements) && j.elements.length) return t;
      log(`${url}: nothing`);
    } catch (e) { log(`${url}: ${e.message}`); }
  }
  throw new Error('no Overpass instance answered');
}
/** OSM park ways and relations (out geom) → [{ name, polys: [[outer ring, ...holes], ...] }] in [lon, lat]. */
function parkPolys(osm) {
  const out = [];
  for (const e of osm.elements) {
    if (e.type === 'way' && Array.isArray(e.geometry)) out.push({ name: e.tags.name, rings: [e.geometry.map((g) => [g.lon, g.lat])] });
    else if (e.type === 'relation') out.push({ name: e.tags.name, rings: (e.members || []).filter((m) => m.role === 'outer' && Array.isArray(m.geometry)).map((m) => m.geometry.map((g) => [g.lon, g.lat])) });
  }
  return out;
}
export const LOT_M = 40;   // the lots read for a street's sides: those within this many metres of a Zona Azul line
/** GeoSampa's WFS 2.0 query (POSTed) for its lots (geoportal:lote_cidadao: each lot's street, door number and outline) within
 *  LOT_M m of `lines` (each a list of [E, N], EPSG:31983). */
export function lotsQuery(lines) {
  const curves = lines.map((c) => `<gml:curveMember><gml:LineString><gml:posList>${c.map(([E, N]) => `${E.toFixed(1)} ${N.toFixed(1)}`).join(' ')}</gml:posList></gml:LineString></gml:curveMember>`).join('');
  return '<wfs:GetFeature service="WFS" version="2.0.0" outputFormat="application/json" count="20000" xmlns:wfs="http://www.opengis.net/wfs/2.0" xmlns:fes="http://www.opengis.net/fes/2.0" xmlns:gml="http://www.opengis.net/gml/3.2">'
    + '<wfs:Query typeNames="geoportal:lote_cidadao" srsName="urn:ogc:def:crs:EPSG::31983">'
    + ['cd_numero_porta', 'nm_logradouro_completo', 'ge_poligono'].map((p) => `<wfs:PropertyName>${p}</wfs:PropertyName>`).join('')
    + `<fes:Filter><fes:DWithin><fes:ValueReference>ge_poligono</fes:ValueReference><gml:MultiCurve srsName="urn:ogc:def:crs:EPSG::31983">${curves}</gml:MultiCurve>`
    + `<fes:Distance uom="m">${LOT_M}</fes:Distance></fes:DWithin></fes:Filter></wfs:Query></wfs:GetFeature>`;
}
/** The lots near the Zona Azul lines, one query per 0.005° cell of the lines' first points → the cache's JSON: { lots: [{ s: street,
 *  n: door number, g: outline [[E, N], ...] (0.1 m) }] }, each lot once. */
export async function fetchLots(rows) {
  const groups = new Map();
  for (const f of rows) { const k = `${Math.floor(f.ll[0][0] / 0.005)},${Math.floor(f.ll[0][1] / 0.005)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f.geometry.coordinates); }
  const lots = new Map(), r1 = (v) => Math.round(v * 10) / 10;
  let n = 0;
  for (const [k, lines] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const j = await (await fetchRetry(SOURCES.lots.url, { method: 'POST', headers: { 'Content-Type': 'text/xml' }, body: lotsQuery(lines) }, { log })).json();
    if (!Array.isArray(j.features) || j.numberReturned < j.numberMatched) throw new Error(`GeoSampa lots, cell ${k}: ${j.numberReturned} of ${j.numberMatched}`);
    for (const f of j.features) {
      const g = f.geometry, ring = g && (g.type === 'MultiPolygon' ? g.coordinates[0][0] : g.type === 'Polygon' ? g.coordinates[0] : null);
      if (ring) lots.set(f.id, { s: ws(f.properties.nm_logradouro_completo), n: ws(f.properties.cd_numero_porta), g: ring.map(([E, N]) => [r1(E), r1(N)]) });
    }
    if (++n % 50 === 0) log(`lots: ${n} of ${groups.size} cells, ${lots.size} lots`);
  }
  return JSON.stringify({ layer: 'geoportal:lote_cidadao', within: LOT_M, lots: [...lots.values()] });
}

// ---------- build ------------------------------------------------------------------------------------------------------------

const xy = projector(-23.56, -46.65);   // metres around Avenida Paulista

async function main() {
  const refresh = process.argv.includes('--refresh');
  const za = JSON.parse(await cached(SOURCES.zonaAzul.file, async () => (await fetchRetry(SOURCES.zonaAzul.url, {}, { log })).text(), refresh));
  const dist = JSON.parse(await cached(SOURCES.districts.file, async () => (await fetchRetry(SOURCES.districts.url, {}, { log })).text(), refresh));
  const rows = za.features || [];
  const need = ['nm_local', 'tx_lado', 'qt_vaga_auto', 'qt_vaga_caminhao', 'qt_vaga_fretamento', 'hr_inicio_segunda_sexta', 'hr_termino_segunda_sexta',
    'hr_inicio_sabado', 'hr_termino_sabado', 'hr_inicio_domingo', 'hr_termino_domingo', 'hr_inicio_feriado', 'hr_termino_feriado', 'dt_carga'];
  if (rows.length < 4000 || rows.length !== za.totalFeatures || !need.every((k) => k in rows[0].properties) || !/31983/.test(JSON.stringify(za.crs || '')))
    throw new Error(`GeoSampa Zona Azul: ${rows.length} of ${za.totalFeatures}, a field missing or another CRS (the layer changed)`);
  for (const f of rows) {
    if (!f.geometry || f.geometry.type !== 'LineString') throw new Error(`GeoSampa Zona Azul ${f.id}: geometry ${f.geometry && f.geometry.type}`);
    if (!/^(PAR|IMPAR)$/.test(ws(f.properties.tx_lado))) throw new Error(`GeoSampa Zona Azul ${f.id}: side "${f.properties.tx_lado}"`);
    f.ll = f.geometry.coordinates.map(([E, N]) => utmToLonLat(E, N)).map(([lo, la]) => [r6(lo), r6(la)]);
  }
  const cells = new Set(rows.flatMap((f) => f.ll.map(([lo, la]) => `${Math.floor(lo / 0.005)},${Math.floor(la / 0.005)}`)));
  const osm = JSON.parse(await cached(SOURCES.osm.file, () => overpassQuery(roadsQuery(cells)), refresh));
  const parks = parkPolys(JSON.parse(await cached(SOURCES.parks.file, () => overpassQuery(PARKS_QUERY), refresh)));
  const { lots } = JSON.parse(await cached(SOURCES.lots.file, () => fetchLots(rows), refresh));
  if (!Array.isArray(lots) || lots.length < 40000) throw new Error(`GeoSampa lots: ${lots && lots.length} (the layer or its query changed)`);
  const curbOsm = JSON.parse(await cached(SOURCES.curb.file, () => overpassQuery(curbQuery(cells)), refresh));
  const wfs = async (src, need, min, geom) => {
    const j = JSON.parse(await cached(src.file, async () => (await fetchRetry(src.url, {}, { log })).text(), refresh)), fs_ = j.features || [];
    if (fs_.length < min || fs_.length !== j.totalFeatures || !need.every((k) => k in fs_[0].properties) || !/31983/.test(JSON.stringify(j.crs || '')) || fs_.some((f) => !f.geometry || f.geometry.type !== geom))
      throw new Error(`GeoSampa ${src.file}: ${fs_.length} of ${j.totalFeatures}, a field missing, another CRS or geometry (the layer changed)`);
    return fs_;
  };
  const busRows = await wfs(SOURCES.busLanes, ['nm_logradouro_faixa_corredor', 'tx_horario_funcionamento', 'nm_tipo_faixa_corredor', 'tx_localizacao', 'tx_sentido_faixa_corredor', 'tx_sentido_via_cet'], 5000, 'LineString');
  const vagaRows = await wfs(SOURCES.vagas, ['nm_endereco_vaga_especial', 'tx_complemento_endereco', 'qt_numero_vaga_sinalizada', 'cd_tipo_area', 'in_rotativo'], 4000, 'Point');
  log(`${rows.length} Zona Azul lines, ${osm.elements.length} OSM ways in ${cells.size} cells, ${parks.length} parks, ${lots.length} lots, ${busRows.length} bus lanes, ${vagaRows.length} reserved spaces, ${curbOsm.elements.length} crosswalks and taxi ranks`);

  // the named parks: a line's nearest within 600 m
  const parkOf = Object.fromEntries(Object.keys(PARKS).map((k) => [k, parks.filter((p) => PARKS[k].test(p.name || ''))]));
  for (const k of ['ibirapuera', 'aclimacao']) if (!parkOf[k].length) throw new Error(`OSM: no park for ${k}`);
  const ringDist = (m, ring) => { const p = ring.map(xy); let d = Infinity; for (let i = 1; i < p.length; i++) { const [x1, y1] = p[i - 1], [x2, y2] = p[i], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1;
    const s = Math.max(0, Math.min(1, ((m[0] - x1) * dx + (m[1] - y1) * dy) / l2)); d = Math.min(d, Math.hypot(m[0] - x1 - s * dx, m[1] - y1 - s * dy)); } return d; };
  const lineOf = new Map(rows.map((f) => [f.properties, f]));
  const parkNear = (p) => {
    const f = lineOf.get(p), mid = f.ll[Math.floor(f.ll.length / 2)], m = xy(mid);
    let best = null;
    for (const [k, list] of Object.entries(parkOf)) for (const park of list) {
      const inside = park.rings.some((r) => inPolys(mid, [[r]])), d = inside ? 0 : Math.min(...park.rings.map((r) => ringDist(m, r)));
      if (d <= 600 && (!best || d < best.d)) best = { k, d };
    }
    return best && best.k;
  };

  const blocks = blocksOf(osm.elements), index = blockIndex(xy, blocks), blockById = new Map(blocks.map((b) => [b.id, b]));

  // 1. each line's pieces (5 m) on the nearest block of the street its own name gives (nm_local's, lineStreet: never another street,
  // which put a square's lines on the streets around it and Praça José Molina's on a tunnel); before 19 December 2026 a piece with no
  // block of its street within 30 m took any street within 10 m (oldIndex, read only to count the lines that changed street)
  const oldIndex = blockIndex(xy, blocks, 50, sameStreet);
  const placed = [], lineUse = [], unplaced = [], moved = { lines: 0, metres: 0, ownNow: 0, outNow: 0, examples: [] };
  let pieces = 0;
  for (const f of rows) {
    const p = f.properties, u = useOf(p, parkNear), street = streetOf(p.nm_local);
    lineUse.push(u);
    let got = 0, changed = 0, other = 0;
    for (const q of piecesOf(xy, f.ll, 5)) {
      pieces++;
      const a = xy(q.from), z = xy(q.to), m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], l = Math.hypot(z[0] - a[0], z[1] - a[1]);
      const dir = l ? [(z[0] - a[0]) / l, (z[1] - a[1]) / l] : null, hit = index.near(m, dir, street, { maxOther: -1 }), was = oldIndex.near(m, dir, street);
      if (was && !was.named) other++;
      if (was && (!hit || hit.b.name !== was.b.name)) { changed++; moved.metres += q.len; }
      if (!hit) continue;
      got++;
      placed.push({ f, u, b: hit.b, t: hit.t, off: hit.off, len: q.len, odd: ws(p.tx_lado) === 'IMPAR', median: MEDIAN.test(ws(p.nm_local)) });
    }
    if (changed) {
      moved.lines++; if (got) moved.ownNow++; else moved.outNow++;
      if (moved.examples.length < 30) moved.examples.push(`${ws(p.nm_local)} (${ws(p.tx_lado)}): ${changed} of ${other || changed} pieces ${got ? 'now on its own street' : 'left out: no block of its street near it'}`);
    }
    if (!got) unplaced.push(`${ws(p.nm_local)} (${ws(p.tx_lado)}, ${u.use})`);
  }
  log(`${placed.length} of ${pieces} pieces placed, all on their own street; ${unplaced.length} lines not placed; ${moved.lines} lines changed street (${moved.ownNow} now on their own, ${moved.outNow} left out)`);

  // 2. each block's odd side: its lots' door numbers where they settle it, else its pieces off the line; each piece on its parity's
  // side, but the lines the lots contradict (misplaced) on the curb they clearly lie on (trustLines), else left out, as are those on a
  // block neither settles that lie near the line
  const byBlock = new Map();
  for (const q of placed) { if (!byBlock.has(q.b.id)) byBlock.set(q.b.id, []); byBlock.get(q.b.id).push(q); }
  // (a block's lots, else its odd and even lines, else the next blocks of its street, else its pieces clearly off the line)
  const lotIdx = lotIndex(xy, lots), bySide = new Map(), oddOf = new Map(), lotOf = new Map(), strong = new Map(), endsOf = new Map();
  // (a median's lines, MEDIAN, aren't read for the block's odd side: they lie along the median, on the side they lie)
  const curbOf = (list) => list.filter((q) => !q.median);
  for (const [id, list] of byBlock) { const ls = lotSide(lotIdx.of(blockById.get(id))); lotOf.set(id, ls); strong.set(id, ls.odd || pairSide(curbOf(list))); }
  for (const b of blocks) for (const n of b.ends) { if (!endsOf.has(n)) endsOf.set(n, []); endsOf.get(n).push(b); }
  const settled = { lots: 0, pair: 0, street: 0, vote: 0, neither: 0, linesAgainstLots: 0 }, outLines = new Map(), outM = {}, outEx = [];
  const trusted = new Map(), trustM = {}, trustEx = [];
  let byParity = 0, parityAgainst = 0, parityChecked = 0;
  for (const [id, list] of byBlock) {
    const b = blockById.get(id), ls = lotOf.get(id), curb = curbOf(list);
    const pair = !ls.odd && pairSide(curb), street = !ls.odd && !pair && streetSide(b, endsOf, strong, xy);
    const vote = !ls.odd && !pair && !street && voteSide(curb), odd = ls.odd || pair || street || vote || null, byLines = oddSide(curb);
    settled[ls.odd ? 'lots' : pair ? 'pair' : street ? 'street' : vote ? 'vote' : 'neither']++;
    if (ls.odd && byLines && byLines !== ls.odd) settled.linesAgainstLots++;
    oddOf.set(id, odd);
    const bad = ls.odd ? misplaced(curb, ls) : street ? misplaced(curb, { odd: street, mid: 0 }) : new Map();
    // (of those, the ones lying clearly on a curb go on it: trustLines)
    const trust = trustLines(curb, bad, ls.odd ? ls.mid : 0);
    for (const q of list) {
      // (a median's line says its side only SURE m off the line, as a piece's vote does: Praça Ramos de Azevedo's "canteiro central
      // frente ao teatro", 1.5 m off the theatre's lane, drew its curb, which Street View found signed "Proibido estacionar")
      const lone = q.median || !odd, kept = !lone && trust.get(q.f), why = lone ? Math.abs(q.off) < (q.median ? SURE : LIES_M) && 'side unknown' : !kept && bad.get(q.f);
      if (kept) {
        trustM[bad.get(q.f)] = (trustM[bad.get(q.f)] || 0) + q.len;
        if (!trusted.has(q.f)) { trusted.set(q.f, bad.get(q.f)); if (trustEx.length < 40) trustEx.push(`${ws(q.f.properties.nm_local)} (${ws(q.f.properties.tx_lado)}, ${b.name || id}): ${bad.get(q.f)}, on the ${kept === odd ? 'odd' : 'even'} curb`); }
      }
      if (why) {
        outM[why] = (outM[why] || 0) + q.len;
        if (!outLines.has(q.f)) { outLines.set(q.f, why); if (outEx.length < 40) outEx.push(`${ws(q.f.properties.nm_local)} (${ws(q.f.properties.tx_lado)}, ${b.name || id}): ${why}`); }
        continue;
      }
      const lies = q.off > 0 ? 'L' : 'R', side = kept || (lone ? lies : pieceSide(q, odd));
      // (a piece placed where it lies, a median's or one on a block nothing settles, or one of a line placed by its place, says nothing of
      // its parity)
      if (!lone && !kept && side !== lies) byParity++;
      if (!lone && !kept && Math.abs(q.off) >= SURE) { parityChecked += q.len; if (side !== lies) parityAgainst += q.len; }
      const k = id + '|' + side;
      if (!bySide.has(k)) bySide.set(k, { use: {}, hours: {}, area: {}, parity: {}, street: {}, at: {}, pieces: [] });
      const s = bySide.get(k), add = (o, x, n = q.len) => { o[x] = (o[x] || 0) + n; };
      add(s.use, q.u.use); add(s.street, streetOf(q.f.properties.nm_local)); add(s.parity, (kept ? side === odd : q.odd) ? 'odd' : 'even');
      if (q.u.use === 'paid') { add(s.hours, q.u.hours); add(s.area, q.u.area); }
      (s.at[q.u.use] ||= []).push([q.t - q.len / 2, q.t + q.len / 2]);
      s.pieces.push(q);
    }
  }

  // 3. what cuts a side's stretches: OpenStreetMap's crosswalks mid-block (both curbs) and taxi ranks (their curb), GeoSampa's
  // loading and charter bus bays (their curb)
  const cutsAt = new Map(), addCut = (k, c) => { if (!cutsAt.has(k)) cutsAt.set(k, []); cutsAt.get(k).push(c); };
  const blocksOfWay = new Map();
  for (const b of blocks) { if (!blocksOfWay.has(b.way)) blocksOfWay.set(b.way, []); blocksOfWay.get(b.way).push(b); }
  const curbStats = { crosswalks: 0, crosswalksMidBlock: 0, ranks: 0, ranksPlaced: 0, ranksOnTheLine: 0, vagas: vagaRows.length, vagasCutting: 0, vagasPlaced: 0, vagasByPlace: 0, vagasByNumber: 0, vagasPlaceAgainstNumber: 0, vagasUnplaced: 0, vagasCuttingByKind: {} };
  {
    const crossing = new Map(curbOsm.elements.filter((e) => e.type === 'node' && e.tags && e.tags.highway === 'crossing').map((e) => [e.id, [e.lon, e.lat]]));
    curbStats.crosswalks = crossing.size;
    for (const w of osm.elements) if (w.type === 'way' && Array.isArray(w.nodes)) for (const n of w.nodes) {
      const at = crossing.get(n);
      if (!at) continue;
      for (const b of blocksOfWay.get(w.id) || []) {
        if (!bySide.has(b.id + '|L') && !bySide.has(b.id + '|R')) continue;
        const f = along(b.coords.map(xy), xy(at)), c = f.d < 1 && crossCut(f.t, f.len);
        if (c) { curbStats.crosswalksMidBlock++; addCut(b.id + '|L', c); addCut(b.id + '|R', c); }
      }
    }
    for (const e of curbOsm.elements.filter((x) => x.tags && x.tags.amenity === 'taxi')) {
      curbStats.ranks++;
      const pts = e.type === 'node' ? [[e.lon, e.lat]] : (e.geometry || []).map((g) => [g.lon, g.lat]);
      if (!pts.length) continue;
      const mid = pts[Math.floor(pts.length / 2)], hit = index.near(xy(mid), null, '', { maxOther: 20, cosMin: 0 });
      if (!hit) continue;
      const fs_ = pts.map((q) => along(hit.b.coords.map(xy), xy(q))), off = fs_.reduce((t, f) => t + f.off, 0) / fs_.length;
      if (Math.abs(off) < SURE) { curbStats.ranksOnTheLine++; continue; }
      curbStats.ranksPlaced++;
      addCut(hit.b.id + '|' + (off > 0 ? 'L' : 'R'), rankCut(Math.min(...fs_.map((f) => f.t)), Math.max(...fs_.map((f) => f.t)), e.tags.capacity));
    }
    for (const f of vagaRows) {
      const p = f.properties, adr = vagaAddress(p.nm_endereco_vaga_especial, p.tx_complemento_endereco) || { street: streetOf(ws(p.nm_endereco_vaga_especial).replace(/\s+\d.*$/, '')), n: null, opp: false };
      const [E, N] = f.geometry.coordinates, hit = index.near(xy(utmToLonLat(E, N)), null, adr.street, { maxD: 30, maxOther: -1, cosMin: 0 });
      if (!hit) { curbStats.vagasUnplaced++; continue; }
      const odd = oddOf.get(hit.b.id), byNumber = odd && adr.n ? ((adr.n % 2 === 1) !== adr.opp ? odd : odd === 'L' ? 'R' : 'L') : null;
      const byPlace = Math.abs(hit.off) >= SURE ? (hit.off > 0 ? 'L' : 'R') : null, side = byPlace || byNumber;
      if (byPlace && byNumber && byPlace !== byNumber) curbStats.vagasPlaceAgainstNumber++;
      if (!side) { curbStats.vagasUnplaced++; continue; }
      curbStats.vagasPlaced++; curbStats[byPlace ? 'vagasByPlace' : 'vagasByNumber']++;
      const c = vagaCut(p, hit.t);
      if (c) addCut(hit.b.id + '|' + side, { ...c, id: f.id });
    }
  }

  // 4. each side's rule, drawn along its lines less what cuts them
  const sideOut = new Map(), skipped = [], cutStats = { sides: 0, metres: 0, sidesGone: 0, byWhy: {}, metresByWhy: {}, examples: [] };
  const spanLen = (sp) => sp.reduce((t, [a, z]) => t + z - a, 0);
  for (const [k, s] of bySide) {
    const b = blockById.get(k.split('|')[0]), r = sideRule(s, b.len);
    if (r.skip) { skipped.push({ side: k, street: b.name, why: r.skip }); continue; }
    const cuts = cutsAt.get(k) || [], spans = zaSpans(s.at.paid, b.len, cuts);
    if (cuts.length) {
      const before = zaSpans(s.at.paid, b.len), lost = spanLen(before) - spanLen(spans);
      if (lost > 0.5) {
        cutStats.sides++; cutStats.metres += lost;
        // (each kind of cut's own share: the side drawn with that kind alone)
        for (const why of new Set(cuts.map((c) => c.why))) {
          const own = spanLen(before) - spanLen(zaSpans(s.at.paid, b.len, cuts.filter((c) => c.why === why)));
          if (own > 0.5) { cutStats.byWhy[why] = (cutStats.byWhy[why] || 0) + 1; cutStats.metresByWhy[why] = (cutStats.metresByWhy[why] || 0) + own; }
        }
        if (cutStats.examples.length < 25) cutStats.examples.push(`${b.name} (${k}): ${before.map((x) => x.map(Math.round).join('-')).join(', ')} → ${spans.map((x) => x.map(Math.round).join('-')).join(', ') || 'none'} of ${Math.round(b.len)} m (${[...new Set(cuts.map((c) => c.why))].join(', ')})`);
        for (const c of cuts) if (c.id && spanLen(zaSpans(s.at.paid, b.len, [c])) < spanLen(before) - 0.5) { curbStats.vagasCutting++; curbStats.vagasCuttingByKind[c.why] = (curbStats.vagasCuttingByKind[c.why] || 0) + 1; }
      }
    }
    if (!spans.length) { cutStats.sidesGone++; skipped.push({ side: k, street: b.name, why: 'cut away (crosswalks, taxi ranks, loading bays)' }); continue; }
    sideOut.set(k, { ...r, s, spans });
  }

  // 5. the bus lanes along the Zona Azul's sides: a right-hand exclusive lane's hours no parking on its curb (flag 32, a holiday
  // stopping them), the side's "paid, then no parking" view; never where they meet its paid hours (the City's two layers disagree)
  const wayTags = new Map(osm.elements.filter((e) => e.type === 'way').map((e) => [e.id, e.tags || {}]));
  const busStats = { lanes: busRows.length, rightExclusive: 0, unread: 0, allHours: 0, alongZonaAzul: 0, sides: 0, windows: 0, clashing: 0, noDirection: 0, partly: 0, examples: [], clashExamples: [] };
  const busOn = new Map();   // side key → its lanes' windows, by days and hours
  for (const f of busRows) {
    const p = f.properties;
    if (ws(p.tx_localizacao) !== 'DIREITA' || ws(p.nm_tipo_faixa_corredor) !== 'EXCLUSIVA') continue;
    busStats.rightExclusive++;
    const wins = busWindows(p.tx_horario_funcionamento);
    if (!wins) { busStats.unread++; continue; }
    const street = streetOf(ws(p.nm_logradouro_faixa_corredor)), ll = f.geometry.coordinates.map(([E, N]) => utmToLonLat(E, N)), at = new Map();
    for (const q of piecesOf(xy, ll, 5)) {
      const a = xy(q.from), z = xy(q.to), m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], l = Math.hypot(z[0] - a[0], z[1] - a[1]);
      const hit = index.near(m, l ? [(z[0] - a[0]) / l, (z[1] - a[1]) / l] : null, street, { maxOther: -1 });
      if (!hit || (!sideOut.has(hit.b.id + '|L') && !sideOut.has(hit.b.id + '|R'))) continue;
      if (!at.has(hit.b.id)) at.set(hit.b.id, []);
      at.get(hit.b.id).push([hit.t - q.len / 2, hit.t + q.len / 2]);
    }
    for (const [id, st] of at) {
      const b = blockById.get(id), lane = zaSpans(st, b.len), pb = b.coords.map(xy), u = [pb[pb.length - 1][0] - pb[0][0], pb[pb.length - 1][1] - pb[0][1]], ul = Math.hypot(...u) || 1;
      const mid = pb[Math.floor(pb.length / 2)], c0 = xy(MARCO_ZERO), cl = Math.hypot(c0[0] - mid[0], c0[1] - mid[1]) || 1;
      const v = [u[0] / ul, u[1] / ul], toCentre = [(c0[0] - mid[0]) / cl, (c0[1] - mid[1]) / cl], oneway = onewayOf(wayTags.get(b.way));
      for (const w of wins === 'all' ? [{ all: true, dir: null }] : wins) {
        const way = laneWay(w.dir || ws(p.tx_sentido_faixa_corredor).toUpperCase() || null, oneway, v, toCentre);
        if (!way) { busStats.noDirection++; continue; }
        const k = id + '|' + (way === 1 ? 'R' : 'L'), side = sideOut.get(k);
        if (!side) continue;
        // (along most of the side as it is drawn)
        const over = side.spans.reduce((t, [a, z]) => t + lane.reduce((x, [c, d]) => x + Math.max(0, Math.min(z, d) - Math.max(a, c)), 0), 0);
        if (over < 0.5 * spanLen(side.spans)) { if (over > 0) busStats.partly++; continue; }
        if (w.all) { busStats.allHours++; if (busStats.clashExamples.length < 15) busStats.clashExamples.push(`${b.name} (${k}): a lane at every hour (INTEGRAL) along its Zona Azul`); continue; }
        if (!busOn.has(k)) busOn.set(k, new Map());
        busOn.get(k).set(w.days.join('') + '|' + w.from + '-' + w.to, w);
      }
    }
  }
  for (const [k, wins] of busOn) {
    const side = sideOut.get(k), b = blockById.get(k.split('|')[0]), add = [];
    busStats.alongZonaAzul++;
    for (const w of wins.values()) {
      const rules = busRules([w]);
      if (rules.some((r) => side.rules.some((q) => overlaps(r, q)))) {
        busStats.clashing++;
        if (busStats.clashExamples.length < 15) busStats.clashExamples.push(`${b.name} (${k}): the lane's ${w.from}-${w.to} on days ${w.days.join('')} meets its Zona Azul (${side.hours})`);
        continue;
      }
      add.push(...rules); busStats.windows++;
    }
    if (!add.length) continue;
    busStats.sides++;
    side.rules = [...side.rules, ...add].sort(ruleOrder);
    if (busStats.examples.length < 25) busStats.examples.push(`${b.name} (${k}): paid ${side.hours}; no parking ${[...new Map(add.map((r) => [r[1] + '-' + r[2], r])).values()].map((r) => `${r[1]}-${r[2]}`).join(', ')}`);
  }
  log(`bus lanes: ${busStats.rightExclusive} right-hand exclusive, ${busStats.sides} Zona Azul sides get their hours (${busStats.clashing} windows meet the paid hours, ${busStats.allHours} lanes at every hour); cuts: ${cutStats.sides} sides drawn shorter, ${cutStats.sidesGone} gone`);

  // the districts: a block's is the one its middle lies in
  const districts = dist.features.map((d) => ({ name: DISTRICTS[ws(d.properties.nm_distrito_municipal)] || ws(d.properties.nm_distrito_municipal),
    polys: polysOf(d.geometry).map((poly) => poly.map((ring) => ring.map(([E, N]) => utmToLonLat(E, N)))) }));
  for (const d of districts) d.box = d.polys.flat(2).reduce((bb, [lo, la]) => [Math.min(bb[0], lo), Math.min(bb[1], la), Math.max(bb[2], lo), Math.max(bb[3], la)], [Infinity, Infinity, -Infinity, -Infinity]);
  const districtOf = (pt) => (districts.find((d) => pt[0] >= d.box[0] && pt[0] <= d.box[2] && pt[1] >= d.box[1] && pt[1] <= d.box[3] && inPolys(pt, d.polys)) || {}).name || '';

  // 6. blocks out: names, cross streets, the district; a block with a side drawn only along its lines cut where its sides begin
  // and end (Lisbon's way: each piece "<block>.1", ".2"... carries the sides drawn along it)
  const cross = crossNames(blocks);
  const sidesOf = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!sidesOf.has(id)) sidesOf.set(id, []); sidesOf.get(id).push([lr, v]); }
  const out = [], counts = Object.fromEntries(Object.keys(PAID).map((k) => [k, 0])), partial = { sides: 0, examples: [] }, labelMixed = [];
  let unnamedStreet = 0, nSides = 0, cutBlocks = 0, withOdd = 0;
  for (const [id, sides] of sidesOf) {
    const b = blockById.get(id), [a, z] = cross.get(b), odd = oddOf.get(id);
    if (!b.name) unnamedStreet++;
    sides.sort((x, y) => x[0].localeCompare(y[0]));
    // the side's label: the parity of most of its curb, as the layer gives it; the block's odd side when its pieces settle it, else
    // the side a lone odd (or even) side's label gives
    const o = odd || (sides.length === 1 ? (sides[0][1].label === 'Odd side' ? sides[0][0] : sides[0][0] === 'L' ? 'R' : 'L') : null);
    if (o) withOdd++;
    for (const [lr, v] of sides) {
      nSides++; counts[v.area]++;
      const p = v.s.parity, t = (p.odd || 0) + (p.even || 0);
      if (Math.min(p.odd || 0, p.even || 0) > 0.2 * t) labelMixed.push(`${b.name} (${id} ${lr}): odd ${Math.round(p.odd || 0)} m, even ${Math.round(p.even || 0)} m`);
    }
    const label = (lr, v) => (o ? (lr === o ? 'Odd side' : 'Even side') : v.label);
    const mid = b.coords[Math.floor(b.coords.length / 2)];
    const base = { s: b.name || topOf(Object.assign({}, ...sides.map(([, v]) => v.s.street))), l: [...new Set([a, z].filter(Boolean))].join(' - '),
      ...(districtOf(mid) ? { h: districtOf(mid) } : {}), ...(o ? { o } : {}) };
    const cuts = cutsOf(b.len, sides.flatMap(([, v]) => v.spans));
    if (cuts.length === 2) {
      out.push({ c: id, ...base, g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d: sides.map(([lr, v]) => [lr, label(lr, v), v.rules]) });
      continue;
    }
    cutBlocks++;
    const ps = cuts.slice(1).map((q, i) => ({ p: cuts[i], q, here: [] }));
    const over = (v, { p, q }) => v.spans.reduce((t, [s0, s1]) => t + Math.max(0, Math.min(q, s1) - Math.max(p, s0)), 0);
    for (const side of sides) {
      const mine = ps.filter((x) => 2 * over(side[1], x) >= x.q - x.p);
      const on = mine.length ? mine : [ps.reduce((best, x) => (over(side[1], x) > over(side[1], best) ? x : best))];
      on.forEach((x) => x.here.push(side));
      if (on.reduce((t, x) => t + x.q - x.p, 0) < b.len - 1) { partial.sides++; partial.examples.push(`${b.name} (${id} ${side[0]}): ${on.map((x) => `${Math.round(x.p)}-${Math.round(x.q)}`).join(', ')} of ${Math.round(b.len)} m`); }
    }
    let n = 0;
    for (const { p, q, here } of ps) {
      if (!here.length) continue;
      const g = sliceLine(xy, b.coords, p, q);
      // (a piece's odd side is the block's: the same direction)
      out.push({ c: `${id}.${++n}`, ...base, g: g.map(([lo, la]) => [r6(lo), r6(la)]), d: here.map(([lr, v]) => [lr, label(lr, v), v.rules]) });
    }
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  log(`${out.length} blocks and pieces, ${nSides} sides (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}); ${partial.sides} drawn only along their lines (${cutBlocks} blocks cut); ${skipped.length} sides left out`);

  // the welcome card's neighborhoods: the districts with the most blocks, framed by their blocks (2nd to 98th percentile)
  const byHood = {};
  for (const x of out) if (x.h) (byHood[x.h] ||= []).push(...x.g);
  const neighborhoods = Object.entries(byHood).filter(([, pts]) => pts.length >= 40).sort(([p], [q]) => p.localeCompare(q, 'pt')).map(([n, pts]) => {
    const sorted = (k) => pts.map((q) => q[k]).sort((p2, q2) => p2 - q2), at = (v, q) => v[Math.floor(q * (v.length - 1))];
    const lo = sorted(0), la = sorted(1);
    return { name: n, bbox: [at(lo, 0.02), at(la, 0.02), at(lo, 0.98), at(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
  });

  // 7. write
  const holidays = holidaysOf([2026, 2027]);
  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString(), fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lists = new Set(out.flatMap((x) => x.d.flatMap(([, , rules]) => rules.map((r) => r[6]).filter((v) => typeof v === 'string'))));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [PAGES.licence, SOURCES.osm.page],
      license: 'A derived database of OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright) and of the Prefeitura de São Paulo\'s Zona Azul layer (GeoSampa, source CET, CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/); this file is offered under the ODbL 1.0, and the City\'s content in it under CC BY-SA 4.0, crediting GeoSampa / Prefeitura de São Paulo (source: CET).',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the OSM nodes at the block\'s two ends (".1", ".2" a piece of a block cut where its sides begin and end); paid sides (Zona Azul, flag 128: weekdays, Saturday and Sunday rules that holidays stop, and holiday hours as rules on the dates list `hol`, flag 128 | 1; a window past midnight cut there, its morning flag 128 | 1; the rate named by rule[7] in `paid`); the night Zona Azul\'s other hours no parking (flag 32 | 1); a right-hand bus lane\'s hours along a side no parking (flag 32, a holiday stopping them); o = the odd side (from the City\'s lots where they settle it); a side not listed is not in the data; outside a side\'s rules, the posted sign (city.json followSign)' },
    paid: PAID,
    dates: { hol: Object.keys(holidays), ...(lists.has('hol+1') ? { 'hol+1': Object.keys(holidays).map((d) => shift(d, 1)) } : {}) },
    b: out }));
  const city = cityJson({ bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map((v) => +v.toFixed(4))),
    neighborhoods, holidays, fetched: { za: fetched(SOURCES.zonaAzul.file), osm: fetched(SOURCES.osm.file), districts: fetched(SOURCES.districts.file), lots: fetched(SOURCES.lots.file),
      bus: fetched(SOURCES.busLanes.file), vagas: fetched(SOURCES.vagas.file), curb: fetched(SOURCES.curb.file) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const why = tally(lineUse.filter((u) => u.why), (u) => u.why);
  const props = rows.map((f) => f.properties);
  const report = {
    generated, preview: true,
    in: { lines: rows.length, loaded: tally(props, (p) => ws(p.dt_carga)), source: tally(props, (p) => ws(p.sg_fonte_original)), sides: tally(props, (p) => ws(p.tx_lado)),
      spaces: Object.fromEntries(['qt_vaga_auto', 'qt_vaga_caminhao', 'qt_vaga_fretamento', 'qt_vaga_idoso', 'qt_vaga_deficiente'].map((k) => [k, props.reduce((t, p) => t + (+p[k] || 0), 0)])),
      weekdays: tally(props, (p) => winKey(hoursOf(p).week) || 'none'), saturdays: tally(props, (p) => winKey(hoursOf(p).sat) || 'none'),
      sundays: tally(props, (p) => winKey(hoursOf(p).sun) || 'none'), holidays: tally(props, (p) => winKey(hoursOf(p).hol) || 'none'),
      osmWays: osm.elements.length, blocks: blocks.length, parks: parks.map((p) => p.name) },
    rules: {
      paid: 'A line with spaces any car may use: paid with a CAD in its hours, weekdays, Saturdays and Sundays as the layer gives them (a holiday stops them), and its holiday hours, where it has them, on the holidays. One CAD is an hour and a car may stay two (CET); around the Ibirapuera and Aclimação parks two hours, four at most, and at Praça Charles Miller three, six at most (CET\'s "Vagas especiais"). A window past midnight is cut there: its evening on its day, its morning on the next, whatever that date is.',
      night: 'The night Zona Azul (a line whose every window begins in the evening and ends past midnight: the Theatro Municipal\'s, 18 to 2 every day, holidays too): a CAD 2 hours, 4 at most (CET, Diário do Transporte 19 January 2023), and no parking at every other hour, as its plates read ("Rotativo pago, máximo 4h", "18-02h", "Proibido demais horários"; the layer has no field for either): the page\'s "paid, then no parking" view.',
      nightLines: rows.filter((f) => isNight(hoursOf(f.properties))).length,
      busLanes: { rule: 'a right-hand exclusive bus lane (geoportal:faixa_onibus, source CET: tx_localizacao DIREITA, EXCLUSIVA) with hours, along most of a Zona Azul side as it is drawn, on the curb right of its traffic (OpenStreetMap\'s one way, else its direction: toward the Marco Zero for "CENTRO", away for "BAIRRO", a compass point, within 45° of the block): its hours no parking on that side (flag 32, a holiday stopping them: « as faixas exclusivas de ônibus também estarão liberadas »), the "paid, then no parking" view; never a window meeting the side\'s own hours',
        ...busStats, metres: undefined },
      pastMidnight: rows.filter((f) => Object.values(hoursOf(f.properties)).some(crosses)).length,
      holidays: 'On a holiday the Zona Azul runs only where its signs give holiday hours: the City\'s notices for 12 October and 2 November 2026 name the Mercado da Cantareira, the Ibirapuera, Bicicletas, Água Branca, Aclimação and Piqueri parks, Praça Charles Miller and the Museu do Ipiranga, the places of the layer\'s lines with holiday hours.',
      byArea: tally(lineUse.filter((u) => u.use === 'paid'), (u) => u.area),
      leftOut: why,
    },
    placement: {
      method: 'Each line cut into 5 m pieces; each piece on the nearest OSM block of its street (the layer\'s abbreviated name matched word by word) within 30 m running within 37° of it, else any street within 10 m; its side the one its parity (PAR / IMPAR) has on that block. A block\'s odd side: its own street\'s lots (GeoSampa\'s lote_cidadao, within 40 m of a line) by their door numbers, an odd door left of the line or an even one right of it saying odd is left, where 3 or more say it and 80% agree; else its lines, where a block has both (10 m of each) whose offsets differ by 3 m or more, the one further left the left curb; else the next blocks of its street settled so, all agreeing (a street\'s odd numbers run on along it; the street turning 45° or less where they meet); else its pieces 2 m or more off the line (80% agreeing). A block none of these settles keeps each piece on the side it lies, 1 m or more off the line (a median\'s line too); nearer it, left out. Left out, never guessed, on a block the lots or its street settle: a line 6 m or more from another of its parity toward the other parity\'s curb, the odd and even lines in the order the lots contradict, and on a block without both a line 5 m or more past the street\'s middle (between its lots\' fronts) toward the other parity\'s curb. A side takes the use with the most curb, kept with 5 m of it and a quarter of the block\'s curb (less 20 m of corners) or 30 m.',
      pieces, placed: placed.length, onOwnStreet: placed.length, movedByParity: byParity,
      oddSide: { blocks: byBlock.size, byLots: settled.lots, byOddAndEvenLines: settled.pair, byTheStreetsNextBlocks: settled.street, byLinesOffTheLine: settled.vote,
        neither: settled.neither, linesAgainstLots: settled.linesAgainstLots,
        note: 'how each block\'s odd side was settled, in that order; linesAgainstLots: blocks the lots settle where the lines alone would have put it the other way (the lots win)' },
      leftOut: { lines: tally([...outLines.values()], (w) => w), metres: Object.fromEntries(Object.entries(outM).map(([k, v]) => [k, Math.round(v)])), examples: outEx },
      byPlace: { rule: `a line the City's own data contradicts (other curb, swapped, far) whose pieces lie ${TRUST} m or more from the street's middle goes on the curb it lies on: its parity (tx_lado), not its line, is wrong`,
        lines: tally([...trusted.values()], (w) => w), metres: Object.fromEntries(Object.entries(trustM).map(([k, v]) => [k, Math.round(v)])), examples: trustEx },
      byName: { rule: 'each piece on a block of the street its line\'s name gives (lineStreet), never another street; before 19 December 2026 a piece with no block of its street within 30 m took any street within 10 m',
        linesChangedStreet: moved.lines, nowOnTheirOwnStreet: moved.ownNow, leftOut: moved.outNow, metres: Math.round(moved.metres), examples: moved.examples },
      parityCheck: { metresOffTheLine: Math.round(parityChecked), againstTheirBlock: Math.round(parityAgainst), share: +(parityAgainst / Math.max(1, parityChecked)).toFixed(3),
        note: 'pieces 2 m or more off the line on a block whose odd side is settled: the metres lying on the other side than their parity\'s (moved to it)' },
      linesNotPlaced: unplaced.length, notPlacedExamples: unplaced.slice(0, 25),
      cuts: { rule: `a side is drawn along its lines less OpenStreetMap's crosswalks more than ${CORNER} m from a block's ends (${CROSS_M} m either side, both curbs), its taxi ranks (a way's stretch, or a node's capacity of ${RANK_M} m spaces, 2 without one, on the curb it lies), each also taking a line's end short of its block's (${CORNER} m or more from it) less than ${TRIM} m past it, where the rest is longer, and GeoSampa's reserved spaces a car may only stop in, the trucks' loading bays (CA, ${VAGA_M.CA} m a space) and the charter buses' (FR, ${VAGA_M.FR} m), on the curb they lie (${SURE} m off the line), else by their door number; its other types (the disabled's, the elderly's, motorcycles', couriers', bicycles', PK) are parking for someone, and none is a boarding and drop-off space`,
        ...curbStats, sidesDrawnShorter: cutStats.sides, metres: Math.round(cutStats.metres), sidesGone: cutStats.sidesGone, sidesByCut: cutStats.byWhy,
        metresByCut: Object.fromEntries(Object.entries(cutStats.metresByWhy).map(([k, v]) => [k, Math.round(v)])), examples: cutStats.examples },
    },
    sides: { placed: bySide.size, kept: nSides, skipped: tally(skipped, (x) => x.why), skippedExamples: skipped.slice(0, 15).map((x) => `${x.street} (${x.side}): ${x.why}`),
      mixedParity: labelMixed.length, mixedParityExamples: labelMixed.slice(0, 10),
      alongLines: { rule: `a side is drawn along its lines (lines under ${GAP} m apart as one stretch), each stretch run to the block's end where it stops within ${CORNER} m of it; all its block when that leaves none of it out; the block cut into pieces where its sides begin and end`,
        sides: partial.sides, blocksCut: cutBlocks, examples: partial.examples.slice(0, 15) } },
    out: { blocks: sidesOf.size, entries: out.length, sides: nSides, bothSides: out.filter((x) => x.d.length === 2).length, byArea: counts, withOddSide: withOdd, unnamedStreet,
      districts: Object.keys(byHood).length, byHours: tally([...sideOut.values()], (v) => v.hours),
      segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(holidays).length, source: PAGES.calendar, rule: 'Brazil\'s national holidays, São Paulo State\'s (9 July) and the City\'s (25 January, Good Friday, Corpus Christi), as the City\'s 2026 calendar lists them; 2027 by the same laws. Carnival is a "ponto facultativo", no holiday.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/sao-paulo/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

// ---------- the city's facts and words ---------------------------------------------------------------------------------------

export function cityJson({ bounds, neighborhoods = [], holidays, fetched }) {
  const read = '2026-12-18';
  return {
    id: 'sao-paulo', name: 'São Paulo', region: 'Brazil', tz: 'America/Sao_Paulo',
    center: [-23.5615, -46.6560], zoom: 15, bounds,   // Avenida Paulista, Cerqueira César and the Jardins: the Zona Azul's busiest streets
    languages: ['pt-BR', 'en'],
    neighborhoods,
    holidays, holidaysSource: PAGES.calendar, holidayRule: 'all',
    // CTB art. 181, XVII: parking against a regulated parking sign's conditions, "grave" (Lei 13.146/2015), R$ 195,23 (art. 258,
    // Lei 13.281/2016), 5 points, the car towed (medida administrativa: remoção do veículo)
    fine: 'R$195.23', tow: 'sometimes', fineSource: PAGES.code,
    fineNote: 'Parking without a CAD, or past its time: a serious infraction (CTB art. 181, XVII), a fine of R$195.23 and 5 points on the license, and the car can be towed',
    // the night Zona Azul's other hours, its plates' "Proibido demais horários", and a bus lane's on its curb ("Proibido 2ª a 6ª
    // 17-20h"): parking where a sign forbids it, CTB art. 181, XVIII, "média", R$ 130,16 (art. 258, III), 4 points (art. 259, III), the
    // car towed (remoção do veículo)
    kindFines: { ban: 'R$130.16' },
    mixedAfterpass: 'Parking in the no parking hours: a fine of R$130.16 and 4 points, and the car can be towed.',
    // Outside a Zona Azul side's paid hours its plate can forbid parking at hours the City's data doesn't carry ("Proibido 2ª a 6ª
    // 07-21h" on Avenida República do Líbano, "Proibido 2ª a 6ª 06-09h" on Rua da Mooca, Street View, 19 December 2026): the side never
    // reads free there, nor "Park until", but "Posted sign" in gray, with no alerts (owner pick 2026-12-19, "Follow the plate";
    // city-page.mjs's followSign edits, city-hoods.mjs: "other hours: follow the posted sign")
    followSign: true,
    agency: 'CET (Companhia de Engenharia de Tráfego), Prefeitura de São Paulo', scheduleUrl: PAGES.rules,
    portal: SOURCES.zonaAzul.page, currency: 'BRL',
    kinds: true,   // paid sides (lib/city.js, index.html KIND)
    priceChecked: PRICE_CHECKED,
    sources: [
      { name: 'Zona Azul (GeoSampa, Prefeitura de São Paulo; source CET)', url: SOURCES.zonaAzul.page, license: 'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo (source: CET); data/sao-paulo/segments.json is offered under the ODbL and CC BY-SA 4.0', licenseUrl: PAGES.licence, derived: true, fetched: fetched.za },
      { name: 'Distritos (GeoSampa, Prefeitura de São Paulo): each block\'s neighborhood', url: SOURCES.districts.page, license: 'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo', licenseUrl: PAGES.licence, derived: true, fetched: fetched.districts },
      { name: 'Lotes (GeoSampa, Prefeitura de São Paulo): which side of each block is odd, by its lots\' door numbers', url: SOURCES.lots.page, license: 'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo', licenseUrl: PAGES.licence, derived: true, fetched: fetched.lots },
      { name: 'Faixas exclusivas (GeoSampa, Prefeitura de São Paulo; source CET): the bus lanes\' hours, no parking on their curb', url: SOURCES.busLanes.page, license: 'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo (source: CET)', licenseUrl: PAGES.licence, derived: true, fetched: fetched.bus },
      { name: 'Vagas especiais (GeoSampa, Prefeitura de São Paulo): the loading bays cut out of the Zona Azul', url: SOURCES.vagas.page, license: 'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo', licenseUrl: PAGES.licence, derived: true, fetched: fetched.vagas },
      { name: 'OpenStreetMap crosswalks and taxi ranks (cut out of the Zona Azul)', url: SOURCES.curb.page, license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched.curb },
      { name: 'OpenStreetMap streets (the blocks the lines are placed on)', url: SOURCES.osm.page, license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched.osm },
      { name: 'Tudo sobre Zona Azul Digital: the CAD, its hours and the longest stay (CET)', url: PAGES.rules, license: 'CET page', fetched: read },
      { name: 'Vagas especiais: the parks\' and Praça Charles Miller\'s CADs (CET)', url: PAGES.special, license: 'CET page', fetched: read },
      { name: 'The Theatro Municipal\'s night Zona Azul: 2 hours a CAD, 4 at most (CET, as Diário do Transporte reported it, 19 January 2023)', url: PAGES.night, license: 'News report', fetched: read },
      { name: 'Nova Zona Azul SP: the price of a CAD (the concession CET links)', url: PAGES.price, license: 'Concession page', fetched: read },
      { name: 'The holiday notices of 12 October and 2 November 2026: where the Zona Azul runs on a holiday, and the bus lanes released (Prefeitura de São Paulo)', url: PAGES.holidayNov2, license: 'City page', fetched: read },
      { name: 'Calendário de feriados 2026 (Decreto 64.862/2025, Prefeitura de São Paulo)', url: PAGES.calendar, license: 'City page', fetched: read },
      { name: 'Código de Trânsito Brasileiro (Lei 9.503/1997), articles 181, 258 and 259: the fine, its points and the tow', url: PAGES.code, license: 'Law', fetched: read },
    ],
    credit: 'Zona Azul: GeoSampa / Prefeitura de São Paulo, source CET (CC BY-SA 4.0). Streets: © OpenStreetMap contributors (ODbL).',
    creditUrl: PAGES.licence,
    paidNote: 'Pay with a CAD (Cartão Azul Digital) in a Zona Azul app; nothing goes on the dashboard',
    paidAfterpass: 'Without a CAD, or past its time: a fine of R$195.23 and 5 points, and the car can be towed.',
    words: {
      what: 'parking rules', tagline: 'the Zona Azul\'s paid curbs on every street',
      source: 'GeoSampa\'s open data',
      rule: 'São Paulo\'s Zona Azul is paid street parking run by CET: pay with a CAD (Cartão Azul Digital) in an app, R$6.95 for an hour, two hours at most, in the hours its signs give, most often Monday to Friday 7 AM to 7 PM and Saturday 7 AM to 1 PM. Around the Ibirapuera and Aclimação parks a CAD is two hours, four at most. By the Theatro Municipal the Zona Azul runs at night, 6 PM to 2 AM, a CAD two hours, four at most, and parking is forbidden at every other hour. Along a bus lane, parking is forbidden in the lane\'s hours. At any other hour, follow the posted sign: no CAD is needed, but the sign can forbid parking.',
      afterpass: 'Without a CAD, or past its time: a fine of R$195.23 and 5 points, and the car can be towed.',
      dataNotes: 'The curbs come from the City\'s Zona Azul layer on GeoSampa (source CET): lines along the curb with their side by house numbers, spaces and hours. Each was put on its own street in OpenStreetMap, on the side its house numbers are on, as the City\'s lots number them, or on the curb it clearly lies on, and is drawn where its line runs, less the crosswalks, taxi ranks and loading bays along it; a side shows the hours of most of its curb. A right-hand bus lane\'s hours (GeoSampa, source CET) are no parking on its curb. Lines near the street\'s middle that the City\'s data puts on the curb of the other numbers are left out, as are spaces only for trucks, charter buses or permit holders and the truck bays whose hours the layer leaves blank. Outside a curb\'s hours the map says to follow the posted sign: it can forbid parking at hours the data doesn\'t carry. A street the map leaves blank is not in the data, not free.',
      alerts: 'Alerts and calendar reminders run on São Paulo time. A paid curb has no alert: start the parking timer, and it pings you before your time runs out.',
      holidays: 'On holidays the Zona Azul runs only where its signs give holiday hours: around the Ibirapuera, Bicicletas, Água Branca, Aclimação and Piqueri parks, the Museu do Ipiranga, Praça Charles Miller and the Mercado da Cantareira; the bus lanes are released. Everywhere else no CAD is needed: follow the posted sign.',
    },
    words_pt: {
      name: 'São Paulo',
      // (in a driver's words and CET's: "1 CAD vale 2 horas", "o CAD vencido", "no entorno do Parque do Ibirapuera")
      rule: 'A Zona Azul de São Paulo é o estacionamento rotativo pago da CET: pague com um CAD (Cartão Azul Digital) comprado em um aplicativo, R$ 6,95 por uma hora, duas horas no máximo, no horário das placas, quase sempre de segunda a sexta, das 7h às 19h, e aos sábados, das 7h às 13h. No entorno dos parques do Ibirapuera e da Aclimação, um CAD vale duas horas, quatro no máximo. Junto ao Theatro Municipal, a Zona Azul é noturna, das 18h às 2h: um CAD vale duas horas, quatro no máximo, e é proibido estacionar nos demais horários. Ao longo de uma faixa exclusiva de ônibus, é proibido estacionar no horário da faixa. Nas outras horas, siga a placa: não é preciso CAD, mas a placa pode proibir estacionar.',
      afterpass: 'Sem CAD ou com o CAD vencido: multa de R$ 195,23 e 5 pontos na carteira, e o carro pode ser guinchado.',
      dataNotes: 'As vagas vêm da camada da Zona Azul da Prefeitura no GeoSampa (fonte: CET): linhas ao longo da guia, com o lado pela numeração, as vagas e o horário. Cada linha foi colocada na sua própria rua do OpenStreetMap, no lado que tem a sua numeração, como os lotes da Prefeitura a dão, ou na guia em que ela claramente está, e desenhada por onde ela passa, menos as faixas de pedestres, os pontos de táxi e as vagas de carga e descarga ao longo dela; cada lado mostra o horário da maior parte da sua guia. O horário de uma faixa exclusiva de ônibus à direita (GeoSampa, fonte: CET) é proibido estacionar na sua guia. Ficam de fora as linhas perto do meio da rua que os dados da Prefeitura põem na guia da outra numeração, as vagas só para caminhões, fretados ou credenciados, e as vagas de caminhão sem horário na camada. Fora do horário de uma guia, o mapa diz para seguir a placa: ela pode proibir estacionar em horas que os dados não têm. Uma rua que o mapa deixa em branco não está nos dados; não quer dizer que seja grátis.',
      alerts: 'Os alertas e os lembretes do calendário seguem o horário de São Paulo. Uma vaga paga não tem alerta: ative o temporizador, e ele avisa você antes de o tempo acabar.',
      holidays: 'Nos feriados, a Zona Azul só funciona onde as placas indicam horário de feriado: no entorno dos parques do Ibirapuera, das Bicicletas, da Água Branca, da Aclimação e do Piqueri; no entorno do Museu do Ipiranga; na Praça Charles Miller; e na Rua da Cantareira, junto ao Mercado Municipal; as faixas exclusivas de ônibus ficam liberadas. No resto da cidade, não é preciso CAD: siga a placa.',
      source: 'os dados abertos do GeoSampa',
      credit: 'Zona Azul: GeoSampa / Prefeitura de São Paulo, fonte CET (CC BY-SA 4.0). Ruas: © colaboradores do OpenStreetMap (ODbL).',
      fineNote: 'Estacionar sem CAD ou com o CAD vencido: infração grave (CTB, art. 181, XVII), multa de R$ 195,23 e 5 pontos na carteira, e o carro pode ser guinchado',
      paidNote: 'Pague com um CAD (Cartão Azul Digital) em um aplicativo da Zona Azul; não precisa deixar comprovante no painel',
      paidAfterpass: 'Sem CAD ou com o CAD vencido: multa de R$ 195,23 e 5 pontos, e o carro pode ser guinchado.',
      mixedAfterpass: 'Estacionar no horário proibido: multa de R$ 130,16 e 4 pontos, e o carro pode ser guinchado.',
      tagline: 'as vagas da Zona Azul de cada rua',
      zones: { 'Zona Azul': 'Zona Azul', 'Zona Azul by the park: R$6.95 a CAD, 2 hours each': 'Zona Azul do parque: 1 CAD (R$ 6,95) vale 2 horas',
        'Zona Azul at Praça Charles Miller: R$6.95 a CAD, 3 hours each': 'Zona Azul da Praça Charles Miller: 1 CAD (R$ 6,95) vale 3 horas',
        'Night Zona Azul by the Theatro Municipal: R$6.95 a CAD, 2 hours each': 'Zona Azul noturna do Theatro Municipal: 1 CAD (R$ 6,95) vale 2 horas' },
      // the readable pages' own words for this city's sources (scripts/cities/city-pages.mjs portugueseOf)
      pages: {
        'Zona Azul (GeoSampa, Prefeitura de São Paulo; source CET)': 'Zona Azul (GeoSampa, Prefeitura de São Paulo; fonte: CET)',
        'Distritos (GeoSampa, Prefeitura de São Paulo): each block\'s neighborhood': 'Distritos (GeoSampa, Prefeitura de São Paulo): o bairro de cada quadra',
        'Lotes (GeoSampa, Prefeitura de São Paulo): which side of each block is odd, by its lots\' door numbers': 'Lotes (GeoSampa, Prefeitura de São Paulo): o lado ímpar de cada quadra, pela numeração dos lotes',
        'The Theatro Municipal\'s night Zona Azul: 2 hours a CAD, 4 at most (CET, as Diário do Transporte reported it, 19 January 2023)': 'A Zona Azul noturna do Theatro Municipal: 1 CAD vale 2 horas, 4 no máximo (CET, segundo o Diário do Transporte, 19 de janeiro de 2023)',
        'News report': 'reportagem',
        'OpenStreetMap streets (the blocks the lines are placed on)': 'Ruas do OpenStreetMap (as quadras onde as linhas foram colocadas)',
        'Tudo sobre Zona Azul Digital: the CAD, its hours and the longest stay (CET)': 'Tudo sobre Zona Azul Digital: o CAD, o horário e o tempo máximo (CET)',
        'Vagas especiais: the parks\' and Praça Charles Miller\'s CADs (CET)': 'Vagas especiais: o CAD dos parques e da Praça Charles Miller (CET)',
        'Nova Zona Azul SP: the price of a CAD (the concession CET links)': 'Nova Zona Azul SP: o preço do CAD (a concessionária indicada pela CET)',
        'The holiday notices of 12 October and 2 November 2026: where the Zona Azul runs on a holiday, and the bus lanes released (Prefeitura de São Paulo)': 'Os avisos dos feriados de 12 de outubro e 2 de novembro de 2026: onde a Zona Azul funciona no feriado, e as faixas de ônibus liberadas (Prefeitura de São Paulo)',
        'Faixas exclusivas (GeoSampa, Prefeitura de São Paulo; source CET): the bus lanes\' hours, no parking on their curb': 'Faixas exclusivas (GeoSampa, Prefeitura de São Paulo; fonte: CET): o horário das faixas de ônibus, proibido estacionar na sua guia',
        'Vagas especiais (GeoSampa, Prefeitura de São Paulo): the loading bays cut out of the Zona Azul': 'Vagas especiais (GeoSampa, Prefeitura de São Paulo): as vagas de carga e descarga, fora da Zona Azul do mapa',
        'OpenStreetMap crosswalks and taxi ranks (cut out of the Zona Azul)': 'Faixas de pedestres e pontos de táxi do OpenStreetMap (fora da Zona Azul do mapa)',
        'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo (source: CET)': 'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo (fonte: CET)',
        'Calendário de feriados 2026 (Decreto 64.862/2025, Prefeitura de São Paulo)': 'Calendário de feriados 2026 (Decreto 64.862/2025, Prefeitura de São Paulo)',
        'Código de Trânsito Brasileiro (Lei 9.503/1997), articles 181, 258 and 259: the fine, its points and the tow': 'Código de Trânsito Brasileiro (Lei 9.503/1997), artigos 181, 258 e 259: a multa, os pontos e o guincho',
        'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo (source: CET); data/sao-paulo/segments.json is offered under the ODbL and CC BY-SA 4.0': 'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo (fonte: CET); data/sao-paulo/segments.json é oferecido sob a ODbL e a CC BY-SA 4.0',
        'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo': 'CC BY-SA 4.0, GeoSampa / Prefeitura de São Paulo',
        'ODbL 1.0, © OpenStreetMap contributors': 'ODbL 1.0, © colaboradores do OpenStreetMap', 'CET page': 'página da CET', 'Concession page': 'página da concessionária',
      },
    },
    // the share card (scripts/cities/og-city.mjs) in Brazil's Portuguese: a Zona Azul sign and the verdict, the sign in Geneva's
    // cerulean (og.sign: owner pick 2026-12-18, "Zona Azul blue", not CURB's red)
    og: { h1: 'São Paulo:<br>saiba onde<br>estacionar', h1Size: 60, sub: 'A Zona Azul de cada rua, com o horário e o preço.',
      from: 'com dados do GeoSampa', no: 'ZONA<br>AZUL', days: 'SEG A SEX', time: '7 <span class="to">às</span> 19 <small>H</small>', tow: '',
      plate: 'Pago hoje <em>até às 19h</em>', sign: '#0B8FCF' },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
