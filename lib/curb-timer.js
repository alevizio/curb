// The parking timer's words and its San Francisco suggestion (owner pick 2026-12-01, Option B of
// curb-research-2026-11-30/meter-timer.md). Pure: the page (the car's sheet, the Sweep alerts panel) and the server
// (api/parked-ios.js, the iPhone app's Save Parking Spot answer) word the timer and a curb's rule from here.
// A curb's rules come from data/curb-limits.json (scripts/build-curb-limits.mjs, SF only): b[cnn][L|R] = [[rule, share %(, posts,
// posts on another schedule)]], r[rule] = { k: 't', w: [[days mask, from min, to min, limit min]], p: 'S' } (an unmetered time
// limit, the permit areas exempt) or { k: 'm', w: [[mask, from, to, rate cents, limit min]], tw: [[mask, from, to]] } (meters,
// their tow-away windows).
// The hours are NOT shown (owner, 2026-12-01: "drops the start and end hours until a few signs are checked"): the Digital Curb's
// windows are often templated (8 to 10 AM Mon to Thu on 11,066 zones, 94% of them swept on one of those days), and Guerrero St's
// 2 hr limit starts at 10 AM in the Digital Curb but 8 AM in the City's permit data. So the words keep the limit, the rate, the
// max and the permit areas, never a day or a time from these files, and a rule with several limits reads as its shortest. The
// hours stay in the data for later. Never says what someone paid; the posted sign wins (the page says so under the ⓘ).
// Needs lib/sweep-core.js (sfParts: the page's city clock; a city page answers it in its own time).
(function (root) {
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const HERE_SHARE = 50;                  // a rule covering less of the side reads "on part of this side"
  const MAX_AHEAD = 24 * 36e5;            // a suggestion (and a timer) ends within a day

  // ---- words ----------------------------------------------------------------------------------------------------------------
  /** Minutes after midnight → "9 AM", "3:40 PM", "12 PM"; 0 and 1440 → "midnight". */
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
  const areas = (p) => { const a = String(p || '').split(' ').filter(Boolean); return a.length ? (a.length > 1 ? 'Areas ' + a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : 'Area ' + a[0]) : ''; };
  /** How long until an end: "1 hr 12 min", "8 min", "under a minute". */
  function left(ms) {
    const m = Math.ceil(ms / 6e4);
    if (m < 1) return 'under a minute';
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
  }
  /** The length a timer was started with, for its line: "2 hr", "30 min", "2 hr 30 min". */
  const lengthWords = (mins) => (mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' hr' + (mins % 60 ? ' ' + (mins % 60) + ' min' : ''));

  // ---- a curb side's rules, without their hours ------------------------------------------------------------------------------
  /** A rule's shortest limit in minutes (a time limit's, or the meters' max), 0 for none. */
  function shortest(r) {
    const m = Math.min(...r.w.map((w) => (r.k === 't' ? w[3] : w[4]) || Infinity));
    return Number.isFinite(m) ? m : 0;
  }
  /** The meters' rates: "$3.50/hr", "$3 to $4.75/hr" when they vary by day or hour. */
  function rates(r) {
    const c = r.w.map((w) => w[3]), lo = Math.min(...c), hi = Math.max(...c);
    return lo === hi ? rateWords(lo) : rateWords(lo).replace('/hr', '') + ' to ' + rateWords(hi);
  }
  const permit = (r) => (r.p ? ', except ' + areas(r.p) : '');
  /** The rules on one side of a block, largest share first: [{ rule, f (share %), n?, o? }], [] when the data has none. Time
   *  limits that read the same without their hours (the same shortest limit, the same permit areas) are one, their shares
   *  added: Guerrero's 2 hr zones differ only in their hours. */
  function sideRules(D, cnn, lr) {
    const e = D && D.b && D.b[cnn] && D.b[cnn][lr];
    if (!Array.isArray(e)) return [];
    const out = [], same = new Map();
    for (const [i, f, n, o] of e) {
      const rule = D.r[i];
      if (!rule) continue;
      if (rule.k !== 't') { out.push({ rule, f, ...(n ? { n, o } : {}) }); continue; }
      const k = shortest(rule) + '|' + (rule.p || ''), x = same.get(k);
      if (x) x.f = Math.min(100, x.f + f);
      else { const y = { rule, f }; same.set(k, y); out.push(y); }
    }
    return out.sort((a, b) => b.f - a.f);
  }
  /** The one line under the timer: "2 hr limit here, except Area S", "2 hr limit on part of this side", "Meter $3.50/hr, 4 hr
   *  max", "Meter $3 to $4.75/hr". */
  function ruleLine(x) {
    const r = x.rule, lim = shortest(r);
    if (r.k === 't') return `${limitWords(lim)} limit ${x.f >= HERE_SHARE ? 'here' : 'on part of this side'}${permit(r)}`;
    return `Meter ${rates(r)}${lim ? ', ' + limitWords(lim) + ' max' : ''}`;
  }
  /** The ⓘ's lines for one rule: the limit or the rate and max, how much of the side it covers, the permit areas, the meters on
   *  another schedule. */
  // "all of this side's parking" from 95%, else "about 40% of ..." (owner check, 1 Dec 2026: "about 100%" read oddly)
  const shareWords = (f) => (f >= 95 ? "all of this side's parking" : `about ${f}% of this side's parking`);
  function ruleDetail(x) {
    const r = x.rule, lim = shortest(r);
    if (r.k === 't') return [`${limitWords(lim)} limit on ${shareWords(x.f)}`, ...(r.p ? [`Permit holders (${areas(r.p)}) are exempt`] : [])];
    return [`Meters ${rates(r)}${lim ? ', ' + limitWords(lim) + ' max' : ''}, on ${shareWords(x.f)}`,
      ...(x.o ? [`${x.o} of the ${x.n} meters here run other hours or limits`] : [])];
  }
  /** The earliest hard stop from `t` for a car on this side: now + the limit (as if it applies now), now + the meters' max, or
   *  `sweep` (the side's next sweep start, ms, from CURB's sweeping data). → { at (ms), why, mins? } or null when nothing stops
   *  the car within a day. why: '2 hr limit', 'meter max', 'sweep'; mins: the limit itself (the push then says "Your 2 hours"). */
  function hardStop(list, t = Date.now(), sweep = null) {
    const c = [], x = list && list[0], lim = x ? shortest(x.rule) : 0;
    if (lim) c.push({ at: t + lim * 6e4, why: x.rule.k === 't' ? limitWords(lim) + ' limit' : 'meter max', mins: lim });
    if (sweep && sweep > t) c.push({ at: +sweep, why: 'sweep' });
    const ok = c.filter((y) => y.at > t + 6e4 && y.at <= t + MAX_AHEAD).sort((a, b) => a.at - b.at);
    return ok[0] || null;
  }
  /** A side's time limit, whatever the hour: { limit (min), p, line: "2 hr limit here, except Area S." }, or null (meters: their
   *  apps remind). `where` replaces "here" (the iPhone answer can't tell the side: "on one side of this block"); a limit covering
   *  under half the side says "on part of this block". */
  function sideLimit(list, where = null) {
    const x = (list || []).find((y) => y.rule.k === 't');
    if (!x) return null;
    const lim = shortest(x.rule);
    return { limit: lim, p: x.rule.p || '', line: `${limitWords(lim)} limit ${where || (x.f >= HERE_SHARE ? 'here' : 'on part of this block')}${permit(x.rule)}.` };
  }

  root.curbTimer = { clock, at, left, lengthWords, limitWords, rateWords, sideRules, ruleLine, ruleDetail, hardStop, sideLimit, HERE_SHARE, MAX_AHEAD };
})(typeof window !== 'undefined' ? window : globalThis);
