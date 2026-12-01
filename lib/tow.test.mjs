// The temporary no-parking line (lib/tow.js): reading the three feeds, the active window in SF time, the side codes, the
// Clariti address join, which permit wins the line, and its words. Rows are shaped like DataSF's (no names or phones).
import { describe, it, expect } from 'vitest';
import './sweep-core.js';
import './tow.js';
const { towLoad, towPick, towLine, towDetail, towSource, towQueries, claritiQuery, towParse } = globalThis;
const { fromSign, fromClosure, fromClariti, notesOf, dayList, signSide, claritiAddress, onBlock } = towParse;

const PST = (y, mo, da, h, mi = 0) => new Date(Date.UTC(y, mo - 1, da, h + 8, mi));   // San Francisco in December
const TUE_10AM = PST(2026, 12, 1, 10);

// Pacific Ave, Franklin to Gough: nights, three days a week (paraphrased from sftu-nd43, 1-Dec-2026)
const PACIFIC = { permitnumber: 'SSR-1', category: 'Construction - City Agency', source: 'StreetSpaceRequest', signtype: 'BSM Non Construction',
  numberofsigns: '6', startdate: '11/25/2026', enddate: '12/02/2026', starttime: '19:00', endtime: '4:00', notes: '7:00PM - 4:00AM - Mon,Tue,Wed',
  _24hourenforcement: 'N', sideofstreet: 'S', location_1: 'PACIFIC AVE: FRANKLIN ST to GOUGH ST (1800 - 1899)', streetfrontagefeet: '100',
  datetimeposted: '2026-11-23T00:00:00.000' };
// Kearny St: a City crew's day hours, Mon to Sat, side "N" on a north-south street
const KEARNY = { permitnumber: '880001', category: 'Construction - City Agency', source: 'Web Page', signtype: 'BSM Construction', numberofsigns: '2',
  startdate: '11/30/2026', enddate: '12/12/2026', starttime: '7:00', endtime: '16:00', notes: '7AM - 4PM - Mon - Sat', _24hourenforcement: 'N',
  sideofstreet: 'N', location_1: 'KEARNY ST: BUSH ST to PINE ST (300 - 399)', streetfrontagefeet: '20' };
const GROVE = [{ street_name: 'GROVE', street_type: 'ST', lo: '1315', hi: '1393' }];
const CLARITI_ROW = { permit_number: 'SSP-26-08010', permit_type: 'Street Space', permit_purpose: 'Scaffolding', phase: 'Tow Sign Photo',
  permit_start_date: '2026-12-03', permit_end_date: '2027-01-06', permit_address: '1356 GROVE  ST', street_name: 'GROVE' };

describe('reading a sign posting (sftu-nd43)', () => {
  it('reads the notes the way the sign says them', () => {
    expect(notesOf('7AM - 4PM - Mon - Sat')).toEqual({ from: 7, to: 16, allDay: false, days: [1, 2, 3, 4, 5, 6] });
    expect(notesOf('7:00PM - 4:00AM - Mon,Tue,Wed')).toEqual({ from: 19, to: 4, allDay: false, days: [1, 2, 3] });
    expect(notesOf('6:30AM - 4PM - Mon - Sat').from).toBe(6.5);
    expect(notesOf('ANYTIME - Wed - Mon')).toEqual({ allDay: true, days: [0, 1, 3, 4, 5, 6] });
    expect(notesOf('24 HOURS - Sun - Mon')).toEqual({ allDay: true, days: [0, 1] });
    expect(notesOf('12AM - 11:59PM - Mon - Fri').allDay).toBe(true);
    expect(notesOf('7am - 5pm - Tue Only').days).toEqual([2]);
    expect(notesOf('whenever the crew shows up')).toBeNull();
    expect(dayList('Mon - Mon')).toEqual([1]);
    expect(dayList('Sun - Sat')).toBeNull();   // every day
    expect(dayList('someday')).toBeNull();     // unreadable warns every day, never fewer
  });

  it('trusts the notes over starttime and endtime, which disagree now and then', () => {
    const p = fromSign({ ...PACIFIC, starttime: '12:00', endtime: '0:00', notes: '05:00PM - 08:00AM - Mon,Tue,Wed,Thu,Fri,Sat,Sun' });
    expect([p.from, p.to, p.allDay]).toEqual([17, 8, false]);
    expect(fromSign({ ...PACIFIC, notes: '' })).toMatchObject({ from: 19, to: 4 });   // no notes: the times
    expect(fromSign({ ...PACIFIC, notes: '', starttime: '5:00', endtime: '5:00' }).allDay).toBe(true);
    expect(fromSign({ ...PACIFIC, _24hourenforcement: 'Y' }).allDay).toBe(true);
  });

  it('drops a posting whose year is a typo, or whose dates run backwards', () => {
    expect(fromSign({ ...PACIFIC, startdate: '09/19/2016', enddate: '09/20/2106' })).toBeNull();
    expect(fromSign({ ...PACIFIC, startdate: '10/30/2026', enddate: '11/30/2036' })).toBeNull();
    expect(fromSign({ ...PACIFIC, startdate: '12/02/2026', enddate: '11/25/2026' })).toBeNull();
    expect(fromSign({ ...PACIFIC, startdate: 'soon' })).toBeNull();
  });

  it('says who posted it', () => {
    expect(fromSign(PACIFIC).who).toBe('Street space permit');
    expect(fromSign(KEARNY).who).toBe('Public Works crew');
    expect(fromSign({ ...KEARNY, signtype: 'Special Event' }).who).toBe('Special event');
    expect(fromSign({ ...KEARNY, category: 'Construction - Private', signtype: 'DBI' }).who).toBe('Private construction');
  });
});

