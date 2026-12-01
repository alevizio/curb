#!/usr/bin/env node
// San Francisco's curb rules for the parking timer (owner pick 2026-12-01, Option B of curb-research-2026-11-30/meter-timer.md)
// → data/curb-limits.json, keyed by CNN and curb side (L / R = the sweeping line's cnnrightleft). Read by the page's timer
// strip on the car's sheet ("2 hr limit here, 8 AM to 9 PM, except Area S", "Meter $3.50/hr to 6 PM, 4 hr max") and by the
// iPhone app's Save Parking Spot answer (api/parked-ios.js). Sources, all DataSF (PDDL), all https://data.sf.gov:
//   wntw-x37e  SFMTA Digital Curb, curb zones and all policies (weekly): the unmetered time limits ("General Parking", not
//              paid, max stay under a day) and the Residential Permit policies on the same zones (the "except Area S").
//   8vzz-qzz9  Parking meters: each post's CNN (street_seg_ctrln_id), point and parity digit (blockface_id's last digit).
//   qq7v-hds4  Meter policies (daily, "extract from SFMTA Meter API"): each post's paid hours, rate, time limit and TOW windows.
// Two Digital Curb bugs shape the join: side_of_street is only ever "E" or "W", so each zone (and each meter) is put on a side
// by geometry against the CNN's centerline from the sweeping data (yhqp-riqs, the line cnnrightleft is relative to); and
// paid zones carry wrong units ("4 minute" for 240), so meter limits come from qq7v-hds4, never from the Digital Curb.
// Only blocks CURB sweeps get an entry (the timer lives on their sheets). Holidays, temporary signs and the 2 to 4 week lag
// on new signs are not in the data: the posted sign wins, and the page says so.
// Run: npm run build:curblimits (Node 18+, no deps; one query at a time, about 100 MB downloaded in all)
import { writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = 'https://data.sf.gov/resource/';
const OUT = new URL('../data/curb-limits.json', import.meta.url);
const log = (...a) => console.error('[curb-limits]', ...a);

// ---- pure helpers (scripts/build-curb-limits.test.mjs) ------------------------------------------------------------------
const FT = 3.28084;
const M_PER_DEG = 111320;
/** Metres between two [lng, lat] points (local equirectangular). */
export function metres(a, b) {
  const cos = Math.cos(((a[1] + b[1]) / 2) * Math.PI / 180);
  return Math.hypot((b[0] - a[0]) * cos * M_PER_DEG, (b[1] - a[1]) * M_PER_DEG);
}
export const lineLength = (line) => line.slice(1).reduce((s, p, i) => s + metres(line[i], p), 0);
/** Which side of a centerline ([[lng, lat], …], in its digitized order) a point lies on: 'R' (right of the way it was drawn,
 *  the sign offsetLine gives +1), 'L', or null when it is within `minM` of the line (can't tell) or over `maxM` away (another
 *  street). The nearest segment decides. → { side, d } */
export function sideOf(line, pt, { minM = 1, maxM = 40 } = {}) {
  if (!Array.isArray(line) || line.length < 2 || !pt) return { side: null, d: Infinity };
  const cos = Math.cos(pt[1] * Math.PI / 180);
  const X = (p) => [(p[0] - pt[0]) * cos * M_PER_DEG, (p[1] - pt[1]) * M_PER_DEG];   // metres, the point at the origin
  let best = null;
  for (let i = 1; i < line.length; i++) {
    const a = X(line[i - 1]), b = X(line[i]), dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / L2)) : 0;
    const d = Math.hypot(a[0] + t * dx, a[1] + t * dy);
    if (!best || d < best.d) best = { d, cross: dx * (0 - a[1]) - dy * (0 - a[0]) };
  }
  if (best.d < minM || best.d > maxM) return { side: null, d: best.d };
  return { side: best.cross < 0 ? 'R' : 'L', d: best.d };
}
/** The point halfway along a line by length. */
export function lineMid(line) {
  let half = lineLength(line) / 2;
  for (let i = 1; i < line.length; i++) {
    const s = metres(line[i - 1], line[i]);
    if (half <= s && s > 0) { const t = half / s; return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t]; }
    half -= s;
  }
  return line[line.length - 1];
}
/** "9:00" / "24:00" (qq7v-hds4) or "800" / "2359" (wntw-x37e time_*_num) → minutes after midnight; 23:59 is the day's end. */
export function minutesOf(v) {
  const s = String(v == null ? '' : v).trim();
  let m = /^(\d{1,2}):(\d{2})$/.exec(s), h, mi;
  if (m) { h = +m[1]; mi = +m[2]; }
  else if ((m = /^(\d{1,4})$/.exec(s))) { h = Math.floor(+m[1] / 100); mi = +m[1] % 100; }
  else return null;
  if (h > 24 || mi > 59 || (h === 24 && mi)) return null;
  const t = h * 60 + mi;
  return t === 1439 ? 1440 : t;
}
const QQ_DAY = { Su: 0, Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6 };
/** wntw-x37e days_of_week_int_list ("20" = Tue and Sun, 0 = Sunday) → a 7-bit mask, bit d = JS getDay() d. */
export function dayMask(list) {
  let m = 0;
  for (const c of String(list || '')) if (c >= '0' && c <= '6') m |= 1 << +c;
  return m;
}
/** A Digital Curb limit → minutes: "2" "hour" → 120, "10" "minute" → 10. null for none, 72 hours (the citywide rule) or a day
 *  and over. */
