/* CURB · Dutch on a city page that offers it (Amsterdam, Den Haag, Gent: city.json `languages`, scripts/cities/city-page.mjs).
   The Dutch twin of lib/i18n-es.js, same API and behavior: the page is built in English from index.html; this layer
   translates what it shows, text and labels, once the page has drawn and then as it changes (a MutationObserver). Fixed
   strings come from EXACT, sentences inside longer text from PHRASES (the city's own words are added by the page), and the
   phrases the page builds (times, dates, countdowns, sides, the city's name in the page's sentences) from RULES.
   Dutch as the cities' own sites and signs write it: "je", the 24 hour clock ("9:00", "9:00–19:00"), dates day first
   ("di 15 dec"), euros with a decimal comma ("€ 2,50"), and the words drivers know: betaald parkeren, vergunninghouders,
   laden en lossen, parkeerverbod, stopverbod, bekeuring, naheffingsaanslag, wegslepen. Gent's pages are Flemish
   (startI18n's `be`): the words that differ in Belgium (BE: "bewoners" for its residents' bays, "takelen", "retributie")
   replace the Netherlands' ones there. The map's tiles and curb lines are left alone.
   Switching language reloads the page (the ⓘ menu's language item); the choice is kept in localStorage `curbLang`, else the
   page is in Dutch unless the browser's first language is English (the French and Spanish pages' rule). */
