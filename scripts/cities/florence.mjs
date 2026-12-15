#!/usr/bin/env node
// Florence (Firenze) for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/florence.md).
//
// What this build reads:
//
//   Pulizia Strade (Comune di Firenze, SIT; "I dati vengono aggiornati settimanalmente, così come forniti da Alia SpA"): the
//   street cleaning schedule of the operator, Alia (Plures), one LineString per street segment (cod_arco, the Comune's arc) and
//   cleaning: the street (nome_strada), the weekday (giorno), the week (settimana: "prima settimana" to "quinta settimana", the
//   1st to 5th such weekday of the month, as the signs say "2° martedì del mese"; or "settimane dispari" / "settimane pari", the
//   weekday on odd or even calendar dates, as the signs say "venerdì dispari": the operator's FAQ and its lookup, docs) and the
//   hours (ora_da, ora_a). No side: the signs say the ban covers "tutta la sede stradale", so both sides carry it. Licence: the
//   Comune's metadata says CC BY-NC-SA 4.0 (the national catalogue CC BY 4.0); the owner's call is to credit the Comune and the
//   operator and mark segments.json with the share-alike licence.
//   Street graph (Città Metropolitana di Firenze, CC BY 4.0, its public WFS): the cross streets at each segment's ends.
//   Rioni (Comune di Firenze, CC BY 4.0): the 129 neighborhoods the Comune draws, a segment's by its middle.
//
// The holidays, as the signs say them (Street View, docs): a ban on a weekday of the month, by day or by night ("⚒ 2° venerdì del
// mese 00.00-06.00"), carries the working days symbol (⚒, "giorni feriali"), so it doesn't apply on a public holiday (the
// operator's FAQ); a ban on odd or even dates ("venerdì dispari 0.00-6.00") or on a Sunday has no such symbol, and the operator's
// own calendar keeps those nights on holidays, so it runs on them (flag 1). Italy's public holidays (law 260/1949, with 4
// October from 2026: law 151/2025) and 24 June, San Giovanni, Florence's patron day.
//
// Run: node scripts/cities/florence.mjs [--refresh]   (inputs cached in private/cache/florence/)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compass, crossStreets } from './santa-monica.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/florence/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/florence/';
const log = (...a) => console.error('[florence]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

const WFS = 'https://mappe.cittametropolitana.fi.it/geoserver/trasporti/wfs';
export const SOURCES = {
  sweep: { url: 'https://datigis.comune.fi.it/json/alia_spazzamenti.json', file: 'alia_spazzamenti.json',
    page: 'https://opendata.comune.fi.it/?q=metarepo/datasetinfo&id=pulizia-strade',
    meta: 'https://data.comune.fi.it/datastore/download.php?id=6948&type=1', national: 'https://www.dati.gov.it/view-dataset/dataset?id=pulizia-strade' },
  graph: { url: `${WFS}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=trasporti:infr_strade_grafo_fi_itergis&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&CQL_FILTER=${encodeURIComponent("cod_com_per='D612'")}`,
    file: 'grafo/grafo-firenze.json', page: 'https://www.dati.gov.it/view-dataset/dataset?id=grafo-stradale-citta-metropolitana-di-firenze1' },
  rioni: { url: 'https://data.comune.fi.it/datastore/download.php?id=7504&type=99&format=url&file_format=kml&file_id=22202', file: 'quartieri/rioni.kmz',
    page: 'https://www.dati.gov.it/view-dataset/dataset?id=rioni' },
};
export const PAGES = {
  lookup: 'https://aliaestra.it/ambiente/raccolta-e-pulizia-strade/pulizia-strade',
  odd: 'https://aliaestra.it/aiuto-e-guide/waste/pulizia-citt/spazzamento-strade/cartello-spazzamento-marted-dispari-cosa-significa',
  feriali: 'https://aliaestra.it/aiuto-e-guide/waste/pulizia-citt/spazzamento-strade/pulizia-strade-giorni-feriali-e-divieto-di-sosta',
  passed: 'https://aliaestra.it/aiuto-e-guide/waste/pulizia-citt/spazzamento-strade/spazzatrice-passata-posso-parcheggiare',
  christmas: 'https://edge.aliaserviziambientali.it/aliaservizi63f7-alia5f85-prod6da3-7129/media/files/comunicati-stampa/2023/dicembre/20-12-calendari_firenze2023-2024.pdf',
  mayDay: 'https://edge.aliaserviziambientali.it/aliaservizi63f7-alia5f85-prod6da3-7129/media/files/comunicati-stampa/2024/aprile/servizi-festivita-primo-maggio.pdf',
  fine: 'https://aci.gov.it/codice-della-strada/art-7/',
  pound: 'https://www.serviziallastrada.it/servizi-al-cittadino/municipal-vehicle-pound',
  stFrancis: 'https://www.normattiva.it/eli/id/2025/10/10/25G00153/ORIGINAL',
};

// ---------- a row's rule ---------------------------------------------------------------------------------------------

const WEEKDAY = { domenica: 0, 'lunedì': 1, 'martedì': 2, 'mercoledì': 3, 'giovedì': 4, 'venerdì': 5, sabato: 6 };
// "prima settimana" is the 1st such weekday of the month (the signs: "1° venerdì del mese"), bit 0 of `weeks`
const WEEK = { prima: 1, seconda: 2, terza: 4, quarta: 8, quinta: 16 };
/** "06:00" → 6, "00:00" → 0, "13:30" → "13:30" (city-build.md: whole hours as numbers, minutes as "H:MM"); null when unreadable */
export function hourOf(v) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '').trim());
  if (!m || +m[1] > 24 || +m[2] > 59 || (+m[1] === 24 && +m[2])) return null;
  return +m[2] ? `${+m[1]}:${m[2]}` : +m[1];
}
/**
 * A row of the data → { dow, from, to, weeks } (weeks: the bit mask of the month's 1st to 5th such weekday), or { dow, from, to,
 * parity: 'odd' | 'even' } (that weekday on odd or even calendar dates: "venerdì dispari"), or { why } when it can't be read.
 */
