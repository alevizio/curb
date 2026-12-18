// CURB notification cadence + copy — the single source of truth for WHICH push fires WHEN and WHAT
// it says. Pure + side-effect-free (no clock, no store, no transport) so it can be unit-tested under
// frozen clocks and reused identically by web-push and APNs. Imported by api/send-notifications.js
// (delivery) and api/test-notification.js (the user-facing "send me a test").
//
// Two user dials, both stored on the spot:
//   spot.level : 'light' | 'normal' | 'intense'  — HOW MANY pushes (the cadence)
//   spot.voice : 'cheeky' | 'drill' | 'deadpan'   — the personality of the copy
// Plus optional spot.tip (e.g. "9:11am") = the block's real average ticket time, woven in when present.
//
// Night sweeps (start before 07:00 SF) override the level: ONE "move it tonight" push from 21:00 SF the
// evening before replaces eve/morn/lead at every level — a 30-min lead would land 11:30pm-6:30am. Sent
// after SF midnight (a late arm or a late scheduler tick), the same push is worded for that morning.

// Each spot runs on its own city's time core (lib/cities.js; no city is San Francisco): alertAnchors/mornAllowed, the
// anchor rule shared with the page and the cron re-arm, its clock and its holiday schedules, plus the local facts its
// copy may state (the fine, SF's ticket statistic).
//
// French (owner pick 2026-12-08, "Build French alerts"): a watch turned on from a page showing French (lib/i18n-fr.js:
// Montréal, Sherbrooke, Trois-Rivières) carries spot.lang 'fr' (api/_spot.js keeps only that value), and every push it gets
// is worded from the French matrices below, in the page's register (vous) and words (nettoyage, balai, contravention,
// côté, remorqués), with times and dates as the page writes them ("8 h 30", "minuit", "lun. 5/4"). A watch without it
// reads exactly as before.
//
// Spanish the same way: a watch turned on from a page showing Spanish (lib/i18n-es.js: Buenos Aires) carries spot.lang 'es'
// and is worded from COPY_ES, in the page's register (voseo, "auto", "estacionar") and its 24 hour clock ("7 h", "de 7 a 21 h").
// A city in Spain (city.json languages 'es-ES': Barcelona; lib/city-configs.js `dialect`) words the same watch in Spain's
// Spanish, as its page does: COPY_ES_ES (tú, "coche", "aparcar"), the sides "Acera impar".
//
// Dutch the same way: a watch turned on from a page showing Dutch (lib/i18n-nl.js: Amsterdam, Den Haag, Gent) carries spot.lang
// 'nl' and is worded from COPY_NL ("je", "9:00–18:00", "di 15 dec"), in Belgium's words for a Flemish city (its `dialect` nl-BE).
//
// Italian the same way: a watch turned on from a page showing Italian (lib/i18n-it.js: Florence) carries spot.lang 'it' and is
// worded from COPY_IT ("tu", "ore 0–6", "notte tra gio e ven 25/12"), in the words of Florence's signs and Alia.
// Portuguese the same way: a watch turned on from a page showing Portuguese (lib/i18n-pt.js: Lisbon, São Paulo) carries spot.lang
// 'pt', and is worded from COPY_PT in its city's dialect (lib/city-configs.js `dialect`: Portugal's 'pt-PT', the third person EMEL
// writes in, "9h", "das 19h às 9h", "ter. 15/12", "coima", "rebocado"; Brazil's 'pt-BR', São Paulo's: "Tire o carro", "multa",
// "guinchado", "Seu tempo está acabando", reais as "R$ 195,23").
//
// Danish the same way: a watch turned on from a page showing Danish (lib/i18n-da.js: Copenhagen) carries spot.lang 'da' and is
// worded from COPY_DA and BAN_COPY_DA ("du", "kl. 7–9", "tirs. 15/12"), in the words of Copenhagen's signs and the Kommune.
//
// German the same way: a watch turned on from a page showing German (lib/i18n-de.js: Basel) carries spot.lang 'de' and is worded
// from COPY_DE ("du", "8–19 Uhr", "Di 15.12."), in Switzerland's words for a city whose `dialect` is de-CH, Austria's for de-AT
// (Vienna: "Sie", "Ladezone", "Parkpickerl", "Organstrafverfügung", "15.40 Uhr", "€ 50"), else Germany's.
// Czech the same way: a watch turned on from a page showing Czech (lib/i18n-cs.js: Prague) carries spot.lang 'cs' and is worded
// from COPY_CS and BAN_COPY_CS ("vy", "8:00–15:00", "út 7. 4. v 8:00", "v noci z út na st"), in the words of TSK's block cleaning,
// and never with a past tense about the person (Czech's says the person's gender).
import './sweep-core.js';
import './snow-core.js';
import './i18n-gb.js';   // CURB_GB.CLOCK_SEP: the British and Australian clocks' separator, in one place
import { cityOf } from './cities.js';

// ---- cadence: which touchpoints each intensity level fires ----
// A touchpoint fires at most ONCE per sweep (de-duped by the store) on the first scheduler tick inside
// its window. Every window is >= 15 min wide so a tick on the QStash 15-min schedule can't skip it — eve
// via its 20:00-23:00 span, morn via its grace tail, lead via the leadMinutes floor of 15. That only
// holds while the scheduler really runs every 15 min; the sparse GitHub backup can still miss windows.
export const LEVELS = {
  light:   { label: 'Light',   blurb: 'Just the 30-min heads-up',            touchpoints: ['lead'] },
  normal:  { label: 'Normal',  blurb: 'Night before + 30 min before',        touchpoints: ['eve', 'lead'] },
  intense: { label: 'Intense', blurb: 'Night before, morning-of, + 30 min',  touchpoints: ['eve', 'morn', 'lead'] },
};

export const VOICES = {
  cheeky:  { label: 'Cheeky',  blurb: 'Warm, funny, on your side' },
  drill:   { label: 'Drill',   blurb: 'Loud. Urgent. MOVE THE CAR.' },
  deadpan: { label: 'Deadpan', blurb: 'Dry. The receipts do the talking' },
};

export const VALID_LEVELS = Object.keys(LEVELS);
export const VALID_VOICES = Object.keys(VOICES);
export const DEFAULT_LEVEL = 'normal';
export const DEFAULT_VOICE = 'cheeky';

/** Coerce an untrusted value to a known level/voice (used by sanitizeSpot + the cron). */
export const normLevel = (v) => (LEVELS[v] ? v : DEFAULT_LEVEL);
export const normVoice = (v) => (VOICES[v] ? v : DEFAULT_VOICE);

// Window grace: once an anchor time passes, the push stays eligible for this long (must exceed the
// 15-min tick so none is skipped). eve stays eligible 20:00 → min(23:00, sweep − lead) so a late tick
// still delivers it; eveningISO is always 20:00 SF and 20:00→23:00 is 3 real hours (DST flips at 2am).
const EVE_SPAN = 3 * 3600000;
const MORN_GRACE = 50 * 60000;
// A lead (or tonight) push with less than this left is skipped: too late to act on.
const MIN_LEFT = 5 * 60000;
// A queued eve push expires at SF midnight (20:00 + 4h) so an offline phone never shows "Sweep day
// tomorrow" on the sweep day itself.
const EVE_EXPIRE = 4 * 3600000;

// Tags drive collapse/replace on both transports — one id per touchpoint; the SAME touchpoint replaces
// its previous push (e.g. last week's lead), while eve/morn/lead for one sweep stack. `tonight` shares
// the lead's tag: it is the night sweep's "move your car" push.
const TAGS = { eve: 'curb-sweep-eve', morn: 'curb-sweep-morn', lead: 'curb-sweep', tonight: 'curb-sweep', winter: 'curb-winter', timer: 'curb-timer', snow: 'curb-snow', snowlead: 'curb-snow' };
// The act-now pushes: sent at high urgency (Android Doze) and kept on screen until dismissed.
const URGENT = { lead: true, tonight: true };

// ---- copy matrix: COPY[voice][touchpoint](ctx, loud) -> { title, body } ----
// ctx = { block, side, time, mins, tip }. `loud` is true at the Intense level (escalates the lead).
// `early` is not a touchpoint: it is the `tonight` push's copy when it goes out after SF midnight.
// "12 AM" reads as noon-or-midnight at a glance; the tonight copy says midnight.
const night = (c) => (c.time === '12 AM' ? 'midnight' : c.time);
const COPY = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Sweep day tomorrow',     body: `${c.block}${c.side} gets cleaned at ${c.time}. Move tonight and skip the scramble.` }),
    morn: (c) => ({ title: '☀️ Heads up: sweep today', body: `${c.block}${c.side} sweeps at ${c.time}, a couple hours out. Don't fund the city today.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Move it · ~${c.mins} min`, body: `${c.block}${c.side} sweeps at ${c.time}. Last easy chance before a ${c.fine ? c.fine + ' ' : ''}ticket.` })
      : ({ title: '🚗 Move the car',             body: `${c.block}${c.side} sweeps in ~${c.mins} min.${c.tip ? ` Tickets here land ~${c.tip}.` : ' Tickets here come quick.'}` }),
    tonight: (c) => ({ title: '🌙 Move it tonight', body: `${c.block}${c.side} gets swept at ${night(c)}. Move it before bed and wake up ticket-free.` }),
    early: (c) => ({ title: '🚗 Move it before the sweep', body: `${c.block}${c.side} gets swept at ${c.time}. Move it now and stay ticket-free.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 SWEEP DAY TOMORROW',  body: `${c.block}${c.side}, ${c.time} sharp. Consider yourself warned.` }),
    morn: (c) => ({ title: '⏰ T-MINUS A FEW HOURS', body: `${c.block}${c.side} sweeps at ${c.time}. Move the vehicle.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins} MIN · NOT A DRILL`,  body: `MOVE THE CAR. ${c.block}${c.side} sweeps at ${c.time}. NOW.` })
      : ({ title: `🚨 ${c.mins} min: move the car`, body: `${c.block}${c.side} sweeps at ${c.time}. Go.` }),
    tonight: (c) => ({ title: '🌙 MOVE THE CAR TONIGHT', body: `${c.block}${c.side} sweeps at ${night(c)}. Do it before you sleep.` }),
    early: (c) => ({ title: '🚨 MOVE THE CAR NOW', body: `${c.block}${c.side} sweeps at ${c.time}. Do it before then.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Street cleaning tomorrow',  body: `${c.block}${c.side}, ${c.time}.${c.tip ? ` Tickets here usually land ~${c.tip}.` : ''} Plan accordingly.` }),
    morn: (c) => ({ title: `The truck comes at ${c.time}`, body: `${c.block}${c.side} sweeps today.${c.tip ? ` Most tickets hit ~${c.tip}.` : c.stat} Just saying.` }),
    lead: (c) => ({ title: `${c.block} sweeps in ~${c.mins} min`, body: `${c.tip ? `Tickets here land ~${c.tip}. ` : ''}The truck is punctual. Are you?` }),
    tonight: (c) => ({ title: `Street cleaning at ${night(c)}`, body: `${c.block}${c.side}, overnight.${c.tip ? ` Tickets here usually land ~${c.tip}.` : ''} Move it tonight.` }),
    early: (c) => ({ title: `Street cleaning at ${c.time}`, body: `${c.block}${c.side}, this morning.${c.tip ? ` Tickets here usually land ~${c.tip}.` : ''} Move it before then.` }),
  },
};

// Winter alternate side parking (a city's `winter` rule, Madison; lib/city.js): the night push of a night the watched side
// closes, said as parking sides, and the one push when the City turns the rule on. The same words in every voice.
// A night both sides close (Milwaukee's winter ban on through highways and bus routes) says to leave the street.
const winterBody = (c) => (c.winter.both ? `No parking on either side, ${c.winter.win}. Park on a side street.` : `${c.block}, ${c.winter.closed} side: no parking ${c.winter.win}.`);
const WINTER_COPY = {
  wtonight: (c) => ({ title: c.winter.both ? `Move off ${c.block} tonight` : `Move to the ${c.winter.park} side tonight`, body: winterBody(c) }),
  wearly: (c) => ({ title: c.winter.both ? `Move off ${c.block} by ${c.time}` : `Move to the ${c.winter.park} side by ${c.time}`, body: winterBody(c) }),
  wstart: (c) => ({ title: 'Alternate side parking starts tonight', body: `${c.reason} Tonight, park on the ${c.winter.park} side, ${c.winter.win}.` }),
  // a declared rule (Toronto's snow routes): the one push when the City declares it
  wdeclared: (c) => ({ title: `Move your car off ${c.block}`, body: `${c.reason} ${c.block} is a ${c.route}: no parking${c.win ? ' ' + c.win : ''} until the City ends it. Parked cars get towed.` }),
  // the night push of a no parking rule that is not a sweep (flag 32: Toronto's North York night ban)
  btonight: (c) => ({ title: 'Move your car tonight', body: `${c.block}${c.side}: no parking ${c.ban.win}.` }),
  bearly: (c) => ({ title: `Move your car by ${c.time}`, body: `${c.block}${c.side}: no parking ${c.ban.win}.` }),
  // its daytime pushes (Buenos Aires's avenues, 7 AM to 9 PM on business days): the night before, the morning of and the
  // last minutes, said as no parking, never as a sweep (render picks them for eve, morn and lead)
  beve: (c) => ({ title: `No parking from ${c.time} tomorrow`, body: `${c.block}${c.side}: no parking ${c.ban.win}. Move your car before then.` }),
  bmorn: (c) => ({ title: `No parking from ${c.time} today`, body: `${c.block}${c.side}: no parking ${c.ban.win}. Move your car before then.` }),
  blead: (c) => ({ title: `🚗 Move your car · ~${c.mins} min`, body: `${c.block}${c.side}: no parking from ${c.ban.win}.` }),
  // a per night rule (city.json winter.nightly: Ottawa, Sherbrooke, Trois-Rivières): the one push of a night the City calls on
  // for this street, in the City's words, with that night's hours and the street's zone
  wnight: (c) => ({ title: c.night.when === 'now' ? 'Move your car now' : `Move your car by ${c.night.start} ${c.night.when}`,
    body: `${c.night.why} ${c.block}${c.night.zone}: no parking ${c.night.when === 'now' ? `until ${c.night.end}` : c.night.hours}.` }),
  // a weekly rule (city.json winter.weekly: Duluth): the Sunday push before the watched side closes for the week; a daily one
  // (winter.daily: Syracuse) the 5 PM push the day the side closes at 6 PM ("Switch to the even side by 6 PM")
  // half weeks (winter.semiweekly: Buffalo) the 5 PM push the Monday or Thursday the side closes ("Switch sides by 6 PM tonight")
  wweek: (c) => (c.week.half ? { title: `Switch sides by ${c.week.at} tonight`,
    body: `${c.block}, ${c.week.side} side: no parking from ${c.week.at} tonight to ${c.week.until}.` }
    : c.week.daily ? { title: `Switch to the ${c.week.park} side by ${c.week.at}`,
    body: `${c.block}, ${c.week.closed} side: no parking from ${c.week.at} today to ${c.week.until}.` }
    : { title: `Switch to the ${c.week.park} side by ${c.week.at} tonight`,
      body: `${c.block}, ${c.week.closed} side: no parking from ${c.week.at} tonight to ${c.week.until}.` }),
};
for (const voice of Object.values(COPY)) Object.assign(voice, WINTER_COPY);

// ---- the French matrices: the same keys, each voice's personality in Québec French. The street name never starts a
// sentence (the data writes "rue Saint-Denis", lowercase): it follows a colon, as the page's labels do. ----
const PARITY = { odd: 'impair', even: 'pair' };
const COPY_FR = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Nettoyage demain', body: `Le balai passe à ${c.time} : ${c.block}${c.side}. Déplacez l’auto ce soir et dormez sur vos deux oreilles.` }),
    morn: (c) => ({ title: '☀️ Nettoyage aujourd’hui', body: `Le balai passe à ${c.time}, dans deux heures environ : ${c.block}${c.side}. Pas question de financer la Ville aujourd’hui.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Bougez l’auto · ~${c.mins} min`, body: `Le balai passe à ${c.time} : ${c.block}${c.side}. Dernière chance facile d’éviter une contravention${c.fine ? ' de ' + c.fine : ''}.` })
      : ({ title: '🚗 Déplacez l’auto', body: `Nettoyage dans ~${c.mins} min : ${c.block}${c.side}.${c.tip ? ` Ici, les contraventions tombent vers ${c.tip}.` : ' Ici, les contraventions arrivent vite.'}` }),
    tonight: (c) => ({ title: '🌙 Déplacez l’auto ce soir', body: `Le balai passe à ${c.time} : ${c.block}${c.side}. Bougez-la avant de vous coucher et réveillez-vous sans contravention.` }),
    early: (c) => ({ title: '🚗 Déplacez l’auto avant le balai', body: `Le balai passe à ${c.time} : ${c.block}${c.side}. Bougez-la maintenant et restez sans contravention.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 NETTOYAGE DEMAIN', body: `${c.time} pile : ${c.block}${c.side}. Ceci est un avertissement.` }),
    morn: (c) => ({ title: '⏰ DANS QUELQUES HEURES', body: `Nettoyage à ${c.time} : ${c.block}${c.side}. Déplacez le véhicule.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins} MIN · PAS UN EXERCICE`, body: `DÉPLACEZ L’AUTO. Nettoyage à ${c.time} : ${c.block}${c.side}. MAINTENANT.` })
      : ({ title: `🚨 ${c.mins} min : déplacez l’auto`, body: `Nettoyage à ${c.time} : ${c.block}${c.side}. Exécution.` }),
    tonight: (c) => ({ title: '🌙 DÉPLACEZ L’AUTO CE SOIR', body: `Nettoyage à ${c.time} : ${c.block}${c.side}. Faites-le avant d’aller dormir.` }),
    early: (c) => ({ title: '🚨 DÉPLACEZ L’AUTO MAINTENANT', body: `Nettoyage à ${c.time} : ${c.block}${c.side}. Faites-le avant le balai.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Nettoyage des rues demain', body: `${c.time} : ${c.block}${c.side}.${c.tip ? ` Les contraventions tombent d’habitude vers ${c.tip}.` : ''} Agissez en conséquence.` }),
    morn: (c) => ({ title: `Le balai passe à ${c.time}`, body: `Nettoyage aujourd’hui : ${c.block}${c.side}.${c.tip ? ` La plupart des contraventions tombent vers ${c.tip}.` : c.stat} Je dis ça, je dis rien.` }),
    lead: (c) => ({ title: `Nettoyage dans ~${c.mins} min : ${c.block}`, body: `${c.tip ? `Ici, les contraventions tombent vers ${c.tip}. ` : ''}Le balai est ponctuel. Et vous?` }),
    tonight: (c) => ({ title: `Nettoyage à ${c.time}`, body: `Cette nuit : ${c.block}${c.side}.${c.tip ? ` Les contraventions tombent d’habitude vers ${c.tip}.` : ''} Déplacez l’auto ce soir.` }),
    early: (c) => ({ title: `Nettoyage à ${c.time}`, body: `Ce matin : ${c.block}${c.side}.${c.tip ? ` Les contraventions tombent d’habitude vers ${c.tip}.` : ''} Déplacez l’auto d’ici là.` }),
  },
};
const winterBodyFr = (c) => (c.winter.both ? `Stationnement interdit des deux côtés, de ${c.winter.win}. Stationnez dans une rue voisine.`
  : `Stationnement interdit côté ${PARITY[c.winter.closed]}, de ${c.winter.win} : ${c.block}.`);
const WINTER_COPY_FR = {
  wtonight: (c) => ({ title: c.winter.both ? `Déplacez l’auto ce soir : ${c.block}` : `Passez du côté ${PARITY[c.winter.park]} ce soir`, body: winterBodyFr(c) }),
  wearly: (c) => ({ title: c.winter.both ? `Déplacez l’auto avant ${c.time} : ${c.block}` : `Passez du côté ${PARITY[c.winter.park]} avant ${c.time}`, body: winterBodyFr(c) }),
  wstart: (c) => ({ title: 'Stationnement alterné dès ce soir', body: `${c.reason} Ce soir, stationnez du côté ${PARITY[c.winter.park]}, de ${c.winter.win}.` }),
  wdeclared: (c) => ({ title: `Déplacez votre auto : ${c.block}`,
    body: `${c.reason} Cette rue est ${c.route || 'visée'} : stationnement interdit${c.win ? ' de ' + c.win : ''} jusqu’à nouvel ordre. Les véhicules stationnés sont remorqués.` }),
  btonight: (c) => ({ title: 'Déplacez votre auto ce soir', body: `Stationnement interdit de ${c.ban.win} : ${c.block}${c.side}.` }),
  bearly: (c) => ({ title: `Déplacez votre auto avant ${c.time}`, body: `Stationnement interdit de ${c.ban.win} : ${c.block}${c.side}.` }),
  beve: (c) => ({ title: `Stationnement interdit demain dès ${c.time}`, body: `Stationnement interdit de ${c.ban.win} : ${c.block}${c.side}. Déplacez votre auto d’ici là.` }),
  bmorn: (c) => ({ title: `Stationnement interdit dès ${c.time} aujourd’hui`, body: `Stationnement interdit de ${c.ban.win} : ${c.block}${c.side}. Déplacez votre auto d’ici là.` }),
  blead: (c) => ({ title: `🚗 Déplacez votre auto · ~${c.mins} min`, body: `Stationnement interdit de ${c.ban.win} : ${c.block}${c.side}.` }),
  wnight: (c) => ({ title: c.night.when === 'now' ? 'Déplacez votre auto maintenant' : `Déplacez votre auto avant ${c.night.start} ${c.night.whenFr}`,
    body: `${c.night.why} Stationnement interdit ${c.night.when === 'now' ? `jusqu’à ${c.night.end}` : `de ${c.night.hours}`} : ${c.block}${c.night.zone}.` }),
};
for (const voice of Object.values(COPY_FR)) Object.assign(voice, WINTER_COPY_FR);

