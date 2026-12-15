// The cities a saved Sweep alert can belong to, for the server side of alerts (api/_schedule.js, lib/notify-core.js,
// api/send-notifications.js, api/test-notification.js). A spot with no `city` is San Francisco: every watch saved
// before Boston keeps working exactly as it did. Per city: its time core (lib/sweep-core.js makeTimeCore; Boston's
// from lib/city-boston.js, which in Node only attaches globalThis.BOS), the page a push opens, how long a watch keeps
// re-arming without a refresh, and the local facts its push copy may state.
import { readFileSync } from 'node:fs';
import './sweep-core.js';
import './city-boston.js';
import './city-configs.js';
import './city.js';

const G = globalThis;
// Whether a city with a winter rule (Madison) enforces it: data/<id>/winter.json, the file its page reads. A deployment's
// file never changes, so it is read once; the sender's bundle carries it (vercel.json includeFiles). Unreadable, it
// means not turned on: the winter rule then sends nothing, as before it was switched on.
function winterStatus(id) {
  try { return JSON.parse(readFileSync(new URL(`../data/${id}/winter.json`, import.meta.url), 'utf8')); } catch { return null; }
}
const SF = {
  id: 'sf', tz: 'America/Los_Angeles', home: '/',
  core: { nextSweep: G.nextSweep, alertAnchors: G.alertAnchors, mornAllowed: G.mornAllowed, parts: G.sfParts, wallToInstant: G.sfWallToInstant },
  isHolidayRow: G.isHolidayRow, holidayScheduleDay: G.holidayScheduleDay,   // SF's posted holiday schedules
  watchAge: 120 * 864e5,   // the page's WATCH_MAX_AGE must equal it (ios/page-bridge.test.mjs)
  blockLink: (cnn, side) => '/b/' + cnn + (side ? '?side=' + side : ''),
  fine: '$105', firstMinutes: ' ~77% of tickets land in the first 45 min.',
};
const BOSTON = {
  id: 'boston', tz: 'America/New_York', home: '/boston',
  core: G.BOS.core,        // Eastern time, the City's holidays (daytime sweeping off, overnight on), seasons by `months`
  isHolidayRow: () => false, holidayScheduleDay: () => false,   // no posted holiday schedules
  // swept April to November: a watch last refreshed in November must still re-arm for April
  watchAge: 165 * 864e5,
  blockLink: (cnn, side) => '/boston?b=' + cnn + (side ? '&side=' + side : ''),
  fine: '$40', firstMinutes: '',   // no ticket data: no claim about when tickets land
};

// Every city built by docs/multi-city/city-build.md (lib/city-configs.js): its own time core from its city.json, a
// watch that keeps re-arming through a season's break, its map's block links, and its fine.
// A city with a winter rule also carries `place` (lib/city.js makeCity, its winter switch set from the file) for the
// sender's winter pushes (lib/notify-core.js winterPlan).
const OTHERS = Object.fromEntries(Object.values(G.CITY_CONFIGS || {}).map((cfg) => {
  const place = G.makeCity(cfg);
  if (cfg.winter) place.setWinter(winterStatus(cfg.id));
  return [cfg.id, {
    id: cfg.id, name: cfg.name, region: cfg.region, tz: cfg.tz, home: '/' + cfg.id,   // region: Belgium's Dutch (lib/notify-core.js)
    core: place.core,
    isHolidayRow: () => false, holidayScheduleDay: () => false,
    watchAge: 165 * 864e5,
    blockLink: (cnn, side) => '/' + cfg.id + '?b=' + cnn + (side ? '&side=' + side : ''),
    fine: cfg.fine || '', firstMinutes: '',
    // whether the City tows ('yes', 'sometimes', 'no'; city.json): a Spanish watch's no parking words say "la grúa" on 'yes'
    tow: cfg.tow || '',
    ...(cfg.winter ? { place } : {}),
    // a city whose page offers French: its winter rule's French words (city.json words_fr.winter), for a French watch's pushes
    ...(cfg.words_fr ? { words_fr: cfg.words_fr } : {}),
    // a city whose page offers Swedish in its own words (city.json words_sv.terms: Malmö's miljöparkering), for a Swedish watch
    ...(cfg.words_sv ? { words_sv: cfg.words_sv } : {}),
    // a city in Spain (city.json languages 'es-ES': Barcelona): a Spanish watch's pushes in Spain's Spanish (lib/notify-core.js)
    ...(cfg.dialect ? { dialect: cfg.dialect } : {}),
    // a British city (city.json languages 'en-GB': Camden): every push of its watches in British English (lib/notify-core.js)
    ...(cfg.lang === 'en-GB' || cfg.lang === 'en-AU' ? { gb: true } : {}),
    // an Australian city (city.json languages 'en-AU': Brisbane), a dialect of it: "8:30am", its no parking rule in its own word
    ...(cfg.lang === 'en-AU' ? { au: true, ...(cfg.words_au && cfg.words_au.ban ? { banWord: cfg.words_au.ban } : {}) } : {}),
  }];
}));

export const CITIES = { sf: SF, boston: BOSTON, ...OTHERS };
/** The city of a saved spot (no city = San Francisco). */
export const cityOf = (spot) => (spot && spot.city && spot.city !== 'sf' && CITIES[spot.city]) || SF;
