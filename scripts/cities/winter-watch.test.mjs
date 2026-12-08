// scripts/cities/winter-watch.mjs: reading a city's news for the notice that turns its winter rule on.
import { describe, it, expect } from 'vitest';
import { newsItems, toEmail, email, WATCH, tableItems, isoDate, releaseLead, snowstormKind, torontoEmail, rssItems, calgaryNotices,
  calgaryEmail, edmontonNotices, edmontonEmail } from './winter-watch.mjs';
import { statusCard } from './calgary.mjs';
import { statusLine } from './edmonton.mjs';

// Madison's news listing, trimmed to two summaries as the page writes them (fetched 2026-10-18), plus the notice that
// turned the rule on last winter
const PAGE = `<div class="article-summary">
  <h2 class="article-title u-d--inline"><a href="/news/2025-11-29/madison-declares-a-snow-emergency-winter-parking-rules-are-in-effect-citywide" hreflang="en">Madison Declares a Snow Emergency; Winter Parking Rules Are In Effect Citywide  </a></h2>
  <small class="u-italic u-muted"><span class="article-date">posted <time datetime="2025-11-29T15:02:00-06:00" class="datetime">November 29, 2025</time></span></small></div>
<div class="article-summary">
  <h2 class="article-title u-d--inline"><a href="/news/2025-11-28/mayors-office-update-events" hreflang="en">Mayor&#039;s Office Update &amp; Events</a></h2></div>
<a href="/news/2025-11-29/madison-declares-a-snow-emergency-winter-parking-rules-are-in-effect-citywide">Read more</a>`;

describe('the winter watch', () => {
  it('reads each news item once, with its date and plain title', () => {
    expect(newsItems(PAGE)).toEqual([
      { href: '/news/2025-11-29/madison-declares-a-snow-emergency-winter-parking-rules-are-in-effect-citywide', date: '2025-11-29',
        title: 'Madison Declares a Snow Emergency; Winter Parking Rules Are In Effect Citywide' },
      { href: '/news/2025-11-28/mayors-office-update-events', date: '2025-11-28', title: "Mayor's Office Update & Events" },
    ]);
  });
  it('emails a recent notice about winter parking, once', () => {
    const items = newsItems(PAGE), words = WATCH.madison.words;
    expect(toEmail(items, { words, today: '2025-11-29' }).map((i) => i.date)).toEqual(['2025-11-29']);
    expect(toEmail(items, { words, today: '2025-11-29', seen: [items[0].href] })).toEqual([]);
    expect(toEmail(items, { words, today: '2025-12-05' })).toEqual([]);   // a week later it is old news
  });
  it('says what was posted, where, and how to flip the switch', () => {
    const items = newsItems(PAGE).slice(0, 1);
    const m = email({ id: 'madison', ...WATCH.madison }, items, { site: WATCH.madison.site, state: 'waiting' });
    expect(m.subject).toBe('Madison: Madison Declares a Snow Emergency; Winter Parking Rules Are In Effect Citywide');
    expect(m.text).toContain('https://www.cityofmadison.com/news/2025-11-29/madison-declares-a-snow-emergency');
    expect(m.text).toContain('node scripts/cities/winter.mjs madison on --reason "Madison declared a snow emergency."');
    expect(m.text).toContain('CURB\'s switch says "waiting"');
    expect(m.html).not.toMatch(/<script/);
  });
});

// ---- Toronto: toronto.ca/news lists releases as a table; a release's lead says whether it declares or ends a Major
// Snowstorm Condition ----