// ---- France's French (city.json languages 'fr-FR': Strasbourg, Rennes, Paris; lib/city-configs.js `dialect`): the same keys
// in vous, "voiture", "amende", "la balayeuse", "mise en fourrière", the 24 hour clock as the page writes it ("7 h–20 h"), and
// French spacing (a no-break space before ":" and a narrow one before "?"). The street starts the line, as the data writes it
// ("Rue de Rivoli"). Montréal's watches keep COPY_FR. ----
const NNB = ' ';
const COPY_FR_FR = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Nettoyage demain', body: `${c.block}${c.side}${NB}: la balayeuse passe à ${c.time}. Déplacez la voiture ce soir et dormez sur vos deux oreilles.` }),
    morn: (c) => ({ title: '☀️ Nettoyage aujourd’hui', body: `${c.block}${c.side}${NB}: la balayeuse passe à ${c.time}, dans deux heures environ. Pas question d’offrir une amende à la Ville.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Déplacez la voiture · ~${c.mins}${NB}min`, body: `${c.block}${c.side}${NB}: la balayeuse passe à ${c.time}. Dernière chance facile d’éviter une amende${c.fine ? ' de ' + c.fine : ''}.` })
      : ({ title: '🚗 Déplacez la voiture', body: `${c.block}${c.side}${NB}: nettoyage dans ~${c.mins}${NB}min.${c.tip ? ` Ici, les amendes tombent vers ${c.tip}.` : ' Ici, les amendes tombent vite.'}` }),
    tonight: (c) => ({ title: '🌙 Déplacez la voiture ce soir', body: `${c.block}${c.side}${NB}: la balayeuse passe à ${c.time}. Déplacez-la avant de vous coucher et réveillez-vous sans amende.` }),
    early: (c) => ({ title: '🚗 Déplacez la voiture avant la balayeuse', body: `${c.block}${c.side}${NB}: la balayeuse passe à ${c.time}. Déplacez-la maintenant et évitez l’amende.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 NETTOYAGE DEMAIN', body: `${c.block}${c.side}${NB}: ${c.time} pile. Vous êtes prévenu.` }),
    morn: (c) => ({ title: '⏰ DANS QUELQUES HEURES', body: `${c.block}${c.side}${NB}: nettoyage à ${c.time}. Déplacez le véhicule.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins}${NB}MIN · CE N’EST PAS UN EXERCICE`, body: `DÉPLACEZ LA VOITURE. ${c.block}${c.side}${NB}: nettoyage à ${c.time}. MAINTENANT.` })
      : ({ title: `🚨 ${c.mins}${NB}min${NB}: déplacez la voiture`, body: `${c.block}${c.side}${NB}: nettoyage à ${c.time}. Exécution.` }),
    tonight: (c) => ({ title: '🌙 DÉPLACEZ LA VOITURE CE SOIR', body: `${c.block}${c.side}${NB}: nettoyage à ${c.time}. Faites-le avant d’aller dormir.` }),
    early: (c) => ({ title: '🚨 DÉPLACEZ LA VOITURE MAINTENANT', body: `${c.block}${c.side}${NB}: nettoyage à ${c.time}. Faites-le avant le passage de la balayeuse.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Nettoyage des rues demain', body: `${c.block}${c.side}, ${c.time}.${c.tip ? ` Les amendes tombent d’habitude vers ${c.tip}.` : ''} Agissez en conséquence.` }),
    morn: (c) => ({ title: `La balayeuse passe à ${c.time}`, body: `${c.block}${c.side}${NB}: nettoyage aujourd’hui.${c.tip ? ` La plupart des amendes tombent vers ${c.tip}.` : c.stat} Je dis ça, je dis rien.` }),
    lead: (c) => ({ title: `${c.block}${NB}: nettoyage dans ~${c.mins}${NB}min`, body: `${c.tip ? `Ici, les amendes tombent vers ${c.tip}. ` : ''}La balayeuse est ponctuelle. Et vous${NNB}?` }),
    tonight: (c) => ({ title: `Nettoyage à ${c.time}`, body: `${c.block}${c.side}, cette nuit.${c.tip ? ` Les amendes tombent d’habitude vers ${c.tip}.` : ''} Déplacez la voiture ce soir.` }),
    early: (c) => ({ title: `Nettoyage à ${c.time}`, body: `${c.block}${c.side}, ce matin.${c.tip ? ` Les amendes tombent d’habitude vers ${c.tip}.` : ''} Déplacez la voiture d’ici là.` }),
  },
};
// a no parking rule (flag 32: a delivery bay's hours), the same words in every voice; "mise en fourrière" where the City tows
const towFrFR = (c) => (c.tow ? ' Mise en fourrière possible.' : '');
const banBodyFrFR = (c) => `${c.block}${c.side}${NB}: stationnement interdit ${c.ban.win}.`;
const BAN_COPY_FR_FR = {
  beve: (c) => ({ title: `Stationnement interdit demain dès ${c.time}`, body: `${banBodyFrFR(c)} Déplacez votre voiture avant ${c.time}.${towFrFR(c)}` }),
  bmorn: (c) => ({ title: `Stationnement interdit aujourd’hui dès ${c.time}`, body: `${banBodyFrFR(c)} Déplacez votre voiture avant ${c.time}.${towFrFR(c)}` }),
  blead: (c) => ({ title: `🚗 Déplacez votre voiture · ~${c.mins}${NB}min`, body: `${banBodyFrFR(c)}${towFrFR(c)}` }),
  btonight: (c) => ({ title: 'Déplacez votre voiture ce soir', body: `${banBodyFrFR(c)}${towFrFR(c)}` }),
  bearly: (c) => ({ title: `Déplacez votre voiture avant ${c.time}`, body: `${banBodyFrFR(c)}${towFrFR(c)}` }),
};
// winter rules (none in France yet): Québec's keys in France's words
const winterBodyFrFR = (c) => (c.winter.both ? `Stationnement interdit des deux côtés, ${c.winter.win}. Garez-vous dans une rue voisine.`
  : `${c.block}${NB}: stationnement interdit côté ${PARITY[c.winter.closed]}, ${c.winter.win}.`);
const WINTER_COPY_FR_FR = {
  wtonight: (c) => ({ title: c.winter.both ? `Déplacez la voiture ce soir${NB}: ${c.block}` : `Passez du côté ${PARITY[c.winter.park]} ce soir`, body: winterBodyFrFR(c) }),
  wearly: (c) => ({ title: c.winter.both ? `Déplacez la voiture avant ${c.time}${NB}: ${c.block}` : `Passez du côté ${PARITY[c.winter.park]} avant ${c.time}`, body: winterBodyFrFR(c) }),
  wstart: (c) => ({ title: 'Stationnement alterné dès ce soir', body: `${c.reason} Ce soir, garez-vous du côté ${PARITY[c.winter.park]}, ${c.winter.win}.` }),
  wdeclared: (c) => ({ title: `Déplacez votre voiture${NB}: ${c.block}`,
    body: `${c.reason} Cette rue est ${c.route || 'concernée'}${NB}: stationnement interdit${c.win ? ' ' + c.win : ''} jusqu’à nouvel ordre. Les véhicules sont mis en fourrière.` }),
  wnight: (c) => ({ title: c.night.when === 'now' ? 'Déplacez votre voiture maintenant' : `Déplacez votre voiture avant ${c.night.start} ${c.night.whenFr}`,
    body: `${c.night.why} ${c.block}${c.night.zone}${NB}: stationnement interdit ${c.night.when === 'now' ? `jusqu’à ${c.night.end}` : c.night.hours}.` }),
};
for (const voice of Object.values(COPY_FR_FR)) Object.assign(voice, WINTER_COPY_FR_FR, BAN_COPY_FR_FR);

// French times and places as lib/i18n-fr.js writes them on the page: 24 hour with no-break spaces ("8 h", "8 h 30"),
// midnight "minuit" (the English copy says "midnight" too), the sides as "côté est", weekdays "lun." and dates day/month.
const isFr = (spot) => !!spot && spot.lang === 'fr';
const NB = ' ';
/** An hour of the day (a decimal, 0 to 24) in French: "8 h", "8 h 30", "12 h", "minuit". */
export function frClock(h) {
  const x = ((h % 24) + 24) % 24;
  let hr = Math.floor(x), mi = Math.round((x - hr) * 60);
  if (mi === 60) { hr = (hr + 1) % 24; mi = 0; }
  return !hr && !mi ? 'minuit' : `${hr}${NB}h${mi ? NB + String(mi).padStart(2, '0') : ''}`;
}
// a window: "1 h à 7 h", "minuit à 7 h", "19 h à 7 h" (no-break spaces around "à" between two hours, as the page)
const frHours = (f, t) => {
  const a = frClock(globalThis.toHours(f)), b = frClock(globalThis.toHours(t));
  return a + (/\d$|h$/.test(a) && /^\d/.test(b) ? `${NB}à${NB}` : ' à ') + b;
};
// France's French (lib/city-configs.js `dialect`, from city.json languages 'fr-FR'): a window as the page writes it, "7 h–20 h"
// ("0 h" at its start, "24 h" at its end for midnight); the sides "côté impair", "côté nord"
const isFrFR = (spot) => isFr(spot) && cityOf(spot).dialect === 'fr-FR';
const frHoursFR = (f, t) => {
  const a = frClock(globalThis.toHours(f)), b = frClock(globalThis.toHours(t));
  return (a === 'minuit' ? `0${NB}h` : a) + '–' + (b === 'minuit' ? `24${NB}h` : b);
};
// a window in the watch's language: "1 to 7 AM", "1 h à 7 h" for a French watch ("1 h–7 h" in France), "1 a 7 h" for a Spanish
// one, "1am to 7am" for a British city's, "1:00–7:00" for a Dutch one
const hoursOf = (spot) => (isFr(spot) ? (isFrFR(spot) ? frHoursFR : frHours) : isEs(spot) ? esHours : isGb(spot) ? (isAu(spot) ? auHours : gbHours) : isNl(spot) ? nlHours : isPt(spot) ? ptHours
  : isDa(spot) ? daHours : isDe(spot) ? deHours(deCH(spot) || deAT(spot)) : isCs(spot) ? csHours : globalThis.hoursText);
const SIDE_FR = { Northeast: 'nord-est', Northwest: 'nord-ouest', Southeast: 'sud-est', Southwest: 'sud-ouest', North: 'nord', South: 'sud', East: 'est', West: 'ouest' };
const sideFr = (s) => (SIDE_FR[s] ? 'côté ' + SIDE_FR[s] : s);
const SIDE_FR_FR = { Odd: 'impair', Even: 'pair', Left: 'gauche', Right: 'droit', ...SIDE_FR };
const sideFrFR = (s) => { const k = String(s || '').replace(/ side$/, ''); return SIDE_FR_FR[k] ? 'côté ' + SIDE_FR_FR[k] : s; };
const DOW_FR = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
/** A fine as city.json writes it, the sign first as English does ("$130", "€135", "£80", "$72.50"), in a push's language:
 *  in French and Spanish the amount first, with a decimal comma, then the sign ("130 $", "135 €", "72,50 €"), as both write
 *  money. Spanish keeps a dollar sign where it is (Argentina writes pesos "$ 100"; its fines are in UF, "100 UF", left as
 *  written, like anything else it can't read). French says nothing it can't word ("up to $50"). English: as written. */
