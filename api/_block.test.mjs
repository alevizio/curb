// Tests for the /b/<cnn> block page (api/block.js). Named _block.test.mjs so Vercel never routes it
// as a function (the "_" prefix; Hobby caps us at 12).
import { describe, it, expect, afterEach, vi } from 'vitest';
import handler, { makeHandler, renderBlock, titleFor, loadData } from './block.js';

afterEach(() => { vi.useRealTimers(); });

const un = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const title = (html) => un(html.match(/<title>(.*?)<\/title>/)[1]);
const desc = (html) => un(html.match(/name="description" content="(.*?)"/)[1]);

// Two halves of a divided street + its neighbor, in the baked shape (scripts/build-schedules.mjs).
const DATA = {
  S: {
    hoods: [['Pacific Heights', 'pacific-heights', 1], ['Presidio', 'presidio', 0]],
    b: {
      '1000': ['Pierce St', 'Pine St', 'California St', 0,
        [['West', 4, 8, 10, 31, 0], ['', 1, 8, 10, 5, 0], ['East', 1, 8, 10, 10, 0], ['East', 1, 8, 10, 21, 0]], '999', '2000', '', '2026-09-27'],
      '999': ['Pierce St', 'Bush St', 'Pine St', 0, [['East', 2, 9, 11, 31, 0]], '', '1000', '', '2026-09-27'],
      '2000': ['Pierce St', 'California St', 'Sacramento St', 1, [['East', 3, 12, 14, 31, 0]], '1000', '', '', '2026-09-27'],
      '188101': ['3rd St', '18th St', '19th St', -1, [['East', 2, 2, 6, 31, 0]], '', '', 'east side', '2026-09-27'],
      '188201': ['3rd St', '18th St', '19th St', -1, [['West', 2, 2, 6, 31, 0]], '', '', 'west side', '2026-09-27'],
    },
  },
  ENF: { '1000': { 1: [40, 8 * 60 + 14, 8 * 60 + 2, 9 * 60], 4: [12, 8 * 60 + 20, 8 * 60 + 5, 9 * 60] } },
  R: { routeNames: { 2: 'Pacific Hts./ Jordan Park' }, blocks: { '1000': 2 } },
};

function call(h, cnn, extra = {}) {
  const res = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
  return Promise.resolve(h({ query: { cnn, ...extra } }, res)).then(() => res);
}