// The listing as toronto.ca wrote it (news page 10, fetched 2026-10-20: the week of January 25, 2026), trimmed to five rows
const TABLE = `<table class="cot-table">
<caption class="sr-only">List of Media Room Items</caption>
<thead><tr class="hidden-xs hidden-print"><th class="listTitle">Title</th><th class="listDate">Date&nbsp;Released</th><th class="listCategory">Type</th></tr></thead>

<tr>
	<td><a href="https://www.toronto.ca/news/toronto-on-the-menu-winterlicious-begins-today/">Toronto on the menu: Winterlicious begins today</a></td>
	<td>Jan 30, 2026</td>
	<td>News&nbsp;Release</td>
</tr>
<tr>
	<td><a href="https://www.toronto.ca/news/city-of-toronto-activates-second-major-snow-event-response-plan-of-the-year-declaring-major-snowstorm-condition-and-significant-weather-event/">City of Toronto activates second Major Snow Event Response Plan of the year, declaring Major Snowstorm Condition and Significant Weather Event</a></td>
	<td>Jan 25, 2026</td>
	<td>News&nbsp;Release</td>
</tr>
<tr>
	<td><a href="https://www.toronto.ca/news/major-snowstorm-condition-and-significant-weather-event-declarations-ending/">Major Snowstorm Condition and Significant Weather Event declarations ending</a></td>
	<td>Jan 19, 2026</td>
	<td>News&nbsp;Release</td>
</tr>
<tr>
	<td><a href="https://www.toronto.ca/news/city-of-toronto-activates-new-snow-event-response-plan-as-major-snowstorm-condition-and-significant-weather-event-declared/">City of Toronto activates new snow event response plan as Major Snowstorm Condition and Significant Weather Event declared</a></td>
	<td>Jan 15, 2026</td>
	<td>News&nbsp;Release</td>
</tr>
<tr>
	<td><a href="https://www.toronto.ca/news/winter-fun-returns-as-the-earl-bales-ski-and-snowboard-centre-opens-for-2026/">Winter fun returns as the Earl Bales Ski and Snowboard Centre opens for 2026</a></td>
	<td>Jan 6, 2026</td>
	<td>News&nbsp;Release</td>
</tr>
</table>`;
// The head of the February 10, 2026 release, as served
const RELEASE = '<meta name="description" content="News Release February 10, 2026 The Major Snowstorm Condition and Significant Weather Event declarations, which came into effect on Sunday, January 25, will end today at 5 p.m. The declarations helped to expedite plowing and snow removal after Toronto received approximately 90 cm of snow in two snowstorms in January, which opened up access for emergency and transit vehicles and improved accessibility of residential streets, sidewalks, bike lanes and school bus loading zones. From January 16 to [&hellip;]">';
// Every snow release on toronto.ca/news, 2022 to 2026 (2024 had none), its lead (the start of the page's description, fetched
// 2026-10-20) and what it says
const RELEASES = [
  ['declared', 'City of Toronto declares major snow storm condition ahead of snow removal operations', 'News Release January 17, 2022 The City of Toronto has declared a major snow storm condition in Toronto in response to the heavy and disruptive snowfall that occurred today, receiving five centimetres an hour at its peak.'],
  ['mentions', 'City to begin towing vehicles abandoned or illegally parked as major snow clean-up continues, snow removal operations begin Wednesday', 'News Release January 18, 2022 Starting Wednesday, January 19, the City of Toronto will be tagging and towing abandoned vehicles that are parked illegally as well as those parked on designated snow routes that are impeding the work of snow plows and other snow clearing efforts and/or TTC vehicles.'],
  ['mentions', 'City of Toronto provides Major Snow Event Post-Operational Report', 'News Release March 22, 2022 A City of Toronto staff report going before the Infrastructure and Environment Committee on March 29 details the City’s response to the January 17 snow storm.'],
  ['declared', 'City of Toronto prepares for snow removal operations by declaring a major snowstorm condition', 'News Release March 4, 2023 The City of Toronto has declared a major snowstorm condition in Toronto in preparation for snow removal operations, which are anticipated to begin on Monday.'],
  ['declared', 'City of Toronto declares Major Snowstorm Condition and Significant Weather Event ahead of snow operations', 'News Release February 12, 2025 The City of Toronto is declaring a Major Snowstorm Condition and Significant Weather Event in Toronto in advance of the heavy snowfall that is expected to begin Wednesday evening.'],
  ['mentions', 'Crews continue clearing snow across Toronto, City of Toronto now accepting service requests after snowstorm', 'News Release February 14, 2025 City of Toronto crews and contractors are continuing to work 24/7 to clear snow from roads, sidewalks and bikeways across the city ahead of further anticipated snowfall this weekend.'],
  ['mentions', 'Snow clearing continues around the clock, residents reminded not to park on snow routes', 'News Release February 17, 2025 City of Toronto crews and contractors are continuing to work 24/7 to clear snow from roads and sidewalks after 16 to 23 centimetres of snow fell across the city over the weekend.'],
  ['ended', 'Major Snowstorm Condition and Significant Weather Event Declarations End', 'News Release March 5, 2025 The Major Snowstorm Condition and Significant Weather Event declarations, which came into effect on Wednesday, February 12, ended at 4 p.m. today.'],
  ['declared', 'City of Toronto activates new snow event response plan as Major Snowstorm Condition and Significant Weather Event declared', 'News Release January 15, 2026 The City of Toronto is activating its new Major Snow Event Response Plan (MSERP) and declaring a Major Snowstorm Condition and Significant Weather Event starting at 5 p.m. today in response to severe winter weather.'],
  ['ended', 'Major Snowstorm Condition and Significant Weather Event declarations ending', 'News Release January 19, 2026 The Major Snowstorm Condition and Significant Weather Event declarations, which came into effect on Thursday, January 15, will end at 5 p.m. today.'],
  ['declared', 'City of Toronto activates second Major Snow Event Response Plan of the year, declaring Major Snowstorm Condition and Significant Weather Event', 'News Release January 25, 2026 The City of Toronto is activating its Major Snow Event Response Plan (MSERP) and declaring a Major Snowstorm Condition and Significant Weather Event, effective immediately.'],
  ['ended', 'Snowstorm declarations ending, drivers still reminded not to park where temporary orange “Snow Removal” signs are posted', 'News Release February 10, 2026 The Major Snowstorm Condition and Significant Weather Event declarations, which came into effect on Sunday, January 25, will end today at 5 p.m.'],
];