export function fineIn(fine, lang) {
  const f = String(fine || ''), m = /^([$€£])(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?$/.exec(f);
  const amount = (sep) => m[2].replace(/,/g, sep) + (m[3] ? ',' + m[3] : '') + NB + m[1];
  // Swedish: kronor as the City writes them, "SEK 1,100" → "1 100 kr"
  if (lang === 'sv') { const k = /^SEK (\d{1,3}(?:,\d{3})+|\d+)$/.exec(f); return k ? k[1].replace(/,/g, NB) + NB + 'kr' : m ? amount(NB) : ''; }
  if (lang === 'fr') return m ? amount(NB) : '';
  if (lang === 'es') return m && m[1] !== '$' ? amount('.') : f;
  // Dutch keeps the sign first, then a no-break space and a decimal comma: "€ 75,70"
  if (lang === 'nl') return m ? m[1] + NB + m[2].replace(/,/g, '.') + (m[3] ? ',' + m[3] : '') : f;
  // Italian writes the amount first, a thousands point and a decimal comma: "42 €", "29,40 €"
  if (lang === 'it') return m ? amount('.') : f;
  // Portuguese writes the amount first, a thousands space and a decimal comma: "30 €", "2,10 €"; Brazil's reais keep their sign
  // first, a thousands point and a decimal comma: "R$195.23" → "R$ 195,23"
  if (lang === 'pt') { const r = /^R\$(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?$/.exec(f); return r ? 'R$' + NB + r[1].replace(/,/g, '.') + (r[2] ? ',' + r[2] : '') : m ? amount(NB) : f; }
  // Danish: kroner after the amount, a thousands point, "DKK 1,020" → "1.020 kr."
  if (lang === 'da') { const k = /^DKK (\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?$/.exec(f); return k ? k[1].replace(/,/g, '.') + (k[2] ? ',' + k[2] : '') + NB + 'kr.' : m ? amount('.') : ''; }
  // German: francs as Switzerland writes them, "CHF 40"; euros after the amount, "100 €"
  if (lang === 'de') return /^CHF \d/.test(f) ? f.replace(' ', NB) : m ? amount('.') : f;
  // Austria's German (Vienna): the euro sign first, as the HANDYPARKEN app's tariff writes it ("€ 1,70"): "€ 50", "€ 1,70"
  if (lang === 'de-AT') return m && m[1] === '€' ? '€' + NB + m[2].replace(/,/g, '.') + (m[3] ? ',' + m[3] : '') : f;
  // Czech: crowns after the amount, a no-break space between thousands and before "Kč": "CZK 1,500" → "1 500 Kč"
  if (lang === 'cs') { const k = /^CZK (\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?$/.exec(f); return k ? k[1].replace(/,/g, NB) + (k[2] ? ',' + k[2] : '') + NB + 'Kč' : m ? amount(NB) : ''; }
  return f;
}
// a ticket time "9:11am" → "9 h 11"
const tipFr = (t) => { const m = /^~?(\d{1,2}):(\d{2})\s?([ap])/i.exec(t || ''); return m ? frClock((+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0) + m[2] / 60) : ''; };
const andFr = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' et ' + xs[xs.length - 1]);

// ---- the Spanish matrices (owner pick 2026-12-13, Buenos Aires): the same keys, each voice's personality in Buenos Aires
// Spanish (voseo, "auto", "estacionar", "multa", "la grúa"), times as lib/i18n-es.js writes them ("las 7 h", "de 7 a 21 h").
// The block starts the sentence, as in English: the data writes it capitalized ("Av. Santa Fe"). The winter keys are English
// (no city with a winter rule offers Spanish); a no parking rule's keys (flag 32, the avenues' 7 to 21 h) are Spanish. ----
const las = (t) => (/^1(?!\d)/.test(t) ? 'la ' : 'las ') + t;   // "las 7 h", "la 1 h"
const COPY_ES = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Mañana pasa la barredora', body: `${c.block}${c.side}: pasa a ${las(c.time)}. Mové el auto esta noche y ahorrate las corridas.` }),
    morn: (c) => ({ title: '☀️ Hoy pasa la barredora', body: `${c.block}${c.side}: pasa a ${las(c.time)}, en un par de horas. Hoy no le regales plata a la Ciudad.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Movelo · ~${c.mins} min`, body: `${c.block}${c.side}: la barredora pasa a ${las(c.time)}. Última chance fácil de zafar de una multa${c.fine ? ' de ' + c.fine : ''}.` })
      : ({ title: '🚗 Mové el auto', body: `${c.block}${c.side}: barrido en ~${c.mins} min.${c.tip ? ` Acá las multas caen cerca de ${las(c.tip)}.` : ' Acá las multas llegan rápido.'}` }),
    tonight: (c) => ({ title: '🌙 Movelo esta noche', body: `${c.block}${c.side}: la barredora pasa a ${las(c.time)}. Movelo antes de dormir y despertate sin multa.` }),
    early: (c) => ({ title: '🚗 Movelo antes de la barredora', body: `${c.block}${c.side}: la barredora pasa a ${las(c.time)}. Movelo ahora y zafá de la multa.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 MAÑANA HAY BARRIDO', body: `${c.block}${c.side}: a ${las(c.time)} en punto. Esto es un aviso.` }),
    morn: (c) => ({ title: '⏰ FALTAN POCAS HORAS', body: `${c.block}${c.side}: barrido a ${las(c.time)}. Mové el vehículo.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins} MIN · NO ES UN SIMULACRO`, body: `MOVÉ EL AUTO. ${c.block}${c.side}: barrido a ${las(c.time)}. YA.` })
      : ({ title: `🚨 ${c.mins} min: mové el auto`, body: `${c.block}${c.side}: barrido a ${las(c.time)}. Dale.` }),
    tonight: (c) => ({ title: '🌙 MOVÉ EL AUTO ESTA NOCHE', body: `${c.block}${c.side}: barrido a ${las(c.time)}. Hacelo antes de dormir.` }),
    early: (c) => ({ title: '🚨 MOVÉ EL AUTO YA', body: `${c.block}${c.side}: barrido a ${las(c.time)}. Hacelo antes de que pase la barredora.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Barrido de calles mañana', body: `${c.block}${c.side}, a ${las(c.time)}.${c.tip ? ` Las multas suelen caer cerca de ${las(c.tip)}.` : ''} Actuá en consecuencia.` }),
    morn: (c) => ({ title: `La barredora pasa a ${las(c.time)}`, body: `${c.block}${c.side}: barrido hoy.${c.tip ? ` La mayoría de las multas caen cerca de ${las(c.tip)}.` : c.stat} Digo, nomás.` }),
    lead: (c) => ({ title: `${c.block}: barrido en ~${c.mins} min`, body: `${c.tip ? `Acá las multas caen cerca de ${las(c.tip)}. ` : ''}La barredora es puntual. ¿Y vos?` }),
    tonight: (c) => ({ title: `Barrido a ${las(c.time)}`, body: `${c.block}${c.side}, de madrugada.${c.tip ? ` Las multas suelen caer cerca de ${las(c.tip)}.` : ''} Movelo esta noche.` }),
    early: (c) => ({ title: `Barrido a ${las(c.time)}`, body: `${c.block}${c.side}, esta mañana.${c.tip ? ` Las multas suelen caer cerca de ${las(c.tip)}.` : ''} Movelo antes.` }),
  },
};
// a no parking rule (flag 32), the same words in every voice, as in English; "la grúa" where the City tows (city.json `tow`)
const towEs = (c) => (c.tow ? ' Te puede llevar la grúa.' : '');
const banBodyEs = (c) => `${c.block}${c.side}: prohibido estacionar de ${c.ban.win}.`;
const BAN_COPY_ES = {
  beve: (c) => ({ title: `Prohibido estacionar mañana desde ${las(c.time)}`, body: `${banBodyEs(c)} Mové el auto antes de ${las(c.time)}.${towEs(c)}` }),
  bmorn: (c) => ({ title: `Prohibido estacionar hoy desde ${las(c.time)}`, body: `${banBodyEs(c)} Mové el auto antes de ${las(c.time)}.${towEs(c)}` }),
  blead: (c) => ({ title: `🚗 Mové el auto · ~${c.mins} min`, body: `${banBodyEs(c)}${towEs(c)}` }),
  btonight: (c) => ({ title: 'Mové el auto esta noche', body: `${banBodyEs(c)}${towEs(c)}` }),
  bearly: (c) => ({ title: `Mové el auto antes de ${las(c.time)}`, body: `${banBodyEs(c)}${towEs(c)}` }),
};
for (const voice of Object.values(COPY_ES)) Object.assign(voice, WINTER_COPY, BAN_COPY_ES);

// ---- Spain's Spanish (owner, 2026-12-14: Barcelona's language complete before it goes public): the same keys in tú, "coche",
// "aparcar", "multa", "la grúa", "el Ayuntamiento", "la limpieza" for a sweep; the block starts the sentence, as above ----
const COPY_ES_ES = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Mañana hay limpieza', body: `${c.block}${c.side}: pasa a ${las(c.time)}. Mueve el coche esta noche y ahórrate las prisas.` }),
    morn: (c) => ({ title: '☀️ Hoy hay limpieza', body: `${c.block}${c.side}: pasa a ${las(c.time)}, en un par de horas. Hoy no le regales dinero al Ayuntamiento.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Muévelo · ~${c.mins} min`, body: `${c.block}${c.side}: la limpieza pasa a ${las(c.time)}. Última oportunidad fácil de librarte de una multa${c.fine ? ' de ' + c.fine : ''}.` })
      : ({ title: '🚗 Mueve el coche', body: `${c.block}${c.side}: limpieza en ~${c.mins} min.${c.tip ? ` Aquí las multas caen hacia ${las(c.tip)}.` : ' Aquí las multas llegan rápido.'}` }),
    tonight: (c) => ({ title: '🌙 Muévelo esta noche', body: `${c.block}${c.side}: la limpieza pasa a ${las(c.time)}. Muévelo antes de dormir y despiértate sin multa.` }),
    early: (c) => ({ title: '🚗 Muévelo antes de la limpieza', body: `${c.block}${c.side}: la limpieza pasa a ${las(c.time)}. Muévelo ahora y evita la multa.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 MAÑANA HAY LIMPIEZA', body: `${c.block}${c.side}: a ${las(c.time)} en punto. Quedas avisado.` }),
    morn: (c) => ({ title: '⏰ QUEDAN POCAS HORAS', body: `${c.block}${c.side}: limpieza a ${las(c.time)}. Mueve el vehículo.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins} MIN · NO ES UN SIMULACRO`, body: `MUEVE EL COCHE. ${c.block}${c.side}: limpieza a ${las(c.time)}. YA.` })
      : ({ title: `🚨 ${c.mins} min: mueve el coche`, body: `${c.block}${c.side}: limpieza a ${las(c.time)}. Venga.` }),
    tonight: (c) => ({ title: '🌙 MUEVE EL COCHE ESTA NOCHE', body: `${c.block}${c.side}: limpieza a ${las(c.time)}. Hazlo antes de dormir.` }),
    early: (c) => ({ title: '🚨 MUEVE EL COCHE YA', body: `${c.block}${c.side}: limpieza a ${las(c.time)}. Hazlo antes de que pase.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Limpieza de calles mañana', body: `${c.block}${c.side}, a ${las(c.time)}.${c.tip ? ` Las multas suelen caer hacia ${las(c.tip)}.` : ''} Actúa en consecuencia.` }),
    morn: (c) => ({ title: `La limpieza pasa a ${las(c.time)}`, body: `${c.block}${c.side}: limpieza hoy.${c.tip ? ` La mayoría de las multas caen hacia ${las(c.tip)}.` : c.stat} Solo lo digo.` }),
    lead: (c) => ({ title: `${c.block}: limpieza en ~${c.mins} min`, body: `${c.tip ? `Aquí las multas caen hacia ${las(c.tip)}. ` : ''}La limpieza es puntual. ¿Y tú?` }),
    tonight: (c) => ({ title: `Limpieza a ${las(c.time)}`, body: `${c.block}${c.side}, de madrugada.${c.tip ? ` Las multas suelen caer hacia ${las(c.tip)}.` : ''} Muévelo esta noche.` }),
    early: (c) => ({ title: `Limpieza a ${las(c.time)}`, body: `${c.block}${c.side}, esta mañana.${c.tip ? ` Las multas suelen caer hacia ${las(c.tip)}.` : ''} Muévelo antes.` }),
  },
};
// a no parking rule (flag 32: Barcelona's residents-only hours), the same words in every voice; "la grúa" where the City tows; a
// permit rule (flag 256: Valencia's orange zone outside its paid hours) as the page says it, "Solo residentes"
const towEsES = (c) => (c.tow ? ' Se lo puede llevar la grúa.' : '');
const banWhatEsES = (c) => (c.ban && c.ban.permit ? 'Solo residentes' : 'Prohibido aparcar');
const banBodyEsES = (c) => `${c.block}${c.side}: ${banWhatEsES(c).toLowerCase()} de ${c.ban.win}.`;
const moveEsES = (c) => (c.ban && c.ban.permit ? '¿Sin tarjeta de residente? ' : '') + `Mueve el coche antes de ${las(c.time)}.${towEsES(c)}`;
const BAN_COPY_ES_ES = {
  beve: (c) => ({ title: `${banWhatEsES(c)} mañana desde ${las(c.time)}`, body: `${banBodyEsES(c)} ${moveEsES(c)}` }),
  bmorn: (c) => ({ title: `${banWhatEsES(c)} hoy desde ${las(c.time)}`, body: `${banBodyEsES(c)} ${moveEsES(c)}` }),
  blead: (c) => ({ title: `🚗 Mueve el coche · ~${c.mins} min`, body: `${banBodyEsES(c)}${towEsES(c)}` }),
  btonight: (c) => ({ title: 'Mueve el coche esta noche', body: `${banBodyEsES(c)}${towEsES(c)}` }),
  bearly: (c) => ({ title: `Mueve el coche antes de ${las(c.time)}`, body: `${banBodyEsES(c)}${towEsES(c)}` }),
};
for (const voice of Object.values(COPY_ES_ES)) Object.assign(voice, WINTER_COPY, BAN_COPY_ES_ES);

// Spanish times and places as lib/i18n-es.js writes them on the page: 24 hour with a no-break space before "h" ("7 h",
// "9:30 h", "0 h"), a window ending at midnight ends at 24 ("de 21 a 24 h"), the sides as the page labels them ("Mano par",
// "lado norte"), weekdays "lun." and dates day/month.
const isEs = (spot) => !!spot && spot.lang === 'es';
// a Spanish watch on a city in Spain: Spain's words (lib/city-configs.js `dialect`, from city.json languages 'es-ES')
const isEsES = (spot) => isEs(spot) && cityOf(spot).dialect === 'es-ES';
const esNum = (h) => {
  const x = ((h % 24) + 24) % 24;
  let hr = Math.floor(x), mi = Math.round((x - hr) * 60);
  if (mi === 60) { hr = (hr + 1) % 24; mi = 0; }
  return `${hr}${mi ? ':' + String(mi).padStart(2, '0') : ''}`;
};
/** An hour of the day (a decimal, 0 to 24) in Spanish: "7 h", "21 h", "9:30 h", "0 h". */
export const esClock = (h) => esNum(h) + NB + 'h';
// a window: "7 a 21 h", "0 a 7 h", "21 a 24 h" (no-break spaces, so it never breaks across lines)
const esHours = (f, t) => {
  const b = globalThis.toHours(t);
  return `${esNum(globalThis.toHours(f))}${NB}a${NB}${b % 24 === 0 ? '24' : esNum(b)}${NB}h`;
};
const SIDE_ES = { 'Odd side': 'Mano impar', 'Even side': 'Mano par', 'Left side': 'Mano izquierda', 'Right side': 'Mano derecha',
  Northeast: 'lado noreste', Northwest: 'lado noroeste', Southeast: 'lado sudeste', Southwest: 'lado sudoeste', North: 'lado norte', South: 'lado sur', East: 'lado este', West: 'lado oeste' };
// a compass side as Madrid's and Valencia's data name it too, "Southeast side"
const compass = (s) => String(s || '').replace(/ side$/, '');
const sideEs = (s) => SIDE_ES[s] || SIDE_ES[compass(s)] || s;
// Spain: "Acera impar", "acera norte"
const SIDE_ES_ES = { 'Odd side': 'Acera impar', 'Even side': 'Acera par', 'Left side': 'Acera izquierda', 'Right side': 'Acera derecha',
  Northeast: 'acera noreste', Northwest: 'acera noroeste', Southeast: 'acera sudeste', Southwest: 'acera sudoeste', North: 'acera norte', South: 'acera sur', East: 'acera este', West: 'acera oeste' };
const sideOf = (spot, s) => (isEsES(spot) ? SIDE_ES_ES[s] || SIDE_ES_ES[compass(s)] || s : sideEs(s));
const DOW_ES = ['dom.', 'lun.', 'mar.', 'mié.', 'jue.', 'vie.', 'sáb.'];
// a ticket time "9:11am" → "9:11 h"
const tipEs = (t) => { const m = /^~?(\d{1,2}):(\d{2})\s?([ap])/i.exec(t || ''); return m ? esClock((+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0) + m[2] / 60) : ''; };

// ---- British English (a city whose city.json `languages` lists 'en-GB': Camden): every push of its watches, whatever page
// saved them, in the words and clock its page shows (lib/i18n-gb.js): "8.30am", "noon", "midnight", dates day first ("Tue 15
// Dec"), "permit holders only" for a permit rule (flag 256). The watch carries no field: its city says it (lib/cities.js gb).
const isGb = (spot) => !isFr(spot) && !isEs(spot) && !!cityOf(spot).gb;
// Australian English (city.json languages 'en-AU': Brisbane), a dialect of it (lib/i18n-gb.js): its clock's separator from
// CURB_GB.CLOCK_SEP, and a no parking rule in the City's own word (city.json words_au.ban: Brisbane's "Clearway"), a tow-away one
// saying so
const isAu = (spot) => isGb(spot) && !!cityOf(spot).au;
const gbLang = (spot) => (isAu(spot) ? 'en-AU' : 'en-GB');
const sepOf = (lang) => (globalThis.CURB_GB && globalThis.CURB_GB.CLOCK_SEP[lang]) || '.';
/** An hour of the day (a decimal, 0 to 24) as UK signs write it: "8am", "8.30am", "6.30pm", "noon", "midnight". */
export const gbClock = (h) => sepClock(h, '.');
// the same with `sep` between hours and minutes (an Australian city's from sepOf, "8:30am")
function sepClock(h, sep) {
  const x = ((h % 24) + 24) % 24;
  let hr = Math.floor(x), mi = Math.round((x - hr) * 60);
  if (mi === 60) { hr = (hr + 1) % 24; mi = 0; }
  if (!mi && (hr === 0 || hr === 12)) return hr ? 'noon' : 'midnight';
  return `${hr % 12 || 12}${mi ? sep + String(mi).padStart(2, '0') : ''}${hr < 12 ? 'am' : 'pm'}`;
}
// a window: "8.30am to 6.30pm", "midnight to 7am" ("8:30am to 6:30pm" in Australia)
const gbHours = (f, t) => `${gbClock(globalThis.toHours(f))} to ${gbClock(globalThis.toHours(t))}`;
const auHours = (f, t) => `${sepClock(globalThis.toHours(f), sepOf('en-AU'))} to ${sepClock(globalThis.toHours(t), sepOf('en-AU'))}`;
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// a no parking rule's push (flag 32) in British words: the sign's "permit holders only" for a permit rule (flag 256), whose
// cars may stay; "no parking" for the rest (loading only, a bay no car may use). Every voice says the same, as in English.
// In Australia the City's word for it (c.banWord: "Clearway"), and "tow away" in a city that tows (city.json tow 'yes': Brisbane's clearways).
// A loading zone's hours (flag 1024: Perth's) say "loading zone", in every city, and never tow away (Main Roads tows from clearways).
const banWhat = (c) => (c.ban && c.ban.permit ? 'Permit holders only' : c.ban && c.ban.loading ? 'Loading zone' : c.banWord || 'No parking');
const banBodyGb = (c, from) => `${c.block}${c.side}: ${banWhat(c).toLowerCase()} ${from ? 'from ' : ''}${c.ban.win}${c.banTow && !c.ban.loading ? ', tow away' : ''}.`;
const moveGb = (c) => (c.ban && c.ban.permit ? 'Without a permit, move your car before then.' : 'Move your car before then.');
const BAN_COPY_GB = {
  beve: (c) => ({ title: `${banWhat(c)} from ${c.time} tomorrow`, body: `${banBodyGb(c)} ${moveGb(c)}` }),
  bmorn: (c) => ({ title: `${banWhat(c)} from ${c.time} today`, body: `${banBodyGb(c)} ${moveGb(c)}` }),
  blead: (c) => ({ title: `🚗 Move your car · ~${c.mins} min`, body: banBodyGb(c, true) }),
  btonight: (c) => ({ title: 'Move your car tonight', body: banBodyGb(c) }),
  bearly: (c) => ({ title: `Move your car by ${c.time}`, body: banBodyGb(c) }),
};
const COPY_GB = Object.fromEntries(Object.entries(COPY).map(([voice, m]) => [voice, { ...m, ...BAN_COPY_GB }]));
// ---- the Swedish matrices (Stockholm, lib/i18n-sv.js): the same keys, each voice's personality in Swedish and the City's
// words (servicetid, flytta bilen, felparkeringsavgift; "p-bot" as drivers say it), the window as the signs write it ("kl. 0–6",
// "kl. 8–16"), the street first, as the page labels it ("Tavastgatan (norra sidan)"). A night from midnight is tonight's: the
// push lands around 9 PM the evening before, "Flytta bilen i kväll" / "servicetid i natt kl. 0–6". Stockholm has no no parking
// or winter rule: those keys stay English. ----
const COPY_SV = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Servicetid i morgon', body: `${c.block}${c.side}: servicetid ${c.win}. Flytta bilen i kväll och slipp stressen i morgon.` }),
    morn: (c) => ({ title: '☀️ Servicetid i dag', body: `${c.block}${c.side}: servicetid ${c.win}, om ett par timmar. Sponsra inte staden i dag.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Flytta bilen · ~${c.mins}\u00a0min`, body: `${c.block}${c.side}: servicetid ${c.win}. Sista enkla chansen att slippa en felparkeringsavgift${c.fine ? ' på ' + c.fine : ''}.` })
      : ({ title: '🚗 Flytta bilen', body: `${c.block}${c.side}: servicetid om ~${c.mins}\u00a0min. Här kommer p-boten snabbt.` }),
    tonight: (c) => ({ title: '🌙 Flytta bilen i kväll', body: `${c.block}${c.side}: servicetid i natt ${c.win}. Flytta den innan du lägger dig och vakna utan p-bot.` }),
    early: (c) => ({ title: '🚗 Flytta bilen före servicetiden', body: `${c.block}${c.side}: servicetid ${c.win}. Flytta den nu och slipp p-boten.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 SERVICETID I MORGON', body: `${c.block}${c.side}: servicetid ${c.win}, prick. Du är varnad.` }),
    morn: (c) => ({ title: '⏰ OM NÅGRA TIMMAR', body: `${c.block}${c.side}: servicetid ${c.win}. Flytta fordonet.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins}\u00a0MIN · INGEN ÖVNING`, body: `FLYTTA BILEN. ${c.block}${c.side}: servicetid ${c.win}. NU.` })
      : ({ title: `🚨 ${c.mins}\u00a0min: flytta bilen`, body: `${c.block}${c.side}: servicetid ${c.win}. Kör.` }),
    tonight: (c) => ({ title: '🌙 FLYTTA BILEN I KVÄLL', body: `${c.block}${c.side}: servicetid i natt ${c.win}. Gör det innan du somnar.` }),
    early: (c) => ({ title: '🚨 FLYTTA BILEN NU', body: `${c.block}${c.side}: servicetid ${c.win}. Gör det innan dess.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Servicetid i morgon', body: `${c.block}${c.side}, ${c.win}. Planera därefter.` }),
    morn: (c) => ({ title: `Servicetid ${c.win}`, body: `${c.block}${c.side}, i dag. Bara så du vet.` }),
    lead: (c) => ({ title: `Servicetid om ~${c.mins}\u00a0min: ${c.block}`, body: 'Sopmaskinen är punktlig. Är du?' }),
    tonight: (c) => ({ title: `Servicetid i natt ${c.win}`, body: `${c.block}${c.side}. Flytta bilen i kväll.` }),
    early: (c) => ({ title: `Servicetid ${c.win}`, body: `${c.block}${c.side}, snart. Flytta bilen innan dess.` }),
  },
};
for (const voice of Object.values(COPY_SV)) Object.assign(voice, WINTER_COPY);
// A city whose City calls its rule otherwise (city.json words_sv.terms, lib/city-configs.js: Malmö's miljöparkering, its ban
// once a month, where Stockholm's signs say servicetid): its words in a Swedish push, in the case the copy wrote each, as the
// page's layer puts them in (lib/i18n-sv.js)
function svTermed(copy, terms) {
  const ks = Object.keys(terms || {}).sort((a, b) => b.length - a.length);
  if (!ks.length) return copy;
  const re = new RegExp(`\\b(${ks.join('|')})(?![a-zåäöé])`, 'gi');
  const one = (s) => String(s).replace(re, (w) => { const t = terms[w.toLowerCase()];
    return w === w.toUpperCase() ? t.toUpperCase() : w[0] === w[0].toUpperCase() ? t.charAt(0).toUpperCase() + t.slice(1) : t; });
  return { ...copy, title: one(copy.title), body: one(copy.body) };
}
// Swedish times and places as lib/i18n-sv.js writes them on the page: the 24 hour clock as the signs ("8", "16", "8.30", a
// window "0–6", "8–16", an end at midnight 24), the sides "norra sidan", weekdays "mån" and dates day/month.
const isSv = (spot) => !!spot && spot.lang === 'sv';
/** An hour of the day (a decimal, 0 to 24) in Swedish: "8", "16", "8.30", "0". */
export function svClock(h) {
  const x = ((h % 24) + 24) % 24;
  let hr = Math.floor(x), mi = Math.round((x - hr) * 60);
  if (mi === 60) { hr = (hr + 1) % 24; mi = 0; }
  return `${hr}${mi ? '.' + String(mi).padStart(2, '0') : ''}`;
}
// a window: "0–6", "8–16", "19–24"
const svHours = (f, t) => { const b = globalThis.toHours(t); return `${svClock(globalThis.toHours(f))}–${b && b % 24 === 0 ? '24' : svClock(b)}`; };
const SIDE_SV = { Northeast: 'nordöstra', Northwest: 'nordvästra', Southeast: 'sydöstra', Southwest: 'sydvästra', North: 'norra', South: 'södra', East: 'östra', West: 'västra' };
const sideSv = (s) => { const m = /^(\w+) side$/.exec(String(s || '')); return m && SIDE_SV[m[1]] ? SIDE_SV[m[1]] + ' sidan' : SIDE_SV[s] ? SIDE_SV[s] + ' sidan' : s === 'Odd side' ? 'udda sidan' : s === 'Even side' ? 'jämna sidan' : s; };
const DOW_SV = ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'];
const KL = 'kl.\u00a0';   // "kl. 0–6" stays on one line
// The stored occurrence's window, "kl. 0–6", from the watch's rule that has it (its weekday or its listed date, its start), else
// its start alone, "kl. 8"
function svWindow(spot, sweep) {
  const city = cityOf(spot), p = city.core.parts(new Date(sweep)), iso = isoDay(p), dow = new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay();
  const r = rulesOf(spot).find((x) => startsAt(city, p, sweep, x.fromhour) && (Array.isArray(x.dates) ? x.dates.includes(iso) : globalThis.normDay(x.weekday) === dow));
  return KL + (r ? svHours(r.fromhour, r.tohour) : localHour(new Date(sweep).toISOString(), city.tz, 'sv'));
}
// ---- Dutch (owner, 2026-12-14: translate before launch; Amsterdam, Den Haag, Gent): the same keys, in the words and the clock
// lib/i18n-nl.js puts on the page: "je", "9:00", "9:00–18:00", "di 15 dec", "parkeerverbod", "alleen vergunninghouders" for a
// permit rule (flag 256: "alleen bewoners" in Gent, whose residents' bays they are), "wegslepen" ("takelen" in Belgium). A no
// parking or permit rule's pushes say the same in every voice, as in English. The cities have no street sweeping; the sweep
// keys are here for any rule without flag 32. The winter keys stay English (no city with a winter rule offers Dutch). ----
const isNl = (spot) => !!spot && spot.lang === 'nl';
/** An hour of the day (a decimal, 0 to 24) in Dutch: "9:00", "18:30", "0:00"; a window's end at midnight is "24:00" (nlHours). */
export function nlClock(h) {
  const x = ((h % 24) + 24) % 24;
  let hr = Math.floor(x), mi = Math.round((x - hr) * 60);
  if (mi === 60) { hr = (hr + 1) % 24; mi = 0; }
  return `${hr}:${String(mi).padStart(2, '0')}`;
}
// a window: "9:00–18:00", "18:00–24:00", "0:00–7:00"
const nlHours = (f, t) => { const b = globalThis.toHours(t); return `${nlClock(globalThis.toHours(f))}–${b % 24 === 0 && b > 0 ? '24:00' : nlClock(b)}`; };
const SIDE_NL = { Northeast: 'noordoost', Northwest: 'noordwest', Southeast: 'zuidoost', Southwest: 'zuidwest', North: 'noord', South: 'zuid', East: 'oost', West: 'west' };
// "North side" → "noordkant", "Odd side" → "oneven kant"
const sideNl = (s) => { const m = /^(\w+) side$/.exec(String(s || '')); return m && SIDE_NL[m[1]] ? SIDE_NL[m[1]] + 'kant' : m && /^(Odd|Even)$/.test(m[1]) ? (m[1] === 'Odd' ? 'oneven' : 'even') + ' kant' : s; };
const DOW_NL = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const MON_NL = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const COPY_NL = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Morgen straatreiniging', body: `${c.block}${c.side}: de veegwagen komt om ${c.time}. Zet je auto vanavond al weg.` }),
    morn: (c) => ({ title: '☀️ Vandaag straatreiniging', body: `${c.block}${c.side}: om ${c.time}, over een paar uur. Geef de gemeente vandaag geen geld.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Verplaats hem · ~${c.mins} min`, body: `${c.block}${c.side}: reiniging om ${c.time}. Laatste kans om een bekeuring${c.fine ? ' van ' + c.fine : ''} te ontlopen.` })
      : ({ title: '🚗 Verplaats je auto', body: `${c.block}${c.side}: reiniging over ~${c.mins} min.` }),
    tonight: (c) => ({ title: '🌙 Zet hem vanavond weg', body: `${c.block}${c.side}: reiniging om ${c.time}. Verplaats hem voor je gaat slapen.` }),
    early: (c) => ({ title: '🚗 Verplaats hem vóór de reiniging', body: `${c.block}${c.side}: reiniging om ${c.time}. Zet hem nu weg.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 MORGEN REINIGING', body: `${c.block}${c.side}: om ${c.time} precies. Je bent gewaarschuwd.` }),
    morn: (c) => ({ title: '⏰ NOG EEN PAAR UUR', body: `${c.block}${c.side}: reiniging om ${c.time}. Verplaats het voertuig.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins} MIN · GEEN OEFENING`, body: `VERPLAATS JE AUTO. ${c.block}${c.side}: reiniging om ${c.time}. NU.` })
      : ({ title: `🚨 ${c.mins} min: verplaats je auto`, body: `${c.block}${c.side}: reiniging om ${c.time}. Gaan.` }),
    tonight: (c) => ({ title: '🌙 VANAVOND JE AUTO WEG', body: `${c.block}${c.side}: reiniging om ${c.time}. Doe het voor je slaapt.` }),
    early: (c) => ({ title: '🚨 VERPLAATS JE AUTO NU', body: `${c.block}${c.side}: reiniging om ${c.time}. Doe het daarvoor.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Morgen straatreiniging', body: `${c.block}${c.side}, ${c.time}. Handel ernaar.` }),
    morn: (c) => ({ title: `De veegwagen komt om ${c.time}`, body: `${c.block}${c.side}: vandaag reiniging. Zomaar een opmerking.` }),
    lead: (c) => ({ title: `${c.block}: reiniging over ~${c.mins} min`, body: 'De veegwagen is stipt. Jij ook?' }),
    tonight: (c) => ({ title: `Reiniging om ${c.time}`, body: `${c.block}${c.side}, vannacht. Zet hem vanavond weg.` }),
    early: (c) => ({ title: `Reiniging om ${c.time}`, body: `${c.block}${c.side}, vanochtend. Zet hem daarvoor weg.` }),
  },
};
// a no parking rule (flag 32) and a permit rule (flag 256) in every voice: the sign's words, then what to do
const banWhatNl = (c) => (c.ban && c.ban.permit ? (c.be ? 'Alleen bewoners' : 'Alleen vergunninghouders') : 'Parkeerverbod');
const banBodyNl = (c) => `${c.block}${c.side}: ${banWhatNl(c).toLowerCase()} ${c.ban.win}.`;
// Belgium says "wagen" and "takelen" where the Netherlands says "auto" and "wegslepen" (stad.gent's own words)
const carNl = (c) => (c.be ? 'wagen' : 'auto');
const moveNl = (c) => (c.ban && c.ban.permit ? (c.be ? 'Geen bewonerskaart? ' : 'Geen vergunning? ') : '') + `Zet je ${carNl(c)} daarvoor weg.`
  + (c.tow ? (c.be ? ' Je wagen kan getakeld worden.' : ' Je auto kan worden weggesleept.') : '');
const BAN_COPY_NL = {
  beve: (c) => ({ title: `${banWhatNl(c)} vanaf ${c.time} morgen`, body: `${banBodyNl(c)} ${moveNl(c)}` }),
  bmorn: (c) => ({ title: `${banWhatNl(c)} vanaf ${c.time} vandaag`, body: `${banBodyNl(c)} ${moveNl(c)}` }),
  blead: (c) => ({ title: `🚗 Verplaats je ${carNl(c)} · ~${c.mins} min`, body: banBodyNl(c) }),
  btonight: (c) => ({ title: `Verplaats je ${carNl(c)} vanavond`, body: banBodyNl(c) }),
  bearly: (c) => ({ title: `Verplaats je ${carNl(c)} vóór ${c.time}`, body: banBodyNl(c) }),
};
for (const voice of Object.values(COPY_NL)) Object.assign(voice, WINTER_COPY, BAN_COPY_NL);
// ---- Italian (owner, 2026-12-14: translate before launch; Florence): the same keys, each voice's personality in Italian and the
// words of Florence's signs and Alia ("pulizia strada", "sposta l'auto", "multa", "rimozione": the signs' tow truck), "tu" as
// Alia's own pages speak, the window as the signs write it ("ore 0–6", "ore 13.30–18.30"), the street first, as the page labels it
// ("Via Gino Capponi (lato nord-ovest)"). A night from midnight is tonight's: the push lands around 9 PM the evening before,
// "Sposta l'auto stasera" / "pulizia stanotte ore 0–6". Florence has no no parking or winter rule: those keys stay English. ----
const isIt = (spot) => !!spot && spot.lang === 'it';
const towIt = (c) => (c.tow ? ' e la rimozione' : '');
const COPY_IT = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Domani pulizia strada', body: `${c.block}${c.side}: pulizia ${c.win}. Sposta l'auto stasera e domani dormi tranquillo.` }),
    morn: (c) => ({ title: '☀️ Oggi pulizia strada', body: `${c.block}${c.side}: pulizia ${c.win}, tra un paio d'ore. Oggi niente regali al Comune.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Sposta l'auto · ~${c.mins}\u00a0min`, body: `${c.block}${c.side}: pulizia ${c.win}. Ultima occasione facile per evitare la multa${c.fine ? ' di ' + c.fine : ''}${towIt(c)}.` })
      : ({ title: '🚗 Sposta l\'auto', body: `${c.block}${c.side}: pulizia tra ~${c.mins}\u00a0min. Qui la multa arriva in fretta.` }),
    tonight: (c) => ({ title: '🌙 Sposta l\'auto stasera', body: `${c.block}${c.side}: pulizia stanotte ${c.win}. Spostala prima di andare a dormire e svegliati senza multa.` }),
    early: (c) => ({ title: '🚗 Sposta l\'auto prima della pulizia', body: `${c.block}${c.side}: pulizia ${c.win}. Spostala ora ed eviti la multa.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 DOMANI PULIZIA STRADA', body: `${c.block}${c.side}: pulizia ${c.win}, puntuale. Sei avvisato.` }),
    morn: (c) => ({ title: '⏰ TRA POCHE ORE', body: `${c.block}${c.side}: pulizia ${c.win}. Sposta il veicolo.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins}\u00a0MIN · NON È UN'ESERCITAZIONE`, body: `SPOSTA L'AUTO. ${c.block}${c.side}: pulizia ${c.win}. ORA.` })
      : ({ title: `🚨 ${c.mins}\u00a0min: sposta l'auto`, body: `${c.block}${c.side}: pulizia ${c.win}. Vai.` }),
    tonight: (c) => ({ title: '🌙 SPOSTA L\'AUTO STASERA', body: `${c.block}${c.side}: pulizia stanotte ${c.win}. Fallo prima di dormire.` }),
    early: (c) => ({ title: '🚨 SPOSTA L\'AUTO ORA', body: `${c.block}${c.side}: pulizia ${c.win}. Fallo prima.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Domani pulizia strada', body: `${c.block}${c.side}, ${c.win}. Regolati.` }),
    morn: (c) => ({ title: `Pulizia ${c.win}`, body: `${c.block}${c.side}, oggi. Giusto per dire.` }),
    lead: (c) => ({ title: `Pulizia tra ~${c.mins}\u00a0min: ${c.block}`, body: 'La spazzatrice è puntuale. E tu?' }),
    tonight: (c) => ({ title: `Pulizia stanotte ${c.win}`, body: `${c.block}${c.side}. Sposta l'auto stasera.` }),
    early: (c) => ({ title: `Pulizia ${c.win}`, body: `${c.block}${c.side}, a breve. Sposta l'auto prima.` }),
  },
};
for (const voice of Object.values(COPY_IT)) Object.assign(voice, WINTER_COPY);
/** An hour of the day (a decimal, 0 to 24) in Italian, as Florence's signs write it: "6", "21", "13.30", "0". */
export function itClock(h) {
  const x = ((h % 24) + 24) % 24;
  let hr = Math.floor(x), mi = Math.round((x - hr) * 60);
  if (mi === 60) { hr = (hr + 1) % 24; mi = 0; }
  return `${hr}${mi ? '.' + String(mi).padStart(2, '0') : ''}`;
}
// a window: "ore 0–6", "ore 13.30–18.30" ("ore" stays on the line with its hours)
const itHours = (f, t) => { const b = globalThis.toHours(t); return `${itClock(globalThis.toHours(f))}–${b && b % 24 === 0 ? '24' : itClock(b)}`; };
const SIDE_IT = { Northeast: 'nord-est', Northwest: 'nord-ovest', Southeast: 'sud-est', Southwest: 'sud-ovest', North: 'nord', South: 'sud', East: 'est', West: 'ovest' };
const sideIt = (s) => { const m = /^(\w+) side$/.exec(String(s || '')); return m && SIDE_IT[m[1]] ? 'lato ' + SIDE_IT[m[1]] : s === 'Odd side' ? 'lato dispari' : s === 'Even side' ? 'lato pari' : s; };
const DOW_IT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const ORE = 'ore\u00a0';
// The stored occurrence's window, "ore 0–6", from the watch's rule that has it (its weekday or its listed date, its start), else
// its start alone, "ore 13.30"
function itWindow(spot, sweep) {
  const city = cityOf(spot), p = city.core.parts(new Date(sweep)), iso = isoDay(p), dow = new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay();
  const r = rulesOf(spot).find((x) => startsAt(city, p, sweep, x.fromhour) && (Array.isArray(x.dates) ? x.dates.includes(iso) : globalThis.normDay(x.weekday) === dow));
  return ORE + (r ? itHours(r.fromhour, r.tohour) : localHour(new Date(sweep).toISOString(), city.tz, 'it'));
}
// ---- Danish (owner, 2026-12-14: translate before launch; Copenhagen): the same keys, each voice's personality in Danish and the
// words of Copenhagen's signs and the Kommune ("parkering forbudt", "flyt bilen", "parkeringsafgift", "P-afgift" as drivers say
// it), "du", as Danish apps speak, the window as the signs write it ("kl. 7–9", "kl. 7.30–8.30"), the street first, as the page
// labels it ("Islevhusvej (ulige side)"). Copenhagen's pushes are its no parking and no stopping hours (BAN_COPY_DA, the same
// words in every voice, as in English); the sweep keys are here for any rule without flag 32. The winter keys stay English (no
// city with a winter rule offers Danish). ----
const isDa = (spot) => !!spot && spot.lang === 'da';
const COPY_DA = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Gadefejning i morgen', body: `${c.block}${c.side}: fejning ${c.win}. Flyt bilen i aften, så slipper du for stress i morgen.` }),
    morn: (c) => ({ title: '☀️ Gadefejning i dag', body: `${c.block}${c.side}: fejning ${c.win}, om et par timer. Giv ikke kommunen penge i dag.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Flyt bilen · ~${c.mins}\u00a0min.`, body: `${c.block}${c.side}: fejning ${c.win}. Sidste nemme chance for at undgå en P-afgift${c.fine ? ' på ' + c.fine : ''}.` })
      : ({ title: '🚗 Flyt bilen', body: `${c.block}${c.side}: fejning om ~${c.mins}\u00a0min. Her kommer P-vagten hurtigt.` }),
    tonight: (c) => ({ title: '🌙 Flyt bilen i aften', body: `${c.block}${c.side}: fejning i nat ${c.win}. Flyt den, før du går i seng, og vågn uden P-afgift.` }),
    early: (c) => ({ title: '🚗 Flyt bilen før fejningen', body: `${c.block}${c.side}: fejning ${c.win}. Flyt den nu, og slip for P-afgiften.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 FEJNING I MORGEN', body: `${c.block}${c.side}: fejning ${c.win}, præcis. Du er advaret.` }),
    morn: (c) => ({ title: '⏰ OM FÅ TIMER', body: `${c.block}${c.side}: fejning ${c.win}. Flyt køretøjet.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins}\u00a0MIN. · IKKE EN ØVELSE`, body: `FLYT BILEN. ${c.block}${c.side}: fejning ${c.win}. NU.` })
      : ({ title: `🚨 ${c.mins}\u00a0min.: flyt bilen`, body: `${c.block}${c.side}: fejning ${c.win}. Af sted.` }),
    tonight: (c) => ({ title: '🌙 FLYT BILEN I AFTEN', body: `${c.block}${c.side}: fejning i nat ${c.win}. Gør det, før du sover.` }),
    early: (c) => ({ title: '🚨 FLYT BILEN NU', body: `${c.block}${c.side}: fejning ${c.win}. Gør det inden da.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Gadefejning i morgen', body: `${c.block}${c.side}, ${c.win}. Planlæg derefter.` }),
    morn: (c) => ({ title: `Fejning ${c.win}`, body: `${c.block}${c.side}, i dag. Bare så du ved det.` }),
    lead: (c) => ({ title: `Fejning om ~${c.mins}\u00a0min.: ${c.block}`, body: 'Fejemaskinen er punktlig. Er du?' }),
    tonight: (c) => ({ title: `Fejning i nat ${c.win}`, body: `${c.block}${c.side}. Flyt bilen i aften.` }),
    early: (c) => ({ title: `Fejning ${c.win}`, body: `${c.block}${c.side}, snart. Flyt bilen inden da.` }),
  },
};
// a no parking rule (flag 32: a "Parkering forbudt" or "Standsning forbudt" sign's hours, a bay kept for commercial vans) in every
// voice: the sign's words, then what to do. The removal sentence only where the City always tows (Copenhagen removes a car only
// after three fines for the same offence, or the police do: city.json tow "sometimes", so its pushes don't say it).
const banBodyDa = (c) => `${c.block}${c.side}: parkering forbudt ${KL}${c.ban.win}.`;
const moveDa = (c) => 'Flyt bilen inden da.' + (c.tow ? ' Bilen kan blive fjernet.' : '');
const BAN_COPY_DA = {
  beve: (c) => ({ title: `Parkering forbudt fra ${KL}${c.time} i morgen`, body: `${banBodyDa(c)} ${moveDa(c)}` }),
  bmorn: (c) => ({ title: `Parkering forbudt fra ${KL}${c.time} i dag`, body: `${banBodyDa(c)} ${moveDa(c)}` }),
  blead: (c) => ({ title: `🚗 Flyt bilen · ~${c.mins}\u00a0min.`, body: banBodyDa(c) }),
  btonight: (c) => ({ title: 'Flyt bilen i aften', body: banBodyDa(c) }),
  bearly: (c) => ({ title: `Flyt bilen før ${KL}${c.time}`, body: banBodyDa(c) }),
};
for (const voice of Object.values(COPY_DA)) Object.assign(voice, WINTER_COPY, BAN_COPY_DA);
/** An hour of the day (a decimal, 0 to 24) in Danish, as Copenhagen's signs write it: "7", "21", "7.30", "0". */
export function daClock(h) {
  const x = ((h % 24) + 24) % 24;
  let hr = Math.floor(x), mi = Math.round((x - hr) * 60);
  if (mi === 60) { hr = (hr + 1) % 24; mi = 0; }
  return `${hr}${mi ? '.' + String(mi).padStart(2, '0') : ''}`;
}
// a window: "7–9", "7.30–8.30", "18–24" ("kl." before it stays on the line with its hours: KL)
const daHours = (f, t) => { const b = globalThis.toHours(t); return `${daClock(globalThis.toHours(f))}–${b && b % 24 === 0 ? '24' : daClock(b)}`; };
const SIDE_DA = { Northeast: 'nordøst', Northwest: 'nordvest', Southeast: 'sydøst', Southwest: 'sydvest', North: 'nord', South: 'syd', East: 'øst', West: 'vest' };
// "North side" → "nordsiden", "Odd side" → "ulige side" (the sides the Kommune's data names by their house numbers)
const sideDa = (s) => { const m = /^(\w+) side$/.exec(String(s || '')); return m && SIDE_DA[m[1]] ? SIDE_DA[m[1]] + 'siden' : s === 'Odd side' ? 'ulige side' : s === 'Even side' ? 'lige side' : s; };
const DOW_DA = ['søn.', 'man.', 'tirs.', 'ons.', 'tors.', 'fre.', 'lør.'];
// The stored occurrence's window, "kl. 7–9", from the watch's rule that has it (its weekday or its listed date, its start), else
// its start alone, "kl. 7"
function daWindow(spot, sweep) {
  const city = cityOf(spot), p = city.core.parts(new Date(sweep)), iso = isoDay(p), dow = new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay();
  const r = rulesOf(spot).find((x) => startsAt(city, p, sweep, x.fromhour) && (Array.isArray(x.dates) ? x.dates.includes(iso) : globalThis.normDay(x.weekday) === dow));
  return KL + (r ? daHours(r.fromhour, r.tohour) : localHour(new Date(sweep).toISOString(), city.tz, 'da'));
}