describe('block page — content', () => {
  it('renders a short, SF-specific title and a street-naming description', () => {
    const { status, body } = renderBlock('1000', DATA);
    expect(status).toBe(200);
    expect(title(body)).toBe('Pierce St Street Cleaning (Pine/California), SF | CURB');
    expect(title(body).length).toBeLessThan(60);
    expect(desc(body)).toBe('Street cleaning on Pierce St between Pine St and California St, SF: ' +
      'Mon, Thu 8 to 10am; Mon 8 to 10am (1st & 3rd wks). Tickets usually land ~8:14am. $105 fine.'); // with the hood it can't fit 160 even without the fine, so the hood goes
    const e = DATA.S.b['1000'], clay = { ...DATA, S: { ...DATA.S, b: { ...DATA.S.b, '1000': [e[0], e[1], 'Clay St', ...e.slice(3)] } } };
    expect(desc(renderBlock('1000', clay).body)).toBe('Street cleaning on Pierce St between Pine St and Clay St, Pacific Heights, SF: ' +
      'Mon, Thu 8 to 10am; Mon 8 to 10am (1st & 3rd wks). Tickets usually land ~8:14am.'); // the fine is shed first to fit 160
    expect(desc(renderBlock('999', DATA).body)).toBe('Street cleaning on Pierce St between Bush St and Pine St, Pacific Heights, SF: Tue 9 to 11am. $105 fine.');
  });

  it('H1 is "<street> between <A> and <B>" and the sentence names the neighborhood', () => {
    const { body } = renderBlock('1000', DATA);
    expect(body).toContain('<h1>Pierce St between Pine St and California St</h1>');
    expect(body).toMatch(/in the Pacific Heights neighborhood of San Francisco, is swept/);
  });

  it('merges split week rows, sorts rows Monday-first and never prints "Curbside side"', () => {
    const { body } = renderBlock('1000', DATA);
    const days = [...body.matchAll(/<div class="d">(\w+)<\/div>/g)].map((m) => m[1]);
    expect(days).toEqual(['MON', 'MON', 'THU']);                 // Mon (no side), Mon East, Thu West
    expect(body).toContain('East side · every week');            // weeks 2,4 + 1,3,5 = every week
    expect(body).not.toMatch(/Curbside/);
    expect(body).toContain('STREET CLEANING');                   // the production smoke check keys on this
  });

  it('prints one ticket line for the block, the $105 fine and the DPW route', () => {
    const { body } = renderBlock('1000', DATA);
    expect(body.split('<main')[1].match(/Tickets usually land/g)).toHaveLength(1); // visible page, not the meta tags
    expect(body).toContain('Tickets usually land between 8:14am and 8:20am · 52 tickets in 2 yrs');
    expect(body).toContain('Street-cleaning ticket: $105');
    expect(body).toContain('<b>Pacific Hts./ Jordan Park</b> sweeper route');
  });

  it('shows the block\'s ticket history under the facts, in the sheet\'s words, without touching the title or description', () => {
    // data/tickets.json shape (scripts/build-block-tickets.mjs): [n, top reasons, [left, right, left side's name], grid]
    const grid = [2 * 24 + 6, 181, 2 * 24 + 7, 20, 1 * 24 + 9, 396];
    const T = { b: { '1000': [597, ['p', 319, 's', 230, 'r', 33], [212, 385, 'E'], grid] } };
    const plain = renderBlock('1000', DATA).body, { body } = renderBlock('1000', { ...DATA, T });
    const sec = un(body.match(/<section class="tix">(.*?)<\/section>/)[1]).replace(/ /g, ' ');
    expect(sec).toContain('<h2>Tickets on this block</h2><p>597 tickets here in the last year, mostly permit time limits.</p>');
    expect(sec).toContain('<li><span>Permit time limits</span><b>319</b></li><li><span>Street cleaning</span><b>230</b></li><li><span>Plates or registration</span><b>33</b></li>');
    expect(sec).toContain('<p>Most tickets: Mondays 9 to 11 AM (396)</p>');
    expect(sec).toContain('<p>East side 212 · west side 385</p>');
    expect(sec).toContain('<p class="src">Tickets written on this block, last 12 months, SFMTA via DataSF. History, not a forecast. The posted sign rules.</p>');
    expect(body.indexOf('<div class="facts">')).toBeLessThan(body.indexOf('<section class="tix">'));
    expect(body.indexOf('<section class="tix">')).toBeLessThan(body.indexOf('<a class="cta"'));
    expect([title(body), desc(body)]).toEqual([title(plain), desc(plain)]);
    expect(plain).not.toContain('class="tix"');                                  // no record, no section
    expect(renderBlock('999', { ...DATA, T }).body).not.toContain('<section class="tix">');
  });

  it('links breadcrumb, neighborhood, previous/next block and the site nav', () => {
    const { body } = renderBlock('1000', DATA);
    expect(body).toMatch(/<nav class="crumb"[^>]*><a href="\/">CURB<\/a> › <a href="\/n\/pacific-heights">Pacific Heights<\/a> › Pierce St<\/nav>/);
    expect(body).toContain('<a href="/b/999">← Pierce St between Bush St and Pine St</a>');
    expect(body).toContain('<a href="/b/2000">Pierce St between California St and Sacramento St →</a>');
    expect(body).toContain('<a href="/n/pacific-heights">Every swept block in Pacific Heights →</a>');
    for (const href of ['/', '/n/', '/tickets', '/about']) expect(body).toContain(`<a href="${href}">`);
    const ld = JSON.parse(body.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    expect(ld['@type']).toBe('BreadcrumbList');
    expect(ld.itemListElement.map((i) => i.name)).toEqual(['CURB', 'Pacific Heights', 'Pierce St']);
    expect(ld.itemListElement[1].item).toBe('https://curb.guide/n/pacific-heights');
  });

  it('never links a neighborhood page that does not exist', () => {
    const { body } = renderBlock('2000', DATA); // Presidio: no /n/ page
    expect(body).not.toContain('/n/presidio');
    expect(body).toContain('<a href="/n/">Neighborhoods</a>');
    expect(body).toContain('in the Presidio neighborhood of San Francisco');
  });

  it('gives the two halves of a divided road distinct titles and H1s', () => {
    const a = renderBlock('188101', DATA).body, b = renderBlock('188201', DATA).body;
    expect(title(a)).toBe('3rd St Street Cleaning (18th/19th, east side), SF | CURB');
    expect(title(b)).toBe('3rd St Street Cleaning (18th/19th, west side), SF | CURB');
    expect(a).toContain('<h1>3rd St between 18th St and 19th St, east side</h1>');
  });

  it('lists the next three sweep dates from the SF calendar, skipping holidays', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 9, 5, 19, 0))); // Mon 2026-10-05, noon PDT
    // Pierce/California–Sacramento: every Wednesday 12–2pm → Oct 7, 14, 21
    expect(renderBlock('2000', DATA).body).toContain('Next sweeps: <b>Wed, Oct 7</b>, <b>Wed, Oct 14</b> and <b>Wed, Oct 21</b>.');
    vi.setSystemTime(new Date(Date.UTC(2026, 9, 11, 19, 0))); // Sun Oct 11; Mon Oct 12 is Indigenous Peoples Day
    const { body } = renderBlock('1000', DATA);
    expect(body).toContain('Next sweeps: <b>Thu, Oct 15</b>, <b>Mon, Oct 19</b> and <b>Thu, Oct 22</b>.');
  });

  it('skips a minor holiday for every weekday row, overnight and flagged ones too (street-cleaning tickets, Oct 2025 to Sep 2026)', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 9, 11, 19, 0))); // Sun Oct 11; Mon Oct 12 is Indigenous Peoples Day
    const night = { ...DATA, S: { ...DATA.S, b: { ...DATA.S.b,
      '778': ['Pierce St', 'Bush St', 'Pine St', 0, [['East', 1, 0, 2, 31, 1], ['West', 1, 9, 11, 31, 0]], '', '', '', '2026-09-27'],
      '779': ['Pierce St', 'Bush St', 'Pine St', 0, [['West', 1, 9, 11, 31, 0]], '', '', '', '2026-09-27'] } } };
    expect(renderBlock('778', night).body).toContain('Next sweeps: <b>Sun night, Oct 18</b>, <b>Mon, Oct 19</b> and <b>Sun night, Oct 25</b>.');
    expect(renderBlock('779', night).body).toContain('Next sweeps: <b>Mon, Oct 19</b>, <b>Mon, Oct 26</b> and <b>Mon, Nov 2</b>.');
  });

  // A side's DataSF weekday 'Holiday' row, baked as dow 7: the posted "HOLIDAYS 4 TO 6AM" schedule
  const HOL = { ...DATA, S: { ...DATA.S, b: { ...DATA.S.b,
    // Columbus Ave shape: the southwest side Mon 4 to 6 AM + its holiday schedule, the northeast side Tue
    '4301000': ['Columbus Ave', 'Lombard St', 'Taylor St', 0, [['Southwest', 1, 4, 6, 31, 0], ['Northeast', 2, 4, 6, 31, 0], ['Southwest', 7, 4, 6, 31, 0]], '', '', '', '2026-09-27'],
    '4301001': ['Columbus Ave', 'Lombard St', 'Taylor St', 0, [['Southwest', 1, 4, 6, 31, 0], ['Northeast', 2, 4, 6, 31, 0]], '', '', '', '2026-09-27'],
    // a holiday schedule on a side with no Monday row: it is its own schedule
    '4302000': ['Columbus Ave', 'Taylor St', 'Jones St', 0, [['East', 3, 9, 11, 31, 0], ['East', 7, 2, 6, 31, 0]], '', '', '', '2026-09-27'] } } };

  it('lists a minor holiday swept by the holiday schedule in the next sweeps, worded by its night', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 9, 11, 19, 0))); // Sun Oct 11, noon PDT
    expect(renderBlock('4301000', HOL).body).toContain('Next sweeps: <b>Sun night, Oct 11</b> (holiday schedule), <b>Mon night, Oct 12</b> and <b>Sun night, Oct 18</b>.');
    // with no Monday row at all, the 2 to 6 AM holiday schedule still sweeps Oct 12
    expect(renderBlock('4302000', HOL).body).toContain('Next sweeps: <b>Sun night, Oct 11</b> (holiday schedule), <b>Wed, Oct 14</b> and <b>Wed, Oct 21</b>.');
    // New Year's Day, Thanksgiving and Christmas: nothing sweeps; the day after Thanksgiving uses the holiday schedule
    vi.setSystemTime(new Date(Date.UTC(2026, 10, 25, 20, 0))); // Wed Nov 25, noon PST
    expect(renderBlock('4302000', HOL).body).toContain('Next sweeps: <b>Thu night, Nov 26</b> (holiday schedule), <b>Wed, Dec 2</b> and <b>Wed, Dec 9</b>.');
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 21, 20, 0))); // Mon Dec 21: Fri Dec 25 and Fri Jan 1 sweep nothing
    expect(renderBlock('4302000', HOL).body).toContain('Next sweeps: <b>Wed, Dec 23</b>, <b>Wed, Dec 30</b> and <b>Wed, Jan 6</b>.');
  });

  it('shows the holiday schedule like its sign, and says what happens on holidays, without touching the title or description', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 9, 5, 19, 0)));
    const { body } = renderBlock('4301000', HOL), plain = renderBlock('4301001', HOL).body;
    const badges = [...body.matchAll(/<div class="d(?: hd)?">(\w+)<\/div><div class="t">([^<]+)<\/div>/g)].map((m) => m[1] + ' ' + m[2]);
    expect(badges).toEqual(['MON 4 TO 6AM', 'TUE 4 TO 6AM', 'HOLIDAYS 4 TO 6AM']); // the holiday schedule last
    expect(body).toContain('Southwest side · city holidays');
    expect(body).toContain('On city holidays the regular sweeps stop and the southwest side is swept 4 to 6am instead (nothing is swept on New Year’s Day, Thanksgiving and Christmas).');
    expect(body).toContain('<p class="hol">These dates follow this block’s holiday schedule on <a href="/holidays">street sweeping holidays</a>.</p>');
    expect(plain).not.toContain('city holidays');
    // SEO: the description and the schedule summary ignore the holiday row; the title never read the rows
    expect(desc(body)).toBe(desc(plain));
    expect(desc(body)).toContain('SF: Mon, Tue 4 to 6am.');
    expect(title(body)).toBe('Columbus Ave Street Cleaning (Lombard/Taylor), SF | CURB');
  });

  it('links the holiday list right under the next sweep dates, and only when there are dates', () => {
    const { body } = renderBlock('1000', DATA);
    const line = '<p class="hol">These dates already skip <a href="/holidays">street sweeping holidays</a>.</p>';
    expect(body.split(line)).toHaveLength(2);
    expect(body.indexOf('<p class="lede">')).toBeLessThan(body.indexOf(line));
    expect(body.indexOf(line)).toBeLessThan(body.indexOf('<div class="row">'));
    const never = { ...DATA, S: { ...DATA.S, b: { ...DATA.S.b, '777': ['Pierce St', 'Bush St', 'Pine St', 0, [['East', 2, 9, 11, 0, 0]], '', '', '', '2026-09-27'] } } };
    const none = renderBlock('777', never).body;
    expect(none).not.toContain('Next sweep');
    expect(none).not.toContain('class="hol"');
  });

  it('keeps today in the next dates only until its window ends', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 9, 7, 20, 0))); // Wed Oct 7, 1pm PDT (window 12–2pm)
    expect(renderBlock('2000', DATA).body).toContain('Next sweeps: <b>Wed, Oct 7</b>');
    vi.setSystemTime(new Date(Date.UTC(2026, 9, 7, 21, 30))); // 2:30pm PDT — over
    expect(renderBlock('2000', DATA).body).toContain('Next sweeps: <b>Wed, Oct 14</b>');
  });

  it('lists a sweep starting 12 AM to 6 AM by the night before (owner, 2026-10-05)', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 9, 5, 19, 0))); // Mon 2026-10-05, noon PDT
    // 3rd St east side: every Tuesday 2 to 6am, which people call Monday night
    expect(renderBlock('188101', DATA).body).toContain('Next sweeps: <b>Mon night, Oct 5</b>, <b>Mon night, Oct 12</b> and <b>Mon night, Oct 19</b>.');
    vi.setSystemTime(new Date(Date.UTC(2026, 9, 6, 10, 0)));  // Tue 3am PDT, mid-sweep: still that night
    expect(renderBlock('188101', DATA).body).toContain('Next sweeps: <b>Mon night, Oct 5</b>,');
    vi.setSystemTime(new Date(Date.UTC(2026, 9, 6, 14, 0)));  // Tue 7am PDT, over
    expect(renderBlock('188101', DATA).body).toContain('Next sweeps: <b>Mon night, Oct 12</b>,');
    // the sign's own words stay on the badge and in the schedule sentence
    expect(renderBlock('188101', DATA).body).toContain('every Tuesday 2 to 6am');
  });

  it('a day with a night side and a day side lists both, night first, still three in all', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 9, 5, 19, 0))); // Mon 2026-10-05, noon PDT
    const both = { ...DATA, S: { ...DATA.S, b: { ...DATA.S.b,
      '3000': ['Pierce St', 'Sacramento St', 'Clay St', 0, [['East', 2, 0, 2, 31, 0], ['West', 2, 9, 11, 31, 0]], '', '', '', '2026-09-27'] } } };
    expect(renderBlock('3000', both).body).toContain('Next sweeps: <b>Mon night, Oct 5</b>, <b>Tue, Oct 6</b> and <b>Mon night, Oct 12</b>.');
  });

  it('leads the H1, the first line and the description with the baked house numbers', () => {
    const e = DATA.S.b['999'], at = (r) => ({ ...DATA, S: { ...DATA.S, b: { ...DATA.S.b, '999': [...e, r] } } });
    const { body } = renderBlock('999', at([2100, 2199]));
    expect(body).toContain('<h1>2100 to 2199 Pierce St between Bush St and Pine St</h1>');
    expect(body).toContain('<p class="lede">2100 to 2199 Pierce St between Bush St and Pine St, in the Pacific Heights neighborhood of San Francisco, is swept');
    expect(desc(body)).toBe('Street cleaning on 2100 to 2199 Pierce St between Bush St and Pine St, Pacific Heights, SF: Tue 9 to 11am. $105 fine.');
    expect(title(body)).toBe('Pierce St Street Cleaning (Bush/Pine), SF | CURB');               // the title keeps its cross streets
    expect(renderBlock('999', at([2101, 2101])).body).toContain('<h1>2101 Pierce St between'); // one address
    expect(renderBlock('999', at([])).body).toContain('<h1>Pierce St between Bush St and Pine St</h1>');
  });

  it('shortens long titles below 60 characters without losing the side tag', () => {
    const t = titleFor(['Diamond Heights Blvd', 'Gold Mine Dr', 'Diamond Heights Blvd Frontage', 0, [], '', '', 'northeast side']);
    expect(t.length).toBeLessThan(60);
    expect(t).toContain('NE side');
    expect(t).toMatch(/, SF \| CURB$/);
  });
});