describe('the side', () => {
  it('O is odd, V is even, B both; "N" is the form default, north only when the location says so', () => {
    expect(signSide({ sideofstreet: 'O' })).toBe('odd');
    expect(signSide({ sideofstreet: 'V' })).toBe('even');
    expect(signSide({ sideofstreet: 'B' })).toBe('both');
    expect(signSide({ sideofstreet: 'E' })).toBe('east');
    expect(signSide({ sideofstreet: 'N', location_1: 'KEARNY ST: BUSH ST to PINE ST (300 - 399)' })).toBe('');
    expect(signSide({ sideofstreet: 'N', location_1: 'BROADWAY: MASON ST to HIMMELMANN PL (900 - 966) -- NORTH --' })).toBe('north');
    expect(signSide({})).toBe('');
  });

  it('the line names the side only when the data gives one', () => {
    expect(towLine(fromSign(PACIFIC), TUE_10AM)).toMatch(/ · south side$/);
    expect(towLine(fromSign({ ...PACIFIC, sideofstreet: 'O' }), TUE_10AM)).toMatch(/ · odd side$/);
    expect(towLine(fromSign(KEARNY), TUE_10AM)).not.toMatch(/side/);
  });
});

describe('the active window, in San Francisco time', () => {
  const pac = fromSign(PACIFIC);
  it('names the next night it applies, by its day', () => {
    expect(towLine(pac, PST(2026, 11, 30, 12))).toBe('Temporary no parking · Today, 7 PM to 4 AM · south side');
    expect(towLine(pac, TUE_10AM)).toBe('Temporary no parking · Today, 7 PM to 4 AM · south side');
    expect(towLine({ ...pac, days: [3] }, PST(2026, 11, 30, 12))).toBe('Temporary no parking · Wed Dec 2, 7 PM to 4 AM · south side');
    expect(towLine({ ...pac, days: [2] }, PST(2026, 11, 30, 12))).toBe('Temporary no parking · Tomorrow, 7 PM to 4 AM · south side');
  });

  it('says now while the signs apply, past midnight too', () => {
    expect(towLine(pac, PST(2026, 12, 1, 23))).toBe('Temporary no parking · Now until 4 AM · south side');
    expect(towLine(pac, PST(2026, 12, 3, 2))).toBe('Temporary no parking · Now until 4 AM · south side');   // Wed's night, its last
    expect(towLine(pac, PST(2026, 12, 3, 5))).toBe('');   // over
  });

  it('shows a permit that starts within 3 days, not one further out', () => {
    const later = (start) => ({ ...KEARNY, startdate: start, enddate: '12/12/2026' });
    expect(towPick([fromSign(later('12/04/2026'))], '', TUE_10AM)).not.toBeNull();    // Fri 7 AM: 69 hours away
    expect(towPick([fromSign(later('12/05/2026'))], '', TUE_10AM)).toBeNull();        // Sat 7 AM: 93 hours away
    expect(towLine(fromSign(later('12/04/2026')), TUE_10AM)).toBe('Temporary no parking · Fri Dec 4, 7 AM to 4 PM');
  });

  it('skips days off the sign (Kearny on a Sunday says Monday)', () => {
    expect(towLine(fromSign(KEARNY), PST(2026, 12, 6, 9))).toBe('Temporary no parking · Tomorrow, 7 AM to 4 PM');
    expect(towLine(fromSign(KEARNY), PST(2026, 12, 7, 9))).toBe('Temporary no parking · Now until 4 PM');
  });

  it('all day postings read as days', () => {
    const anytime = fromSign({ ...KEARNY, notes: 'ANYTIME - Mon,Tue,Wed,Thu,Fri,Sat,Sun', startdate: '11/30/2026', enddate: '12/09/2026' });
    expect(towLine(anytime, TUE_10AM)).toBe('Temporary no parking · Now through Wed Dec 9');
    const oneDay = fromSign({ ...KEARNY, notes: '24 HOURS - Thu Only', startdate: '12/03/2026', enddate: '12/03/2026' });
    expect(towLine(oneDay, TUE_10AM)).toBe('Temporary no parking · Thu Dec 3, all day');
    expect(towLine({ ...oneDay, start: { y: 2026, mo: 12, da: 1 }, end: { y: 2026, mo: 12, da: 1 }, days: null }, TUE_10AM)).toBe('Temporary no parking · All day today');
  });

  it('an all day posting covers every day of its dates, not only the days it names (owner, 2026-12-01)', () => {
    // "24 HOURS - Sun - Mon", Nov 30 to Dec 9: on Tuesday Dec 1 the line warns now, through its last day
    const sunMon = fromSign({ ...KEARNY, notes: '24 HOURS - Sun - Mon', startdate: '11/30/2026', enddate: '12/09/2026' });
    expect(sunMon.days).toBeNull();
    expect(towLine(sunMon, TUE_10AM)).toBe('Temporary no parking · Now through Wed Dec 9');
    expect(towDetail(sunMon)).toContainEqual(['When', 'Nov 30 to Dec 9 · all day']);
    // _24hourenforcement Y over notes with hours and days: every day too
    const flagged = fromSign({ ...KEARNY, _24hourenforcement: 'Y', startdate: '12/03/2026', enddate: '12/05/2026' });
    expect([flagged.allDay, flagged.days]).toEqual([true, null]);
    expect(towLine(flagged, TUE_10AM)).toBe('Temporary no parking · Thu Dec 3 to Sat Dec 5, all day');
    expect(towDetail(flagged)).toContainEqual(['When', 'Dec 3 to Dec 5 · all day']);
    // a posting with hours keeps its days
    expect(fromSign(KEARNY).days).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('street closures (8x25-yybr)', () => {
  const MAIDEN = { case_num: '1590001', type: 'Special Event', status: 'Permitted', start_dt: '2026-12-04T06:00:00.000', end_dt: '2026-12-30T18:00:00.000', veh_imp: 'all-lanes-closed' };
  it('a permitted closure of all lanes is an amber line for both sides', () => {
    const p = fromClosure(MAIDEN);
    expect(p).toMatchObject({ kind: 'hours', side: 'both', who: 'Special event closure' });
    expect(towLine(p, TUE_10AM)).toBe('Street closed · From Fri Dec 4, 6 AM · both sides');
    expect(towLine(p, PST(2026, 12, 10, 9))).toBe('Street closed · Now until Wed Dec 30 · both sides');
    expect(towDetail(p)).toContainEqual(['When', 'Dec 4, 6 AM to Dec 30, 6 PM']);
  });
  it('one day of a shared space reads by its hours; the daily rows make one permit', () => {
    const day = (d) => ({ case_num: '77', type: 'Roadway Shared Spaces', status: 'Permitted', start_dt: `2026-12-0${d}T06:00:00.000`, end_dt: `2026-12-0${d}T18:00:00.000`, veh_imp: 'all-lanes-closed' });
    const pick = towPick([1, 2, 3, 4].map((d) => fromClosure(day(d))), 'North', PST(2026, 12, 1, 19));
    expect(towLine(pick.main.p, PST(2026, 12, 1, 19))).toBe('Street closed · Tomorrow, 6 AM to 6 PM · both sides');
    expect(pick.more).toEqual([]);
  });
  it('an application still in review shows nothing; some lanes closed is the softer line', () => {
    expect(fromClosure({ ...MAIDEN, status: 'Pending Payment' })).toBeNull();
    const vanNess = fromClosure({ ...MAIDEN, type: 'Special Traffic Permit', veh_imp: 'some-lanes-closed', start_dt: '2026-10-02T00:00:00.000', end_dt: '2027-01-01T23:59:00.000' });
    expect(vanNess.kind).toBe('soft');
    expect(towLine(vanNess, TUE_10AM)).toBe('Lane closure permit here, Oct 2 to Jan 1 · tow-away signs may be posted');
  });
});

describe('Clariti permits: the address join', () => {
  it('reads the address, name and type apart', () => {
    expect(claritiAddress(CLARITI_ROW)).toEqual({ n: 1356, name: 'GROVE', type: 'ST' });
    expect(claritiAddress({ permit_address: '555 EL CAMINO DEL MAR', street_name: 'EL CAMINO DEL MAR' })).toEqual({ n: 555, name: 'EL CAMINO DEL MAR', type: '' });
    expect(claritiAddress({ permit_address: '', street_name: 'GROVE' })).toBeNull();
  });
  it('a permit stands on the block when the block lists its street and the number falls in its range', () => {
    expect(onBlock(claritiAddress(CLARITI_ROW), GROVE)).toBe(true);
    expect(onBlock(claritiAddress({ ...CLARITI_ROW, permit_address: '1290 GROVE  ST' }), GROVE)).toBe(false);   // the block before
    expect(onBlock(claritiAddress({ ...CLARITI_ROW, permit_address: '1356 GROVE  AVE' }), GROVE)).toBe(false);  // another street
    expect(onBlock(claritiAddress({ permit_address: '968 BROADWAY', street_name: 'BROADWAY' }), [{ street_name: 'BROADWAY', lo: '968', hi: '999' }])).toBe(true);
  });
  it('only permits whose signs are going up or verified', () => {
    expect(fromClariti(CLARITI_ROW, GROVE)).toMatchObject({ verified: false, kind: 'soft', address: '1356 Grove St', parity: 'even' });
    expect(fromClariti({ ...CLARITI_ROW, phase: 'Active' }, GROVE).verified).toBe(true);
    expect(fromClariti({ ...CLARITI_ROW, phase: 'Payment' }, GROVE)).toBeNull();
    expect(fromClariti({ ...CLARITI_ROW, phase: 'Void' }, GROVE)).toBeNull();
  });
  it('reads softly, with the address and the credit in the details', () => {
    const p = fromClariti(CLARITI_ROW, GROVE);
    expect(towLine(p, TUE_10AM)).toBe('Construction permit here, Dec 3 to Jan 6 · tow-away signs may be posted');
    expect(towDetail(p)).toEqual([['Who', 'Street space permit'], ['Permit', 'SSP-26-08010'], ['Purpose', 'Scaffolding'],
      ['Where', '1356 Grove St, even side'], ['When', 'Dec 3 to Jan 6 · hours not listed'], ['Signs', 'not verified by Public Works yet']]);
    expect(towSource(p, 'Tue, 01 Dec 2026 18:34:30 GMT')).toEqual({ href: 'https://data.sf.gov/d/fxfq-npa9',
      text: 'Source: SF Public Works via DataSF (Public Works Permits issued by Clariti, ODC-BY), updated Dec 1.' });
    expect(towPick([{ ...p, start: { y: 2026, mo: 12, da: 5 } }], '', TUE_10AM)).toBeNull();   // starts Sat, more than 3 days out
  });
});

describe('which permit gets the line', () => {
  const soft = fromClariti({ ...CLARITI_ROW, permit_start_date: '2026-11-25' }, GROVE);
  it('a posting with hours before a construction permit, this side before the other, then the soonest', () => {
    const east = fromSign({ ...KEARNY, sideofstreet: 'E', permitnumber: 'E1' }), west = fromSign({ ...KEARNY, sideofstreet: 'W', permitnumber: 'W1' });
    const pick = towPick([soft, east, west], 'West', TUE_10AM);
    expect(pick.main.p.id).toBe('W1');
    expect(pick.more.map((x) => x.p.id)).toEqual(['E1', 'SSP-26-08010']);
    expect(towPick([soft, east, west], 'East', TUE_10AM).main.p.id).toBe('E1');
  });
  it('a permit listed once per side is one permit: both sides, or no side when one row has none', () => {
    const n = fromSign({ ...KEARNY, sideofstreet: 'N', location_1: 'X -- NORTH --' }), s = fromSign({ ...KEARNY, sideofstreet: 'S' });
    const both = towPick([n, s], 'North', TUE_10AM);
    expect([both.main.p.side, both.more.length]).toEqual(['both', 0]);
    const unsure = towPick([fromSign(KEARNY), s], 'South', TUE_10AM);
    expect([unsure.main.p.side, unsure.more.length]).toEqual(['', 0]);
  });
  it('nothing on the block, nothing to say', () => {
    expect(towPick([], 'North', TUE_10AM)).toBeNull();
    expect(towPick([fromSign({ ...KEARNY, enddate: '11/30/2026' })], 'North', TUE_10AM)).toBeNull();
  });
});

describe('the words', () => {
  it('details for a posting', () => {
    expect(towDetail(fromSign(PACIFIC))).toEqual([['Who', 'Street space permit'], ['Permit', 'SSR-1'],
      ['When', 'Nov 25 to Dec 2 · Mon to Wed · 7 PM to 4 AM'], ['Side', 'south side'], ['Length', '100 ft, 6 signs'], ['Signs', 'posted Nov 23']]);
    expect(towDetail(fromSign(KEARNY))).toContainEqual(['When', 'Nov 30 to Dec 12 · Mon to Sat · 7 AM to 4 PM']);
    expect(towDetail(fromSign(KEARNY))).toContainEqual(['Side', 'not listed']);
    expect(towDetail(fromSign({ ...KEARNY, sideofstreet: 'O' }))).toContainEqual(['Side', 'odd house numbers']);
    expect(towSource(fromSign(KEARNY), 'Tue, 01 Dec 2026 14:10:47 GMT').text).toBe('Source: SF Public Works via DataSF (Parking Signs / Street Space Permits), updated Dec 1.');
    expect(towSource(fromSign(KEARNY), null).text).toBe('Source: SF Public Works via DataSF (Parking Signs / Street Space Permits).');
  });
  it('no em or en dashes anywhere', () => {
    const all = [fromSign(PACIFIC), fromSign(KEARNY), fromClariti(CLARITI_ROW, GROVE),
      fromClosure({ case_num: '1', type: 'Special Event', status: 'Permitted', start_dt: '2026-12-02T09:00:00', end_dt: '2026-12-02T17:30:00', veh_imp: 'all-lanes-closed' })];
    const text = all.flatMap((p) => [towLine(p, TUE_10AM), ...towDetail(p).flat(), towSource(p, 'Tue, 01 Dec 2026 14:10:47 GMT').text]).join('\n');
    expect(text).not.toMatch(/[\u2013\u2014]/);
    expect(text).toContain('Tomorrow, 9 AM to 5:30 PM');
  });
});

describe('loading the block', () => {
  const answer = (rows, lm = 'Tue, 01 Dec 2026 14:10:47 GMT') => ({ ok: true, json: async () => rows, headers: { get: (h) => (h === 'last-modified' ? lm : null) } });
  it('asks each feed by the block, never for names or phones, and joins Clariti through the block\'s addresses', async () => {
    const asked = [];
    const get = async (u) => {
      asked.push(decodeURIComponent(u));
      if (u.includes('sftu-nd43')) return answer([PACIFIC]);
      if (u.includes('8x25-yybr')) return answer([]);
      if (u.includes('3mea-di5p')) return answer(GROVE);
      if (u.includes('fxfq-npa9')) return answer([CLARITI_ROW, { ...CLARITI_ROW, permit_address: '1290 GROVE  ST' }], 'Mon, 30 Nov 2026 10:00:00 GMT');
      throw new Error(u);
    };
    const permits = await towLoad('6564000', get, TUE_10AM);
    expect(permits.map((p) => [p.src, p.id, p.updated])).toEqual([['signs', 'SSR-1', 'Tue, 01 Dec 2026 14:10:47 GMT'], ['clariti', 'SSP-26-08010', 'Mon, 30 Nov 2026 10:00:00 GMT']]);
    expect(asked).toHaveLength(4);
    for (const u of asked.slice(0, 3)) expect(u).toContain("cnn='6564000'");
    expect(asked[1]).toContain("status='Permitted' AND end_dt>='2026-11-30T10:00:00' AND start_dt<='2026-12-05T10:00:00'");
    expect(asked[3]).toContain("street_name in('GROVE') AND phase in('Active','Tow Sign Photo') AND permit_end_date>='2026-11-30' AND permit_start_date<='2026-12-05'");
    expect(asked.join(' ')).not.toMatch(/companyname|companyphone|agent|contact_24_7|case_name/);
  });
  it('a feed that fails adds nothing, and the others still show', async () => {
    const get = async (u) => (u.includes('sftu-nd43') ? answer([KEARNY]) : { ok: false, status: 500, json: async () => ({}) });
    expect((await towLoad('7753000', get, TUE_10AM)).map((p) => p.id)).toEqual(['880001']);
    expect(await towLoad("1' OR 1=1", get, TUE_10AM)).toEqual([]);
  });
  it('builds no Clariti query for a block with no addresses', () => {
    expect(claritiQuery([], TUE_10AM)).toBe('');
    expect(towQueries('1', TUE_10AM).addrs).toContain('$group=street_name');
  });
});
