# Building a city's data

How each new city's data is built, for the generic city page (`scripts/cities/city-page.mjs`, `lib/city.js`).
Boston was built by hand first (`scripts/cities/boston.mjs`, `boston-page.mjs`); every city after it follows this
file. The reasons are in [README.md](README.md), the checklist in [adding-a-city.md](adding-a-city.md).

## What a city's build writes

| File | What it is |
|---|---|
| `scripts/cities/<id>.mjs` | The build script. Fetches the City's open data (raw downloads cached in `private/cache/<id>/`, which is gitignored), converts it, writes the three data files below. Re-runnable; `--refresh` fetches again. Fails loudly when the City's data changes shape. |
| `scripts/cities/<id>.test.mjs` | Vitest tests for the parsing and decoding, with real rows from the City's data and the expected rules. |
| `data/<id>/segments.json` | Every block side with an enforced rule, in the format below. |
| `data/<id>/city.json` | The city's facts: time zone, holidays, map view, fine, sources, words. |
| `data/<id>/report.json` | Counts, what was skipped and why, and any cross-check against the City's tickets. |
| `docs/multi-city/<id>.md` | A short research page: how the rule works, the data, the gaps, questions for the City. No names of people. |

`<id>` is lowercase with dashes: `oakland`, `santa-monica`, `new-york`, `washington-dc`.

## segments.json

The same format as `data/boston/segments.json`, so the page reads every city the same way:

```
{ "_meta": { "generated": "<ISO date>", "sources": [...], "format": "<one line>" },
  "b": [ { "c": "<block id>", "s": "<street>", "l": "<from street> - <to street>",
           "h": "<neighborhood>", "n": [<lowest>, <highest house number>], "o": "L" | "R",
           "g": [[lng, lat], ...],
           "d": [ ["L" | "R", "<side label>", [ <rule>, ... ]], ... ] } ] }
```

- `c`: the City's own id for the block or segment, stable between data refreshes (saved alerts depend on it). String.
- `s`: the street as people say it ("Telegraph Ave", "W 9th St"). `l`: the two cross streets joined by ` - `.
- `h`, `n`, `o` are optional. `o` is the side with the odd house numbers, when the data says.
- `z` is optional: the block's zone letters where the City calls its rule by zone (Trois-Rivières's snow removal zones, "A";
  two letters, the zone holding most of it first, for a street along the line between two zones, "BA"). The page carries it
  onto each rule (`row.zone`) and a saved alert keeps it.
- `g`: the street centerline of that block, first point to last, coordinates to 6 decimals. **L and R are the
  left and right side looking from the first point to the last.** Get this right: the map draws each side's
  line on that side of the street.
- Side label: what the sign or the City calls that side. Compass ("North", "Southeast": see `compass()` in
  `scripts/cities/boston.mjs`) or "Odd side" / "Even side".
- Only rules that get a ticket or a tow. Leave out voluntary or unposted sweeping, and say how much in the report.

A **rule** is one of:

```
[ dow, from, to, weeks, months, flags ]           a weekly or monthly rule
[ -1,  from, to, 0,     0,      flags, [dates] ]  a rule on listed dates
[ -1,  from, to, 0,     0,      flags, "name" ]   a rule on a list stored once in the file's `dates` (Madison's winter rule)
```

- `dow`: JavaScript weekday, 0 = Sunday to 6 = Saturday.
- `from`, `to`: the window in the city's local time, hours 0 to 24. Whole hours as numbers (`8`, `12`); a
  window with minutes as a `"H:MM"` string (`"9:30"`). A window that crosses midnight has `to` smaller than `from`.
  Overnight windows that start at 12:01 AM use `0`.
- `weeks`: which occurrences of that weekday in the month, bit 0 = the 1st, bit 4 = the 5th. Every week = 31.
  "1st and 3rd" = 5. "2nd and 4th" = 10.
