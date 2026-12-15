/* CURB · any city built by docs/multi-city/city-build.md, for its generated page (scripts/cities/city-page.mjs) and
   the alert server (lib/cities.js). Loaded after lib/sweep-core.js and lib/city-configs.js.

   makeCity(config) gives the same names lib/city-boston.js gives Boston (load, rowsIn, overview, findAddress, …), so
   the page's code reads every city the same way:
   1. Time: the city's instance of makeTimeCore, from city.json (time zone, holidays and which sweeps a holiday stops,
      `holidayRule`). Windows may have minutes, may end the next morning, and may be listed dates.
   2. Data: data/<id>/segments.json expanded into the row shape the page reads from DataSF in San Francisco.
   3. Winter alternate side parking (city.json `winter`, Madison): rules flagged 4 close one side of the street on the
      dates of their list, 1 to 7 AM, and apply only while the City enforces them (data/<id>/winter.json, setWinter).
      A city whose City decides night by night (city.json `winter.nightly`: Ottawa, Sherbrooke, Trois-Rivières) applies
      them per night instead: on the nights winter.json's `nights` say apply to the rule's zone or window (nightApplies).
      A city whose sides switch on a cycle closes a side from one switch to the next (weekAt, weekSide): each week the City's
      calendar names (city.json `winter.weekly`: Duluth), each day at 6 PM by the date (`winter.daily`: Syracuse), or each
      Monday and Thursday at 6 PM, the side by block (`winter.semiweekly`: Buffalo).
      A city whose City declares a sequence of days (city.json `winter.sequence`: Minneapolis's snow emergency) closes each side on
      its own day of the declaration (seqAt, seqDays): its rules name their day.

   A plain script that attaches to globalThis, like sweep-core; on a page, useCity(place) answers SF's names in the
   city's time, as lib/city-boston.js does for Boston. */