export function limitMinutes(stay, unit) {
  const n = Number(stay), u = String(unit || '').toLowerCase();
  if (!Number.isFinite(n) || n <= 0) return null;
  const mins = /^h/.test(u) ? n * 60 : /^min/.test(u) ? n : null;
  return mins && mins < 24 * 60 ? Math.round(mins) : null;
}
/** The permit areas a vehicle_type names: "residential permit s" → ['S'] (Digital Curb writes them lowercase). */
export function permitAreas(v) {
  const out = [];
  for (const m of String(v || '').matchAll(/residential permit ([a-z]{1,2})\b/gi)) out.push(m[1].toUpperCase());
  return out;
}
/** Rows of one kind → their windows merged across days: rows [{ day: 0..6 | mask, ...fields }] with the same fields share a
 *  mask, sorted by first day then start. `fields` names the window's keys in order (from, to, …). */
export function mergeDays(items, fields) {
  const by = new Map();
  for (const it of items) {
    const key = fields.map((f) => it[f]).join('|');
    const e = by.get(key) || { mask: 0, vals: fields.map((f) => it[f]) };
    e.mask |= it.mask;
    by.set(key, e);
  }
  const first = (m) => { for (let d = 0; d < 7; d++) if (m & (1 << d)) return d; return 7; };
  return [...by.values()].map((e) => [e.mask, ...e.vals]).sort((a, b) => first(a[0]) - first(b[0]) || a[1] - b[1] || a[0] - b[0]);
}
/** One meter post's current schedule from its qq7v-hds4 rows → { paid: [[mask, from, to, rateCents, limitMin]], tow: [[mask,
 *  from, to]] }, or null with no paid hours. Only the rows in force on `today` ('2026-12-01'), and of those the newest version
 *  (a post can list a past and a current one). OP and ALT are both paid (ALT is the afternoon rate on a post whose morning is
 *  commercial or short term); PRE (pay ahead) and FREE are not enforced. A limit of a day or more is no limit (0). */
export function postSchedule(rows, today) {
  const cur = rows.filter((r) => String(r.startdate || '').slice(0, 10) <= today && (!r.enddate || String(r.enddate).slice(0, 10) >= today));
  if (!cur.length) return null;
  const newest = cur.reduce((m, r) => (String(r.startdate) > m ? String(r.startdate) : m), '');
  const paid = [], tow = [];
  for (const r of cur) {
    if (String(r.startdate) !== newest) continue;
    const day = QQ_DAY[r.dayofweek], from = minutesOf(r.starttime), to = minutesOf(r.endtime);
    if (day === undefined || from == null || to == null || to <= from) continue;
    if (r.scheduletype === 'TOW') tow.push({ mask: 1 << day, from, to });
    else if (r.scheduletype === 'OP' || r.scheduletype === 'ALT') {
      const rate = Math.round(Number(r.hourlyrate) * 100), lim = Number(r.timelimitminutes);
      if (!Number.isFinite(rate) || rate < 0) continue;
      paid.push({ mask: 1 << day, from, to, rate, limit: Number.isFinite(lim) && lim > 0 && lim < 1440 ? lim : 0 });
    }
  }
  if (!paid.length) return null;
  return { paid: mergeDays(paid, ['from', 'to', 'rate', 'limit']), tow: mergeDays(tow, ['from', 'to']) };
}
/** One time-limited zone's policies (wntw-x37e rows of one curb_zone_id, General Parking with a limit) → [[mask, from, to,
 *  limitMin]] merged across days. Policies not in force on `today` are left out. */
