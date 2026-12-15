/* CURB · winter alternate side parking on a city's page (city.json `winter`: Madison), loaded after lib/city.js by
   scripts/cities/city-page.mjs. The design picked on 2026-10-18 (view A, "tonight's side"): while the City enforces
   the rule, the map colors tonight's closed side red and the open side green, under a plate naming the side to park on
   tonight; before that, winter sides are dashed, the plate says the rule isn't in effect yet, and a side's alerts can
   be turned on so they start with it (the alert server holds them until then: lib/notify-core.js winterPlan).

   A declared rule (city.json winter.declared: Toronto's snow routes) has its own branch below: both sides all day while the
   City's declaration lasts, the same plate and lines in its own words; no parking rules there (flag 32) keep the page's
   verdict with "no parking" where it would say sweeping.

   A rule the City calls night by night (city.json winter.nightly: Ottawa, Sherbrooke, Trois-Rivières) has its own branch too,
   further down: each night as the City called it (lib/city.js nightApplies), by zone or window, read again every 5 minutes.

   A rule the City names week by week (city.json winter.weekly: Duluth, all year) has the last branch: this week's side, a side
   closed from Sunday 8 PM to the next Sunday 4 PM, both sides legal in the Sunday changeover between. A rule that switches each
   day at 6 PM by the date (winter.daily: Syracuse) shares that branch, in a day's words.

   A declared sequence of days (city.json winter.sequence: Minneapolis's snow emergency) has its own branch, the Day counter: each
   side closes on its own day of the City's declaration, and the plate counts the days.

   Whether the City enforces it is data/<id>/winter.json, read by PLACE.load() before anything is drawn. The page calls
   WINTER from its own functions (sideNext, drawSegments, overviewStyle, previewHtml, openSheet, the calendar and the
   Sweep alerts panel); the page's names (getCSS, statusFor, esc, …) are read only when those calls run. */