(function (root) {
  'use strict';
  const { makeTimeCore, DAYLBL, toHours } = root;
  if (!makeTimeCore) throw new Error('lib/city.js needs lib/sweep-core.js loaded first');

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthsOf = (mask) => { const m = []; for (let i = 0; i < 12; i++) if (mask & (1 << i)) m.push(i + 1); return m; };
  /* A season that starts or ends inside a month (Stockholm's 1 November to 15 May): the rule's 9th element in segments.json,
     "MM-DD/MM-DD" (after its dates and its rate, 0 when it has none), the row's `season`, beside its months (November to May,
     which keep nextSweep's long scan and the off season words). A date outside it is out of season: `suspended` says so, so no
     sweep falls on it. */
  const SEASON_DAYS = /^(\d{2})-(\d{2})\/(\d{2})-(\d{2})$/;
  function inSeasonDays(season, iso) {
    if (!SEASON_DAYS.test(String(season || ''))) return true;
    const [a, b] = season.split('/'), k = String(iso).slice(5);
    return a <= b ? k >= a && k <= b : k >= a || k <= b;
  }
  // "April to November", "November to March", "in odd months" (San Diego's every other month), or the months named;
  // null for all year. With the season's days ("11-01/05-15"): "November 1 to May 15".
  function seasonText(months, season) {
    const d = SEASON_DAYS.exec(String(season || ''));
    if (d) return `${MONTHS[+d[1] - 1]} ${+d[2]} to ${MONTHS[+d[3] - 1]} ${+d[4]}`;
    if (!Array.isArray(months) || !months.length || months.length === 12) return null;
    const m = [...months].sort((a, b) => a - b), key = m.join(',');
    if (key === '1,3,5,7,9,11') return 'in odd months';
    if (key === '2,4,6,8,10,12') return 'in even months';
    // one run of months, perhaps through the new year: start where the month before isn't swept
    const start = m.find((x) => !m.includes(x === 1 ? 12 : x - 1));
    if (start == null) return null;
    const run = [];
    for (let x = start; m.includes(x) && run.length < 12; x = x === 12 ? 1 : x + 1) run.push(x);
    if (run.length === m.length) return run.length === 1 ? 'in ' + MONTHS[start - 1] : MONTHS[start - 1] + ' to ' + MONTHS[run[run.length - 1] - 1];
    return 'in ' + m.map((x) => MONTHS[x - 1]).join(', ').replace(/, ([^,]*)$/, ' and $1');
  }
  // A clock time as a sign says it, "1 AM", "9:30 PM"; a window, "1 to 7 AM", "10 PM to 6 AM" (the winter rule's words on
  // the page and in its pushes). One AM or PM only for a window inside half a day: one that ends at midnight or runs past it
  // from the morning names both ("7 AM to 12 AM", not "7 to 12 AM": Austin's no parking hours), and midnight to midnight is
  // "all day".
  const clockParts = (v) => { const h = toHours(v), hr = Math.floor(h) % 12 || 12, mi = Math.round((h % 1) * 60);
    return [mi ? hr + ':' + String(mi).padStart(2, '0') : String(hr), h % 24 < 12 ? 'AM' : 'PM']; };
  const clockText = (v) => clockParts(v).join(' ');
  function hoursText(from, to) {
    const a = toHours(from), z = toHours(to);
    if (a === 0 && z === 24) return 'all day';
    const [f, fa] = clockParts(from), [t, ta] = clockParts(to);
    return fa === ta && a < z && z < 24 ? `${f} to ${t} ${ta}` : `${f} ${fa} to ${t} ${ta}`;
  }
  // segments.json may name a rule's dates instead of listing them (rule[6] = "odd", a key of the file's `dates`, as
  // Madison's 14,734 winter sides do): every rule naming a list shares that one array. A paid rule may name its rate the
  // same way (rule[7] = "MB2", a key of the file's `paid`: { rate: "€2.50" or [from, to], max: minutes, zone: words }, Barcelona),
  // which the paid card shows (index.html paidCard); a rule with a rate and no dates has 0 at rule[6].
  function expand(d) {
    const lists = d.dates || {}, paid = d.paid || {};
    for (const b of d.b) for (const side of b.d) for (const rule of side[2]) {
      if (typeof rule[6] === 'string') rule[6] = lists[rule[6]] || [];
      if (typeof rule[7] === 'string') rule[7] = paid[rule[7]] || null;
    }
    return d.b;
  }
  // bbox per block, once, so a viewport filter is a cheap compare
  function index(blocks) {
    for (const b of blocks) {
      let w = 180, s = 90, e = -180, n = -90;
      for (const [lo, la] of b.g) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < s) s = la; if (la > n) n = la; }
      b.bb = [w, s, e, n];
    }
    return blocks;
  }
  // Halfway along a block's line, where an address search drops its pin (longitude scaled to ground distance).
  function midpoint(g) {
    const kx = Math.cos((g[0][1] * Math.PI) / 180);
    const len = (i) => Math.hypot((g[i + 1][0] - g[i][0]) * kx, g[i + 1][1] - g[i][1]);
    let half = 0;
    for (let i = 0; i < g.length - 1; i++) half += len(i);
    half /= 2;
    for (let i = 0; i < g.length - 1; i++) {
      const d = len(i), t = half / d;
      if (d && t <= 1) return [g[i][0] + (g[i + 1][0] - g[i][0]) * t, g[i][1] + (g[i + 1][1] - g[i][1]) * t];
      half -= d;
    }
    return g[g.length - 1];
  }
  // A street as people type it and as the data writes it, in one form: "West 82nd Street" and "W 82nd St" → "W 82 ST", and
  // without accents, which a phone's keyboard often leaves out: "Passeig de Gràcia" and "passeig de gracia" → "PASSEIG DE GRACIA".
  const SHORT = { STREET: 'ST', AVENUE: 'AVE', AV: 'AVE', ROAD: 'RD', BOULEVARD: 'BLVD', PLACE: 'PL', DRIVE: 'DR', COURT: 'CT',
    LANE: 'LN', TERRACE: 'TER', PARKWAY: 'PKWY', HIGHWAY: 'HWY', SQUARE: 'SQ', CIRCLE: 'CIR', SAINT: 'ST', MOUNT: 'MT',
    NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', NORTHEAST: 'NE', NORTHWEST: 'NW', SOUTHEAST: 'SE', SOUTHWEST: 'SW' };
  const streetKey = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
    .replace(/[.,'’"]/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').map((w) => SHORT[w] || w.replace(/^(\d+)(ST|ND|RD|TH)$/, '$1')).join(' ');
  // Looser, for a search the key above finds nothing for: Catalan and Spanish street words and articles left out, as people
  // type them in Barcelona ("mallorca", "c/ arago", "calle de mallorca" all find Carrer de Mallorca; "d'Aragó" splits at its
  // apostrophe). Only ever a second try, in a city in Spain (findAddress, the page's search), so what matched before matches
  // the same, and every other city's search is as it was.
  const LOOSE = new Set(['CARRER', 'CALLE', 'C', 'CL', 'AVINGUDA', 'AVENIDA', 'AVDA', 'AVE', 'PASSEIG', 'PASEO', 'PG', 'PL', 'PLACA', 'PLAZA',
    'PZA', 'RAMBLA', 'RBLA', 'RONDA', 'RDA', 'TRAVESSERA', 'TRAV', 'PASSATGE', 'PTGE', 'PASAJE', 'DE', 'DEL', 'DELS', 'D', 'LA', 'LES', 'EL', 'ELS', 'L', 'I', 'Y']);
  const looseKey = (s) => streetKey(String(s || '').replace(/['’/]/g, ' ')).split(' ').filter((w) => w && !LOOSE.has(w)).join(' ');

  function makeCity(cfg) {
    const HOLIDAYS = cfg.holidays || {};
    // The City's other holidays (cfg.cityHolidays) stop only the rules flagged 16: sweeps by City crews where a
    // contractor sweeps the rest on those days (San Jose's major roads).
    const CITY_HOLIDAYS = cfg.cityHolidays || {};
    // Winter alternate side parking (cfg.winter = { from, to, start, end }): a rule flagged 4 applies only while the City
    // enforces it. Whether it does is data/<id>/winter.json, given to setWinter (the page fetches it, the alert server
    // reads it): 'waiting' (not turned on yet, the default and the answer when the file can't be read), 'on' from the
    // date `from` (the morning of the first enforced night), or 'paused'.
    const W = cfg.winter || null;
    let winter = { state: 'waiting', from: null };
    const isWinterRule = (rec) => (Number(rec && rec.flags) & 4) !== 0;
    /* Per night (city.json winter.nightly = { default, decides?, zones?, windows? }): the City decides each night, and
       winter.json lists its calls as `nights`, each named by the local date its window starts on (the morning's for a
       window from midnight or 1 AM, as Sherbrooke and Trois-Rivières count them; the evening's for Ottawa's 7 PM to 7 AM):
         { "nights": { "2026-12-09": { "state": "on" | "lifted" | "pending", "zones"?: ["A", "C"], "windows"?: ["overnight"],
           "words"?: "the City's own words", "at"?: "when it was learned", "hand"?: true } }, "state"?: "paused" }
       A night with no entry takes `default` ('on': Sherbrooke's bylaw bans every night unless lifted; 'off' otherwise). A
       pending night counts as on (the safe reading). `zones` and `windows` narrow a night to the rules of those zones (a
       block's `z`, row.zone) or windows (rule hours, city.json nightly.windows: { overnight: [19, 7] }); without them it
       applies to every rule. `paused` (by hand) applies none. */
    const N = W && W.nightly ? W.nightly : null;
    /* A declared sequence of days (city.json winter.sequence = [{ from, to }, ...]: Minneapolis's snow emergency, Day 1 9 PM to 8 AM,
       Day 2 and Day 3 8 AM to 8 PM): when the City declares, its days follow one another from the declaration's Day 1, winter.json
       `from`; day k is sequence[k - 1]'s window on the date from + k - 1 (ending the next morning when `to` is before `from`). A rule
       names its day at rule[9], after 0 for the rate and the season's days (rule[7], rule[8]; row.day), and applies on that date only. */
    const SEQ = W && Array.isArray(W.sequence) && W.sequence.length ? W.sequence : null;
    const ISO = /^\d{4}-\d{2}-\d{2}$/;
    const STATES = ['on', 'lifted', 'pending'];
    function cleanNights(v) {
      const out = {};
      if (!v || typeof v !== 'object') return out;
      const zones = N.zones || [], windows = Object.keys(N.windows || {});
      for (const [iso, e] of Object.entries(v)) {
        if (!ISO.test(iso) || !e || typeof e !== 'object' || !STATES.includes(e.state)) continue;
        const n = { state: e.state };
        const z = Array.isArray(e.zones) ? [...new Set(e.zones.map(String).filter((x) => zones.includes(x)))].sort() : [];
        const w = Array.isArray(e.windows) ? [...new Set(e.windows.map(String).filter((x) => windows.includes(x)))] : [];
        if (z.length) n.zones = z;
        if (w.length) n.windows = w;
        if (typeof e.words === 'string' && e.words.trim()) n.words = e.words.trim().slice(0, 240);
        if (typeof e.at === 'string' && Number.isFinite(Date.parse(e.at))) n.at = e.at;
        if (e.hand === true) n.hand = true;
        out[iso] = n;
      }
      return out;
    }
    function setWinter(st) {
      const o = st && typeof st === 'object' ? st : {};
      if (N) { winter = { ...o, state: o.state === 'paused' ? 'paused' : 'nightly', from: null, nights: cleanNights(o.nights) }; return winter; }
      const from = /^\d{4}-\d{2}-\d{2}$/.test(String(o.from || '')) ? String(o.from) : null;
      const state = o.state === 'paused' ? 'paused' : o.state === 'on' && from ? 'on' : 'waiting';
      winter = { ...o, state, from };
      return winter;
    }
    const winterOn = (iso) => winter.state === 'on' && iso >= winter.from;
    // The window a rule's hours are (city.json nightly.windows: Ottawa's "overnight" 7 PM to 7 AM), else null; its zones
    // (the block's letters, "AB" along a zone line), else none
    const windowName = (rec) => { if (!N || !N.windows) return null; const f = toHours(rec.fromhour), t = toHours(rec.tohour);
      for (const [k, h] of Object.entries(N.windows)) if (toHours(h[0]) === f && toHours(h[1]) === t) return k; return null; };
    const zonesOf = (rec) => String((rec && rec.zone) || '').split('').filter(Boolean);
    // The City's call for the night `iso`: its entry, or { state: 'default' } (no word: the city's default) / 'none'
    const nightOf = (iso) => (winter.nights && winter.nights[iso]) || { state: N && N.default === 'on' ? 'default' : 'none' };
    // Does a winter rule apply on the night `iso` (per night)? Its zone, or its window, must be one the night names.
    function nightApplies(rec, iso) {
      if (!N || winter.state === 'paused' || iso < W.from || iso > W.to) return false;
      const n = nightOf(iso);
      if (n.state === 'default') return true;
      if (n.state !== 'on' && n.state !== 'pending') return false;
      const z = zonesOf(rec), w = windowName(rec);
      if (n.zones && z.length && !z.some((x) => n.zones.includes(x))) return false;
      if (n.windows && w && !n.windows.includes(w)) return false;
      return true;
    }
    // Which sweeps a city holiday stops: all of them, or (holidayRule 'daytime') only those starting at 6 AM or later.
    // A rule flagged 1 runs on holidays anyway; one flagged 16 stops on the City's other holidays too. A winter rule
    // runs on the nights the City enforces it (per night: the nights that apply to its zone or window).
    // A declared sequence's rule applies on its day of the declaration only
    const seqApplies = (rec, iso) => winter.state === 'on' && !!winter.from && iso === shiftIso(winter.from, Number(rec.day) - 1);
    const suspended = (rec, iso) => {
      if (rec.season && !inSeasonDays(rec.season, iso)) return true;   // outside a season's days (Stockholm's 15 May)
      if (isWinterRule(rec)) return SEQ && rec.day ? !seqApplies(rec, iso) : N ? !nightApplies(rec, iso) : !winterOn(iso);
      if ((rec.flags & 16) && Object.prototype.hasOwnProperty.call(CITY_HOLIDAYS, iso)) return true;
      if (!Object.prototype.hasOwnProperty.call(HOLIDAYS, iso) || (rec.flags & 1)) return false;
      return !(cfg.holidayRule === 'daytime' && toHours(rec.fromhour) < 6);
    };
    const core = makeTimeCore({ tz: cfg.tz, suspended, holidayName: (iso) => HOLIDAYS[iso] || CITY_HOLIDAYS[iso] || null, crossMidnight: true });
    // The sheet's holiday card (holidayNote) names a weekday sweep that a suspended date stops, as a holiday; on a side with a
    // season's days a date out of them (16 to 31 May) is suspended too, and is no holiday: no card for it. Sides without one
    // read as before.
    const holidayNote = core.holidayNote;
    core.holidayNote = (rows, ns, after) => { const n = holidayNote(rows, ns, after);
      return n && (rows || []).some((r) => r && r.season) && !HOLIDAYS[n.iso] && !CITY_HOLIDAYS[n.iso] ? null : n; };
    /* A season the City swept past its posted dates (city.json `extended` = { until: 'YYYY-MM-DD', source }: Chicago through
       December 17, 2026, after its data ended November 20; owner pick 2026-12-14). Through `until`, in the city's time, a side
       whose sweeping reads as over, off season (core.offSeason) or with no date left (no next sweep), gets { until, day: 'Dec 17' },
       which index.html seasonFor words "Sweeping extended to Dec 17 · watch for posted signs". From the next day it is null,
       so the page's own words come back by themselves. A side whose next restriction is a no parking rule (flag 32: Chicago's
       winter ban) or that has no sweep at all keeps its words. */
    const EXT = cfg.extended && ISO.test(String(cfg.extended.until || '')) ? cfg.extended : null;
    const EXT_DAY = EXT && MONTHS[+EXT.until.slice(5, 7) - 1].slice(0, 3) + ' ' + +EXT.until.slice(8, 10);   // 'Dec 17'
    function extendedFor(rows, ns, now = new Date()) {
      if (!EXT) return null;
      const p = core.parts(new Date(now)), today = p.y + '-' + String(p.mo).padStart(2, '0') + '-' + String(p.da).padStart(2, '0');
      if (today > EXT.until || !(rows || []).some((r) => !(Number(r && r.flags) & 32))) return null;
      if (ns && !core.offSeason(rows, ns, now)) return null;
      return { until: EXT.until, day: EXT_DAY };
    }

    // A city whose city.json has `kinds` (Buenos Aires) keeps the sides the City says are free all day (no rules) and the ones
    // never allowed (seven all-day rules that run on holidays too; flag 64: no stopping either). Each becomes ONE row carrying
    // its kind, never seven always-on windows: no next time, so no countdown, alert or calendar. A paid side (flag 128 on every
    // rule: business days 8 to 20, Saturdays 8 to 13) is one row too, carrying its paid hours as `kindRules` for the card's
    // "paid until" / "free until". Other cities never have one.
    const kindOf = (rules) => !rules.length ? 'free'
      : rules.every((r) => r[5] & 128) ? 'paid'
      : rules.length === 7 && rules.every((r) => r[1] === 0 && r[2] === 24 && (r[5] & 1)) ? (rules.some((r) => r[5] & 64) ? 'nostop' : 'never') : null;

    // One block of segments.json → the DataSF row shape, one row per side and rule.
    function rowsOf(b) {
      const line = { type: 'LineString', coordinates: b.g };
      const rows = [];
      for (const [side, label, rules] of b.d) {
        const sideRows = rules.map(([dow, fromH, toH, weeks, months, flags, dates, paid, season, day]) => {
          const row = { cnn: b.c, corridor: b.s, limits: b.l, blockside: label, cnnrightleft: side,
            weekday: dow >= 0 ? DAYLBL[dow] : '', fromhour: String(fromH), tohour: String(toH), holidays: '0',
            tow: flags & 2 ? '1' : '0', flags: flags || 0, line };
          for (let i = 0; i < 5; i++) row['week' + (i + 1)] = weeks & (1 << i) ? '1' : '0';
          if (months) row.months = monthsOf(months);
          if (SEASON_DAYS.test(String(season || ''))) row.season = season;   // a season's days ("11-01/05-15")
          if (Array.isArray(dates)) row.dates = dates;
          if (paid && typeof paid === 'object') row.paid = paid;   // its rate, longest stay and zone (expand)
          if (b.o) row.parity = side === b.o ? 'odd' : 'even';   // the side's house numbers, for side-switching rules
          if (b.z) row.zone = String(b.z);   // the block's zone letters (Trois-Rivières's snow removal zones), for per night rules
          if (day) row.day = day;   // its day of a declared sequence (city.json winter.sequence: Minneapolis's snow emergency)
          return row;
        });
        const kind = cfg.kinds ? kindOf(rules) : null;
        if (!kind) { rows.push(...sideRows); continue; }
        rows.push({ cnn: b.c, corridor: b.s, limits: b.l, blockside: label, cnnrightleft: side, weekday: '', fromhour: '0',
          tohour: kind === 'free' || kind === 'paid' ? '0' : '24', holidays: '0', tow: kind === 'never' || kind === 'nostop' ? '1' : '0',
          flags: kind === 'free' ? 0 : rules[0][5], week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', kind, line,
          ...(kind === 'paid' ? { kindRules: sideRows } : {}) });
      }
      return rows;
    }
    function rowsIn(blocks, w, s, e, n) {
      const out = [];
      for (const b of blocks) { const q = b.bb; if (q[2] >= w && q[0] <= e && q[3] >= s && q[1] <= n) out.push(...rowsOf(b)); }
      return out;
    }
    // The citywide view below street zoom: each block's ends, its whole line (latlngs), its box and its rules.
    function overview(blocks) {
      return blocks.map((b) => {
        const f = b.g[0], l = b.g[b.g.length - 1];
        if (!b.bb) index([b]);
        return { a: [f[1], f[0]], z: [l[1], l[0]], g: b.g.map(([lo, la]) => [la, lo]), bb: b.bb, rules: rowsOf(b) };
      });
    }
    // House number → block and curb side: the street's blocks whose number range holds it, on the odd or even side.
    function findAddress(blocks, number, street) {
      const k = streetKey(street), n = +number;
      let hits = blocks.filter((b) => { const s = streetKey(b.s); return s === k || s.startsWith(k + ' '); });
      // none, in a city in Spain: the looser key ("Mallorca 401" in Barcelona, whose blocks say "Carrer de Mallorca")
      const lk = hits.length || cfg.region !== 'Spain' ? '' : looseKey(street);
      if (lk) hits = blocks.filter((b) => { const s = looseKey(b.s); return s === lk || s.startsWith(lk + ' '); });
      if (!hits.length || !(n > 0)) return null;
      const inRange = hits.filter((b) => b.n && n >= b.n[0] && n <= b.n[1]);
      const pool = inRange.length ? inRange : hits;
      const dist = (b) => (b.n ? Math.min(Math.abs(n - b.n[0]), Math.abs(n - b.n[1])) : 1e9);
      const block = pool.slice().sort((a, b) => dist(a) - dist(b))[0];
      const lr = block.o ? (n % 2 ? block.o : block.o === 'L' ? 'R' : 'L') : null;
      const side = lr && block.d.find((x) => x[0] === lr);
      return { block, side: side ? side[1] : '', at: midpoint(block.g) };
    }
    const streets = (blocks) => [...new Set(blocks.map((b) => b.s))].sort();

    /* Sides that switch on a cycle: from each switch, park on one side until the next switch, the other side closed. One model,
       `WK` (cycleOf), for two kinds today:
       Weekly (city.json winter.weekly = { from: 16, to: 20, alert: 15, odd: [...], even: [...] }: Duluth, all year; owner pick
       2026-12-14, "Weekly view"). The City's calendar names each Monday to Sunday week ODD or EVEN: park on the side with those
       house numbers. `odd` and `even` list the Sundays such a week begins on, at `to` (8 PM, the end of the changeover); it
       ends the next Sunday at `from` (4 PM), and both sides are legal until `to`. A side's rule ([-1, 20, 24, 0, 0, 7, "even"]
       on the odd side, its window the first evening of each closing) names the list of the weeks it is closed: from 8 PM on
       each of its Sundays to 4 PM a week later. The week's side is always the lists', never a date's parity.
       Daily (city.json winter.daily = { at: 18, alert: 17 }: Syracuse, all year; owner pick 2026-12-14, "the daily view"): a
       period begins at `at` (6 PM) on every date from winter.from to winter.to and runs to the same hour the next day, with no
       changeover (from = to = at); the date's parity names its side (from 6 PM on an odd date, park on the odd side). A side's
       rule ([-1, 18, 24, 0, 0, 7, "even"] on the odd side) names the dates its closings begin. Two in a row (the 31st and the
       1st, both odd) read as one closing (weekRuns), and a seasonal sign's side simply lists fewer dates.
       Half weeks (city.json winter.semiweekly = { at: 18, alert: 17, days: [1, 4] }: Buffalo, all year; owner pick 2026-12-14,
       "the half-week view"): sides switch Monday and Thursday at 6 PM, and which side closes from Monday differs by block (its
       tickets), so a period's `park` is its label ("mon-thu", "thu-mon") and a side's rule names the Mondays or the Thursdays
       its closings begin on ([-1, 18, 24, 0, 0, 5, "mon"]).
       Another pattern is one more kind in cycleOf: its `switches` (each switch date and the side its period allows: 'odd' or
       'even', or a label of its own where that differs by block, never null, as weekOf gates the plate and the push) and its
       `next(iso)` (the switch that ends the period begun on `iso`); its words go beside DAILY and HALF in lib/winter-ui.js and
       in lib/notify-core.js weekCtx (CLAUDE.md, beside Duluth's mode). */
    const shiftIso = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    const switchList = (odd, even) => [...(odd || []).map((iso) => ({ iso, park: 'odd' })), ...(even || []).map((iso) => ({ iso, park: 'even' }))]
      .sort((a, b) => a.iso.localeCompare(b.iso));
    function cycleOf(w) {
      if (w.weekly) return { kind: 'week', ...w.weekly, switches: switchList(w.weekly.odd, w.weekly.even), next: (iso) => shiftIso(iso, 7) };
      if (w.semiweekly) {
        // Half weeks (city.json winter.semiweekly = { at: 18, alert: 17, days: [1, 4] }: Buffalo, all year): a period from `at`
        // on each of `days` (0 Sunday) to the next of them, no changeover. Which side it allows differs by block, so a period's
        // `park` is its own label, "mon-thu" from Monday, "thu-mon" from Thursday, and each side's list says if it is closed.
        const s = w.semiweekly, days = [...s.days].sort((a, b) => a - b), DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
        const dow = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay(), label = (k) => DAY[days[k]] + '-' + DAY[days[(k + 1) % days.length]];
        const switches = [];
        for (let iso = w.from; iso <= w.to; iso = shiftIso(iso, 1)) { const k = days.indexOf(dow(iso)); if (k >= 0) switches.push({ iso, park: label(k) }); }
        const next = (iso) => { let n = shiftIso(iso, 1); while (!days.includes(dow(n))) n = shiftIso(n, 1); return n; };
        return { kind: 'half', from: s.at, to: s.at, alert: s.alert, days, switches, next };
      }
      const d = w.daily, odd = [], even = [];
      for (let iso = w.from; iso <= w.to; iso = shiftIso(iso, 1)) (+iso.slice(8, 10) % 2 ? odd : even).push(iso);
      return { kind: 'day', from: d.at, to: d.at, alert: d.alert, season: d.season || null, switches: switchList(odd, even), next: (iso) => shiftIso(iso, 1) };
    }
    const WK = W && (W.weekly || W.daily || W.semiweekly) ? cycleOf(W) : null;
    const SWITCHES = WK ? WK.switches : [];
    const wallAt = (iso, h) => { const [y, mo, da] = iso.split('-').map(Number), x = toHours(h); return core.wallToInstant(y, mo, da, Math.floor(x), Math.round((x % 1) * 60)); };
    // The closing that begins on the switch date `iso`: from `to` (Duluth's 8 PM) to `from` (4 PM) on the switch that ends it
    // (`next`: a week later; Syracuse: a day later, 6 PM to 6 PM), and its alert's moment that day (3 PM, lib/notify-core.js
    // weeklyPlan), once per date
    const closings = new Map();
    function weekClosing(iso) {
      if (!closings.has(iso)) { const next = WK.next(iso); closings.set(iso, { iso, next, alert: wallAt(iso, WK.alert), start: wallAt(iso, WK.to), end: wallAt(next, WK.from) }); }
      return closings.get(iso);
    }
    // The side to park on in the period that begins on the switch date `iso` (Duluth's Sunday, from the lists; Syracuse's date,
    // by its parity); null when no period begins then
    const PARK = new Map(SWITCHES.map((s) => [s.iso, s.park]));
    const weekOf = (iso) => PARK.get(iso) || null;
    /* The week at `now`, from the lists. { state, park, iso, start, end, change, next }:
       'week'   the week that began at `start` (8 PM on its Sunday `iso`) is under way: park on `park`, the other side is closed
                until `end` (4 PM the next Sunday); `change` = { iso, start, end } is the changeover that ends it (Sunday 4 to 8 PM);
                `next` = { iso, park, start } the week after, when the calendar lists it, else null
       'change' that changeover: both sides are legal until `change.end`, when `next` begins
       'before' before the calendar's first week (`next` is it); 'over' after its last week ended. null without the mode.
       A daily city's "week" is the day's period, 6 PM to 6 PM: no changeover, so never 'change'. */
    function weekAt(now = new Date()) {
      if (!WK) return null;
      const t = +new Date(now);
      let k = -1;
      while (k + 1 < SWITCHES.length && +weekClosing(SWITCHES[k + 1].iso).start <= t) k++;
      if (k < 0) return { state: 'before', next: SWITCHES[0] ? { ...SWITCHES[0], start: weekClosing(SWITCHES[0].iso).start } : null };
      const s = SWITCHES[k], c = weekClosing(s.iso), after = SWITCHES[k + 1] && SWITCHES[k + 1].iso === c.next ? SWITCHES[k + 1] : null;
      const change = { iso: c.next, start: c.end, end: wallAt(c.next, WK.to) };
      return { state: t < +c.end ? 'week' : t < +change.end ? 'change' : 'over', park: s.park, iso: s.iso, start: c.start, end: c.end, change,
        next: after ? { ...after, start: change.end } : null };
    }
    // A side's closings, from its rule's dates (in order, as the lists are), those that meet run on as one: Syracuse's 31st and
    // 1st, both odd, close the even side from 6 PM on the 31st to 6 PM on the 2nd ({ iso: the 31st, next: the 2nd }). A weekly
    // closing ends hours before the next can begin (the changeover), so Duluth's are its weekClosings as they are.
    function weekRuns(dates) {
      const runs = [];
      for (const iso of dates || []) {
        const c = weekClosing(iso), last = runs[runs.length - 1];
        if (last && +c.start === +last.end) runs[runs.length - 1] = { ...last, next: c.next, end: c.end };
        else runs.push(c);
      }
      return runs;
    }
    // A side under the cycle's rule: { closed: the closing under way, else null; next: the next one that hasn't begun, else
    // null }, each one of its weekRuns
    function weekSide(dates, now = new Date()) {
      const t = +new Date(now);
      let closed = null, next = null;
      for (const c of weekRuns(dates)) {
        if (+c.start <= t && t < +c.end) closed = c;
        else if (+c.start > t && (!next || +c.start < +next.start)) next = c;
      }
      return { closed, next };
    }

    // A declaration's days, from its Day 1 date `from`: [{ k, start, end }]
    const seqDays = (from) => SEQ.map((s, i) => ({ k: i + 1, ...ruleWindow({ fromhour: s.from, tohour: s.to }, shiftIso(from, i)) }));
    /* The declared sequence at `now`: { state, from, days, day, inWindow }. 'none': not declared (the switch waiting or paused);
       'declared': declared, Day 1 not begun (`day` 1); 'on': a day under way (`inWindow`) or, between two, the next one (`day`);
       'over': its last day has ended, the switch still on (the City hasn't said it's over yet, or CURB hasn't read it). null
       without the mode. */
    function seqAt(now = new Date()) {
      if (!SEQ) return null;
      if (winter.state !== 'on' || !winter.from) return { state: 'none', days: [] };
      const t = +new Date(now), days = seqDays(winter.from), cur = days.find((d) => t < +d.end);
      if (!cur) return { state: 'over', from: winter.from, days };
      return { state: t < +days[0].start ? 'declared' : 'on', from: winter.from, days, day: cur.k, inWindow: t >= +cur.start };
    }

    // The side to park on the night whose window falls on the morning date `iso`: the odd side on odd dates, the date being
    // the morning's (Madison) or, with winter.night = 'evening', the evening's before it (Milwaukee: "before midnight"). A
    // weekly city's: the week that holds the date (on a Sunday the one that begins that evening), from the lists; a daily city's,
    // the period that begins on the date (at 6 PM), by its parity.
    function winterPark(iso) {
      if (WK) { let p = null; for (const s of SWITCHES) { if (s.iso > iso) break; p = s.park; } return p; }
      const t = Date.parse(iso + 'T12:00:00Z') - (W && W.night === 'evening' ? 864e5 : 0);
      return new Date(t).getUTCDate() % 2 ? 'odd' : 'even';
    }
    // The winter rule's window on the morning date `iso` ("YYYY-MM-DD"): its start and end instants.
    function winterWindow(iso) {
      const [y, mo, da] = iso.split('-').map(Number);
      const at = (h) => core.wallToInstant(y, mo, da, Math.floor(toHours(h)), Math.round((toHours(h) % 1) * 60));
      return { start: at(W.start), end: at(W.end) };
    }
    // A rule's own window on the date `iso` it starts on, whatever the City says of that night: it ends the next morning
    // when its end is before its start (Ottawa's 7 PM to 7 AM)
    function ruleWindow(rec, iso) {
      const f = toHours(rec.fromhour), t = toHours(rec.tohour), day = Date.parse(iso + 'T12:00:00Z');
      const at = (ms, h) => { const d = new Date(ms); return core.wallToInstant(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), Math.floor(h), Math.round((h % 1) * 60)); };
      return { start: at(day, f), end: at(t <= f ? day + 864e5 : day, t) };
    }
    // The night people are in, for the winter rule: its window's date (the morning's, as the ordinance counts them) and
    // the side to park on, the odd side on odd dates. Until the window ends (7 AM) it is the night that began the
    // evening before. `enforced`: the City enforces that night. null for a city without the rule.
    function winterNight(now = new Date()) {
      if (!W) return null;
      const t = new Date(now), p = core.parts(t);
      const d = new Date(Date.UTC(p.y, p.mo - 1, p.da) + (p.h + p.mi / 60 >= toHours(W.end) ? 864e5 : 0));
      const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, da = d.getUTCDate();
      const iso = y + '-' + String(mo).padStart(2, '0') + '-' + String(da).padStart(2, '0');
      const { start, end } = winterWindow(iso), inSeason = iso >= W.from && iso <= W.to;
      return { iso, y, mo, da, park: winterPark(iso), start, end, inWindow: +t >= +start && +t < +end,
        inSeason, enforced: inSeason && winterOn(iso) };
    }
    // A side's side-switching rules (Milwaukee's through highways have two: the winter ban and the standard rule the rest of
    // the year): which side it is (its house numbers, else as its first list's dates say), whether it is closed the night of
    // the morning `iso`, and whether that closing is the ban on both sides (flag 8). null without one.
    function winterSide(rows) {
      const rules = (rows || []).filter((r) => isWinterRule(r) && Array.isArray(r.dates) && r.dates.length);
      if (!rules.length) return null;
      // a ban on both sides says nothing about which side this is: without house numbers it has no parity
      const r0 = rules[0], parity = r0.parity || (r0.flags & 8 ? null : winterPark(r0.dates[0]) === 'odd' ? 'even' : 'odd');
      return { rule: r0, rules, parity,
        closed: (iso) => rules.some((r) => r.dates.includes(iso)),
        both: (iso) => rules.some((r) => (r.flags & 8) && r.dates.includes(iso)) };
    }

    let blocksP = null, lists = {};
    // A phone's connection can drop for a moment mid-load (Safari says "Load failed", Chrome "Failed to fetch"), like
    // index.html's fetchRetry: a network failure or a 5xx gets one more try after a short pause (Dec 2026: 5 of 5
    // data-load reports on Santa Monica's page were a failed fetch of its blocks, which the city pages never retried).
    const fetchRetry = (u, pause = 1200) => fetch(u).then(
      (r) => (r.status < 500 ? r : new Promise((ok) => setTimeout(ok, pause)).then(() => fetch(u))),
      () => new Promise((ok) => setTimeout(ok, pause)).then(() => fetch(u)));
    const getJSON = (u) => fetchRetry(u).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    const fileState = () => fetch('/data/' + cfg.id + '/winter.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    // A per night city's state: the City's latest calls (api/winter.js: the 15 minute refresh's, over the file's), else
    // the file alone (deployed with the page) when that can't be read
    const nightlyState = () => fetch('/api/winter?city=' + encodeURIComponent(cfg.id), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null)).then((j) => (j && j.nights ? j : fileState())).catch(fileState);
    return {
      id: cfg.id, cfg, CENTER: cfg.center, ZOOM: cfg.zoom, BOUNDS: cfg.bounds,
      // The blocks, and with them whether the City enforces the winter rule (revalidated on every load, so a switch
      // shows on the next visit): nothing is drawn before both are known.
      load() {
        if (blocksP) return blocksP;
        const status = W ? (N ? nightlyState() : fileState()) : null;
        return (blocksP = Promise.all([getJSON('/data/' + cfg.id + '/segments.json'), status])
          .then(([d, w]) => { if (W) setWinter(w); lists = d.dates || {}; return index(expand(d)); })
          .catch((e) => { blocksP = null; throw e; }));
      },
      // A per night city's state read again (lib/winter-ui.js, every few minutes: the City decides in the afternoon), kept
      // as it was when nothing can be read. Resolves true when it changed.
      reloadWinter() {
        if (!N) return Promise.resolve(false);
        const was = JSON.stringify(winter);
        return nightlyState().then((w) => { if (w) setWinter(w); return JSON.stringify(winter) !== was; }).catch(() => false);
      },
      rowsOf, rowsIn, overview, findAddress, midpoint, streets, streetKey, looseKey, seasonText, suspended, core, HOLIDAYS, expand, extendedFor,
      winter: W, isWinterRule, setWinter, getWinter: () => winter, winterWindow, winterNight, winterSide, winterPark,
      nightly: N, nightOf, nightApplies, windowName, zonesOf, ruleWindow,
      weekly: WK, weekAt, weekSide, weekClosing, weekRuns, weekOf,
      sequence: SEQ, seqAt, seqDays,
      getLists: () => lists,
    };
  }

  // On the city's page, San Francisco's names answer in the city's time (lib/city-boston.js does this for Boston).
  function useCity(place) {
    const c = place.core;
    Object.assign(root, { sfParts: c.parts, sfWallToInstant: c.wallToInstant, sfTodayParts: c.todayParts,
      todaySF: c.today, sfDaysUntil: c.daysUntil, sweepCountdown: c.countdown, sweepWords: c.sweepWords,
      nextSweep: c.nextSweep, sweepsOnDay: c.onDay, holidaySkip: c.holidaySkip, holidayNote: c.holidayNote, offSeason: c.offSeason,
      mornAllowed: c.mornAllowed, alertAnchors: c.alertAnchors, sweepSuspended: place.suspended });
  }

  Object.assign(root, { makeCity, useCity, clockText, hoursText });
  // A city's page names its city (window.CURB_CITY, scripts/cities/city-page.mjs) before this loads.
  if (typeof document !== 'undefined' && root.CURB_CITY && root.CITY_CONFIGS && root.CITY_CONFIGS[root.CURB_CITY]) {
    root.PLACE = makeCity(root.CITY_CONFIGS[root.CURB_CITY]);
    useCity(root.PLACE);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