describe('the winter watch: Toronto', () => {
  it('reads the listing table: link, date, title and type, each once', () => {
    const items = tableItems(TABLE);
    expect(items).toHaveLength(5);
    expect(items[1]).toEqual({ href: 'https://www.toronto.ca/news/city-of-toronto-activates-second-major-snow-event-response-plan-of-the-year-declaring-major-snowstorm-condition-and-significant-weather-event/',
      date: '2026-01-25', title: 'City of Toronto activates second Major Snow Event Response Plan of the year, declaring Major Snowstorm Condition and Significant Weather Event', type: 'News Release' });
    expect(isoDate('Feb 10, 2026')).toBe('2026-02-10');
    expect(isoDate('September 7, 2026')).toBe('2026-09-07');
    expect(isoDate('soon')).toBe(null);
  });
  it('emails a recent snowstorm release, not Winterlicious, once', () => {
    const items = tableItems(TABLE), words = WATCH.toronto.words;
    expect(toEmail(items, { words, today: '2026-01-25' }).map((i) => i.date)).toEqual(['2026-01-25']);
    // the page as it stood on January 18: the declaration of the 15th is still news (three days back)
    expect(toEmail(items.filter((i) => i.date <= '2026-01-18'), { words, today: '2026-01-18' }).map((i) => i.date)).toEqual(['2026-01-15']);
    expect(toEmail(items, { words, today: '2026-01-25', seen: [items[1].href] })).toEqual([]);
    expect(toEmail(items, { words, today: '2026-01-30' })).toEqual([]);   // Winterlicious is not winter parking
  });
  it('reads a release\'s lead from its page', () => {
    expect(releaseLead(RELEASE)).toMatch(/^The Major Snowstorm Condition and Significant Weather Event declarations, which came into effect on Sunday, January 25, will end today at 5 p\.m\./);
  });
  it('tells a declaration from its end and from a mention, for every snow release from 2022 to 2026', () => {
    for (const [kind, title, lead] of RELEASES) expect(snowstormKind(title, lead), title).toBe(kind);
    for (const [, title] of RELEASES) expect(WATCH.toronto.words.test(title), title).toBe(true);
    // the lead decides when the title doesn't say
    expect(snowstormKind('City of Toronto Winter Storm Update', 'The City of Toronto has declared a Major Snowstorm Condition starting at 7 p.m.')).toBe('declared');
    expect(snowstormKind('City of Toronto Winter Storm Update', 'The Major Snowstorm Condition declaration ended at noon today.')).toBe('ended');
  });
  it('says what was posted and which command flips the switch', () => {
    const city = { id: 'toronto', ...WATCH.toronto };
    const on = torontoEmail(city, [{ href: 'https://www.toronto.ca/news/x/', date: '2026-01-25', title: 'City of Toronto activates second Major Snow Event Response Plan of the year, declaring Major Snowstorm Condition and Significant Weather Event', kind: 'declared',
      lead: 'The City of Toronto is activating its Major Snow Event Response Plan (MSERP) and declaring a Major Snowstorm Condition and Significant Weather Event, effective immediately.' }], { state: 'waiting' });
    expect(on.subject).toBe('Toronto declared a Major Snowstorm Condition: City of Toronto activates second Major Snow Event Response Plan of the year, declaring Major Snowstorm Condition and Significant Weather Event');
    expect(on.text).toContain('node scripts/cities/winter.mjs toronto on --reason "Toronto declared a Major Snowstorm Condition."');
    expect(on.text).toContain('effective immediately');
    expect(on.text).toContain('CURB\'s switch says "waiting"');
    const off = torontoEmail(city, [{ href: 'https://www.toronto.ca/news/y/', date: '2026-02-10', title: 'Snowstorm declarations ending', kind: 'ended', lead: '' }], { state: 'on' });
    expect(off.subject).toBe('Toronto ended its Major Snowstorm Condition: Snowstorm declarations ending');
    expect(off.text).toContain('node scripts/cities/winter.mjs toronto waiting');
    expect(off.text).not.toContain('toronto on');
    const both = torontoEmail(city, [{ href: 'a', date: '2026-01-19', title: 'A', kind: 'ended' }, { href: 'b', date: '2026-01-19', title: 'B', kind: 'mentions' }], { state: 'on' });
    expect(both.subject).toBe('Toronto ended its Major Snowstorm Condition (2 releases)');
    for (const m of [on, off, both]) {
      expect(m.html).not.toMatch(/<script/);
      // the watch's own words: no dashes as punctuation, no "~" before numbers
      expect(m.text.replace(/https?:\S+/g, '').replace(/ --\w+/g, '')).not.toMatch(/[—–~]| - /);
    }
  });
});