- `months`: the season, bit 0 = January to bit 11 = December. 0 = all year. April to November = 2040.
- `flags`: 1 = not suspended on holidays (an overnight program that runs anyway), 2 = towable, 4 = a side-switching rule shown
  as tonight's side, applied only while the City enforces it (`winter` in city.json and the switch in `data/<id>/winter.json`,
  see madison.md), 8 = it closes both sides (Milwaukee's winter ban on bus routes, see milwaukee.md), 16 = a sweep by City
  crews that the City's other holidays stop too (city.json `cityHolidays`, the dates that stop only these rules: San Jose's
  major roads, where the contractor's residential sweeps keep those days), 32 = a no parking rule, not a sweep (Toronto's North
  York night ban: its night push and its sheet say "no parking"). city.json `winter` may add
  `night: 'evening'` (the evening's date names the side), `permit: true` (for cars with a permit), or `declared: true` (a rule
  that follows the City's declaration, all day on both sides while the switch is on, with one alert when it turns on: Toronto's
  snow routes, `start: 0, end: 24`, see toronto.md), with `nightly` when the City calls each night (Ottawa, Sherbrooke,
  Trois-Rivières): `{ default: 'on' | 'off', decides?: hour, zones?: ['A', 'B', 'C'], windows?: { overnight: [19, 7] },
  call, none?, why?, lifted?, offDays? }`, and `data/<id>/winter.json` then lists the City's calls as `nights` by the date each
  window starts on (see ottawa.md, sherbrooke.md, trois-rivieres.md and CLAUDE.md); `words.what` names what a map without sweeping is about ("night parking"),
  `words.tagline` what it shows of each curb (its descriptions and share card), `words.alerts` the data notes' sentence on alerts,
  `words.source` what the page (menu, welcome card, descriptions, manifest) and the share card's "from …" name when it is not
  the City's open data (Lodi: "the Borough's parking code"),
  and `credit` (with `creditUrl`) a credit line the City asks for, shown in the menu and the welcome card.
