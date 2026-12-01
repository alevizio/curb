// A block's ticket history in words, in one place for the block sheet (index.html), the /b/ pages (api/block.js) and the /n/
// "Most-ticketed blocks" lists (scripts/build-hood-pages.mjs). Owner, 2026-12-01: Option B, a strip at the top of "When
// tickets land" whose ⓘ opens the reasons inline.
//
// An entry is data/tickets.json's b[cnn] = [n, reasons, sides, grid?] (scripts/build-block-tickets.mjs): n tickets on the
// block in the last 12 full months, every curb violation; reasons = the top 3 as [code, n, code, n, ...]; sides = [left,
// right, left side's name] by house number parity, left and right as the sweeping data's cnnrightleft; grid (blocks with
// GRID_MIN or more only) = [cell, n, cell, n, ...], cell = JS weekday * 24 + hour, San Francisco wall time.
//
// Counts only (research, 2026-12-01): no Low/Medium/High, no percent, no "risk", no color scale. The data has no
// denominator: it can't say anyone's odds, only what was written here. The posted sign outranks all of it.
(function (root) {
  const REASONS = {
    s: 'street cleaning', m: 'expired meters', p: 'permit time limits', n: 'no parking or tow-away hours',
    d: 'driveways, hydrants, sidewalks or double parking', r: 'plates or registration', y: 'yellow or truck zones',
    z: 'red or bus zones', g: 'wheels not curbed', t: 'taxi or loading stands', w: 'white zones', x: 'temporary no parking',
    l: 'time limits', o: 'other violations',
  };
  const GRID_MIN = 52;   // a ticket a week: below it no hour reads at all (thin cells)
  const BUSY_MIN = 10;   // the busiest window is named only when it holds this many
  const BUSY_H = 2, NEXT_H = 3;
  const SOURCE = 'Tickets written on this block, last 12 months, SFMTA via DataSF. History, not a forecast. The posted sign rules.';
  const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const SIDE = { N: 'north', S: 'south', E: 'east', W: 'west', NE: 'northeast', NW: 'northwest', SE: 'southeast', SW: 'southwest' };
  const OPP = { N: 'S', S: 'N', E: 'W', W: 'E', NE: 'SW', SW: 'NE', NW: 'SE', SE: 'NW' };

  const num = (n) => n.toLocaleString('en-US');
  const count = (n) => `${num(n)} ticket${n === 1 ? '' : 's'}`;
  const nb = (s) => s.replace(/ (\S+)$/, ' $1');  // no widows: the last word never sits alone on a line
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  /** The top reasons, most first: [{ code, label, n }]. */
  function reasons(e) {
    const out = [], r = (e && e[1]) || [];
    for (let i = 0; i + 1 < r.length; i += 2) out.push({ code: r[i], label: REASONS[r[i]] || REASONS.o, n: r[i + 1] });
    return out;
  }

  /** "mostly permit time limits": the leading reason, said as strongly as its share allows. */
  function lead(e) {
    const top = reasons(e)[0];
    if (!top) return '';
    if (top.n === e[0]) return `${e[0] === 1 ? 'for' : 'all for'} ${top.label}`;
    return top.n * 2 >= e[0] ? `mostly ${top.label}` : `most often for ${top.label}`;
  }

  /** The strip: "597 tickets here in the last year, mostly permit time limits". */
  const summary = (e) => nb(`${count(e[0])} here in the last year, ${lead(e)}`);

  // "6 to 8 AM", "11 AM to 1 PM", "11 PM to 2 AM": a span of whole hours, wrapping past midnight
  const clock = (h) => ({ h: (h % 12) || 12, ap: h % 24 < 12 ? 'AM' : 'PM' });
  function span(from, len) {
    const a = clock(from % 24), b = clock((from + len) % 24);
    return a.ap === b.ap && len < 12 ? `${a.h} to ${b.h} ${b.ap}` : `${a.h} ${a.ap} to ${b.h} ${b.ap}`;
  }
  // The app's night wording (sweepDayWords in lib/sweep-core.js): a time from 12 AM to before 6 AM reads by the night before.
  function when(dow, from, len, many) {
    const d = from % 24 < 6 ? (dow + 6) % 7 : dow, night = from % 24 < 6;
    const day = many ? `${DAYS[d]}${night ? ' nights' : 's'}` : `${DAY[d]}${night ? ' night' : ''}`;
    return `${day} ${span(from, len)}`;
  }

  const cells = (e) => {
    const g = new Array(168).fill(0), raw = (e && e[3]) || [];
    for (let i = 0; i + 1 < raw.length; i += 2) g[raw[i]] = raw[i + 1];
    return g;
  };
  const sumFrom = (g, cell, len) => { let n = 0; for (let k = 0; k < len; k++) n += g[(cell + k) % 168]; return n; };

  /** "Most tickets: Tuesdays 6 to 8 AM (181)", the busiest two hours of the week (blocks with a grid, BUSY_MIN or more). */
  function busiest(e) {
    if (!e || !e[3] || e[0] < GRID_MIN) return null;
    const g = cells(e);
    let best = -1, n = 0;
    // a tie goes to the window that starts on the busier hour: a lone 9 AM peak reads "9 to 11 AM", not "8 to 10 AM"
    for (let c = 0; c < 168; c++) { const s = sumFrom(g, c, BUSY_H); if (s > n || (s === n && n && g[c] > g[best])) { n = s; best = c; } }
    return n >= BUSY_MIN ? nb(`Most tickets: ${when(Math.floor(best / 24), best % 24, BUSY_H, true)} (${num(n)})`) : null;
  }

  /** "Next 3 hours (Tue 8 to 11 AM): 41 tickets here in the last year." from SF's weekday, hour and minute now; the window
   *  starts at the nearest whole hour and runs past midnight into the next day. Blocks with a grid only. */
  function nextHours(e, dow, h, mi) {
    if (!e || !e[3] || e[0] < GRID_MIN) return null;
    const start = (dow * 24 + h + (mi >= 30 ? 1 : 0)) % 168, n = sumFrom(cells(e), start, NEXT_H);
    const label = when(Math.floor(start / 24), start % 24, NEXT_H, false);
    return nb(`Next 3 hours (${label}): ${n ? count(n) : 'no tickets'} here in the last year.`);
  }

  /** "This side 212 · other side 385" for the side the sheet shows (lr: cnnrightleft 'L' or 'R'). */
  function sideSplit(e, lr) {
    const s = e && e[2], i = { L: 0, R: 1 }[lr];
    if (!s || i === undefined || !(s[0] + s[1])) return null;
    return nb(`This side ${num(s[i])} · other side ${num(s[1 - i])}`);
  }

  /** The /b/ page names both sides: "East side 212 · west side 385", or null without a name or a count. */
  function sideNames(e) {
    const s = e && e[2];
    if (!s || !s[2] || !SIDE[s[2]] || !(s[0] + s[1])) return null;
    return nb(`${cap(SIDE[s[2]])} side ${num(s[0])} · ${SIDE[OPP[s[2]]]} side ${num(s[1])}`);
  }

  root.curbTickets = { REASONS, GRID_MIN, SOURCE, reasons, lead, summary, busiest, nextHours, sideSplit, sideNames, cap };
})(globalThis);
