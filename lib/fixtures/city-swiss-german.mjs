// A Swiss German city for the alert tests, while Basel (the first, the German layer's 'de-CH' dialect) stays a local preview on
// its own branch and out of lib/city-configs.js: Geneva's entry (Europe/Zurich, "CHF 40", tow "sometimes") under the id 'basel',
// with Switzerland's German as its dialect, so a German watch's pushes are tested in Switzerland's words. None of Basel's data is
// in it; the tests' rules are made up. Import it before anything that reads CITY_CONFIGS (lib/cities.js reads them once, when it
// loads); a generated 'basel' entry, once there, wins.
import '../city-configs.js';
globalThis.CITY_CONFIGS.basel ??= { ...globalThis.CITY_CONFIGS.geneva, id: 'basel', name: 'Basel', dialect: 'de-CH' };