(function (root) {
  'use strict';
  const DOW = { Sun: 'zo', Mon: 'ma', Tue: 'di', Wed: 'wo', Thu: 'do', Fri: 'vr', Sat: 'za' };
  const DOW_UP = { SUN: 'ZO', MON: 'MA', TUE: 'DI', WED: 'WO', THU: 'DO', FRI: 'VR', SAT: 'ZA' };
  // "on Mondays": "op maandag"
  const DAY_LONG = { Sunday: 'zondag', Monday: 'maandag', Tuesday: 'dinsdag', Wednesday: 'woensdag', Thursday: 'donderdag', Friday: 'vrijdag', Saturday: 'zaterdag' };
  const MON = { Jan: 'jan', Feb: 'feb', Mar: 'mrt', Apr: 'apr', May: 'mei', Jun: 'jun', Jul: 'jul', Aug: 'aug', Sep: 'sep', Oct: 'okt', Nov: 'nov', Dec: 'dec' };
  const MONTH = { January: 'januari', February: 'februari', March: 'maart', April: 'april', May: 'mei', June: 'juni', July: 'juli',
    August: 'augustus', September: 'september', October: 'oktober', November: 'november', December: 'december' };
  const SIDE = { Northeast: 'noordoost', Northwest: 'noordwest', Southeast: 'zuidoost', Southwest: 'zuidwest', North: 'noord', South: 'zuid', East: 'oost', West: 'west' };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // 8AM → 8:00, 9PM → 21:00, 12:30PM → 12:30, 12AM → 0:00
  const hr = (h, m, ap) => String((+h % 12) + (/p/i.test(ap) ? 12 : 0)) + ':' + (m || '00');
  const end = (h, m, ap) => { const e = hr(h, m, ap); return e === '0:00' ? '24:00' : e; };   // a window ending at midnight ends at 24:00
  const NB = '\u00a0', DASH = '–';   // a euro sign never ends a line apart from its amount
  // a window: "9AM to 7PM" → "9:00–19:00"
  const win = (a, b, ap, c, d, ap2) => hr(a, b, ap) + DASH + end(c, d, ap2);
  // one English hour to the 24 hour clock: "9PM", "7 AM", "midnight", "noon" (the rest of the text is left to the rules)
  const en24 = (t) => (t === 'midnight' ? '0:00' : t === 'noon' ? '12:00'
    : t.replace(/\b(\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/, (_, h, m, ap) => hr(h, m, ap)));
  // "Amsterdam's open data" → "de open data van Amsterdam"; "Stad Gent's open data" → "de open data van Stad Gent"
  const owned = (x) => { const m = /^(.+?)'s open data$/.exec(x); return m ? 'de open data van ' + m[1] : x; };
  // what a holiday does to a city's paid curbs and no parking hours (city-pages.mjs kindsHolidays), sentence by sentence
  const holWords = (x) => x.replace(/ Paid curbs are free on the (?:City|Council|County)'s holidays\./, () => ` Op de feestdagen van ${BE ? 'de stad' : 'de gemeente'} is betaald parkeren gratis.`)
    .replace(/ Most paid curbs are free on the (?:City|Council|County)'s holidays\./, () => ` Op de feestdagen van ${BE ? 'de stad' : 'de gemeente'} is betaald parkeren op de meeste plekken gratis.`)
    // (holidays priced as Sundays, the free ones by name: Amsterdam's "Koningsdag")
    .replace(/ On the (?:City|Council|County)'s holidays paid curbs charge as on a Sunday(?:, and on (.+?) they are free)?\./, (_, free) => ` Op de feestdagen van ${BE ? 'de stad' : 'de gemeente'} geldt betaald parkeren zoals op zondag`
      + (free ? `; op ${free.split(/, | and /).map((h) => (BE && EXACT_BE[h]) || EXACT[h] || h).join(', ').replace(/, ([^,]+)$/, ' en $1')} is het gratis.` : '.'))
    .replace(' Paid curbs charge on holidays too.', ' Ook op feestdagen geldt betaald parkeren.').replace(' No parking hours stop on them.', ' Parkeerverboden vervallen dan.')
    .replace(' No parking hours still apply on them.', ' Parkeerverboden blijven dan gelden.').replace(' Some no parking hours still apply on them.', ' Sommige parkeerverboden blijven dan gelden.');
  // a count as Dutch writes it, "1.088 straatdelen", "1 straat" (extracted: the street pages' rules said it four times)
  const count = (n, one, many) => `${n.replace(/,/g, '.')} ${n === '1' ? one : many}`;
  // a street page's last words on tickets (city-hoods.mjs): " A ticket is €139, and on some streets the car can be towed."
  const ticketWords = (rest) => {
    const m = /^ A ticket is (€\d+(?:[.,]\d+)*)(,? and (?:on some streets )?the car can be towed)?\.$/.exec(rest || '');
    if (!m) return rest || '';
    const fine = m[1].replace(MONEY[0], MONEY[1]), car = BE ? 'wagen' : 'auto', towed = BE ? 'getakeld worden' : 'worden weggesleept';
    return ` Een boete is ${fine}${m[2] ? (/some streets/.test(m[2]) ? `, en in sommige straten kan de ${car} ${towed}` : `, en de ${car} kan ${towed}`) : ''}.`;
  };
  const tot = (t) => { const s = en24(t); return 'tot ' + (s === '0:00' ? '24:00' : s); };   // "until midnight": "tot 24:00"

  const EXACT = {
    // menu
    'Sweep alerts': 'Meldingen', 'None on yet': 'Nog geen enkele aan', 'How CURB works': 'Zo werkt CURB',
    'Curb colors, sweeping & alerts': 'Kleuren, regels en meldingen',
    'About CURB': 'Over CURB', 'What it does & data sources': 'Wat het doet en waar de data vandaan komt', 'Share': 'Delen',
    'Support CURB': 'CURB steunen', 'Support': 'Steunen',
    // the street pages (/<id>/n: scripts/cities/city-hoods.mjs)
    'How it works': 'Zo werkt het', 'curb sides': 'straatkanten', 'streets': 'straten', 'Street by street': 'Straat voor straat',
    'Every block, every side.': 'Elk straatdeel, elke kant.', 'Every source': 'Alle bronnen', 'The posted sign always wins.': 'Het bord op straat gaat altijd voor.',
    ', with its holidays and every source.': ', met de feestdagen en alle bronnen.', 'Cross streets not named': 'Zijstraten zonder naam', 'Both sides:': 'Beide kanten:',
    'Nearby': 'In de buurt',
    'Open a street for its blocks: the cross streets and house numbers, then each side\'s days and hours, as the data gives them.':
      'Open een straat voor zijn straatdelen: de zijstraten en huisnummers, dan de dagen en tijden van elke kant, zoals de data ze geeft.', 'other streets': 'andere straten', 'Other streets': 'Andere straten', 'Keep it free & ad-free': 'Zodat het gratis en zonder reclame blijft', 'Cities': 'Steden',
    'CURB in more cities, or ask for yours': 'CURB in meer steden, of vraag de jouwe aan',
    'Other cities': 'Andere steden', 'Rules & holidays': 'Regels en feestdagen', 'Street sweeping maps for': 'Kaarten voor',
    'Feedback': 'Feedback', 'Rate': 'Beoordelen', 'Open source': 'Open source', 'Privacy': 'Privacy',
    'Get the iOS app': 'Download de iOS-app', 'CURB on the App Store': 'CURB in de App Store',
    'Android beta': 'Android-bèta', 'Join on Google Play': 'Doe mee via Google Play', 'Android beta: join on Google Play': 'Android-bèta: doe mee via Google Play',
    // top bar, chips, legend, layers
    'All': 'Alle', 'Layers': 'Lagen', 'Map details': 'Kaartdetails', 'Permit zones': 'Vergunninggebieden', 'Loading zones': 'Laad- en losplaatsen',
    'Meters': 'Parkeerautomaten', 'Beta': 'Bèta', 'Truck routes': 'Routes van de veegwagen', 'Permit areas': 'Vergunninggebieden', 'Truck route': 'Route van de veegwagen',
    'Clear': 'Vrij', 'Soon': 'Straks', 'Now': 'Nu', 'Fine': 'Boete', 'Soon · within 24h': 'Straks · binnen 24 uur', 'Now · under 3h': 'Nu · binnen 3 uur',
    '· within 24h': '· binnen 24 uur', '· under 3h': '· binnen 3 uur',   // the legend's own words beside "Soon" and "Now"
    'Find your spot': 'Vind je plek', 'Tap locate, search a street, or tap the map where you parked.': 'Gebruik je locatie, zoek een straat of tik op de kaart waar je geparkeerd staat.',
    'New here? What CURB does →': 'Nieuw hier? Wat CURB doet →',
    // welcome card
    'A preview': 'Een preview', 'a preview': 'een preview', ', built on the City\'s open data.': ', gemaakt met de open data van de gemeente.',
    'clear': 'vrij', 'sweeps soon': 'straks verboden', 'no parking soon': 'straks verboden',
    'move it now': 'nu verplaatsen', 'Show me the map': 'Toon de kaart', 'How it works →': 'Zo werkt het →',
    'CURB also maps other cities.': 'CURB heeft ook kaarten van andere steden.', 'See them all →': 'Bekijk ze allemaal →',
    'Free, no account. Built on': 'Gratis, zonder account. Gemaakt met', 'Free, no account.': 'Gratis, zonder account.',
    // the alerts' and the timer's words when notifications are off (index.html)
    'Notifications are blocked': 'Meldingen zijn geblokkeerd',
    'Notifications are blocked. Allow them for curb.guide in your browser settings, then try again.': 'Meldingen zijn geblokkeerd. Sta ze toe voor curb.guide in je browserinstellingen en probeer het opnieuw.',
    'Allow notifications for curb.guide in this browser\'s site settings to get alerts.': 'Sta meldingen voor curb.guide toe in de site-instellingen van deze browser om meldingen te krijgen.',
    'Allow notifications for CURB in Settings to get the timer\'s ping.': 'Sta meldingen voor CURB toe in Instellingen om het seintje van de timer te krijgen.',
    'Allow notifications to get the timer\'s ping.': 'Sta meldingen toe om het seintje van de timer te krijgen.',
    '. The posted sign always wins.': '. Het bord op straat gaat altijd voor.',
    'CURB didn\'t load': 'CURB laadde niet', 'Part of the map didn\'t download. Check your connection and try again.': 'Een deel van de kaart is niet gedownload. Controleer je verbinding en probeer het opnieuw.',
    'Try again': 'Opnieuw proberen',
    // iPhone: Home Screen
    'Get sweep alerts': 'Meldingen ontvangen', 'Get the free iPhone app': 'Download de gratis iPhone-app',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Zet deze kaart op je beginscherm om op je iPhone meldingen te krijgen:',
    'Tap the': 'Tik op', 'button': '', 'in Safari\'s toolbar': 'in de knoppenbalk van Safari', 'Choose': 'Kies', 'Add to Home Screen': 'Zet op beginscherm',
    'Open CURB from its new icon, then tap': 'Open CURB via het nieuwe icoon en tik op', '🔔 Sweep alerts': '🔔 Meldingen',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': 'Staat de app al op je beginscherm? Open hem via het icoon (niet via Safari) en probeer het opnieuw.',
    'On this device': 'Op dit apparaat',
    // sheet
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'Dit is wat hier geldt. 🔔 Meldingen waarschuwen je ongeveer 30 min van tevoren.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'Dit is wat hier geldt. 🔔 Meldingen waarschuwen je ongeveer 30 min voordat het parkeerverbod ingaat.',
    'Park until': 'Parkeren tot', 'Metered': 'Parkeerautomaat', 'Calendar': 'Agenda', 'Google Calendar': 'Google Agenda', 'Turn off alerts': 'Meldingen uitzetten',
    'Keep them on': 'Laat aan', 'Alert style': 'Soort meldingen', 'Customize ▸': 'Aanpassen ▸', 'Intensity': 'Hoeveel', 'Light': 'Weinig',
    'Normal': 'Normaal', 'Intense': 'Veel', 'Voice': 'Toon', 'Cheeky': 'Brutaal', 'Drill': 'Sergeant', 'Deadpan': 'Droog', 'Send me a test': 'Stuur me een test',
    'The': 'Het', 'posted sign': 'bord op straat', 'wins. Temporary signs & holidays override.': 'gaat voor. Tijdelijke borden en feestdagen gaan daarboven.',
    'Data notes ▸': 'Over de data ▸', 'Doesn\'t match the posted sign?': 'Klopt het niet met het bord?', 'Report a fix →': 'Meld een fout →',
    'Other side': 'Andere kant', 'STREET CLEANING': 'STRAATREINIGING', 'see posted sign': 'zie het bord',
    'Odd side': 'Oneven kant', 'Even side': 'Even kant', 'Left side': 'Linkerkant', 'Right side': 'Rechterkant',
    'Sweep alerts are on': 'Meldingen staan aan', '✓ Alerts on': '✓ Meldingen aan',
    // a side being swept: the verdict ("Parkeerverbod" over "Nu straatreiniging") and the car pill; the hover card's last line
    'Restricted': 'Parkeerverbod', 'Sweeping now': 'Nu straatreiniging', 'Click for details & alerts': 'Klik voor details en meldingen',
    // the card's facts (label over value), its schedule heading and its share button; the bottom bar's day button
    'Sweeps': 'Reiniging', 'In': 'Over', 'When': 'Wanneer', 'Ends in': 'Eindigt over', 'Other sides': 'Andere kanten', 'Schedule': 'Tijden',
    'No sweeping until': 'Geen reiniging tot',
    'Share this block': 'Deel deze straat', 'Any day': 'Elke dag',
    // alerts panel
    'Your curbs': 'Jouw straten', 'No alerts on yet.': 'Nog geen meldingen aan.', 'Tap the curb where you parked, then': 'Tik op de kant waar je geparkeerd staat en dan op',
    '. You can have alerts on for up to 5 curbs.': '. Je kunt meldingen aanzetten voor 5 straatkanten.', 'Night before + 30 min before': 'De avond ervoor + 30 min ervoor',
    'Warm, funny, on your side': 'Warm, grappig, aan jouw kant', 'Not getting alerts? ▸': 'Krijg je geen meldingen? ▸',
    'Allow notifications for curb.guide in this browser\'s site settings.': 'Sta meldingen van curb.guide toe in de site-instellingen van deze browser.',
    'A Focus or Do Not Disturb mode holds alerts back.': 'Een focus- of niet-storenmodus houdt meldingen tegen.',
    'Send yourself a test above. It should arrive within a few seconds.': 'Stuur jezelf hierboven een test. Die hoort binnen een paar seconden te komen.',
    'Show on map': 'Toon op de kaart', 'Turn off': 'Uitzetten', 'Turn off all': 'Alles uitzetten', 'No sweep coming up here.': 'Hier komt niets aan.',
    'Loading the schedule…': 'Tijden laden…',
    // map
    '© OpenStreetMap contributors, © Protomaps': '© OpenStreetMap-bijdragers, © Protomaps',
    // toasts
    'Alert style saved': 'Soort meldingen bewaard', 'Back online. Refreshing.': 'Weer online. Even verversen.', 'Found you.': 'Gevonden.',
    'Link copied.': 'Link gekopieerd.', 'Link copied. Text it to a friend.': 'Link gekopieerd. Stuur hem naar iemand.',
    'Link copied. Text it to whoever asked.': 'Link gekopieerd. Stuur hem naar wie erom vroeg.',
    'Link copied. Send it to whoever needs the car.': 'Link gekopieerd. Stuur hem naar wie de auto nodig heeft.', 'Share where I parked': 'Deel waar ik sta',
    'Your car': 'Jouw auto', 'The car': 'De auto', 'now': 'nu',   // the car pill: "JOUW AUTO · Weg vóór di 9:00 · nu"
    'Bold red car': 'Rode auto', 'Pickup': 'Pick-up', 'Van': 'Busje', 'Taxi': 'Taxi', 'Convertible': 'Cabrio',
    'Sports car': 'Sportauto', 'Surf wagon': 'Stationwagen met surfplank',
    'Search failed. Try again.': 'Zoeken mislukt. Probeer het opnieuw.', 'No upcoming sweep on this side to alert on.': 'Aan deze kant komt niets om voor te waarschuwen.',
    'Could not send a test. Try again.': 'De test kon niet worden verstuurd. Probeer het opnieuw.', 'Could not send a test.': 'De test kon niet worden verstuurd.',
    'Allow notifications to get move-your-car alerts.': 'Sta meldingen toe om gewaarschuwd te worden.', 'Allow notifications to feel a test.': 'Sta meldingen toe om een test te krijgen.',
    'Notifications are blocked. Re-enable them in your browser settings, then retry.': 'Meldingen zijn geblokkeerd. Zet ze weer aan in je browserinstellingen en probeer het opnieuw.',
    'Notifications are blocked. Re-enable them to test.': 'Meldingen zijn geblokkeerd. Zet ze weer aan om te testen.',
    'This browser does not support push alerts. Use Calendar instead.': 'Deze browser kan geen meldingen krijgen. Gebruik de agenda.',
    'Test sent. Check your notifications. 🔔': 'Test verstuurd. Kijk bij je meldingen. 🔔', 'Sending a test. Check your lock screen. 🔔': 'Test onderweg. Kijk op je vergrendelscherm. 🔔',
    'Reminder downloaded. Open it to add to your calendar.': 'Herinnering gedownload. Open hem om hem in je agenda te zetten.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'De kleuren die je zoekt zijn verborgen. Zet ze weer aan in de legenda (linksonder).',
    'Couldn\'t load the curbs. Pan and try again.': 'De straten laadden niet. Verschuif de kaart en probeer het opnieuw.',
    'CURB isn\'t in your city yet.': 'CURB is nog niet in jouw stad.', 'Request it, and we\'ll look at building it': 'Vraag hem aan, dan kijken we of we hem kunnen maken',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Meldingen staan uit op dit apparaat. Tik op Meldingen bij een straat om ze weer aan te zetten.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Meldingen staan uit op dit apparaat. Tik op Meldingen om ze weer aan te zetten.',
    'Timer stopped.': 'Timer gestopt.', 'Pick the time your meter runs out.': 'Kies de tijd waarop je parkeertijd afloopt.',
    'Couldn\'t save the timer, try again.': 'De timer kon niet worden bewaard, probeer het opnieuw.', 'Couldn\'t stop the timer, try again.': 'De timer kon niet worden gestopt, probeer het opnieuw.',
    // a no parking rule (index.html isBanRow: the sheet's kicker, the facts' label, the hover card's head) and the generic words
    'No parking': 'Parkeerverbod', 'OK to park': 'Parkeren mag', 'Tonight': 'Vanavond', 'Right now': 'Nu',
    'No parking tonight': 'Vanavond parkeerverbod', 'No parking now': 'Nu parkeerverbod', 'OK tonight': 'Vanavond mag het',
    'Not in effect tonight': 'Vanavond niet van kracht', 'NO PARKING': 'PARKEERVERBOD',
    // a side free all day, never allowed, no stopping, paid (index.html KIND), and the holiday card
    'City holiday': 'Feestdag', 'No parking rule off': 'Geen parkeerverbod', 'No street sweeping': 'Geen reiniging',
    'I moved my car': 'Ik heb de auto verplaatst', 'Moved your car?': 'Auto verplaatst?', 'Saving…': 'Bewaren…', 'Undoing…': 'Ongedaan maken…',
    'Parking spot cleared. CURB will alert you where you park next.': 'Parkeerplek gewist. CURB waarschuwt je waar je de volgende keer parkeert.',
    'That sweep is over. Alerts stay on for the next one.': 'Dat is voorbij. Meldingen blijven aan voor de volgende keer.',
    'Alerts aren\'t on for this curb anymore.': 'Voor deze straatkant staan geen meldingen meer aan.',
    'Couldn\'t reach CURB. Try again.': 'CURB is niet bereikbaar. Probeer het opnieuw.',
    'Turn notifications on for CURB in Settings, then try again.': 'Zet meldingen voor CURB aan in Instellingen en probeer het opnieuw.',
    'Paid parking': 'Betaald parkeren', 'Paid': 'Betaald', 'PAID': 'BETAALD', 'Mon to Sat': 'ma t/m za', 'Mon to Fri': 'ma t/m vr', 'Daily': 'Elke dag',
    'Saturday': 'Zaterdag', 'Sunday': 'Zondag', 'Monday': 'Maandag', 'Tuesday': 'Dinsdag', 'Wednesday': 'Woensdag', 'Thursday': 'Donderdag', 'Friday': 'Vrijdag',
    'Free until': 'Gratis tot', 'Free all day': 'De hele dag gratis', 'Free parking': 'Gratis parkeren', 'Parking': 'Parkeren', 'Any time': 'Altijd', 'All day': 'Hele dag',
    'No parking, any time': 'Altijd parkeerverbod', 'No parking or stopping': 'Stopverbod', 'No parking or stopping, any time': 'Altijd stopverbod',
    'No stopping': 'Stopverbod', 'Never': 'Nooit', 'Free': 'Gratis', 'FREE': 'GRATIS', 'NO STOPPING': 'STOPVERBOD', '24 H': '24 UUR',
    // a permit holders' rule (flag 256: the city page's permit words): as Dutch signs say it, "vergunninghouders"
    'Permit holders only': 'Alleen vergunninghouders', 'Permit holders only, any time': 'Altijd alleen vergunninghouders', 'Permit only': 'Vergunning', 'permit holders only': 'alleen vergunninghouders', 'PERMIT HOLDERS': 'VERGUNNING',
    // the holidays (city.json, in English: scripts/cities/dutch-curbs.mjs holidaysNL / holidaysBE)
    'New Year\'s Day': 'Nieuwjaarsdag', 'Good Friday': 'Goede Vrijdag', 'Easter Sunday': 'Eerste paasdag', 'Easter Monday': 'Tweede paasdag', 'King\'s Day': 'Koningsdag',
    'Liberation Day': 'Bevrijdingsdag', 'Ascension Day': 'Hemelvaartsdag', 'Whit Sunday': 'Eerste pinksterdag', 'Whit Monday': 'Tweede pinksterdag',
    'Christmas Day': 'Eerste kerstdag', 'Boxing Day': 'Tweede kerstdag', 'Labour Day': 'Dag van de Arbeid', 'Belgian National Day': 'Nationale feestdag',
    'Assumption Day': 'Onze-Lieve-Vrouw-Hemelvaart', 'All Saints\' Day': 'Allerheiligen', 'Armistice Day': 'Wapenstilstand',
    'Flemish Community Day': 'Feest van de Vlaamse Gemeenschap',
    // Rotterdam's other days charged as a Sunday in 2026 (scripts/cities/rotterdam.mjs AS_SUNDAY), in its decree's words
    'Chinese New Year': 'Chinees Nieuwjaar', 'Eid al-Fitr': 'Ramadanfeest', 'Rotterdam Reconstruction Day': 'Wederopbouwdag Rotterdam',
    'Eid al-Adha': 'Offerfeest', 'Summer Carnival': 'Zomercarnaval', 'World Port Days': 'Wereldhavendagen', 'Rosh Hashanah': 'Joods Nieuwjaar',
    // a temporary parking ban on the street (lib/gent-bans.js, SF's tow line): its details
    'What': 'Wat', 'Hours': 'Uren', 'Days': 'Dagen', 'Side': 'Kant', 'Status': 'Status', 'Reference': 'Referentie',
    'accepted': 'aanvaard', 'granted': 'vergund', 'extended': 'verlengd', 'Open the data ↗': 'Open de data ↗', '. Details and source': '. Details en bron',
    'Temporary parking ban, worksite vehicles only': 'Tijdelijk parkeerverbod, uitgezonderd werfvoertuigen', 'Temporary parking ban, loading only': 'Tijdelijk parkeerverbod, alleen laden en lossen',
    'Temporary parking ban, no stopping or parking': 'Tijdelijk stilstaan- en parkeerverbod',
    'The posted sign wins. Check it before you leave the car.': 'Het bord op straat gaat voor. Kijk ernaar voor je de auto achterlaat.',
    // the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs) and their nav (site.js)
    'Open the map →': 'Open de kaart →', 'The rules': 'De regels', 'blocks on the map': 'straatdelen op de kaart', 'curb sides on the map': 'straatkanten op de kaart',
    'when the map\'s data was built': 'wanneer de data van de kaart is gemaakt', 'The rules, in plain words.': 'De regels, in gewone woorden.',
    'Is a blank street free?': 'Is een lege straat gratis?', 'Is parking free on holidays?': 'Is parkeren gratis op feestdagen?', 'What does a ticket cost?': 'Wat kost een boete?',
    'Can CURB remind me?': 'Kan CURB me waarschuwen?', 'Is CURB free?': 'Is CURB gratis?', 'Find your street.': 'Vind je straat.', 'Holidays': 'Feestdagen', 'Holiday': 'Feestdag',
    'Date': 'Datum', 'The receipts': 'De bronnen', 'Where the data comes from': 'Waar de data vandaan komt', 'The posted sign always wins': 'Het bord op straat gaat altijd voor',
    ': temporary signs and holidays override everything here.': ': tijdelijke borden en feestdagen gaan boven alles hier.',
    ': temporary signs override everything here.': ': tijdelijke borden gaan boven alles hier.', 'Open the source ↗': 'Open de bron ↗', 'Every city': 'Alle steden',
    'Maps © OpenStreetMap contributors, © Protomaps.': 'Kaarten © OpenStreetMap-bijdragers, © Protomaps.',
    'Yes. Free, with no account and no ads, and open source on': 'Ja. Gratis, zonder account en zonder reclame, en open source op',
    'At a paid curb, in the hours it posts: tap your curb on the map for them.': 'Aan een betaalde straatkant, in de tijden op het bord: tik op je straatkant op de kaart voor die tijden.',
    'Official publication': 'Officiële publicatie', 'City page': 'Pagina van de gemeente', 'About': 'Over', 'More': 'Meer', 'Map': 'Kaart', 'Every street': 'Elke straat',
    'Open': 'Open', 'Get the app': 'Download de app', 'Report a bug': 'Meld een fout', 'Source on GitHub': 'Broncode op GitHub', 'Press kit': 'Perskit', 'Explore': 'Ontdek',
    'Open the map': 'Open de kaart', 'iOS app': 'iOS-app', 'Changelog': 'Wat is er nieuw',
    // the parking timer
    'Parking timer': 'Parkeertimer', 'Start one ▸': 'Start er een ▸', 'Start a timer': 'Start een timer', 'Paid until': 'Betaald tot', 'Stop': 'Stop',
    'We\'ll ping you about 10 minutes before it ends': 'We waarschuwen je ongeveer 10 minuten voordat hij afloopt',
  };
  // Belgium (Gent): the words that differ there. Its residents' bays ("voorbehouden voor bewoners", flag 256 on Gent's rules),
  // its holidays' names (Paasmaandag, Pinkstermaandag, Kerstmis), "takelen" for towing, "retributie" for not paying.
  const EXACT_BE = {
    'Permit holders only': 'Alleen bewoners', 'Permit holders only, any time': 'Altijd alleen bewoners', 'Permit only': 'Bewoners', 'permit holders only': 'alleen bewoners', 'PERMIT HOLDERS': 'BEWONERS',
    // "betalend parkeren", "t.e.m.", "wagen", "stilstaan en parkeren verboden" as stad.gent and the Belgian signs write them
    'Paid parking': 'Betalend parkeren', 'Paid': 'Betalend', 'PAID': 'BETALEND', 'Mon to Sat': 'ma t.e.m. za', 'Mon to Fri': 'ma t.e.m. vr',
    'No stopping': 'Stilstaan verboden', 'NO STOPPING': 'STILSTAAN VERBODEN', 'No parking or stopping': 'Stilstaan en parkeren verboden',
    'No parking or stopping, any time': 'Altijd stilstaan en parkeren verboden', 'Your car': 'Jouw wagen', 'The car': 'De wagen',
    'The posted sign wins. Check it before you leave the car.': 'Het bord op straat gaat voor. Kijk ernaar voor je de wagen achterlaat.',
    'Share where I parked': 'Deel waar mijn wagen staat',
    'Easter Monday': 'Paasmaandag', 'Whit Monday': 'Pinkstermaandag', 'Christmas Day': 'Kerstmis', 'Ascension Day': 'O.L.H. Hemelvaart',
    'Assumption Day': 'O.L.V. Hemelvaart',
    'Meters': 'Parkeerautomaten', 'Find your spot': 'Vind je plaats',
  };
  // attributes (placeholder, aria-label, title, data-tip)
  const ATTR = {
    'Map': 'Kaart', 'Zoom in': 'Inzoomen', 'Zoom out': 'Uitzoomen',
    'About CURB: what the colors mean': 'Over CURB: wat de kleuren betekenen', 'Search a street…': 'Zoek een straat…',
    'Use my location': 'Gebruik mijn locatie', 'Search suggestions': 'Suggesties', 'Sweep alerts, info and other pages': 'Meldingen, info en andere pagina\'s',
    'Alerts, guide & about': 'Meldingen, uitleg en info', 'Info and pages': 'Info en pagina\'s', 'More actions': 'Meer acties',
    'Filter by sweep day': 'Filter op dag', 'Show only today\'s sweeping': 'Alleen vandaag',
    'Map layers': 'Kaartlagen', 'Map layers & permit areas': 'Kaartlagen', 'Map layers and legend': 'Lagen en legenda', 'Close': 'Sluiten',
    'Map legend': 'Legenda', 'Tap to show / hide': 'Tik om te tonen of te verbergen', 'Welcome to CURB': 'Welkom bij CURB',
    'Parking details for this block': 'Parkeren in deze straat',
    'Expand details': 'Meer details', 'Share this block': 'Deel deze straat', 'Center map on this block': 'Centreer de kaart op deze straat',
    'Center on this block': 'Centreer op deze straat', 'Alert intensity': 'Hoeveel meldingen', 'Alert voice': 'Toon van de meldingen',
    'A JavaScript library for interactive maps': 'Een JavaScript-bibliotheek voor interactieve kaarten',
    'Metered curb: pay at the meter; it shows the hours & rates': 'Parkeerautomaat: betaal bij de automaat, die toont de tijden en tarieven',
    'Show my car': 'Toon mijn auto', 'Show the curbs swept on one day': 'Toon de straten van één dag',
  };
  // [english, dutch] sentences found inside longer text; the page adds the city's words (startI18n)
  const PHRASES = [
    [' Tap where you parked for the rules.', ' Tik waar je geparkeerd staat voor de regels.'],
    [' Built on the City\'s open data.', ' Gemaakt met de open data van de gemeente.'],
    ['Leave your car where it is.', 'Je auto kan blijven staan.'],
    ['No data for these streets. Blank doesn\'t mean free: the posted sign wins.', 'Geen data voor deze straten. Leeg betekent niet gratis: het bord op straat gaat voor.'],
    ['No curb on the map within 80 m. Blank doesn\'t mean free: the posted sign wins.', 'Geen straatkant op de kaart binnen 80 m. Leeg betekent niet gratis: het bord op straat gaat voor.'],
  ];

  const DOWS = 'Sun|Mon|Tue|Wed|Thu|Fri|Sat', MONS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';
  const MONTHS_RE = 'January|February|March|April|May|June|July|August|September|October|November|December';
  const SHORT = { Jan: 'jan', Feb: 'feb', Aug: 'aug', Sept: 'sep', Oct: 'okt', Nov: 'nov', Dec: 'dec' };
  const COMPASS = 'Northeast|Northwest|Southeast|Southwest|North|South|East|West';
  const WHEN = { tonight: 'vanavond', now: 'nu', today: 'vandaag', tomorrow: 'morgen', 'tomorrow night': 'morgenavond' };
  // Money in euros, the sign first as the page's English writes it ("€75.70", "€2.50 an hour"): Dutch keeps the sign first, then a
  // space and a decimal comma ("€ 75,70", "€ 2,50 per uur"); thousands with a dot.
  const MONEY = [/€(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?(?: (?:an|a|per) (hour|day)|\/(hr|hour|h|day))?(?!\d)/g,
    (_, n, dec, per, slash) => { const unit = per || slash;
      return '€' + NB + n.replace(/,/g, '.') + (dec ? ',' + dec : '') + (!unit ? '' : unit === 'day' ? ' per dag' : ' per uur'); }];
  const RULES = [
    // the toast of turning alerts on (index.html armedToast), its hour still "9 PM": "Sweep alert set for Mosplein, next sweep Wed
    // 12/16. Heads-up the night before, plus ~30 min before the truck." (", next sweep …" while the side's window is on)
    [/, next sweep (?=\S)/, ', volgende keer: '],
    [/\. Heads-up the night before, plus ~30 min before the truck\.$/, '. Een melding de avond ervoor en ~30 min van tevoren.'],
    [/\. We'll ping you ~30 min before\.$/, '. We waarschuwen je ~30 min van tevoren.'],
    [new RegExp(`\\. We'll ping you (shortly|~9 PM the night before|~9 PM that night|~9 PM tonight|~9 PM tomorrow night|~9 PM (${DOWS}) night (\\d{1,2})/(\\d{1,2})) to move it\\.$`),
      (_, w, d, m, n) => '. We waarschuwen je ' + (d ? `${DOW[d]} ${n}/${m} rond 21:00` : { shortly: 'zo', '~9 PM the night before': 'de avond ervoor rond 21:00',
        '~9 PM that night': 'die avond rond 21:00', '~9 PM tonight': 'vanavond rond 21:00', '~9 PM tomorrow night': 'morgenavond rond 21:00' }[w])
        + ` om je ${BE ? 'wagen' : 'auto'} te verplaatsen.`],
    // the paid card (index.html paidCard): "€2.20 to €4.60 an hour · 5 hours max", "Mon to Sat, 9AM to 7PM · Sunday, 12PM to 12AM"
    [/^€(\d+)(?:\.(\d{2}))? to €(\d+)(?:\.(\d{2}))? an hour\b/, (_, a, b, c, d) => `€${NB}${a}${b ? ',' + b : ''} tot €${NB}${c}${d ? ',' + d : ''} per uur`],
    [/ · (\d+) hours? max$/, ' · max. $1 uur'], [/ · (\d+) min max$/, ' · max. $1 min'],
    // its next terms that day (city-page.mjs paidDay): "From 6PM" → "Vanaf 18:00"
    [/^From (?=\d{1,2}(?::\d{2})?[AP]M$)/, 'Vanaf '],
    [/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat)(?=, )/g, (_, a, b) => DOW[a] + (BE ? ' t.e.m. ' : ' t/m ') + DOW[b]],
    [/(^|· )(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)(?=, )/g, (_, pre, d) => pre + (pre ? DAY_LONG[d] : cap(DAY_LONG[d]))],
    [/(^|· )Daily(?=, )/g, (_, pre) => pre + (pre ? 'elke dag' : 'Elke dag')],
    // ---- the readable pages (scripts/cities/city-pages.mjs aboutPage, city-hoods.mjs) ----
    [/^Parking rules in (.+)$/, 'Parkeerregels in $1'], [/^How it works in (.+)$/, 'Zo werkt het in $1'],
    [/^Do you pay to park in (.+) today\?$/, 'Betaal je vandaag voor parkeren in $1?'], [/^How does parking work in (.+)\?$/, 'Hoe werkt parkeren in $1?'],
    [/^No\. The map draws only the curbs in (.+?)\. A street it leaves blank is one the data leaves out\. Read its signs: the posted sign always wins\.$/,
      (_, x) => `Nee. De kaart tekent alleen de straatkanten uit ${owned(x)}. Een straat die ze leeg laat, ontbreekt in de data. Lees de borden: het bord op straat gaat altijd voor.`],
    [/^Yes\. Tap your curb on the map, then turn on alerts\. (.+) On iPhone, add the map to your Home Screen first\.$/, 'Ja. Tik op je straatkant op de kaart en zet meldingen aan. $1 Op een iPhone zet je de kaart eerst op je beginscherm.'],
    [/^\. CURB started in San Francisco; the (.+?) map is built on (.+)\.$/, (_, c, x) => `. CURB begon in San Francisco; de kaart van ${c} is gemaakt met ${owned(x)}.`],
    [/^The (City|Council|County)'s holidays([ \u00a0]↓|\.)$/, (_, o, e) => `De feestdagen van ${BE ? 'de stad' : 'de gemeente'}${e}`],
    [/^The (City|Council|County)'s page([ \u00a0]↗)?$/, (_, o, e) => `De pagina van ${BE ? 'de stad' : 'de gemeente'}${e || ''}`],
    [/^The (City|Council|County)'s own page on it:$/, () => `De eigen pagina van ${BE ? 'de stad' : 'de gemeente'}:`],
    [/^From the (City|Council|County)'s list:$/, () => `Uit de lijst van ${BE ? 'de stad' : 'de gemeente'}:`],
    [/^(\d+) neighborhoods$/, (_, n) => n + ' ' + hoods()],
    [/^All (\d+) neighborhoods, A to Z$/, (_, n) => `Alle ${n} ${hoods()}, van A tot Z`],
    [/^And ([\d,]+) blocks? outside these neighborhoods:$/, (_, n) => `En ${n.replace(/,/g, '.')} ${n === '1' ? 'straatdeel' : 'straatdelen'} buiten deze ${hoods()}:`],
    [/^Each block on the map, by neighborhood, with its cross streets and each side's rule and hours:$/, () => `Elk straatdeel op de kaart, per ${hood()}, met de zijstraten en de regel en tijden van elke kant:`],
    [/^Each block on the map, with its cross streets and each side's rule and hours:$/, 'Elk straatdeel op de kaart, met de zijstraten en de regel en tijden van elke kant:'],
    [/^(.+) parking rules by neighborhood$/, (_, c) => `Parkeerregels in ${c} per ${hood()}`], [/^(.+) parking rules: streets (.+) to (.+)$/, 'Parkeerregels in $1: straten $2 tot $3'], [/^(.+) parking rules$/, 'Parkeerregels in $1'], [/^(.+) parking rules street by street$/, 'Parkeerregels in $1, straat voor straat'],
    [/^([\d,]+) blocks?$/, (_, n) => count(n, 'straatdeel', 'straatdelen')], [/^(\d{1,3}(?:,\d{3})+)$/, (_, n) => n.replace(/,/g, '.')],
    [/^Open the (.+) map →$/, 'Open de kaart van $1 →'],
    [/^License: (.+?)(?: · fetched (\w{3}) (\d{1,2}), (\d{4}))?$/, (_, l, m, d, y) => `Licentie: ${({ 'Official publication': 'Officiële publicatie', 'City page': 'pagina van de gemeente' })[l] || l}${m ? ` · opgehaald op ${d} ${MON[m]} ${y}` : ''}`],
    [/^(\w{3}) (\d{1,2}), (\d{4})$/, (_, m, d, y) => (MON[m] ? `${d} ${MON[m]} ${y}` : `${m} ${d}, ${y}`)],
    [/^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (\d{4})$/,
      (_, w, m, d, y) => `${DAY_LONG[w]} ${d} ${MONTH[m]} ${y}`],
    [/^Data: (.+?) open data$/, 'Data: open data van $1'],
    // the street pages: "Centrum parking rules", "699 blocks on 235 streets in Centrum are on the map. …", "699 blocks · 235 streets"
    [/^([\d,]+) blocks? on ([\d,]+) streets?(?: \(streets (.+?) to (.+?)\))? in (.+?) are on the map\. Every one is below, street by street: the cross streets, then each side's rule and hours\.(.*)$/,
      (_, b, n, a, z, h, rest) => `${count(b, 'straatdeel', 'straatdelen')} in ${count(n, 'straat', 'straten')}${a ? ` (straten ${a} tot ${z})` : ''} in ${h} staan op de kaart. Ze staan hieronder allemaal, straat voor straat: de zijstraten, dan de regel en tijden van elke kant.${ticketWords(rest)}`],
    [/^([\d,]+) blocks in (.+?) are on the map\. Pick a neighborhood for every street in it, block by block, with each side's rule and hours\.(.*)$/,
      (_, b, c, rest) => `${b.replace(/,/g, '.')} straatdelen in ${c} staan op de kaart. Kies een ${hood()} voor alle straten erin, straat voor straat, met de regel en tijden van elke kant.${ticketWords(rest)}`],
    [/^([\d,]+) blocks? · ([\d,]+) streets?$/, (_, b, n) => `${count(b, 'straatdeel', 'straatdelen')} · ${count(n, 'straat', 'straten')}`],
    [/^Schedules from (.+), as CURB's map has them \(built (\w{3}) (\d{1,2}), (\d{4})\)\.$/, (_, x, m, d, y) => `De regels uit ${owned(x)}, zoals de kaart van CURB ze heeft (gemaakt op ${d} ${MON[m] || m} ${y}).`],
    [/^The rule in (.+)\.$/, 'De regel in $1.'], [/^Open (.+) on the map →$/, 'Open $1 op de kaart →'], [/^Streets (.+) to (.+)$/, 'Straten $1 tot $2'],
    [/^Nos\. (\d+) to (\d+)$/, (_, a, b) => `Nrs. ${a}${BE ? ' t.e.m. ' : ' t/m '}${b}`], [/^No\. (\d+)$/, 'Nr. $1'],
    [new RegExp(`^(${COMPASS}) side:$`), (_, x) => cap(SIDE[x]) + 'kant:'], [/^(Odd|Even) side:$/, (_, x) => (x === 'Odd' ? 'Oneven' : 'Even') + ' kant:'],
    // the footer (site.js): its line under the logo, and the fine print
    [/^Know where to park in (.+?), block by block, from public open data\. CURB started in San Francisco\.$/,
      'Weet waar je kunt parkeren in $1, straat voor straat, met open data van de overheid. CURB begon in San Francisco.'],
    [/^Know where to park in (.+)$/, 'Weet waar je kunt parkeren in $1'],
    [/^The posted street sign is always the source of truth: temporary signs & holidays override everything here\. Free & open source \(MIT\), no accounts, no ads, no cookies\. Built on public data from (.+)\.$/,
      'Het bord op straat is altijd de maatstaf: tijdelijke borden en feestdagen gaan voor alles hier. Gratis en open source (MIT), geen accounts, geen advertenties, geen cookies. Gemaakt met openbare data van $1.'],
    // a city of paid curbs: today's answer, and what its holidays do (city-pages.mjs kindsHolidays: by its rules' flags)
    [/^At a paid curb, in the hours it posts: tap your curb on the map for them\.(.*)$/, (_, rest) => 'Aan een betaalde straatkant, in de tijden op het bord: tik op je straatkant op de kaart voor die tijden.' + holWords(rest)],
    [/^The (City|Council|County) names no holidays, so CURB's colors and alerts keep the rules on holidays too\. The posted sign has the final word\.$/,
      () => `${BE ? 'De stad' : 'De gemeente'} kent geen feestdagen voor parkeren, dus de kleuren en meldingen van CURB houden de regels ook op feestdagen aan. Het bord op straat heeft het laatste woord.`],
    [/^Every rule here runs on holidays too, so a holiday changes nothing on the map\.$/, 'Elke regel hier geldt ook op feestdagen, dus een feestdag verandert niets op de kaart.'],
    // the page's line for today (its script): "Today, Tuesday, December 15, is not a holiday: paid curbs charge in their posted hours. …"
    [/^Today, (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), is not a holiday: paid curbs charge in their posted hours\. Tap your curb on the map for its hours\.$/,
      (_, w, m, d) => `Vandaag, ${DAY_LONG[w]} ${d} ${MONTH[m]}, is geen feestdag: betaald parkeren geldt in de tijden op het bord. Tik op je straatkant op de kaart voor die tijden.`],
    [/^Today is (.+?): (.+)$/, (_, h, x) => `Vandaag is het ${(BE && EXACT_BE[h]) || EXACT[h] || h}: ${x.replace('most paid curbs are free.', 'op de meeste plekken is betaald parkeren gratis.').replace('paid curbs are free.', 'betaald parkeren is gratis.')
      .replace('paid curbs charge as usual.', 'betaald parkeren geldt zoals altijd.').replace('paid curbs charge as on a Sunday.', 'betaald parkeren geldt zoals op zondag.')
      .replace('No parking hours are off too.', 'Ook parkeerverboden vervallen.')
      .replace('No parking hours still apply.', 'Parkeerverboden blijven gelden.').replace('Some no parking hours still apply.', 'Sommige parkeerverboden blijven gelden.')}`],
    MONEY,
    [/^Temporary no parking · /, 'Tijdelijk parkeerverbod · '],
    // a paid side's badge on a 24 h clock (index.html paidBadge): "8 TO 24" → "8–24 UUR"
    [/^(\d{1,2}(?::\d{2})?) TO (\d{1,2}(?::\d{2})?)$/, (_, a, b) => a + DASH + b + ' UUR'],
    // a paid side's days (index.html paidHours): "Tue to Sat" → "di t/m za"
    [/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/, (_, a, b) => DOW[a] + (BE ? ' t.e.m. ' : ' t/m ') + DOW[b]],
    // the "I moved my car" banner (index.html movedBanner)
    [/^Got it\. No more alerts for (.+?) \((.+?)\) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, sd, nx) => `Genoteerd. Geen meldingen meer voor ${b} (${nl(sd)}) deze keer.${nx ? ' Volgende keer: ' + nl(nx) + '.' : ''}`],
    [/^Got it\. No more alerts for (.+?) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, nx) => `Genoteerd. Geen meldingen meer voor ${b} deze keer.${nx ? ' Volgende keer: ' + nl(nx) + '.' : ''}`],
    [/^You're\sset\.(?: Next sweep: (.+)\.)?$/, (_, nx) => `Klaar.${nx ? ' Volgende keer: ' + nl(nx) + '.' : ''}`],
    [/^Undone\. Alerts stay on for (.+?) \((.+?)\)\.$/, (_, b, sd) => `Ongedaan gemaakt. Meldingen blijven aan voor ${b} (${nl(sd.replace(/\u00a0/g, ' '))}).`],
    [/^Undone\. Alerts stay on for (.+?)\.$/, 'Ongedaan gemaakt. Meldingen blijven aan voor $1.'],
    // ---- the page's sentences with the city's name in them (scripts/cities/city-page.mjs); first, before their hours turn ----
    [/\b(?:Sweep alerts|Alerts) and calendar reminders run on (.+?) time: (an overnight sweep|a night your side closes) gets one alert around 9 PM the evening before\./,
      (_, c) => `Meldingen en agenda-herinneringen volgen de tijd van ${c}: een nachtelijk verbod krijgt één melding, rond 21:00 de avond ervoor.`],
    [/^You're on (.+?)'s map([.,])/, 'Je bent op de kaart van $1$2'],
    [/^Free & open source\. Built on (.+?) open data\. The posted sign is always the final word\.$/,
      'Gratis en open source. Gemaakt met de open data van $1. Het bord op straat heeft altijd het laatste woord.'],
    [/^Free & open source\. (?!Built on)/, 'Gratis en open source. '],   // then its credit, in the city's words (startI18n)
    [/^(.+?)\. The posted sign is always the final word\.$/, '$1. Het bord op straat heeft altijd het laatste woord.'],
    [/^(.+?)'s open data$/, 'de open data van $1'], [/^(?!Data: )(.+?) open data$/, 'Open data van $1'],
    [/^(.+?)'s rules & data sources$/, 'De regels van $1 en de bronnen'],
    [/^Street cleaning by (.+) neighborhood$/, (_, c) => `De kaart van ${c}, per ${hood()}`], [/^Parking rules by (.+) neighborhood$/, (_, c) => `Parkeerregels per ${hood()} in ${c}`],
    [/^(.+) neighborhoods$/, (_, c) => `${cap(hoods())} van ${c}`],
    [/^(.+), street by street →$/, '$1, straat voor straat →'],
    [/^How (?:parking|street (?:cleaning|sweeping)) works in (.+)$/, 'Zo werkt parkeren in $1'],
    [/^(.+?) parking rules map: (.+?) by block \(a CURB preview\)$/, 'Parkeerkaart van $1: de regels per straat (een preview van CURB)'],
    // a public city's heading: "Amsterdam parking rules map: <its tagline, Dutch by now> on every block, with alerts"
    [/^(.+?) parking rules map: (.+) on every block, with alerts$/, 'Parkeerkaart van $1: $2, met meldingen'],
    [/^(.+) parking map$/, 'Parkeerkaart van $1'],
    [/^No (?:street-sweeping schedule|parking rules rule) here\. This (preview|map) covers (.+)\.$/,
      (_, w, c) => `Hier zijn geen gegevens. ${w === 'map' ? 'Deze kaart' : 'Deze preview'} gaat over ${c}.`],
    [/^You're outside (.+?), and this (preview|map) only covers (.+?)\.(?: Search a street or tap a curb\.)?$/,
      (_, a, w, c) => `Je bent buiten ${a}, en ${w === 'map' ? 'deze kaart' : 'deze preview'} gaat alleen over ${c}. Zoek een straat of tik op een straatkant.`],
    // ---- a no parking or permit rule and its hours (index.html isBanRow, relPhrase); before the general rules ----
    [/^around (.+)$/, (_, t) => 'rond ' + en24(t)],
    [/^No parking now · until (.+)$/, (_, t) => 'Nu parkeerverbod · ' + tot(t)],
    [/^Permit holders only now · until (.+)$/, (_, t) => (BE ? 'Nu alleen bewoners · ' : 'Nu alleen vergunninghouders · ') + tot(t)],
    [/^Sweeping now · until (.+)$/, (_, t) => 'Nu straatreiniging · ' + tot(t)],
    [/^No parking ((?:midnight|\d{1,2}(?::\d{2})?(?: ?[AP]M)?) to [^·]+)$/, 'Parkeerverbod $1'],
    [/^No parking until (.+)$/, (_, t) => 'Parkeerverbod ' + tot(t)],
    [/^Permit holders only until (.+)$/, (_, t) => (BE ? 'Alleen bewoners ' : 'Alleen vergunninghouders ') + tot(t)],
    // the sheet's head while a rule is on: "Until 9PM" → "Tot 21:00"
    [/^Until (\d.*|midnight|noon)$/, (_, t) => cap(tot(t))],
    // the car pill and its label: "Move by Tue 7AM", "Your car: move by Tue 7AM, in 3 days. Open its side"
    [/^Move by /, 'Weg vóór '], [/^(Your|The) car: /, (_, w) => (w === 'Your' ? 'Jouw ' : 'De ') + (BE ? 'wagen' : 'auto') + ': '],
    [/\bmove by /, 'weg vóór '], [/\. Open its side$/, '. Open die kant'],
    // while the side's window is on: "Your car: no parking now. Open its side", "… sweeping now. …"
    [/\bsweeping now\b/, 'nu straatreiniging'], [/\bno parking now\b/, 'nu parkeerverbod'],
    [/\bpermit holders only now\b/, () => (BE ? 'nu alleen bewoners' : 'nu alleen vergunninghouders')],
    // sides: "North side · every week", "Odd side"
    [/^(Odd|Even|Left|Right) side\b/, (_, s) => ({ Odd: 'Oneven kant', Even: 'Even kant', Left: 'Linkerkant', Right: 'Rechterkant' })[s]],
    [new RegExp(`^(${COMPASS}) side\\b`), (_, s) => cap(SIDE[s]) + 'kant'],
    [/ · no parking (.+), (tonight|now|today|tomorrow|tomorrow night)$/, (_, h, w) => ` · parkeerverbod ${h}, ${WHEN[w]}`],
    [/ · both sides$/, ' · beide kanten'], [/ · where you are$/, ' · waar je staat'], [/ · across the street$/, ' · aan de overkant'],
    [new RegExp(`^No parking (?=(?:${DOWS}) )`), 'Parkeerverbod '],
    // the schedule line and the hover card: "7AM to 9PM · no parking · in 3 days", "Odd side · permit holders only MON 7AM to 9PM"
    [/\bno parking every night\b/g, 'elke nacht parkeerverbod'], [/\bno parking every day\b/g, 'elke dag parkeerverbod'],
    [/\bpermit holders only\b/g, () => (BE ? 'alleen bewoners' : 'alleen vergunninghouders')],
    [/\bno parking\b/g, 'parkeerverbod'],
    // the hours last, once the sentences around them are Dutch: "midnight to 7 AM" → "0:00–7:00"
    [/\bmidnight to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, h, m, ap) => '0:00' + DASH + end(h, m, ap)],
    // sign badges, uppercase: "8 TO 9AM", "12:30 TO 1:30PM", across noon "8AM TO 12PM", "7AM TO 9PM"
    [/\b(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => win(a, b, ap, c, d, ap2)],
    [/\b(SUN|MON|TUE|WED|THU|FRI|SAT)\b/g, (_, d) => DOW_UP[d]],
    // windows: "7AM to 8AM", night "12 to 2 AM", the card's "5 to 6PM" (one AM or PM for both hours)
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM) to (\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => win(a, b, ap, c, d, ap2)],
    [/\b(\d{1,2})(?::(\d{2}))? to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, a, b, ap) => hr(a, b, ap)],
    [/\bnoon\b/g, '12:00'], [/\bmidnight\b/g, '24:00'],
    // off season (no city here has one), a month alone
    [new RegExp(`\\bnext (?=(?:${DOWS})\\b)`, 'g'), 'volgende: '],
    [new RegExp(`^(${MONTHS_RE})$`), (_, m) => MONTH[m]],
    [new RegExp(`^(${Object.keys(SHORT).join('|')})$`), (_, m) => SHORT[m]],
    // dates: "Sun Oct 18", "Tue 10/20" (month/day → day/month), "Mon night 10/5"
    [new RegExp(`\\b(${DOWS}) (${MONS}) (\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + ' ' + MON[m]],
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + '-nacht ' + n + '/' + m],
    [new RegExp(`\\b(${DOWS}) (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + '/' + m],
    [new RegExp(`\\b(${DOWS}) night\\b`, 'g'), (_, d) => DOW[d] + '-nacht'],
    [new RegExp(`\\b(${DOWS})\\b`, 'g'), (_, d) => DOW[d]],
    [/\bToday\b/g, 'Vandaag'],
    // a range of dates: "wo 16 dec to vr 18 dec" → "wo 16 dec t/m vr 18 dec"
    [/(\d{1,2} (?:jan|feb|mrt|apr|mei|jun|jul|aug|sep|okt|nov|dec)) to (?=\w{2} \d)/g, (_, d) => d + (BE ? ' t.e.m. ' : ' t/m ')],
    // countdowns and frequency
    [/\bin <1 hr\b/g, 'binnen het uur'], [/\bin (\d+) hr\b/g, 'over $1 uur'], [/\bin (\d+) days\b/g, 'over $1 dagen'], [/\bin (\d+) min\b/g, 'over $1 min'],
    [/\btomorrow night\b/g, 'morgenavond'], [/\btonight\b/g, 'vanavond'], [/\btomorrow\b/g, 'morgen'], [/\btoday\b/g, 'vandaag'],
    [/ · now$/, ' · nu'],   // the schedule row while its window is on: "9:00–19:00 · parkeerverbod · nu"
    [/ · sweeps (?=\S)/, ' · straatreiniging '],   // the hover card's "Noordkant · sweeps DI 9:00–11:00"
    // the same countdowns alone, as the card's fact values under "In" and "Ends in": "6 days", "21 hr", "2 hr 5 min"
    [/^<1 hr$/, 'binnen het uur'], [/^(\d+) hr\b/, '$1 uur'], [/^(\d+) days$/, '$1 dagen'],
    // the bottom bar's line: "Wed Nov 11 · 7° · Tap a curb for its rules"
    [/ · Tap a curb for its rules$/, ' · Tik op een straatkant voor de regels'],
    [/\bevery week\b/g, 'elke week'], [/\bevery night\b/g, 'elke nacht'], [/\bevery day\b/g, 'elke dag'], [/ & /g, ' en '],
    // sides: "Switch to the North side side", "East · every week"
    [/^Switch to the (.+?) side$/, (_, s) => { const b = s.replace(/ side$/, '');
      return b === 'other' ? 'Naar de andere kant' : 'Naar de ' + (SIDE[b] ? SIDE[b] + 'kant' : ({ Odd: 'oneven kant', Even: 'even kant' })[b] || b.toLowerCase()); }],
    [new RegExp(`^(${COMPASS})( ·|$)`), (_, s, rest) => cap(SIDE[s]) + rest],
    // house numbers and cross streets: "500 to 555", "· Leidsestraat to Spiegelstraat" → "· tussen Leidsestraat en Spiegelstraat"
    [/^(\d+) to (\d+)(?= |$)/, '$1 tot $2'], [/^· (.+) to (.+)$/, '· tussen $1 en $2'],
    // the alerts panel
    [/^(\d+) of (\d+)$/, '$1 van $2'], [/^Next sweep /, 'Volgende keer: '], [/^Where you parked: /, 'Jouw auto: '], [/^Pings you /, 'Waarschuwt je '],
    [/ and (?=\d|ma|di|wo|do|vr|za|zo|morgen)/g, ' en '],
    [/^In ([^.]+)\. Its next sweep shows on that map\.$/, 'In $1. Wat er daar geldt, staat op die kaart.'], [/^Open the (.+) map$/, 'Open de kaart van $1'],
    [/^You're outside (.+?), in (.+)\.$/, 'Je bent buiten $1, in $2.'],
    // the welcome card's cities and the menu's
    [/^(\d+) cities, or ask for yours$/, '$1 steden, of vraag de jouwe aan'], [/^(\d+) cities$/, '$1 steden'],
    [/^\+(\d+) more, see all →$/, '+$1 meer, bekijk alle →'], [/^see all →$/, 'bekijk alle →'],
    // toasts with values
    [/^Sweep alert set for /, 'Melding aangezet voor '], [/^Alerts off for /, 'Meldingen uit voor '], [/^Could not enable alerts: /, 'Meldingen konden niet aan: '],
    [/^No (?:swept )?street matched "(.+)"\.$/, 'Geen straat gevonden voor "$1".'],
    // a temporary parking ban (lib/gent-bans.js): "Temporary no parking · now until Fri Dec 18 · 7 AM to 5 PM · north side"
    [/ · now until /, ' · nu tot '], [/ · all day\b/, ' · hele dag'],
    [new RegExp(`· (${COMPASS.toLowerCase()})[ \u00a0]side$`), (_, s) => '· ' + SIDE[cap(s)] + 'kant'],
    [/^\+(\d+) more on this block$/, '+$1 meer in deze straat'],
    [/^Source: Stad Gent, temporary parking bans \(Modellicentie Gratis Hergebruik\)(?:, updated (\w{3}) (\d{1,2}))?\.$/,
      (_, m, d) => `Bron: Stad Gent, gegunde parkeerverboden (Modellicentie Gratis Hergebruik)${m ? `, bijgewerkt op ${d} ${MON[m]}` : ''}.`],
    // the parking timer: "Ends 15:40", "in 1 hr 20 min", "Until 15:40", "Timer set: …"
    [/^Ends (.+)$/, (_, t) => 'Loopt af om ' + en24(t)], [/^Timer set: /, 'Timer gezet: '], [/^Timer extended: /, 'Timer verlengd: '], [/^Timer moved here: /, 'Timer hierheen verplaatst: '],
    [/^(\d+) hr (\d+) min$/, '$1 uur $2 min'],
  ];
  RULES.push(
    [/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}(?:(?:, | and | en )\d{1,2}(?!\d))*)/g, (_, m, ds) => `${ds.replace(/ and /g, ' en ')} ${MON[m]}`],
    [/(\d{1,2} (?:jan|feb|mrt|apr|mei|jun|jul|aug|sep|okt|nov|dec)), (\d{4})\b/g, '$1 $2'], [/\b(\d{4}) and (?=\d)/g, '$1 en '],
    [/\ball day on /g, 'hele dag op '], [/\ball day\b/g, 'hele dag'], [/, also on holidays\b/g, ', ook op feestdagen'],
    [/\b(ma|di|wo|do|vr|za|zo) to (ma|di|wo|do|vr|za|zo)\b/g, (_, a, b) => a + (BE ? ' t.e.m. ' : ' t/m ') + b],
    [/^Paid (?=\S)/, () => (BE ? 'Betalend ' : 'Betaald ')],
    [/^At ([A-Z'].*)$/, 'Bij $1'], [/^([A-Z0-9'][^·;:€]*?) to ([A-Z0-9'][^·;:€]*)$/, 'tussen $1 en $2'],
  );
  // last, on every text, fixed ones too: a window never breaks across lines ("9:00–19:00") and an amount stays whole ("€ 2,50")
  const TYPESET = [[/(\d) (uur)\b/g, '$1\u00a0$2'], [/€ (\d)/g, '€\u00a0$1']];   // (no-break spaces: they were plain ones, a no-op)

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  let BE = false;   // a Flemish page (Gent): startI18n's `be`
  // the word for a city's neighborhoods: its own (startI18n's `hood`: Den Haag's "wijk"), Belgium's "wijk", else "stadsdeel"
  let OWN_HOOD = '';
  const hood = () => OWN_HOOD || (BE ? 'wijk' : 'stadsdeel'), hoods = () => ({ wijk: 'wijken', stadsdeel: 'stadsdelen', buurt: 'buurten' })[hood()] || hood() + 'en';
  const HOODS = { Neighborhoods: () => cap(hoods()), 'Street cleaning by neighborhood': () => 'Per ' + hood(), 'Every neighborhood': () => 'Alle ' + hoods() };
  // a fact's label (the card's .fl) is short: "No parking" there is "Verbod"
  const FACT = { 'No parking': 'Verbod' };
  function nl(text, fact) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    let s;
    const key = core.replace(/\u00a0/g, ' ');   // the page keeps a last word on its line with a no-break space ("leave the&nbsp;car.")
    if (fact && has(FACT, core)) s = FACT[core];
    else if (has(HOODS, key)) s = HOODS[key]();
    else if (BE && has(EXACT_BE, key)) s = EXACT_BE[key];
    else if (has(EXACT, key)) s = EXACT[key];
    else {
      s = core;
      for (const [en, t] of PHRASES) if (s.includes(en)) s = s.split(en).join(t);
      for (const [re, rep] of RULES) s = s.replace(re, rep);
    }
    for (const [re, rep] of TYPESET) s = s.replace(re, rep);
    return lead + s + tail;
  }
  const skip = (el) => !el || el.closest('script,style,noscript,.leaflet-tile-pane,[data-no-i18n]');
  const done = new WeakMap();   // node → the Dutch it was given, so a re-render of the same text is translated again
  function translateText(n) {
    if (skip(n.parentElement)) return;
    if (done.get(n) === n.data) return;
    const t = nl(n.data, !!(n.parentElement && n.parentElement.classList.contains('fl')));
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      if (v && has(HOODS, v.trim())) el.setAttribute(a, HOODS[v.trim()]());
      else if (v && has(ATTR, v.trim())) el.setAttribute(a, ATTR[v.trim()]);
      // labels built with a value ("Switch to the North side side", "Amsterdam parking map") go through the rules
      else if (v && /\b(side|block|curb|parked|car|map|Pickup|Van|Taxi|Convertible|wagon)\b/.test(v)) { const t = nl(v); if (t !== v) el.setAttribute(a, t); }
    }
  }
  function translateTree(rootEl) {
    if (rootEl.nodeType === 3) { translateText(rootEl); return; }
    if (rootEl.nodeType !== 1) return;
    translateAttrs(rootEl);
    const w = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) translateText(n); else translateAttrs(n); }
  }

  // A copy of the page in this language at its own address (/<id>/<lang>, <html data-lang-fixed>: scripts/cities/city-page-lang.mjs)
  // always shows it, whatever the device remembers or the browser speaks; its language item remembers English and opens the English
  // page (the hreflang en link) instead of reloading this one. A page without the marker is as before.
  const fixed = () => { try { return document.documentElement.getAttribute('data-lang-fixed') != null; } catch (_) { return false; } };
  function langOf() {
    if (fixed()) return 'nl';
    let v = ''; try { v = localStorage.getItem('curbLang') || ''; } catch (_) {}
    if (v === 'nl' || v === 'en') return v;
    // Dutch by default, as the French and Spanish pages are in theirs (owner pick 2026-12-13): English only for a browser whose
    // first language is English. Never the IP: it says where someone is, not what they read.
    return /^en\b/i.test(navigator.language || '') ? 'en' : 'nl';
  }
  function setLang(v) {
    try { localStorage.setItem('curbLang', v); } catch (_) {}
    if (fixed()) { const a = document.querySelector('link[rel="alternate"][hreflang="en"]'); location.href = a ? new URL(a.href).pathname : '/'; return; }   // its path: the page's own origin, never curb.guide from a preview
    location.reload();
  }

  // `words`: the city's own sentences, [english, dutch]; `opts.be`: a Flemish page (Gent); `opts.hood`: its word for a neighborhood
  function startI18n(words, opts) {
    BE = !!(opts && opts.be);
    OWN_HOOD = (opts && opts.hood) || '';
    for (const [en, t] of words || []) if (en && t) PHRASES.push([en, t]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);
    const lang = langOf();
    if (lang === 'nl') document.documentElement.lang = BE ? 'nl-BE' : 'nl';
    const run = () => {
      // the ⓘ menu's language item names the other language, in that language
      const item = document.getElementById('imLang');
      if (item) {
        const b = item.querySelector('.im-tx b'), s = item.querySelector('.im-tx small');
        if (b) b.textContent = lang === 'nl' ? 'English' : 'Nederlands';
        if (s) s.textContent = lang === 'nl' ? 'See the map in English' : 'Bekijk de kaart in het Nederlands';
        item.onclick = () => setLang(lang === 'nl' ? 'en' : 'nl');
      }
      if (lang !== 'nl') return;
      translateTree(document.body);
      new MutationObserver((list) => {
        for (const m of list) {
          if (m.type === 'characterData') translateText(m.target);
          else if (m.type === 'attributes') translateAttrs(m.target);
          else for (const n of m.addedNodes) translateTree(n);
        }
      }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title', 'data-tip'] });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  }
  // for tests and the build: the translation alone, with or without Belgium's words
  const translate = (text, opts) => { const was = [BE, OWN_HOOD]; BE = !!(opts && opts.be); OWN_HOOD = (opts && opts.hood) || '';
    try { return nl(text, opts && opts.fact); } finally { [BE, OWN_HOOD] = was; } };

  Object.assign(root, { CURB_NL: { nl: translate, startI18n } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