// ---- Calgary: the status card on calgary.ca/snow (statusCard() in calgary.mjs) and the newsroom's RSS feed ----

// The card as served on 2026-11-30 (fragment no-snow-ban), trimmed, and the City's other fragment, snow-ban-in-effect
const CARD_OFF = `<div class="background-image" style=" background-image: url('/content/experience-fragments/www/snow/snow-route-parking-ban-alert/no-snow-ban/_jcr_content/root/maincontentpar/card_set_copy/cards/card_item_copy_copy_/image.img.85.640.jpg');"></div>
  <div class="card-body"><div class="card-header-wrapper"><h3 class="card-title">
      Parking is allowed on Snow Routes
  </h3><span class="card-context-title">Current status: Parking ban not declared</span></div>`;
const CARD_ON = CARD_OFF.replace('no-snow-ban', 'snow-ban-in-effect').replace('Parking is allowed', 'Parking is not allowed')
  .replace('Parking ban not declared', 'Parking ban declared');
// The newsroom feed as served on 2026-11-30 (newsroom.calgary.ca/tagfeed/en/tags/transportation,city__news), trimmed to its
// first item (description cut to its first sentence), plus two ban releases as the feed would carry them: the titles are the
// City's (2018), the dates are for the test
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:pp="http://www.presspage.com/rss/" version="2.0">
  <channel><title><![CDATA[City of Calgary Newsroom]]></title><link>https://newsroom.calgary.ca/</link>
    <pubDate>Mon, 30 Nov 2026 16:48:26 +0000</pubDate><item>
      <title>Calgary water restrictions expected to remain in place until next week</title>
      <link>https://newsroom.calgary.ca/calgary-water-restrictions-expected-to-remain-in-place-until-next-week/</link>
      <guid>https://newsroom.calgary.ca/calgary-water-restrictions-expected-to-remain-in-place-until-next-week/</guid><pp:caseid>826207</pp:caseid><description><![CDATA[<p><span>The City of Calgary now expects to lift water restrictions next week after the discovery of a potential worker safety issue prompted a change in plans.</span></p>]]></description><category><![CDATA[city news,banner]]></category>
      <pubDate>Mon, 30 Nov 2026 10:48:26 -0600</pubDate>
    </item><item>
      <title>Snow route parking ban to come into effect at 10 a.m. on Wednesday, Oct 3</title>
      <link>https://newsroom.calgary.ca/snow-route-parking-ban-to-come-into-effect/</link>
      <description><![CDATA[<p>The City of Calgary is declaring a snow route parking ban, beginning at 10 a.m. on Wednesday.</p><p>More.</p>]]></description>
      <pubDate>Tue, 01 Dec 2026 05:30:00 +0000</pubDate>
    </item><item>
      <title>Snow route parking ban to be lifted at 6 a.m. on Friday, October 5</title>
      <link>https://newsroom.calgary.ca/snow-route-parking-ban-to-be-lifted/</link>
      <description><![CDATA[<p>The snow route parking ban will be lifted at 6 a.m. on Friday.</p>]]></description>
      <pubDate>Thu, 03 Dec 2026 18:00:00 +0000</pubDate>
    </item>
  </channel></rss>`;

describe('the winter watch: Calgary', () => {
  it('reads the feed: link, the City\'s date, title and first sentence, each once', () => {
    const items = rssItems(FEED, 'America/Edmonton');
    expect(items).toHaveLength(3);
    expect(items[0]).toEqual({ href: 'https://newsroom.calgary.ca/calgary-water-restrictions-expected-to-remain-in-place-until-next-week/', date: '2026-11-30',
      title: 'Calgary water restrictions expected to remain in place until next week',
      lead: 'The City of Calgary now expects to lift water restrictions next week after the discovery of a potential worker safety issue prompted a change in plans.' });
    expect(items[1].date).toBe('2026-11-30');   // 05:30 UTC on Dec 1 is the evening of Nov 30 in Calgary
    expect(items[1].lead).toBe('The City of Calgary is declaring a snow route parking ban, beginning at 10 a.m. on Wednesday.');
    expect(rssItems('<rss><channel><title>empty</title></channel></rss>', 'America/Edmonton')).toEqual([]);
  });
  it('emails the card when it turns declared, and when it turns back (the ban lifted), once each', () => {
    const news = [], today = '2026-12-01';
    // the first reading of a quiet card says nothing; a declared one is news
    expect(calgaryNotices({ card: statusCard(CARD_OFF), news, today })).toEqual({ items: [], card: 'not declared' });
    const on = calgaryNotices({ card: statusCard(CARD_ON), news, today, memory: { card: 'not declared' } });
    expect(on.card).toBe('declared');
    expect(on.items).toEqual([{ href: 'https://www.calgary.ca/roads/conditions/snow-route-parking-bans.html', date: today,
      title: 'Parking is not allowed on Snow Routes', lead: 'Current status: Parking ban declared', kind: 'declared', card: true }]);
    expect(calgaryNotices({ card: statusCard(CARD_ON), news, today }).items.map((i) => i.kind)).toEqual(['declared']);
    // while it stays declared, nothing more; then lifted
    expect(calgaryNotices({ card: statusCard(CARD_ON), news, today, memory: { card: 'declared' } }).items).toEqual([]);
    const off = calgaryNotices({ card: statusCard(CARD_OFF), news, today, memory: { card: 'declared' } });
    expect(off).toMatchObject({ card: 'not declared', items: [{ kind: 'lifted', card: true, title: 'Parking is allowed on Snow Routes' }] });
    expect(calgaryNotices({ card: statusCard(CARD_OFF), news, today, memory: { card: 'not declared' } }).items).toEqual([]);
    // an unreadable card (the page down or redesigned) keeps the last reading and emails nothing
    expect(calgaryNotices({ card: statusCard('<html>no card</html>'), news, today, memory: { card: 'declared' } })).toEqual({ items: [], card: 'declared' });
  });
  it('emails a recent ban release, not the water news, once', () => {
    const news = rssItems(FEED, 'America/Edmonton'), card = statusCard(CARD_OFF), memory = { card: 'not declared' };
    // the feed as it stood on December 1 (the lifting came later)
    expect(calgaryNotices({ card, news: news.filter((i) => i.date <= '2026-12-01'), today: '2026-12-01', memory }).items.map((i) => [i.kind, i.title])).toEqual([
      ['declared', 'Snow route parking ban to come into effect at 10 a.m. on Wednesday, Oct 3']]);
    expect(calgaryNotices({ card, news, today: '2026-12-03', memory }).items.map((i) => i.kind)).toEqual(['declared', 'lifted']);
    expect(calgaryNotices({ card, news, today: '2026-12-03', memory: { ...memory, seen: [news[1].href, news[2].href] } }).items).toEqual([]);
    expect(calgaryNotices({ card, news, today: '2026-12-10', memory }).items).toEqual([]);   // a week later it is old news
  });
  it('says what the City posted and which command flips the switch', () => {
    const city = { id: 'calgary', ...WATCH.calgary };
    const on = calgaryEmail(city, calgaryNotices({ card: statusCard(CARD_ON), news: [], today: '2026-12-01' }).items, { state: 'waiting' });
    expect(on.subject).toBe('Calgary declared a snow route parking ban: Parking is not allowed on Snow Routes');
    expect(on.text).toContain('The status card on calgary.ca/snow now says: Parking is not allowed on Snow Routes. Current status: Parking ban declared');
    expect(on.text).toContain('https://www.calgary.ca/roads/conditions/snow-route-parking-bans.html');
    expect(on.text).toContain('tell Claude "Calgary winter on"');
    expect(on.text).toContain('node scripts/cities/winter.mjs calgary on --reason "Calgary declared a snow route parking ban."');
    expect(on.text).toContain('CURB\'s switch says "waiting"');
    const off = calgaryEmail(city, [{ href: 'https://newsroom.calgary.ca/x/', date: '2026-12-03', title: 'Snow route parking ban to be lifted at 6 a.m. on Friday, October 5', kind: 'lifted',
      lead: 'The snow route parking ban will be lifted at 6 a.m. on Friday.' }], { state: 'on' });
    expect(off.subject).toBe('Calgary lifted its snow route parking ban: Snow route parking ban to be lifted at 6 a.m. on Friday, October 5');
    expect(off.text).toContain('node scripts/cities/winter.mjs calgary waiting');
    expect(off.text).toContain('"The snow route parking ban will be lifted at 6 a.m. on Friday."');
    expect(off.text).not.toContain('calgary on');
    const mention = calgaryEmail(city, [{ href: 'https://newsroom.calgary.ca/y/', date: '2026-12-02', title: 'Snow Route Parking Ban: Update', kind: 'mentions' }], { state: 'on' });
    expect(mention.subject).toBe('Calgary mentions its snow route parking ban: Snow Route Parking Ban: Update');
    expect(mention.text).toContain('Nothing to switch');
    expect(mention.text).not.toContain('winter.mjs');
    for (const m of [on, off, mention]) {
      expect(m.html).not.toMatch(/<script/);
      // the watch's own words: no dashes as punctuation, no "~" before numbers
      expect(m.text.replace(/https?:\S+/g, '').replace(/ --\w+/g, '')).not.toMatch(/[—–~]| - /);
    }
  });
});

// ---- Edmonton (2026-12-08): the status line on the seasonal parking ban page, and the Media Releases open data ----
describe('Edmonton: the ban page and the City\'s releases', () => {
  const page = (msg) => `<main><div class="flex-alert flex-alert--info" role="alert"><p>${msg}</p></div></main>`;
  const NONE = statusLine(page('There is no parking ban in effect at this time.'));   // the page on 2026-12-08
  const ON = statusLine(page('A Phase 1 parking ban is in effect on major roads and bus routes.'));
  const rel = (date, headline, url = 'https://www.edmonton.ca/news/' + date) => ({ date_issued: date + 'T00:00:00.000', headline, release_url: url });
  const START = rel('2026-12-16', 'Citywide Phase 1 parking ban (major roads and bus routes) takes effect December 17 at 7 p.m.');
  const END = rel('2026-12-19', 'Phase 1 parking ban ends Saturday at 7 a.m.');
  const OTHER = rel('2026-12-16', 'City increases winter weather support for Edmontonians in need');
  it('reads the line: no ban is phase 0, a Phase 1 ban is phase 1', () => {
    expect(NONE).toEqual({ text: 'There is no parking ban in effect at this time.', phase: 0 });
    expect(ON.phase).toBe(1);
  });
  it('emails a ban on the page once, its end once, and nothing on a first reading of no ban', () => {
    expect(edmontonNotices({ line: NONE, releases: [], today: '2026-12-16' })).toEqual({ items: [], phase: 0 });
    const on = edmontonNotices({ line: ON, releases: [], today: '2026-12-17', memory: { phase: 0 } });
    expect(on.items.map((i) => i.kind)).toEqual(['declared']);
    expect(on.phase).toBe(1);
    expect(edmontonNotices({ line: ON, releases: [], today: '2026-12-17', memory: { phase: 1 } }).items).toEqual([]);
    expect(edmontonNotices({ line: NONE, releases: [], today: '2026-12-20', memory: { phase: 1 } }).items.map((i) => i.kind)).toEqual(['lifted']);
    // an unreadable page keeps the last reading and emails nothing from it
    expect(edmontonNotices({ line: { text: null, phase: null }, releases: [], today: '2026-12-17', memory: { phase: 1 } })).toEqual({ items: [], phase: 1 });
  });
  it('emails ban releases from the last 3 days, once each, with the start date for the switch', () => {
    const got = edmontonNotices({ line: NONE, releases: [START, OTHER], today: '2026-12-16', memory: { phase: 0 } });
    expect(got.items).toEqual([{ href: START.release_url, date: '2026-12-16', title: START.headline, kind: 'declared', from: '2026-12-17', time: '19:00' }]);
    expect(edmontonNotices({ line: NONE, releases: [START], today: '2026-12-16', memory: { phase: 0, seen: [START.release_url] } }).items).toEqual([]);
    expect(edmontonNotices({ line: NONE, releases: [START], today: '2026-12-25', memory: { phase: 0 } }).items).toEqual([]);   // old news
    expect(edmontonNotices({ line: NONE, releases: [END], today: '2026-12-19', memory: { phase: 0 } }).items.map((i) => i.kind)).toEqual(['lifted']);
  });
  it('words the email with the switch command, in the City\'s words, with no dashes', () => {
    const city = { id: 'edmonton', ...WATCH.edmonton };
    const { items } = edmontonNotices({ line: NONE, releases: [START], today: '2026-12-16', memory: { phase: 0 } });
    const m = edmontonEmail(city, items, { state: 'waiting' });
    expect(m.subject).toBe(`Edmonton declared a Phase 1 parking ban: ${START.headline}`);
    expect(m.text).toContain('node scripts/cities/winter.mjs edmonton on --reason "Edmonton declared a Phase 1 parking ban." --from 2026-12-17');
    expect(m.text).toContain('takes effect 2026-12-17 at 19:00');
    expect(m.text + m.html).not.toMatch(/[—–]/);
    const off = edmontonEmail(city, edmontonNotices({ line: NONE, releases: [], today: '2026-12-20', memory: { phase: 1 } }).items, { state: 'on' });
    expect(off.text).toContain('node scripts/cities/winter.mjs edmonton waiting');
  });
});