export function ruleOf(p) {
  const dow = WEEKDAY[String(p.giorno || '').trim().toLowerCase()];
  if (dow == null) return { why: `weekday "${p.giorno}"` };
  const from = hourOf(p.ora_da), to = hourOf(p.ora_a);
  if (from == null || to == null || String(from) === String(to)) return { why: `hours "${p.ora_da}" to "${p.ora_a}"` };
  const s = String(p.settimana || '').trim().toLowerCase();
  if (s === 'settimane dispari' || s === 'settimane pari') return { dow, from, to, parity: s.endsWith('dispari') ? 'odd' : 'even' };
  if (s === 'tutte le settimane') return { dow, from, to, weeks: 31 };
  const w = WEEK[s.replace(/ settimana$/, '')];
  return w ? { dow, from, to, weeks: w } : { why: `week "${p.settimana}"` };
}
/** A segment's rows → its rules: the same weekday and hours in several weeks of the month are one rule ("1° e 3° giovedì"). */
export function rulesOf(rows) {
  const out = new Map();
  for (const r of rows) {
    const k = [r.dow, r.from, r.to, r.parity || ''].join('|');
    if (!out.has(k)) out.set(k, { ...r });
    else if (!r.parity) out.get(k).weeks |= r.weeks;
  }
  return [...out.values()].sort((a, b) => a.dow - b.dow || hrs(a.from) - hrs(b.from));
}
const hrs = (h) => (typeof h === 'number' ? h : +h.split(':')[0] + h.split(':')[1] / 60);

// ---------- dates: odd and even dates, holidays --------------------------------------------------------------------------

const pad = (n) => String(n).padStart(2, '0');
const isoOf = (t) => new Date(t).toISOString().slice(0, 10);
const shift = (iso, n) => isoOf(Date.parse(iso + 'T12:00:00Z') + n * 864e5);
/** The dates a weekday runs on odd or even calendar dates, `from` through `to` (ISO dates): Fridays on odd dates are
 *  "venerdì dispari" (25 December, 1 and 15 January). */
