// Parking bay suspensions on a Camden street: SF's temporary no-parking line (lib/tow.js, owner pick 2026-12-01), from Camden
// Council's live data. One line on the street's card when a suspension on it is on now or starts within 3 days, the details
// behind its ⓘ, in British English (the page's other words are rewritten by lib/i18n-gb.js; these are written British).
// The data: Camden Parking Suspensions (opendata.camden.gov.uk av3b-8trg, Open Government Licence v3.0), one row per parking
// space, with the suspension it is in (reference, bay type, reason, status, start and end in London time, where), refreshed
// every morning and CORS-open, so the page reads it per street, kept 10 minutes like SF's. The street's own spaces only: a
// space's point within 20 m of the street's line, along it, on a road of the same name; its side is the side of the line it
// lies. "Suspension not live, spaces unavailable" (long works) reads as a softer, dashed line. No suspension, a failed read
// or another city: no line, never a line that says a street is clear. The posted sign wins.
// The same names as lib/tow.js (towLoad, towPick, towLine, towDetail, towSource), which index.html's towHtml and loadTow call;
// scripts/cities/city-page.mjs loads this file instead of SF's on a city whose city.json has `suspensions` (Camden).
// Needs lib/sweep-core.js (sfParts, sfWallToInstant: the city's time on its page) and lib/city.js (PLACE: the street's line).
(function (root) {
  const AHEAD = 72 * 36e5;   // shown while on, or when it starts within 3 days, like SF's
  const NEAR_M = 20;         // a space this close to the street's line is on it
  const DATA = 'https://opendata.camden.gov.uk/resource/av3b-8trg.json';
  const PAGE = 'https://opendata.camden.gov.uk/d/av3b-8trg';
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n) => String(n).padStart(2, '0');

  // ---- time: London wall clock ------------------------------------------------------------------------------------------
  /** "2026-12-15T08:30:00.000" (London) → { y, mo, da, h } */
  function wallParts(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(s || ''));
    return m ? { y: +m[1], mo: +m[2], da: +m[3], h: +m[4] + +m[5] / 60 } : null;
  }
  const instant = (p) => root.sfWallToInstant(p.y, p.mo, p.da, Math.floor(p.h), Math.round((p.h % 1) * 60));
  const dayNum = (p) => Date.UTC(p.y, p.mo - 1, p.da) / 864e5;
  const fromNum = (n) => { const t = new Date(n * 864e5); return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, da: t.getUTCDate() }; };
  const today = (now) => { const p = root.sfParts(new Date(now)); return { y: p.y, mo: p.mo, da: p.da }; };
  const local = (t) => { const p = root.sfParts(new Date(t)); return `${p.y}-${pad(p.mo)}-${pad(p.da)}T${pad(p.h)}:${pad(p.mi)}:00`; };

  // ---- the street: the space against its line ------------------------------------------------------------------------
  const KX = Math.cos((51.54 * Math.PI) / 180) * 111320, KY = 111250;
  const xy = ([lo, la]) => [lo * KX, la * KY];
  /** A point against a line ([[lng, lat]]): its distance, how far along, which side ('L' | 'R' looking from the first point) */
  function along(pt, g) {
    const [px, py] = xy(pt);
    let best = null, run = 0;
    for (let k = 1; k < g.length; k++) {
      const [ax, ay] = xy(g[k - 1]), [bx, by] = xy(g[k]), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
      if (l2) {
        const s = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)), d = Math.hypot(px - ax - s * dx, py - ay - s * dy);
        if (!best || d < best.d) best = { d, t: run + s * l, side: dx * (py - ay) - dy * (px - ax) > 0 ? 'L' : 'R' };
      }
      run += l;
    }
    return best && { ...best, len: run };
  }
  const nameKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'.,]/g, '').replace(/\s+/g, ' ').trim();

  /** The suspensions on a street, from the data's rows (one per parking space): one entry per suspension and side, with its
   *  window, its spaces and its words. `block` = segments.json's { c, s, g, d }. */
  function fromRows(rows, block, updated) {
    const by = new Map(), labels = Object.fromEntries((block.d || []).map(([lr, label]) => [lr, label]));
    for (const r of rows || []) {
      const pt = r.location_point && r.location_point.coordinates, ref = String(r.suspension_reference || '');
      if (!ref || !Array.isArray(pt) || nameKey(r.road_name) !== nameKey(block.s)) continue;
      const a = along(pt, block.g);
      if (!a || a.d > NEAR_M || a.t <= 0.5 || a.t >= a.len - 0.5) continue;
      const start = wallParts(r.suspension_start_date), end = wallParts(r.suspension_end_date);
      if (!start || !end) continue;
      const k = ref + '|' + a.side;
      if (!by.has(k)) {
        // "Waiting for review": the Council hasn't written where yet; "Suspension not live, spaces unavailable": long works
        const desc = String(r.location_description || '').trim(), notLive = /^suspension not live/i.test(desc);
        by.set(k, { id: ref, type: String(r.suspension_type || '').trim(), reason: String(r.suspension_reason || '').trim(),
          desc: notLive || /^waiting for review$/i.test(desc) ? '' : desc, kind: notLive ? 'soft' : 'hours', side: labels[a.side] || '',
          start, end, spaces: 0, updated: updated || null });
      }
      by.get(k).spaces++;
    }
    return [...by.values()];
  }

  // ---- when ------------------------------------------------------------------------------------------------------------------
  // A window from its start to its end, both London wall times; an end at 23:59 is the end of that day (signs say the date)
  const endOfDay = (p) => p.h >= 23.98;
  function windowOf(p) {
    const end = endOfDay(p.end) ? instant({ ...fromNum(dayNum(p.end) + 1), h: 0 }) : instant(p.end);
    return { start: instant(p.start), end };
  }
  /** The street's line: on now or starting within 3 days, the paid hours of SF's kind (amber) before the soft ones, this side
   *  first, the soonest first, one entry per suspension (a suspension on both sides merges to "both sides").
   *  → { main: { p, w }, more: [{ p, w }] } or null */
  function towPick(permits, blockside, now = new Date()) {
    const t = +now;
    const live = (permits || []).map((p) => ({ p, w: windowOf(p) })).filter((x) => +x.w.end > t && +x.w.start < t + AHEAD);
    const fit = (p) => (!p.side || !blockside ? 1 : p.side === blockside ? 0 : 2);
    live.sort((a, b) => (a.p.kind === b.p.kind ? 0 : a.p.kind === 'hours' ? -1 : 1) || fit(a.p) - fit(b.p) || a.w.start - b.w.start);
    const seen = new Map(), out = [];
    for (const x of live) {
      const was = seen.get(x.p.id);
      if (was) { if (was.p.side !== x.p.side) was.p = { ...was.p, side: 'both sides', spaces: was.p.spaces + x.p.spaces }; continue; }
      const y = { ...x };
      seen.set(x.p.id, y); out.push(y);
    }
    return out.length ? { main: out[0], more: out.slice(1) } : null;
  }

  // ---- words (British: "Tue 15 Dec", "8.30am", "midnight") -----------------------------------------------------------------
  function clock(h) {
    const hr = Math.floor(h), mi = Math.round((h % 1) * 60);
    if (!mi && (hr === 0 || hr === 12 || hr === 24)) return hr === 12 ? 'noon' : 'midnight';
    return `${hr % 12 || 12}${mi ? '.' + pad(mi) : ''}${hr % 24 < 12 ? 'am' : 'pm'}`;
  }
  const dateWords = (p) => `${DOW[new Date(dayNum(p) * 864e5).getUTCDay()]} ${p.da} ${MON[p.mo - 1]}`;
  /** "today", "tomorrow", "Tue 15 Dec" */
  function dayWords(p, now) {
    const k = dayNum(p) - dayNum(today(now));
    return k === 0 ? 'today' : k === 1 ? 'tomorrow' : dateWords(p);
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const allDay = (p) => p.start.h === 0 && endOfDay(p.end);
  const sideWord = (p) => (p.side ? ' · ' + p.side.toLowerCase() : '');

  /** The line: "Bay suspended · Tue 15 Dec, 8.30am to 6.30pm · north side", "Bay suspended · now until 6.30pm",
   *  "Bays out of use here until 16 Feb 2028 · temporary traffic restriction". '' once it is over. */
  function towLine(p, now = new Date()) {
    const w = windowOf(p);
    if (+w.end <= +now) return '';
    if (p.kind === 'soft') return `Bays out of use here until ${p.end.da} ${MON[p.end.mo - 1]} ${p.end.y}${p.reason ? ' · ' + p.reason.toLowerCase() : ''}`;
    const oneDay = dayNum(p.start) === dayNum(p.end), endsToday = dayNum(p.end) === dayNum(today(now));
    const first = cap(dayWords(p.start, now)), last = dayWords(p.end, now), endWords = endOfDay(p.end) ? 'end of day' : clock(p.end.h);
    let when;
    if (+w.start <= +now) {   // on now: until when
      if (endOfDay(p.end)) when = endsToday ? 'now, all day today' : `now until ${last}`;
      else when = endsToday ? `now until ${clock(p.end.h)}` : `now until ${last}, ${clock(p.end.h)}`;
    } else if (allDay(p)) when = oneDay ? `${first}, all day` : `${first} to ${last}, all day`;
    else if (oneDay) when = `${first}, ${clock(p.start.h)} to ${clock(p.end.h)}`;
    else when = `${first}, ${clock(p.start.h)} to ${last}, ${endWords}`;
    return `Bay suspended · ${when}${sideWord(p)}`;
  }
  // the bay's type as the Council writes it ("Paid-For / Permit Holders") in the words of its signs ("Pay by phone")
  const TYPE = { 'paid-for': 'Pay by phone', 'paid-for / permit holders': 'Shared use (pay by phone or permit holders)',
    'paid-for / resident permit holders': 'Shared use (pay by phone or resident permit holders)',
    'paid-for / resident permit holders only': 'Shared use (pay by phone or resident permit holders)', 'disabled (blue badge)': 'Blue Badge holders only' };
  const typeWords = (t) => { const k = String(t || '').toLowerCase().trim(); return TYPE[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : 'Parking bay'); };
  /** The ⓘ details: [[label, text]] */
  function towDetail(p) {
    const full = (q, end) => `${dateWords(q)}, ${end && endOfDay(q) ? 'end of day' : clock(q.h)}`;
    const rows = [['Why', p.reason || 'not given']];
    rows.push(['When', allDay(p) ? (dayNum(p.start) === dayNum(p.end) ? `${dateWords(p.start)}, all day` : `${dateWords(p.start)} to ${dateWords(p.end)}, all day`)
      : `${full(p.start)} to ${full(p.end, true)}`]);
    if (p.desc) rows.push(['Where', p.desc]);
    rows.push(['Bays', `${typeWords(p.type)}, ${p.spaces} space${p.spaces === 1 ? '' : 's'}`]);
    rows.push(['Side', p.side ? p.side.toLowerCase() : 'not listed']);
    if (p.kind === 'soft') rows.push(['Status', 'spaces unavailable (no live suspension)']);
    rows.push(['Ref', p.id]);
    return rows;
  }
  /** "Source: Camden Council, Parking Suspensions (Open Government Licence v3.0), updated 15 Dec." */
  function towSource(p, updated) {
    const u = updated ? new Date(updated) : null, d = u && !isNaN(u) ? today(u) : null;
    return { text: `Source: Camden Council, Parking Suspensions (Open Government Licence v3.0)${d ? `, updated ${d.da} ${MON[d.mo - 1]}` : ''}.`, href: PAGE };
  }

  // ---- loading -----------------------------------------------------------------------------------------------------------
  /** The street's query: the spaces in a box around its line with a suspension that touches the next 4 days */
  function towQuery(block, now = new Date()) {
    let w = 180, s = 90, e = -180, n = -90;
    for (const [lo, la] of block.g) { w = Math.min(w, lo); e = Math.max(e, lo); s = Math.min(s, la); n = Math.max(n, la); }
    const dl = 25 / KY, dk = 25 / KX;   // 25 m around it, in degrees
    const q = { $select: 'suspension_reference,suspension_type,suspension_reason,suspension_status,suspension_start_date,suspension_end_date,location_description,road_name,location_point',
      $where: `suspension_reference IS NOT NULL AND suspension_end_date >= '${local(+now - 864e5)}' AND suspension_start_date <= '${local(+now + 4 * 864e5)}'`
        + ` AND within_box(location_point, ${(n + dl).toFixed(6)}, ${(w - dk).toFixed(6)}, ${(s - dl).toFixed(6)}, ${(e + dk).toFixed(6)})`,
      $limit: 1000 };
    return DATA + '?' + Object.entries(q).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  }
  /** The street's suspensions, each with the data's last update (Last-Modified, a header every browser may read). A failed read
   *  adds nothing: no line never means clear. → [suspension] */
  async function towLoad(cnn, get = (u) => root.fetch(u), now = new Date()) {
    if (!root.PLACE || !/^[A-Za-z0-9_.:-]{1,40}$/.test(String(cnn))) return [];
    const block = (await root.PLACE.load()).find((b) => String(b.c) === String(cnn));
    if (!block) return [];
    const r = await get(towQuery(block, now));
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const rows = await r.json();
    if (!Array.isArray(rows)) throw new Error('not rows');
    return fromRows(rows, block, (r.headers && r.headers.get && r.headers.get('last-modified')) || null);
  }

  Object.assign(root, { towLoad, towPick, towLine, towDetail, towSource, towQuery, suspensionParse: { fromRows, windowOf, wallParts } });
})(globalThis);
