// The parking timer's words and its San Francisco suggestion (owner pick 2026-12-01, Option B of
// curb-research-2026-11-30/meter-timer.md). Pure: the page (the car's sheet, the Sweep alerts panel) and the server
// (api/parked-ios.js, the iPhone app's Save Parking Spot answer) word the timer and a curb's rule from here.
// A curb's rules come from data/curb-limits.json (scripts/build-curb-limits.mjs, SF only): b[cnn][L|R] = [[rule, share %(, posts,
// posts on another schedule)]], r[rule] = { k: 't', w: [[days mask, from min, to min, limit min]], p: 'S' } (an unmetered time
// limit, the permit areas exempt) or { k: 'm', w: [[mask, from, to, rate cents, limit min]], tw: [[mask, from, to]] } (meters,
// their tow-away windows). Masks: bit d = the day getDay() calls d (0 = Sunday). Times are the city's wall clock.
// Limit starts are corrected for the Digital Curb's sweeping template (fixStarts, below). Never says what someone paid; the posted
// sign wins (the page says so under the ⓘ).
// Needs lib/sweep-core.js (sfParts, sfWallToInstant: the page's city clock; a city page answers them in its own time).
(function (root) {
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const ORDER = [1, 2, 3, 4, 5, 6, 0];   // Monday first, as signs list days
  const HERE_SHARE = 50;                  // a rule covering less of the side reads "on part of this side"
  const MAX_AHEAD = 24 * 36e5;            // a suggestion (and a timer) ends within a day

  // ---- words ----------------------------------------------------------------------------------------------------------------
  /** Minutes after midnight → "9 AM", "3:40 PM", "12 PM"; 0 and 1440 (a window to the day's end) → "midnight". */
  function clock(min) {
    const m = ((Math.round(min) % 1440) + 1440) % 1440;
    if (m === 0) return 'midnight';
    const h = Math.floor(m / 60), mi = m % 60;
    return ((h % 12) || 12) + (mi ? ':' + String(mi).padStart(2, '0') : '') + (h < 12 ? ' AM' : ' PM');
  }
  const partsOf = (t) => root.sfParts(new Date(t));
  const dayKey = (p) => p.y * 10000 + p.mo * 100 + p.da;
  /** An instant as the city's clock: "3:40 PM", with its day when it isn't today ("Tue 8 AM"). */
  function at(t, now = Date.now()) {
    const p = partsOf(t), n = partsOf(now), c = clock(p.h * 60 + p.mi);
    return dayKey(p) === dayKey(n) ? c : DOW[new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay()] + ' ' + c;
  }
  /** A limit in minutes as a sign says it: "2 hr", "30 min", "90 min". */
  const limitWords = (m) => (m % 60 === 0 ? m / 60 + ' hr' : m + ' min');
  /** Cents an hour → "$3.50/hr", "$3/hr". */
  const rateWords = (c) => '$' + (c % 100 ? (c / 100).toFixed(2) : String(c / 100)) + '/hr';
  /** A days mask → "Mon to Fri", "Sat and Sun", "Mon, Tue and Thu", "every day". */
  function daysWords(mask) {
    const on = ORDER.filter((d) => mask & (1 << d));
    if (on.length === 7) return 'every day';
    const runs = [];
    for (const d of on) {
      const last = runs[runs.length - 1], i = ORDER.indexOf(d);
      if (last && ORDER.indexOf(last[last.length - 1]) === i - 1) last.push(d); else runs.push([d]);
    }
    const parts = runs.flatMap((r) => (r.length >= 3 ? [DOW[r[0]] + ' to ' + DOW[r[r.length - 1]]] : r.map((d) => DOW[d])));
    return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0] || '';
  }
  const areas = (p) => { const a = String(p || '').split(' ').filter(Boolean); return a.length ? (a.length > 1 ? 'Areas ' + a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : 'Area ' + a[0]) : ''; };
  /** How long until an end: "1 hr 12 min", "8 min", "under a minute". */
  function left(ms) {
    const m = Math.ceil(ms / 6e4);
    if (m < 1) return 'under a minute';
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
  }
  /** The length a timer was started with, for its line: "2 hr", "30 min", "2 hr 30 min". */
  const lengthWords = (mins) => (mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' hr' + (mins % 60 ? ' ' + (mins % 60) + ' min' : ''));

  // ---- a rule's windows as instants --------------------------------------------------------------------------------------------
  // The windows of `w` (rows [mask, from, to, …]) that end after `t`, soonest first, over the next 8 days: { start, end, row }.
  function windows(w, t, days = 8) {
    const p = partsOf(t), out = [];
    for (let k = 0; k < days; k++) {
      const dow = new Date(Date.UTC(p.y, p.mo - 1, p.da + k)).getUTCDay();
      // a window to the day's end (1440) ends at the next midnight
      const wall = (min) => { const d = new Date(Date.UTC(p.y, p.mo - 1, p.da + k + Math.floor(min / 1440)));
        return +root.sfWallToInstant(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), Math.floor((min % 1440) / 60), min % 60); };
      for (const row of w || []) {
        if (!(row[0] & (1 << dow))) continue;
        const start = wall(row[1]), end = wall(row[2]);
        if (end > t) out.push({ start, end, row });
      }
    }
    return out.sort((a, b) => a.start - b.start);
  }
  // Meter buckets that touch (9 to 12, 12 to 3, 3 to 6) are one paid span: its start, end and the buckets in it.
  function spans(w, t) {
    const out = [];
    for (const x of windows(w, t)) {
      const last = out[out.length - 1];
      if (last && x.start <= last.end) { last.end = Math.max(last.end, x.end); last.rows.push(x); } else out.push({ start: x.start, end: x.end, rows: [x] });
    }
    return out;
  }

  // ---- a curb side's rules -----------------------------------------------------------------------------------------------------
  // The Digital Curb cuts its templated "no parking 8 to 10 AM" sweeping window out of a time limit even on days the block isn't
  // swept (owner, 2026-12-01, after 12 signs in Street View: 8 of the 9 readable timed signs start at 8 AM on every posted day
  // where the data starts some days at 10 AM, and none matched the data as published). So a limit's windows that share an end and
  // a limit start at the earliest of their starts, and rows left the same merge (their days joined). Where a sign differs, this
  // errs early, never late.
  const fixed = new WeakMap();
  function fixStarts(r) {
    if (r.k !== 't') return r;
    if (fixed.has(r)) return fixed.get(r);
    const first = new Map(), rows = new Map();
    for (const [, from, to, lim] of r.w) { const k = to + '|' + lim; first.set(k, Math.min(first.has(k) ? first.get(k) : from, from)); }
    for (const [mask, , to, lim] of r.w) {
      const from = first.get(to + '|' + lim), k = from + '|' + to + '|' + lim, had = rows.get(k);
      rows.set(k, [(had ? had[0] : 0) | mask, from, to, lim]);
    }
    const out = { ...r, w: [...rows.values()] };
    fixed.set(r, out);
    return out;
  }
  /** The rules on one side of a block, largest share first: [{ rule, f (share %), n?, o? }], [] when the data has none. */
  function sideRules(D, cnn, lr) {
    const e = D && D.b && D.b[cnn] && D.b[cnn][lr];
    return Array.isArray(e) ? e.map(([i, f, n, o]) => ({ rule: D.r[i] && fixStarts(D.r[i]), f, ...(n ? { n, o } : {}) })).filter((x) => x.rule) : [];
  }
  // A time limit's share of the side, counting every rule on it with the same next window (a side's zones can differ on other
  // days only: Guerrero's 2 hr zones split 49 / 47 over which days they start at 8 AM).
  function shareOf(x, list, t) {
    const w = windows(x.rule.w, t)[0], same = (y) => { const v = y.rule.k === 't' && windows(y.rule.w, t)[0]; return v && w && v.start === w.start && v.end === w.end && v.row[3] === w.row[3]; };
    return Math.min(100, (list || [x]).filter((y) => y === x || same(y)).reduce((n, y) => n + y.f, 0));
  }
  /** The one line under the timer: "2 hr limit here, 8 AM to 9 PM, except Area S", "Meter $3.50/hr to 6 PM, 4 hr max". null
   *  when the rule has nothing ahead in the week. `list` = all the side's rules (for a time limit's share). */
  function ruleLine(x, t = Date.now(), list = null) {
    const r = x.rule;
    if (r.k === 't') {
      const w = windows(r.w, t)[0];
      if (!w) return null;
      const today = dayKey(partsOf(w.start)) === dayKey(partsOf(t)) || w.start <= t;
      const ex = r.p ? ', except ' + areas(r.p) : '';
      return `${limitWords(w.row[3])} limit ${shareOf(x, list, t) >= HERE_SHARE ? 'here' : 'on part of this side'}, ${today ? '' : DOW[dowOf(w.start)] + ' '}${clock(w.row[1])} to ${clock(w.row[2])}${ex}`;
    }
    const s = spans(r.w, t)[0];
    if (!s) return null;
    if (s.start <= t) {
      const b = s.rows.find((y) => y.start <= t && t < y.end) || s.rows[0];
      return `Meter ${rateWords(b.row[3])} to ${at(s.end, t)}${b.row[4] ? ', ' + limitWords(b.row[4]) + ' max' : ''}`;
    }
    const lim = s.rows[0].row[4];
    if (dayKey(partsOf(s.start)) === dayKey(partsOf(t))) return `Meter ${clock(minOf(s.start))} to ${at(s.end, t)}${lim ? ', ' + limitWords(lim) + ' max' : ''}`;
    return `Meter free now, paid from ${at(s.start, t)}`;
  }
  const minOf = (t) => { const p = partsOf(t); return p.h * 60 + p.mi; };
  const dowOf = (t) => { const p = partsOf(t); return new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay(); };
  /** The ⓘ's lines for one rule: its week, its tow-away windows, how much of the side it covers. */
  function ruleDetail(x) {
    const r = x.rule, out = [];
    if (r.k === 't') {
      for (const [mask, from, to, lim] of r.w) out.push(`${limitWords(lim)} limit ${daysWords(mask)}, ${clock(from)} to ${clock(to)}`);
      if (r.p) out.push(`Permit holders (${areas(r.p)}) are exempt`);
      if (x.f < HERE_SHARE) out.push(`Covers about ${x.f}% of this side's parking`);
      return out;
    }
    const byMask = new Map();
    for (const row of r.w) (byMask.get(row[0]) || byMask.set(row[0], []).get(row[0])).push(row);
    for (const [mask, rows] of byMask) {
      const lo = Math.min(...rows.map((y) => y[3])), hi = Math.max(...rows.map((y) => y[3])), lims = [...new Set(rows.map((y) => y[4]).filter(Boolean))];
      out.push(`Meters ${daysWords(mask)}, ${clock(Math.min(...rows.map((y) => y[1])))} to ${clock(Math.max(...rows.map((y) => y[2])))}, ${lo === hi ? rateWords(lo) : rateWords(lo).replace('/hr', '') + ' to ' + rateWords(hi)}${lims.length === 1 ? ', ' + limitWords(lims[0]) + ' max' : ''}`);
    }
    for (const [mask, from, to] of r.tw || []) out.push(`Tow-away ${daysWords(mask)}, ${clock(from)} to ${clock(to)}`);
    if (x.o) out.push(`${x.o} of the ${x.n} meters here run other hours or limits`);
    if (x.f < HERE_SHARE) out.push(`Meters cover about ${x.f}% of this side's parking`);
    return out;
  }
  /** The earliest hard stop from `t` for a car on this side: now + the limit (inside its window), the end of the meter's paid
   *  hours or its max, the next tow-away window, or `sweep` (the side's next sweep start, ms). → { at (ms), why, mins? } or null
   *  when nothing stops the car within a day. why: '2 hr limit', 'meter max', 'meters end', 'meters start', 'tow-away', 'sweep';
   *  mins: the limit itself when the stop is now + the limit (the push then says "Your 2 hours"). */
  function hardStop(list, t = Date.now(), sweep = null) {
    const c = [];
    const x = list && list[0];
    if (x && x.rule.k === 't') {
      for (const w of windows(x.rule.w, t)) {
        const s = Math.max(t, w.start) + w.row[3] * 6e4;
        if (s < w.end) { c.push({ at: s, why: limitWords(w.row[3]) + ' limit', ...(w.start <= t ? { mins: w.row[3] } : {}) }); break; }
      }
    } else if (x && x.rule.k === 'm') {
      const s = spans(x.rule.w, t)[0];
      if (s && s.start <= t) {
        const b = s.rows.find((y) => y.start <= t && t < y.end) || s.rows[0], max = b.row[4] ? t + b.row[4] * 6e4 : Infinity;
        c.push(max < s.end ? { at: max, why: 'meter max', mins: b.row[4] } : { at: s.end, why: 'meters end' });
      } else if (s) c.push({ at: s.start, why: 'meters start' });
      const tw = windows(x.rule.tw, t).find((w) => w.start > t);
      if (tw) c.push({ at: tw.start, why: 'tow-away' });
    }
    if (sweep && sweep > t) c.push({ at: +sweep, why: 'sweep' });
    const ok = c.filter((y) => y.at > t + 6e4 && y.at <= t + MAX_AHEAD).sort((a, b) => a.at - b.at);
    return ok[0] || null;
  }
  /** A time limit in force right now on a side: { limit (min), end (ms), line: "2 hr limit here until 9 PM." }, or null. `where`
   *  replaces "here" (the iPhone answer can't tell the side: "on one side of this block"); a rule covering under half the side
   *  says "on part of this block". */
  function limitNow(list, t = Date.now(), where = null) {
    for (const x of list || []) {
      if (x.rule.k !== 't') continue;
      const w = windows(x.rule.w, t, 1)[0];
      if (w && w.start <= t) return { limit: w.row[3], end: w.end,
        line: `${limitWords(w.row[3])} limit ${where || (shareOf(x, list, t) >= HERE_SHARE ? 'here' : 'on part of this block')} until ${clock(w.row[2])}.` };
    }
    return null;
  }

  root.curbTimer = { clock, at, left, lengthWords, limitWords, rateWords, daysWords, windows, fixStarts, sideRules, ruleLine, ruleDetail, hardStop, limitNow, HERE_SHARE, MAX_AHEAD };
})(typeof window !== 'undefined' ? window : globalThis);
