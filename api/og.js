// GET /api/og?cnn=<cnn>[&side=<blockside>] — the per-block dynamic Open Graph card (ALE-169); a shared side's card shows that side.
// Fetches the block's sweep schedule + enforcement avg, renders a 1200×630 signage card.
// ANY failure (bad cnn, DataSF down, render error) → 302 to the static /og.png, so a share
// card is never broken.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ENF = require('../data/enforcement.json');
import { renderCard } from './_ogcard.js';
import '../lib/sf-fixes.js';

const SWEEP = 'https://data.sf.gov/resource/yhqp-riqs.json';
const DAYLBL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYIDX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const h12 = (x) => { let v = x % 12; if (v === 0) v = 12; return v; };
function windowStr(from, to) {
  const f = parseInt(from, 10), t = parseInt(to, 10);
  if (isNaN(f)) return '';
  const fa = f >= 12 ? 'PM' : 'AM', ta = (isNaN(t) ? f : t) >= 12 ? 'PM' : 'AM';
  return fa === ta ? `${h12(f)} TO ${h12(t)}${ta}` : `${h12(f)}${fa} TO ${h12(t)}${ta}`;
}
const fmtMin = (m) => { let h = Math.floor(m / 60), mm = m % 60; const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${String(mm).padStart(2, '0')}${ap}`; };

// The row the card shows: a weekly row (the side's holiday schedule, weekday 'Holiday', only runs on minor holidays) of
// the side a shared link names (/b/<cnn>?side=West passes it on as &side=), else of the block as DataSF lists it. Before
// the side, Buena Vista Ave West's west side shared as Tue 8 to 10 got the east side's Thu 9 to 11 card.
export function pickRow(rows, side) {
  const s = String(side || '').toLowerCase();
  const mine = s ? rows.filter((x) => String(x.blockside || '').toLowerCase() === s) : [];
  const pool = mine.length ? mine : rows;
  return pool.find((x) => !/^hol/i.test(String(x.weekday || '').trim())) || pool[0];
}

export default async function handler(req, res) {
  const cnn = String(req.query.cnn || '').replace(/[^0-9]/g, '');
  const fallback = () => { res.statusCode = 302; res.setHeader('Location', '/og.png'); res.setHeader('Cache-Control', 'public, max-age=600'); res.end(); };
  if (!cnn) return fallback();
  try {
    const r = await fetch(SWEEP + `?$select=cnn,corridor,limits,blockside,weekday,fromhour,tohour,week1,week2,week3,week4,week5&$where=cnn='${cnn}'&$limit=20`);
    if (!r.ok) return fallback();
    const rows = globalThis.applySweepFixes(await r.json());
    if (!rows || !rows.length) return fallback();
    const r0 = pickRow(rows, String(req.query.side || '').replace(/[^A-Za-z]/g, '').slice(0, 12));
    const dow = DAYIDX[(r0.weekday || '').trim().toLowerCase().slice(0, 3)];
    const e = ENF[cnn] && dow != null ? ENF[cnn][dow] : null;
    const png = await renderCard({
      corridor: (r0.corridor || 'This block').slice(0, 40),
      limits: (r0.limits || '').replace(/\s+-\s+/g, ' to ').slice(0, 60),
      day: (DAYLBL[dow] || r0.weekday || '').toUpperCase().slice(0, 9),
      window: windowStr(r0.fromhour, r0.tohour),
      enf: e ? fmtMin(e[1]) : null,
    });
    res.setHeader('Content-Type', 'image/png');
    // Unfurl scrapers cache for days (WhatsApp has no refresh) — cache hard at the CDN.
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    res.end(png);
  } catch (e) { console.error('og failed:', e); return fallback(); }
}