export function zoneWindows(rows, today) {
  const items = [];
  for (const r of rows) {
    if (r.start_date && String(r.start_date).slice(0, 10) > today) continue;
    if (r.end_date && String(r.end_date).slice(0, 10) < today) continue;
    const mask = dayMask(r.days_of_week_int_list), from = minutesOf(r.time_start_num), to = minutesOf(r.time_end_num), limit = limitMinutes(r.max_stay, r.max_stay_unit);
    if (!mask || from == null || to == null || to <= from || !limit) continue;
    items.push({ mask, from, to, limit });
  }
  return mergeDays(items, ['from', 'to', 'limit']);
}

// ---- fetching: one query at a time, paged on :id ---------------------------------------------------------------------------
async function getJSON(url) {
  let why = '';
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'curb-guide-build' } });
      if (r.ok) return await r.json();
      why = 'HTTP ' + r.status;
    } catch (e) { why = e.message; }
    await new Promise((s) => setTimeout(s, 2000 * (i + 1)));
  }
  throw new Error(`fetch failed (${why}): ${url}`);
}
async function pageAll(id, select, where, size = 50000) {
  const out = [];
  let last = '';
  for (;;) {
    const w = where + (last ? ` AND :id > '${last}'` : '');
    const u = `${DATA}${id}.json?$select=:id,${select}&$where=${encodeURIComponent(w)}&$order=:id&$limit=${size}`;
    const rows = await getJSON(u);
    out.push(...rows);
    log(`  ${id}: +${rows.length} (${out.length})`);
    if (rows.length < size) return out;
    last = rows[rows.length - 1][':id'];
  }
}