// ---- Portuguese (owner, 2026-12-14: translate before launch; Lisbon): the same keys, in the words and the clock lib/i18n-pt.js puts
// on the page, by the city's dialect. Portugal's ('pt-PT'): the third person EMEL writes in ("Mude o carro", "o seu carro", never
// "tu" nor a spelled out "você"), "9h", "das 19h às 9h", "só residentes" for a residents' rule (flag 256), "coima", "rebocado".
// Lisbon's curbs are paid or its residents' at every hour, so its watches are the parking timer's; the sweep and no parking keys
// are here for any rule a Portuguese city has. The winter keys stay English (no city with a winter rule offers Portuguese).
// Brazil's Portuguese ('pt-BR': São Paulo) is COPY_PT['pt-BR'] below, with its own timer and "I moved my car" words. ----
const isPt = (spot) => !!spot && spot.lang === 'pt';
const ptDialect = (spot) => cityOf(spot).dialect || 'pt-PT';
const isPtBR = (spot) => isPt(spot) && ptDialect(spot) === 'pt-BR';
/** An hour of the day (a decimal, 0 to 24) in Portuguese, as the signs write it: "9h", "19h30", "0h". */
export function ptClock(h) {
  const x = ((h % 24) + 24) % 24;
  let hr = Math.floor(x), mi = Math.round((x - hr) * 60);
  if (mi === 60) { hr = (hr + 1) % 24; mi = 0; }
  return `${hr}h${mi ? String(mi).padStart(2, '0') : ''}`;
}
// "às 19h", "à 1h", "à meia-noite"; "das 19h", "da 1h", "da meia-noite"
const ptAt = (t) => (t === '0h' || t === '24h' ? 'à meia-noite' : /^1h/.test(t) ? 'à ' + t : 'às ' + t);
const ptFrom = (t) => (t === '0h' ? 'da meia-noite' : /^1h/.test(t) ? 'da ' + t : 'das ' + t);
// a window: "das 9h às 19h", "das 19h às 9h", "das 9h à 1h"
const ptHours = (f, t) => { const b = globalThis.toHours(t); return `${ptFrom(ptClock(globalThis.toHours(f)))} ${ptAt(b && b % 24 === 0 ? '24h' : ptClock(b))}`; };
const SIDE_PT = { Northeast: 'nordeste', Northwest: 'noroeste', Southeast: 'sudeste', Southwest: 'sudoeste', North: 'norte', South: 'sul', East: 'este', West: 'oeste',
  Odd: 'ímpar', Even: 'par', Left: 'esquerdo', Right: 'direito' };
// "North side" → "lado norte", "Odd side" → "lado ímpar"
const sidePt = (s) => { const m = /^(\w+) side$/.exec(String(s || '')); return m && SIDE_PT[m[1]] ? 'lado ' + SIDE_PT[m[1]] : s; };
// "na Rua Castilho", "no Largo do Rato", "em Lisboa": the article a street's word takes
const ptIn = (street) => (/^(Rua|Avenida|Av\.|Travessa|Calçada|Praça|Praceta|Estrada|Alameda|Azinhaga|Rotunda|Vila|Quinta|Ladeira|Rampa|Costa|Escadinha)\b/.test(street) ? 'na '
  : /^(Escadinhas|Portas)\b/.test(street) ? 'nas ' : /^(Largo|Beco|Caminho|Pátio|Campo|Parque|Cais|Terreiro|Bairro|Impasse|Jardim|Passeio|Sítio|Alto|Miradouro|Arco)\b/.test(street) ? 'no ' : 'em ') + street;
// in Brazil: "na Rua Augusta", "na Alameda Santos", "no Viaduto do Chá", "no Largo do Arouche"
const ptInBr = (street) => (/^(Rua|Avenida|Av\.|Alameda|Praça|Travessa|Ladeira|Estrada|Rodovia|Passagem|Vila|Marginal|Via)\b/.test(street) ? 'na '
  : /^(Largo|Viaduto|Parque|Pátio|Beco|Caminho|Acesso|Elevado|Túnel|Complexo|Boulevard)\b/.test(street) ? 'no ' : 'em ') + street;