describe('block page — shared side', () => {
  it('passes a shared link\'s curb side on to the live map link, letters only', async () => {
    const h = makeHandler(() => DATA);
    expect((await call(h, '1000', { side: 'East' })).body).toContain('href="/?b=1000&amp;side=East"');
    expect((await call(h, '1000')).body).toContain('href="/?b=1000"');
    const evil = (await call(h, '1000', { side: '"><script>x' })).body;
    expect(evil).toContain('href="/?b=1000"');
    expect(evil).not.toContain('<script>x');
  });
});

describe('block page — status codes', () => {
  it('unknown cnn is a real 404 (noindex), never a redirect home', async () => {
    const res = await call(makeHandler(() => DATA), '424242');
    expect(res.statusCode).toBe(404);
    expect(res.headers.Location).toBeUndefined();
    expect(res.body).toContain('<meta name="robots" content="noindex">');
  });

  it('junk cnn is a 404 too', async () => {
    expect((await call(makeHandler(() => DATA), 'abc')).statusCode).toBe(404);
    expect((await call(makeHandler(() => DATA), '')).statusCode).toBe(404);
  });

  it('a data file that fails to load is a 503 with Retry-After and no-store', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await call(makeHandler(() => { throw new Error('ENOENT schedules.json'); }), '1000');
    expect(res.statusCode).toBe(503);
    expect(res.headers['Retry-After']).toBe('300');
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.body).toContain('noindex');
    spy.mockRestore();
  });

  it('a render crash on a malformed entry is a 503', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = makeHandler(() => ({ S: { b: { 1000: ['x'] }, hoods: [] }, ENF: {}, R: {} }));
    expect((await call(bad, '1000')).statusCode).toBe(503);
    spy.mockRestore();
  });

  it('a failed load is retried on the next request instead of sticking', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let tries = 0;
    const h = makeHandler(() => { if (tries++ === 0) throw new Error('boom'); return DATA; });
    expect((await call(h, '1000')).statusCode).toBe(503);
    expect((await call(h, '1000')).statusCode).toBe(200);
    spy.mockRestore();
  });

  it('a 200 is cached at the CDN only until SF midnight (the next-sweep dates go stale)', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 9, 5, 19, 0))); // noon PDT → 12h left
    const res = await call(makeHandler(() => DATA), '1000');
    expect(res.statusCode).toBe(200);
    expect(res.headers['Cache-Control']).toBe('public, s-maxage=43200, stale-while-revalidate=3600');
  });

  it('block pages load the cookieless page counter; the 404 signage page does not', async () => {
    const counter = '<script defer src="/_vercel/insights/script.js"></script>';
    expect((await call(makeHandler(() => DATA), '1000')).body).toContain(counter);
    expect((await call(makeHandler(() => DATA), '424242')).body).not.toContain(counter);
  });
});