async function main() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });   // '2026-12-01'

  // 1) the centerlines CURB draws (yhqp-riqs; cnnrightleft is relative to this line's digitized order)
  log('sweeping centerlines…');
  const sweep = await pageAll('yhqp-riqs', 'cnn,line', 'line IS NOT NULL');
  const lines = new Map();
  for (const r of sweep) if (!lines.has(String(r.cnn)) && r.line && r.line.coordinates && r.line.coordinates.length > 1) lines.set(String(r.cnn), r.line.coordinates);
  log(`${lines.size} swept CNNs`);

  // 2) unmetered time limits (Digital Curb): General Parking, not paid, a limit under 72 hours
  log('Digital Curb time limits…');
  const lim = await pageAll('wntw-x37e',
    'curb_zone_id,blockface_id,street_cnn,length_ft,days_of_week_int_list,time_start_num,time_end_num,max_stay,max_stay_unit,start_date,end_date,shape',
    "policy_category = 'General Parking' AND paid_parking_flag = false AND max_stay_unit IN ('hour','minute','min') AND max_stay != '72'");
  log('Digital Curb permit policies…');
  const rpp = await getJSON(`${DATA}wntw-x37e.json?$select=curb_zone_id,vehicle_type&$where=${encodeURIComponent("policy_category = 'Residential Permit Parking'")}&$group=curb_zone_id,vehicle_type&$limit=200000`);
  const areasOf = new Map();
  for (const r of rpp) for (const a of permitAreas(r.vehicle_type)) (areasOf.get(r.curb_zone_id) || areasOf.set(r.curb_zone_id, new Set()).get(r.curb_zone_id)).add(a);
  // every parking zone's length by blockface (one side of one block): how much of a side's parking a rule covers, so the page
  // can say "here" or "on part of this side". Metered zones (only their lines and lengths: their limits are wrong) put the
  // meters' share on the same footing.
  log('Digital Curb parking lengths…');
  const gp = await getJSON(`${DATA}wntw-x37e.json?$select=curb_zone_id,blockface_id,length_ft&$where=${encodeURIComponent("policy_category = 'General Parking'")}&$group=curb_zone_id,blockface_id,length_ft&$limit=400000`);
  log('Digital Curb metered zones…');
  const paidZ = await pageAll('wntw-x37e', 'curb_zone_id,blockface_id,street_cnn,length_ft,shape', "policy_category = 'General Parking' AND paid_parking_flag = true");

  // 3) meters (on street, in service) and their current schedules
  log('meters…');
  const meters = await pageAll('8vzz-qzz9', 'post_id,street_seg_ctrln_id,blockface_id,cap_color,latitude,longitude',
    "on_offstreet_type = 'ON' AND active_meter_flag IN ('M','T','P')");
  log('meter schedules (current paid hours and tow windows)…');
  const pol = await pageAll('qq7v-hds4', 'postid,dayofweek,starttime,endtime,scheduletype,hourlyrate,timelimitminutes,startdate,enddate',
    `scheduletype IN ('OP','ALT','TOW') AND startdate <= '${today}' AND enddate >= '${today}'`);

  const sides = new Map();   // `${cnn}|${L/R}` → { t: Map(sig → ft), tLen, m: Map(sig → posts), n }
  const sideRec = (cnn, s) => { const k = cnn + '|' + s; if (!sides.has(k)) sides.set(k, { t: new Map(), m: new Map(), n: 0 }); return sides.get(k); };
  const rules = [], ruleIdx = new Map();
  const ruleId = (r) => { const k = JSON.stringify(r); if (!ruleIdx.has(k)) { ruleIdx.set(k, rules.length); rules.push(r); } return ruleIdx.get(k); };

  // A zone → its side, by the middle of its line against the CNN's centerline; each join is also a vote for its blockface.
  const bfVotes = new Map();   // blockface_id → Map(`${cnn}|${side}` → votes)
  const zoneSide = (z) => {
    const line = lines.get(z.cnn), g = z.shape && z.shape.coordinates;
    const pts = g && (z.shape.type === 'MultiLineString' ? g.flat() : g);
    const { side } = line && pts && pts.length ? sideOf(line, lineMid(pts)) : { side: null };
    if (side && z.bf) { const v = bfVotes.get(z.bf) || bfVotes.set(z.bf, new Map()).get(z.bf); v.set(z.cnn + '|' + side, (v.get(z.cnn + '|' + side) || 0) + 1); }
    return side;
  };
  const zoneOf = (map, r) => map.get(r.curb_zone_id) || map.set(r.curb_zone_id, { cnn: String(r.street_cnn), bf: r.blockface_id, len: +r.length_ft || 0, shape: r.shape, rows: [] }).get(r.curb_zone_id);

  // time-limit zones
  const zones = new Map();
  for (const r of lim) zoneOf(zones, r).rows.push(r);
  let zIn = 0, zSwept = 0, zJoined = 0;
  for (const [id, z] of zones) {
    const w = zoneWindows(z.rows, today);
    if (!w.length) continue;
    zIn++;
    if (!lines.has(z.cnn)) continue;
    zSwept++;
    const side = zoneSide(z);
    if (!side) continue;
    zJoined++;
    const rule = { k: 't', w, ...(areasOf.has(id) ? { p: [...areasOf.get(id)].sort().join(' ') } : {}) };
    const s = sideRec(z.cnn, side), i = ruleId(rule);
    s.t.set(i, (s.t.get(i) || 0) + z.len);
  }
  // metered zones: their length per side (the meters' share)
  const paidZones = new Map();
  for (const r of paidZ) zoneOf(paidZones, r);
  const paidLen = new Map();
  for (const z of paidZones.values()) {
    if (!lines.has(z.cnn)) continue;
    const side = zoneSide(z);
    if (side) paidLen.set(z.cnn + '|' + side, (paidLen.get(z.cnn + '|' + side) || 0) + z.len);
  }
  // all parking per side: each blockface's zones, on the side its joined zones vote for
  const bfLen = new Map();
  for (const r of gp) bfLen.set(r.blockface_id, (bfLen.get(r.blockface_id) || 0) + (+r.length_ft || 0));
  const parkLen = new Map();
  for (const [bf, v] of bfVotes) {
    const [k] = [...v].sort((a, c) => c[1] - a[1])[0];
    parkLen.set(k, (parkLen.get(k) || 0) + (bfLen.get(bf) || 0));
  }

  // meter posts → their side (and the parity digit as a second check), with their schedule
  const rowsOf = new Map();
  for (const r of pol) (rowsOf.get(r.postid) || rowsOf.set(r.postid, []).get(r.postid)).push(r);
  const KEEP_CAPS = /^(grey|gray|green|-)?$/i;   // general and short term meters; yellow, red, black, brown are for other vehicles
  let pIn = 0, pSwept = 0, pJoined = 0;
  const parity = new Map();   // cnn → { odd: {L, R}, even: {L, R} }
  for (const m of meters) {
    if (!KEEP_CAPS.test(String(m.cap_color || '').trim())) continue;
    const sched = postSchedule(rowsOf.get(m.post_id) || [], today);
    if (!sched) continue;
    pIn++;
    const cnn = String(m.street_seg_ctrln_id || ''), line = lines.get(cnn);
    if (!line) continue;
    pSwept++;
    const { side } = sideOf(line, [+m.longitude, +m.latitude]);
    if (!side) continue;
    pJoined++;
    const dig = String(m.blockface_id || '').slice(-1), par = dig === '1' ? 'odd' : dig === '2' ? 'even' : null;
    if (par) { const p = parity.get(cnn) || parity.set(cnn, { odd: { L: 0, R: 0 }, even: { L: 0, R: 0 } }).get(cnn); p[par][side]++; }
    const s = sideRec(cnn, side), i = ruleId({ k: 'm', w: sched.paid, ...(sched.tow.length ? { tw: sched.tow } : {}) });
    s.m.set(i, (s.m.get(i) || 0) + 1); s.n++;
  }
  // parity: on each block, the odd posts should sit on one side and the even ones on the other
  let parChecked = 0, parAgree = 0;
  for (const p of parity.values()) {
    const oddSide = p.odd.L >= p.odd.R ? 'L' : 'R', evenSide = p.even.L >= p.even.R ? 'L' : 'R';
    const n = p.odd.L + p.odd.R + p.even.L + p.even.R;
    if (!(p.odd.L + p.odd.R) || !(p.even.L + p.even.R)) continue;
    parChecked += n;
    parAgree += oddSide !== evenSide ? Math.max(p.odd.L, p.odd.R) + Math.max(p.even.L, p.even.R) : Math.max(p.odd.L + p.even.R, p.odd.R + p.even.L);
  }

  // per side: the rules that cover it, the largest share first: [rule, share %] for a time limit, [rule, share %, posts,
  // posts on another schedule] for meters. Shares are of the side's parking (its Digital Curb parking zones); a side whose
  // zones didn't join falls back to its block's length, and meters with no metered zone to about 20 ft a post.
  const b = {};
  for (const [k, s] of sides) {
    const [cnn, side] = k.split('|');
    const lenFt = Math.max(1, parkLen.get(k) || lineLength(lines.get(cnn)) * FT);
    const out = [];
    for (const [i, ft] of s.t) out.push([i, Math.min(100, Math.round(ft / lenFt * 100))]);
    if (s.m.size) {
      const [i, n] = [...s.m].sort((a, c) => c[1] - a[1])[0];
      out.push([i, Math.min(100, Math.round((paidLen.get(k) || s.n * 20) / lenFt * 100)), s.n, s.n - n]);
    }
    out.sort((a, c) => c[1] - a[1]);
    (b[cnn] = b[cnn] || {})[side] = out.slice(0, 3);
  }
  const pct = (a, c) => (c ? Math.round(a / c * 1000) / 10 : 0);
  const doc = {
    _meta: {
      generated: new Date().toISOString(), today,
      source: 'SFMTA via DataSF: Digital Curb wntw-x37e (time limits, permit areas), Parking Meters 8vzz-qzz9, Meter Policies qq7v-hds4. PDDL.',
      note: 'b[cnn][L|R] = [[rule, share %(, posts, posts on another schedule)]], largest share first. r = rules: k "t" a time limit, w [[days mask (bit 0 = Sun), from min, to min, limit min]], p permit areas exempt; k "m" meters, w [[mask, from, to, rate cents/hr, limit min (0 none)]], tw tow-away windows [[mask, from, to]]. The posted sign wins.',
      zones: zIn, zones_swept: zSwept, zones_joined: zJoined, zone_join_pct: pct(zJoined, zSwept),
      posts: pIn, posts_swept: pSwept, posts_joined: pJoined, post_join_pct: pct(pJoined, pSwept),
      parity_checked: parChecked, parity_agree_pct: pct(parAgree, parChecked),
      sides: sides.size, sides_with_parking_length: [...sides.keys()].filter((k) => parkLen.has(k)).length, blocks: Object.keys(b).length, rules: rules.length,
    },
    r: rules, b,
  };
  writeFileSync(OUT, JSON.stringify(doc));
  log(`done: ${(statSync(OUT).size / 1024).toFixed(0)} KB, ${doc._meta.blocks} blocks, ${sides.size} sides, ${rules.length} rules`);
  log(`zones ${zJoined} of ${zSwept} on swept blocks joined (${doc._meta.zone_join_pct}%; ${zIn} in all), posts ${pJoined} of ${pSwept} (${doc._meta.post_join_pct}%; ${pIn} in all), parity agrees ${doc._meta.parity_agree_pct}% of ${parChecked}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