export function parityDates(dow, parity, from, to) {
  const out = [];
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) {
    const d = new Date(t);
    if (d.getUTCDay() === dow && (d.getUTCDate() % 2 === 1) === (parity === 'odd')) out.push(isoOf(t));
  }
  return out;
}
// Easter Sunday (the Gregorian computus), as "YYYY-MM-DD"
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${pad(mo)}-${pad(da)}`;
}
/** Italy's public holidays (law 260/1949; 4 October, St Francis of Assisi, from 2026: law 151/2025) and Florence's patron
 *  day, 24 June (San Giovanni): { "2026-12-25": "Christmas Day", ... }. The Italian page names them in Italian (lib/i18n-it.js). */
export function holidaysOf(years) {
  const out = {};
  for (const y of years) {
    const e = easter(y);
    Object.assign(out, {
      [`${y}-01-01`]: 'New Year\'s Day', [`${y}-01-06`]: 'Epiphany', [e]: 'Easter Sunday', [shift(e, 1)]: 'Easter Monday',
      [`${y}-04-25`]: 'Liberation Day', [`${y}-05-01`]: 'Labour Day', [`${y}-06-02`]: 'Republic Day',
      [`${y}-06-24`]: 'San Giovanni, Florence\'s patron day', [`${y}-08-15`]: 'Ferragosto',
      ...(y >= 2026 ? { [`${y}-10-04`]: 'St Francis of Assisi' } : {}),
      [`${y}-11-01`]: 'All Saints\' Day', [`${y}-12-08`]: 'Immaculate Conception', [`${y}-12-25`]: 'Christmas Day', [`${y}-12-26`]: 'St Stephen\'s Day',
    });
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

// ---------- the rule tuples (docs/multi-city/city-build.md) ---------------------------------------------------------------

// 1: runs on holidays too (odd or even dates, or a Sunday: its sign has no working days symbol); 2: tow-away (the signs' tow
// truck; the Comune tows during cleaning across the city)
export const FLAG = { NOT_SUSPENDED: 1, TOW: 2 };
export const onHolidays = (r) => !!r.parity || r.dow === 0;
const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** A rule → its segments.json tuple: [dow, from, to, weeks, 0, flags] by week of the month, or [-1, from, to, 0, 0, flags, "fri-odd"]
 *  on the dates of a list (that weekday on odd or even dates), `lists` collecting the lists (name → dates, from → to). */
export function tupleOf(r, lists, from, to) {
  const flags = FLAG.TOW | (onHolidays(r) ? FLAG.NOT_SUSPENDED : 0);
  if (r.parity) {
    const name = `${DOWS[r.dow]}-${r.parity}`;
    if (!lists[name]) lists[name] = parityDates(r.dow, r.parity, from, to);
    return [-1, r.from, r.to, 0, 0, flags, name];
  }
  return [r.dow, r.from, r.to, r.weeks, 0, flags];
}

// ---------- names --------------------------------------------------------------------------------------------------------

// Words that stay lowercase inside a name (the articles and prepositions: "Via del Perugino", "Via San Felice a Ema"); "la" only
// after the street's own word ("Borgo la Croce", but "Via Giorgio La Pira")
const LOWER = new Set(['di', 'del', 'della', 'dello', 'delle', 'dei', 'degli', 'da', 'dal', 'dalla', 'dalle', 'dai', 'dagli', 'a', 'al', 'alla',
  'alle', 'ai', 'allo', 'e', 'ed', 'il', 'lo', 'le', 'i', 'gli', 'sul', 'sulla', 'in', 'con', 'per']);
const KIND = new Set(['via', 'viale', 'piazza', 'piazzale', 'piazzetta', 'largo', 'lungarno', 'borgo', 'vicolo', 'viuzzo', 'costa', 'corso', 'varco',
  'vialetto', 'sdrucciolo', 'stradone', 'volta', 'chiasso', 'canto', 'lungo']);
// a word that ends in an apostrophe is an accent the data can't write ("NICCOLO'" → "Niccolò"), but for these elisions: "de'" and
// "da'" (of the) stay lowercase inside a name, "Fra'" (friar) is a title
const ELIDED = new Set(["de'", "da'", "po'"]);
const ACCENT = { a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù' };
const SPELL = { "andre'": 'André', "fra'": "Fra'", 'f.lli': 'Fratelli' };
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const accent = (w) => (/[aeiou]'$/.test(w) ? w.slice(0, -2) + ACCENT[w.slice(-2, -1)] : w);   // "unita'" → "unità"
/** A street as the data writes it ("VIA DEL PERUGINO", "VIA NICCOLO' DA TOLENTINO") → as the street sign does ("Via del Perugino",
 *  "Via Niccolò da Tolentino", "Via Lorenzo il Magnifico", "Via dell'Agnolo", "Via Massimo d'Azeglio", "Via Leone X"). */
export function titleIt(s) {
  const words = String(s || '').trim().replace(/\s+/g, ' ').toLowerCase().split(' ');
  return words.map((w, i) => {
    if (SPELL[w]) return SPELL[w];
    if (/^\(/.test(w)) return '(' + cap(w.slice(1));   // "(Parcheggio)", "(Galluzzo)"
    if (i && w === 'la') return KIND.has(words[i - 1]) ? w : cap(w);   // "Borgo la Croce", "Via Giorgio La Pira"
    if (i && (LOWER.has(w) || ELIDED.has(w))) return w;
    if (ELIDED.has(w)) return cap(w);
    if (i && /^[ivxlc]+$/.test(w) && w.length <= 5) return w.toUpperCase();   // "Leone X", "Pio XII"
    const ap = /^([a-z]+)'(.+)$/.exec(w);   // "dell'agnolo", "d'azeglio", "sant'ambrogio", "l'affrico", "dell'unita'"
    if (ap) return (i && /^(d|dell|dall|all|nell|sull|l)$/.test(ap[1]) ? ap[1] : cap(ap[1])) + "'" + cap(accent(ap[2]));
    return accent(w).split('-').map(cap).join('-');
  }).join(' ');
}
// the data writes a few streets without the apostrophe their signs have ("VIA DE GUICCIARDINI" is Via de' Guicciardini)
const FIX = { 'VIA DE GUICCIARDINI': "VIA DE' GUICCIARDINI", 'PIZZETTA GUCCIO GUCCI': 'PIAZZETTA GUCCIO GUCCI' };
export const streetName = (s) => titleIt(FIX[String(s || '').trim().toUpperCase()] || s);

// The Comune's rioni names ("S. CROCE", "SS. ANNUNZIATA", "REBUBBLICA") → as people say them ("Santa Croce", "Santissima Annunziata",
// "Repubblica"): "S." is San, or Santa before a woman's name, Sant' before a vowel, Santo before s and a consonant
const SANTA = new Set(['croce', 'maria', 'trinita', 'lucia', 'caterina', 'margherita', 'reparata', 'felicita', 'verdiana', 'agata', 'anna', 'chiara',
  'brigida', 'marta', 'monaca', 'orsola', 'elisabetta', 'apollonia']);
const saint = (next) => (SANTA.has(next) ? 'Santa' : /^[aeiou]/.test(next) ? "Sant'" : /^s[^aeiou]/.test(next) ? 'Santo' : 'San');
// (a second polygon of a rione is "… BIS": the same rione)
const HOOD_FIX = { 'REBUBBLICA': 'REPUBBLICA', 'LAPIETRA -TRESPIANO': 'LAPIETRA-TRESPIANO', 'PONTEAEMA': 'PONTE A EMA', 'ILPALAGIO DEGLI SPINI': 'IL PALAGIO DEGLI SPINI',
  'LANAVE A PETRIOLO': 'LA NAVE A PETRIOLO' };
export function hoodName(raw) {
  const r = String(raw || '').trim().replace(/ BIS$/, '');
  const s = (HOOD_FIX[r] || r).toLowerCase();
  const t = s.replace(/\bss\. (\S+)/g, 'santissima $1').replace(/\bs\. (\S+)/g, (_, n) => { const w = saint(n); return w.endsWith("'") ? w + n : w + ' ' + n; });
  return titleIt(t);
}

// ---------- geometry (metres around Florence) ------------------------------------------------------------------------------

const LAT0 = 43.77, LON0 = 11.25, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111050;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export function lineLen(c) {
  let s = 0;
  for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}
/** Halfway along a line, by length. */
export function midpoint(c) {
  let half = lineLen(c) / 2;
  for (let i = 1; i < c.length; i++) {
    const a = xy(c[i - 1]), b = xy(c[i]), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d && half <= d) { const t = half / d; return [c[i - 1][0] + t * (c[i][0] - c[i - 1][0]), c[i - 1][1] + t * (c[i][1] - c[i - 1][1])]; }
    half -= d;
  }
  return c[c.length - 1];
}
function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** The rione holding a point: { name, polys: [[outer, ...holes], ...] } → its name, or '' */
export const hoodAt = (pt, hoods) => (hoods.find((h) => h.polys.some((rings) => inRing(pt, rings[0]) && !rings.slice(1).some((r) => inRing(pt, r)))) || {}).name || '';

// ---------- the rioni's KMZ (one zipped KML) ----------------------------------------------------------------------------------

/** The first file of a zip (stored or deflated): the KML inside the Comune's KMZ. */
export function unzipFirst(buf) {
  if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error('not a zip');
  const method = buf.readUInt16LE(8), size = buf.readUInt32LE(18), nameLen = buf.readUInt16LE(26), extra = buf.readUInt16LE(28);
  const start = 30 + nameLen + extra;
  if (method === 0) return buf.subarray(start, start + size);
  if (method !== 8) throw new Error(`zip method ${method}`);
  return zlib.inflateRawSync(buf.subarray(start, size ? start + size : undefined));
}
/** The rioni's KML → [{ name, polys }] (a placemark's NOME, its polygons' rings as [lon, lat]) */
export function rioniOf(kml) {
  const out = [];
  for (const pm of kml.match(/<Placemark[\s\S]*?<\/Placemark>/g) || []) {
    const desc = pm.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    const nome = /atr-name">NOME<\/span>:<\/strong>\s*<span class="atr-value">([^<]*)</.exec(desc);
    const polys = (pm.match(/<Polygon>[\s\S]*?<\/Polygon>/g) || []).map((poly) =>
      (poly.match(/<coordinates>[\s\S]*?<\/coordinates>/g) || []).map((c) => c.replace(/<\/?coordinates>/g, '').trim().split(/\s+/).map((t) => t.split(',').slice(0, 2).map(Number))));
    if (nome && polys.length) out.push({ name: hoodName(nome[1]), polys });
  }
  return out;
}

// ---------- the City's facts and words -------------------------------------------------------------------------------------

export const FINE = '€42';   // divieto di sosta, Codice della Strada art. 7 c. 15: 42 to 173 €, unchanged through 2026 (the update froze)
export function cityJson({ bounds, fetched, holidays, neighborhoods = [] }) {
  const read = '2026-12-15';
  return {
    id: 'florence', name: 'Florence', region: 'Italy', tz: 'Europe/Rome', currency: 'EUR',
    center: [43.7765, 11.2585], zoom: 15, bounds,   // San Lorenzo and San Marco: the odd and even nights, and the streets north
    languages: ['it', 'en'],
    neighborhoods,
    holidays, holidaysSource: PAGES.feriali, holidayRule: 'all',
    fine: FINE, tow: 'yes', fineSource: PAGES.fine,
    fineNote: '€29.40 if paid within 5 days; a towed car also pays the tow and the days at the City\'s pound (Via Allende)',
    agency: 'Comune di Firenze and Alia', scheduleUrl: PAGES.lookup,
    sources: [
      // share-alike: segments.json carries this licence (its _meta.license); the national catalogue lists the same data as CC BY 4.0
      { name: 'Pulizia Strade: the street cleaning days of Alia (Plures), published weekly by the Comune di Firenze', url: SOURCES.sweep.page, license: 'CC BY-NC-SA 4.0', derived: true, fetched: fetched.sweep },
      { name: 'Street graph: Città Metropolitana di Firenze (cross streets)', url: SOURCES.graph.page, license: 'CC BY 4.0', fetched: fetched.graph },
      { name: 'Rioni: the Comune di Firenze\'s neighborhoods', url: SOURCES.rioni.page, license: 'CC BY 4.0', fetched: fetched.rioni },
      { name: 'Odd and even days, working days and holidays: Alia\'s street cleaning pages (AliaEstra)', url: PAGES.lookup, license: 'Operator page', fetched: read },
    ],
    credit: 'Street cleaning days: Alia, published by the Comune di Firenze (CC BY-NC-SA 4.0). Cross streets: Città Metropolitana di Firenze (CC BY 4.0).',
    creditUrl: SOURCES.sweep.page,
    words: {
      source: 'the Comune di Firenze\'s open data',
      rule: 'Each street has its street cleaning day, when parking is banned on both sides: in most of the city one night or one morning a month, on a weekday of the month (the 1st Friday, the 2nd Tuesday), and inside the viali and in the Oltrarno one night every two weeks, on a weekday\'s odd or even dates.',
      afterpass: 'A ban on a weekday of the month ("2° martedì") is off on public holidays; one on odd or even dates or on a Sunday isn\'t. A parked car gets a €42 fine and is towed.',
      when: 'On the weekday, the week of the month and the hours on the signs at the street ("2° martedì del mese 13.30-18.30"); inside the viali on odd or even dates ("venerdì dispari 0.00-6.00": the Fridays with an odd date).',
      dataNotes: 'The cleaning days are Alia\'s, published every week by the Comune di Firenze for each street segment, with no side: the signs say the ban covers the whole roadway ("in tutta la sede stradale"), so both sides carry it. "Venerdì dispari" is a Friday with an odd date, as Alia explains it. A night from midnight is the night before: "Thursday night" is Friday 0 to 6 AM.',
      alerts: 'Alerts and calendar reminders run on Florence time: a cleaning night gets one alert around 9 PM the evening before, a day gets one the evening before and one 30 minutes before.',
      holidays: 'On public holidays, and on 24 June, San Giovanni, a ban on a weekday of the month ("2° martedì del mese") does not apply: its signs show the working days symbol. A ban on odd or even dates ("venerdì dispari") or on a Sunday applies on them too: its signs have no such symbol.',
    },
    words_it: {
      name: 'Firenze',
      rule: 'Ogni strada ha il suo giorno di pulizia, con divieto di sosta su entrambi i lati: in gran parte della città una notte o una mattina al mese, in un giorno della settimana del mese (il 1° venerdì, il 2° martedì), e dentro i viali e in Oltrarno una notte ogni due settimane, nei giorni dispari o pari.',
      afterpass: 'Nei festivi il divieto di un giorno del mese ("2° martedì") non vale; quello dei giorni dispari o pari o della domenica sì. Un\'auto in sosta prende una multa di 42 € e viene rimossa.',
      when: 'Nel giorno, nella settimana del mese e negli orari scritti sui cartelli della strada ("2° martedì del mese 13.30-18.30"); dentro i viali nei giorni dispari o pari ("venerdì dispari 0.00-6.00": i venerdì con la data dispari).',
      dataNotes: 'I giorni di pulizia sono quelli di Alia, pubblicati ogni settimana dal Comune di Firenze per ogni tratto di strada, senza il lato: i cartelli dicono che il divieto vale "in tutta la sede stradale", quindi vale su entrambi i lati. "Venerdì dispari" è un venerdì con la data dispari, come spiega Alia. Una notte da mezzanotte è la notte prima: la "notte tra gio e ven" è venerdì dalle 0 alle 6.',
      alerts: 'Avvisi e promemoria seguono l\'ora di Firenze: per una notte di pulizia arriva un avviso verso le 21 della sera prima, per un giorno uno la sera prima e uno 30 minuti prima.',
      holidays: 'Nei giorni festivi, e il 24 giugno, San Giovanni, il divieto di un giorno del mese ("2° martedì del mese") non vale: i suoi cartelli hanno il simbolo dei giorni feriali. Il divieto dei giorni dispari o pari ("venerdì dispari") o della domenica vale anche nei festivi: i suoi cartelli non hanno il simbolo.',
      source: 'gli open data del Comune di Firenze',
      credit: 'Giorni di pulizia: Alia, pubblicati dal Comune di Firenze (CC BY-NC-SA 4.0). Incroci: Città Metropolitana di Firenze (CC BY 4.0).',
      fineNote: '29,40 € se pagata entro 5 giorni; un\'auto rimossa paga anche il carro attrezzi e i giorni in depositeria (via Allende)',
      // the readable pages' own words for this city's sources and agency (scripts/cities/city-pages.mjs italianOf)
      pages: {
        'Pulizia Strade: the street cleaning days of Alia (Plures), published weekly by the Comune di Firenze': 'Pulizia Strade: i giorni di pulizia di Alia (Plures), pubblicati ogni settimana dal Comune di Firenze',
        'Street graph: Città Metropolitana di Firenze (cross streets)': 'Grafo stradale: Città Metropolitana di Firenze (incroci)',
        'Rioni: the Comune di Firenze\'s neighborhoods': 'Rioni: i rioni del Comune di Firenze',
        'Odd and even days, working days and holidays: Alia\'s street cleaning pages (AliaEstra)': 'Giorni dispari e pari, feriali e festivi: le pagine di Alia sulla pulizia strade (AliaEstra)',
        'Comune di Firenze and Alia': 'Comune di Firenze e Alia',
      },
    },
    // the share card (scripts/cities/og-city.mjs) in Italian, the page's own for most visitors: the commonest sign, the 1st Friday of
    // the month 0 to 6, which the page names by its night
    og: { h1: 'Scopri dove<br>parcheggiare<br>a Firenze', h1Size: 62, sub: 'La pulizia di ogni strada, lato per lato, di notte e di giorno, con gli avvisi.',
      from: 'con gli open data del Comune di Firenze', no: 'DIVIETO<br>DI SOSTA', what: 'PULIZIA STRADA', days: '1° VENERDÌ DEL MESE',
      time: '0.00 <span class="to">–</span> 6.00', tow: 'RIMOZIONE FORZATA', plate: 'Fino alla <em>notte tra gio e ven</em>' },
  };
}

// ---------- build ----------------------------------------------------------------------------------------------------------

async function fetchRetry(url, tries = 6, as = 'json') {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      if (as === 'buffer') return Buffer.from(await r.arrayBuffer());
      const text = await r.text();
      if (!/^\s*[[{]/.test(text)) throw new Error(`not JSON from ${url}: ${text.slice(0, 120)}`);
      return JSON.parse(text);
    } catch (e) {
      if (i >= tries) throw e;
      log(`retry ${i} (${e.message})`);
      await new Promise((res) => setTimeout(res, 3000 * i));
    }
  }
}
async function cached(name, url, refresh, as = 'json') {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return as === 'buffer' ? fs.readFileSync(f) : JSON.parse(fs.readFileSync(f, 'utf8'));
  log('fetching', name, '…');
  const v = await fetchRetry(url, 6, as);
  fs.mkdirSync(f.replace(/[^/]+$/, ''), { recursive: true });
  fs.writeFileSync(f, as === 'buffer' ? v : JSON.stringify(v));
  return v;
}
const tally = (arr, key) => arr.reduce((o, x) => { const k = key(x); o[k] = (o[k] || 0) + 1; return o; }, {});
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const expectShape = (name, features, fields, min) => {
  if (!Array.isArray(features) || features.length < min) throw new Error(`${name}: ${features && features.length} features, expected ${min}+ (the source changed)`);
  const p = features[0].properties || {};
  for (const f of fields) if (!(f in p)) throw new Error(`${name}: no "${f}" field (the source changed)`);
};

async function main() {
  const refresh = process.argv.includes('--refresh');
  const fc = await cached(SOURCES.sweep.file, SOURCES.sweep.url, refresh);
  const F = fc.features || [];
  expectShape('pulizia strade', F, ['cod_arco', 'nome_strada', 'settimana', 'giorno', 'ora_da', 'ora_a'], 5000);
  const graph = await cached(SOURCES.graph.file, SOURCES.graph.url, refresh);
  expectShape('street graph', graph.features, ['den_uff'], 8000);
  const rioni = rioniOf(unzipFirst(await cached(SOURCES.rioni.file, SOURCES.rioni.url, refresh, 'buffer')).toString('utf8'));
  if (rioni.length < 100) throw new Error(`rioni: ${rioni.length} polygons (the source changed)`);
  log(`${F.length} cleaning rows, ${graph.features.length} street graph arcs, ${rioni.length} rioni`);

  // 1. each segment's rows → its rules (the data repeats a segment's geometry on every row; a row may repeat whole)
  const arcs = new Map(), skipped = [];
  for (const f of F) {
    const p = f.properties, r = ruleOf(p), id = String(p.cod_arco || '').trim();
    if (r.why) { skipped.push(`${p.nome_strada} (${id}): ${r.why}`); continue; }
    const g = f.geometry && f.geometry.type === 'LineString' ? f.geometry.coordinates : null;
    if (!id || !g || g.length < 2) { skipped.push(`${p.nome_strada} (${id}): no line`); continue; }
    if (!arcs.has(id)) arcs.set(id, { id, name: streetName(p.nome_strada), g, rows: [] });
    arcs.get(id).rows.push(r);
  }

  // 2. cross streets: at each end, the nearest other street of the Città Metropolitana's graph within 12 m (its arcs meet the
  // Comune's at the same corners), else one of the cleaning data's own segments that ends there
  const pieces = graph.features.filter((f) => f.geometry && f.geometry.type === 'LineString' && f.properties.den_uff && !/SENZA NOME/.test(f.properties.den_uff))
    .map((f) => ({ name: streetName(f.properties.den_uff), coords: f.geometry.coordinates }));
  const crossGraph = crossStreets(pieces, { near: 12, project: xy });
  const crossOwn = crossStreets([...arcs.values()].map((a) => ({ name: a.name, coords: a.g })), { near: 6, project: xy });
  // an end with none (the Comune also splits a street where nothing crosses it) walks on along the same street, through the
  // corners where only that street goes on, until one has a cross street (santa-monica.mjs limits)
  const node = (pt) => pt[0].toFixed(6) + ',' + pt[1].toFixed(6), at = new Map();
  for (const a of arcs.values()) for (const pt of [a.g[0], a.g[a.g.length - 1]]) { const k = node(pt); if (!at.has(k)) at.set(k, []); at.get(k).push(a); }
  const crossAt = (a, pt) => {
    const self = a.name, seen = new Set([a]);
    for (let i = 0; i < 30; i++) {
      const hit = crossGraph(pt, self) || crossOwn(pt, self);
      if (hit) return hit;
      const next = (at.get(node(pt)) || []).filter((q) => q !== a);
      if (next.length !== 1 || next[0].name !== self || seen.has(next[0])) return '';
      a = next[0]; seen.add(a);
      pt = node(a.g[0]) === node(pt) ? a.g[a.g.length - 1] : a.g[0];
    }
    return '';
  };

  // 3. blocks: both sides carry the segment's rules ("in tutta la sede stradale")
  const today = new Date().toISOString().slice(0, 10), horizon = `${+today.slice(0, 4) + 1}-12-31`;
  const lists = {}, out = [];
  let ruleCount = 0, multi = 0, noCross = 0;
  for (const a of arcs.values()) {
    const rules = rulesOf(a.rows);
    if (rules.length > 1) multi++;
    const ends = [crossAt(a, a.g[0]), crossAt(a, a.g[a.g.length - 1])];
    if (!ends[0] && !ends[1]) noCross++;
    const tuples = rules.map((r) => tupleOf(r, lists, today, horizon));
    ruleCount += tuples.length * 2;
    const h = hoodAt(midpoint(a.g), rioni);
    out.push({ c: a.id, s: a.name, l: ends.filter(Boolean).join(' - '), ...(h ? { h } : {}), g: a.g.map(([lo, la]) => [r6(lo), r6(la)]),
      d: ['L', 'R'].map((lr) => [lr, compass(a.g, lr, xy) + ' side', tuples]) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  log(`${out.length} blocks, ${out.length * 2} sides, ${ruleCount} rules (${multi} segments with two rules or more), ${Object.keys(lists).length} date lists, ${noCross} with no cross street`);

  // the welcome card's neighborhoods: the rioni, framed by their blocks (2nd to 98th percentile)
  const byHood = {};
  for (const x of out) if (x.h) (byHood[x.h] ||= []).push(...x.g);
  const hoods = Object.entries(byHood).filter(([, pts]) => pts.length >= 12).sort(([a], [b]) => a.localeCompare(b, 'it')).map(([n, pts]) => {
    const sorted = (k) => pts.map((q) => q[k]).sort((a, z) => a - z), atq = (v, q) => v[Math.floor(q * (v.length - 1))];
    const lo = sorted(0), la = sorted(1);
    return { name: n, bbox: [atq(lo, 0.02), atq(la, 0.02), atq(lo, 0.98), atq(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
  });

  // 4. write
  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [SOURCES.sweep.page, SOURCES.graph.page, SOURCES.rioni.page],
      // share-alike (docs/multi-city/europe.md): this file is derived from the Comune's data and offered under its licence
      license: 'Street cleaning days: Alia (Plures), published by the Comune di Firenze, CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/); this file is offered under CC BY-NC-SA 4.0. Cross streets: Città Metropolitana di Firenze, CC BY 4.0. Rioni: Comune di Firenze, CC BY 4.0.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the Comune\'s arc (cod_arco); both sides carry the segment\'s rules; flag 2 on every rule (tow-away), flag 1 on one on odd or even dates or a Sunday (it runs on holidays); a weekday on odd or even dates ("venerdì dispari") is a rule on the dates of a list in `dates`' },
    dates: lists,
    b: out }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = out.flatMap((x) => x.g.map((q) => q[1])), lngs = out.flatMap((x) => x.g.map((q) => q[0]));
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    holidays: holidaysOf([2026, 2027]), neighborhoods: hoods,
    fetched: { sweep: fetched(SOURCES.sweep.file), graph: fetched(SOURCES.graph.file), rioni: fetched(SOURCES.rioni.file) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const P = F.map((f) => f.properties), rulesOut = out.flatMap((x) => x.d[0][2]);
  const report = {
    generated, preview: true,
    in: { rows: F.length, segments: arcs.size, streets: new Set(P.map((p) => p.nome_strada)).size, timeStamp: fc.timeStamp,
      weeks: tally(P, (p) => p.settimana), weekdays: tally(P, (p) => p.giorno),
      hours: Object.fromEntries(Object.entries(tally(P, (p) => `${p.ora_da}-${p.ora_a}`)).sort((a, b) => b[1] - a[1])),
      rowsPerSegment: tally([...arcs.values()], (a) => a.rows.length), graphArcs: graph.features.length, rioni: rioni.length },
    rule: 'A row is a weekday, a week (the month\'s 1st to 5th such weekday: "2° martedì del mese"; or the weekday on odd or even calendar dates: "venerdì dispari", as the operator\'s FAQ and its lookup say) and hours. The same weekday and hours in several weeks are one rule. No side: the signs say the ban covers the whole roadway ("in tutta la sede stradale"), so both sides carry it.',
    holidays: { kept: Object.keys(city.holidays).length, rule: 'A ban on a weekday of the month (Monday to Saturday, day or night) stops on holidays: its signs show the working days symbol (⚒). A ban on odd or even dates, or on a Sunday, carries flag 1: its signs have no symbol, and the operator\'s calendar keeps those nights on holidays. 24 June (San Giovanni) is Florence\'s patron day.',
      sources: [PAGES.feriali, PAGES.christmas, PAGES.mayDay, PAGES.stFrancis] },
    skipped: { rows: skipped.length, examples: skipped.slice(0, 20) },
    out: { blocks: out.length, sides: out.length * 2, rules: ruleCount, segmentsWithTwoRulesOrMore: multi, noCrossStreet: noCross,
      byHours: tally(rulesOut, (r) => `${r[1]}-${r[2]}`), onHolidays: rulesOut.filter((r) => r[5] & 1).length, listed: rulesOut.filter((r) => r[0] === -1).length,
      byWeeks: tally(rulesOut.filter((r) => r[0] >= 0), (r) => r[3]),
      dateLists: Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, `${v.length} dates, ${v[0] || '-'} to ${v[v.length - 1] || '-'}`])),
      neighborhoods: hoods.length, noNeighborhood: out.filter((x) => !x.h).length, segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/florence/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