describe('block page — every baked block (data/schedules.json)', () => {
  it('renders all of them with unique <60-char titles, clean dash-free text and ≤160-char descriptions', async () => {
    const d = loadData();
    const titles = new Set();
    const bad = [];
    let numbered = 0;
    for (const cnn of Object.keys(d.S.b)) {
      const { status, body } = renderBlock(cnn, d);
      const t = title(body), text = body.replace(/<[^>]+>/g, ' '), r = d.S.b[cnn][9];
      if (r && r.length) numbered++;
      if (status !== 200 || t.length >= 60 || titles.has(t) || /\/…/.test(t) || desc(body).length > 160 ||
        (r && r.length && !(body.includes(`<h1>${r[0]} `) && desc(body).startsWith(`Street cleaning on ${r[0]} `))) ||
        /Curbside|Start:|End:|\b0\d+(st|nd|rd|th)\b/.test(text) || /[—–]| - /.test(body) || / between (.+) and \1\b/.test(body.match(/<h1>(.*?)<\/h1>/)[1])) bad.push(cnn);
      titles.add(t);
    }
    expect(bad).toEqual([]);
    expect(titles.size).toBeGreaterThan(8000);
    expect(numbered).toBeGreaterThan(8000); // house numbers baked for most blocks (EAS)
  });

  it('the default export serves a real block from the committed data', async () => {
    const res = await call(handler, '8753101');
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Market St between Larkin St and Polk St');
  });
});

