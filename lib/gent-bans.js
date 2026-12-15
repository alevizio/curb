// Gent's temporary parking bans on a street: San Francisco's temporary no-parking line (lib/tow.js, owner pick 2026-12-01), from
// the City's live data, shown the way Camden shows its bay suspensions (build/camden lib/camden-suspensions.js). One line on the
// street's card while a ban on it is on now or starts within 3 days; its details behind the ⓘ. Written in English like the rest of
// the page; lib/i18n-nl.js says it in Flemish Dutch on the Dutch page.
// The data: Gegunde parkeerverboden Gent (data.stad.gent, Mobiliteitsbedrijf Gent, Modellicentie Gratis Hergebruik v1.0), every
// granted temporary parking ban of more than 5 days: its area (a polygon on the street), its first and last day ("31/10/2026"),
// its hours ("07:00", "17:00"), its kind (a worksite vehicle's bay, loading, a stopping and parking ban: E3), its status (accepted,
// granted, extended). Refreshed daily and CORS-open, so the page reads it per street, kept 10 minutes like SF's. The street's own
// bans only: an area within 20 m of the street's line, along it; its side is where most of its outline lies. The data doesn't say
// whether the hours run each day or from the first day's to the last day's, so the line says the dates and the hours as given.
// No ban, a failed read or another city: no line, never a line that says a street is clear. The posted sign wins.
// The same names as lib/tow.js (towLoad, towPick, towLine, towDetail, towSource), which index.html's towHtml and loadTow call;
// scripts/cities/city-page.mjs loads this file instead of SF's on a city whose city.json `suspensions` names it (Gent).
// Needs lib/sweep-core.js (sfParts, sfWallToInstant: the city's time on its page) and lib/city.js (PLACE: the street's line).
(function (root) {
  const AHEAD = 72 * 36e5;   // shown while on, or when it starts within 3 days, like SF's
  const NEAR_M = 20;
  const API = 'https://data.stad.gent/api/explore/v2.1/catalog/datasets/gegunde-parkeerverboden-gent/records';
  const PAGE = 'https://data.stad.gent/explore/dataset/gegunde-parkeerverboden-gent/';
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // the kind of ban, in the words of its sign
  const KIND = { werfwagen: 'worksite vehicles only', 'laden en lossen': 'loading only', 'e3 - stilstaan- en parkeerverbod': 'no stopping or parking' };
  const STATUS = { aanvaard: 'accepted', vergund: 'granted', verlengd: 'extended' };

  // ---- time: Gent's wall clock -------------------------------------------------------------------------------------------
  /** "31/10/2026" and "07:00" → { y, mo, da, h } */
  function wall(d, t) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(d || '').trim()), h = /^(\d{1,2}):(\d{2})/.exec(String(t || '').trim());
    return m ? { y: +m[3], mo: +m[2], da: +m[1], h: h ? +h[1] + +h[2] / 60 : 0 } : null;
  }
  const instant = (p) => root.sfWallToInstant(p.y, p.mo, p.da, Math.floor(p.h), Math.round((p.h % 1) * 60));
  const hourWord = (h) => { const H = Math.floor(h), mi = Math.round((h % 1) * 60), ap = H % 24 < 12 ? 'AM' : 'PM', hr = H % 12 || 12;
    return h === 24 || h === 0 ? 'midnight' : h === 12 ? 'noon' : `${hr}${mi ? ':' + String(mi).padStart(2, '0') : ''} ${ap}`; };
  const dayWords = (p) => `${DOW[new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay()]} ${MON[p.mo - 1]} ${p.da}`;

  // ---- the street: an area against its line ----------------------------------------------------------------------------
  const KX = Math.cos((51.05 * Math.PI) / 180) * 111320, KY = 111250;
  const xy = ([lo, la]) => [lo * KX, la * KY];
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
  const ringOf = (g) => (!g ? [] : g.type === 'Polygon' ? g.coordinates[0] || [] : g.type === 'MultiPolygon' ? ((g.coordinates[0] || [])[0] || []) : g.type === 'Point' ? [g.coordinates] : []);

  /** The bans on a street from the data's rows: one entry each, with its window, side and words. `block` = segments.json's
   *  { c, s, g, d }. Rows whose area isn't along the street (within 20 m, not past its ends) are left out. */
  function fromRows(rows, block, updated) {
    const labels = Object.fromEntries((block.d || []).map(([lr, label]) => [lr, label])), out = [];
    for (const r of rows || []) {
      const g = r.geometry && (r.geometry.geometry || r.geometry), pts = ringOf(g);
      const a = wall(r.sdatum, r.startuur), z = wall(r.edatum, r.einduur);
      if (!pts.length || !a || !z) continue;
      const hits = pts.map((p) => along(p, block.g)).filter(Boolean);
      const on = hits.filter((h) => h.d <= NEAR_M && h.t > 0.5 && h.t < h.len - 0.5);
      if (on.length * 2 < hits.length) continue;
      const L = on.filter((h) => h.side === 'L').length, lr = L * 2 >= on.length ? 'L' : 'R';
      if (!a.h && z.h === 0) z.h = 24;
      const kind = String(r.type || '').trim().toLowerCase();
      out.push({ p: { ref: String(r.dossierid || ''), kind: KIND[kind] || kind || 'temporary parking ban', kindKey: kind, status: STATUS[String(r.status || '').toLowerCase()] || String(r.status || ''),
        from: a, to: z, start: +instant({ ...a, h: 0 }), end: +instant({ ...z, h: 24 }) - 1, hours: [a.h, z.h], days: String(r.dagen || '').trim(),
        side: labels[lr] || '', lr, updated } });
    }
    return out;
  }

  /** The ban to show on a side: the one on now, else the next within 3 days, on this side (or a ban on the street whose side
   *  can't be told); the rest are "more". */
  function towPick(bans, blockside, now = new Date()) {
    const t = +now, live = (bans || []).filter((b) => b.p.end >= t && b.p.start - t <= AHEAD);
    if (!live.length) return null;
    const mine = live.filter((b) => !b.p.side || !blockside || b.p.side === blockside);
    const main = (mine.length ? mine : live).slice().sort((x, y) => (y.p.start <= t) - (x.p.start <= t) || x.p.start - y.p.start)[0];
    return { main, more: live.filter((b) => b !== main) };
  }
  /** "Temporary no parking · now until Fri Dec 18 · 7 AM to 5 PM · north side" */
  function towLine(p, now = new Date()) {
    const t = +now, started = p.start <= t, hours = p.hours[0] === 0 && p.hours[1] === 24 ? 'all day' : `${hourWord(p.hours[0])} to ${hourWord(p.hours[1])}`;
    const when = started ? `now until ${dayWords(p.to)}` : `${dayWords(p.from)} to ${dayWords(p.to)}`;
    return `Temporary no parking · ${when} · ${hours}${p.side ? ' · ' + p.side.toLowerCase() : ''}`;
  }
  /** The details: [label, value] */
  function towDetail(p) {
    return [['What', `Temporary parking ban, ${p.kind}`], ['When', `${dayWords(p.from)} to ${dayWords(p.to)}`],
      ['Hours', p.hours[0] === 0 && p.hours[1] === 24 ? 'All day' : `${hourWord(p.hours[0])} to ${hourWord(p.hours[1])}`],
      ...(p.days ? [['Days', p.days]] : []), ...(p.side ? [['Side', p.side]] : []), ['Status', p.status || 'granted'], ['Reference', p.ref]];
  }
  function towSource(p, updated) {
    const d = updated ? new Date(updated) : null;
    return { text: `Source: Stad Gent, temporary parking bans (Modellicentie Gratis Hergebruik)${d && !isNaN(+d) ? `, updated ${MON[d.getUTCMonth()]} ${d.getUTCDate()}` : ''}.`, href: PAGE };
  }
  /** The street's bans: its block from the page's data, then the City's bans near its middle. */
  async function towLoad(cnn, get = (u) => root.fetch(u)) {
    const blocks = root.PLACE ? await root.PLACE.load() : [];
    const block = blocks.find((b) => String(b.c) === String(cnn));
    if (!block) return [];
    const m = root.PLACE.midpoint(block.g), r = Math.min(600, Math.round(20 + (block.bb ? Math.hypot((block.bb[2] - block.bb[0]) * KX, (block.bb[3] - block.bb[1]) * KY) / 2 : 100)));
    const q = `${API}?limit=100&where=${encodeURIComponent(`within_distance(geo_point_2d, geom'POINT(${m[0].toFixed(6)} ${m[1].toFixed(6)})', ${r}m)`)}`;
    const res = await get(q);
    if (!res || !res.ok) throw new Error('bans: HTTP ' + (res && res.status));
    const j = await res.json();
    return fromRows(j.results || [], block, res.headers && res.headers.get && res.headers.get('Last-Modified'));
  }

  Object.assign(root, { towLoad, towPick, towLine, towDetail, towSource, gentBans: { fromRows, wall } });
})(globalThis);