(function (root) {
  'use strict';
  const P = root.PLACE;
  if (!P || !P.winter || typeof document === 'undefined') return;
  const W = P.winter, CITY = (P.cfg && P.cfg.name) || 'The City';
  // a declared rule's own words (city.json winter.name / ends / while; owner, 2026-11-30: Calgary and Winnipeg aren't
  // Toronto), Toronto's by default; and its hours, all day or a nightly window (Winnipeg's 2 to 7 AM)
  const DNAME = (W && W.name) || 'Major Snowstorm Condition', DEND = (W && W.ends) || 'the snowstorm declaration',
    DWHILE = (W && W.while) || 'a snowstorm is declared';
  // what a declared rule calls its streets and its event (city.json winter.route / routes / event: Edmonton's "Phase 1 road",
  // "parking ban"), Toronto's by default
  const ROUTE = (W && W.route) || 'snow route', ROUTES = (W && W.routes) || 'snow routes', EVENT = (W && W.event) || 'snowstorm';
  const DSPAN = () => (!W || (!W.start && (W.end == null || W.end === 24)) ? 'all day' : `${clockText(W.start)} to ${clockText(W.end)} every night`);
  // the plate's hours where they differ by street (city.json winter.span: Calgary's night routes), else DSPAN's
  const PSPAN = () => (W && W.span) || DSPAN();
  const DECL = !!W.declared;   // a rule that follows the City's declaration all day, both sides (Toronto's snow routes)
  const NL = P.nightly || null, PERNIGHT = !!NL;   // a rule the City calls night by night (city.json winter.nightly): its own branch below
  // a side closed from one switch to the next (lib/city.js cycleOf): for the week the City's calendar names (city.json
  // winter.weekly: Duluth), for the day from 6 PM (winter.daily: Syracuse, DAILY) or for half a week, Monday or Thursday 6 PM to
  // the next of them, the side by block (winter.semiweekly: Buffalo, HALF); the last branch
  const WK = P.weekly || null, WEEKLY = !!WK, DAILY = WEEKLY && WK.kind === 'day', HALF = WEEKLY && WK.kind === 'half';
  // a declared sequence of days (city.json winter.sequence: Minneapolis's snow emergency), the Day counter: its own branch, before
  // the declared rule's (its config says declared too)
  const SEQ = !!P.sequence;
  /* A declared rule with hours of its own, not the city's window (Calgary's downtown and business area routes, [-1, 21, 6, ...]:
     9 PM to 6 AM on the nights of a ban, its other snow routes all day): the map, the sheet, the hover card and the alert read
     its window from the rule, from the night of each listed date into the next morning. Toronto's and Winnipeg's rules carry
     their city's window (winter.start/end), so none of theirs has its own and their pages read as before. */
  const ownHours = (r) => DECL && P.isWinterRule(r) && (toHours(r.fromhour) !== toHours(W.start) || toHours(r.tohour) !== toHours(W.end));
  const ownRow = (rows) => (rows || []).find(ownHours);
  const ownWords = (r) => hoursText(r.fromhour, r.tohour);   // "9 PM to 6 AM"
  // A side's next window of such a rule while the City's declaration lasts (the page's nextSweep counts only declared dates)
  function ownNext(rows) {
    let best = null;
    for (const r of rows || []) if (ownHours(r)) { const ns = nextSweep(r); if (ns && (!best || +ns.start < +best.ns.start)) best = { ns, row: r }; }
    return best;
  }
  // Its window on the date `iso`, whatever the switch says (alerts arm it before a declaration): ends the next morning
  function ruleWindow(r, iso) {
    const f = toHours(r.fromhour), t = toHours(r.tohour), day = Date.parse(iso + 'T12:00:00Z');
    const at = (ms, h) => { const d = new Date(ms); return P.core.wallToInstant(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), Math.floor(h), Math.round((h % 1) * 60)); };
    return { start: at(day, f), end: at(t <= f ? day + 864e5 : day, t) };
  }
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const other = (p) => (p === 'odd' ? 'even' : 'odd');
  // the rule's hours as a sign says them: "1 AM", "7 AM", "1 to 7 AM" (lib/city.js)
  const START = clockText(W.start), END = clockText(W.end), WIN = hoursText(W.start, W.end);
  // a window that runs into the afternoon (Grand Rapids's 1 AM to 6 PM) is no night ban: its both-sides words drop "night"
  const NIGHT = W.end == null || W.end <= 12 ? 'night ' : '';
  // dates as "YYYY-MM-DD": n days later, the weekday, "Nov 16", "November 15"
  const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const wd = (iso) => WD[new Date(iso + 'T12:00:00Z').getUTCDay()];
  const md = (iso) => MON[+iso.slice(5, 7) - 1] + ' ' + +iso.slice(8, 10);
  const longDay = (iso) => MONTH[+iso.slice(5, 7) - 1] + ' ' + +iso.slice(8, 10);

  /* Tonight, worked out once a minute (the citywide view asks once per block) and again when the City's switch is read.
     `day`: a side-switching window under way past 6 AM, where the page's night words turn to the day's (lib/sweep-core.js
     NIGHT_WORDS_BEFORE_H): Grand Rapids's 1 AM to 6 PM, Madison's last hour to 7 AM. That window is today's, and tonight's
     is the next one, so the words count the nights from it (nightWord). */
  let memo = null;
  function tonight() {
    const k = Math.floor(Date.now() / 6e4), st = P.getWinter();
    if (!memo || memo.k !== k || memo.st !== st) {
      const night = P.winterNight();
      memo = { k, st, night: { ...night, day: !DECL && night.inWindow && P.core.parts(new Date()).h >= root.NIGHT_WORDS_BEFORE_H } };
    }
    return memo.night;
  }
  /* Tonight and what the City does with it: 'on' (enforced tonight), 'soon' (switched on from a later night), 'waiting'
     (not switched on yet), 'paused', or 'over' (after the season). */
  function phase() {
    const night = tonight(), st = P.getWinter();
    const mode = night.iso > W.to ? 'over' : night.enforced ? 'on' : st.state === 'on' ? 'soon' : st.state;
    return { night, mode, st };
  }
  // A night with no rule on either side (Milwaukee's Sunday and holiday mornings), as the file's two lists say: either side.
  const freeNight = (iso) => { const l = P.getLists(); return !!(l.odd && l.even) && !l.odd.includes(iso) && !l.even.includes(iso); };
  // Why a night is free, for the words: a holiday's name, else "Sunday morning"
  const freeWhy = (iso) => P.HOLIDAYS[iso] || 'Sunday morning';
  // A side's name: its house numbers ("Odd side"), else its compass side; and the dates that close it
  const sideName = (ws, s) => (ws.parity ? cap(ws.parity) + ' side' : (s && s.blockside ? s.blockside + ' side' : 'This side'));
  const closeDates = (ws) => (ws.parity ? `on ${other(ws.parity)} dates` : 'on its nights');
  // The night k nights after tonight in words: its window falls on the morning iso + k, so its evening is iso + k - 1. In the
  // day, the first of them is tonight.
  const nightWord = (night, k) => { const j = night.day ? k - 1 : k;
    return j === 0 ? 'tonight' : j === 1 ? 'tomorrow night' : `${wd(shift(night.iso, k - 1))} night`; };
  // The first night within two weeks after tonight when this side is (or isn't) closed, 0 if none
  const nextNight = (ws, iso, closed, after = 0) => { for (let k = after + 1; k <= 14; k++) if (ws.closed(shift(iso, k)) === closed) return k; return 0; };
  // "Dec 1 to Mar 1": the span of a side's ban on both sides
  const banSpan = (ws) => { const b = ws.rules.find((r) => r.flags & 8); return b ? `${md(b.dates[0])} to ${md(b.dates[b.dates.length - 1])}` : ''; };

  // The map: a side-switching rule enforced tonight is red on a side closed tonight and green on one open, whatever the hour
  // (the question at night is which side); not enforced, it ranks under every sweep and its side is drawn dashed.
  function statusFor(r, ns) {
    if (!P.isWinterRule(r)) return root.statusFor(ns);
    if (PERNIGHT) return nightStatus(r);
    if (WEEKLY) return weekStatus(r);
    if (SEQ) return seqStatus(r, ns);
    const night = tonight();
    // a rule with its own hours, while declared: colored by its next window, as a sweep is (amber in the afternoon, red from
    // 3 hours before 9 PM to 6 AM); its night can run past the last declared date's midnight
    if (ownHours(r)) return ns && (night.enforced || +ns.start <= Date.now()) ? root.statusFor(ns) : { rank: 1, color: getCSS('--winter-dash') };
    if (!night.enforced) return { rank: 1, color: getCSS('--winter-dash') };
    return r.dates.includes(night.iso) ? { rank: 5, color: getCSS('--red') } : { rank: 2, color: getCSS('--green') };
  }
  const lineStyle = (rows, rank) => (rank <= 1 && rows.some(P.isWinterRule)
    ? { color: getCSS('--winter-dash'), weight: 4, dashArray: '7 8', lineCap: 'butt' } : null);
  // The citywide view draws one line a block, where sides can't show: a block whose only rule is the winter one is a
  // quiet line once it's enforced (the plate says the side) and dashed before; sweeps keep their colors. A declared rule
  // (Toronto's snow routes) closes both sides: red while declared, whatever else the block has.
  function ovStyle(rules, ow) {
    if (!rules.some(P.isWinterRule)) return undefined;
    if (PERNIGHT) return nightOv(rules, ow);
    if (SEQ) return seqOv(rules, ow);
    if (DECL && tonight().enforced && rules.some((r) => P.isWinterRule(r) && !ownHours(r))) return statusOn.red ? { color: getCSS('--red'), weight: ow, opacity: .9, dashArray: null } : null;
    if (DECL && tonight().enforced) {   // only rules with their own hours (Calgary's night routes): their next window's color
      let rank = 0, color = getCSS('--gray');
      rules.forEach((r) => { if (!ownHours(r)) return; const st = root.statusFor(nextSweep(r)); if (st.rank > rank) { rank = st.rank; color = st.color; } });
      return statusOn[rank >= 5 ? 'red' : rank >= 4 ? 'amber' : 'green'] ? { color, weight: ow, opacity: .9, dashArray: null } : null;
    }
    let rank = 0, color = getCSS('--gray');
    rules.forEach((r) => { if (P.isWinterRule(r)) return; const st = root.statusFor(nextSweep(r)); if (st.rank > rank) { rank = st.rank; color = st.color; } });
    if (rank >= 2) return statusOn[rank >= 5 ? 'red' : rank >= 4 ? 'amber' : 'green'] ? { color, weight: ow, opacity: .8, dashArray: null } : null;
    return (WEEKLY ? weekOn() : tonight().enforced) ? { color: getCSS('--ink-soft'), weight: ow, opacity: .45, dashArray: null }
      : { color: getCSS('--winter-dash'), weight: ow, opacity: .9, dashArray: '4 5' };
  }

  // The words for a night the City doesn't enforce: a pill and a sentence. A year-round rule (Milwaukee) is only ever "over"
  // once its listed nights run out.
  const yearRound = Date.parse(W.to) - Date.parse(W.from) > 300 * 864e5;
  function notYet(mode, st, night) {
    if (DECL) return notDeclared(mode, st);
    if (mode === 'paused') return { pill: 'Paused', text: (typeof st.reason === 'string' && st.reason.trim()) || `${CITY} paused enforcement. Park on either side at night until it starts again; your alerts start again with it.` };
    if (mode === 'over') return yearRound ? { pill: 'No nights listed', text: `This map lists the nights through ${longDay(W.to)}.` }
      : { pill: 'Over for this winter', text: `Alternate side parking ran ${longDay(W.from)} to ${longDay(W.to)}.` };
    if (mode === 'soon') {
      const eve = shift(st.from > W.from ? st.from : W.from, -1);   // the evening its first night begins
      return { pill: `Starts ${wd(eve)} night`, text: `${CITY} turned it on from the night of ${wd(eve)} ${md(eve)}. Until then, park on either side at night.` };
    }
    return { pill: 'Not in effect yet', text: `${night.iso < W.from ? `From ${longDay(W.from)}, ` : ''}${CITY} turns it on with the first plowing of the winter. Until then, park on either side at night. When it starts, this map shows tonight's side and your alerts begin.` };
  }
  // A city where the rule is for cars with a night permit (Milwaukee): what tonight means without one.
  const permitNote = (night) => (freeNight(night.iso)
    ? `<p class="wnp">${esc(freeWhy(night.iso))}: no permit needed tonight, ${WIN}.</p>`
    : `<p class="wnp">Night parking needs a City permit. Without one, no parking ${WIN} on either side.</p>`);

  // A side's alert and calendar arm its next occurrence, which a rule the City doesn't enforce yet doesn't have: on a
  // side with only that rule, alerts arm its coming night as if enforced, so they can be on before it starts (the server
  // sends nothing for a night the City doesn't enforce). null leaves the page's own arming.
  function arm(side, now = new Date()) {
    if (SEQ) return seqArm(side, now);
    if (side.ns) return null;
    const ws = P.winterSide(side.rows);
    if (!ws || (WEEKLY ? weekModel().mode === 'over' : phase().mode === 'over')) return null;
    // a declared rule's day lasts all day, so its alert arms the next whole day (one that has begun can't be armed), from
    // either of its lists; a rule with its own hours arms its next night that hasn't begun, in its hours
    for (const r of DECL ? ws.rules : [ws.rule]) for (const iso of r.dates) {
      const own = ownHours(r), { start, end } = own ? ruleWindow(r, iso) : P.winterWindow(iso);
      if (+end <= +now || (DECL && +start <= +now)) continue;
      const [y, mo, da] = iso.split('-').map(Number);
      return { armNs: { start, end, fromH: toHours(own ? r.fromhour : W.start), toH: toHours(own ? r.tohour : W.end), y, mo, da, dow: new Date(Date.UTC(y, mo - 1, da)).getUTCDay() },
        armRow: own ? r : ws.rule, sweepingNow: false, waiting: true };
    }
    return null;
  }

  // What a side does tonight and next, from its own nights (they alternate, skip Sunday mornings, or close both sides all
  // winter): "Closed tonight. Open tomorrow night, closed again Thu night."
  function sideText(ws, night) {
    const iso = night.iso, closed = ws.closed(iso), next = ws.closed(shift(iso, 1));
    if (night.inWindow) return closed ? `Closed until ${END}.${next ? ' Closed the next night too.' : ' Open the next night.'}`
      : `Open until ${END}${next ? `, then closed the next night, ${WIN}` : ''}.`;
    if (closed && ws.both(iso)) return `No ${NIGHT}parking on either side, ${banSpan(ws)}.`;
    if (closed) {
      const open = nextNight(ws, iso, false), again = open ? nextNight(ws, iso, true, open) : 0;
      return `Closed tonight.${open ? ` Open ${nightWord(night, open)}${again ? `, closed again ${nightWord(night, again)}` : ''}.` : ''}`;
    }
    const shut = nextNight(ws, iso, true);
    return `Open tonight.${shut ? ` Closed ${nightWord(night, shut)} ${WIN}.` : ''}`;
  }

  // The block's sides as cards (design A): the side tapped first, "where you are", then the one across the street. While
  // the City enforces the rule they say tonight; before, which dates close each side. A side's sweep gets a line.
  function cards(group, active, night, mode) {
    const on = mode === 'on';
    const sides = group.sides.map((s) => ({ s, w: P.winterSide(s.rows) })).filter((x) => x.w)
      .sort((a, b) => (a.s === active ? -1 : b.s === active ? 1 : 0));
    const html = sides.map(({ s, w }) => {
      const closed = w.closed(night.iso), here = s === active;
      const badge = !on ? `<div class="wbadge wait">${w.parity ? cap(other(w.parity)) + ' dates' : 'Listed nights'}<br>${WIN}</div>`
        : closed ? `<div class="wbadge now">${night.inWindow ? 'Now' : 'Tonight'}<br>${WIN}</div>` : `<div class="wbadge ok">OK<br>${night.inWindow ? 'now' : 'tonight'}</div>`;
      const text = !on ? (mode === 'over' ? `Closed ${WIN} ${closeDates(w)} this past winter.` : `Closed ${WIN} ${closeDates(w)}, once ${CITY} turns it on.`) : sideText(w, night);
      let sweep = null;
      s.rows.forEach((r) => { if (P.isWinterRule(r)) return; const n = nextSweep(r); if (n && (!sweep || +n.start < +sweep.start)) sweep = n; });
      const tap = here ? '' : ` tap" data-side="${esc(s.key)}" role="button" tabindex="0" aria-label="Switch to the ${esc(s.blockside || 'other')} side`;
      return `<div class="srow wcard${tap}">${badge}<div class="smeta"><div class="wcn">${esc(sideName(w, s))} · ${here ? 'where you are' : 'across the street'}</div>`
        + `<div class="wcx">${text}</div>${sweep ? `<div class="wcx">Street sweeping ${esc(relPhrase(sweep).short)}</div>` : ''}</div></div>`;
    }).join('');
    return `<div class="sideslbl">${!on ? 'Both sides' : night.inWindow ? 'Right now' : 'Tonight'}</div><div class="sides">${html}</div>`;
  }

  /* The sheet of a side with a winter rule: what replaces the page's verdict, schedule line and other sides (null: keep
     the page's), a note (a night the City doesn't enforce; a permit city's rule), and whether Calendar has a night to add.
     A sweep that comes first keeps the page's verdict. */
  let calWinter = false;
  function sheet(group, active) {
    calWeek = false; calSeq = null;
    if (PERNIGHT) return nightSheet(group, active);
    if (SEQ) return seqSheet(group, active);
    if (DECL) return declaredSheet(group, active);
    if (WEEKLY) return weekSheet(group, active);
    calWinter = false;
    const ws = P.winterSide(active.rows);
    if (!ws) return null;
    const { night, mode, st } = phase();
    const sweepFirst = !!(active.ns && active.row && !P.isWinterRule(active.row));
    if (mode === 'on') {
      const out = { sides: cards(group, active, night, mode), ...(W.permit ? { note: permitNote(night) } : {}) };
      if (!sweepFirst) {
        const iso = night.iso, closed = ws.closed(iso), name = sideName(ws, active);
        const open = closed ? nextNight(ws, iso, false) : 0, shut = closed ? 0 : nextNight(ws, iso, true);
        Object.assign(out, closed && night.inWindow ? { vClass: 'now', kicker: 'No parking', head: 'Until ' + END }
          : closed ? { vClass: 'now', kicker: 'Move by', head: START + ' tonight' }
          : shut ? { vClass: 'ok', kicker: 'Park until', head: `${START} ${nightWord(night, shut)}` }
          : { vClass: 'ok', kicker: 'Tonight', head: 'OK to park' });
        out.sched = `<div class="asched ${closed ? 'red' : 'green'}">${esc(name)} · ${closed
          ? (night.inWindow ? `no parking until ${END}` : ws.both(iso) ? `no ${NIGHT}parking on either side, ${WIN}, ${banSpan(ws)}`
            : `no parking on this side ${WIN} tonight${open ? `, OK again ${nightWord(night, open)}` : ''}`)
          : `OK ${night.day && shut === 1 ? 'now' : 'tonight'}${shut ? `, no parking ${WIN} ${nightWord(night, shut)}` : ''}`}</div>`;
        calWinter = true;
      }
      return out;
    }
    const w = notYet(mode, st, night), sides = cards(group, active, night, mode);
    const rule = `${sideName(ws, active)} · no parking ${WIN} ${closeDates(ws)}, ${md(W.from)} to ${md(W.to)}`;
    if (active.ns) return { note: `<div class="wnote"><span class="wpill">${w.pill}</span><div class="wnh">Winter rule</div><p>${esc(rule)}. ${w.text}</p></div>`, sides };
    return { vClass: 'soon', kicker: 'Winter rule', head: w.pill, sched: `<div class="asched amber">${esc(rule)}</div>`,
      note: `<p class="wnp">${w.text}</p>`, noCal: true, sides };
  }
  // The calendar event of a winter night (the sheet armed on one), or a no parking night (calBan: its hours), else null (the
  // page's sweeping words).
  let calBan = null, calWeek = false, calSeq = null;
  const calTitle = (street) => (calSeq ? `🚗 Move car by ${calSeq.by}: ${calSeq.what} (${street})` : calWeek && HALF ? `🚗 Move car by ${clockText(WK.to)}: alternate parking (${street})` : calWeek && DAILY ? `🚗 Move car by ${clockText(WK.to)}: odd/even (${street})` : calWeek ? `🚗 Move car by ${clockText(WK.to)}: alternate side (${street})` : calWinter ? `🚗 Move car: no parking ${WIN} (${street})` : calBan ? `🚗 Move car: no parking ${calBan} (${street})` : null);
  const calDesc = () => (calSeq ? calSeq.desc : calWeek && HALF ? `Alternate parking: from ${clockText(WK.to)} this side is closed until ${clockText(WK.to)} on the next switch day (sides switch ${halfDays()}). Move your car to the other side.`
    : calWeek && DAILY ? `Odd/even parking: from ${clockText(WK.to)} this side is closed until ${clockText(WK.to)} the next day. Move your car to the other side.`
    : calWeek ? `Alternate side parking: from ${clockText(WK.to)} this side is closed until ${clockText(WK.from)} the next Sunday. Move your car to the other side, fine from ${clockText(WK.from)}.`
    : calWinter ? `Alternate side parking: no parking on this side ${WIN}. Move your car.` : calBan ? `No parking ${calBan}. Move your car.` : null);

  // The hover card of a side whose verdict is its winter rule.
  function tip(group, side) {
    if (PERNIGHT) return nightTip(group, side);
    if (SEQ) return seqTip(group, side);
    if (DECL) return declaredTip(group, side);
    if (WEEKLY) return weekTip(group, side);
    const ws = P.winterSide(side.rows);
    if (!ws || (side.ns && side.row && !P.isWinterRule(side.row))) return null;
    const { night, mode, st } = phase();
    let head, next, cls;
    if (mode === 'on') {
      const closed = ws.closed(night.iso);
      head = closed ? (night.inWindow ? 'No parking until ' + END : 'No parking tonight') : night.day && ws.closed(shift(night.iso, 1)) ? 'OK now' : 'OK tonight';
      next = sideText(ws, night);
      cls = closed ? 'red' : 'green';
    } else { const w = notYet(mode, st, night); head = 'Winter rule · ' + w.pill.toLowerCase(); next = `Alternate side parking, ${WIN}`; cls = 'amber'; }
    return `<div class="tip-head">${esc(head)}</div>
    <div class="tip-where">${fmtRange(group.cnn)}${esc(group.corridor || 'This block')} <span class="blk">· ${esc(fmtLimits(group.limits))}</span></div>
    <div class="tip-side">${esc(sideName(ws, side))} · closed ${WIN} ${closeDates(ws)}</div>
    <div class="tip-next ${cls}">${next}</div>
    <div class="tip-cta">Click for details &amp; alerts</div>`;
  }

  // The Sweep alerts panel's line for a saved side whose next occurrence is a winter night (or will be), else null.
  function apNext(x, level) {
    if (PERNIGHT) return nightAp(x, level);
    if (SEQ) return seqAp(x);
    if (DECL) return declaredAp(x, level);
    if (WEEKLY) return weekAp(x);
    const ws = x && x.rows && P.winterSide(x.rows), a = x && x.armNs;
    if (!ws || !a || !x.spot) return null;
    const iso = `${a.y}-${String(a.mo).padStart(2, '0')}-${String(a.da).padStart(2, '0')}`;
    if (!ws.closed(iso) || Math.abs(a.fromH - toHours(W.start)) > 1e-6) return null;   // a sweep comes first
    const { mode, st, night } = phase();
    if (mode !== 'on') return `<div class="ap-next amber">Winter rule: ${esc(notYet(mode, st, night).pill.toLowerCase())}. Alerts start when ${esc(CITY)} turns it on.</div>`;
    const rp = relPhrase(a);
    return `<div class="ap-next ${rp.cls}">No parking ${esc(rp.txt)}</div><div class="ap-ping">${ICONS.bell}<span>${esc(pingLine(x.spot, level))}</span></div>`;
  }

  // The plate under the day chips, and the legend's words for tonight.
  function paint() {
    const el = document.getElementById('wPlate');
    if (!el) return;
    if (PERNIGHT) return nightPlate(el);
    if (WEEKLY) return weekPlate(el);
    if (SEQ) return seqPlate(el);
    const { night, mode, st } = phase();
    if (DECL) return declaredPlate(el, mode, st);
    if (mode === 'over') el.hidden = true;
    else if (mode === 'on') {
      const eve = shift(night.iso, -1), tmr = shift(night.iso, 1), free = freeNight(night.iso);
      const sub = W.permit ? (free ? `${freeWhy(night.iso)}: no permit needed, ${WIN}` : `With a night parking permit, ${WIN}. Without one, no parking.`)
        : `${WIN} · Alternate side parking, ${md(W.from)} to ${md(W.to)}`;
      el.className = 'wplate on';
      // in the day, the window under way is today's and the next one tonight's
      el.innerHTML = `<div class="wpk">${night.day ? `Today · ${wd(night.iso)} ${md(night.iso)}` : `Tonight · ${wd(eve)} ${md(eve)} into ${wd(night.iso)} ${md(night.iso)}`}</div>`
        + `<div class="wh">Park on ${free ? '<span>either side</span>' : `the <span>${night.park} side</span>`}</div>`
        + `<div class="ws"><span>${esc(sub)}</span><b>${night.day ? 'Tonight' : 'Tomorrow night'}: ${freeNight(tmr) ? 'either side' : P.winterPark(tmr) + ' side'}</b></div>`;
      el.hidden = false;
    } else {
      const w = notYet(mode, st, night);
      el.className = 'wplate';
      el.innerHTML = `<span class="wpill">${w.pill}</span><div class="wh">Alternate side parking</div><div class="ws">${w.text}</div>`;
      el.hidden = false;
    }
    legend(mode === 'on', night.day);
  }
  const LABELS = {};
  function legend(on, day) {
    // a declared rule keeps the legend's words (its sides are red "now" while declared) and names its dashed line; in the day
    // the sides are colored for today, not tonight, so the page's own words; a weekly rule's sides are this week's
    for (const [st, word] of DECL || HALF ? [] : DAILY ? [['green', 'Park here now'], ['red', 'No parking now']] : WEEKLY ? [['green', 'Park here this week'], ['red', 'No parking this week']] : [['green', 'Park here tonight'], ['red', 'No parking tonight']]) {
      const b = document.querySelector(`.legend2 [data-st="${st}"]`), t = b && b.lastChild;
      if (!t || t.nodeType !== 3) continue;
      if (!(st in LABELS)) LABELS[st] = t.data;
      t.data = on && !day ? word : LABELS[st];
    }
    let row = document.getElementById('wLeg');
    if (on) { if (row) row.remove(); return; }
    if (row) return;
    row = document.createElement('div');
    row.id = 'wLeg'; row.className = 'lst on wleg';
    row.innerHTML = `<i class="wdash" aria-hidden="true"></i>${PERNIGHT ? 'Not in effect tonight' : SEQ ? `No ${esc(SNAME.toLowerCase())}` : DECL ? `${cap(ROUTE)}, not declared` : HALF ? 'Alternate parking, not in effect' : DAILY ? 'Odd/even, not in effect' : WEEKLY ? 'Alternate side, not in effect' : 'Winter rule, not in effect'}`;
    const ovl = document.getElementById('ovlLeg');
    if (ovl) ovl.before(row);
  }

  /* ---- A declared rule (city.json winter.declared: Toronto's snow routes) next to no parking rules that are not sweeps
     (flag 32: the North York night ban). The snow route rule closes both sides at all hours on the days the City's Major
     Snowstorm Condition lasts (the switch on), so there is no side to name: the plate says whether one is declared, the
     sides are red while it is and dashed before, and an alert is one push when it is declared. The ban keeps the page's
     verdict ("Park until Mon night") with "no parking" where the page would say sweeping. Same plate, lines and cards as
     alternate side parking. ---- */
  const isBan = (r) => !!r && (Number(r.flags) & 32) !== 0 && !P.isWinterRule(r);
  const banHours = (r) => hoursText(r.fromhour, r.tohour);
  const banSeason = (r) => P.seasonText(r.months) || 'all year';   // "December to March"
  const inWin = (ns, now = new Date()) => !!ns && +now >= +ns.start && +now < +ns.end;
  // A side's next no parking night (its earliest across its ban rules): { ns, row } or null
  function banNext(rows) {
    let best = null;
    for (const r of rows || []) if (isBan(r)) { const ns = nextSweep(r); if (ns && (!best || +ns.start < +best.ns.start)) best = { ns, row: r }; }
    return best;
  }
  // After "No parking": "now, until 6 AM", or "Mon night 11/30 → Tue 2 to 6 AM · in 41 days" (the page's night words)
  function banWhen(ns, now = new Date()) {
    if (inWin(ns, now)) return `now, until ${clockText(ns.toH)}`;
    const w = sweepWords(ns, now);
    return `${w.when} · ${w.rel}`;
  }
  const sideLabel = (s) => (s && s.blockside ? s.blockside + ' side' : 'This side');
  function notDeclared(mode, st) {
    if (mode === 'paused') return { pill: 'Paused', text: (typeof st.reason === 'string' && st.reason.trim()) || `${CITY} paused the ${ROUTE} rule.` };
    if (mode === 'over') return { pill: 'Not in season', text: `This map follows ${EVENT} declarations from ${longDay(W.from)} to ${longDay(W.to)}.` };
    if (mode === 'soon') return { pill: `From ${wd(st.from)}`, text: `${CITY} declared a ${DNAME} from ${wd(st.from)} ${md(st.from)}. From then, no parking on ${ROUTES} until the City ends it.` };
    return { pill: 'Not declared', text: `No parking on ${ROUTES} while ${CITY} declares a ${DNAME}, after heavy snow. Turn on alerts for a ${ROUTE} to hear when it does.` };
  }
  const declaredLine = (st) => ((typeof st.reason === 'string' && st.reason.trim()) || `Declared ${wd(st.from)} ${md(st.from)}.`) + ' Parked cars get towed.';
  function declaredPlate(el, mode, st) {
    if (mode === 'over') el.hidden = true;
    else if (mode === 'on') {
      el.className = 'wplate on';
      el.innerHTML = `<div class="wpk">${esc(DNAME)}</div><div class="wh">No parking on <span>${esc(ROUTES)}</span></div>`
        + `<div class="ws"><span>Both sides, ${PSPAN()}, until the City ends it</span><b>Since ${wd(st.from)} ${md(st.from)}</b></div>`;
      el.hidden = false;
    } else {
      const w = notDeclared(mode, st);
      el.className = 'wplate';
      el.innerHTML = `<span class="wpill">${esc(w.pill)}</span><div class="wh">${esc(cap(ROUTES))}</div><div class="ws">${esc(w.text)}</div>`;
      el.hidden = false;
    }
    legend(mode === 'on');
  }
  // Both sides of the block as cards: the side tapped first, then the one across the street
  function declaredCards(group, active, on) {
    const now = new Date();
    const rows = group.sides.map((s) => ({ s, ws: P.winterSide(s.rows), ban: banNext(s.rows) })).filter((x) => x.ws || x.ban)
      .sort((a, b) => (a.s === active ? -1 : b.s === active ? 1 : 0));
    const html = rows.map(({ s, ws, ban }) => {
      const here = s === active, lines = [], own = ws && ownRow(s.rows), next = own && on ? ownNext(s.rows) : null;
      let badge;
      if (own && on) badge = `<div class="wbadge ${next ? 'now' : 'ok'}">${next && inWin(next.ns, now) ? 'Now' : next ? 'Tonight' : 'OK'}<br>${esc(ownWords(own))}</div>`;
      else if (ws && on) badge = '<div class="wbadge now">No parking<br>now</div>';
      else if (ban && inWin(ban.ns, now)) badge = `<div class="wbadge now">Now<br>${esc(banHours(ban.row))}</div>`;
      else if (ban && +ban.ns.start - +now < 864e5) badge = `<div class="wbadge now">Tonight<br>${esc(banHours(ban.row))}</div>`;
      else if (ban) badge = '<div class="wbadge ok">OK<br>tonight</div>';
      else badge = `<div class="wbadge wait">${esc(cap(ROUTE)).replace(/ (?=\S+$)/, '<br>')}</div>`;
      if (own) lines.push(on ? `${cap(ROUTE)}: no parking ${ownWords(own)} until the City ends it.` : `${cap(ROUTE)}: no parking ${ownWords(own)} while ${DWHILE}.`);
      else if (ws) lines.push(on ? `${cap(ROUTE)}: no parking until the City ends it.` : `${cap(ROUTE)}: no parking while ${DWHILE}.`);
      if (ban) lines.push(`No parking ${banHours(ban.row)}, ${banSeason(ban.row)}.`,
        inWin(ban.ns, now) ? `Now, until ${clockText(ban.ns.toH)}.` : `Next: ${banWhen(ban.ns, now)}.`);
      const tap = here ? '' : ` tap" data-side="${esc(s.key)}" role="button" tabindex="0" aria-label="Switch to the ${esc(s.blockside || 'other')} side`;
      return `<div class="srow wcard${tap}">${badge}<div class="smeta"><div class="wcn">${esc(sideLabel(s))} · ${here ? 'where you are' : 'across the street'}</div>`
        + lines.map((l) => `<div class="wcx">${esc(l)}</div>`).join('') + '</div></div>';
    }).join('');
    return `<div class="sideslbl">${on ? 'Right now' : 'Both sides'}</div><div class="sides">${html}</div>`;
  }
  function declaredSheet(group, active) {
    calWinter = false; calBan = null;
    const ws = P.winterSide(active.rows), ban = banNext(active.rows), now = new Date();
    if (!ws && !ban) return null;
    const { mode, st } = phase(), on = !!ws && mode === 'on', own = ws && ownRow(active.rows);
    const out = { sides: declaredCards(group, active, on) };
    // a rule with its own hours, while declared: the page's verdict for its next night ("Park until 9PM"), "No parking"
    // during it, the hours on the schedule line, and a calendar event for that night
    if (on && own) {
      const next = ownNext(active.rows), during = !!next && inWin(next.ns, now);
      if (during) Object.assign(out, { vClass: 'now', kicker: 'No parking', head: 'Until ' + clockText(next.ns.toH) });
      out.sched = `<div class="asched ${during || !next ? 'red' : relPhrase(next.ns).cls}">${esc(`${sideLabel(active)} · no parking on either side ${ownWords(own)} until the City ends ${DEND}`)}</div>`;
      out.note = `<p class="wnp">${esc(declaredLine(st))}</p>`;
      if (next) calBan = ownWords(own); else out.noCal = true;
      return out;
    }
    if (on) return { ...out, vClass: 'now', kicker: cap(ROUTE), head: 'No parking', noCal: true,
      sched: `<div class="asched red">${esc(sideLabel(active))} · no parking on either side until the City ends ${DEND}</div>`,
      note: `<p class="wnp">${esc(declaredLine(st))}</p>` };
    if (!ban) {
      const w = notDeclared(mode, st);
      return { ...out, vClass: 'soon', kicker: cap(ROUTE), head: w.pill, noCal: true,
        sched: `<div class="asched amber">${esc(sideLabel(active))} · no parking on either side ${own ? esc(ownWords(own)) + ' ' : ''}while ${DWHILE}</div>`,
        note: `<p class="wnp">${esc(w.text)}</p>` };
    }
    // the ban's night is the verdict: the page's own ("Park until Mon night"), "No parking" during it
    const { ns, row } = ban, during = inWin(ns, now), w = sweepWords(ns, now);
    if (during) Object.assign(out, { vClass: 'now', kicker: 'No parking', head: 'Until ' + clockText(ns.toH) });
    out.sched = `<div class="asched ${during ? 'red' : relPhrase(ns).cls}">${esc(`${w.win} · every night, ${banSeason(row)} · ${during ? 'now' : w.rel}`)}</div>`;
    if (ws) { const n = notDeclared(mode, st); out.note = `<div class="wnote"><span class="wpill">${esc(n.pill)}</span><div class="wnh">${esc(cap(ROUTE))} too</div><p>${esc(n.text)}</p></div>`; }
    calBan = banHours(row);
    return out;
  }
  function declaredTip(group, side) {
    const ws = P.winterSide(side.rows), ban = banNext(side.rows), now = new Date();
    if (!ws && !ban) return null;
    const { mode, st } = phase(), on = !!ws && mode === 'on', own = ws && ownRow(side.rows);
    let head, line, next, cls;
    if (on && own) {
      const n = ownNext(side.rows), during = !!n && inWin(n.ns, now);
      head = during ? 'No parking until ' + clockText(n.ns.toH) : n ? 'No parking from ' + clockText(n.row.fromhour) : cap(ROUTE);
      line = `${sideLabel(side)} · both sides, ${ownWords(own)}`; next = `Until the City ends ${DEND}`; cls = during || !n ? 'red' : relPhrase(n.ns).cls;
    } else if (on) { head = `No parking: ${ROUTE}`; line = `${sideLabel(side)} · both sides, ${DSPAN()}`; next = `Until the City ends ${DEND}`; cls = 'red'; }
    else if (ban) {
      const ns = ban.ns, during = inWin(ns, now);
      head = during ? 'No parking until ' + clockText(ns.toH) : sweepWords(ns, now).head;
      line = `${sideLabel(side)} · no parking ${banHours(ban.row)}, ${banSeason(ban.row)}`;
      next = 'No parking ' + banWhen(ns, now) + (ws ? `. A ${ROUTE} too` : '');
      cls = during ? 'red' : relPhrase(ns).cls;
    } else { head = cap(ROUTE) + ' · ' + notDeclared(mode, st).pill.toLowerCase(); line = `${sideLabel(side)} · no parking ${own ? ownWords(own) + ' ' : ''}while ${DWHILE}`; next = `${DNAME} only`; cls = 'amber'; }
    return `<div class="tip-head">${esc(head)}</div>
    <div class="tip-where">${fmtRange(group.cnn)}${esc(group.corridor || 'This block')} <span class="blk">· ${esc(fmtLimits(group.limits))}</span></div>
    <div class="tip-side">${esc(line)}</div>
    <div class="tip-next ${cls}">${esc(next)}</div>
    <div class="tip-cta">Click for details &amp; alerts</div>`;
  }
  // Is the alert's occurrence a declared day (the snow route), rather than a no parking night?
  // (a rule with its own hours: one of its nights, at its own start)
  const declaredDay = (rows, a) => { const ws = rows && P.winterSide(rows); if (!ws || !a) return false;
    const iso = `${a.y}-${String(a.mo).padStart(2, '0')}-${String(a.da).padStart(2, '0')}`;
    return ws.rules.some((r) => r.dates.includes(iso) && Math.abs(a.fromH - toHours(ownHours(r) ? r.fromhour : W.start)) < 1e-6); };
  function declaredAp(x, level) {
    const a = x && x.armNs;
    if (!a || !x.spot) return null;
    const own = declaredDay(x.rows, a) && ownRow(x.rows);
    if (own && phase().mode === 'on') return `<div class="ap-next ${inWin(a) ? 'red' : relPhrase(a).cls}">No parking ${esc(banWhen(a))}, until the City ends ${esc(DEND)}</div>`;
    if (declaredDay(x.rows, a)) return phase().mode === 'on'
      ? `<div class="ap-next red">${esc(cap(EVENT))} declared: no parking here until the City ends it</div>`
      : `<div class="ap-next amber">${esc(cap(ROUTE))}: one alert when the City declares a ${esc(DNAME)}</div>`;
    if (!(x.rows || []).some(isBan)) return null;
    return `<div class="ap-next ${inWin(a) ? 'red' : relPhrase(a).cls}">No parking ${esc(banWhen(a))}</div><div class="ap-ping">${ICONS.bell}<span>${esc(pingLine(x.spot, level).replace('before this sweep', 'before then'))}</span></div>`;
  }
  // The toast when a side's alerts turn on, else null (the page's sweeping words)
  function armedToast(spot) {
    if (PERNIGHT && spot) return `Alert set for ${spot.corridor || 'this block'}. ${nightAlertWords(spot.rules || [])}.`;
    if (SEQ && spot) return seqToast(spot);
    if (WEEKLY && spot && (!HALF || (spot.rules || []).some(P.isWinterRule))) return weekToast(spot);   // Buffalo's bus routes keep the page's words
    if (!DECL || !spot) return null;
    const street = spot.corridor || 'this block', start = new Date(Date.parse(spot.nextSweepISO)), p = sfParts(start);
    const rules = spot.rules || [], snow = rules.some(P.isWinterRule), ban = rules.some(isBan);
    // a rule with its own hours is armed at its own start (9 PM), the others at midnight
    const own = rules.find((r) => ownHours(r) && Math.abs(toHours(r.fromhour) - (p.h + p.mi / 60)) < 1e-6);
    if (own) return phase().mode === 'on'
      ? `${cap(ROUTE)} alert set for ${street}. A ${DNAME} is on: no parking here ${ownWords(own)} until the City ends it.`
      : `${cap(ROUTE)} alert set for ${street}. You get one alert when the City declares a ${DNAME}.`;
    if (snow && p.h === 0 && p.mi === 0) return phase().mode === 'on'
      ? `${cap(ROUTE)} alert set for ${street}. A ${DNAME} is on: no parking here until the City ends it.`
      : `${cap(ROUTE)} alert set for ${street}. You get one alert when the City declares a ${DNAME}.`;
    if (!ban) return null;
    const a = alertAnchors(start), w = sweepWords({ ...p, fromH: p.h, toH: p.h + 1, start }, new Date());
    const when = Date.now() >= +a.tonight ? 'shortly' : 'around 9 PM ' + (/night$/.test(w.rel) ? w.rel : w.day);
    return `Alert set for ${street}. We'll ping you ${when} to move it${snow ? `, and when the City declares a ${EVENT}` : ''}.`;
  }

  /* ---- A rule the City calls night by night (city.json winter.nightly; lib/city.js nightApplies): Ottawa declares a ban for a
     date and a window (overnight 7 PM to 7 AM, daytime 10 AM to 7 PM), Sherbrooke keeps its midnight to 7 AM ban unless it lifts
     it for the night (its call by 4 PM, pending until then and shown as in effect), Trois-Rivières closes zones A, B or C from 1 to
     7 AM (by 5 PM). A curb is amber before a window that applies to it and red during it (the page's own colors, as Calgary's
     rules with their own hours), dashed when nothing applies to it tonight. The plate says tonight's call in the City's terms,
     with the same plate, cards and pills as the other winter views. ---- */
  const pad2 = (n) => String(n).padStart(2, '0');
  const nightHours = (r) => (toHours(r.fromhour) === 0 ? `midnight to ${clockText(r.tohour)}` : hoursText(r.fromhour, r.tohour));
  const todayIso = () => { const p = P.core.parts(new Date()); return `${p.y}-${pad2(p.mo)}-${pad2(p.da)}`; };
  const isoOfNs = (ns) => `${ns.y}-${pad2(ns.mo)}-${pad2(ns.da)}`;
  const andList = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
  const zoneWord = (z) => (z.length > 1 ? `Zones ${andList(z)}` : `Zone ${z[0]}`);
  const zonesText = (z) => (z.length > 1 ? `zones ${andList(z)}` : `zone ${z[0]}`);
  const zoneOfRows = (rows) => P.zonesOf((rows || []).find(P.isWinterRule) || {});
  // A rule's next window, once a minute per kind of rule (its hours, zone and list: the citywide view asks for every block)
  let nsMemo = new Map(), nsAt = -1, nsSt = null;
  function nightNs(r) {
    const k = Math.floor(Date.now() / 6e4), st = P.getWinter();
    if (k !== nsAt || st !== nsSt) { nsMemo = new Map(); nsAt = k; nsSt = st; }
    const key = `${r.fromhour}|${r.tohour}|${r.zone || ''}|${r.dates && r.dates[0]}|${r.dates && r.dates.length}`;
    if (!nsMemo.has(key)) nsMemo.set(key, nextSweep(r));
    return nsMemo.get(key);
  }
  // A window within the coming day that applies to the rule (tonight's, or the one under way), else null
  const soonNs = (r) => { const ns = nightNs(r); return ns && +ns.start - Date.now() < 864e5 ? ns : null; };
  // A side's soonest such window, { ns, row }, or null when nothing applies to it tonight
  function sideSoon(rows) {
    let best = null;
    for (const r of rows || []) if (P.isWinterRule(r)) { const ns = soonNs(r); if (ns && (!best || +ns.start < +best.ns.start)) best = { ns, row: r }; }
    return best;
  }
  function nightStatus(r) { const ns = soonNs(r); return ns ? root.statusFor(ns) : { rank: 1, color: getCSS('--winter-dash') }; }
  function nightOv(rules, ow) {
    let rank = 0, color = getCSS('--gray');
    rules.forEach((r) => { const st = P.isWinterRule(r) ? nightStatus(r) : root.statusFor(nextSweep(r)); if (st.rank > rank) { rank = st.rank; color = st.color; } });
    if (rank >= 2) return statusOn[rank >= 5 ? 'red' : rank >= 4 ? 'amber' : 'green'] ? { color, weight: ow, opacity: .9, dashArray: null } : null;
    return { color: getCSS('--winter-dash'), weight: ow, opacity: .9, dashArray: '4 5' };
  }
  // When a window starts, in words: 'now' (under way), 'tonight', 'today', 'tomorrow', 'tomorrow night'
  function whenOf(start, now = Date.now()) {
    if (now >= +start) return 'now';
    const p = P.core.parts(start), d = P.core.daysUntil(p.y, p.mo, p.da, new Date(now)), h = p.h + p.mi / 60;
    if (h < 7) return d <= 1 ? 'tonight' : 'tomorrow night';
    if (d <= 0) return h >= 17 ? 'tonight' : 'today';
    return h >= 17 ? 'tomorrow night' : 'tomorrow';
  }
  // The night a window falls in, as the alternate side plate names it: "Tue Dec 8 into Wed Dec 9" (a window after midnight is
  // the night before its date), else its day, "Thu Jan 15"
  const nightLabel = (x) => (P.core.parts(x.start).h < 12 ? `${wd(shift(x.iso, -1))} ${md(shift(x.iso, -1))} into ${wd(x.iso)} ${md(x.iso)}` : `${wd(x.iso)} ${md(x.iso)}`);
  // The evening the City calls a window on (the day before a window after midnight), and whether its call has come due
  // (city.json nightly.decides, 4 PM in Sherbrooke and 5 PM in Trois-Rivières, that evening)
  const eveOf = (x) => (P.core.parts(x.start).h < 12 ? shift(x.iso, -1) : x.iso);
  const decided = (x, now = Date.now()) => { if (!NL.decides) return true;
    const [y, mo, da] = eveOf(x).split('-').map(Number); return now >= +P.core.wallToInstant(y, mo, da, NL.decides, 0); };
  // An evening the City's page isn't updated (Trois-Rivières: weekends and holidays)
  const offDay = (x) => !!(NL.offDays && x && (/^(Sat|Sun)$/.test(wd(eveOf(x))) || P.HOLIDAYS[eveOf(x)]));
  // The city's windows from last night to two days on, not over: { iso, kind (Ottawa's 'overnight' / 'daytime'), r (its hours),
  // start, end, n (the City's call), on (it applies: to some zone, or this window) }, soonest first
  function ahead(now = Date.now()) {
    const kinds = NL.windows ? Object.entries(NL.windows).map(([k, h]) => ({ k, r: { fromhour: String(h[0]), tohour: String(h[1]) } }))
      : [{ k: null, r: { fromhour: String(W.start), tohour: String(W.end) } }];
    const today = todayIso(), out = [];
    for (let d = -1; d <= 2; d++) {
      const iso = shift(today, d);
      if (iso < W.from || iso > W.to) continue;
      for (const { k, r } of kinds) { const w = P.ruleWindow(r, iso); if (+w.end > now) out.push({ iso, kind: k, r, start: w.start, end: w.end, n: P.nightOf(iso), on: P.nightApplies(r, iso) }); }
    }
    return out.sort((a, b) => a.start - b.start);
  }
  // Tonight, as the plate says it: 'on' (the City called it on), 'pending' (Sherbrooke's ban until the City lifts it: shown on),
  // 'lifted', 'none' (nothing declared or closed), 'paused' (by hand), 'before' or 'over' the season
  function nightModel(now = Date.now()) {
    const st = P.getWinter(), today = todayIso();
    if (st.state === 'paused') return { mode: 'paused', st };
    if (today > W.to) return { mode: 'over' };
    if (today < shift(W.from, -1)) return { mode: 'before' };
    const xs = ahead(now);
    if (NL.windows) {   // Ottawa: the next declared window within a day and a half
      const on = xs.filter((x) => x.on && x.n.state === 'on' && +x.start - now < 36 * 36e5);
      return on.length ? { mode: 'on', x: on[0], then: on[1] || null } : { mode: 'none' };
    }
    const x = xs[0];
    if (!x) return { mode: 'over' };
    const s = x.n.state;
    return { mode: s === 'on' ? 'on' : s === 'lifted' ? 'lifted' : s === 'pending' || s === 'default' ? 'pending' : 'none', x, next: xs[1] || null };
  }
  // Another night's call, after "Tomorrow night: " (Sherbrooke)
  const nightWords = (x, now) => (x.n.state === 'on' ? 'ban in effect' : x.n.state === 'lifted' ? 'lifted'
    : decided(x, now) ? 'no notice yet' : `decision around ${clockText(NL.decides)}`);
  function nightPlate(el) {
    const m = nightModel(), now = Date.now();
    if (m.mode === 'over') { el.hidden = true; legend(true); return; }
    const light = (pill, text) => { el.className = 'wplate'; el.innerHTML = `<span class="wpill">${esc(pill)}</span><div class="wh">${esc(DNAME)}</div><div class="ws">${esc(text)}</div>`; };
    if (m.mode === 'paused') light('Paused', (typeof m.st.reason === 'string' && m.st.reason.trim()) || `${CITY} paused it.`);
    else if (m.mode === 'before') light('Not in season', `From ${longDay(W.from)} to ${longDay(W.to)}.`);
    else if (m.mode === 'lifted') light('Lifted tonight', NL.lifted || '');
    else if (m.mode === 'none') {
      const x = NL.windows ? null : m.x;
      light(NL.windows ? 'Not in effect' : x && !decided(x, now) ? 'No closure yet' : 'None posted', `${NL.none || ''} ${NL.call || ''}${offDay(x) ? ' ' + NL.offDays : ''}`.trim());
    } else {
      const x = m.x, w = whenOf(x.start, now), hrs = nightHours(x.r), waiting = m.mode === 'pending' && !decided(x, now);
      let kick, head, sub, side = '';
      if (NL.windows) {   // "Tonight · Thu Jan 15" / "OVERNIGHT ban" / "No parking 7 PM to 7 AM"
        kick = `${w === 'now' ? 'Now' : cap(w)} · ${wd(x.iso)} ${md(x.iso)}`;
        head = `<span>${esc(cap(x.kind))}</span> ban`;
        sub = `No parking ${hrs}`;
        if (m.then) side = `Then: ${m.then.kind} ban ${whenOf(m.then.start, now)}`;
      } else {            // "Tonight · Tue Dec 8 into Wed Dec 9" / "Ban IN EFFECT", "Zones A AND C are closed", "Decision AROUND 4 PM"
        kick = `${w === 'now' ? 'Now' : 'Tonight'} · ${nightLabel(x)}`;
        const z = NL.zones && (x.n.zones || NL.zones);
        head = waiting ? `Decision <span>around ${esc(clockText(NL.decides))}</span>`
          : z ? `${z.length > 1 ? 'Zones' : 'Zone'} <span>${esc(andList(z))}</span> ${z.length > 1 ? 'are' : 'is'} closed` : 'Ban <span>in effect</span>';
        sub = waiting ? `Until the City lifts it, no parking ${hrs}` : m.mode === 'pending' ? `No notice lifting it yet: no parking ${hrs}` : `No parking ${hrs}`;
        if (z) { const open = NL.zones.filter((q) => !z.includes(q)); if (open.length) side = `Open: ${zonesText(open)}`; }
        else if (m.next) side = `Tomorrow night: ${nightWords(m.next, now)}`;
      }
      el.className = 'wplate on';
      el.innerHTML = `<div class="wpk">${esc(kick)}</div><div class="wh">${head}</div><div class="ws"><span>${esc(sub)}</span>${side ? `<b>${esc(side)}</b>` : ''}</div>`;
    }
    el.hidden = false;
    // the dashed line in the legend while some curb may have nothing tonight
    legend(m.mode === 'pending' || (m.mode === 'on' && (!NL.zones || (m.x.n.zones || NL.zones).length === NL.zones.length)));
  }
  // What the City said of a night, for a sheet's note: its own words, else its terms from city.json
  function callNote(x, now = Date.now()) {
    const n = x.n;
    if (n.state === 'on') return n.words ? `The City: "${n.words}"` : NL.zones ? `${CITY} closed ${zonesText(n.zones || NL.zones)} for the night.` : NL.why || `${CITY} declared a ${DNAME}.`;
    if (n.state === 'pending' || n.state === 'default') return decided(x, now) ? `No notice lifting the ban for tonight yet. ${NL.call || ''}`.trim() : NL.call || '';
    return n.state === 'lifted' ? NL.lifted || '' : `${NL.none || ''} ${NL.call || ''}`.trim();
  }
  // A side's night in a line: "Zone A: closed tonight, 1 to 7 AM.", "Ban in effect tonight, midnight to 7 AM.", "Overnight ban
  // tonight, 7 PM to 7 AM.", "Zone B: open tonight.", "Lifted tonight."
  function cardLine(soon, zone, now = Date.now()) {
    const z = zone.length ? zoneWord(zone) + ': ' : '';
    if (soon) {
      const iso = isoOfNs(soon.ns), x = { iso, n: P.nightOf(iso), start: soon.ns.start }, hrs = nightHours(soon.row), w = whenOf(soon.ns.start, now);
      if (NL.windows) return `${cap(P.windowName(soon.row) || 'parking')} ban ${w}, ${hrs}.`;
      if (NL.zones) return `${z}closed ${w}, ${hrs}.`;
      if (x.n.state === 'on' || decided(x, now)) return `Ban in effect ${w}, ${hrs}.`;
      return `Decision around ${clockText(NL.decides)}: until then, no parking ${hrs}.`;
    }
    if (NL.windows) return 'No ban declared.';
    if (NL.zones) return `${z}open tonight.`;
    return 'Lifted tonight.';
  }
  // Both sides of the block as cards: the side tapped first, then the one across the street
  function nightCards(group, active) {
    const now = Date.now();
    const rows = group.sides.map((s) => ({ s, ws: P.winterSide(s.rows), soon: sideSoon(s.rows) })).filter((x) => x.ws)
      .sort((a, b) => (a.s === active ? -1 : b.s === active ? 1 : 0));
    // over the cards: "Right now" during a window (or, in Ottawa, with nothing declared), else when the soonest one starts
    const first = rows.map((x) => x.soon).filter(Boolean).sort((a, b) => a.ns.start - b.ns.start)[0], fw = first && whenOf(first.ns.start, now);
    const label = !first ? (NL.windows ? 'Right now' : 'Tonight') : fw === 'now' ? 'Right now' : cap(fw);
    const html = rows.map(({ s, soon }) => {
      const here = s === active, w = soon && whenOf(soon.ns.start, now);
      const badge = soon ? `<div class="wbadge now">${w === 'now' ? 'Now' : esc(cap(w))}<br>${esc(nightHours(soon.row))}</div>`
        : `<div class="wbadge ok">OK<br>${NL.windows ? 'now' : 'tonight'}</div>`;
      const tap = here ? '' : ` tap" data-side="${esc(s.key)}" role="button" tabindex="0" aria-label="Switch to the ${esc(s.blockside || 'other')} side`;
      return `<div class="srow wcard${tap}">${badge}<div class="smeta"><div class="wcn">${esc(sideLabel(s))} · ${here ? 'where you are' : 'across the street'}</div>`
        + `<div class="wcx">${esc(cardLine(soon, zoneOfRows(s.rows), now))}</div></div></div>`;
    }).join('');
    return `<div class="sideslbl">${esc(label)}</div><div class="sides">${html}</div>`;
  }
  function nightSheet(group, active) {
    calWinter = false; calBan = null;
    if (!P.winterSide(active.rows)) return null;
    const now = Date.now(), soon = sideSoon(active.rows), zone = zoneOfRows(active.rows);
    const lead = `${sideLabel(active)}${zone.length ? ' · ' + zoneWord(zone) : ''}`;
    const out = { sides: nightCards(group, active) };
    // a window that applies within the day: the page's verdict for it ("Park until 1AM"), "No parking" during it, its hours on
    // the schedule line, the City's call in the note, a calendar event for it
    if (soon) {
      const { ns, row } = soon, during = inWin(ns, now), iso = isoOfNs(ns);
      if (during) Object.assign(out, { vClass: 'now', kicker: 'No parking', head: 'Until ' + clockText(ns.toH) });
      out.sched = `<div class="asched ${during ? 'red' : relPhrase(ns).cls}">${esc(`${lead} · no parking ${nightHours(row)}, ${whenOf(ns.start, now)}`)}</div>`;
      out.note = `<p class="wnp">${esc(callNote({ iso, n: P.nightOf(iso), start: ns.start }, now))}</p>`;
      calBan = nightHours(row);
      return out;
    }
    // nothing tonight: OK to park, and why
    const x = NL.windows ? null : ahead(now)[0];
    let line, note;
    if (NL.windows) { line = 'no ban declared'; note = `${NL.none || ''} ${NL.call || ''}`.trim(); }
    else if (x && x.n.state === 'lifted') { line = 'lifted tonight'; note = NL.lifted || ''; }
    else if (x && x.n.state === 'on') { line = 'open tonight'; note = `${CITY} closed ${zonesText(x.n.zones || NL.zones || [])} for the night. This street is in ${zonesText(zone)}.`; }
    else { line = 'no closure tonight'; note = `${NL.none || ''} ${NL.call || ''}${offDay(x) ? ' ' + NL.offDays : ''}`.trim(); }
    return { ...out, vClass: 'ok', kicker: NL.windows ? 'Right now' : 'Tonight', head: 'OK to park', noCal: true,
      sched: `<div class="asched green">${esc(`${lead} · ${line}`)}</div>`, note: note ? `<p class="wnp">${esc(note)}</p>` : '' };
  }
  function nightTip(group, side) {
    if (!P.winterSide(side.rows) || (side.ns && side.row && !P.isWinterRule(side.row))) return null;
    const now = Date.now(), soon = sideSoon(side.rows), zone = zoneOfRows(side.rows), during = !!soon && inWin(soon.ns, now);
    const head = soon ? (during ? 'No parking until ' + clockText(soon.ns.toH) : `No parking ${whenOf(soon.ns.start, now)}`) : NL.windows ? 'OK to park' : 'OK tonight';
    return `<div class="tip-head">${esc(head)}</div>
    <div class="tip-where">${fmtRange(group.cnn)}${esc(group.corridor || 'This block')} <span class="blk">· ${esc(fmtLimits(group.limits))}</span></div>
    <div class="tip-side">${esc(`${sideLabel(side)}${zone.length ? ' · ' + zoneWord(zone) : ''} · both sides`)}</div>
    <div class="tip-next ${soon ? (during ? 'red' : relPhrase(soon.ns).cls) : 'green'}">${esc(cardLine(soon, zone, now))}</div>
    <div class="tip-cta">Click for details &amp; alerts</div>`;
  }
  // What a street's alert does: "one alert each night the City closes zone A"
  function nightAlertWords(rules) {
    const z = P.zonesOf((rules || []).find((r) => r && r.zone) || {});
    if (NL.zones) return `You get one alert each night the City closes ${z.length ? z.map((q) => 'zone ' + q).join(' or ') : 'your zone'}`;
    if (NL.default === 'on') return `You get one alert each night the City keeps the ban, after its ${clockText(NL.decides || 16)} notice`;
    return 'You get one alert for each ban the City declares, with its hours';
  }
  // The Sweep alerts panel's line for a saved side: its night when one applies within the day, else what the alert waits for
  function nightAp(x) {
    const a = x && x.armNs, rows = ((x && x.rows) || []).filter(P.isWinterRule);
    if (!a || !x.spot || !rows.length) return null;
    const iso = `${a.y}-${pad2(a.mo)}-${pad2(a.da)}`;
    const on = rows.some((r) => Array.isArray(r.dates) && r.dates.includes(iso) && Math.abs(a.fromH - toHours(r.fromhour)) < 1e-6 && P.nightApplies(r, iso));
    if (on && +a.start - Date.now() < 864e5) return `<div class="ap-next ${inWin(a) ? 'red' : relPhrase(a).cls}">No parking ${esc(banWhen(a))}</div>`;
    return `<div class="ap-next amber">${esc(cap(nightAlertWords(rows).replace(/^You get /, '')))}</div>`;
  }
  // What changes the page's look: each coming window's call and where it stands (a day ahead, 3 hours ahead, under way)
  function nightKey(now = Date.now()) {
    const m = nightModel(now), stage = (x) => (now < x.start - 864e5 ? 0 : now < x.start - 3 * 36e5 ? 1 : now < +x.start ? 2 : now < +x.end ? 3 : 4);
    return m.mode + '|' + ahead(now).slice(0, 4).map((x) => `${x.iso}${x.kind || ''}${x.n.state}${x.on ? 1 : 0}${stage(x)}${decided(x, now) ? 'd' : ''}`).join(',');
  }

  /* ---- A side closed for a week at a time (city.json winter.weekly: Duluth, all year; owner pick 2026-12-14, "Weekly view"). The
     City's calendar names each Monday to Sunday week ODD or EVEN: park on that side. Sunday 4 to 8 PM both sides are legal (the
     changeover); from 8 PM the other side is closed until 4 PM the next Sunday (lib/city.js weekAt and weekSide, always from the
     calendar's lists, never a date's parity). The plate names this week's side and the switch; a side closed this week is red
     ("No parking until Sun 4 PM"), the open one green ("Park until Sun 8 PM"); in the changeover the side that closes at 8 PM is
     amber ("Move by 8 PM tonight"), the coming week's green, and the plate names the coming week's side. The citywide view draws
     quiet lines (one side of every block is always closed). One alert a week, Sunday at 3 PM, for a watched side that closes that
     evening (lib/notify-core.js weeklyPlan).
     A daily city (city.json winter.daily: Syracuse; owner pick 2026-12-14, "the daily view") runs the same branch in a day's
     words: the period from 6 PM to 6 PM the next day, named by its date's parity, no changeover. The plate "Today until 6 PM:
     park on the odd side" / "From 6 PM: the even side" ("Until 6 PM tomorrow" from 6 PM); the closed side red, "No parking until
     6 PM", the open one green, "Park until 6 PM"; one push at 5 PM the day a watched side closes. ---- */
  const SWITCH = WK ? hoursText(WK.from, WK.to) : '';   // "4 to 8 PM"
  // The week now and what the City's switch says of it: 'week' and 'change' (in effect), 'paused', 'waiting', 'before' or
  // 'over' (the calendar ran out). Worked out once a minute: the citywide view asks once per block.
  let wkMemo = null;
  function weekModel() {
    const k = Math.floor(Date.now() / 6e4), st = P.getWinter();
    if (!wkMemo || wkMemo.k !== k || wkMemo.st !== st) {
      const week = P.weekAt(new Date()), today = todayIso();
      const mode = st.state === 'paused' ? 'paused' : st.state !== 'on' || today < st.from ? 'waiting' : week.state;
      wkMemo = { k, st, week, today, mode, on: mode === 'week' || mode === 'change' };
    }
    return wkMemo;
  }
  const weekOn = () => weekModel().on;
  // A side's week: its weekly rule's Sundays as lib/city.js weekSide reads them now, { ws, closed, next }; null without one
  const sideWeek = (rows) => { const ws = P.winterSide(rows); return ws ? { ws, ...P.weekSide(ws.rules.flatMap((r) => r.dates), new Date()) } : null; };
  // Does the side close at 8 PM tonight, the changeover under way?
  const closesTonight = (sw, m) => m.mode === 'change' && !!sw.next && sw.next.iso === m.week.change.iso;
  // A Sunday from today: 'today', 'Sun' (this week), 'next Sun' (a week on), else 'Sun Dec 27'; and its hour in words: "Sun 8 PM",
  // "8 PM tonight", "4 PM today", "next Sun 4 PM"; with its date: "Sun Dec 20, 8 PM"
  const sunWord = (iso, today) => { const d = Math.round((Date.parse(iso) - Date.parse(today)) / 864e5); return d <= 0 ? 'today' : d < 7 ? 'Sun' : d === 7 ? 'next Sun' : `Sun ${md(iso)}`; };
  const atWords = (iso, h, today) => { const w = sunWord(iso, today), c = clockText(h); return w === 'today' ? `${c} ${toHours(h) >= 17 ? 'tonight' : 'today'}` : `${w} ${c}`; };
  const atDate = (iso, h) => `${wd(iso)} ${md(iso)}, ${clockText(h)}`;
  // a daily city's: days from today, and an hour by them: "6 PM" today, "6 PM tomorrow", "Sat 6 PM" within the week, else
  // "Oct 31, 6 PM"; in the sheet's big head (dayHead) tomorrow is its weekday, "Thu 6 PM", one line on a phone as the core's
  // "Tue 9AM" (no "TOMORROW" alone on a line). The dates a side closes from, by their parity, and the season its sign may give
  // ("November 1 to April 1", city.json winter.daily.season) when its dates skip a month or more
  const dayGap = (iso, today) => Math.round((Date.parse(iso) - Date.parse(today)) / 864e5);
  const dayAt = (iso, h, today) => { const d = dayGap(iso, today), c = clockText(h); return d <= 0 ? c : d === 1 ? `${c} tomorrow` : d < 7 ? `${wd(iso)} ${c}` : `${md(iso)}, ${c}`; };
  const dayHead = (iso, h, today) => (dayGap(iso, today) === 1 ? `${wd(iso)} ${clockText(h)}` : dayAt(iso, h, today));
  const inSeason = (ws) => { const d = ws.rules.flatMap((r) => r.dates || []).sort();
    return d.some((x, i) => i && Date.parse(x) - Date.parse(d[i - 1]) > 31 * 864e5) ? WK.season || 'in season' : null; };
  const dayRule = (ws) => { const s = inSeason(ws), at = clockText(WK.to);
    return `from ${at} on ${ws.parity ? other(ws.parity) : 'its'} dates to ${at} the next day${s ? `, ${s}` : ''}`; };
  // the weeks a side is closed, in the calendar's words: "EVEN weeks" for the odd side
  const closedWeeks = (ws) => (ws.parity ? `${other(ws.parity).toUpperCase()} weeks` : 'the weeks listed');
  // a countdown to an instant, as the page's facts say it: "in 4 days", "tomorrow", "in 5 hr"
  const countTo = (t) => { const p = P.core.parts(t); return P.core.countdown({ start: t, y: p.y, mo: p.mo, da: p.da }, new Date()); };
  /* What a side does while the rule is in effect, in each place's words: the verdict (v, kicker, head), its color (cls), the card
     (badge, line), the hover card's head (tip), the schedule line (sched) and the other side's fact (short). */
  function weekWords(sw, m) {
    if (HALF) return halfWords(sw, m);
    if (DAILY) return dayWords(sw, m);
    const t = m.today, to = clockText(WK.to);
    if (sw.closed) {
      const until = atWords(sw.closed.next, WK.from, t);
      return { v: 'now', cls: 'red', kicker: 'No parking until', head: until, badge: 'No parking<br>this week', short: 'Closed',
        line: `Closed until ${until}, then OK for a week.`, sched: `no parking ${atDate(sw.closed.iso, WK.to)} to ${atDate(sw.closed.next, WK.from)}` };
    }
    if (!sw.next) return { v: 'ok', cls: 'green', kicker: 'This week', head: 'OK to park', badge: 'OK<br>this week', short: 'Open',
      line: `OK. ${CITY}'s calendar lists no later week.`, sched: `OK, ${CITY}'s calendar lists no later week` };
    const sched = `OK until ${atDate(sw.next.iso, WK.to)}, then no parking to ${atDate(sw.next.next, WK.from)}`;
    if (closesTonight(sw, m)) return { v: 'soon', cls: 'amber', kicker: 'Move by', head: `${to} tonight`, badge: `OK<br>to ${to}`, short: `Open to ${to}`,
      line: `OK until ${to} tonight, then closed for a week.`, sched };
    const at = atWords(sw.next.iso, WK.to, t);
    return { v: 'ok', cls: 'green', kicker: 'Park until', head: at, badge: m.mode === 'change' ? 'OK<br>all week' : 'OK<br>this week', short: 'Open',
      line: m.mode === 'change' ? `OK now and all week, until ${at}.` : `OK until ${at}, then closed for a week.`, sched };
  }
  // A daily city's side (Syracuse): closed until 6 PM (today, tomorrow, or Saturday after the 31st and the 1st), or open until
  // its next closing, which a seasonal side's sign may put months off
  function dayWords(sw, m) {
    const t = m.today, at = WK.to;
    if (sw.closed) {
      const until = dayAt(sw.closed.next, at, t), back = sw.next && dayAt(sw.next.iso, at, t);
      return { v: 'now', cls: 'red', kicker: 'No parking until', head: dayHead(sw.closed.next, at, t), badge: 'No parking<br>now', short: 'Closed',
        line: `Closed until ${until}${back ? `, then OK until ${back}` : ''}.`, sched: `no parking ${atDate(sw.closed.iso, at)} to ${atDate(sw.closed.next, at)}` };
    }
    if (!sw.next) return { v: 'ok', cls: 'green', kicker: 'Now', head: 'OK to park', badge: 'OK<br>now', short: 'Open',
      line: 'OK. This map lists no later date for this side.', sched: 'OK, this map lists no later date for this side' };
    const until = dayAt(sw.next.iso, at, t), season = inSeason(sw.ws);
    return { v: 'ok', cls: 'green', kicker: 'Park until', head: dayHead(sw.next.iso, at, t), badge: 'OK<br>now', short: 'Open',
      line: `OK until ${until}, then closed until ${dayAt(sw.next.next, at, t)}.${season ? ` Odd/even here ${season}; the posted sign wins.` : ''}`,
      sched: `OK until ${atDate(sw.next.iso, at)}, then no parking to ${atDate(sw.next.next, at)}` };
  }
  /* Buffalo's half weeks (HALF; owner pick 2026-12-14, "the half-week view"): sides switch Monday and Thursday at 6 PM, and a
     block's tickets say which side closes from Monday. The plate "BUFFALO · ALTERNATE PARKING" / "Sides switch Mon and Thu at
     6 PM" / "Next switch: Thu 6 PM"; the closed side red, "No parking until Thu 6 PM", the open one green, "Park until Thu
     6 PM", never amber; one push at 5 PM the day a watched side closes. A switch in words: "6 PM today", "6 PM tomorrow",
     "Thu 6 PM", "next Mon 6 PM" a week on; a side's rule, "from 6 PM Monday to 6 PM Thursday"; the plate's "Mon and Thu". */
  const DAYNAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dowOf = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
  const halfAt = (iso, today) => { const d = dayGap(iso, today), c = clockText(WK.to);
    return d <= 0 ? `${c} today` : d === 1 ? `${c} tomorrow` : d < 7 ? `${wd(iso)} ${c}` : d === 7 ? `next ${wd(iso)} ${c}` : `${wd(iso)} ${md(iso)}, ${c}`; };
  // the weekdays a side's closings run between, from its first listed date: ['Monday', 'Thursday'], null without dates
  const halfSpan = (ws) => { const first = ws.rules.flatMap((r) => r.dates || [])[0]; return first ? [DAYNAME[dowOf(first)], DAYNAME[dowOf(WK.next(first))]] : null; };
  const halfRule = (ws) => { const s = halfSpan(ws), at = clockText(WK.to); return s ? `from ${at} ${s[0]} to ${at} ${s[1]}` : 'as posted'; };
  const halfBadge = (ws) => { const s = halfSpan(ws); return s ? `${s[0].slice(0, 3)}<br>to ${s[1].slice(0, 3)}` : 'Listed<br>days'; };   // "Mon<br>to Thu"
  const halfDays = () => `${WK.days.map((d) => WD[d]).join(' and ')} at ${clockText(WK.to)}`;
  function halfWords(sw, m) {
    const t = m.today, at = WK.to;
    if (sw.closed) {
      const until = halfAt(sw.closed.next, t), back = sw.next && halfAt(sw.next.iso, t);
      return { v: 'now', cls: 'red', kicker: 'No parking until', head: until, badge: 'No parking<br>now', short: 'Closed',
        line: `Closed until ${until}${back ? `, then OK until ${back}` : ''}.`, sched: `no parking ${atDate(sw.closed.iso, at)} to ${atDate(sw.closed.next, at)}` };
    }
    if (!sw.next) return { v: 'ok', cls: 'green', kicker: 'Now', head: 'OK to park', badge: 'OK<br>now', short: 'Open',
      line: 'OK. This map lists no later switch for this side.', sched: 'OK, this map lists no later switch for this side' };
    const until = halfAt(sw.next.iso, t);
    return { v: 'ok', cls: 'green', kicker: 'Park until', head: until, badge: 'OK<br>now', short: 'Open',
      line: `OK until ${until}, then closed until ${halfAt(sw.next.next, t)}.`,
      sched: `OK until ${atDate(sw.next.iso, at)}, then no parking to ${atDate(sw.next.next, at)}` };
  }
  // A Buffalo side that is also on a bus route (Berkshire Ave): the night ban's next window, and its line as the page words it
  const busNext = (rows) => { let best = null; for (const r of rows || []) if (!P.isWinterRule(r)) { const n = nextSweep(r); if (n && (!best || +n.start < +best.start)) best = n; } return best; };
  const busLine = (ns) => { const rp = relPhrase(ns, true); return `<div class="asched ${rp.cls}">${esc(`${sweepWords(ns, new Date()).win} · no parking${rp.rel ? ' · ' + rp.rel : ''}`)}</div>`; };
  // While it isn't in effect: a pill and a sentence
  function weekNotYet(m) {
    if (HALF && m.mode === 'paused') return { pill: 'Paused', text: (typeof m.st.reason === 'string' && m.st.reason.trim()) || `${CITY} paused alternate parking. Park on either side until it starts again; your alerts start again with it.` };
    if (HALF && m.mode === 'over') return { pill: 'No switches listed', text: `This map lists the switches through ${longDay(m.week.iso)}. The posted sign has the side.` };
    if (HALF) return { pill: 'Not in effect yet', text: 'This map shows each side once alternate parking starts.' };
    if (DAILY && m.mode === 'paused') return { pill: 'Paused', text: (typeof m.st.reason === 'string' && m.st.reason.trim()) || `${CITY} paused odd/even parking. Park on either side until it starts again; your alerts start again with it.` };
    if (DAILY && m.mode === 'over') return { pill: 'No dates listed', text: `This map lists the days through ${longDay(m.week.iso)}. The posted sign has the side.` };
    if (DAILY) return { pill: 'Not in effect yet', text: 'This map shows each day\'s side once odd/even parking starts.' };
    if (m.mode === 'paused') return { pill: 'Paused', text: (typeof m.st.reason === 'string' && m.st.reason.trim()) || `${CITY} paused alternate side parking. Park on either side until it starts again; your alerts start again with it.` };
    if (m.mode === 'over') return { pill: 'No weeks listed', text: `This map lists ${CITY}'s weeks through ${longDay(m.week.change.iso)}. Check the City's calendar for the side to park on.` };
    return { pill: 'Not in effect yet', text: `This map shows each week's side once ${CITY}'s calendar starts.` };
  }
  // The map: red closed this week, green open, amber for the side that closes at 8 PM during the changeover; dashed while not in effect
  function weekStatus(r) {
    const m = weekModel();
    if (!m.on) return { rank: 1, color: getCSS('--winter-dash') };
    const sw = P.weekSide(r.dates, new Date());
    return sw.closed ? { rank: 5, color: getCSS('--red') } : closesTonight(sw, m) ? { rank: 4, color: getCSS('--amber') } : { rank: 2, color: getCSS('--green') };
  }
  // The hover card's color, as the map's (the page's own reads the side's next closing, a week or two off)
  const tipClass = (side) => { if (SEQ) return seqTipClass(side);
    const sw = WEEKLY && sideWeek(side.rows); if (!sw) return null;
    const v = weekOn() ? weekWords(sw, weekModel()).v : 'soon';
    // a Buffalo side on a bus route too: the stricter of the two, as the map's color
    if (HALF && v !== 'now' && side.rows.some((r) => !P.isWinterRule(r))) { const b = verdictClass(busNext(side.rows)); if (b === 'now' || (b === 'soon' && v === 'ok')) return b; }
    return v; };
  // Both sides as cards: the side tapped first, then the one across the street
  function weekCards(group, active, m) {
    const on = m.on;
    const sides = group.sides.map((s) => ({ s, sw: sideWeek(s.rows) })).filter((x) => x.sw).sort((a, b) => (a.s === active ? -1 : b.s === active ? 1 : 0));
    const html = sides.map(({ s, sw }) => {
      const here = s === active, w = on ? weekWords(sw, m) : null;
      const badge = on ? `<div class="wbadge ${w.v}">${w.badge}</div>` : HALF ? `<div class="wbadge wait">${halfBadge(sw.ws)}</div>`
        : DAILY ? `<div class="wbadge wait">${esc(sw.ws.parity ? other(sw.ws.parity) : 'its')}<br>dates</div>`
        : `<div class="wbadge wait">${esc(closedWeeks(sw.ws)).replace(' ', '<br>')}</div>`;
      const text = on ? w.line : HALF ? `Closed ${halfRule(sw.ws)}.` : DAILY ? `Closed ${dayRule(sw.ws)}.` : `Closed in ${closedWeeks(sw.ws)}, Sunday ${clockText(WK.to)} to the next Sunday ${clockText(WK.from)}.`;
      const tap = here ? '' : ` tap" data-side="${esc(s.key)}" role="button" tabindex="0" aria-label="Switch to the ${esc(s.blockside || 'other')} side`;
      return `<div class="srow wcard${tap}">${badge}<div class="smeta"><div class="wcn">${esc(sideName(sw.ws, s))} · ${here ? 'where you are' : 'across the street'}</div>`
        + `<div class="wcx">${esc(text)}</div></div></div>`;
    }).join('');
    return `<div class="sideslbl">${!on ? 'Both sides' : DAILY || HALF ? 'Now' : m.mode === 'change' ? 'Changeover' : 'This week'}</div><div class="sides">${html}</div>`;
  }
  /* The sheet: the verdict, the facts (this week's side, the switch, the fine, the other side), the schedule line with its
     dates, both sides' cards; a calendar event for the side's next closing (the page's own, armed at its 8 PM) */
  function weekSheet(group, active) {
    calWinter = false; calBan = null;
    const sw = sideWeek(active.rows);
    if (!sw) return null;
    const m = weekModel(), name = sideName(sw.ws, active);
    const out = { sides: weekCards(group, active, m) };
    if (!m.on) {
      const n = weekNotYet(m);
      return { ...out, vClass: 'soon', kicker: HALF ? 'Alternate parking' : DAILY ? 'Odd/even parking' : 'Alternate side', head: n.pill, noCal: true, note: `<p class="wnp">${esc(n.text)}</p>`,
        sched: `<div class="asched amber">${esc(HALF ? `${name} · no parking ${halfRule(sw.ws)}` : DAILY ? `${name} · no parking ${dayRule(sw.ws)}` : `${name} · no parking in ${closedWeeks(sw.ws)}, Sunday ${clockText(WK.to)} to the next Sunday ${clockText(WK.from)}`)}</div>` };
    }
    const w = weekWords(sw, m), wk = m.week, chg = m.mode === 'change';
    const o = group.sides.filter((s) => s !== active).map((s) => sideWeek(s.rows)).find(Boolean), ow = o && weekWords(o, m);
    const fine = P.cfg && P.cfg.fine;
    const line = `<div class="asched ${w.cls}">${esc(`${name} · ${w.sched}`)}</div>`;
    // A Buffalo side on a bus route too (Berkshire Ave): while this side is open and the night ban comes first, the page's own
    // verdict, facts and line (the ban's) with this side's line under them; else this side's, the ban's line under it. The
    // map's color is the stricter already: the page ranks each rule and keeps the highest.
    const ban = HALF ? busNext(active.rows) : null;
    if (ban && !sw.closed && (!sw.next || +ban.start < +sw.next.start)) return { sides: out.sides, note: line };
    Object.assign(out, { vClass: w.v, kicker: w.kicker, head: w.head, sched: line + (ban ? busLine(ban) : ''),
      facts: [...(HALF ? [] : [DAILY ? ['Park on', `${cap(wk.park)} side`, ''] : chg ? [`From ${clockText(WK.to)}`, wk.next ? `${cap(wk.next.park)} side` : 'Not posted', ''] : ['This week', `${cap(wk.park)} side`, '']]),
        DAILY || HALF ? ['Switch', countTo(wk.change.start), ''] : chg ? ['Ends', countTo(wk.change.end), 'amber'] : ['Switch', countTo(wk.change.start), +wk.change.start - Date.now() < 864e5 ? 'amber' : ''],
        ...(fine ? [['Fine', fine, '']] : []), ...(ow ? [['Other side', ow.short, ow.cls]] : [])] });
    calWeek = !!sw.next;
    return out;
  }
  function weekTip(group, side) {
    const sw = sideWeek(side.rows);
    if (!sw) return null;
    const m = weekModel(), on = m.on, w = on && weekWords(sw, m), n = !on && weekNotYet(m);
    return `<div class="tip-head">${esc(on ? `${w.kicker} ${w.head}` : `${HALF ? 'Alternate parking' : DAILY ? 'Odd/even' : 'Alternate side'} · ${n.pill.toLowerCase()}`)}</div>
    <div class="tip-where">${fmtRange(group.cnn)}${esc(group.corridor || 'This block')} <span class="blk">· ${esc(fmtLimits(group.limits))}</span></div>
    <div class="tip-side">${esc(sideName(sw.ws, side))} · closed ${esc(HALF ? halfRule(sw.ws) : DAILY ? dayRule(sw.ws) : `in ${closedWeeks(sw.ws)}`)}</div>
    <div class="tip-next ${on ? w.cls : 'amber'}">${esc(on ? w.line : n.text)}</div>
    <div class="tip-cta">Click for details &amp; alerts</div>`;
  }
  // When a side's Sunday alert comes (lib/notify-core.js weeklyPlan): "Sun Dec 20, 3 PM", or "today from 3 PM" that day
  const alertAtWords = (c, today) => (DAILY || HALF ? (dayGap(c.iso, today) <= 0 ? `today at ${clockText(WK.alert)}` : dayGap(c.iso, today) === 1 ? `tomorrow at ${clockText(WK.alert)}` : atDate(c.iso, WK.alert))
    : sunWord(c.iso, today) === 'today' ? `today from ${clockText(WK.alert)}` : atDate(c.iso, WK.alert));
  // The Sweep alerts panel's lines: when the side closes (or opens) and when its alert comes
  function weekAp(x) {
    const ws = x && x.rows && P.winterSide(x.rows);
    if (!ws || !x.armNs || !x.spot) return null;
    const m = weekModel();
    if (!m.on) return `<div class="ap-next amber">${HALF ? 'Alternate parking' : DAILY ? 'Odd/even' : 'Alternate side'}: ${esc(weekNotYet(m).pill.toLowerCase())}. Alerts start again with it.</div>`;
    const sw = sideWeek(x.rows), w = weekWords(sw, m);
    if (!sw.next) return `<div class="ap-next ${w.cls}">${esc(w.line)}</div>`;
    return `<div class="ap-next ${w.cls}">${esc(sw.closed ? `${w.kicker} ${w.head}` : `Closes ${w.head}`)}</div><div class="ap-ping">${ICONS.bell}<span>${esc(`Pings you ${alertAtWords(sw.next, m.today)}`)}</span></div>`;
  }
  // The toast when a side's alert turns on
  function weekToast(spot) {
    const street = spot.corridor || 'this block', m = weekModel();
    const dates = (spot.rules || []).filter(P.isWinterRule).flatMap((r) => r.dates || []);
    const next = P.weekSide(dates, new Date()).next;
    if (!weekOn() || !next) return `Alert set for ${street}. You get one alert ${DAILY ? 'each day' : HALF ? 'the Monday or Thursday' : 'the Sunday'} your side closes, at ${clockText(WK.alert)}.`;
    return `Alert set for ${street}. We'll ping you ${alertAtWords(next, m.today)}, before this side closes at ${clockText(WK.to)}.`;
  }
  // The car pill (index.html updateCarPill): { t, c, cls } for a car on a side under the weekly rule, else null
  function carPill(rows) {
    if (SEQ) return seqPill(rows);
    const sw = WEEKLY && sideWeek(rows);
    if (!sw || !weekOn() || !(sw.closed || sw.next)) return null;
    const w = weekWords(sw, weekModel());
    return sw.closed ? { t: `${w.kicker} ${w.head}`, c: 'now', cls: 'red' } : { t: `Move by ${w.head}`, c: countTo(sw.next.start).replace(/^in /, ''), cls: w.cls };
  }
  // The sheet's Share texts and the report-a-fix prefill: the rule in the calendar's words; null on other pages
  function shareText(group, side, kind) {
    if (SEQ) return seqShare(group, side, kind);
    const sw = WEEKLY && sideWeek(side.rows);
    if (!sw) return null;
    const rule = HALF ? `no parking ${halfRule(sw.ws)}` : DAILY ? `no parking ${dayRule(sw.ws)}` : `no parking in ${closedWeeks(sw.ws)}, Sunday ${clockText(WK.to)} to the next Sunday ${clockText(WK.from)}`;
    const name = HALF ? 'Alternate parking' : DAILY ? 'Odd/even' : 'Alternate side';
    if (kind === 'report') return `${name}: ${rule}`;
    if (kind === 'parked') return sw.closed ? ` ${name}: no parking on this side until ${atDate(sw.closed.next, WK.from)}.`
      : sw.next ? ` ${name}: move it by ${atDate(sw.next.iso, WK.to)}.` : '';
    return `${group.corridor || 'This block'} (${fmtLimits(group.limits)}), ${sideName(sw.ws, side).toLowerCase()}: ${rule}, ${DAILY || HALF ? 'as posted' : `by ${CITY}'s calendar`}.`;
  }
  // The plate: this week's side and the switch; in the changeover, either side until 8 PM and the coming week's side. Its last
  // words stay together (no one word last line on a phone: "THIS WEEK: PARK ON THE EVEN" / "SIDE" before).
  const nb = (s) => s.replace(/ /g, '\u00a0');
  function weekPlate(el) {
    const m = weekModel(), to = clockText(WK.to);
    if (m.on && HALF) {
      // Buffalo: no side for the whole city (each block's own), so the switch days and the next switch
      el.className = 'wplate on';
      el.innerHTML = `<div class="wpk">${esc(CITY)} · Alternate parking</div>`
        + `<div class="wh">Sides switch <span>${nb(WK.days.map((d) => WD[d]).join(' and '))}</span> ${nb(`at ${to}`)}</div>`
        + `<div class="ws"><span>Next switch: ${nb(halfAt(m.week.change.iso, m.today))}</span></div>`;
    } else if (m.on && DAILY) {
      // Syracuse: the period under way until its 6 PM ("Today until 6 PM", "Until 6 PM tomorrow"), run on while the next allows
      // the same side (from 6 PM on the 31st, the odd side until 6 PM on the 2nd), then the side after it
      const wk = m.week, what = (P.cfg.words && P.cfg.words.what) || 'odd/even parking';
      let end = wk.change.iso;
      while (P.weekOf(end) === wk.park) end = WK.next(end);
      const at = dayAt(end, WK.to, m.today), after = P.weekOf(end);
      el.className = 'wplate on';
      el.innerHTML = `<div class="wpk">${esc(CITY)} · ${esc(cap(what))}</div>`
        + `<div class="wh">${dayGap(end, m.today) <= 0 ? `Today until ${at}` : `Until ${at}`}: park on the <span>${nb(`${wk.park} side`)}</span></div>`
        + `<div class="ws"><span>From ${at}: ${after ? `the ${nb(`${after} side`)}` : `not ${nb('listed yet')}`}</span></div>`;
    } else if (m.on) {
      const wk = m.week, chg = m.mode === 'change';
      el.className = 'wplate on';
      el.innerHTML = `<div class="wpk">${esc(CITY)} · ${chg ? 'Changeover' : 'Alternate side'}</div>`
        + (chg ? `<div class="wh">Either side <span>${nb(`until ${to}`)}</span></div><div class="ws"><span>${wk.next ? `From ${to}: park on the ${nb(`${wk.next.park} side`)}` : `${esc(CITY)} hasn't posted the ${nb('next week')}`}</span></div>`
          : `<div class="wh">This week: park on the <span>${nb(`${wk.park} side`)}</span></div><div class="ws"><span>Switch ${wd(wk.change.iso)} ${md(wk.change.iso)}, ${nb(SWITCH)}</span></div>`);
    } else {
      const n = weekNotYet(m);
      el.className = 'wplate';
      el.innerHTML = `<span class="wpill">${esc(n.pill)}</span><div class="wh">${HALF ? 'Alternate parking' : DAILY ? 'Odd/even parking' : 'Alternate side parking'}</div><div class="ws">${esc(n.text)}</div>`;
    }
    el.hidden = false;
    legend(m.on);
  }
  // What changes the page's look: the mode, the week and the date (the words count Sundays from today)
  const weekKey = () => { const m = weekModel(); return `${m.mode}|${m.week ? m.week.iso : ''}|${m.today}`; };

  /* ---- A declared sequence of days (city.json winter.sequence: Minneapolis's snow emergency; owner pick 2026-12-15, "Day counter").
     When the City declares, each side closes on its own day of the declaration (lib/city.js seqAt; a side's rules name their day,
     row.day): Day 1 from 9 PM to 8 AM the snow emergency routes, both sides; Day 2, 8 AM to 8 PM the next day, the even side of the
     other streets (the parkways, both sides); Day 3, the day after, the odd side. The plate counts the days, "MINNEAPOLIS · SNOW
     EMERGENCY · DAY 2" / "No parking on the even side of non-route streets, 8 AM to 8 PM" / "Day 3 tomorrow: the odd side", over a
     key of the three kinds of side in their colors: "Even side · No parking until 8 PM" (red), "Odd side · Day 3: tomorrow 8 AM to
     8 PM" (amber), "Snow route · Open again since 8 AM" (green). A side is colored by its day's window as the page colors a sweep
     (amber within a day, red from 3 hours before it and during it), green once its day is over, dashed while none is declared:
     then the plate says "No snow emergency" and each side which day it would close. The pushes: one when the City declares, one
     the evening before the side's day (lib/notify-core.js seqPlan). ---- */
  const SQ = P.sequence || [], SNAME = (W && W.name) || 'Snow emergency', sname = SNAME.toLowerCase();
  const NONE = (W && W.none) || `${CITY} hasn't declared a ${sname}.`;
  const dayOf = (r) => (P.isWinterRule(r) && Number(r.day)) || 0;
  // a side's days, in order ([2]), and whether its day k closes both sides of the street (a snow emergency route, a parkway)
  const seqDaysOf = (rows) => [...new Set((rows || []).map(dayOf).filter(Boolean))].sort((a, b) => a - b);
  const bothOn = (rows, k) => (rows || []).some((r) => dayOf(r) === k && (Number(r.flags) & 8));
  // The declaration now, worked out once a minute (the citywide view asks once per block): `on` from it to its last day's end
  let sqMemo = null;
  function seqModel() {
    const k = Math.floor(Date.now() / 6e4), st = P.getWinter();
    if (!sqMemo || sqMemo.k !== k || sqMemo.st !== st) {
      const m = P.seqAt(new Date());
      sqMemo = { ...m, k, st, on: m.state === 'declared' || m.state === 'on', today: todayIso() };
    }
    return sqMemo;
  }
  // an instant's wall clock, "8 AM", and date; day k's hours, "8 AM to 8 PM"; days' hours, once each
  const clk = (t) => { const p = P.core.parts(new Date(t)); return clockText(p.h + p.mi / 60); };
  const isoAt = (t) => { const p = P.core.parts(new Date(t)); return `${p.y}-${pad2(p.mo)}-${pad2(p.da)}`; };
  const hrs = (k) => hoursText(SQ[k - 1].from, SQ[k - 1].to);
  const hrsOf = (ks) => [...new Set(ks.map(hrs))].join(' and ');
  // a window's day from today: "today" ("tonight" from 5 PM), "tomorrow", "Thu", "Thu Dec 17" a week or more on; a time past,
  // "8 AM" today, else "Wed 8 AM"; a start, "at 9 PM" today, else "tomorrow at 8 AM", "Sun at 9 PM"
  function dayWord(t, today) {
    const iso = isoAt(t), d = dayGap(iso, today);
    return d <= 0 ? (P.core.parts(new Date(t)).h >= 17 ? 'tonight' : 'today') : d === 1 ? 'tomorrow' : d < 7 ? wd(iso) : `${wd(iso)} ${md(iso)}`;
  }
  const since = (t, today) => (dayGap(isoAt(t), today) === 0 ? clk(t) : `${wd(isoAt(t))} ${clk(t)}`);
  const startAt = (t, today) => { const w = dayWord(t, today); return `${w === 'today' || w === 'tonight' ? '' : w + ' '}at ${clk(t)}`; };
  /* Day k of the declaration now: its window, its state ('now', 'next', 'done'), the map's color for it (cls: red, amber, green, as
     the page colors a sweep; green once over) and its words in the key: "No parking until 8 PM", "Day 3: tomorrow 8 AM to 8 PM",
     "Open again since 8 AM" */
  function dayState(m, k, now = Date.now()) {
    const d = m.days[k - 1];
    if (now >= +d.end) return { ...d, state: 'done', cls: 'green', words: `Open again since ${since(d.end, m.today)}` };
    if (now >= +d.start) return { ...d, state: 'now', cls: 'red', words: `No parking until ${clk(d.end)}` };
    const h = (+d.start - now) / 36e5;
    return { ...d, state: 'next', cls: h < 3 ? 'red' : h < 24 ? 'amber' : 'green', words: `Day ${k}: ${dayWord(d.start, m.today)} ${clk(d.start)} to ${clk(d.end)}` };
  }
  // a day's color as a verdict's class (the cards' badges, the hover card): red now, amber soon, green ok
  const SEQ_V = { red: 'now', amber: 'soon', green: 'ok' };
  // a side's day that matters now: the one under way, else its next, else its last (over); null for a side without one
  function sideDay(rows, m) {
    const xs = seqDaysOf(rows).map((k) => dayState(m, k));
    return xs.find((x) => x.state === 'now') || xs.find((x) => x.state === 'next') || xs[xs.length - 1] || null;
  }
  // "Day 2", "Days 2 and 3"; "Day 2 of a snow emergency, 8 AM to 8 PM"
  const dayList = (ks) => (ks.length > 1 ? `Days ${ks.slice(0, -1).join(', ')} and ${ks[ks.length - 1]}` : `Day ${ks[0]}`);
  const seqRule = (ks) => `${dayList(ks)} of a ${sname}, ${hrsOf(ks)}`;
  // a side's name: its day's side where that day closes one side ("Even side"), else its compass side ("North side")
  const seqName = (s, ks = seqDaysOf(s.rows)) => (ks.length === 1 && !bothOn(s.rows, ks[0]) && SQ[ks[0] - 1].side ? SQ[ks[0] - 1].side : sideLabel(s));
  // A rule's next window, once a minute per kind of rule (its day and list: the citywide view asks for every block)
  let sqNs = new Map(), sqAt = -1, sqSt = null;
  function seqNs(r) {
    const k = Math.floor(Date.now() / 6e4), st = P.getWinter();
    if (k !== sqAt || st !== sqSt) { sqNs = new Map(); sqAt = k; sqSt = st; }
    const key = `${r.day}|${r.fromhour}|${r.tohour}|${r.dates && r.dates[0]}|${r.dates && r.dates.length}`;
    if (!sqNs.has(key)) sqNs.set(key, nextSweep(r));
    return sqNs.get(key);
  }
  // The map: a day's window colored as a sweep, a hair above a side whose day is over (green), which the side's other list of dates
  // must not win (its rules come twice); dashed while none is declared or once it is over
  function seqStatus(r, ns) {
    if (!seqModel().on) return { rank: 1, color: getCSS('--winter-dash') };
    if (!ns) return { rank: 2, color: getCSS('--green') };
    const st = root.statusFor(ns);
    return { rank: st.rank + 0.1, color: st.color };
  }
  function seqOv(rules, ow) {
    if (!seqModel().on) return { color: getCSS('--winter-dash'), weight: ow, opacity: .9, dashArray: '4 5' };
    let rank = 0, color = getCSS('--gray');
    rules.forEach((r) => { const st = dayOf(r) ? seqStatus(r, seqNs(r)) : root.statusFor(nextSweep(r)); if (st.rank > rank) { rank = st.rank; color = st.color; } });
    return statusOn[rank >= 5 ? 'red' : rank >= 4 ? 'amber' : 'green'] ? { color, weight: ow, opacity: .9, dashArray: null } : null;
  }
  // A side's alert: while its day is coming the page arms that window; before a declaration, during its day or after it, the next
  // window of any listed date, as if declared, so alerts can be on before the City declares (the server sends nothing for it)
  function seqArm(side, now = new Date()) {
    if (side.ns && +side.ns.start > +now) return null;
    let best = null;
    for (const r of side.rows || []) {
      if (!dayOf(r)) continue;
      for (const iso of r.dates || []) { const w = P.ruleWindow(r, iso); if (+w.start > +now) { if (!best || +w.start < +best.w.start) best = { w, r, iso }; break; } }
    }
    if (!best) return null;
    const [y, mo, da] = best.iso.split('-').map(Number);
    return { armNs: { start: best.w.start, end: best.w.end, fromH: toHours(best.r.fromhour), toH: toHours(best.r.tohour), y, mo, da, dow: new Date(Date.UTC(y, mo - 1, da)).getUTCDay() },
      armRow: best.r, sweepingNow: false, waiting: true };
  }
  // Both sides as cards: the side tapped first, then the one across the street
  function seqCards(group, active, m) {
    const sides = group.sides.filter((s) => seqDaysOf(s.rows).length).sort((a, b) => (a === active ? -1 : b === active ? 1 : 0));
    const html = sides.map((s) => {
      const ks = seqDaysOf(s.rows), here = s === active, x = m.on && sideDay(s.rows, m);
      const badge = !x ? `<div class="wbadge wait">${dayList(ks)}</div>` : x.state === 'done' ? '<div class="wbadge ok">Open<br>again</div>'
        : `<div class="wbadge ${SEQ_V[x.cls]}">Day ${x.k}<br>${x.state === 'now' ? 'now' : esc(dayWord(x.start, m.today))}</div>`;
      const line = x ? `${x.words}.` : `Closes on ${seqRule(ks)}${bothOn(s.rows, ks[0]) ? ', both sides' : ''}.`;
      const tap = here ? '' : ` tap" data-side="${esc(s.key)}" role="button" tabindex="0" aria-label="Switch to the ${esc(s.blockside || 'other')} side`;
      return `<div class="srow wcard${tap}">${badge}<div class="smeta"><div class="wcn">${esc(seqName(s, ks))} · ${here ? 'where you are' : 'across the street'}</div>`
        + `<div class="wcx">${esc(line)}</div></div></div>`;
    }).join('');
    return `<div class="sideslbl">${m.on ? 'Right now' : 'Both sides'}</div><div class="sides">${html}</div>`;
  }
  /* The sheet: with no emergency, the day this side would close ("Closes on" / "Day 2"); declared, its day: the page's own verdict
     before it ("Park until Wed 8AM"), "No parking" / "Until 8 PM" during it, "Open again" after it; the facts, the schedule line,
     both sides' cards, and a calendar event while the day is coming */
  function seqSheet(group, active) {
    calWinter = false; calBan = null; calSeq = null;
    const ks = seqDaysOf(active.rows);
    if (!ks.length) return null;
    const m = seqModel(), name = seqName(active, ks), out = { sides: seqCards(group, active, m) };
    const other = group.sides.find((s) => s !== active && seqDaysOf(s.rows).length), oks = other ? seqDaysOf(other.rows) : [];
    if (!m.on) return { ...out, vClass: 'ok', kicker: 'Closes on', head: dayList(ks), noCal: true,
      facts: [['Now', `No ${sname}`, 'green'], ['Closes', `${dayList(ks)}, ${hrsOf(ks)}`, ''], ...(oks.length ? [['Other side', dayList(oks), '']] : [])],
      sched: `<div class="asched amber">${esc(`${name} · no parking on ${seqRule(ks)}${bothOn(active.rows, ks[0]) ? ', both sides' : ''}`)}</div>`,
      note: `<p class="wnp">${esc(NONE)}</p>` };
    const x = sideDay(active.rows, m), ox = other && sideDay(other.rows, m);
    const line = x.state === 'now' ? `no parking until ${clk(x.end)}${bothOn(active.rows, x.k) ? ', both sides' : ''}`
      : x.state === 'next' ? `no parking ${dayWord(x.start, m.today)}, ${clk(x.start)} to ${clk(x.end)}` : `open again since ${since(x.end, m.today)}`;
    Object.assign(out, {
      facts: [[`Day ${x.k}`, hrs(x.k), x.state === 'done' ? '' : x.cls],
        x.state === 'now' ? ['Ends in', countTo(x.end).replace(/^in /, ''), 'red'] : x.state === 'next' ? ['In', countTo(x.start).replace(/^in /, ''), x.cls] : ['Now', 'Open again', 'green'],
        ...(ox ? [['Other side', ox.state === 'now' ? 'Closed' : ox.state === 'done' ? 'Open again' : `Day ${ox.k}`, ox.state === 'now' ? 'red' : ox.state === 'done' ? 'green' : '']] : [])],
      sched: `<div class="asched ${x.cls}">${esc(`${name} · Day ${x.k}: ${line}`)}</div>`,
      note: `<p class="wnp">${esc(`${CITY} declared a ${sname}, Day 1 ${wd(m.from)} ${md(m.from)}. You can park on a street again once it's fully plowed.`)}</p>` });
    if (x.state === 'now') Object.assign(out, { vClass: 'now', kicker: 'No parking', head: 'Until ' + clk(x.end), noCal: true });
    else if (x.state === 'done') Object.assign(out, { vClass: 'ok', kicker: 'Open again', head: 'OK to park', noCal: true });
    else calSeq = { by: clk(x.start), what: `${sname} Day ${x.k}`, desc: `${SNAME} Day ${x.k}: no parking on this side ${hrs(x.k)}, or until it's fully plowed. Move your car.` };
    return out;
  }
  function seqTip(group, side) {
    const ks = seqDaysOf(side.rows);
    if (!ks.length) return null;
    const m = seqModel(), x = m.on && sideDay(side.rows, m);
    const head = !x ? `Closes on ${dayList(ks)}` : x.state === 'next' ? `Park until ${dayWord(x.start, m.today)} ${clk(x.start)}` : x.words;
    const next = !x ? `${hrsOf(ks)}, when the City declares a ${sname}` : x.state === 'next' ? x.words : x.state === 'now' ? `Day ${x.k}: ${hrs(x.k)}` : `Day ${x.k} is over`;
    return `<div class="tip-head">${esc(head)}</div>
    <div class="tip-where">${fmtRange(group.cnn)}${esc(group.corridor || 'This block')} <span class="blk">· ${esc(fmtLimits(group.limits))}</span></div>
    <div class="tip-side">${esc(`${seqName(side, ks)} · ${dayList(ks)} of a ${sname}`)}</div>
    <div class="tip-next ${x ? x.cls : 'amber'}">${esc(next)}</div>
    <div class="tip-cta">Click for details &amp; alerts</div>`;
  }
  const seqTipClass = (side) => { if (!seqDaysOf(side.rows).length) return null; const m = seqModel(), x = m.on && sideDay(side.rows, m);
    return x ? SEQ_V[x.cls] : 'soon'; };
  // The Sweep alerts panel's line for a saved side
  function seqAp(x) {
    const ks = x && x.rows ? seqDaysOf(x.rows) : [];
    if (!ks.length || !x.armNs || !x.spot) return null;
    const m = seqModel(), d = m.on && sideDay(x.rows, m);
    if (d && d.state !== 'done') return `<div class="ap-next ${d.cls}">${esc(d.words)}</div>`;
    return `<div class="ap-next amber">${esc(`${dayList(ks)}: an alert when the City declares a ${sname}${ks[0] > 1 ? `, and the evening before ${dayList(ks)}` : ''}`)}</div>`;
  }
  // The toast when a side's alert turns on
  function seqToast(spot) {
    const street = spot.corridor || 'this block', ks = seqDaysOf(spot.rules || []);
    if (!ks.length) return null;
    const m = seqModel(), d = m.on && sideDay(spot.rules, m);
    if (d && d.state === 'now') return `Alert set for ${street}. ${SNAME} Day ${d.k}: no parking here until ${clk(d.end)}.`;
    if (d && d.state === 'next') return `Alert set for ${street}. ${SNAME} Day ${d.k} here: ${dayWord(d.start, m.today)} ${clk(d.start)} to ${clk(d.end)}.${d.k > 1 ? ' We\'ll remind you the evening before.' : ''}`;
    return `Alert set for ${street}. You get an alert when the City declares a ${sname}${ks[0] > 1 ? `, and one the evening before ${dayList(ks)}` : `: ${dayList(ks)} starts at ${clockText(SQ[ks[0] - 1].from)} that night`}.`;
  }
  // The car pill: its side's day under way or coming
  function seqPill(rows) {
    const m = seqModel(), x = m.on && sideDay(rows, m);
    if (!x || x.state === 'done') return null;
    return x.state === 'now' ? { t: `No parking until ${clk(x.end)}`, c: 'now', cls: 'red' } : { t: `Move by ${clk(x.start)}`, c: countTo(x.start).replace(/^in /, ''), cls: x.cls };
  }
  // The Share texts and the report-a-fix prefill
  function seqShare(group, side, kind) {
    const ks = seqDaysOf(side.rows);
    if (!ks.length) return null;
    const rule = `no parking on ${seqRule(ks)}${bothOn(side.rows, ks[0]) ? ', both sides' : ''}`;
    if (kind === 'report') return `${SNAME}: ${dayList(ks)}, ${hrsOf(ks)}`;
    if (kind === 'parked') { const m = seqModel(), x = m.on && sideDay(side.rows, m);
      return x && x.state === 'next' ? ` ${SNAME} Day ${x.k}: move it by ${wd(isoAt(x.start))} ${clk(x.start)}.` : x && x.state === 'now' ? ` ${SNAME} Day ${x.k}: no parking on this side until ${clk(x.end)}.` : ''; }
    return `${group.corridor || 'This block'} (${fmtLimits(group.limits)}), ${seqName(side, ks).toLowerCase()}: ${rule}.`;
  }
  // The plate: "No snow emergency", or the day counter, its heading and the key of the three kinds of side
  const hiWords = (q) => esc(q.what).replace(esc(q.hi || '\u0000'), (h) => `<span>${h}</span>`);
  function seqPlate(el) {
    const m = seqModel();
    if (!m.on) {
      el.className = 'wplate';
      el.innerHTML = `<span class="wpill">${esc(W.normal || 'Normal parking rules')}</span><div class="wh">No ${esc(sname)}</div><div class="ws">${esc(NONE)}</div>`;
    } else {
      const k = m.day, cur = dayState(m, k), q = SQ[k - 1], nx = SQ[k] && dayState(m, k + 1);
      const sub = cur.state === 'now' ? (nx ? `Day ${k + 1} ${dayWord(nx.start, m.today)}: ${SQ[k].short}` : `Normal parking rules from ${clk(cur.end)}`)
        : `Move off ${q.off} by ${clk(cur.start)}`;
      const order = (x) => (x.state === 'now' ? 0 : x.state === 'next' ? 1 : 2);
      const key = SQ.map((s, i) => ({ s, x: dayState(m, i + 1) }))
        .sort((a, b) => order(a.x) - order(b.x) || (a.x.state === 'done' ? +b.x.end - +a.x.end : +a.x.start - +b.x.start))
        .map(({ s, x }) => `<div class="wkr"><i class="${x.cls}" aria-hidden="true"></i><b>${esc(s.side)}</b><span>${esc(x.words)}</span></div>`).join('');
      el.className = 'wplate on wseq';
      el.innerHTML = `<div class="wpk">${esc(`${CITY} · ${SNAME} · Day ${k}${cur.state === 'now' ? '' : ' ' + startAt(cur.start, m.today)}`)}</div>`
        + `<div class="wh">No parking on ${hiWords(q)}, ${nb(hrs(k))}</div><div class="ws"><span>${esc(sub)}</span></div><div class="wkey">${key}</div>`;
    }
    el.hidden = false;
    legend(m.on);
  }
  // What changes the page's look: the declaration, the date, and each day's state and color
  const seqKey = () => { const m = seqModel(); return `${m.state}|${m.from || ''}|${m.today}|${m.on ? SQ.map((s, i) => { const x = dayState(m, i + 1); return x.state + x.cls; }).join(',') : ''}`; };

  const css = document.createElement('style');
  css.textContent = `
  :root{--winter-dash:#A9A291;--winter-hi:#FFC94A;--winter-pill:#F7E7C5;--winter-sub:#E7DFCC;--winter-kick:#BDB4A0}
  .wplate{pointer-events:auto;background:var(--sign-white);border:2px solid var(--ink);border-radius:12px;padding:14px 16px;
    display:flex;flex-direction:column;align-items:flex-start;gap:5px;box-shadow:4px 4px 0 var(--ink);color:var(--ink)}
  .wplate[hidden]{display:none}
  .wplate .wpill{font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;background:var(--winter-pill);color:var(--amber-text);border-radius:999px;padding:3px 9px}
  .wplate .wh{font-family:'Anton',sans-serif;font-size:24px;line-height:1.05;text-transform:uppercase}
  .wplate .ws{font-size:13px;color:var(--ink-soft);line-height:1.4}
  .wplate.on{background:var(--ink);color:var(--paper);gap:3px;box-shadow:4px 4px 0 rgba(23,21,15,.25)}
  .wplate.on .wpk{font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--winter-kick)}
  .wplate.on .wh{font-size:30px}
  .wplate.on .wh span{color:var(--winter-hi)}
  .wplate.on .ws{color:var(--winter-sub);display:flex;flex-wrap:wrap;gap:4px 12px;width:100%;justify-content:space-between}
  .wplate.on .ws b{color:var(--paper);font-weight:800}
  @media (max-width:767px){body:has(#sheet.open) .wplate{display:none}}
  .lst i.wdash{height:0;border-top:4px dashed var(--winter-dash);border-radius:0;background:transparent}
  .wleg{cursor:default}
  .wnote{margin:9px 0 2px;border:2px solid var(--amber);border-radius:15px;padding:10px 12px;background:rgba(224,138,30,.08)}
  .wnote .wpill{display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;background:var(--winter-pill);color:var(--amber-text);border-radius:999px;padding:2px 8px}
  .wnote .wnh{font-family:'Anton',sans-serif;font-size:18px;line-height:1;text-transform:uppercase;margin:5px 0 3px}
  .wnote p,.wnp{font-size:12px;font-weight:600;color:var(--ink-soft);line-height:1.4;margin:0}
  .wnp{margin:4px 0 2px}
  .wcard .wbadge{flex:none;width:74px;border-radius:8px;color:var(--sign-white);text-align:center;padding:6px 4px;
    font-family:'Anton',sans-serif;font-size:13px;line-height:1.1;text-transform:uppercase}
  .wcard .wbadge.now{background:var(--red)} .wcard .wbadge.ok{background:var(--green-text)} .wcard .wbadge.soon{background:var(--amber-text)}
  .wcard .wbadge.wait{background:var(--winter-pill);color:var(--amber-text)}
  .wcard .wcn{font-size:13.5px;font-weight:800}
  .wcard .wcx{font-size:12.5px;color:var(--ink-soft);margin-top:2px;line-height:1.35}`
  // the Day counter's key (a declared sequence of days only, so every other city's style is as it was)
  + (SEQ ? `
  .wplate.on.wseq .wh{font-size:24px}
  .wplate.on .wkey{display:flex;flex-direction:column;gap:3px;margin-top:6px;width:100%;font-size:12.5px;color:var(--winter-sub);line-height:1.3}
  .wplate.on .wkr{display:flex;align-items:baseline;gap:8px}
  .wplate.on .wkr i{flex:none;width:16px;height:4px;border-radius:2px;align-self:center}
  .wplate.on .wkr i.red{background:var(--red)} .wplate.on .wkr i.amber{background:var(--amber)} .wplate.on .wkr i.green{background:var(--green)}
  .wplate.on .wkr b{flex:none;width:76px;color:var(--paper);font-weight:800}` : '');
  document.head.appendChild(css);

  // Paint once the blocks and the City's switch are in, then again whenever tonight changes (7 AM ends a night) or the
  // City's switch starts: the page itself redraws only when the date changes.
  let shown = '';
  function tick(force) {
    const n = WEEKLY || SEQ ? null : tonight(), k = WEEKLY ? weekKey() : SEQ ? seqKey() : PERNIGHT ? nightKey() : n.iso + (n.enforced ? '+' : '-') + (n.inWindow ? 'w' : '') + (n.day ? 'd' : '');
    if (k === shown && !force) return;
    const first = !shown;
    shown = k; paint();
    if (!first && typeof drawSegments === 'function') { drawSegments(lastRows); if (ovMode) drawOverview(); }
  }
  // A per night city's calls are read again every 5 minutes and when the page comes back into view (the City decides in the
  // afternoon, and a phone keeps a page open for days): a change repaints the plate and the curbs
  const reload = () => P.reloadWinter().then((changed) => { if (changed && shown) tick(true); }).catch(() => {});
  document.addEventListener('DOMContentLoaded', () => {
    P.load().then(() => tick()).catch(() => {}); setInterval(tick, 60e3);
    if (PERNIGHT) { setInterval(reload, 5 * 6e4); document.addEventListener('visibilitychange', () => { if (!document.hidden) reload(); }); }
  });

  root.WINTER = { phase, statusFor, lineStyle, ovStyle, arm, sheet, calTitle, calDesc, tip, apNext, paint, armedToast, tipClass, carPill, shareText };
})(typeof window !== 'undefined' ? window : globalThis);
