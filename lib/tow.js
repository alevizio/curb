// Temporary no-parking and tow-away signs on a San Francisco block (owner pick 2026-12-01, Option A of the research in
// curb-research-2026-11-30/temp-towaway.md): one line on the block sheet when a permit is active or starts within 3 days,
// the details behind its ⓘ. Three DataSF feeds, all CORS-open and read live by the page:
//   sftu-nd43  Parking Signs / Street Space Permits (Public Works): the posted signs themselves, by CNN, with days,
//              hours, side, length. Mostly City crews.
//   8x25-yybr  Temporary Street Closures (SFMTA): special events, shared spaces, special traffic permits, by CNN, with
//              exact start and end times.
//   fxfq-npa9  Public Works Permits issued by Clariti: private street space permits, address and dates only (ODC-BY:
//              credit "Source: SF Public Works via DataSF" wherever its rows show). No CNN, so the join runs the other way:
//              the block's own addresses from EAS (3mea-di5p, grouped by street) say which permits stand on it.
// Coverage is partial (moving vans, film and SFMTA utility tow zones have no public feed since Aug 2026), so nothing here
// ever says a block is clear: no permit means no line. The posted sign wins.
// Needs lib/sweep-core.js (sfParts, sfWallToInstant). SF only: the city and Boston pages drop this script.
(function (root) {
  const AHEAD = 72 * 36e5;          // shown while active, or when it starts within 3 days (signs go up 72 hours ahead)
  const MAX_SIGN_DAYS = 366;        // a longer sign posting is a typo in its year ("09/20/2106" for 2016)
  const DATA = 'https://data.sf.gov/resource/';
  const SOURCES = {
    signs: { id: 'sftu-nd43', name: 'Parking Signs / Street Space Permits', by: 'SF Public Works' },
    closures: { id: '8x25-yybr', name: 'Temporary Street Closures', by: 'SFMTA' },
    clariti: { id: 'fxfq-npa9', name: 'Public Works Permits issued by Clariti', by: 'SF Public Works', license: 'ODC-BY' },
  };
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAY = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

  // ---- dates: SF calendar days as {y, mo, da} --------------------------------------------------------------------------
  const pad = (n) => String(n).padStart(2, '0');
  const dayNum = (d) => Date.UTC(d.y, d.mo - 1, d.da) / 864e5;
  const fromNum = (n) => { const t = new Date(n * 864e5); return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, da: t.getUTCDate() }; };
  const addDays = (d, k) => fromNum(dayNum(d) + k);
  const dowOf = (d) => new Date(dayNum(d) * 864e5).getUTCDay();
  const sfDay = (t) => { const p = root.sfParts(new Date(t)); return { y: p.y, mo: p.mo, da: p.da }; };
  const wall = (d, h) => root.sfWallToInstant(d.y, d.mo, d.da, Math.floor(h), Math.round((h % 1) * 60));
  const sfLocal = (t) => { const p = root.sfParts(new Date(t)); return `${p.y}-${pad(p.mo)}-${pad(p.da)}T${pad(p.h)}:${pad(p.mi)}:00`; };
  const isoDay = (d) => `${d.y}-${pad(d.mo)}-${pad(d.da)}`;

  /** "09/19/2016" → {y, mo, da} */
  function mdy(s) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || '').trim());
    return m ? { y: +m[3], mo: +m[1], da: +m[2] } : null;
  }
  /** "2026-12-04" or "2026-12-04T06:00:00.000" → {y, mo, da, h} */
  function isoParts(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(s || ''));
    return m ? { y: +m[1], mo: +m[2], da: +m[3], h: m[4] ? +m[4] + +m[5] / 60 : 0 } : null;
  }
  /** "7AM", "05:00PM", "11:59 pm" → hours */
  function clock(s) {
    const m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])m$/i.exec(String(s || '').trim());
    return m ? (+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0) + (m[2] ? +m[2] / 60 : 0) : null;
  }
  /** "19:00" → 19 */
  function hm(s) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
    return m ? +m[1] + +m[2] / 60 : null;
  }
  /** The days of a sign's notes: "Mon - Sat" (a range, wrapping: "Wed - Mon"), "Mon,Tue,Wed", "Mon Only". null = every day
   *  (or words we can't read, which must warn more, never less). */
  function dayList(s) {
    const t = String(s || '').trim().toLowerCase(), key = (w) => DAY[String(w).trim().slice(0, 3)];
    let m;
    if ((m = /^([a-z]+)\s+only$/.exec(t)) && key(m[1]) !== undefined) return [key(m[1])];
    if (t.includes(',')) {
      const l = t.split(',').map(key);
      return l.every((x) => x !== undefined) ? [...new Set(l)].sort((a, b) => a - b) : null;
    }
    if ((m = /^([a-z]+)\s*-\s*([a-z]+)$/.exec(t)) && key(m[1]) !== undefined && key(m[2]) !== undefined) {
      const out = [];
      for (let d = key(m[1]); ; d = (d + 1) % 7) { out.push(d); if (d === key(m[2])) break; }
      return out.length === 7 ? null : out.sort((a, b) => a - b);
    }
    if ((m = /^([a-z]+)$/.exec(t)) && key(m[1]) !== undefined) return [key(m[1])];
    return null;
  }
  /** A sign's notes: "7AM - 4PM - Mon - Sat", "7:00PM - 4:00AM - Mon,Tue,Wed", "ANYTIME - Wed - Mon", "24 HOURS - Sun - Mon".
   *  They read like the sign; starttime/endtime disagree with them now and then (12:00 to 0:00 for "05:00PM - 08:00AM"). */
  function notesOf(s) {
    const t = String(s || '').trim();
    let m = /^(anytime|24\s*hours?)\s*(?:-\s*(.*))?$/i.exec(t);
    if (m) return { allDay: true, days: dayList(m[2]) };
    m = /^(\d{1,2}(?::\d{2})?\s*[ap]m)\s*-\s*(\d{1,2}(?::\d{2})?\s*[ap]m)\s*(?:-\s*(.*))?$/i.exec(t);
    if (!m) return null;
    const from = clock(m[1]), to = clock(m[2]);
    return from == null || to == null ? null : { from, to, allDay: allDayHours(from, to), days: m[3] ? dayList(m[3]) : null };
  }
  const allDayHours = (from, to) => from == null || to == null || from === to || (from === 0 && to >= 23);

  // ---- the three feeds, each row as one permit ----------------------------------------------------------------------------
  /** sftu-nd43's side code. O odd and V even (checked against the addresses: 305 Shotwell O, 468 Jersey V), B both, E W S.
   *  "N" is the form's default (50 of 77 active rows on 30-Nov, north-south streets among them): north only when the
   *  location says so ("BROADWAY: MASON ST to HIMMELMANN PL (900 - 966) -- NORTH --"), else unknown. */
  function signSide(r) {
    const c = String(r.sideofstreet || '').trim().toUpperCase();
    if (c === 'N') return /--\s*NORTH\s*--/i.test(r.location_1 || '') ? 'north' : '';
    return { O: 'odd', V: 'even', B: 'both', E: 'east', W: 'west', S: 'south' }[c] || '';
  }
  function signWho(r) {
    if (/special event/i.test(r.signtype || '')) return 'Special event';
    if (/private/i.test(r.category || '') || /^dbi$/i.test(r.signtype || '')) return 'Private construction';
    if (/streetspacerequest/i.test(r.source || '')) return 'Street space permit';
    return 'Public Works crew';
  }
  const num = (v) => { const n = parseInt(v, 10); return n > 0 ? n : 0; };

  function fromSign(r) {
    const start = mdy(r.startdate), end = mdy(r.enddate);
    if (!start || !end) return null;
    const span = dayNum(end) - dayNum(start);
    if (span < 0 || span > MAX_SIGN_DAYS) return null;
    const n = notesOf(r.notes);
    const from = n ? n.from : hm(r.starttime), to = n ? n.to : hm(r.endtime);
    const allDay = (n ? n.allDay : allDayHours(from, to)) || String(r._24hourenforcement || '').toUpperCase() === 'Y';
    // An all day posting ("24 HOURS - Sun - Mon", "ANYTIME - Wed - Mon", or _24hourenforcement Y) reads as every day of its
    // dates, whatever days its notes name (owner, 2026-12-01): a tow costs far more than a warning on a day it isn't posted.
    return { src: 'signs', kind: 'hours', label: 'Temporary no parking', who: signWho(r), id: String(r.permitnumber || '').trim(),
      start, end, from: allDay ? 0 : from, to: allDay ? 24 : to, allDay, days: n && !allDay ? n.days : null, side: signSide(r),
      feet: num(r.streetfrontagefeet), signs: num(r.numberofsigns), posted: isoParts(r.datetimeposted) };
  }

  /** 8x25-yybr: permitted closures only (an application in review may never happen). All lanes closed is no parking on
   *  both sides, an amber line; some lanes closed doesn't say which, so it reads like a construction permit. */
  function fromClosure(r) {
    if (!/^permitted$/i.test(String(r.status || '').trim())) return null;
    const a = isoParts(r.start_dt), b = isoParts(r.end_dt);
    if (!a || !b) return null;
    const start = wall(a, a.h), end = wall(b, b.h);
    if (!(+end > +start)) return null;
    const all = /^all/i.test(String(r.veh_imp || '')), type = String(r.type || '');
    const who = /special event/i.test(type) ? 'Special event closure' : /shared space/i.test(type) ? 'Shared space closure'
      : /traffic/i.test(type) ? 'Special traffic permit' : 'Street closure';
    return { src: 'closures', kind: all ? 'hours' : 'soft', label: all ? 'Street closed' : 'Lane closure permit', who,
      id: String(r.case_num || '').trim(), lanes: all ? 'all' : 'some', windows: [{ start, end }],
      start: { y: a.y, mo: a.mo, da: a.da }, end: { y: b.y, mo: b.mo, da: b.da }, startH: a.h, endH: b.h, side: all ? 'both' : '' };
  }

  /** Clariti's "1356 GROVE  ST" → {n: 1356, name: 'GROVE', type: 'ST'} (street_name is the name without its type) */
  function claritiAddress(r) {
    const m = /^\s*(\d+)\s*[A-Z]?\s+(.+?)\s*$/i.exec(String(r.permit_address || ''));
    const name = String(r.street_name || '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (!m || !name) return null;
    const rest = m[2].toUpperCase().replace(/\s+/g, ' ');
    return rest.startsWith(name) ? { n: +m[1], name, type: rest.slice(name.length).trim() } : null;
  }
  /** The join: an address stands on the block when EAS lists that street (and type, when both have one) on the block's CNN
   *  and its number is within the block's range there. groups: [{street_name, street_type, lo, hi}] */
  function onBlock(a, groups) {
    return !!a && (groups || []).some((g) => String(g.street_name || '').toUpperCase() === a.name
      && (!a.type || !g.street_type || String(g.street_type).toUpperCase() === a.type) && +g.lo <= a.n && a.n <= +g.hi);
  }
  const CLARITI = { 'street space': ['Construction permit', 'Street space permit'], 'sidewalk repair': ['Sidewalk repair permit', 'Sidewalk repair permit'],
    'temporary occupancy': ['Street work permit', 'Temporary occupancy permit'] };
  const titleCase = (s) => String(s).toLowerCase().split(' ').map((w) => (/^\d/.test(w) ? w.replace(/^0+(?=\d)/, '') : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  /** fxfq-npa9: phase "Tow Sign Photo" (the holder must post tow-away signs and upload photos) or "Active" (Public Works
   *  verified them); every other phase is not on the street yet, or is over. */
  function fromClariti(r, groups) {
    const phase = String(r.phase || '').trim();
    if (!/^(active|tow sign photo)$/i.test(phase)) return null;
    const a = claritiAddress(r);
    if (!onBlock(a, groups)) return null;
    const start = isoParts(r.permit_start_date), end = isoParts(r.permit_end_date);
    if (!start || !end || dayNum(end) < dayNum(start)) return null;
    const [label, who] = CLARITI[String(r.permit_type || '').trim().toLowerCase()] || ['Street permit', 'Public Works permit'];
    const purpose = String(r.permit_purpose || '').replace(/\s*\(.*$/, '').replace(/^Building Permit Application$/i, 'Building permit work').trim();
    return { src: 'clariti', kind: 'soft', label, who, id: String(r.permit_number || '').trim(), purpose,
      address: `${a.n} ${titleCase(a.name)}${a.type ? ' ' + titleCase(a.type) : ''}`, parity: a.n % 2 ? 'odd' : 'even',
      start: { y: start.y, mo: start.mo, da: start.da }, end: { y: end.y, mo: end.mo, da: end.da }, verified: /^active$/i.test(phase), side: '' };
  }

  // ---- when: the next window of a permit ---------------------------------------------------------------------------------
  /** The permit's windows near now (a day back to four ahead), merged where one runs into the next. A sign's all day run
   *  that starts in those days is followed to its end, so "Now through Wed Dec 9" names its real last day. */
  function windowsOf(p, now) {
    if (p.windows) return p.windows;
    const today = dayNum(sfDay(now)), out = [];
    for (let k = Math.max(dayNum(p.start), today - 1), end = dayNum(p.end); k <= end; k++) {
      const d = fromNum(k), past = k > today + 4;
      if (p.days && !p.days.includes(dowOf(d))) { if (past) break; continue; }
      const w = p.allDay || p.src === 'clariti' ? { start: wall(d, 0), end: wall(addDays(d, 1), 0) }
        : { start: wall(d, p.from), end: p.to > p.from ? wall(d, p.to) : wall(addDays(d, 1), p.to) };
      const last = out[out.length - 1];
      if (last && +w.start <= +last.end && !(past && p.src !== 'signs')) last.end = new Date(Math.max(+last.end, +w.end));
      else if (past) break;
      else out.push(w);
    }
    return out;
  }
  const nextWindow = (p, now) => windowsOf(p, now).find((w) => +w.end > +now) || null;

  const COMPASS = ['north', 'south', 'east', 'west'];
  /** 0 this side (or both), 1 can't tell, 2 the other side */
  function sideFit(p, blockside) {
    if (p.side === 'both') return 0;
    if (!COMPASS.includes(p.side) || !blockside) return 1;
    return String(blockside).toLowerCase().includes(p.side) ? 0 : 2;
  }
  const mergeSide = (a, b) => (a === b ? a : COMPASS.includes(a) && COMPASS.includes(b) ? 'both' : '');
  const keyOf = (p, i) => [p.src, p.id || 'row ' + i, ...(p.src === 'signs' ? [dayNum(p.start), dayNum(p.end), p.from, p.to] : [])].join('|');

  /** The sheet's one line: amber (hours) before soft, this side before the other, the soonest first. One entry per
   *  permit (a closure's daily rows, a sign permit listed once per side). → {main, more: [{p, w}]} or null */
  function towPick(permits, blockside, now = new Date()) {
    const live = (permits || []).map((p) => ({ p, w: nextWindow(p, now) })).filter((x) => x.w && +x.w.start < +now + AHEAD);
    live.sort((a, b) => (a.p.kind === b.p.kind ? 0 : a.p.kind === 'hours' ? -1 : 1)
      || sideFit(a.p, blockside) - sideFit(b.p, blockside) || a.w.start - b.w.start);
    const seen = new Map(), out = [];
    for (const [i, x] of live.entries()) {
      const k = keyOf(x.p, i), was = seen.get(k);
      if (was) { was.p = { ...was.p, side: mergeSide(was.p.side, x.p.side) }; continue; }
      const y = { ...x };
      seen.set(k, y); out.push(y);
    }
    return out.length ? { main: out[0], more: out.slice(1) } : null;
  }

  // ---- words ---------------------------------------------------------------------------------------------------------------
  const ap = (h) => (h % 24 >= 12 ? 'PM' : 'AM');
  const hh = (h) => { const m = Math.round((h % 1) * 60), x = (Math.floor(h) % 12) || 12; return m ? `${x}:${pad(m)}` : String(x); };
  const hourWord = (h) => (h % 24 === 0 ? 'midnight' : `${hh(h)} ${ap(h)}`);
  /** "7 PM to 4 AM", "7 AM to 4 PM", "9 to 11 AM", "7:30 AM to 3:30 PM" */
  const hoursWords = (from, to) => (to > from && ap(from) === ap(to) && to < 24 ? `${hh(from)} to ${hh(to)} ${ap(to)}` : `${hourWord(from)} to ${hourWord(to)}`);
  const dateWords = (d) => `${MON[d.mo - 1]} ${d.da}`;
  /** "Today", "Tomorrow", "Wed Dec 2" */
  function dayWords(d, now) {
    const k = dayNum(d) - dayNum(sfDay(now));
    return k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : `${DOW[dowOf(d)]} ${dateWords(d)}`;
  }
  const hourOf = (t) => { const p = root.sfParts(new Date(t)); return p.h + p.mi / 60; };
  const SIDE = { east: 'east side', west: 'west side', north: 'north side', south: 'south side', odd: 'odd side', even: 'even side', both: 'both sides' };
  const range = (p) => (dayNum(p.start) === dayNum(p.end) ? dateWords(p.start) : `${dateWords(p.start)} to ${dateWords(p.end)}`);

  /** The line: "Temporary no parking · Wed Dec 2, 7 PM to 4 AM · east side", "Street closed · Now until 6 PM",
   *  "Construction permit here, Dec 7 to Jan 6 · tow-away signs may be posted". '' when nothing is coming. */
  function towLine(p, now = new Date()) {
    const w = nextWindow(p, now);
    if (!w) return '';
    if (p.kind === 'soft') return `${p.label} here, ${range(p)} · tow-away signs may be posted`;
    const active = +w.start <= +now, first = sfDay(w.start), last = sfDay(+w.end - 1);
    let when;
    if (p.src === 'signs' && p.allDay) {
      when = active ? (dayNum(last) === dayNum(sfDay(now)) ? 'All day today' : `Now through ${dayWords(last, now)}`)
        : dayNum(last) === dayNum(first) ? `${dayWords(first, now)}, all day` : `${dayWords(first, now)} to ${dayWords(last, now)}, all day`;
    } else if (active) {
      when = +w.end - +now <= 864e5 ? `Now until ${hourWord(hourOf(w.end))}` : `Now until ${dayWords(last, now)}`;
    } else {
      const from = p.src === 'signs' ? p.from : hourOf(w.start), to = p.src === 'signs' ? p.to : hourOf(w.end);
      when = +w.end - +w.start <= 864e5 ? `${dayWords(first, now)}, ${hoursWords(from, to)}` : `From ${dayWords(first, now)}, ${hourWord(from)}`;
    }
    return `${p.label} · ${when}${SIDE[p.side] ? ' · ' + SIDE[p.side] : ''}`;
  }

  /** "Mon to Sat", "Mon, Wed, Thu", "every day" */
  function daysWords(days) {
    if (!days || days.length === 7) return 'every day';
    const run = days.every((d, i) => i === 0 || d === days[i - 1] + 1);
    return run && days.length > 2 ? `${DOW[days[0]]} to ${DOW[days[days.length - 1]]}` : days.map((d) => DOW[d]).join(', ');
  }
  const SIDE_LONG = { odd: 'odd house numbers', even: 'even house numbers' };

  /** The ⓘ details: [[label, text]] */
  function towDetail(p) {
    const rows = [['Who', p.who]];
    if (p.src === 'signs') {
      if (p.id) rows.push(['Permit', p.id]);
      const one = dayNum(p.start) === dayNum(p.end);
      rows.push(['When', [range(p), one || p.allDay ? '' : daysWords(p.days), p.allDay ? 'all day' : hoursWords(p.from, p.to)].filter(Boolean).join(' · ')]);
      rows.push(['Side', SIDE_LONG[p.side] || SIDE[p.side] || 'not listed']);
      if (p.feet) rows.push(['Length', `${p.feet} ft${p.signs ? `, ${p.signs} sign${p.signs > 1 ? 's' : ''}` : ''}`]);
      rows.push(['Signs', p.posted ? `posted ${dateWords(p.posted)}` : 'no posting date listed']);
    } else if (p.src === 'closures') {
      rows[0][1] += p.lanes === 'all' ? ', all lanes closed' : ', some lanes closed';
      if (p.id) rows.push(['Case', p.id]);
      const one = +p.windows[0].end - +p.windows[0].start <= 864e5;
      rows.push(['When', one ? `${dateWords(p.start)}, ${hoursWords(p.startH, p.endH)}` : `${dateWords(p.start)}, ${hourWord(p.startH)} to ${dateWords(p.end)}, ${hourWord(p.endH)}`]);
      rows.push(['Side', p.lanes === 'all' ? 'both sides' : 'not listed']);
      rows.push(['Status', 'permitted by SFMTA']);
    } else {
      if (p.id) rows.push(['Permit', p.id]);
      if (p.purpose) rows.push(['Purpose', p.purpose]);
      rows.push(['Where', `${p.address}, ${p.parity} side`]);
      rows.push(['When', `${range(p)} · hours not listed`]);
      rows.push(['Signs', p.verified ? 'verified by Public Works' : 'not verified by Public Works yet']);
    }
    return rows;
  }
  /** "Source: SF Public Works via DataSF (Public Works Permits issued by Clariti, ODC-BY), updated Dec 1." */
  function towSource(p, updated) {
    const s = SOURCES[p.src], u = updated ? new Date(updated) : null;
    return { text: `Source: ${s.by} via DataSF (${s.name}${s.license ? ', ' + s.license : ''})${u && !isNaN(u) ? ', updated ' + dateWords(sfDay(u)) : ''}.`,
      href: 'https://data.sf.gov/d/' + s.id };
  }

  // ---- loading ----------------------------------------------------------------------------------------------------------
  const url = (id, q) => DATA + id + '.json?' + Object.entries(q).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  /** The block's queries (personal fields like names and phones are never selected) */
  function towQueries(cnn, now = new Date()) {
    const c = String(cnn).replace(/'/g, "''");
    return {
      // ~100 rows citywide, dates as text: filtered here
      signs: url(SOURCES.signs.id, { $select: 'permitnumber,category,source,signtype,numberofsigns,startdate,enddate,starttime,endtime,notes,_24hourenforcement,sideofstreet,location_1,streetfrontagefeet,datetimeposted',
        $where: `cnn='${c}'`, $limit: 100 }),
      closures: url(SOURCES.closures.id, { $select: 'case_num,type,status,start_dt,end_dt,veh_imp',
        $where: `cnn='${c}' AND status='Permitted' AND end_dt>='${sfLocal(+now - 864e5)}' AND start_dt<='${sfLocal(+now + 4 * 864e5)}'`, $order: 'start_dt', $limit: 200 }),
      addrs: url('3mea-di5p', { $select: 'street_name,street_type,min(address_number) as lo,max(address_number) as hi', $where: `cnn='${c}'`,
        $group: 'street_name,street_type', $limit: 20 }),
    };
  }
  /** Clariti permits on the block's streets that touch the next days (the exact window is applied when the line is drawn) */
  function claritiQuery(groups, now = new Date()) {
    const names = [...new Set((groups || []).map((g) => String(g.street_name || '').trim().toUpperCase()).filter(Boolean))];
    if (!names.length) return '';
    const today = sfDay(now);
    return url(SOURCES.clariti.id, { $select: 'permit_number,permit_type,permit_purpose,phase,permit_start_date,permit_end_date,permit_address,street_name',
      $where: `street_name in(${names.map((n) => `'${n.replace(/'/g, "''")}'`).join(',')}) AND phase in('Active','Tow Sign Photo') AND permit_end_date>='${isoDay(addDays(today, -1))}' AND permit_start_date<='${isoDay(addDays(today, 4))}'`,
      $limit: 500 });
  }
  /** Every permit on the block from the three feeds, each with its feed's last update (Last-Modified, a header every
   *  browser may read). A feed that fails adds nothing: no line never means clear. → [permit] */
  async function towLoad(cnn, get = (u) => root.fetch(u), now = new Date()) {
    if (!/^\d{1,12}$/.test(String(cnn))) return [];
    const q = towQueries(cnn, now);
    const read = async (u) => {
      const r = await get(u);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const rows = await r.json();
      if (!Array.isArray(rows)) throw new Error('not rows');
      return { rows, updated: (r.headers && r.headers.get && r.headers.get('last-modified')) || null };
    };
    const ok = (x) => (x.status === 'fulfilled' ? x.value : null);
    const [signs, closures, addrs] = (await Promise.allSettled([read(q.signs), read(q.closures), read(q.addrs)])).map(ok);
    const cq = addrs ? claritiQuery(addrs.rows, now) : '';
    const clariti = cq ? await read(cq).catch(() => null) : null;
    const out = [];
    const add = (feed, f) => { if (feed) for (const r of feed.rows) { const p = f(r); if (p) out.push({ ...p, updated: feed.updated }); } };
    add(signs, fromSign);
    add(closures, fromClosure);
    add(clariti, (r) => fromClariti(r, addrs.rows));
    return out;
  }

  Object.assign(root, { towLoad, towPick, towLine, towDetail, towSource, towQueries, claritiQuery,
    towParse: { fromSign, fromClosure, fromClariti, notesOf, dayList, signSide, claritiAddress, onBlock } });
})(globalThis);
