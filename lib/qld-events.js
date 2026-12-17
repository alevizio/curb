// Queensland road event notices on a Brisbane or Gold Coast street: San Francisco's temporary no-parking line (lib/tow.js, owner
// pick 2026-12-01), from TMR's QLDTraffic events (special events, closures, notices that mention parking), read through CURB's
// own function (api/qld-events.js: the key stays on the server) once per 10 minutes for the whole map. One amber line on the
// street's card while an event near it is on or starts within 3 days, in Queensland time (UTC+10 all year: no daylight saving),
// worded from the event's own text in Australian English: "Special event · Fri 18 Dec, 5pm to 11pm · parking restrictions",
// "parking restrictions" only where the event's text says so (TMR: parking restrictions are not in every notice). Its details
// behind the ⓘ: the event's own words (left as written: city-page.mjs marks them for lib/i18n-gb.js to skip), its times, its last
// update and the credit TMR asks for. Near: a point of the event's road within 40 m of the street's line, beside it (not past its
// ends, so a road that only crosses the street's end isn't on it). No event, a failed read or no key: no line, never a line that
// says a street is clear. The posted sign wins.
// The same names as lib/tow.js (towLoad, towPick, towLine, towDetail, towSource), which index.html's towHtml and loadTow call;
// scripts/cities/city-page.mjs loads this file instead of SF's on a city whose city.json `suspensions.script` names it.
// Needs lib/city.js (PLACE: the street's line and the city's id).
(function (root) {
  const AHEAD = 72 * 36e5;   // shown while on, or when it starts within 3 days, like SF's
  const NEAR_M = 40, STEP_M = 5, TTL = 10 * 60e3;
  const QLD = 10 * 36e5;     // Queensland's offset from UTC, all year
  const API = '/api/qld-events?city=';
  const SITE = 'https://qldtraffic.qld.gov.au/';
  const CREDIT = 'QLDTraffic data © State of Queensland (Department of Transport and Main Roads), licensed under Creative Commons Attribution 4.0 International (CC BY 4.0).';
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n) => String(n).padStart(2, '0');

  // ---- time: Queensland's wall clock ---------------------------------------------------------------------------------------
  /** An instant in Queensland: { y, mo, da, h, mi, dow, day } (day: days since 1 Jan 1970 there) */
  function parts(t) {
    const d = new Date(t + QLD);
    return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, da: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), dow: d.getUTCDay(), day: Math.floor((t + QLD) / 864e5) };
  }
  // an end at midnight is the end of the day before: "5pm to midnight"
  const endParts = (t) => { const p = parts(t); return p.h || p.mi ? p : { ...parts(t - 1), h: 24, mi: 0 }; };
  // "5pm", "8:30am", "noon", "midnight" (Australian: hours and minutes apart with a colon, as lib/i18n-gb.js's CLOCK_SEP)
  const clock = (p) => (!p.mi && p.h % 12 === 0 ? (p.h === 12 ? 'noon' : 'midnight') : `${p.h % 12 || 12}${p.mi ? ':' + pad(p.mi) : ''}${p.h % 24 < 12 ? 'am' : 'pm'}`);
  // "Fri 18 Dec", with the year when it isn't this one ("Fri 26 Feb 2027")
  const date = (p, now) => `${DOW[p.dow]} ${p.da} ${MON[p.mo - 1]}${p.y !== parts(+now).y ? ' ' + p.y : ''}`;
  // the feed's own times ("Friday, 5 PM to 11 PM") in the same clock: "Friday, 5pm to 11pm"
  const auClock = (s) => String(s).replace(/(\d{1,2})(?::(\d{2}))? ?([AP]M)\b/gi, (_, h, m, a) => clock({ h: (+h % 12) + (/p/i.test(a) ? 12 : 0), mi: +(m || 0) }));
  const dayKey = (s) => String(s).slice(0, 3).toLowerCase();
  const EPOCH_DAYS = ['thu', 'fri', 'sat', 'sun', 'mon', 'tue', 'wed'];   // day 0, 1 January 1970, was a Thursday

  // ---- the street: the event's road against its line -----------------------------------------------------------------------
  /** Does a line of the event's road ([[lng, lat]], a point as one) pass within 40 m of the street's line, beside it? */
  function near(lines, g) {
    if (!Array.isArray(lines) || !Array.isArray(g) || g.length < 2) return false;
    const kx = Math.cos((g[0][1] * Math.PI) / 180) * 111320, ky = 111250, xy = ([lo, la]) => [lo * kx, la * ky];
    const B = g.map(xy);
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity, len = 0;
    B.forEach(([x, y], i) => { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); if (i) len += Math.hypot(x - B[i - 1][0], y - B[i - 1][1]); });
    w -= NEAR_M; s -= NEAR_M; e += NEAR_M; n += NEAR_M;
    // a point within 40 m of the line, where it lies along it (not at or past either end)
    const on = ([px, py]) => {
      if (px < w || px > e || py < s || py > n) return false;
      let best = null, run = 0;
      for (let k = 1; k < B.length; k++) {
        const [ax, ay] = B[k - 1], [bx, by] = B[k], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
        if (l2) {
          const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)), d = Math.hypot(px - ax - u * dx, py - ay - u * dy);
          if (!best || d < best.d) best = { d, t: run + u * l };
        }
        run += l;
      }
      return !!best && best.d <= NEAR_M && best.t > 0.5 && best.t < len - 0.5;
    };
    for (const line of lines) {
      const P = (Array.isArray(line) ? line : []).filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])).map(xy);
      if (P.length === 1 && on(P[0])) return true;
      for (let i = 1; i < P.length; i++) {
        const [ax, ay] = P[i - 1], [bx, by] = P[i];
        if (Math.max(ax, bx) < w || Math.min(ax, bx) > e || Math.max(ay, by) < s || Math.min(ay, by) > n) continue;
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / STEP_M));
        for (let j = 0; j <= steps; j++) if (on([ax + ((bx - ax) * j) / steps, ay + ((by - ay) * j) / steps])) return true;
      }
    }
    return false;
  }

  /** The events on a street, from the function's answer: each with its times as instants. `block` = segments.json's { c, g }. */
  function fromFeed(events, block) {
    const out = [];
    const ms = (s) => { const t = s ? Date.parse(s) : NaN; return Number.isFinite(t) ? t : null; };
    for (const { g, ...e } of (events || []).filter(Boolean)) {
      const start = ms(e.start);
      if (start == null || !near(g, block.g)) continue;
      out.push({ ...e, start, end: ms(e.end), updated: ms(e.updated), days: Array.isArray(e.days) ? e.days : [], times: Array.isArray(e.times) ? e.times : [] });
    }
    return out;
  }

  // ---- when ----------------------------------------------------------------------------------------------------------------
  // an event over several days that names its days and times (a market every Sunday until June): on only on those days
  const recurring = (p) => p.days.length > 0 && (p.end == null || endParts(p.end).day > parts(p.start).day);
  /** On now, or starting within 3 days; an event over several days only when one of its days falls in them. */
  function soon(p, now) {
    const t = +now;
    if (!(p.start <= t + AHEAD && (p.end == null || p.end > t))) return false;
    if (!recurring(p)) return true;
    const want = new Set(p.days.map(dayKey)), last = Math.min(parts(t + AHEAD).day, p.end == null ? Infinity : endParts(p.end).day);
    for (let d = parts(Math.max(t, p.start)).day; d <= last; d++) if (want.has(EPOCH_DAYS[d % 7])) return true;
    return false;
  }
  /** The street's line: the events on now first, then the soonest; the rest are "more". → { main: { p }, more: [{ p }] } or null */
  function towPick(events, blockside, now = new Date()) {
    const t = +now, live = (events || []).filter((p) => soon(p, now));
    if (!live.length) return null;
    live.sort((a, b) => (b.start <= t) - (a.start <= t) || a.start - b.start);
    return { main: { p: live[0] }, more: live.slice(1).map((p) => ({ p })) };
  }

  // ---- words (Australian: "Fri 18 Dec", "5pm", "8:30am") -----------------------------------------------------------------------
  const RESTRICTIONS = /\bparking restrictions?\b/i;
  const label = (p) => (p.kind === 'event' ? 'Special event' : p.kind === 'closure' ? p.impact || 'Road closure' : p.type || 'Road event');
  const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] || '');
  /** "Special event · Fri 18 Dec, 5pm to 11pm · parking restrictions", "Road closed to all traffic · now until 3pm" */
  function towLine(p, now = new Date()) {
    const t = +now, s = parts(p.start), e = p.end != null ? endParts(p.end) : null, today = parts(t).day;
    let when;
    if (recurring(p)) {
      // its own times when it gives one ("Sunday, 6am to 3pm"), else its days ("Sat and Sun"), then until when
      const days = p.days.map((d) => DOW.find((x) => dayKey(x) === dayKey(d)) || d);
      when = (p.times.length === 1 ? auClock(p.times[0]) : list(days)) + (e ? `, until ${date(e, now)}` : '');
    } else if (p.start <= t) {
      when = !e ? 'now, no end time given' : e.day === today ? `now until ${clock(e)}` : `now until ${date(e, now)}, ${clock(e)}`;
    } else {
      when = !e ? `${date(s, now)}, from ${clock(s)}` : e.day === s.day ? `${date(s, now)}, ${clock(s)} to ${clock(e)}` : `${date(s, now)}, ${clock(s)} to ${date(e, now)}, ${clock(e)}`;
    }
    // (the function reads the event's whole text, which a long one is cut from: its flag, else the text the page has)
    const restrictions = p.restrictions === true || RESTRICTIONS.test([p.title, p.advice, p.info, p.alert, ...p.times].join(' '));
    return `${label(p)} · ${when}${restrictions ? ' · parking restrictions' : ''}`;
  }
  /** The ⓘ details: [[label, text]], the event's text as written */
  function towDetail(p, now = new Date()) {
    const s = parts(p.start), e = p.end != null ? endParts(p.end) : null, u = p.updated != null ? parts(p.updated) : null;
    return [
      ['What', p.type], ['Impact', p.impact], ['Where', [p.road, p.place].filter(Boolean).join(', ')], ['Notice', p.title], ['Advice', p.advice],
      ['Details', p.info], ['Alert', p.alert],
      ['When', `${date(s, now)}, ${clock(s)} to ${e ? `${date(e, now)}, ${clock(e)}` : 'no end time given'}`],
      ['Times', p.times.join('; ')], ['Updated', u ? `${date(u, now)}, ${clock(u)}` : ''], ['Link', p.link], ['Ref', `QLDTraffic event ${p.id}`],
    ].filter(([, v]) => v);
  }
  /** The credit TMR asks for, and QLDTraffic's site */
  function towSource() { return { text: CREDIT, href: SITE }; }

  // ---- loading ---------------------------------------------------------------------------------------------------------------
  let kept = null;   // { city, at, p }: the map's events, one read per 10 minutes
  function feed(city, get) {
    if (!kept || kept.city !== city || Date.now() - kept.at >= TTL) {
      const p = Promise.resolve(get(API + encodeURIComponent(city)))
        .then((r) => { if (!r || !r.ok) throw new Error('events: HTTP ' + (r && r.status)); return r.json(); })
        .then((j) => (j && Array.isArray(j.events) ? j.events : []));
      kept = { city, at: Date.now(), p };
      p.catch(() => { if (kept && kept.p === p) kept = null; });
    }
    return kept.p;
  }
  /** The street's events. A failed read adds nothing: no line never means clear. */
  async function towLoad(cnn, get = (u) => root.fetch(u)) {
    if (!root.PLACE || !/^[A-Za-z0-9_.:-]{1,40}$/.test(String(cnn))) return [];
    const block = (await root.PLACE.load()).find((b) => String(b.c) === String(cnn));
    if (!block) return [];
    return fromFeed(await feed(root.PLACE.id, get), block);
  }

  Object.assign(root, { towLoad, towPick, towLine, towDetail, towSource, qldEvents: { fromFeed, near, parts, CREDIT, reset: () => { kept = null; } } });
})(globalThis);