- A paid rule (flag 128, a city with `kinds`) may name its rate at `rule[7]`, a key of the file's top level `paid`: `{ "MB2": {
  "rate": ["€2.75", "€4.00"], "max": 120, "zone": "Àrea Verda (residents first)" } }` (rate one amount or a span, written the way
  English writes money; max in minutes; zone the card's words, translated in city.json `words_es.zones`). `rule[6]` is then `0`
  when the rule lists no dates. The paid card shows them (Barcelona: [barcelona.md](barcelona.md)).
- A season that starts or ends inside a month (Stockholm's service days, 1 November to 15 May) keeps its months in `months`
  (November to May) and gives its first and last day at `rule[8]`, `"MM-DD/MM-DD"`, with `0` at `rule[6]` and `rule[7]` when it
  has no dates and no rate: `[2, 8, 16, 31, 3103, 1, 0, 0, "11-01/05-15"]`. lib/city.js treats a date outside it as out of season
  (no sweep, no alert, no holiday card), the sheet says "Swept November 1 to May 15", and a saved alert keeps it (api/_spot.js).
  Odd or even ISO weeks ("udda veckor") are listed dates ([stockholm.md](stockholm.md)), and so is a weekday on odd or even calendar
  dates ("venerdì dispari", [florence.md](florence.md)), and a day of the month ("Gäller den 24:e varje månad": one list per day, "d24",
  from the first of the build's month, so the page never reads a month whose date is past as off season: [malmo.md](malmo.md); the
  street pages say "on the 24th of every month").
- `dates`: local dates `"YYYY-MM-DD"`, for cities that publish dates instead of a pattern (Chicago, Saint Paul,
  Norfolk). List every date the build knows, at least through the end of the current season. When thousands of sides
  share a list, store it once in the file's top level `dates: { name: [...] }` and name it in the rule.

Keep `segments.json` under about 6 MB. If a city is bigger, say so in the report; don't drop data to fit.

## city.json

```
{ "id": "oakland", "name": "Oakland", "region": "California", "tz": "America/Los_Angeles",
  "center": [lat, lng], "zoom": 14, "bounds": [[south, west], [north, east]],
  "holidays": { "2026-01-01": "New Year's Day", ... },      2026 and 2027, the City's own list
  "holidaysSource": "<url>", "holidayRule": "all" | "daytime",
  "fine": "$72", "tow": "no" | "yes" | "sometimes", "fineSource": "<url>",
  "agency": "Oakland Public Works", "scheduleUrl": "<the City's own sweeping page>",
  "sources": [ { "name": "...", "url": "...", "license": "...", "fetched": "<date>" } ],
  "words": { "rule": "<one sentence a resident would recognize>",
             "afterpass": "<the sheet's one line under the schedule: season, fine, tow>",
             "dataNotes": "<two or three sentences: where the schedule comes from and how it was placed>" },
  "neighborhoods": [ { "name": "...", "bbox": "w,s,e,n" } ]   optional, for the welcome card
}
```

- `holidayRule`: `all` when a holiday cancels every sweep that day, `daytime` when overnight sweeps still run
  (Boston). A City that moves a sweep to a make-up day: say so in `words.afterpass` and the report.
- `bounds` frames the City's streets, `center` and `zoom` the opening view (zoom 14 or 15, the busiest area).
- `fine` is written the way English writes money, the sign first in any currency: "$72", "€100", "£80" (the pages, the
  pushes and the French and Spanish layers turn it around where they must: "100 €"). A discount or a range goes in `fineNote`.
- `region` is the state or province in the US and Canada, the country anywhere else ("Argentina", "Spain", "United Kingdom",
  "France"): /cities groups the cards by it, and the weather reads Fahrenheit only in a US state. A city in Europe goes on
  Europe's map by its `center` (see [europe.md](europe.md)).
- `languages` lists the page's languages besides English, each with its words for the city's own sentences: `['fr', 'en']` and
  `words_fr` (Montréal), `['es']` or `['es-ES']` and `words_es` (Buenos Aires, Barcelona), `['sv', 'en']` and `words_sv`
  (Stockholm: `rule`, `when`, `afterpass`, `dataNotes`, `alerts`, `holidays`, `source`, `credit`, `fineNote`, and `pages`, the
  readable pages' own phrases such as its sources' names; Malmö adds `terms`, the City's word for its rule where the layer says
  servicetid: miljöparkering, and `fact`, the card's short label for it: "Städning"), `['it', 'en']` and `words_it` (Florence: the
  same keys, and `name`, the city's name in Italian, "Firenze"), `['pt-PT', 'en']` (or Brazil's `'pt-BR'`) and `words_pt` (Lisbon:
  the same keys, `paidNote`, `paidAfterpass`, `name` for its own name, "Lisboa", and `hood`, its word for a neighborhood), and
  `['da', 'en']` and `words_da` (Copenhagen: the same keys, `paidNote`, `paidAfterpass`, and `zones`, the paid card's zone lines in
  Danish). Money outside euros, pounds and dollars is written with its code first, as English does: "SEK 1,100", "DKK 510".

## report.json

Counts in and out (rows, segments, blocks, sides, rules), what was skipped with a reason and a few examples,
the season, and a cross-check whenever the City publishes tickets with time and place: of last year's street
cleaning tickets, how many land on a block side the data says is swept that day and hour. That number is how
we know an old schedule is still the one on the signs.

## Rules for the build

- Use only the City's published data and the City's own pages. Note every assumption and anything unverified.
- Never copy people's names, phone numbers, plates or addresses tied to a person into any file.
- Only touch your city's files (the table above). Shared files (`lib/`, `index.html`, other cities,
  `package.json`, `vercel.json`) change in one place, by the project owner: say what you need instead.
