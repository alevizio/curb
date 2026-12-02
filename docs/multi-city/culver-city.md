# Culver City

Built 2026-12-02 as a preview and made public the same day (the owner's pick, "Make it public now"). Data build: `scripts/cities/culver-city.mjs` → `data/culver-city/` (format in
[city-build.md](city-build.md)); tests: `scripts/cities/culver-city.test.mjs`.

## Permission

The City's street sweeping layer states no license, so CURB asked first (1 Dec 2026). The City Traffic Engineer
(Mobility and Traffic Engineering Division) answered on 2 Dec 2026:

1. CURB may use the layer: it is public domain, and the City provides it "as is" with no warranties.
2. The move to 2 hour windows is finished, and the revised signs are posted.
3. The night sweeping routes are only on the nighttime map, not in the layer.

CURB has asked whether the nighttime map's layer (Parking_Nighttime_WFL1 on the same ArcGIS organization) is public
domain too. Until it says yes, the night routes stay off the map.

## How the rule works

- **Posted, weekly, two hours.** Each side of a street has its own weekday and a 2 hour window between 8 AM and 3 PM
  (one short stretch downtown: Tuesday 6 to 7 AM). In November 2025 the City moved every window from 4 hours to 2 and
  re-signed the streets from east to west ([Street Sweeping](https://www.culvercity.gov/Services/Parking-Streets-Transportation/Street-Sweeping),
  "The new street sweeping windows will take effect as soon as new signs are in place"). The City says the new signs
  are all up.
- **Holidays** (the [City Hall](https://www.culvercity.gov/City-Hall) holiday table): "No Street Sweeping" on New
  Year's Day, Memorial Day, Independence Day, Labor Day, Thanksgiving Day and Christmas Day; "Normal Street Sweeping" on
  Martin Luther King Day and the Friday after Thanksgiving. Other holidays aren't in the table and are taken as normal
  days. No make-up day, and no observed weekday for a weekend holiday, is mentioned (the curbs aren't swept on weekends).
  `holidayRule: "all"`.
- **Fine: not published** (`fine: null`). The Council adopted a new parking fine schedule on 27 Jul 2026, aimed at
  1 Jan 2027; the amounts aren't on the City's pages. **Tow**: not mentioned anywhere (`tow: null`).
- Contact: Mobility and Traffic Engineering Division, (310) 253-5634, traffic.engineering@culvercity.org.

## The data

| Source | What it gives | Notes |
|---|---|---|
| [Draftv1_Street_Sweeping_Map_WFL1](https://services2.arcgis.com/LNAhiRpezPbHTIUO/arcgis/rest/services/Draftv1_Street_Sweeping_Map_WFL1/FeatureServer/0) | 568 lines, one per curb: `DAY___TIME` ("Tuesday 8-10", "Wednesday 11-1"), plus `DAY_` and `TIME_` | The data behind the City's [interactive street sweeping map](https://experience.arcgis.com/experience/fa3689942316468fb44b19b8562f29d7). Last edited 27 Jul 2026. No street names (565 of 568 blank), no side. Public domain (see above). |
| [CAMS Address Lines](https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services/eGIS_Addressing_ROAD_LINES/FeatureServer/0) (LA County eGIS) | Street centerlines with names, address ranges and parity | The block ids (`SourceID`), names, house numbers and the odd side. Already used for the LA County map, under the County's eGIS terms of use. |
| [City and Unincorporated Boundaries (Legal)](https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services/City_and_Unincorporated_Boundaries_(Legal)/FeatureServer/0) (LA County eGIS) | The City's outline, simplified to about 40 m: city.json `area` | Culver City's box is mostly Los Angeles, so a first visit opens this map only inside the outline (index.html `mapAt`); 853 of 882 block middles are inside, the rest sit on boundary streets. |

- **Hours have no AM or PM.** 6 to 11 are read as the morning, 12 as noon and 1 to 5 as the afternoon: the windows run
  from 6 AM to 3 PM ("1-3" is 1 to 3 PM, "6-7" is 6 to 7 AM).
- **`DAY___TIME` is the corrected field.** On 9 lines `DAY_` and `TIME_` hold an older day or a 4 hour window where
  `DAY___TIME` has the new one; the build reads `DAY___TIME` only.
- **Every week.** The layer gives a weekday and no week of the month, as the City's map shows it.
- **A few 4 hour windows are left** in `DAY___TIME` (10 lines, under 1 km). Where a side also has a 2 hour window on the
  same weekday (Buckingham Pkwy, Lucerne Ave, Maxella Ave), the 4 hour one is dropped: the City says the 2 hour windows
  replaced them. Where it doesn't (one side of Globe Ave, Monday 8 to 12), it is kept as published: a longer window holds
  the 2 hour one, so it can only warn early.

## Placement

Each curb line is sampled every 5 m and laid on the nearest County centerline within 30 m running the same way, on the
side where it lies (Santa Monica's code, as in West Hollywood). 178.7 of 180.5 km placed; 882 blocks, 1,586 sides, 1,596
rules. Of 704 blocks with both sides swept, 683 sweep them on different days. Ten sides keep two schedules, mostly
where a curb line reaches past a corner. `report.json` has the counts and examples.

## Gaps and questions

- The night routes (the nighttime map, a PDF from November 2025): asked whether its layer can be used.
- No parking citations are published, so there is no ticket check of the schedule.
- The fine and whether a car can be towed.
