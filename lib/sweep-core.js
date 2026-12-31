/* CURB sweep/time core — the launch-critical correctness layer, extracted so it can be
   unit-tested under frozen clocks and arbitrary device timezones (see lib/sweep-core.test.mjs).

   Dual-loaded with NO build step:
   - Browser: a classic <script src> before the main inline script; everything is attached to
     globalThis, so the app keeps calling nextSweep()/DAYLBL/etc. as bare globals.
   - Node/Vitest: imported for its side effects (`import './sweep-core.js'`), then read off
     globalThis. The file is export-free on purpose — an `export` keyword would make it an
     illegal classic script in the browser.

   Hard rule (unchanged from the inline version): instants come from sfWallToInstant (two-pass
   offset correction — handles both 2026 DST edges from any device TZ), calendar iteration uses
   UTC date arithmetic (timezone-free), and display strings come from the wall fields carried on
   the ns object — NEVER Date.getHours()/getDay() on a sweep instant.

   Multi-city (docs/multi-city/): the logic lives in makeTimeCore({ tz, suspended, holidayName }),
   one instance per city. San Francisco's instance is built at the bottom and attached under the
   same global names as always (sfParts, nextSweep, alertAnchors, …), so SF callers are unchanged. */
(function (root) {
  'use strict';

  const DAYIDX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  const DAYLBL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  /* DataSF's weekday 'Holiday' rows (824 in 2026, one per curb side on ~590 blocks, posted as
     "HOLIDAYS 4 TO 6AM") are their own schedule: they sweep on the city's minor holidays only, at their
     own hours, whatever the side does on that weekday. normDay gives them this value, never a weekday,
     so DAYLBL[...] is undefined for them; the map's day filter counts one through onDay (sweepsOnDay). */
  const HOLIDAY_DOW = 7;

  function normDay(s) {
    if (!s) return null;
    const k = String(s).trim().toLowerCase().slice(0, 3);
    if (k === 'hol') return HOLIDAY_DOW;
    return (k in DAYIDX) ? DAYIDX[k] : null;
  }
  const isHolidayRow = (rec) => !!rec && normDay(rec.weekday) === HOLIDAY_DOW;
  /* A window end as hours: whole hours as DataSF writes them ("8", 8), or a time with minutes ("9:30") from the
     other cities' data (docs/multi-city/city-build.md) → 9.5. NaN when unreadable. Whole hours read exactly as
     parseInt always did, so San Francisco's rows are unchanged. */
  function toHours(v) {
    if (typeof v === 'number') return v;
    const s = String(v == null ? '' : v).trim(), m = /^(\d{1,2}):(\d{2})$/.exec(s);
    return m ? +m[1] + +m[2] / 60 : parseInt(s, 10);
  }
  const minutesOf = (h) => Math.round((h - Math.floor(h)) * 60);
  const withMinutes = (hh, h) => hh + (minutesOf(h) ? ':' + String(minutesOf(h)).padStart(2, '0') : '');
  function fmtHour(h) {
    h = toHours(h);
    if (isNaN(h)) return '';
    // % 24: a window that ends at midnight is stored as hour 24 (Montréal "19-24") and is 12AM, not 12PM (2026-11-11)
    const hr = Math.floor(h) % 24, ap = hr >= 12 ? 'PM' : 'AM';
    let hh = hr % 12;
    if (hh === 0) hh = 12;
    return withMinutes(hh, h) + ap;
  }

  /* Night wording (owner decision 2026-10-05). A sweep that STARTS after midnight and before 6 AM is named
     by the night people think in, not by its calendar date: "TUE 12AM-2AM" seen on Monday evening read as
     "Tue 10/6, 12AM to 2AM" and people took it for Tuesday NIGHT and got ticketed. It now reads
       Mon night 10/5 → Tue 12 to 2 AM · tonight
     Why 6 and not the push rule's 7 (NIGHT_SWEEP_BEFORE_H): that one decides when a push may land (a
     30-min lead for a 6 AM sweep would ping at 5:30), this one decides what people call the hour. 6 AM is
     morning (it is also mornAllowed's earliest push hour), nobody reads "Mon 6AM" as Monday night, and
     "Sun night → Mon 6 to 8 AM" would call ~4,300 morning sweep rows night ones. Both rules agree on
     12 AM to 5 AM; a 6 AM sweep gets the 9 PM "move it tonight" push and reads "Mon 10/5, 6AM to 8AM" here,
     which says the same thing. */
  const NIGHT_WORDS_BEFORE_H = 6;
  const h12 = (h) => withMinutes((Math.floor(h) % 12) || 12, h);

  /* The reader-facing day + window of ONE sweep occurrence on the city wall date y-mo-da, hours fromH to
     toH. Pure and timezone free (UTC date arithmetic only), shared by the page, /b/ pages and tests:
       night   true when worded by the night before (start 12 AM to before 6 AM)
       day     'Tue 10/6'              | 'Mon night 10/5'                    the date alone (side rows, toasts)
       head    'Tue 9AM'               | 'Mon night'                         the sheet's big verdict line
       win     '9AM to 11AM'           | 'Tue 12 to 2 AM'                    a night window names the sign's day
       when    'Tue 10/6, 9AM to 11AM' | 'Mon night 10/5 → Tue 12 to 2 AM'
       nightOf null                    | { dow, y, mo, da } of that night
     The sign badges keep the sign's own wording (TUE 12 TO 2AM); only these sentences change. */
  function sweepDayWords(y, mo, da, fromH, toH) {
    fromH = toHours(fromH); toH = toHours(toH);
    const dow = new Date(Date.UTC(y, mo - 1, da)).getUTCDay();
    const date = DAYLBL[dow] + ' ' + mo + '/' + da;
    if (!(fromH >= 0 && fromH < NIGHT_WORDS_BEFORE_H)) {
      const win = fmtHour(fromH) + ' to ' + fmtHour(toH);
      return { night: false, day: date, head: DAYLBL[dow] + ' ' + fmtHour(fromH), win, when: date + ', ' + win, nightOf: null };
    }
    const p = new Date(Date.UTC(y, mo - 1, da) - 864e5);
    const nightOf = { dow: p.getUTCDay(), y: p.getUTCFullYear(), mo: p.getUTCMonth() + 1, da: p.getUTCDate() };
    const day = DAYLBL[nightOf.dow] + ' night ' + nightOf.mo + '/' + nightOf.da;
    // both ends AM: say AM once ("12 to 2 AM", the owner's format); otherwise the usual fmtHour pair
    const win = DAYLBL[dow] + ' ' + (toH < 12 ? h12(fromH) + ' to ' + h12(toH) + ' AM' : fmtHour(fromH) + ' to ' + fmtHour(toH));
    return { night: true, day, head: DAYLBL[nightOf.dow] + ' night', win, when: day + ' → ' + win, nightOf };
  }

  const SCAN_DAYS = 150;          // covers the 119-day max week5 gap
  const SCAN_DAYS_SEASONAL = 400; // a rule with `months` can be off all winter (Boston: Dec to Mar)
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /* Off season (offSeason below). Listed dates at most LONG_PAUSE_DAYS apart are one season: the longest pause inside a
     season in the data is Chicago's 111 days (sections swept in April, then August), the shortest winter between two
     seasons about 130 (November 20 to April 1). A sweep under OFF_SEASON_MIN_DAYS away keeps its countdown, and a break
     shorter than OFF_SEASON_MIN_MONTHS months in a row is not a season (San Diego's curbs swept every other month). */
  const LONG_PAUSE_DAYS = 120;
  const OFF_SEASON_MIN_DAYS = 7;
  const OFF_SEASON_MIN_MONTHS = 2;
  // A rule flagged 32 is a no parking rule, not a sweep (Toronto's North York ban, Chicago's winter overnight ban): it never
  // makes a sweeping season, and a side whose next restriction is one is never "off season".
  const NO_PARKING_FLAG = 32;
  const NIGHT_SWEEP_BEFORE_H = 7;
  const MORN_OFFSET_MS = 2 * 36e5;

  /* The time + sweep core for ONE city.
     - tz:              IANA time zone of the city's posted signs.
     - suspended:       (rec, iso) → true when a weekday rule does not apply on the city date `iso` (holidays).
     - holidayName:     (iso) → the holiday's display name, if any.
     - holidaySchedule: (iso) → true on the dates a posted holiday schedule (a weekday 'Holiday' rule) sweeps.
                        Absent = never, so a city without such a table can't sweep a Holiday rule.
     A rule (`rec`) is today's row shape: weekday, week1..week5, fromhour, tohour, plus optional
     `months` ([4,5,…,11] = in season April to November; absent = all year). A weekday 'Holiday' rule
     ignores its week flags (DataSF sets all five): it runs on every holidaySchedule date.
     Other cities (docs/multi-city/city-build.md) can also have:
     - `dates`: ['2026-10-19', …] instead of a weekday pattern, for cities that publish dates;
     - hours with minutes ("9:30"), read by toHours;
     - crossMidnight: true (a core option) for windows whose end hour is before their start (10 PM to 6 AM end the
       next morning). San Francisco leaves it off, so its rows keep their old windows. */
  function makeTimeCore({ tz, suspended = () => false, holidayName = () => null, holidaySchedule = () => false, crossMidnight = false }) {
    const dtf = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    function parts(d) {
      const o = {};
      for (const p of dtf.formatToParts(d)) o[p.type] = p.value;
      return { y: +o.year, mo: +o.month, da: +o.day, h: (+o.hour) % 24, mi: +o.minute };
    }
    function wallToInstant(y, mo, da, h, mi = 0) {
      let t = Date.UTC(y, mo - 1, da, h, mi);
      for (let i = 0; i < 2; i++) {
        const p = parts(new Date(t));
        t += Date.UTC(y, mo - 1, da, h, mi) - Date.UTC(p.y, p.mo - 1, p.da, p.h, p.mi);
      }
      // spring-forward: a nonexistent wall hour (2am on the change night) resolves FORWARD, read on the clock as it was
      // before the change (2:30 → 3:30). West of UTC the loop stops just before the change and this is one hour more, as it
      // always was; east of it (Europe) the loop already stops after the change, where an hour more read 2:30 as 4:30.
      const fp = parts(new Date(t));
      if (fp.h !== h % 24) {
        const q = t - 3 * 36e5, b = parts(new Date(q));   // three hours earlier: before the change, on either side of UTC
        t = Date.UTC(y, mo - 1, da, h, mi) - (Date.UTC(b.y, b.mo - 1, b.da, b.h, b.mi) - q);
      }
      return new Date(t);
    }
    function todayParts() { return parts(new Date()); }
    function today() { const p = todayParts(); return new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay(); }
    /* City calendar days from the city date of `now` to the city date y-mo-da: 0 = today, 1 = tomorrow.
       Counted on calendar dates (UTC date arithmetic), never hours/24: a sweep 30 hours away on
       Sunday evening is Tuesday, not "tomorrow", and 23/25-hour DST days can't shift the count. */
    function daysUntil(y, mo, da, now = new Date()) {
      const t = parts(new Date(now));
      return Math.round((Date.UTC(y, mo - 1, da) - Date.UTC(t.y, t.mo - 1, t.da)) / 864e5);
    }
    /* The countdown words for a nextSweep() result: hours while under a day away (always true),
       then city calendar days ("tomorrow" only for the next city date). */
    function countdown(ns, now = new Date()) {
      const hrs = (ns.start - now) / 36e5, days = daysUntil(ns.y, ns.mo, ns.da, now);
      if (hrs < 1) return 'in <1 hr';
      if (hrs < 24) return 'in ' + Math.round(hrs) + ' hr';
      return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : 'in ' + days + ' days';
    }
    /* sweepDayWords plus its countdown `rel`, for a nextSweep() result that has not started yet (callers
       say "Sweeping now" themselves). A night sweep counts to its NIGHT: "tonight", "tomorrow night", then
       "in N days" (Thu night seen on a Monday is in 3 days). Once that night's midnight has passed it counts
       hours ("in 2 hr"), as the push switches to its morning copy after SF midnight. Nights are counted from
       the night people are IN, and until 6 AM (NIGHT_WORDS_BEFORE_H, the same line the words use) that is the
       previous date's: at Mon 12:30 AM "tonight" is Sunday night, so a Tue 2 AM sweep (Monday night) is
       "tomorrow night" and 6 AM makes it "tonight". A day sweep's `rel` is countdown() unchanged. */
    function sweepWords(ns, now = new Date()) {
      const w = sweepDayWords(ns.y, ns.mo, ns.da, ns.fromH, ns.toH);
      if (!w.night) return { ...w, rel: countdown(ns, now) };
      const d = daysUntil(w.nightOf.y, w.nightOf.mo, w.nightOf.da, now);
      if (d < 0) return { ...w, rel: countdown(ns, now) };
      const n = d + (parts(new Date(now)).h < NIGHT_WORDS_BEFORE_H ? 1 : 0);
      return { ...w, rel: n === 0 ? 'tonight' : n === 1 ? 'tomorrow night' : 'in ' + n + ' days' };
    }
    const seasonOf = (rec) => (Array.isArray(rec.months) && rec.months.length ? rec.months.map(Number) : null);
    const isoOf = (y, mo, da) => y + '-' + String(mo).padStart(2, '0') + '-' + String(da).padStart(2, '0');
    // One occurrence of a rule's window on the city date y-mo-da (fromH must parse; toH defaults to fromH + 1).
    function windowOn(rec, y, mo, da) {
      const fromH = toHours(rec.fromhour); if (isNaN(fromH)) return null;
      let toH = toHours(rec.tohour); if (isNaN(toH)) toH = fromH + 1;
      const start = wallToInstant(y, mo, da, Math.floor(fromH), minutesOf(fromH));
      const next = crossMidnight && toH < fromH ? new Date(Date.UTC(y, mo - 1, da + 1)) : null;   // ends the next morning
      let end = next ? wallToInstant(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), Math.floor(toH), minutesOf(toH))
        : wallToInstant(y, mo, da, Math.floor(toH), minutesOf(toH));
      if (+end <= +start) end = new Date(+start + 36e5);    // DST spring-forward can collapse 2-3am windows
      return { start, end, fromH, toH };
    }
    // A rule on listed dates: the first listed date, not suspended, whose window ends after `after` (default now).
    function nextListed(rec, after) {
      if (isNaN(toHours(rec.fromhour))) return null;
      const now = after == null ? new Date() : new Date(after);
      // Cheap string tests first (ISO dates sort as strings): a date two days back can't have a window still open
      // (a window ends at most the next morning), and a date after the best found can't start sooner. The window
      // math (time zone conversions) then runs on a date or two, not on a season's list (Chicago: 765k dates).
      const floor = new Date(+now - 2 * 864e5).toISOString().slice(0, 10);
      let best = null, bestIso = '';
      for (const iso of rec.dates) {
        if (typeof iso !== 'string' || iso < floor || (best && iso >= bestIso)) continue;
        const [y, mo, da] = iso.split('-').map(Number);
        if (!y || !mo || !da || suspended(rec, iso)) continue;
        const w = windowOn(rec, y, mo, da);
        if (!w || now >= w.end) continue;
        if (!best || +w.start < +best.start) { best = { ...w, dow: new Date(Date.UTC(y, mo - 1, da)).getUTCDay(), y, mo, da }; bestIso = iso; }
      }
      return best;
    }
    // Does the rule sweep on the city date d (UTC midnight of y-mo-da)? A weekday rule: its weekday, its
    // week-of-month flag, its season, and not suspended that date. A Holiday rule: a holidaySchedule date
    // in its season, whatever the weekday.
    function sweepsOn(rec, dow, weeks, months, d) {
      const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, da = d.getUTCDate();
      if (months && !months.includes(mo)) return false;     // out of season
      if (dow === HOLIDAY_DOW) return !!holidaySchedule(isoOf(y, mo, da));
      if (d.getUTCDay() !== dow) return false;
      const occ = Math.ceil(da / 7);
      return occ >= 1 && occ <= 5 && weeks[occ - 1] && !suspended(rec, isoOf(y, mo, da));
    }

    // `after` (optional instant): the first sweep that ends after it instead of after now. The sheet passes
    // the end of the window being swept right now, so a driver who re-parks behind the sweeper can still
    // arm an alert or a calendar event, for the sweep after this one. A Holiday rule's occurrence carries
    // `holiday: true` (its `dow` is the real weekday of that date, so the night wording works unchanged).
    function nextSweep(rec, after) {
      if (Array.isArray(rec.dates)) return nextListed(rec, after);
      const dow = normDay(rec.weekday); if (dow === null) return null;
      const weeks = [rec.week1, rec.week2, rec.week3, rec.week4, rec.week5].map(v => String(v) === '1');
      if (isNaN(toHours(rec.fromhour))) return null;
      const months = seasonOf(rec);
      const now = after == null ? new Date() : new Date(after), t0 = todayParts();
      const base = Date.UTC(t0.y, t0.mo - 1, t0.da);          // today as a city calendar day
      // yesterday first when the window ends the next morning: at 12:40 AM, Thursday's 7 AM to 1 AM is still on
      const first = crossMidnight && toHours(rec.tohour) < toHours(rec.fromhour) ? -1 : 0;
      for (let i = first; i < (months ? SCAN_DAYS_SEASONAL : SCAN_DAYS); i++) {
        const d = new Date(base + i * 864e5);
        if (!sweepsOn(rec, dow, weeks, months, d)) continue;  // other weekday, week, season, or a holiday
        const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, da = d.getUTCDate();
        const w = windowOn(rec, y, mo, da);
        if (now >= w.end) continue;                           // over already (only yesterday's or today's can be, unless `after`)
        return { ...w, dow: d.getUTCDay(), y, mo, da, ...(dow === HOLIDAY_DOW ? { holiday: true } : {}) };
      }
      return null;
    }

    /* The map's day filter (index.html dayFilter, a visibility lens): does this rule count for the weekday chip
       `dow` (0 to 6)? A weekday rule when it is that weekday. A Holiday rule (normDay 7, never a weekday) when its
       next occurrence falls on that weekday within the coming week: the MON chip the week of Indigenous Peoples
       Day shows the blocks swept by their holiday schedule that Monday, and any other week it doesn't. */
    function onDay(rec, dow) {
      const d = Array.isArray(rec.dates) ? HOLIDAY_DOW : normDay(rec.weekday);   // listed dates count like a Holiday rule
      if (d !== HOLIDAY_DOW) return d !== null && d === dow;
      const n = nextSweep(rec);
      return !!n && n.dow === dow && +n.start - Date.now() < 7 * 864e5;
    }

    // The side's Holiday-rule sweeps on the city date y-mo-da: `live` = the earliest that has not ended by `now`
    // (null when none), `done` = one has ended already (that morning's holiday sweep is over). Both empty without
    // a Holiday rule or on a date that is not a holiday-schedule one.
    function holidayOn(rows, y, mo, da, now) {
      let live = null, done = false;
      if (!Array.isArray(rows) || !holidaySchedule(isoOf(y, mo, da))) return { live, done };
      for (const r of rows) {
        if (!isHolidayRow(r)) continue;
        const months = seasonOf(r);
        if (months && !months.includes(mo)) continue;
        const w = windowOn(r, y, mo, da);
        if (!w) continue;
        if (now >= w.end) { done = true; continue; }
        if (!live || +w.start < +live.start) live = { ...w, dow: new Date(Date.UTC(y, mo - 1, da)).getUTCDay(), y, mo, da, holiday: true };
      }
      return { live, done };
    }

    /* Heads-up helper: if this weekday rule's NEXT scheduled sweep falls on a suspended holiday (so nextSweep
       rolled past it), return { iso, y, mo, da, name, start, fromH, toH, schedule }; else null.
       `schedule` = the side's posted holiday schedule that date (pass the side's rows) while it has not ended,
       else null; `scheduleDone: true` when it swept that date and is over (it is today: the page says regular
       sweeps are off without the finished window). Only a null schedule without scheduleDone lets the UI say
       "no sweep, city holiday". A Holiday rule is never skipped: null. */
    function holidaySkip(rec, after, rows) {
      const dow = normDay(rec.weekday); if (dow === null || dow === HOLIDAY_DOW) return null;
      const weeks = [rec.week1, rec.week2, rec.week3, rec.week4, rec.week5].map(v => String(v) === '1');
      const months = seasonOf(rec);
      const now = after == null ? new Date() : new Date(after), t0 = todayParts(), base = Date.UTC(t0.y, t0.mo - 1, t0.da);
      for (let i = 0; i < (months ? SCAN_DAYS_SEASONAL : SCAN_DAYS); i++) {
        const d = new Date(base + i * 864e5);
        if (d.getUTCDay() !== dow) continue;
        const occ = Math.ceil(d.getUTCDate() / 7);
        if (occ < 1 || occ > 5 || !weeks[occ - 1]) continue;
        const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, da = d.getUTCDate();
        if (months && !months.includes(mo)) continue;
        const iso = isoOf(y, mo, da);
        const w = windowOn(rec, y, mo, da);
        if (w && now >= w.end) continue;                     // today's window already over: not the next sweep
        if (!suspended(rec, iso)) return null;
        const on = holidayOn(rows, y, mo, da, now);
        return { iso, y, mo, da, name: holidayName(iso) || 'a holiday', start: w ? w.start : new Date(Date.UTC(y, mo - 1, da)),
          fromH: w ? w.fromH : null, toH: w ? w.toH : null, schedule: on.live, ...(on.done && !on.live ? { scheduleDone: true } : {}) };
      }
      return null;
    }

    // The months a rule sweeps in, as a test of a month number k = year * 12 + month - 1: its `months` season, or, on listed
    // dates, every month from a date to the next one when they are at most LONG_PAUSE_DAYS apart. null for a rule that
    // sweeps all year.
    function sweepMonths(rec) {
      if (Array.isArray(rec.dates)) {
        const ds = rec.dates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort(), spans = [];
        const key = (iso) => +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1;
        ds.forEach((iso, i) => {
          if (i && Date.parse(iso) - Date.parse(ds[i - 1]) <= LONG_PAUSE_DAYS * 864e5) spans[spans.length - 1][1] = key(iso);
          else spans.push([key(iso), key(iso)]);
        });
        return (k) => spans.some(([a, b]) => k >= a && k <= b);
      }
      const m = seasonOf(rec);
      return m ? (k) => m.includes((k % 12) + 1) : null;
    }
    /* Off season (owner, 2026-11-30, after Everett's sheet said "PARK UNTIL MON 8AM · in 126 days" on November 30, the
       last day of its season, for a sweep on Mon Apr 5: "say the season"). A side whose next sweep `ns` (the earliest across
       its rules `rows`) comes after a month none of those rules sweep in, counting from this month, reads by its season:
       "No sweeping until April · next Mon 4/5". A side with a rule that sweeps all year never does (San Francisco, and
       every city without seasons). The break must last OFF_SEASON_MIN_MONTHS months in a row, the months before this one
       included (March, at the end of a winter): a curb swept every other month keeps its countdown (owner, 2026-12-01,
       San Diego). No parking rules (flag 32) are not sweeps: they never fill a break, and when one comes first the side
       is not off season (Chicago's winter ban sides from April). Returns { y, mo, month: 'April', next: 'Mon 4/5' },
       `next` in the night wording ('Wed night 3/31' for a 4 AM sweep on April 1), or null. */
    function offSeason(rows, ns, now = new Date()) {
      if (!ns || !Array.isArray(rows) || !rows.length || daysUntil(ns.y, ns.mo, ns.da, now) < OFF_SEASON_MIN_DAYS) return null;
      const sweeps = rows.filter((r) => !(Number(r && r.flags) & NO_PARKING_FLAG));
      if (!sweeps.length) return null;
      if (sweeps.length < rows.length) {   // ns may be a no parking night: only the side's next sweep can have a season
        let first = null;
        for (const r of sweeps) { const n = nextSweep(r, now); if (n && (!first || +n.start < +first.start)) first = n; }
        if (!first || +first.start !== +ns.start) return null;
      }
      const runs = [];
      for (const r of sweeps) { const f = sweepMonths(r); if (!f) return null; runs.push(f); }
      const swept = (k) => runs.some((f) => f(k));
      const t = parts(new Date(now)), end = ns.y * 12 + ns.mo - 1;
      for (let k = t.y * 12 + t.mo - 1; k < end; k++) {
        if (swept(k)) continue;
        let n = 1;   // the months in a row with no sweeping around k: back from it, then on to the sweep's month
        for (let j = k - 1; n < OFF_SEASON_MIN_MONTHS && !swept(j); j--) n++;
        for (let j = k + 1; n < OFF_SEASON_MIN_MONTHS && j < end && !swept(j); j++) n++;
        if (n >= OFF_SEASON_MIN_MONTHS) return { y: ns.y, mo: ns.mo, month: MONTH_NAMES[ns.mo - 1], next: sweepDayWords(ns.y, ns.mo, ns.da, ns.fromH, ns.toH).day };
      }
      return null;
    }

    /* The city-holiday note for ONE curb side: `rows` = all its rules (weekday and Holiday), `ns` = its next
       sweep (the earliest nextSweep across them, or null). Returns { iso, y, mo, da, name, schedule } or null:
       - ns is a holiday-schedule occurrence: that date, schedule = ns ("Holiday schedule").
       - else the earliest weekday sweep a holiday cancels BEFORE ns (any of the side's rules, not only the one
         behind ns), with schedule = the side's holiday schedule that date, or null ("No street sweeping": a
         side without a Holiday rule, or New Year's Day / Thanksgiving / Christmas, when nothing sweeps), or null
         with scheduleDone (the holiday sweep already ran today: regular sweeps are off, nothing is left). */
    function holidayNote(rows, ns, after) {
      if (ns && ns.holiday) return { iso: isoOf(ns.y, ns.mo, ns.da), y: ns.y, mo: ns.mo, da: ns.da, name: holidayName(isoOf(ns.y, ns.mo, ns.da)) || 'a holiday', schedule: ns };
      let best = null;
      for (const r of rows || []) {
        const s = holidaySkip(r, after, rows);
        if (s && (!ns || +s.start < +ns.start) && (!best || +s.start < +best.start)) best = s;
      }
      return best;
    }

    /* Push-alert anchors for ONE sweep occurrence — the single rule shared by the page (index.html
       openSheet), the cron re-arm (api/_schedule.js) and the send-time guard (lib/notify-core.js), so
       the first arm, every re-arm and every send agree. Instants in, instants out (DST-safe). All hours
       are the city's wall time:
       - night:   the sweep starts before 07:00. Those get ONE "move it tonight" push from 21:00 the
                  evening before instead of eve/morn/lead (a 30-min lead would land 11:30pm-6:30am).
       - eve:     20:00 on the calendar day before the sweep (the calm night-before push).
       - tonight: 21:00 on that same evening.
       - morn:    start−2h, ONLY when that lands 06:00-21:59 on the sweep's own city day — never a 4am
                  ping, never "sweep today" at 10pm the evening before; null otherwise. */
    function mornAllowed(morn, start) {
      const m = parts(new Date(morn)), s = parts(new Date(start));
      return m.h >= 6 && m.h < 22 && m.y === s.y && m.mo === s.mo && m.da === s.da;
    }
    function alertAnchors(start) {
      const s = parts(new Date(start));
      const prev = new Date(Date.UTC(s.y, s.mo - 1, s.da) - 864e5);
      const py = prev.getUTCFullYear(), pm = prev.getUTCMonth() + 1, pd = prev.getUTCDate();
      const morn = new Date(+start - MORN_OFFSET_MS);
      return {
        night: s.h < NIGHT_SWEEP_BEFORE_H,
        eve: wallToInstant(py, pm, pd, 20),
        tonight: wallToInstant(py, pm, pd, 21),
        morn: mornAllowed(morn, start) ? morn : null,
      };
    }

    return { tz, parts, wallToInstant, todayParts, today, daysUntil, countdown, sweepWords, suspended, nextSweep, onDay, holidaySkip, holidayNote, offSeason, mornAllowed, alertAnchors };
  }

  /* Sweeping suspensions (SFMTA holiday enforcement schedule,
     sfmta.com/getting-around/drive-park/holiday-enforcement-schedule; 2026 re-checked 2026-10-05 against
     the live page and its Wayback copies of 2026-06-08 and 2026-06-25).
     Which rows sweep on these dates is the street-cleaning ticket record's answer, not SFMTA's page
     (see sweepSuspended below): weekday rows stop on every listed date, and a side's posted holiday
     schedule (DataSF weekday 'Holiday') sweeps on every listed date except HOL_NIGHT.
     2027-2028 are DERIVED (SFMTA had only posted through 2027-01-01 as of 2026-10-05) by the rule that
     reproduces every table SFMTA posted that we have a copy of (2021, 2022, 2023, 2026):
     - MLK = 3rd Mon Jan, Presidents' = 3rd Mon Feb, Memorial = last Mon May, Labor = 1st Mon Sep,
       Indigenous Peoples = 2nd Mon Oct, Thanksgiving = 4th Thu Nov + the day after.
     - New Year's Day and Christmas: their own date even on a weekend, holiday schedules stopped too. On a
       Sunday the Monday after is also listed, daytime only (2022-12-26, 2023-01-02). On a Saturday
       nothing else is (no Fri 2021-12-24 or 2021-12-31), so no Fri 2027-12-24 or 2027-12-31.
     - Juneteenth and Independence Day on a weekend: only the observed weekday (Sat → Fri before,
       Sun → Mon after: 2026-07-03 without 07-04, 2021-07-05, 2022-06-20).
     - Veterans Day on a Saturday: the Friday AND the date (2023-11-10 and 11-11), so 2028-11-10/11.
       It is the one weekend case where SFMTA's tables disagree in spirit (2023 vs 2026), so re-check
       2028-11-11 first.
     HOL_NIGHT = New Year's Day, Thanksgiving and Christmas on their own dates. lib/sweep-core.test.mjs
     re-derives all of this from SFMTA's posted lists and fails ~150 days before the table runs out
     (nextSweep's scan horizon). Re-check against sfmta.com when SFMTA posts 2027.
     TABLE COVERS THROUGH 2029-01-01. */
  const HOL_DAY = new Set(['2026-01-01', '2026-01-19', '2026-02-16', '2026-05-25', '2026-06-19', '2026-07-03',
    '2026-09-07', '2026-10-12', '2026-11-11', '2026-11-26', '2026-11-27', '2026-12-25', '2027-01-01',
    '2027-01-18', '2027-02-15', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06',
    '2027-10-11', '2027-11-11', '2027-11-25', '2027-11-26', '2027-12-25', '2028-01-01',
    '2028-01-17', '2028-02-21', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-10-09', '2028-11-10',
    '2028-11-11', '2028-11-23', '2028-11-24', '2028-12-25', '2029-01-01']);
  const HOL_NIGHT = new Set(['2026-01-01', '2026-11-26', '2026-12-25', '2027-01-01', '2027-11-25', '2027-12-25',
    '2028-01-01', '2028-11-23', '2028-12-25', '2029-01-01']);
  const HOL_NAMES = { '2026-01-01': "New Year's Day", '2026-01-19': 'MLK Jr. Day', '2026-02-16': "Presidents' Day",
    '2026-05-25': 'Memorial Day', '2026-06-19': 'Juneteenth', '2026-07-03': 'Independence Day',
    '2026-09-07': 'Labor Day', '2026-10-12': 'Indigenous Peoples Day', '2026-11-11': 'Veterans Day',
    '2026-11-26': 'Thanksgiving', '2026-11-27': 'Day after Thanksgiving', '2026-12-25': 'Christmas', '2027-01-01': "New Year's Day",
    '2027-01-18': 'MLK Jr. Day', '2027-02-15': "Presidents' Day", '2027-05-31': 'Memorial Day', '2027-06-18': 'Juneteenth',
    '2027-07-05': 'Independence Day', '2027-09-06': 'Labor Day',
    '2027-10-11': 'Indigenous Peoples Day', '2027-11-11': 'Veterans Day', '2027-11-25': 'Thanksgiving',
    '2027-11-26': 'Day after Thanksgiving', '2027-12-25': 'Christmas',
    '2028-01-01': "New Year's Day", '2028-01-17': 'MLK Jr. Day', '2028-02-21': "Presidents' Day",
    '2028-05-29': 'Memorial Day', '2028-06-19': 'Juneteenth', '2028-07-04': 'Independence Day', '2028-09-04': 'Labor Day',
    '2028-10-09': 'Indigenous Peoples Day', '2028-11-10': 'Veterans Day', '2028-11-11': 'Veterans Day',
    '2028-11-23': 'Thanksgiving', '2028-11-24': 'Day after Thanksgiving', '2028-12-25': 'Christmas', '2029-01-01': "New Year's Day" };
  /* Which rows sweep on a holiday (evidence of 2026-10-05: every street-cleaning ticket written 12 AM to 9 AM on
     8 minor holidays from Oct 2025 to Sep 2026, matched to its block side, against the same weekday a week later):
     1. Weekday rows (Mon to Sun) stop on EVERY HOL_DAY date, whatever their hours or DataSF's holidays flag.
        Sides without a 'Holiday' row were ticketed on 5 of 19,684 row-dates on those holidays (1,979 a week
        later), overnight and flagged rows included.
     2. A weekday 'Holiday' row (one per side on ~590 blocks, posted "HOLIDAYS 4 TO 6AM") sweeps on the minor
        holidays, HOL_DAY dates that are not HOL_NIGHT, at its own hours: 98% of the holiday tickets fell on a
        side with one, inside its window (the day after Thanksgiving behaves the same). It applies whatever
        the side does on that weekday: it is its own schedule.
     3. On HOL_NIGHT (New Year's Day, Thanksgiving, Christmas) nothing sweeps: zero tickets, Holiday rows
        included.
     This replaced a night-route rule (any window inside 12 to 6 AM, or flagged holidays=1, swept through
     minor holidays) that was wrong both ways: on Oct 12 2026 it showed 1,241 blocks swept that are not (1,461
     curb sides), missed 77 that are (140 sides), and gave 246 more the wrong side or hours. It covered 68% of
     the holiday tickets; this model covers 98%. Needs `weekday`: every caller passes the whole row. */
  const holidayScheduleDay = (iso) => HOL_DAY.has(iso) && !HOL_NIGHT.has(iso);
  function sweepSuspended(rec, iso) { return isHolidayRow(rec) ? !holidayScheduleDay(iso) : HOL_DAY.has(iso); }

  // San Francisco: the instance every existing caller uses, under the global names they already call.
  const SF_TZ = 'America/Los_Angeles';
  const sf = makeTimeCore({ tz: SF_TZ, suspended: sweepSuspended, holidayName: (iso) => HOL_NAMES[iso], holidaySchedule: holidayScheduleDay });

  Object.assign(root, { DAYIDX, DAYLBL, normDay, toHours, fmtHour, makeTimeCore, SF_TZ, sfParts: sf.parts, sfWallToInstant: sf.wallToInstant, sfTodayParts: sf.todayParts, todaySF: sf.today, sfDaysUntil: sf.daysUntil, sweepCountdown: sf.countdown, NIGHT_WORDS_BEFORE_H, sweepDayWords, sweepWords: sf.sweepWords, HOL_DAY, HOL_NIGHT, HOL_NAMES, HOLIDAY_DOW, isHolidayRow, holidayScheduleDay, sweepSuspended, nextSweep: sf.nextSweep, sweepsOnDay: sf.onDay, holidaySkip: sf.holidaySkip, holidayNote: sf.holidayNote, offSeason: sf.offSeason, mornAllowed: sf.mornAllowed, alertAnchors: sf.alertAnchors });
})(typeof globalThis !== 'undefined' ? globalThis : this);