const DOW_PT = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
const towPt = (c) => (c.tow ? ' O carro pode ser rebocado.' : '');
const COPY_PT = {
  'pt-PT': {
    cheeky: {
      eve:  (c) => ({ title: '🧹 Amanhã há limpeza', body: `${c.block}${c.side}: a varredora passa ${ptAt(c.time)}. Mude o carro esta noite e durma descansado.` }),
      morn: (c) => ({ title: '☀️ Hoje há limpeza', body: `${c.block}${c.side}: ${ptAt(c.time)}, daqui a umas horas. Hoje a coima fica para outro.` }),
      lead: (c, loud) => loud
        ? ({ title: `🚗 Mude o carro · ~${c.mins}\u00a0min`, body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Última oportunidade fácil de evitar a coima${c.fine ? ' de ' + c.fine : ''}.${towPt(c)}` })
        : ({ title: '🚗 Mude o carro', body: `${c.block}${c.side}: limpeza daqui a ~${c.mins}\u00a0min.` }),
      tonight: (c) => ({ title: '🌙 Mude o carro esta noite', body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Mude-o antes de se deitar e acorde sem coima.` }),
      early: (c) => ({ title: '🚗 Mude o carro antes da limpeza', body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Mude-o agora e evite a coima.` }),
    },
    drill: {
      eve:  (c) => ({ title: '🧹 AMANHÃ HÁ LIMPEZA', body: `${c.block}${c.side}: ${ptAt(c.time)} em ponto. Está avisado.` }),
      morn: (c) => ({ title: '⏰ DAQUI A POUCAS HORAS', body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Mude a viatura.` }),
      lead: (c, loud) => loud
        ? ({ title: `🚨 ${c.mins}\u00a0MIN · NÃO É UM EXERCÍCIO`, body: `MUDE O CARRO. ${c.block}${c.side}: limpeza ${ptAt(c.time)}. JÁ.` })
        : ({ title: `🚨 ${c.mins}\u00a0min: mude o carro`, body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Vá.` }),
      tonight: (c) => ({ title: '🌙 MUDE O CARRO ESTA NOITE', body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Faça-o antes de dormir.` }),
      early: (c) => ({ title: '🚨 MUDE O CARRO JÁ', body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Faça-o antes.` }),
    },
    deadpan: {
      eve:  (c) => ({ title: 'Amanhã há limpeza', body: `${c.block}${c.side}, ${ptAt(c.time)}. Fica a nota.` }),
      morn: (c) => ({ title: `A varredora passa ${ptAt(c.time)}`, body: `${c.block}${c.side}: limpeza hoje. Só para que saiba.` }),
      lead: (c) => ({ title: `${c.block}: limpeza daqui a ~${c.mins}\u00a0min`, body: 'A varredora é pontual. E o seu carro?' }),
      tonight: (c) => ({ title: `Limpeza ${ptAt(c.time)}`, body: `${c.block}${c.side}, esta noite. Mude o carro antes.` }),
      early: (c) => ({ title: `Limpeza ${ptAt(c.time)}`, body: `${c.block}${c.side}, esta manhã. Mude o carro antes.` }),
    },
  },
};
// Brazil's ('pt-BR': São Paulo): the words CET and São Paulo's signs use, "Tire o carro" (off the street), "multa", "guinchado",
// "a varrição" (São Paulo's street sweeping), "hoje à noite", "você" where a pronoun is needed ("Seu tempo está acabando")
const towBr = (c) => (c.tow ? ' O carro pode ser guinchado.' : '');
COPY_PT['pt-BR'] = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Amanhã tem limpeza', body: `${c.block}${c.side}: a varrição passa ${ptAt(c.time)}. Tire o carro hoje à noite e durma tranquilo.` }),
    morn: (c) => ({ title: '☀️ Hoje tem limpeza', body: `${c.block}${c.side}: ${ptAt(c.time)}, daqui a algumas horas. Hoje a multa fica para outro.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Tire o carro · ~${c.mins} min`, body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Última chance fácil de evitar a multa${c.fine ? ' de ' + c.fine : ''}.${towBr(c)}` })
      : ({ title: '🚗 Tire o carro', body: `${c.block}${c.side}: limpeza daqui a ~${c.mins} min.` }),
    tonight: (c) => ({ title: '🌙 Tire o carro hoje à noite', body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Tire antes de dormir e acorde sem multa.` }),
    early: (c) => ({ title: '🚗 Tire o carro antes da limpeza', body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Tire agora e evite a multa.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 AMANHÃ TEM LIMPEZA', body: `${c.block}${c.side}: ${ptAt(c.time)} em ponto. Você foi avisado.` }),
    morn: (c) => ({ title: '⏰ DAQUI A POUCAS HORAS', body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Tire o carro.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins} MIN · NÃO É SIMULAÇÃO`, body: `TIRE O CARRO. ${c.block}${c.side}: limpeza ${ptAt(c.time)}. JÁ.` })
      : ({ title: `🚨 ${c.mins} min: tire o carro`, body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Vai.` }),
    tonight: (c) => ({ title: '🌙 TIRE O CARRO HOJE À NOITE', body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Faça isso antes de dormir.` }),
    early: (c) => ({ title: '🚨 TIRE O CARRO JÁ', body: `${c.block}${c.side}: limpeza ${ptAt(c.time)}. Faça isso antes.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Amanhã tem limpeza', body: `${c.block}${c.side}, ${ptAt(c.time)}. Fica a dica.` }),
    morn: (c) => ({ title: `A varrição passa ${ptAt(c.time)}`, body: `${c.block}${c.side}: limpeza hoje. Só para você saber.` }),
    lead: (c) => ({ title: `${c.block}: limpeza daqui a ~${c.mins} min`, body: 'A varrição é pontual. E seu carro?' }),
    tonight: (c) => ({ title: `Limpeza ${ptAt(c.time)}`, body: `${c.block}${c.side}, hoje à noite. Tire o carro antes.` }),
    early: (c) => ({ title: `Limpeza ${ptAt(c.time)}`, body: `${c.block}${c.side}, hoje de manhã. Tire o carro antes.` }),
  },
};
// a no parking rule (flag 32) and a residents' rule (flag 256) in every voice: the sign's words, then what to do
const banWhatPt = (c) => (c.ban && c.ban.permit ? 'Só residentes' : 'Proibido estacionar');
const banBodyPt = (c) => `${c.block}${c.side}: ${banWhatPt(c).toLowerCase()} ${c.ban.win}.`;
const movePt = (c) => (c.ban && c.ban.permit ? 'Sem o dístico de residente da zona? ' : '') + 'Mude o carro antes.' + towPt(c);
const BAN_COPY_PT = {
  beve: (c) => ({ title: `${banWhatPt(c)} amanhã a partir ${ptFrom(c.time)}`, body: `${banBodyPt(c)} ${movePt(c)}` }),
  bmorn: (c) => ({ title: `${banWhatPt(c)} hoje a partir ${ptFrom(c.time)}`, body: `${banBodyPt(c)} ${movePt(c)}` }),
  blead: (c) => ({ title: `🚗 Mude o carro · ~${c.mins}\u00a0min`, body: banBodyPt(c) }),
  btonight: (c) => ({ title: 'Mude o carro esta noite', body: banBodyPt(c) }),
  bearly: (c) => ({ title: `Mude o carro antes ${ptFrom(c.time)}`, body: banBodyPt(c) }),
};
// (Brazil's: "Tire o carro", "guinchado"; a residents' permit is a "credencial")
const moveBr = (c) => (c.ban && c.ban.permit ? 'Sem a credencial de residente? ' : '') + 'Tire o carro antes.' + towBr(c);
const BAN_COPY_PT_BR = {
  beve: (c) => ({ title: `${banWhatPt(c)} amanhã a partir ${ptFrom(c.time)}`, body: `${banBodyPt(c)} ${moveBr(c)}` }),
  bmorn: (c) => ({ title: `${banWhatPt(c)} hoje a partir ${ptFrom(c.time)}`, body: `${banBodyPt(c)} ${moveBr(c)}` }),
  blead: (c) => ({ title: `🚗 Tire o carro · ~${c.mins} min`, body: banBodyPt(c) }),
  btonight: (c) => ({ title: 'Tire o carro hoje à noite', body: banBodyPt(c) }),
  bearly: (c) => ({ title: `Tire o carro antes ${ptFrom(c.time)}`, body: banBodyPt(c) }),
};
for (const [d, voices] of Object.entries(COPY_PT)) for (const voice of Object.values(voices)) Object.assign(voice, WINTER_COPY, d === 'pt-BR' ? BAN_COPY_PT_BR : BAN_COPY_PT);
/** The Portuguese dialects whose pushes are written (a city whose dialect isn't here would read Portugal's: notify-core-pt.test.mjs). */
export const PT_DIALECTS = Object.keys(COPY_PT);

// ---- German (owner, 2026-12-15: translate before launch; Basel): the same keys, in the words and the clock lib/i18n-de.js puts on
// the page: "du", "8 Uhr", "8–19 Uhr", "Di 15.12.", "Parkverbot", "nur mit Parkkarte" for a permit rule (flag 256), "Busse",
// "abgeschleppt". Written in Switzerland's words (a city whose `dialect` is de-CH, Basel: "parkieren", ss for ß, "18.30 Uhr"); a city
// in Germany gets Germany's through deWords ("parken", "Straße", "Bußgeld", "18:30 Uhr"). Basel's Blue Zone and paid sides have no
// alerts; the sweep and no parking keys are here for any rule. The winter keys stay English (no city with a winter rule offers
// German). ----
const isDe = (spot) => !!spot && spot.lang === 'de';
const deCH = (spot) => cityOf(spot).dialect === 'de-CH';
// Austria's German (a city whose `dialect` is de-AT: Vienna): Germany's spelling, Vienna's words (ATDE_WORDS), the clock with a dot,
// "Sie" (its last rules)
const deAT = (spot) => cityOf(spot).dialect === 'de-AT';
const deLang = (spot) => (deCH(spot) ? 'de-CH' : deAT(spot) ? 'de-AT' : 'de');
// an hour of the day (a decimal, 0 to 24) as German writes it: "8", "18.30" (Switzerland) or "18:30" (Germany)
const deNum = (h, ch) => {
  const x = ((h % 24) + 24) % 24;
  let hr = Math.floor(x), mi = Math.round((x - hr) * 60);
  if (mi === 60) { hr = (hr + 1) % 24; mi = 0; }
  return `${hr}${mi ? (ch ? '.' : ':') + String(mi).padStart(2, '0') : ''}`;
};
/** An hour of the day (a decimal, 0 to 24) in German, with "Uhr": "8 Uhr", "18.30 Uhr" (Switzerland, Austria) or "18:30 Uhr" (Germany). */
export const deClock = (h, ch = true) => `${deNum(h, ch)}${NB}Uhr`;
// a window: "8–19 Uhr", "19–24 Uhr", "0–6 Uhr" (no-break space before "Uhr")
const deHours = (ch) => (f, t) => { const b = globalThis.toHours(t); return `${deNum(globalThis.toHours(f), ch)}–${b % 24 === 0 && b > 0 ? '24' : deNum(b, ch)}${NB}Uhr`; };
const SIDE_DE = { Northeast: 'Nordost', Northwest: 'Nordwest', Southeast: 'Südost', Southwest: 'Südwest', North: 'Nord', South: 'Süd', East: 'Ost', West: 'West' };
// "North side" → "Nordseite", "Odd side" → "ungerade Seite"
const sideDe = (s) => { const m = /^(\w+) side$/.exec(String(s || '')); return m && SIDE_DE[m[1]] ? SIDE_DE[m[1]] + 'seite' : m && /^(Odd|Even)$/.test(m[1]) ? (m[1] === 'Odd' ? 'ungerade' : 'gerade') + ' Seite' : s; };
const DOW_DE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
// Germany's words for a push written in Switzerland's (lib/i18n-de.js DE_WORDS): Switzerland's keep ss for ß as written
const DE_WORDS = [[/\bparkierst\b/g, 'parkst'], [/\bparkiert\b/g, 'geparkt'], [/\bparkieren\b/g, 'parken'], [/\bBusse\b/g, 'Bußgeld'], [/\beiner Busse\b/g, 'einem Bußgeld'],
  [/Strasse/g, 'Straße'], [/strasse/g, 'straße'], [/\binnert\b/g, 'innerhalb von']];
// Austria's words for a push written in Switzerland's (lib/i18n-de.js AT_WORDS): a fine named as the Organstrafverfügung it is, a
// resident's permit the Parkpickerl, ß, the street sweeper the Kehrmaschine; then "Sie", as the City of Vienna's pages, its
// HANDYPARKEN app and WienMobil address their readers (lib/i18n-de.js AT_SIE)
const ATDE_WORDS = [[/\bparkierst\b/g, 'parkst'], [/\bparkiert\b/g, 'geparkt'], [/\bparkieren\b/g, 'parken'], [/\beiner Busse\b/g, 'einer Organstrafverfügung'],
  [/\bBusse\b/g, 'Strafe'], [/\bParkkarte\b/g, 'Parkpickerl'], [/Strasse/g, 'Straße'], [/strasse/g, 'straße'], [/\binnert\b/g, 'innerhalb von'],
  [/\bWischmaschine\b/g, 'Kehrmaschine'],
  [/\bwo du als Nächstes parkst\b/g, 'wo Sie als Nächstes parken'], [/\bDu bist\b/g, 'Sie sind'], [/\bDu auch\?/g, 'Sie auch?'],
  [/\bspar dir\b/g, 'sparen Sie sich'], [/\bwach ohne\b/g, 'wachen Sie ohne'], [/\b(Fahr|Schenk)\b/g, '$1en Sie'], [/\b(Erledig|Plan)e\b/g, '$1en Sie'],
  [/\bdich\b/g, 'Sie'], [/\b[Dd]ein(e[nmrs]?)?\b/g, (_, e) => 'Ihr' + (e || '')]];
const deWords = (o, ch, at) => (ch ? o : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? (at ? ATDE_WORDS : DE_WORDS).reduce((s, [re, r]) => s.replace(re, r), v) : v])));
const COPY_DE = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Morgen Strassenreinigung', body: `${c.block}${c.side}: Reinigung um ${c.time}. Fahr das Auto heute Abend weg und spar dir den Stress.` }),
    morn: (c) => ({ title: '☀️ Heute Strassenreinigung', body: `${c.block}${c.side}: Reinigung um ${c.time}, in ein paar Stunden. Schenk der Stadt heute kein Geld.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Wegfahren · ~${c.mins}${NB}Min.`, body: `${c.block}${c.side}: Reinigung um ${c.time}. Letzte einfache Chance, einer Busse${c.fine ? ' von ' + c.fine : ''} zu entgehen.` })
      : ({ title: '🚗 Auto wegfahren', body: `${c.block}${c.side}: Reinigung in ~${c.mins}${NB}Min.` }),
    tonight: (c) => ({ title: '🌙 Heute Abend wegfahren', body: `${c.block}${c.side}: Reinigung um ${c.time}. Fahr das Auto vor dem Schlafen weg und wach ohne Busse auf.` }),
    early: (c) => ({ title: '🚗 Vor der Reinigung wegfahren', body: `${c.block}${c.side}: Reinigung um ${c.time}. Fahr das Auto jetzt weg und spar dir die Busse.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 MORGEN REINIGUNG', body: `${c.block}${c.side}: um ${c.time}, pünktlich. Du bist gewarnt.` }),
    morn: (c) => ({ title: '⏰ NOCH EIN PAAR STUNDEN', body: `${c.block}${c.side}: Reinigung um ${c.time}. Fahrzeug wegfahren.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins}${NB}MIN. · KEINE ÜBUNG`, body: `AUTO WEGFAHREN. ${c.block}${c.side}: Reinigung um ${c.time}. JETZT.` })
      : ({ title: `🚨 ${c.mins}${NB}Min.: Auto wegfahren`, body: `${c.block}${c.side}: Reinigung um ${c.time}. Los.` }),
    tonight: (c) => ({ title: '🌙 HEUTE ABEND AUTO WEGFAHREN', body: `${c.block}${c.side}: Reinigung um ${c.time}. Erledige es vor dem Schlafen.` }),
    early: (c) => ({ title: '🚨 AUTO JETZT WEGFAHREN', body: `${c.block}${c.side}: Reinigung um ${c.time}. Erledige es vorher.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Morgen Strassenreinigung', body: `${c.block}${c.side}, ${c.time}. Plane entsprechend.` }),
    morn: (c) => ({ title: `Die Wischmaschine kommt um ${c.time}`, body: `${c.block}${c.side}: heute Reinigung. Nur so nebenbei.` }),
    lead: (c) => ({ title: `${c.block}: Reinigung in ~${c.mins}${NB}Min.`, body: 'Die Wischmaschine ist pünktlich. Du auch?' }),
    tonight: (c) => ({ title: `Reinigung um ${c.time}`, body: `${c.block}${c.side}, in der Nacht. Fahr das Auto heute Abend weg.` }),
    early: (c) => ({ title: `Reinigung um ${c.time}`, body: `${c.block}${c.side}, heute Morgen. Fahr das Auto vorher weg.` }),
  },
};
// a no parking rule (flag 32) and a permit rule (flag 256) in every voice: the sign's words, then what to do; in Austria a loading
// zone's hours (flag 1024: Vienna's Ladezonen) say "Ladezone"
const banWhatDe = (c) => (c.ban && c.ban.permit ? 'Nur mit Parkkarte' : c.at && c.ban && c.ban.loading ? 'Ladezone' : 'Parkverbot');
const banBodyDe = (c) => `${c.block}${c.side}: ${c.ban && c.ban.permit ? 'nur mit Parkkarte' : c.at && c.ban && c.ban.loading ? 'Ladezone' : 'Parkverbot'} ${c.ban.win}.`;
const moveDe = (c) => (c.ban && c.ban.permit ? 'Ohne Parkkarte: ' : '') + 'Fahr das Auto vorher weg.' + (c.tow ? ' Es kann abgeschleppt werden.' : '');
const BAN_COPY_DE = {
  beve: (c) => ({ title: `${banWhatDe(c)} morgen ab ${c.time}`, body: `${banBodyDe(c)} ${moveDe(c)}` }),
  bmorn: (c) => ({ title: `${banWhatDe(c)} heute ab ${c.time}`, body: `${banBodyDe(c)} ${moveDe(c)}` }),
  blead: (c) => ({ title: `🚗 Auto wegfahren · ~${c.mins}${NB}Min.`, body: banBodyDe(c) }),
  btonight: (c) => ({ title: 'Fahr das Auto heute Abend weg', body: banBodyDe(c) }),
  bearly: (c) => ({ title: `Fahr das Auto bis ${c.time} weg`, body: banBodyDe(c) }),
};
for (const voice of Object.values(COPY_DE)) Object.assign(voice, WINTER_COPY, BAN_COPY_DE);
// ---- Czech (Prague, lib/i18n-cs.js): the same keys, each voice's personality in Czech and the words of TSK (Technická správa
// komunikací hl. m. Prahy) and the City: "blokové čištění" (TSK's program, "čištění" for short), "přeparkujte", "pokuta", "odtah",
// the formal "vy" both write in, and never a past tense about the person, which in Czech says the person's gender ("Auto je
// přeparkované", never "přeparkoval jste"). The window as TSK writes it ("8:00–15:00", an end at midnight "24:00"), the street
// first, as the page labels it ("Kafkova (severní strana)"), a no-break space after a one letter word, as Czech typesetting keeps
// it. A night from midnight is tonight's: the push lands around 9 PM the evening before, "Přeparkujte dnes večer" / "čištění dnes
// v noci 0:00–6:00". The winter keys stay English (no city with a winter rule offers Czech). ----
const isCs = (spot) => !!spot && spot.lang === 'cs';
const COPY_CS = {
  cheeky: {
    eve:  (c) => ({ title: '🧹 Zítra blokové čištění', body: `${c.block}${c.side}: čištění ${c.win}. Přeparkujte už dnes večer a${NB}zítra máte klid.` }),
    morn: (c) => ({ title: '☀️ Dnes blokové čištění', body: `${c.block}${c.side}: čištění ${c.win}, už za pár hodin. Dnes městskou kasu nesponzorujte.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚗 Přeparkujte · ~${c.mins}${NB}min`, body: `${c.block}${c.side}: čištění ${c.win}. Poslední snadná šance vyhnout se pokutě${c.fine ? ' ' + c.fine : ''}${c.tow ? ` a${NB}odtahu` : ''}.` })
      : ({ title: '🚗 Přeparkujte auto', body: `${c.block}${c.side}: čištění za ~${c.mins}${NB}min. Pokuty tu padají rychle.` }),
    tonight: (c) => ({ title: '🌙 Přeparkujte dnes večer', body: `${c.block}${c.side}: čištění dnes v${NB}noci ${c.win}. Přeparkujte před spaním a${NB}ráno vás nečeká pokuta.` }),
    early: (c) => ({ title: '🚗 Přeparkujte před čištěním', body: `${c.block}${c.side}: čištění ${c.win}. Přeparkujte hned a${NB}pokuta vás mine.` }),
  },
  drill: {
    eve:  (c) => ({ title: '🧹 ZÍTRA BLOKOVÉ ČIŠTĚNÍ', body: `${c.block}${c.side}: čištění ${c.win}, bez výjimek. Toto je varování.` }),
    morn: (c) => ({ title: '⏰ ZBÝVÁ PÁR HODIN', body: `${c.block}${c.side}: čištění ${c.win}. Přeparkujte vozidlo.` }),
    lead: (c, loud) => loud
      ? ({ title: `🚨 ${c.mins}${NB}MIN · TOTO NENÍ CVIČENÍ`, body: `PŘEPARKUJTE. ${c.block}${c.side}: čištění ${c.win}. HNED.` })
      : ({ title: `🚨 ${c.mins}${NB}min: přeparkujte`, body: `${c.block}${c.side}: čištění ${c.win}. Vyrazte.` }),
    tonight: (c) => ({ title: '🌙 PŘEPARKUJTE DNES VEČER', body: `${c.block}${c.side}: čištění dnes v${NB}noci ${c.win}. Ještě před spaním. Bez výmluv.` }),
    early: (c) => ({ title: '🚨 PŘEPARKUJTE HNED', body: `${c.block}${c.side}: čištění ${c.win}. Přeparkujte, než začne.` }),
  },
  deadpan: {
    eve:  (c) => ({ title: 'Zítra blokové čištění', body: `${c.block}${c.side}, ${c.win}. Zařiďte se podle toho.` }),
    morn: (c) => ({ title: `Čištění ${c.win}`, body: `${c.block}${c.side}, dnes. Jen aby se neřeklo.` }),
    lead: (c) => ({ title: `Čištění za ~${c.mins}${NB}min: ${c.block}`, body: `Zametací vůz je dochvilný. A${NB}vy?` }),
    tonight: (c) => ({ title: `Čištění dnes v${NB}noci ${c.win}`, body: `${c.block}${c.side}. Přeparkujte dnes večer.` }),
    early: (c) => ({ title: `Čištění ${c.win}`, body: `${c.block}${c.side}, brzy. Přeparkujte ještě předtím.` }),
  },
};
// a no parking rule (flag 32: a "Zákaz stání" sign's hours) in every voice, the same words, as in English: the sign's words, then
// what to do, and the tow where the City may tow (city.json tow 'yes' or 'sometimes': "může být", it may be)
const banBodyCs = (c) => `${c.block}${c.side}: zákaz stání ${c.ban.win}.`;
const moveCs = (c) => 'Přeparkujte do té doby.' + (c.tow ? ' Auto může být odtaženo.' : '');
const BAN_COPY_CS = {
  beve: (c) => ({ title: `Zítra zákaz stání od ${c.time}`, body: `${banBodyCs(c)} ${moveCs(c)}` }),
  bmorn: (c) => ({ title: `Dnes zákaz stání od ${c.time}`, body: `${banBodyCs(c)} ${moveCs(c)}` }),
  blead: (c) => ({ title: `🚗 Přeparkujte · ~${c.mins}${NB}min`, body: banBodyCs(c) }),
  btonight: (c) => ({ title: 'Přeparkujte dnes večer', body: banBodyCs(c) }),
  bearly: (c) => ({ title: `Přeparkujte do ${c.time}`, body: banBodyCs(c) }),
};
for (const voice of Object.values(COPY_CS)) Object.assign(voice, WINTER_COPY, BAN_COPY_CS);
/** An hour of the day (a decimal, 0 to 24) in Czech, as TSK writes it: "8:00", "15:00", "7:30", "0:00". */
export function csClock(h) {
  const x = ((h % 24) + 24) % 24;
  let hr = Math.floor(x), mi = Math.round((x - hr) * 60);
  if (mi === 60) { hr = (hr + 1) % 24; mi = 0; }
  return `${hr}:${String(mi).padStart(2, '0')}`;
}
// a window: "8:00–15:00", "0:00–6:00", "20:00–24:00"
const csHours = (f, t) => { const b = globalThis.toHours(t); return `${csClock(globalThis.toHours(f))}–${b && b % 24 === 0 ? '24:00' : csClock(b)}`; };
// "v 8:00", "ve 2:00": "ve" before the hours whose word starts with two consonants (dvě, tři, čtyři, dvanáct, třináct, čtrnáct, dvacet)
const csAt = (t) => (/^(2|3|4|1[234]|2\d)(:|$)/.test(t) ? 've' : 'v') + NB + t;
const SIDE_CS = { Northeast: 'severovýchodní', Northwest: 'severozápadní', Southeast: 'jihovýchodní', Southwest: 'jihozápadní', North: 'severní', South: 'jižní', East: 'východní', West: 'západní' };
// "North side" → "severní strana", "Odd side" → "lichá strana", as the page labels them
const sideCs = (s) => { const m = /^(\w+) side$/.exec(String(s || '')); return m && SIDE_CS[m[1]] ? SIDE_CS[m[1]] + ' strana' : s === 'Odd side' ? 'lichá strana' : s === 'Even side' ? 'sudá strana' : s; };
const DOW_CS = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
// a date day first, as Czech writes it: "7. 4."
const csDate = (p) => `${p.da}.${NB}${p.mo}.`;
// The stored occurrence's window, "8:00–15:00", from the watch's rule that has it (its weekday or its listed date, its start), else
// its start alone, "v 8:00"
function csWindow(spot, sweep) {
  const city = cityOf(spot), p = city.core.parts(new Date(sweep)), iso = isoDay(p), dow = new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay();
  const r = rulesOf(spot).find((x) => startsAt(city, p, sweep, x.fromhour) && (Array.isArray(x.dates) ? x.dates.includes(iso) : globalThis.normDay(x.weekday) === dow));
  return r ? csHours(r.fromhour, r.tohour) : csAt(localHour(new Date(sweep).toISOString(), city.tz, 'cs'));
}

/** Format an ISO instant as a wall-clock hour in a time zone: "9 AM", "9:30 AM", "12 PM"; in French ('fr'), "9 h", "9 h 30";
 *  in Spanish ('es'), "9 h", "9:30 h"; in British English ('en-GB'), "9am", "9.30am", "noon"; in Australian ('en-AU'), the same with
 *  its own separator (lib/i18n-gb.js CLOCK_SEP). */
export function localHour(iso, tz, lang) {
  const d = new Date(iso);
  if (isNaN(+d)) return '';
  if (lang === 'fr' || lang === 'es' || lang === 'sv' || lang === 'en-GB' || lang === 'en-AU' || lang === 'nl' || lang === 'it' || lang === 'pt' || lang === 'da' || lang === 'de' || lang === 'de-CH' || lang === 'de-AT' || lang === 'cs') {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
    const h = (+p.hour % 24) + +p.minute / 60;
    if (lang === 'de' || lang === 'de-CH' || lang === 'de-AT') return deClock(h, lang !== 'de');   // "8 Uhr", "18.30 Uhr" (Switzerland, Austria), "18:30 Uhr"
    return (lang === 'fr' ? frClock : lang === 'es' ? esClock : lang === 'sv' ? svClock : lang === 'nl' ? nlClock : lang === 'it' ? itClock : lang === 'pt' ? ptClock : lang === 'da' ? daClock
      : lang === 'cs' ? csClock : (x) => sepClock(x, sepOf(lang)))(h);
  }
  const s = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(d);
  return s.replace(':00', ''); // "9:00 AM" -> "9 AM"; "9:30 AM" stays
}
/** An ISO instant as an SF wall-clock hour. */
export const sfHour = (iso) => localHour(iso, 'America/Los_Angeles');

const rulesOf = (spot) => (Array.isArray(spot.rules) && spot.rules.length ? spot.rules : spot.rule ? [spot.rule] : []);
const winterRules = (spot) => rulesOf(spot).filter((r) => Number(r.flags) & 4);
const isoDay = (p) => `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.da).padStart(2, '0')}`;
// Whether the stored occurrence (`sweep`, at the city's wall clock `p`) starts at a rule's hour: that hour, or, the night the
// clocks spring forward, the one after the hour they skip (lib/sweep-core.js wallToInstant opens a 2 AM window at 3 AM). By the
// hour alone, on March 14, 2027 Rochester's and Toronto's North York 2 AM windows read as a sweep, and a Winnipeg ban declared
// that night sent a sweep push (Milwaukee's Sunday mornings are free: no window then)
function startsAt(city, p, sweep, fromhour) {
  const h = globalThis.toHours(fromhour);
  if (!Number.isFinite(h)) return false;
  return Math.abs(h - (p.h + p.mi / 60)) < 1e-6 || +city.core.wallToInstant(p.y, p.mo, p.da, Math.floor(h), Math.round((h % 1) * 60)) === sweep;
}
// The stored sweep as a winter night, when it is one of a winter rule's windows: which side to park on that night (the
// odd side on odd dates; the evening's date where the city counts it, lib/city.js winterPark), the watched side (closed that
// night), whether both sides close (flag 8) and the hours (in French for a French watch). null otherwise.
function winterNightOf(spot, sweep) {
  const rules = winterRules(spot);
  if (!rules.length || !Number.isFinite(sweep)) return null;
  const city = cityOf(spot), p = city.core.parts(new Date(sweep)), iso = isoDay(p);
  const hit = rules.filter((x) => Array.isArray(x.dates) && x.dates.includes(iso) && startsAt(city, p, sweep, x.fromhour));
  if (!hit.length) return null;
  const park = city.place ? city.place.winterPark(iso) : p.da % 2 ? 'odd' : 'even';
  return { park, closed: park === 'odd' ? 'even' : 'odd', both: hit.some((x) => Number(x.flags) & 8), win: hoursOf(spot)(hit[0].fromhour, hit[0].tohour) };
}

// The stored occurrence as a no parking window, when a rule flagged 32 (a no parking rule, not a sweep: Toronto's North York
// night ban, Buenos Aires's avenues from 7 AM) has it: its hours, for the pushes' words (the night push, or the daytime eve,
// morn and lead). null otherwise, so every rule without the flag reads as before.
function banOf(spot, sweep) {
  if (!Number.isFinite(sweep)) return null;
  const bans = rulesOf(spot).filter((r) => (Number(r.flags) & 32) && !(Number(r.flags) & 4));
  if (!bans.length) return null;
  const city = cityOf(spot), p = city.core.parts(new Date(sweep)), iso = isoDay(p), dow = new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay();
  const r = bans.find((x) => startsAt(city, p, sweep, x.fromhour)
    && (Array.isArray(x.dates) ? x.dates.includes(iso) : globalThis.normDay(x.weekday) === dow));
  if (!r) return null;
  // a residents' window that runs on into the next ones says where they end (stretchEnd: Friday 7 PM to Monday 9 AM)
  const until = (Number(r.flags) & RESIDENTS) === RESIDENTS ? stretchEnd(spot, sweep) : null;
  // a permit rule (flag 256: Camden's permit holders only, Gent's residents' bays) says so in its city's words (BAN_COPY_GB, BAN_COPY_NL);
  // a loading zone's (flag 1024: Perth's) says "loading zone" (BAN_COPY_GB), never its city's word for its no parking hours
  return { win: (until && untilWords(spot, r.fromhour, sweep, until)) || hoursOf(spot)(r.fromhour, r.tohour), ...(Number(r.flags) & 256 ? { permit: true } : {}),
    ...(Number(r.flags) & 1024 ? { loading: true } : {}) };
}
// A residents' rule (flags 1 | 32 | 256: their hours, which a holiday doesn't stop): the residents' hours of a curb paid by day
// (owner pick 2026-12-15, "Build the view": Valencia's orange zone, Lisbon's curbs paid by day and residents' at night) are such
// rules one after another, a night to the next morning, a weekend day by day, a holiday on its date.
const RESIDENTS = 1 | 32 | 256;
// The end of the window of one of `rules` that starts at `t` (its weekday or listed date, its hour), else null
function endAt(city, rules, t) {
  const p = city.core.parts(new Date(t)), iso = isoDay(p), dow = new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay();
  let end = null;
  for (const x of rules) {
    if (!startsAt(city, p, t, x.fromhour) || !(Array.isArray(x.dates) ? x.dates.includes(iso) : globalThis.normDay(x.weekday) === dow)) continue;
    const f = globalThis.toHours(x.fromhour), to = globalThis.toHours(x.tohour), d = new Date(Date.UTC(p.y, p.mo - 1, p.da + (to <= f ? 1 : 0)));
    end = Math.max(end || 0, +city.core.wallToInstant(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), Math.floor(to), Math.round((to % 1) * 60)));
  }
  return end;
}
/** Where the residents' hours that begin at `start` end, when their window runs on into the next ones (Friday's 7 PM to Saturday's
 *  midnight, then Saturday, Sunday and Monday to 9 AM): the last one's end, through holidays (their rules run on them); null when the
 *  window that begins then stands alone, or isn't a residents' rule's. */
export function stretchEnd(spot, start) {
  const city = cityOf(spot), rules = rulesOf(spot).filter((r) => (Number(r.flags) & RESIDENTS) === RESIDENTS);
  const first = endAt(city, rules, start);
  let end = first;
  for (let i = 0; end && i < 31; i++) { const next = endAt(city, rules, end); if (!next) break; end = next; }
  return first && end > first ? end : null;
}
const DAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DIA_ES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIA_PT = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
// Residents' hours from `from` (at the instant `start`) to the instant `until`, in the watch's language: by the next morning as one
// night's hours ("das 19h às 9h", "de 20 a 9 h": its rules cut at midnight), later with the day ("7 PM to Mon 9 AM", "15 h al lunes
// a las 9 h", "das 19h às 9h de segunda-feira", "7pm to Mon 9am"); then null in the other languages, which keep the window's own hours
function untilWords(spot, from, start, until) {
  const p = cityOf(spot).core.parts(new Date(until)), h = p.h + p.mi / 60, f = globalThis.toHours(from);
  if (until - start < 864e5) return hoursOf(spot)(from, String(h));
  const day = new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay();
  if (isPt(spot)) return `${ptFrom(ptClock(f))} ${ptAt(ptClock(h))} de ${DIA_PT[day]}`;
  if (isEs(spot)) return `${esNum(f)}${NB}h al ${DIA_ES[day]} a ${las(esClock(h))}`;
  if (isGb(spot)) { const sep = sepOf(gbLang(spot)); return `${sepClock(f, sep)} to ${DAY_EN[day]} ${sepClock(h, sep)}`; }
  if (isFr(spot) || isNl(spot) || isSv(spot) || isIt(spot) || isDa(spot) || isCs(spot)) return null;
  return `${globalThis.clockText(f)} to ${DAY_EN[day]} ${globalThis.clockText(h)}`;
}

// A sweep by the side's posted holiday schedule: the watch carries a 'holiday' rule and the sweep falls on a
// minor holiday, a date no weekday rule sweeps (lib/sweep-core.js sweepSuspended).
function holidaySweep(spot, sweep) {
  const rules = rulesOf(spot);
  const city = cityOf(spot);
  if (!Number.isFinite(sweep) || !rules.some(city.isHolidayRow)) return false;
  const p = city.core.parts(new Date(sweep));
  return city.holidayScheduleDay(`${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.da).padStart(2, '0')}`);
}

function buildCtx(spot, now) {
  const sweep = Date.parse(spot.nextSweepISO);
  // A holiday-schedule sweep says so (people expect no sweeping on a holiday), and drops the ticket tip: that
  // average comes from the block's weekly sweeps, at other hours.
  const hol = holidaySweep(spot, sweep), city = cityOf(spot), winter = winterNightOf(spot, sweep), ban = !winter && banOf(spot, sweep);
  // French: the same facts in the page's words. SF's ticket statistic is in English only, and no French page is SF's.
  // France's French: its own words for the side, the holiday hours and the tow (city.json `tow`)
  if (isFrFR(spot)) {
    return {
      fr: true, france: true,
      ...(winter ? { winter } : {}),
      ...(ban ? { ban } : {}),
      block: (spot.corridor && String(spot.corridor).trim()) || 'Votre rue',
      side: spot.blockside ? ` (${sideFrFR(spot.blockside)})` : '',
      time: localHour(spot.nextSweepISO, city.tz, 'fr') + (hol ? ' (horaires des jours fériés)' : ''),
      mins: Math.max(1, Math.round((sweep - now) / 60000)),
      tip: hol ? '' : tipFr(spot.tip),
      fine: fineIn(city.fine, 'fr'), stat: '', tow: city.tow === 'yes' || city.tow === 'sometimes',
    };
  }
  if (isFr(spot)) {
    return {
      fr: true,
      ...(winter ? { winter } : {}),
      ...(ban ? { ban } : {}),
      block: (spot.corridor && String(spot.corridor).trim()) || 'votre rue',
      side: spot.blockside ? ` (${sideFr(spot.blockside)})` : '',
      time: localHour(spot.nextSweepISO, city.tz, 'fr') + (hol ? ' (horaire des fériés)' : ''),
      mins: Math.max(1, Math.round((sweep - now) / 60000)),
      tip: hol ? '' : tipFr(spot.tip),
      fine: fineIn(city.fine, 'fr'), stat: '',
    };
  }
  // Spanish: the same facts in the page's words, and whether the City tows (the no parking words say so)
  if (isEs(spot)) {
    const spain = isEsES(spot);
    return {
      es: true, spain,
      ...(winter ? { winter } : {}),
      ...(ban ? { ban } : {}),
      block: (spot.corridor && String(spot.corridor).trim()) || (spain ? 'Tu calle' : 'Tu cuadra'),
      side: spot.blockside ? ` (${sideOf(spot, spot.blockside)})` : '',
      time: localHour(spot.nextSweepISO, city.tz, 'es') + (hol ? ' (horario de feriados)' : ''),
      mins: Math.max(1, Math.round((sweep - now) / 60000)),
      tip: hol ? '' : tipEs(spot.tip),
      fine: fineIn(city.fine, 'es'), stat: '', tow: city.tow === 'yes',
    };
  }
  // Swedish: the same facts in the page's words, with the occurrence's whole window ("kl. 0–6"), as the signs give it
  if (isSv(spot)) {
    return {
      sv: true,
      ...(winter ? { winter } : {}),
      ...(ban ? { ban } : {}),
      block: (spot.corridor && String(spot.corridor).trim()) || 'Din gata',
      side: spot.blockside ? ` (${sideSv(spot.blockside)})` : '',
      time: localHour(spot.nextSweepISO, city.tz, 'sv'), win: svWindow(spot, sweep),
      mins: Math.max(1, Math.round((sweep - now) / 60000)),
      tip: '', fine: fineIn(city.fine, 'sv'), stat: '',
      ...(city.words_sv && city.words_sv.terms ? { terms: city.words_sv.terms } : {}),
    };
  }
  // Dutch: the same facts in the page's words; Belgium's for a city in Belgium (Gent; Brussels, whose `dialect` is its French's)
  if (isNl(spot)) {
    return {
      nl: true, ...(city.region === 'Belgium' ? { be: true } : {}),
      ...(winter ? { winter } : {}),
      ...(ban ? { ban } : {}),
      block: (spot.corridor && String(spot.corridor).trim()) || 'Je straat',
      side: spot.blockside ? ` (${sideNl(spot.blockside)})` : '',
      time: localHour(spot.nextSweepISO, city.tz, 'nl') + (hol ? ' (feestdagtijden)' : ''),
      mins: Math.max(1, Math.round((sweep - now) / 60000)),
      tip: '', fine: fineIn(city.fine, 'nl'), stat: '', tow: city.tow === 'yes',
    };
  }
  // Italian: the same facts in the page's words, with the occurrence's whole window ("ore 0–6"), as the signs give it
  if (isIt(spot)) {
    return {
      it: true,
      ...(winter ? { winter } : {}),
      ...(ban ? { ban } : {}),
      block: (spot.corridor && String(spot.corridor).trim()) || 'La tua strada',
      side: spot.blockside ? ` (${sideIt(spot.blockside)})` : '',
      time: localHour(spot.nextSweepISO, city.tz, 'it'), win: itWindow(spot, sweep),
      mins: Math.max(1, Math.round((sweep - now) / 60000)),
      tip: '', fine: fineIn(city.fine, 'it'), stat: '', tow: city.tow === 'yes',
    };
  }
  // Portuguese: the same facts in the page's words, in the city's dialect
  if (isPt(spot)) {
    return {
      pt: ptDialect(spot),
      ...(winter ? { winter } : {}),
      ...(ban ? { ban } : {}),
      block: (spot.corridor && String(spot.corridor).trim()) || (ptDialect(spot) === 'pt-BR' ? 'Sua rua' : 'A sua rua'),
      side: spot.blockside ? ` (${sidePt(spot.blockside)})` : '',
      time: localHour(spot.nextSweepISO, city.tz, 'pt') + (hol ? ' (horário de feriado)' : ''),
      mins: Math.max(1, Math.round((sweep - now) / 60000)),
      tip: '', fine: fineIn(city.fine, 'pt'), stat: '', tow: city.tow === 'yes' || city.tow === 'sometimes',
    };
  }
  // Danish: the same facts in the page's words, with the occurrence's whole window ("kl. 7–9"), as the signs give it
  if (isDa(spot)) {
    return {
      da: true,
      ...(winter ? { winter } : {}),
      ...(ban ? { ban } : {}),
      block: (spot.corridor && String(spot.corridor).trim()) || 'Din gade',
      side: spot.blockside ? ` (${sideDa(spot.blockside)})` : '',
      time: localHour(spot.nextSweepISO, city.tz, 'da'), win: daWindow(spot, sweep),
      mins: Math.max(1, Math.round((sweep - now) / 60000)),
      tip: '', fine: fineIn(city.fine, 'da'), stat: '', tow: city.tow === 'yes',
    };
  }
  // German: the same facts in the page's words, Switzerland's where its city is Swiss (its dialect de-CH: Basel), Austria's where it
  // is Austrian (de-AT: Vienna)
  if (isDe(spot)) {
    const ch = deCH(spot), at = deAT(spot);
    return {
      de: true, ch, at,
      ...(winter ? { winter } : {}),
      ...(ban ? { ban } : {}),
      block: (spot.corridor && String(spot.corridor).trim()) || (ch ? 'Deine Strasse' : 'Deine Straße'),
      side: spot.blockside ? ` (${sideDe(spot.blockside)})` : '',
      time: localHour(spot.nextSweepISO, city.tz, deLang(spot)) + (hol ? ' (Feiertagszeiten)' : ''),
      mins: Math.max(1, Math.round((sweep - now) / 60000)),
      tip: '', fine: fineIn(city.fine, at ? 'de-AT' : 'de'), stat: '', tow: city.tow === 'yes' || city.tow === 'sometimes',   // "Es kann abgeschleppt werden"
    };
  }
  // Czech: the same facts in the page's words, with the occurrence's whole window ("8:00–15:00"), as TSK gives it; the tow where
  // the City may tow (its words say "may")
  if (isCs(spot)) {
    return {
      cs: true,
      ...(winter ? { winter } : {}),
      ...(ban ? { ban } : {}),
      block: (spot.corridor && String(spot.corridor).trim()) || 'Vaše ulice',
      side: spot.blockside ? ` (${sideCs(spot.blockside)})` : '',
      time: localHour(spot.nextSweepISO, city.tz, 'cs'), win: csWindow(spot, sweep),
      mins: Math.max(1, Math.round((sweep - now) / 60000)),
      tip: '', fine: fineIn(city.fine, 'cs'), stat: '', tow: city.tow === 'yes' || city.tow === 'sometimes',
    };
  }
  const gb = isGb(spot);   // a British city's watch: its clock and its words (BAN_COPY_GB); an Australian one's ban in its City's word
  return {
    ...(gb ? { gb } : {}),
    ...(isAu(spot) && city.banWord ? { banWord: city.banWord, banTow: city.tow === 'yes' } : {}),
    ...(winter ? { winter } : {}),
    ...(ban ? { ban } : {}),
    block: (spot.corridor && String(spot.corridor).trim()) || (gb ? 'Your street' : 'Your block'),
    side: spot.blockside ? ` (${spot.blockside})` : '',
    time: localHour(spot.nextSweepISO, city.tz, gb ? gbLang(spot) : undefined) + (hol ? ' (holiday hours)' : ''),
    mins: Math.max(1, Math.round((sweep - now) / 60000)),
    tip: !hol && (typeof spot.tip === 'string' && spot.tip.trim()) ? spot.tip.trim().slice(0, 14) : '',
    fine: city.fine, stat: city.firstMinutes,
  };
}

// A no parking rule's occurrence (ctx.ban) is never worded as a sweep: its eve, morn and lead have their own words.
const BAN_KEYS = { eve: 'beve', morn: 'bmorn', lead: 'blead' };
function render(touchpoint, voice, level, ctx) {
  const M = ctx.france ? COPY_FR_FR : ctx.fr ? COPY_FR : ctx.spain ? COPY_ES_ES : ctx.es ? COPY_ES : ctx.sv ? COPY_SV : ctx.nl ? COPY_NL
    : ctx.it ? COPY_IT : ctx.pt ? COPY_PT[ctx.pt] || COPY_PT['pt-PT'] : ctx.da ? COPY_DA : ctx.de ? COPY_DE : ctx.cs ? COPY_CS : ctx.gb ? COPY_GB : COPY;
  const fn = (M[normVoice(voice)] || M[DEFAULT_VOICE])[(ctx.ban && BAN_KEYS[touchpoint]) || touchpoint];
  return ctx.terms ? svTermed(fn(ctx, level === 'intense'), ctx.terms) : ctx.de ? deWords(fn(ctx, level === 'intense'), ctx.ch, ctx.at) : fn(ctx, level === 'intense');
}

/** The touchpoints a sweep will get: the level's cadence (minus a morning-of the SF-hour rule drops,
 *  e.g. a 7 AM sweep's 5 AM one), or just `tonight` for a night sweep. A weekly rule's watch gets its one Sunday push
 *  ('winter') at every level. */
export function touchpointsFor(level, nextSweepISO, spot) {
  const sweep = Date.parse(nextSweepISO);
  const tps = LEVELS[normLevel(level)].touchpoints;
  if (weeklyOf(spot)) return ['winter'];
  if (!Number.isFinite(sweep)) return tps;
  const a = cityOf(spot).core.alertAnchors(sweep);
  if (a.night) return ['tonight'];
  return a.morn ? tps : tps.filter((t) => t !== 'morn');
}

// Everything a transport needs: copy, collapse tag, when the push stops being worth delivering
// (web TTL / apns-expiration) and whether it is urgent (web Urgency: high + stays on screen).
const pack = (key, voice, level, ctx, expiresAt, copy = key) =>
  ({ key, tag: TAGS[key], ...render(copy, voice, level, ctx), expiresAt, urgent: Boolean(URGENT[key]) });

// The city's calendar day of an instant, as a comparable number (yyyymmdd).
const dayOf = (city, t) => { const p = city.core.parts(new Date(t)); return p.y * 10000 + p.mo * 100 + p.da; };

/** Which push (if any) is due for this spot right now, or null.
 *  @param notified  { eve?, morn?, lead?, tonight? } — each holds the nextSweepISO it last fired for (de-dupe)
 *  Priority order lead > morn > eve, but the windows are mutually exclusive in time, so at most one
 *  is ever due on a given tick. Returns { key, tag, title, body, expiresAt, urgent }. */
export function dueAlert(spot, notified, now) {
  if (spot && spot.kind === 'timer') return timerDue(spot, notified, now);   // never a sweep's cadence or copy
  if (!spot || !spot.nextSweepISO) return null;
  const n = notified || {};
  const iso = spot.nextSweepISO;
  if (n.moved === iso) return null; // "I moved my car" for this sweep (api/_store.js muteSweep): nothing more until the next
  const level = normLevel(spot.level);
  const voice = normVoice(spot.voice);
  const fires = LEVELS[level].touchpoints;
  const leadMs = Math.min(60, Math.max(15, Number(spot.leadMinutes) || 30)) * 60000;
  const sweep = Date.parse(iso);
  if (!Number.isFinite(sweep)) return null;
  const delta = sweep - now;
  const ctx = buildCtx(spot, now);
  const city = cityOf(spot), { alertAnchors, mornAllowed } = city.core;
  const a = alertAnchors(sweep);

  // 0) night sweep — ONE "move it tonight" push, every level, computed from the sweep itself (not a
  //    stored anchor) so stored spots, cached old clients and late arming all get it: eligible from
  //    21:00 SF the evening before until shortly before the sweep. Any push already sent for this
  //    sweep (e.g. the old 8pm eve, before this rule shipped) counts — never a second one. Once it is
  //    the sweep's own SF day, "tonight / before bed" is wrong: same push (key, tag, de-dupe, expiry,
  //    urgency), `early` copy.
  if (a.night) {
    const sent = ['tonight', 'eve', 'morn', 'lead'].some((k) => n[k] === iso);
    if (!sent && now >= +a.tonight && delta >= MIN_LEFT) {
      const early = dayOf(city, now) === dayOf(city, sweep);
      return pack('tonight', voice, level, ctx, sweep, ctx.winter ? (early ? 'wearly' : 'wtonight') : ctx.ban ? (early ? 'bearly' : 'btonight') : early ? 'early' : 'tonight');
    }
    return null;
  }
  // 1) lead — the final ~30-min "move your car", at every level (skipped with < MIN_LEFT to go)
  if (fires.includes('lead') && delta >= MIN_LEFT && delta <= leadMs && n.lead !== iso) {
    return pack('lead', voice, level, ctx, sweep);
  }
  // 2) morn — the morning-of heads-up (Intense), anchored ~2h before via spot.morningISO. Re-checked
  //    against the SF-hour rule here too: spots stored (or armed by a cached page) before the rule
  //    shipped can still carry a 4am / previous-evening anchor.
  if (fires.includes('morn') && spot.morningISO) {
    const m = Date.parse(spot.morningISO);
    if (Number.isFinite(m) && mornAllowed(m, sweep) && now >= m && now < m + MORN_GRACE && delta > leadMs && n.morn !== iso) {
      return pack('morn', voice, level, ctx, sweep - leadMs);
    }
  }
  // 3) eve — the calm night-before (~8pm SF), anchored via spot.eveningISO, eligible until
  //    min(23:00, sweep − lead)
  if (fires.includes('eve') && spot.eveningISO) {
    const e = Date.parse(spot.eveningISO);
    if (Number.isFinite(e) && now >= e && now < Math.min(e + EVE_SPAN, sweep - leadMs) && n.eve !== iso) {
      return pack('eve', voice, level, ctx, Math.min(e + EVE_EXPIRE, sweep - leadMs));
    }
  }
  return null;
}

// ---- the parking timer (owner pick 2026-12-01, Option B of curb-research-2026-11-30/meter-timer.md) ----
// A watch of kind 'timer' (api/_spot.js sanitizeTimer, its own slot per device in api/_store.js): ONE push before it ends,
// worded with the end time, never a sweep's eve / morn / tonight, never re-armed, freed once it ends (send-notifications).
// A timer ends at any minute, so the sweeps' alignment with the ticks is lost: Vercel Cron (:07/:22/:37/:52) and QStash
// (:00/:15/:30/:45) leave gaps of 7 and 8 minutes, so a 13 minute lead always meets a tick 13 to 5 minutes before the end.
// With a QStash delayed message (api/_timer.js, only when QSTASH_TOKEN is set) the push goes at `exactISO`, 10 minutes
// before, and the cron is the fallback from then on. Still worth sending with 2 minutes left (a missed tick): there's time
// to add some in the meter's app or walk back.
export const TIMER_LEAD = 13;
export const TIMER_EXACT_LEAD = 10;
const TIMER_LAST = 2 * 60000;
/** "2 hours", "1 hour", "2.5 hours", "45 minutes" → { text, one } (one: the verb is singular). */
export function timerDur(mins) {
  const m = Math.round(Number(mins));
  if (m % 60 === 0) return { text: `${m / 60} hour${m === 60 ? '' : 's'}`, one: m === 60 };
  if (m > 60 && m % 30 === 0) return { text: `${m / 60} hours`, one: false };
  return { text: `${m} minutes`, one: false };
}
/** The timer's push: "Your 2 hours on Guerrero St end at 3:40 PM." for a length picked on the sheet, "Your time on
 *  Guerrero St ends at 3:40 PM." for "Paid until" (the person's own time; CURB never knows what was paid). */
export function timerCopy(spot) {
  if (isFr(spot)) return timerCopyFr(spot);
  if (isEs(spot)) return timerCopyEs(spot);
  if (isSv(spot)) return timerCopySv(spot);
  if (isNl(spot)) return timerCopyNl(spot);
  if (isIt(spot)) return timerCopyIt(spot);
  if (isPt(spot)) return timerCopyPt(spot);
  if (isDa(spot)) return timerCopyDa(spot);
  if (isDe(spot)) return timerCopyDe(spot);
  if (isCs(spot)) return timerCopyCs(spot);
  const gb = isGb(spot), block = (spot.corridor && String(spot.corridor).trim()) || (gb ? 'this street' : 'this block');
  const time = localHour(spot.endsISO, cityOf(spot).tz, gb ? gbLang(spot) : undefined), mins = Number(spot.mins);
  if (!spot.paid && mins > 0) {
    const d = timerDur(mins);
    return { title: "⏱ Time's almost up", body: `Your ${d.text} on ${block} ${d.one ? 'ends' : 'end'} at ${time}.` };
  }
  return { title: "⏱ Time's almost up", body: `Your time on ${block} ends at ${time}.` };
}
// In French one sentence fits both ("Votre stationnement de 2 heures se termine à 15 h 40 : rue Saint-Denis."), with the
// length as people say it: "1 heure", "2 heures et demie", "45 minutes"
const timerDurFr = (mins) => {
  const m = Math.round(Number(mins)), h = Math.floor(m / 60);
  if (m % 60 === 0) return `${h} heure${h > 1 ? 's' : ''}`;
  if (m > 60 && m % 30 === 0) return `${h} heure${h > 1 ? 's' : ''} et demie`;
  return `${m} minutes`;
};
function timerCopyFr(spot) {
  const block = spot.corridor && String(spot.corridor).trim(), mins = Number(spot.mins);
  const what = !spot.paid && mins > 0 ? `Votre stationnement de ${timerDurFr(mins)}` : 'Votre temps de stationnement';
  // France: "presque écoulé" (Québec's "achève"), a no-break space before the colon
  if (isFrFR(spot)) return { title: '⏱ Votre temps est presque écoulé', body: `${what} se termine à ${localHour(spot.endsISO, cityOf(spot).tz, 'fr')}${block ? NB + ': ' + block : ''}.` };
  return { title: '⏱ Votre temps achève', body: `${what} se termine à ${localHour(spot.endsISO, cityOf(spot).tz, 'fr')}${block ? ' : ' + block : ''}.` };
}
// In Spanish: "Tus 2 horas en Av. Santa Fe terminan a las 15:40 h.", "Tu hora y media …termina…", "Tu tiempo en … termina …"
const timerDurEs = (mins) => {
  const m = Math.round(Number(mins)), h = Math.floor(m / 60);
  if (m === 60 || m === 90) return { text: m === 60 ? 'Tu hora' : 'Tu hora y media', one: true };
  if (m % 60 === 0) return { text: `Tus ${h} horas`, one: false };
  if (m > 60 && m % 30 === 0) return { text: `Tus ${h} horas y media`, one: false };
  return { text: `Tus ${m} minutos`, one: false };
};
function timerCopyEs(spot) {
  const block = spot.corridor && String(spot.corridor).trim(), mins = Number(spot.mins);
  const d = !spot.paid && mins > 0 ? timerDurEs(mins) : { text: 'Tu tiempo', one: true };
  return { title: '⏱ Se termina tu tiempo', body: `${d.text}${block ? ' en ' + block : ''} ${d.one ? 'termina' : 'terminan'} a ${las(localHour(spot.endsISO, cityOf(spot).tz, 'es'))}.` };
}
// In Swedish: "Dina 2 timmar på Götgatan slutar kl. 15.40.", "Din timme …", "Din tid på … slutar …"
const timerDurSv = (mins) => {
  const m = Math.round(Number(mins)), h = m / 60;
  if (m === 60) return { text: 'Din timme', one: true };
  if (m % 30 === 0 && m > 60) return { text: `Dina ${String(h).replace('.', ',')} timmar`, one: false };
  return { text: `Dina ${m} minuter`, one: false };
};
function timerCopySv(spot) {
  const block = spot.corridor && String(spot.corridor).trim(), mins = Number(spot.mins);
  const d = !spot.paid && mins > 0 ? timerDurSv(mins) : { text: 'Din tid' };
  return { title: '⏱ Tiden är snart slut', body: `${d.text}${block ? ' på ' + block : ''} slutar ${KL}${localHour(spot.endsISO, cityOf(spot).tz, 'sv')}.` };
}
// In Dutch: "Je 2 uur op Prinsengracht eindigen om 15:40." reads wrong, so one sentence for both: "Je parkeertijd van 2 uur op
// Prinsengracht loopt af om 15:40.", "Je parkeertijd op Prinsengracht loopt af om 15:40." for "Paid until"
const timerDurNl = (mins) => { const m = Math.round(Number(mins)), h = Math.floor(m / 60);
  return m % 60 === 0 ? `${h} uur` : m > 60 && m % 30 === 0 ? `${h},5 uur` : `${m} minuten`; };
function timerCopyNl(spot) {
  const block = spot.corridor && String(spot.corridor).trim(), mins = Number(spot.mins);
  const what = !spot.paid && mins > 0 ? `Je parkeertijd van ${timerDurNl(mins)}` : 'Je parkeertijd';
  return { title: '⏱ Je tijd is bijna om', body: `${what}${block ? ' op ' + block : ''} loopt af om ${localHour(spot.endsISO, cityOf(spot).tz, 'nl')}.` };
}
// In Italian: "Le tue 2 ore in Via Guelfa scadono alle 15.40.", "La tua ora …", "Il tuo tempo in … scade alle …"
const timerDurIt = (mins) => {
  const m = Math.round(Number(mins)), h = m / 60;
  if (m === 60) return { text: 'La tua ora', one: true };
  if (m % 30 === 0 && m > 60) return { text: `Le tue ${String(h).replace('.', ',')} ore`, one: false };
  return { text: `I tuoi ${m} minuti`, one: false };
};
function timerCopyIt(spot) {
  const block = spot.corridor && String(spot.corridor).trim(), mins = Number(spot.mins);
  const d = !spot.paid && mins > 0 ? timerDurIt(mins) : { text: 'Il tuo tempo', one: true };
  return { title: '⏱ Il tempo sta per scadere', body: `${d.text}${block ? ' in ' + block : ''} ${d.one ? 'scade' : 'scadono'} alle ${localHour(spot.endsISO, cityOf(spot).tz, 'it')}.` };
}
// In Portuguese: "As suas 2 horas na Rua Castilho acabam às 15h40.", "A sua hora e meia …acaba…", "O seu tempo no Largo do Rato acaba …"
const timerDurPt = (mins) => {
  const m = Math.round(Number(mins)), h = Math.floor(m / 60);
  if (m === 60 || m === 90) return { text: m === 60 ? 'A sua hora' : 'A sua hora e meia', one: true };
  if (m % 60 === 0) return { text: `As suas ${h} horas`, one: false };
  if (m > 60 && m % 30 === 0) return { text: `As suas ${h} horas e meia`, one: false };
  return { text: `Os seus ${m} minutos`, one: false };
};
// In Brazil: "Suas 2 horas na Rua Augusta acabam às 15h40.", "Sua hora …acaba…", "Seu tempo no Viaduto do Chá acaba …"
const timerDurBr = (mins) => {
  const m = Math.round(Number(mins)), h = Math.floor(m / 60);
  if (m === 60 || m === 90) return { text: m === 60 ? 'Sua hora' : 'Sua hora e meia', one: true };
  if (m % 60 === 0) return { text: `Suas ${h} horas`, one: false };
  if (m > 60 && m % 30 === 0) return { text: `Suas ${h} horas e meia`, one: false };
  return { text: `Seus ${m} minutos`, one: false };
};
function timerCopyPt(spot) {
  const block = spot.corridor && String(spot.corridor).trim(), mins = Number(spot.mins);
  if (isPtBR(spot)) {
    const d = !spot.paid && mins > 0 ? timerDurBr(mins) : { text: 'Seu tempo', one: true };
    return { title: '⏱ Seu tempo está acabando', body: `${d.text}${block ? ' ' + ptInBr(block) : ''} ${d.one ? 'acaba' : 'acabam'} ${ptAt(localHour(spot.endsISO, cityOf(spot).tz, 'pt'))}.` };
  }
  const d = !spot.paid && mins > 0 ? timerDurPt(mins) : { text: 'O seu tempo', one: true };
  return { title: '⏱ O seu tempo está a acabar', body: `${d.text}${block ? ' ' + ptIn(block) : ''} ${d.one ? 'acaba' : 'acabam'} ${ptAt(localHour(spot.endsISO, cityOf(spot).tz, 'pt'))}.` };
}
// In Danish: "Dine 2 timer på Gothersgade udløber kl. 15.40.", "Din time …", "Din tid på … udløber …"
const timerDurDa = (mins) => {
  const m = Math.round(Number(mins)), h = m / 60;
  if (m === 60) return 'Din time';
  if (m % 30 === 0 && m > 60) return `Dine ${String(h).replace('.', ',')} timer`;
  return `Dine ${m} minutter`;
};
function timerCopyDa(spot) {
  const block = spot.corridor && String(spot.corridor).trim(), mins = Number(spot.mins);
  const what = !spot.paid && mins > 0 ? timerDurDa(mins) : 'Din tid';
  return { title: '⏱ Tiden er snart gået', body: `${what}${block ? ' på ' + block : ''} udløber ${KL}${localHour(spot.endsISO, cityOf(spot).tz, 'da')}.` };
}
// In German one sentence fits both, the street after a colon (a street's gender would pick its preposition): "Deine Parkzeit von
// 2 Stunden endet um 15.40 Uhr: Steinenvorstadt.", "Deine Parkzeit endet um 15.40 Uhr: …" for "Paid until"
const timerDurDe = (mins) => { const m = Math.round(Number(mins)), h = Math.floor(m / 60);
  return m % 60 === 0 ? `${h} Stunde${h > 1 ? 'n' : ''}` : m > 60 && m % 30 === 0 ? `${h},5 Stunden` : `${m} Minuten`; };   // a decimal comma, Switzerland's too (francs alone take a point)
function timerCopyDe(spot) {
  const ch = deCH(spot), at = deAT(spot), block = spot.corridor && String(spot.corridor).trim(), mins = Number(spot.mins);
  const what = !spot.paid && mins > 0 ? `Deine Parkzeit von ${timerDurDe(mins)}` : 'Deine Parkzeit';
  return deWords({ title: '⏱ Deine Zeit ist bald um', body: `${what} endet um ${localHour(spot.endsISO, cityOf(spot).tz, deLang(spot))}${block ? ': ' + block : ''}.` }, ch, at);
}
// In Czech: "Vaše 2 hodiny parkování v ulici Kafkova končí v 15:40." (končí for every number), the length as Czech counts it:
// "Vaše hodina", "Vaše hodina a půl", "Vaše 2 hodiny", "Vašich 5 hodin", "Vaše 2,5 hodiny", "Vašich 30 minut"; "Zaplacené parkování …"
// for "Paid until"; a square or an embankment takes "na", as the page says it ("na Václavském náměstí", lib/i18n-cs.js onStreet)
const onStreetCs = (s) => {
  const m = /^(\p{Lu}\p{Ll}+?)(é|í|ovo|ino) (náměstí|nábřeží)$/u.exec(s);
  if (m) return `na ${m[1]}${{ é: 'ém', í: 'ím', ovo: 'ově', ino: 'ině' }[m[2]]} ${m[3]}`;
  return /^[nN](?:áměstí|ábřeží) |^\p{Lu}\p{Ll}+(?:ého|ých) (?:náměstí|nábřeží)$/u.test(s) ? 'na ' + s : `v${NB}ulici ${s}`;
};
const timerDurCs = (mins) => {
  const m = Math.round(Number(mins)), h = m / 60;
  if (m === 60) return 'Vaše hodina';
  if (m === 90) return `Vaše hodina a${NB}půl`;
  if (m > 60 && m % 30 === 0) return `${h < 5 ? 'Vaše' : 'Vašich'} ${String(h).replace('.', ',')} ${m % 60 || h < 5 ? 'hodiny' : 'hodin'}`;
  return m === 1 ? 'Vaše minuta' : m < 5 ? `Vaše ${m} minuty` : `Vašich ${m} minut`;
};
function timerCopyCs(spot) {
  const block = spot.corridor && String(spot.corridor).trim(), mins = Number(spot.mins);
  const what = spot.paid ? 'Zaplacené parkování' : mins > 0 ? `${timerDurCs(mins)} parkování` : 'Vaše parkování';
  return { title: '⏱ Čas brzy vyprší', body: `${what}${block ? ' ' + onStreetCs(block) : ''} končí ${csAt(localHour(spot.endsISO, cityOf(spot).tz, 'cs'))}.` };
}
/** The timer's one push if it is due now, else null: from TIMER_LEAD minutes before the end (or `exactISO`, the QStash
 *  message's moment), until 2 minutes before; once per end (`notified.timer` = the end it fired for, so an Extend, a new
 *  end, gets its own). `mark` is that de-dupe value. */
export function timerDue(spot, notified, now) {
  const end = Date.parse(spot && spot.endsISO);
  if (!Number.isFinite(end) || (notified || {}).timer === spot.endsISO) return null;
  const exact = Date.parse(spot.exactISO);
  const from = Number.isFinite(exact) && exact < end ? exact - 30e3 : end - TIMER_LEAD * 60000;
  if (now < from || end - now < TIMER_LAST) return null;
  return { key: 'timer', tag: TAGS.timer, ...timerCopy(spot), expiresAt: end, urgent: true, mark: spot.endsISO };
}

// ---- "I moved my car" (the action on every sweep push, and the page's banner after a tap) ----
// The pushes a sweep's action applies to: eve, morn, lead and tonight (a winter or no parking night's push included,
// it says to move the car too). Not the winter switch's one-off pushes (key 'winter') nor tests.
export const SWEEP_KEYS = ['eve', 'morn', 'lead', 'tonight'];

/** How many pushes this sweep would still send (not sent yet, their window not over), a mute aside: the answer to
 *  "I moved my car" says it stopped something only when it did. */
export function alertsLeft(spot, notified, now) {
  if (!spot || !spot.nextSweepISO) return 0;
  const n = notified || {}, iso = spot.nextSweepISO, sweep = Date.parse(iso);
  if (!Number.isFinite(sweep)) return 0;
  const fires = LEVELS[normLevel(spot.level)].touchpoints;
  const leadMs = Math.min(60, Math.max(15, Number(spot.leadMinutes) || 30)) * 60000;
  const { alertAnchors, mornAllowed } = cityOf(spot).core, a = alertAnchors(sweep);
  if (a.night) return !['tonight', 'eve', 'morn', 'lead'].some((k) => n[k] === iso) && now < sweep - MIN_LEFT ? 1 : 0;
  let left = 0;
  if (fires.includes('lead') && n.lead !== iso && now < sweep - MIN_LEFT) left++;
  const m = Date.parse(spot.morningISO);
  if (fires.includes('morn') && Number.isFinite(m) && mornAllowed(m, sweep) && n.morn !== iso && now < Math.min(m + MORN_GRACE, sweep - leadMs)) left++;
  const e = Date.parse(spot.eveningISO);
  if (fires.includes('eve') && Number.isFinite(e) && n.eve !== iso && now < Math.min(e + EVE_SPAN, sweep - leadMs)) left++;
  return left;
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** A sweep as the confirmation names it, in its city's time: "Tue 12/8, 9 AM"; in French "mar. 8/12, 9 h" (day/month). */
export function sweepWhen(t, spot) {
  const city = cityOf(spot), d = new Date(t);
  if (isNaN(+d)) return '';
  const p = city.core.parts(d), dow = new Date(Date.UTC(p.y, p.mo - 1, p.da)).getUTCDay();
  if (isFr(spot)) return `${DOW_FR[dow]} ${p.da}/${p.mo}, ${localHour(d.toISOString(), city.tz, 'fr')}`;
  if (isEs(spot)) return `${DOW_ES[dow]} ${p.da}/${p.mo}, ${localHour(d.toISOString(), city.tz, 'es')}`;
  // British: day first, the month in words ("Tue 15 Dec, 8.30am"): "12/15" would read as the 12th of a 15th month
  if (isGb(spot)) return `${DOW[dow]} ${p.da} ${MON_EN[p.mo - 1]}, ${localHour(d.toISOString(), city.tz, gbLang(spot))}`;
  // Swedish: a window from midnight is named by its night, as the page names it ("natten mot ons 16/12"), else "tis 15/12 kl. 8"
  if (isSv(spot)) return p.h < 6 ? `natten mot\u00a0${DOW_SV[dow]} ${p.da}/${p.mo}` + (p.h || p.mi ? `, ${KL}${localHour(d.toISOString(), city.tz, 'sv')}` : '')
    : `${DOW_SV[dow]} ${p.da}/${p.mo} ${KL}${localHour(d.toISOString(), city.tz, 'sv')}`;
  if (isNl(spot)) return `${DOW_NL[dow]} ${p.da} ${MON_NL[p.mo - 1]}, ${localHour(d.toISOString(), city.tz, 'nl')}`;
  // Italian: a window from midnight is named by its night, as the page names it ("notte tra gio e ven 25/12"), else "mar 12/1 ore 13.30"
  if (isIt(spot)) return p.h < 6 ? `notte tra\u00a0${DOW_IT[(dow + 6) % 7]} e\u00a0${DOW_IT[dow]} ${p.da}/${p.mo}` + (p.h || p.mi ? `, ${ORE}${localHour(d.toISOString(), city.tz, 'it')}` : '')
    : `${DOW_IT[dow]} ${p.da}/${p.mo} ${ORE}${localHour(d.toISOString(), city.tz, 'it')}`;
  if (isPt(spot)) return `${DOW_PT[dow]} ${p.da}/${p.mo}, ${localHour(d.toISOString(), city.tz, 'pt')}`;
  // Danish: a window from midnight is named by its night, as the page names it ("natten til ons. 16/12"), else "tirs. 15/12 kl. 7"
  if (isDa(spot)) return p.h < 6 ? `natten til\u00a0${DOW_DA[dow]} ${p.da}/${p.mo}` + (p.h || p.mi ? `, ${KL}${localHour(d.toISOString(), city.tz, 'da')}` : '')
    : `${DOW_DA[dow]} ${p.da}/${p.mo} ${KL}${localHour(d.toISOString(), city.tz, 'da')}`;
  // German: day first, "Di 15.12., 8 Uhr"
  if (isDe(spot)) return `${DOW_DE[dow]} ${p.da}.${p.mo}., ${localHour(d.toISOString(), city.tz, deLang(spot))}`;
  // Czech: a window from midnight is named by its night, as the page names it ("v noci z út na st 16. 12.", "ze st na čt": "ze"
  // before středa, čtvrtek and sobota), else "út 15. 12. v 8:00"
  if (isCs(spot)) return p.h < 6 ? `v${NB}noci ${/^(st|čt|so)$/.test(DOW_CS[(dow + 6) % 7]) ? 'ze' : 'z'}${NB}${DOW_CS[(dow + 6) % 7]} na${NB}${DOW_CS[dow]} ${csDate(p)}`
    + (p.h || p.mi ? `, ${csAt(localHour(d.toISOString(), city.tz, 'cs'))}` : '')
    : `${DOW_CS[dow]} ${csDate(p)} ${csAt(localHour(d.toISOString(), city.tz, 'cs'))}`;
  return `${DOW[dow]} ${p.mo}/${p.da}, ${localHour(d.toISOString(), city.tz)}`;
}

/** The answer to "I moved my car" as { title, body } (the quiet notification sw.js puts in the push's place):
 *  'muted' with pushes left "Got it" (it stopped them), with none "You're set" (it stopped nothing); 'cleared' the
 *  iPhone app's car watch; 'over' a tap after that sweep; 'unmuted' an Undo. `next` = the sweep after this one. */
export function movedCopy(state, spot, { left = 0, next = null } = {}) {
  if (isFr(spot)) return movedCopyFr(state, spot, left, next);
  if (isEs(spot)) return movedCopyEs(state, spot, left, next);
  if (isSv(spot)) return svTermed(movedCopySv(state, spot, left, next), (cityOf(spot).words_sv || {}).terms);
  if (isNl(spot)) return movedCopyNl(state, spot, left, next);
  if (isIt(spot)) return movedCopyIt(state, spot, left, next);
  if (isPt(spot)) return movedCopyPt(state, spot, left, next);
  if (isDa(spot)) return movedCopyDa(state, spot, left, next);
  if (isDe(spot)) return deWords(movedCopyDe(state, spot, left, next), deCH(spot), deAT(spot));
  if (isCs(spot)) return movedCopyCs(state, spot, left, next);
  // a British city's (Camden: permit and loading hours, no sweeping): "restriction" where the English says "sweep"
  const gb = isGb(spot), what = gb ? 'restriction' : 'sweep';
  const block =((spot && spot.corridor && String(spot.corridor).trim()) || (gb ? 'your street' : 'your block')) + (spot && spot.blockside ? ` (${spot.blockside})` : '');
  const nx = next ? `Next ${what}: ${sweepWhen(next, spot)}.` : '';
  if (state === 'cleared') return { title: 'Parking spot cleared', body: 'CURB will alert you where you park next.' };
  if (state === 'over') return { title: `That ${what} is over`, body: 'Alerts stay on for the next one.' };
  if (state === 'unmuted') return { title: 'Undone', body: `Alerts stay on for ${block}.` };
  if (!left) return { title: "You're set", body: nx };
  return { title: 'Got it', body: `No more alerts for ${block} this ${what}.${nx ? ' ' + nx : ''}` };
}
function movedCopyFr(state, spot, left, next) {
  if (isFrFR(spot)) return movedCopyFrFR(state, spot, left, next);
  const block = ((spot.corridor && String(spot.corridor).trim()) || 'votre rue') + (spot.blockside ? ` (${sideFr(spot.blockside)})` : '');
  const nx = next ? `Prochain nettoyage : ${sweepWhen(next, spot)}.` : '';
  if (state === 'cleared') return { title: 'Stationnement effacé', body: 'CURB vous alertera là où vous vous stationnerez la prochaine fois.' };
  if (state === 'over') return { title: 'Ce nettoyage est passé', body: 'Les alertes restent activées pour le prochain.' };
  if (state === 'unmuted') return { title: 'Annulé', body: `Les alertes restent activées : ${block}.` };
  if (!left) return { title: 'C’est beau', body: nx };
  return { title: 'C’est noté', body: `Aucune autre alerte pour ce nettoyage : ${block}.${nx ? ' ' + nx : ''}` };
}
// In France, "restriction" as the page's "Next sweep" ("Prochaine restriction"): a delivery bay's hours or a sweep alike
function movedCopyFrFR(state, spot, left, next) {
  const block = ((spot.corridor && String(spot.corridor).trim()) || 'votre rue') + (spot.blockside ? ` (${sideFrFR(spot.blockside)})` : '');
  const nx = next ? `Prochaine restriction${NB}: ${sweepWhen(next, spot)}.` : '';
  if (state === 'cleared') return { title: 'Place effacée', body: 'CURB vous alertera là où vous vous garerez la prochaine fois.' };
  if (state === 'over') return { title: 'Cette restriction est passée', body: 'Les alertes restent activées pour la prochaine.' };
  if (state === 'unmuted') return { title: 'Annulé', body: `Les alertes restent activées pour ${block}.` };
  if (!left) return { title: 'C’est fait', body: nx };
  return { title: 'C’est noté', body: `Plus d’alerte cette fois-ci pour ${block}.${nx ? ' ' + nx : ''}` };
}
// In Spanish, "restricción" as the page's "Next sweep" ("Próxima restricción"): a barrido or a no parking window alike
function movedCopyEs(state, spot, left, next) {
  const spain = isEsES(spot);
  const block = ((spot.corridor && String(spot.corridor).trim()) || (spain ? 'tu calle' : 'tu cuadra')) + (spot.blockside ? ` (${sideOf(spot, spot.blockside)})` : '');
  const nx = next ? `Próxima restricción: ${sweepWhen(next, spot)}.` : '';
  if (state === 'cleared') return spain ? { title: 'Sitio borrado', body: 'CURB te avisará donde aparques la próxima vez.' } : { title: 'Lugar borrado', body: 'CURB te va a avisar donde estaciones la próxima vez.' };
  if (state === 'over') return { title: spain ? 'Esa restricción ya ha pasado' : 'Esa restricción ya pasó', body: 'Las alertas siguen activas para la próxima.' };
  if (state === 'unmuted') return { title: 'Deshecho', body: `Las alertas siguen activas para ${block}.` };
  if (!left) return { title: 'Ya está', body: nx };
  return { title: 'Listo', body: `No más alertas para ${block} esta vez.${nx ? ' ' + nx : ''}` };
}

function movedCopyIt(state, spot, left, next) {
  const block = ((spot.corridor && String(spot.corridor).trim()) || 'la tua strada') + (spot.blockside ? ` (${sideIt(spot.blockside)})` : '');
  const nx = next ? `Prossima pulizia: ${sweepWhen(next, spot)}.` : '';
  if (state === 'cleared') return { title: 'Posto cancellato', body: 'CURB ti avviserà dove parcheggi la prossima volta.' };
  if (state === 'over') return { title: 'Quella pulizia è finita', body: 'Gli avvisi restano attivi per la prossima.' };
  if (state === 'unmuted') return { title: 'Annullato', body: `Gli avvisi restano attivi per ${block}.` };
  if (!left) return { title: 'Fatto', body: nx };
  return { title: 'Ricevuto', body: `Niente più avvisi per ${block} per questa pulizia.${nx ? ' ' + nx : ''}` };
}

function movedCopySv(state, spot, left, next) {
  const block = ((spot.corridor && String(spot.corridor).trim()) || 'din gata') + (spot.blockside ? ` (${sideSv(spot.blockside)})` : '');
  const nx = next ? `Nästa servicetid: ${sweepWhen(next, spot)}.` : '';
  if (state === 'cleared') return { title: 'Parkeringsplatsen borttagen', body: 'CURB aviserar dig där du parkerar nästa gång.' };
  if (state === 'over') return { title: 'Den servicetiden är över', body: 'Aviseringarna är kvar till nästa.' };
  if (state === 'unmuted') return { title: 'Ångrat', body: `Aviseringarna är kvar för ${block}.` };
  if (!left) return { title: 'Klart', body: nx };
  return { title: 'Uppfattat', body: `Inga fler aviseringar för ${block} den här gången.${nx ? ' ' + nx : ''}` };
}

// In Danish, "Næste forbud" for the page's "Next sweep": a no parking window (Copenhagen's) or a sweep alike
function movedCopyDa(state, spot, left, next) {
  const block = ((spot.corridor && String(spot.corridor).trim()) || 'din gade') + (spot.blockside ? ` (${sideDa(spot.blockside)})` : '');
  const nx = next ? `Næste forbud: ${sweepWhen(next, spot)}.` : '';
  if (state === 'cleared') return { title: 'Parkeringen er fjernet', body: 'CURB minder dig om det, hvor du parkerer næste gang.' };
  if (state === 'over') return { title: 'Det forbud er slut', body: 'Påmindelserne bliver ved til det næste.' };
  if (state === 'unmuted') return { title: 'Fortrudt', body: `Påmindelserne bliver ved for ${block}.` };
  if (!left) return { title: 'Klart', body: nx };
  return { title: 'Modtaget', body: `Ikke flere påmindelser for ${block} denne gang.${nx ? ' ' + nx : ''}` };
}

// In Czech, "Příští čištění" for the page's "Next sweep"; the street first, as the pushes give it, so it is never declined
function movedCopyCs(state, spot, left, next) {
  const block = ((spot.corridor && String(spot.corridor).trim()) || 'Vaše ulice') + (spot.blockside ? ` (${sideCs(spot.blockside)})` : '');
  // a night ends on its date's own period ("16. 12."): never a second one
  const w = next ? sweepWhen(next, spot) : '', nx = w ? `Příští čištění: ${w}${w.endsWith('.') ? '' : '.'}` : '';
  if (state === 'cleared') return { title: 'Uložené místo smazáno', body: 'CURB vás upozorní tam, kde zaparkujete příště.' };
  if (state === 'over') return { title: 'Toto čištění už skončilo', body: `Upozornění zůstávají zapnutá i${NB}pro příští.` };
  if (state === 'unmuted') return { title: 'Vráceno zpět', body: `${block}: upozornění zůstávají zapnutá.` };
  if (!left) return { title: 'Hotovo', body: nx };
  return { title: 'Rozumím', body: `${block}: k${NB}tomuto čištění už další upozornění nepřijdou.${nx ? ' ' + nx : ''}` };
}

// In Dutch, "Volgende keer" for the page's "Next sweep": a no parking window or a sweep alike
function movedCopyNl(state, spot, left, next) {
  const block = ((spot.corridor && String(spot.corridor).trim()) || 'je straat') + (spot.blockside ? ` (${sideNl(spot.blockside)})` : '');
  const nx = next ? `Volgende keer: ${sweepWhen(next, spot)}.` : '';
  if (state === 'cleared') return { title: 'Parkeerplek gewist', body: 'CURB waarschuwt je waar je de volgende keer parkeert.' };
  if (state === 'over') return { title: 'Dat is voorbij', body: 'Meldingen blijven aan voor de volgende keer.' };
  if (state === 'unmuted') return { title: 'Ongedaan gemaakt', body: `Meldingen blijven aan voor ${block}.` };
  if (!left) return { title: 'Klaar', body: nx };
  return { title: 'Genoteerd', body: `Geen meldingen meer voor ${block} deze keer.${nx ? ' ' + nx : ''}` };
}

// In Portuguese, "Próxima restrição" for the page's "Next sweep": a residents' or no parking window or a sweep alike
function movedCopyPt(state, spot, left, next) {
  const block = ((spot.corridor && String(spot.corridor).trim()) || (isPtBR(spot) ? 'sua rua' : 'a sua rua')) + (spot.blockside ? ` (${sidePt(spot.blockside)})` : '');
  const nx = next ? `Próxima restrição: ${sweepWhen(next, spot)}.` : '';
  // in Brazil: "Vaga liberada" (the car has left it), "Desfeito", "Tudo certo", "O CURB avisa você"
  if (isPtBR(spot)) {
    if (state === 'cleared') return { title: 'Vaga liberada', body: 'O CURB avisa você na próxima vez que estacionar.' };
    if (state === 'over') return { title: 'Essa restrição já passou', body: 'Os alertas continuam ativos para a próxima.' };
    if (state === 'unmuted') return { title: 'Desfeito', body: `Os alertas continuam ativos para ${block}.` };
    if (!left) return { title: 'Tudo certo', body: nx };
    return { title: 'Entendido', body: `Não há mais alertas para ${block} desta vez.${nx ? ' ' + nx : ''}` };
  }
  if (state === 'cleared') return { title: 'Lugar apagado', body: 'O CURB avisa-o onde estacionar da próxima vez.' };
  if (state === 'over') return { title: 'Essa restrição já passou', body: 'Os alertas continuam ativos para a próxima.' };
  if (state === 'unmuted') return { title: 'Anulado', body: `Os alertas continuam ativos para ${block}.` };
  if (!left) return { title: 'Está tudo', body: nx };
  return { title: 'Entendido', body: `Não há mais alertas para ${block} desta vez.${nx ? ' ' + nx : ''}` };
}

// In German, "Nächster Termin" for the page's "Next sweep": a no parking window or a sweep alike
function movedCopyDe(state, spot, left, next) {
  const block = ((spot.corridor && String(spot.corridor).trim()) || 'deine Strasse') + (spot.blockside ? ` (${sideDe(spot.blockside)})` : '');
  const nx = next ? `Nächster Termin: ${sweepWhen(next, spot)}.` : '';
  if (state === 'cleared') return { title: 'Parkplatz gelöscht', body: 'CURB benachrichtigt dich dort, wo du als Nächstes parkierst.' };
  if (state === 'over') return { title: 'Das ist vorbei', body: 'Die Benachrichtigungen bleiben für das nächste Mal an.' };
  if (state === 'unmuted') return { title: 'Rückgängig gemacht', body: `Die Benachrichtigungen bleiben an für ${block}.` };
  if (!left) return { title: 'Erledigt', body: nx };
  return { title: 'Notiert', body: `Keine Benachrichtigungen mehr für ${block} für diesen Termin.${nx ? ' ' + nx : ''}` };
}

/** The full planned cadence for a spot (no clock) — every push it WILL fire, with rendered copy and
 *  fire time. Powers ?dryRun QA, the in-app "preview all", and the unit tests. */
export function plannedTimeline(spot) {
  if (!spot || !spot.nextSweepISO) return [];
  // a per night rule's pushes follow the City's calls, which nothing can plan (winterPlan sends them)
  const pl = cityOf(spot).place;
  if (pl && pl.nightly && winterRules(spot).length) return [];
  // a weekly rule: the one Sunday push before the stored closing
  if (weeklyOf(spot)) {
    const s = weekSample(spot, Date.parse(spot.nextSweepISO));
    return s ? [{ key: 'winter', tag: TAGS.winter, fireAtISO: s.at, ...render('wweek', spot.voice, spot.level, s.ctx) }] : [];
  }
  const level = normLevel(spot.level);
  const voice = normVoice(spot.voice);
  const fires = LEVELS[level].touchpoints;
  const leadMs = Math.min(60, Math.max(15, Number(spot.leadMinutes) || 30)) * 60000;
  const sweep = Date.parse(spot.nextSweepISO);
  if (!Number.isFinite(sweep)) return [];
  const { alertAnchors, mornAllowed } = cityOf(spot).core;
  const a = alertAnchors(sweep);
  if (a.night) {
    const ctx = buildCtx(spot, +a.tonight);
    return [{ key: 'tonight', tag: TAGS.tonight, fireAtISO: a.tonight.toISOString(), ...render(ctx.winter ? 'wtonight' : ctx.ban ? 'btonight' : 'tonight', voice, level, ctx) }];
  }
  const out = [];
  if (fires.includes('eve') && spot.eveningISO) {
    const at = Date.parse(spot.eveningISO);
    out.push({ key: 'eve', tag: TAGS.eve, fireAtISO: spot.eveningISO, ...render('eve', voice, level, buildCtx(spot, at)) });
  }
  if (fires.includes('morn') && spot.morningISO && mornAllowed(Date.parse(spot.morningISO), sweep)) {
    const at = Date.parse(spot.morningISO);
    out.push({ key: 'morn', tag: TAGS.morn, fireAtISO: spot.morningISO, ...render('morn', voice, level, buildCtx(spot, at)) });
  }
  if (fires.includes('lead')) {
    const at = sweep - leadMs;
    out.push({ key: 'lead', tag: TAGS.lead, fireAtISO: new Date(at).toISOString(), ...render('lead', voice, level, buildCtx(spot, at)) });
  }
  return out.sort((a, b) => Date.parse(a.fireAtISO) - Date.parse(b.fireAtISO));
}

/** Render one specific touchpoint's copy on demand — used by the "send me a test" endpoint to push a
 *  single sample at a chosen level/voice. `mins` overrides the computed countdown for the lead sample. */
export function renderOne(spot, touchpoint, opts = {}) {
  const level = normLevel(opts.level ?? spot.level);
  const voice = normVoice(opts.voice ?? spot.voice);
  // a weekly rule: the Sunday push of its next closing, whichever touchpoint was asked; `at` is when it really fires
  if (weeklyOf(spot)) {
    const s = weekSample(spot, Date.parse(spot.nextSweepISO));
    if (s) return { key: 'winter', tag: TAGS.winter, ...render('wweek', voice, level, s.ctx), urgent: true, at: s.at };
  }
  const now = Date.parse(spot.nextSweepISO) - (opts.mins != null ? opts.mins * 60000 : 30 * 60000);
  const ctx = buildCtx(spot, now);
  if (opts.mins != null) ctx.mins = opts.mins;
  // a declared rule's day (Toronto's snow routes): its one push is the one the City's declaration sends
  const city = cityOf(spot), place = city.place;
  // a per night rule: the push of its next night, as if the City called it on
  if (place && place.nightly && winterRules(spot).length) {
    const s = nightSample(spot, city, Date.parse(spot.nextSweepISO) - 6 * 36e5);
    if (s) return { key: 'winter', tag: TAGS.winter, ...render('wnight', voice, level, s), urgent: true };
  }
  if (ctx.winter && place && place.winter && place.winter.declared) return { key: 'winter', tag: TAGS.winter, ...render('wdeclared', voice, level, declaredCtx(spot, city)), urgent: true };
  const tp = ['eve', 'morn', 'lead', 'tonight'].includes(touchpoint) ? touchpoint : 'lead';
  const copy = tp !== 'tonight' ? tp : ctx.winter ? 'wtonight' : ctx.ban ? 'btonight' : 'tonight';
  return { key: tp, tag: TAGS[tp], ...render(copy, voice, level, ctx), urgent: Boolean(URGENT[tp]) };
}

// The words of a declared rule's push (Toronto's snow routes): the street, and the City's reason, else the default; and the
// hours of a rule that has its own, not the city's window (Calgary's downtown night routes: "9 PM to 6 AM")
const ownHours = (spot, W) => {
  const h = globalThis.toHours, r = W && winterRules(spot).find((x) => h(x.fromhour) !== h(W.start) || h(x.tohour) !== h(W.end));
  return r ? hoursOf(spot)(r.fromhour, r.tohour) : '';
};
// French: the City's reason is typed by hand in English (scripts/cities/winter.mjs --reason), so the ban's French name from
// city.json words_fr.winter says it ("Interdiction de stationner de nuit en vigueur à Sherbrooke."), and the street's French
// name for its kind (words_fr.winter.route) when the City has one, else none
const winterFr = (city) => (city.words_fr && city.words_fr.winter) || {};
const inForceFr = (city) => `${winterFr(city).name || 'Interdiction de stationner'} en vigueur${city.name ? ' à ' + city.name : ''}.`;
const declaredCtx = (spot, city, reason) => (isFr(spot) ? { fr: true, block: (spot.corridor && String(spot.corridor).trim()) || 'cette rue',
  reason: inForceFr(city), win: ownHours(spot, city.place && city.place.winter), route: winterFr(city).route || '' } : {
  block: (spot.corridor && String(spot.corridor).trim()) || 'this street',
  reason: (typeof reason === 'string' && reason.trim().slice(0, 140)) || `${city.name || 'The City'} declared a ${(city.place && city.place.winter && city.place.winter.name) || 'Major Snowstorm Condition'}.`,
  win: ownHours(spot, city.place && city.place.winter),
  // what the City calls the street (city.json winter.route: Edmonton's "Phase 1 road"), Toronto's by default
  route: (city.place && city.place.winter && city.place.winter.route) || 'snow route' });

/** A watch with a winter rule (Madison), before the sweeping cadence (api/send-notifications.js planWatch). null when
 *  the watch has none, or when its stored occurrence is one the rules really have (a sweep, or a winter night the City
 *  enforces: dueAlert then sends it, a winter night as its `tonight` push). Else { due }: the "starts tonight" push,
 *  once per switch-on (`mark` = the switch's first night, the de-dupe value), from the switch until that first night is
 *  over; or nothing (due null) while the stored occurrence is a winter night the City doesn't enforce (the page saves
 *  the coming night of a waiting rule, so alerts can be on before it starts). */
export function winterPlan(spot, notified, now) {
  if (!spot || !winterRules(spot).length) return null;
  const city = cityOf(spot), place = city.place, W = place && place.winter;
  if (!W) return { due: null };
  if (W.nightly) return nightlyPlan(spot, notified, now, city);
  if (place.weekly) return weeklyPlan(spot, notified, now, city);
  const st = place.getWinter();
  // A declared rule (city.json winter.declared: Toronto's snow routes, both sides at all hours while the City's declaration
  // lasts): one push when the switch turns on (from the switch, for a day at least), and nothing for the days it lasts, when
  // the car is off the street already. A stored occurrence of another rule (the North York night ban) is left to dueAlert.
  if (W.declared) {
    if (st.state === 'on' && (notified || {}).winter !== st.from) {
      const firstEnd = +place.winterWindow(st.from).end, switched = Date.parse(st.at);
      const since = Number.isFinite(switched) ? switched : firstEnd - 864e5, until = Math.max(firstEnd, since + 864e5);
      if (now >= since && now < until) {
        return { due: { key: 'winter', tag: TAGS.winter, ...render('wdeclared', spot.voice, spot.level, declaredCtx(spot, city, st.reason)), expiresAt: until, urgent: true, mark: st.from } };
      }
    }
    return winterNightOf(spot, Date.parse(spot.nextSweepISO)) ? { due: null } : null;
  }
  if (st.state === 'on') {
    const firstEnd = +place.winterWindow(st.from).end;
    const switched = Date.parse(st.at);
    const since = Number.isFinite(switched) ? switched : firstEnd - 864e5;
    if ((notified || {}).winter !== st.from && now >= since && now < firstEnd) {
      const ctx = isFr(spot) ? { fr: true, reason: `${city.name || 'La Ville'} a activé le stationnement alterné.`, winter: { park: place.winterPark(st.from), win: frHours(W.start, W.end) } }
        : { reason: (typeof st.reason === 'string' && st.reason.trim().slice(0, 140)) || `${city.name || 'The City'} turned on alternate side parking.`,
          winter: { park: place.winterPark(st.from), win: globalThis.hoursText(W.start, W.end) } };
      return { due: { key: 'winter', tag: TAGS.winter, ...render('wstart', spot.voice, spot.level, ctx), expiresAt: firstEnd, urgent: false, mark: st.from } };
    }
  }
  // the occurrence the rules really have next at `now` (winter nights only while enforced)
  let next = null;
  for (const r of rulesOf(spot)) {
    const n = city.core.nextSweep(r, now);
    if (n && (!next || +n.start < +next.start)) next = n;
  }
  return next && next.start.toISOString() === spot.nextSweepISO ? null : { due: null };
}

// ---- per night winter rules (city.json winter.nightly: Ottawa, Sherbrooke, Trois-Rivières; lib/city.js nightApplies) ----
// The City decides each night (Ottawa declares a ban and its window, Sherbrooke keeps or lifts its ban, Trois-Rivières closes
// zones), and the night parking refresh keeps its calls (api/_winter.js). A watch gets one push for each night the City calls
// ON for its street: its zone (Trois-Rivières) or its window (Ottawa) must be one the night names. It goes out on the first
// sender run after the call (by 9 AM or 3:30 PM in Ottawa, 4 PM in Sherbrooke, 5 PM in Trois-Rivières), before the window
// starts; a call that comes late still goes out until half an hour before the window ends, worded "now". Nothing for a night
// lifted, not declared, or pending (Sherbrooke before 4 PM: the page shows the ban, the push waits for the City). De-duped per
// night: `notified.winter` keeps the start instants of the last few nights sent (comma separated), so two windows called at
// once (Ottawa's daytime and overnight bans) each get theirs, in order.
const LATE_LEFT = 30 * 60000;
const shiftDay = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const sentNights = (notified) => String((notified || {}).winter || '').split(',').filter((m) => Number.isFinite(Date.parse(m)));
// "midnight", "7 PM", "1 AM": a window's start as people say it
const clockWord = (h) => { const t = globalThis.clockText(h); return t === '12 AM' ? 'midnight' : t === '12 PM' ? 'noon' : t; };
const hoursWords = (f, t) => (globalThis.toHours(f) === 0 ? `midnight to ${globalThis.clockText(t)}` : globalThis.hoursText(f, t));
const andList = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
/** When a window starts, from `now`, in the words of a push: 'tonight' (an evening window today, or one after midnight next
 *  morning), 'today', 'tomorrow', 'tomorrow night', or 'now' once it has started. */
function whenWord(city, start, now) {
  if (now >= +start) return 'now';
  const p = city.core.parts(start), d = city.core.daysUntil(p.y, p.mo, p.da, new Date(now)), h = p.h + p.mi / 60;
  if (h < 7) return d <= 1 ? 'tonight' : 'tomorrow night';
  if (d <= 0) return h >= 17 ? 'tonight' : 'today';
  return h >= 17 ? 'tomorrow night' : 'tomorrow';
}
/** The words of a night's push: why (the City's own sentence where it writes in English, else its words from city.json, else
 *  "<City> closed zone A for the night." / "<City> declared a <ban>."), the street's zone, the hours, when. */
function nightCtx(spot, city, r, iso, n, w, now) {
  if (isFr(spot)) return nightCtxFr(spot, city, r, iso, n, w, now);
  const place = city.place, W = place.winter, N = place.nightly;
  const english = !((place.cfg && place.cfg.languages) || []).includes('fr');
  const z = place.zonesOf(r);
  const closed = n.zones || N.zones || [];
  const why = (english && n.words && n.words.length <= 120 && /[.!?]$/.test(n.words) ? n.words : '')
    || (N.zones ? `${city.name || 'The City'} closed ${closed.length > 1 ? 'zones ' + andList(closed) : 'zone ' + closed[0]} for the night.` : '')
    || N.why || `${city.name || 'The City'} declared a ${W.name || 'parking ban'}.`;
  return { block: (spot.corridor && String(spot.corridor).trim()) || 'this street',
    night: { why, zone: z.length ? ` (zone${z.length > 1 ? 's ' + andList(z) : ' ' + z[0]})` : '', hours: hoursWords(r.fromhour, r.tohour),
      start: clockWord(r.fromhour), end: clockWord(r.tohour), when: whenWord(city, w.start, now), iso } };
}
// The same in French: the City's own sentence where it writes in French (city.json words_fr), else the zones it closed, else
// its words from words_fr.winter.nightly ("L'interdiction de stationner de nuit est maintenue cette nuit."), else the ban's
// French name. `when` stays the English key (the copy picks "now" by it); `whenFr` says it: "ce soir" before an evening or
// midnight start, "cette nuit" before one after midnight.
const WHEN_FR = { today: 'aujourd’hui', tomorrow: 'demain', now: 'maintenant' };
function nightCtxFr(spot, city, r, iso, n, w, now) {
  const place = city.place, N = place.nightly, NF = winterFr(city).nightly || {};
  const z = place.zonesOf(r), closed = n.zones || N.zones || [], h = globalThis.toHours(r.fromhour) % 24, afterMidnight = h > 0 && h < 7;
  const why = (city.words_fr && n.words && n.words.length <= 120 && /[.!?]$/.test(n.words) ? n.words : '')
    || (N.zones ? `${city.name || 'La Ville'} a fermé ${closed.length > 1 ? 'les zones ' + andFr(closed) : 'la zone ' + closed[0]} pour la nuit.` : '')
    || NF.why || inForceFr(city);
  const when = whenWord(city, w.start, now);
  return { fr: true, block: (spot.corridor && String(spot.corridor).trim()) || 'cette rue',
    night: { why, zone: z.length ? ` (zone${z.length > 1 ? 's ' + andFr(z) : ' ' + z[0]})` : '', hours: frHours(r.fromhour, r.tohour),
      start: frClock(globalThis.toHours(r.fromhour)), end: frClock(globalThis.toHours(r.tohour)), when,
      whenFr: WHEN_FR[when] || (when === 'tonight' ? (afterMidnight ? 'cette nuit' : 'ce soir') : afterMidnight ? 'dans la nuit de demain' : 'demain soir'), iso } };
}
function nightlyPlan(spot, notified, now, city) {
  const place = city.place, st = place.getWinter();
  // a stored occurrence of another rule (none in these cities today) is left to the sweeping cadence
  const sweep = Date.parse(spot.nextSweepISO);
  const others = rulesOf(spot).filter((r) => !(Number(r.flags) & 4));
  if (others.length && Number.isFinite(sweep) && others.some((r) => { const n = city.core.nextSweep(r, now); return n && +n.start === sweep; })) return null;
  if (st.state === 'paused') return { due: null };
  const sent = sentNights(notified), today = isoDay(city.core.parts(new Date(now)));
  let best = null;
  for (const r of winterRules(spot)) for (const iso of Array.isArray(r.dates) ? r.dates : []) {
    if (iso < shiftDay(today, -1) || iso > shiftDay(today, 2)) continue;
    const n = place.nightOf(iso);
    if (n.state !== 'on' || !place.nightApplies(r, iso)) continue;
    const w = place.ruleWindow(r, iso), mark = w.start.toISOString();
    if (sent.includes(mark) || +w.start - now > 36 * 36e5) continue;
    if (now >= +w.start ? now > +w.end - LATE_LEFT : false) continue;
    if (!best || +w.start < +best.w.start) best = { r, iso, n, w, mark };
  }
  if (!best) return { due: null };
  const ctx = nightCtx(spot, city, best.r, best.iso, best.n, best.w, now);
  const keep = sent.filter((m) => Date.parse(m) > now - 3 * 864e5);
  return { due: { key: 'winter', tag: TAGS.winter, ...render('wnight', spot.voice, spot.level, ctx), expiresAt: +best.w.end, urgent: true,
    mark: [...keep, best.mark].slice(-6).join(',') } };
}
/** The push a per night watch would get for its next night, as if the City called it on ("send me a test"), or null. */
function nightSample(spot, city, now) {
  const place = city.place, today = isoDay(city.core.parts(new Date(now)));
  let best = null;
  for (const r of winterRules(spot)) for (const iso of Array.isArray(r.dates) ? r.dates : []) {
    if (iso < today) continue;
    const w = place.ruleWindow(r, iso);
    if (!best || +w.start < +best.w.start) best = { r, iso, w };
  }
  const z = best && place.zonesOf(best.r);
  return best && nightCtx(spot, city, best.r, best.iso, { state: 'on', ...(z.length ? { zones: z } : {}) }, best.w, Math.min(now, +best.w.start - 6 * 36e5));
}

// ---- weekly winter rules (city.json winter.weekly: Duluth, all year; owner pick 2026-12-14, "Weekly view") ----
// The City's calendar names each week ODD or EVEN; a side closes from 8 PM on each Sunday of its rule's list until 4 PM a week
// later (lib/city.js weekClosing). A watched side gets ONE push a week, on the Sunday it closes, from 3 PM (winter.weekly.alert)
// until 5 minutes before the 8 PM switch: "Switch to the even side by 8 PM tonight". Nothing on the other days, nothing while
// it stays closed, nothing for a side that opens that Sunday, nothing while the switch is off. The side to switch to is the
// week that begins that evening, from the calendar's lists, never a date's parity. De-duped by the closing's start
// (`notified.winter`). English only: Duluth's page is (a French or Spanish watch can't be saved from it).
// A daily rule (city.json winter.daily: Syracuse) runs the same plan with its hours: one push the day a watched side closes at
// 6 PM, from 5 PM (winter.daily.alert); none the 1st after the 31st, both odd, when the side is closed already. Half weeks
// (city.json winter.semiweekly: Buffalo) too: one push at 5 PM the Monday or Thursday a watched side closes at 6 PM, "Switch
// sides by 6 PM tonight", the side by its name on the block (the city has no side of its own).
const weeklyOf = (spot) => { if (!spot || !winterRules(spot).length) return false; const pl = cityOf(spot).place; return !!(pl && pl.weekly); };
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// The words of the push for the closing that begins on the Sunday `iso`: the side to switch to (the week that begins then),
// the watched side, the switch hour and when the closing ends ("Sun Dec 27, 4 PM")
function weekCtx(spot, place, iso) {
  const WK = place.weekly, park = place.weekOf(iso), daily = WK.kind === 'day';
  // a closing runs on through the side's next ones that meet it (lib/city.js weekRuns: Syracuse's 31st, then the 1st)
  const n = (place.weekRuns(closingDates(spot)).find((r) => r.iso === iso) || place.weekClosing(iso)).next;
  const until = daily && n === shiftDay(iso, 1) ? `${globalThis.clockText(WK.from)} tomorrow`
    : `${DOW[new Date(n + 'T12:00:00Z').getUTCDay()]} ${MON3[+n.slice(5, 7) - 1]} ${+n.slice(8, 10)}, ${globalThis.clockText(WK.from)}`;
  const block = (spot.corridor && String(spot.corridor).trim()) || 'This street';
  // half weeks: no side for the city, so the watched side by its name on the block ("north side")
  if (WK.kind === 'half') return { block, week: { half: true, side: (spot.blockside && String(spot.blockside).trim().toLowerCase()) || 'this', at: globalThis.clockText(WK.to), until } };
  return { block, week: { park, closed: park === 'odd' ? 'even' : 'odd', at: globalThis.clockText(WK.to), until, ...(daily ? { daily: true } : {}) } };
}
const closingDates = (spot) => winterRules(spot).flatMap((r) => (Array.isArray(r.dates) ? r.dates : []));
// A closing that only carries on one under way (Syracuse's 1st after the 31st, both odd): no push, the side is closed already.
// The period before it closed the side when the watch lists its date, or, for a watch saved since (the page stores the dates
// from its day on), when it allowed the same side. Duluth's closings never meet (the changeover between), so never.
const carriesOn = (place, dates, iso) => {
  const start = +place.weekClosing(iso).start;
  return place.weekly.switches.some(({ iso: d, park }) => d < iso && place.weekClosing(d).next === iso && +place.weekClosing(d).end === start
    && (dates.includes(d) || (d < dates[0] && park === place.weekOf(iso))));
};
function weeklyPlan(spot, notified, now, city) {
  const place = city.place, st = place.getWinter();
  // a stored occurrence of another rule (none in Duluth today) is left to the sweeping cadence
  const sweep = Date.parse(spot.nextSweepISO);
  const others = rulesOf(spot).filter((r) => !(Number(r.flags) & 4));
  if (others.length && Number.isFinite(sweep) && others.some((r) => { const n = city.core.nextSweep(r, now); return n && +n.start === sweep; })) return null;
  const today = isoDay(city.core.parts(new Date(now)));
  if (st.state !== 'on' || today < st.from || !place.weekOf(today)) return { due: null };
  if (!winterRules(spot).some((r) => Array.isArray(r.dates) && r.dates.includes(today))) return { due: null };
  if (carriesOn(place, closingDates(spot), today)) return { due: null };
  const c = place.weekClosing(today), mark = c.start.toISOString();
  if (now < +c.alert || now > +c.start - MIN_LEFT || (notified || {}).winter === mark) return { due: null };
  return { due: { key: 'winter', tag: TAGS.winter, ...render('wweek', spot.voice, spot.level, weekCtx(spot, place, today)), expiresAt: +c.start, urgent: true, mark } };
}
/** The push a weekly watch gets before its closing on or after `t` (the stored one), and when it fires: { ctx, at } or null */
function weekSample(spot, t) {
  const city = cityOf(spot), place = city.place, from = isoDay(city.core.parts(new Date(Number.isFinite(t) ? t : Date.now())));
  const dates = closingDates(spot), iso = dates.filter((d) => d >= from && place.weekOf(d) && !carriesOn(place, dates, d)).sort()[0];
  return iso ? { ctx: weekCtx(spot, place, iso), at: place.weekClosing(iso).alert.toISOString() } : null;
}

// ---- Montréal snow loading (Info-Neige; owner pick 2026-12-10, "Preview map + alerts": a preview, /montreal?neige=1) ----
// A watch turned on from the preview carries spot.snow, its side's id as the City writes it (api/_spot.js). The sender passes
// that side's entry from the City's data (api/_snow.js snowEntry: null without one, or when the refresh hasn't read the City
// for 2 hours, so nothing is pushed from stale data). The pushes, never more than these, each in the watch's language and
// the same in every voice (like the winter ones), crediting the Ville de Montréal (CC BY 4.0):
//   `snow`      once a no parking window is planned for the side: as soon as CURB sees it (mark "<window start>|<sent at>")
//   `snowlead`  SNOW_LEAD before that window starts, only when the first came at least 90 minutes before it
//   `snow`      loading under way (or the window begun) on a side CURB never warned about this time (mark "<start>|now")
// None for a side cleared, not scheduled yet or rescheduled without a window. Tag curb-snow: no "I moved my car" button (that
// mutes a sweep) and no rating ask (curb-sweep* only).
export const SNOW_LEAD = 60 * 60000;
const SNOW_LEFT = 5 * 60000;
const SNOW_WHEN_FR = { now: 'maintenant', tonight: 'ce soir', today: 'aujourd’hui', tomorrow: 'demain', 'tomorrow night': 'demain soir' };
const SNOW_COPY = {
  snow: (c) => ({ title: `❄️ Snow loading ${c.when}`, body: `No parking on ${c.block}${c.side} from ${c.start} to ${c.end} while the City clears the snow. Move your car or it may be towed. Source: Ville de Montréal.` }),
  snowlead: (c) => ({ title: `❄️ Move your car by ${c.start}`, body: `Snow loading on ${c.block}${c.side} starts at ${c.start}: no parking until ${c.end}. Source: Ville de Montréal.` }),
  snownow: (c) => ({ title: '❄️ Snow loading now', body: `The City is clearing ${c.block}${c.side}: no parking${c.end ? ` until ${c.end}` : ''}. Move your car or it may be towed. Source: Ville de Montréal.` }),
};
const SNOW_COPY_FR = {
  snow: (c) => ({ title: `❄️ Chargement de la neige ${c.when}`, body: `Stationnement interdit de ${c.start} à ${c.end} : ${c.block}${c.side}. Déplacez l’auto pour éviter le remorquage. Source : Ville de Montréal.` }),
  snowlead: (c) => ({ title: `❄️ Déplacez l’auto avant ${c.start}`, body: `Chargement de la neige à ${c.start} : ${c.block}${c.side}. Stationnement interdit jusqu’à ${c.end}. Source : Ville de Montréal.` }),
  snownow: (c) => ({ title: '❄️ Chargement de la neige en cours', body: `La Ville déneige maintenant : ${c.block}${c.side}. Stationnement interdit${c.end ? ` jusqu’à ${c.end}` : ''}. Déplacez l’auto pour éviter le remorquage. Source : Ville de Montréal.` }),
};
function snowCtx(spot, city, st, now) {
  const fr = isFr(spot), at = (ms) => (ms == null ? '' : localHour(new Date(ms).toISOString(), city.tz, fr ? 'fr' : undefined));
  const when = st.start != null ? whenWord(city, new Date(st.start), now) : 'now';
  return { block: (spot.corridor && String(spot.corridor).trim()) || (fr ? 'votre rue' : 'your street'),
    side: spot.blockside ? (fr ? ` (${sideFr(spot.blockside)})` : ` (${spot.blockside})`) : '',
    start: at(st.start), end: at(st.end), when: fr ? SNOW_WHEN_FR[when] || when : when };
}
/** A snow watch's push due now, or null (the sender then goes on to the watch's sweep cadence). `entry` is its side's
 *  [state, startMin, endMin] from the City's data, or null. */
export function snowPlan(spot, notified, now, entry) {
  if (!spot || !spot.snow || spot.city !== 'montreal' || !entry) return null;
  const st = globalThis.SNOW_CORE.sideStatus(entry, now);
  if (!st || (st.phase !== 'soon' && st.phase !== 'now')) return null;
  const n = notified || {}, city = cityOf(spot);
  const day = isoDay(city.core.parts(new Date(now)));
  // the window it is about: its start, or the day for loading the City gave no window for
  const op = st.start != null ? new Date(st.start).toISOString() : 'loading:' + day;
  const [warnedFor, sentAtIso] = String(n.snow || '').split('|');
  const M = isFr(spot) ? SNOW_COPY_FR : SNOW_COPY, ctx = snowCtx(spot, city, st, now);
  // not the module's pack(): these pushes have one wording in every voice
  const push = (key, copy, expiresAt, urgent, mark) => ({ due: { key, tag: TAGS[key], ...M[copy](ctx), expiresAt, urgent, mark } });
  if (st.phase === 'now') {
    if (warnedFor === op) return null;
    return push('snow', 'snownow', st.end != null ? st.end : now + 2 * 36e5, true, `${op}|now`);
  }
  if (st.start == null || st.end == null) return null;           // planned, its window not given yet
  if (warnedFor !== op) return push('snow', 'snow', st.start, st.start - now <= SNOW_LEAD, `${op}|${new Date(now).toISOString()}`);
  const sentAt = Date.parse(sentAtIso), left = st.start - now;
  if (left <= SNOW_LEAD && left > SNOW_LEFT && n.snowlead !== op && Number.isFinite(sentAt) && st.start - sentAt >= SNOW_LEAD + 30 * 60000)
    return push('snowlead', 'snowlead', st.start, true, op);
  return null;
}