// A shared link names its side (the app's Share: /b/3369000?side=West). Buena Vista Ave West, 18-Dec-2026: the west side is
// swept Tue 8 to 10 and ticketed ~8:21am, the east side Thu 9 to 11 and ~9:09am; the preview showed the east side's card and
// both sides' windows with Tuesday's time, under a share text that (rightly) said Tue 8 to 10.
describe('block page — a shared side', () => {
  const two = (street) => [street, 'Frederick St', 'Central Ave', -1, [['West', 2, 8, 10, 31, 0], ['East', 4, 9, 11, 31, 0]], '', '', '', '2026-09-27', [701, 795]];
  const BV = { ...DATA,
    S: { ...DATA.S, b: { ...DATA.S.b, '3369000': two('Buena Vista Ave West'), '777': two('Oak St') } },
    ENF: { ...DATA.ENF, '3369000': { 2: [188, 501, 494, 532], 4: [201, 549, 545, 558] }, '777': { 2: [188, 501, 494, 532], 4: [201, 549, 545, 558] } } };
  const ogDesc = (html) => un(html.match(/property="og:description" content="(.*?)"/)[1]);
  const ogImg = (html) => un(html.match(/property="og:image" content="(.*?)"/)[1]);
  const twImg = (html) => un(html.match(/name="twitter:image" content="(.*?)"/)[1]);

  it('never gives one ticket time to days that differ', () => {
    expect(desc(renderBlock('777', BV).body)).toBe('Street cleaning on 701 to 795 Oak St between Frederick St and Central Ave, SF: ' +
      'Tue 8 to 10am; Thu 9 to 11am. Tickets usually land ~8:21am Tue, ~9:09am Thu.');
    // too long for both times: the ticket time goes, never one day's time for both
    expect(desc(renderBlock('3369000', BV).body)).toBe('Street cleaning on 701 to 795 Buena Vista Ave West between Frederick St and Central Ave, SF: ' +
      'Tue 8 to 10am; Thu 9 to 11am.');
  });

  it('previews the shared side alone; the page, its title, description and canonical stay the block\'s', () => {
    const plain = renderBlock('3369000', BV).body, { body } = renderBlock('3369000', BV, 'West');
    expect(ogDesc(body)).toBe('Street cleaning on the west side of 701 to 795 Buena Vista Ave West between Frederick St and Central Ave, SF: ' +
      'Tue 8 to 10am. Tickets usually land ~8:21am.');
    expect(ogImg(body)).toBe('https://curb.guide/api/og?cnn=3369000&side=West');
    expect(twImg(body)).toBe(ogImg(body));
    expect(ogDesc(renderBlock('3369000', BV, 'east').body)).toContain('the east side of 701 to 795 Buena Vista Ave West');
    expect(ogDesc(renderBlock('3369000', BV, 'east').body)).toContain('SF: Thu 9 to 11am. Tickets usually land ~9:09am.');
    expect(body.replace(/<meta property="og:(description|image)"[^>]*>|<meta name="twitter:image"[^>]*>/g, ''))
      .toBe(plain.replace(/<meta property="og:(description|image)"[^>]*>|<meta name="twitter:image"[^>]*>/g, ''));
    expect(ogDesc(plain)).toBe(desc(plain));
    expect(ogImg(plain)).toBe('https://curb.guide/api/og?cnn=3369000');
  });

  it('ignores a side the block lacks, a one-sided block and a split pair', () => {
    expect(renderBlock('3369000', BV, 'North').body).toBe(renderBlock('3369000', BV).body);
    expect(renderBlock('999', DATA, 'East').body).toBe(renderBlock('999', DATA).body);       // one side only: already that side
    expect(renderBlock('188101', DATA, 'East').body).toBe(renderBlock('188101', DATA).body); // its own cnn per side
  });

  it('the handler hands ?side= to the preview and to the live map link, letters only', async () => {
    const h = makeHandler(() => BV);
    const res = await call(h, '3369000', { side: 'West' });
    expect(ogImg(res.body)).toBe('https://curb.guide/api/og?cnn=3369000&side=West');
    expect(res.body).toContain('href="/?b=3369000&amp;side=West"');
    const bad = await call(h, '3369000', { side: 'West"><script>' });
    expect(ogImg(bad.body)).toBe('https://curb.guide/api/og?cnn=3369000');
    expect(bad.body).toContain('href="/?b=3369000"');
  });
});
