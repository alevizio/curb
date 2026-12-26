/* CURB · Danish on a city page that offers it (Copenhagen: city.json `languages`, scripts/cities/city-page.mjs), and on its
   readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs). Built like lib/i18n-sv.js: the page is built in
   English from index.html, and this layer translates what it shows, text and labels, once the page has drawn and then as it
   changes (a MutationObserver). Fixed strings come from EXACT, sentences inside longer text from PHRASES (the city's own
   words are added by the page), and the phrases the page builds (times, dates, countdowns, sides, prices) from RULES.
   The words are the ones Copenhagen's signs and the Kommune use: betalingsparkering, betalingszone, beboerlicens, P-skive,
   parkering forbudt, standsning forbudt, parkeringsafgift (P-afgift), fjernelse, helligdage; "du", as Danish apps speak; the
   24 hour clock as the signs write it ("8–22", "7.30–8.30", "kl. 21"), dates day first ("ons. 16. dec.", "16/12"), kroner
   after the amount ("45 kr.", "1.020 kr."). A night window is named by the night it falls in, as Danish names it: CURB's
   English "Tue night 12/15 → Wed 12 to 6 AM" is "natten til ons. 16/12, kl. 0–6".
   The map's tiles and curb lines are left alone. Switching language reloads the page (the ⓘ menu's language item, or the
   link on a readable page); the choice is kept in localStorage (curbLang, shared with the other layers), else the page is in
   Danish unless the browser's first language is English (the French pages' rule, owner pick 2026-12-13). */
(function (root) {
  'use strict';
  const DOWS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  // the weekdays as Danish abbreviates them (Dansk Sprognævn: man., tirs., ons., tors., fre., lør., søn.)
  const DOW = { Sun: 'søn.', Mon: 'man.', Tue: 'tirs.', Wed: 'ons.', Thu: 'tors.', Fri: 'fre.', Sat: 'lør.' };
  const DOW_UP = { SUN: 'SØN', MON: 'MAN', TUE: 'TIRS', WED: 'ONS', THU: 'TORS', FRI: 'FRE', SAT: 'LØR' };
  const DAY_LONG = { Sunday: 'søndag', Monday: 'mandag', Tuesday: 'tirsdag', Wednesday: 'onsdag', Thursday: 'torsdag', Friday: 'fredag', Saturday: 'lørdag' };
  const MON = { Jan: 'jan.', Feb: 'feb.', Mar: 'mar.', Apr: 'apr.', May: 'maj', Jun: 'jun.', Jul: 'jul.', Aug: 'aug.', Sep: 'sep.', Sept: 'sep.', Oct: 'okt.', Nov: 'nov.', Dec: 'dec.' };
  const MONTH = { January: 'januar', February: 'februar', March: 'marts', April: 'april', May: 'maj', June: 'juni', July: 'juli',
    August: 'august', September: 'september', October: 'oktober', November: 'november', December: 'december' };
  // a side by the compass, "Nordsiden" (lowercase inside a sentence)
  const SIDE = { Northeast: 'nordøst', Northwest: 'nordvest', Southeast: 'sydøst', Southwest: 'sydvest', North: 'nord', South: 'syd', East: 'øst', West: 'vest' };
  // the year's holidays (city.json, in English) as Danes name them (kk.dk's list for parking)
  const HOLIDAY = { 'New Year\'s Day': 'Nytårsdag', 'Maundy Thursday': 'Skærtorsdag', 'Good Friday': 'Langfredag', 'Easter Sunday': 'Påskedag',
    'Easter Monday': '2. påskedag', 'Ascension Day': 'Kristi himmelfartsdag', 'Whit Sunday': 'Pinsedag', 'Whit Monday': '2. pinsedag',
    'Christmas Day': 'Juledag', 'Boxing Day': '2. juledag' };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const NB = ' ';
  // 8AM → 8, 4PM → 16, 9:30AM → 9.30 (the signs write "8-22", "7.30-8.30"); a window's end at midnight is 24, its start 0
  const h24 = (h, m, ap, end) => { let H = (+h % 12) + (/p/i.test(ap) ? 12 : 0); if (end && H === 0 && !+(m || 0)) H = 24; return H + (m && +m ? '.' + m : ''); };
  const win = (a, b, x, c, d, y) => h24(a, b, x) + '–' + h24(c, d, y, true);
  const SIDES = 'Northeast|Northwest|Southeast|Southwest|North|South|East|West';
  const DOWS = DOWS_EN.join('|'), MONS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';
  const MONTHS_RE = Object.keys(MONTH).join('|');
  const sideDa = (s, lower) => { const w = SIDE[s] + 'siden'; return lower ? w : cap(w); };
  // a number as Danish writes it: "1.234"
  const num = (n) => String(n).replace(/,/g, '.');
  // one English hour to the 24 hour clock: "9PM", "7 AM", "midnight", "noon" → "21", "7", "24", "12"
  const en24 = (t) => (t === 'midnight' ? '24' : t === 'noon' ? '12' : t.replace(/\b(\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/, (_, h, m, ap) => h24(h, m, ap)));

  // The night after `d` ("Tue" → "ons.") and the date after month/day (the English writes it month first), in the year it falls:
  // this year, or the next when that date is over two months past (the page shows dates up to about a year ahead).
  const nextDow = (d) => DOW[DOWS_EN[(DOWS_EN.indexOf(d) + 1) % 7]];
  function nextDate(mo, da) {
    const now = api.now(), y = now.getFullYear(), today = Date.UTC(y, now.getMonth(), now.getDate());
    let t = Date.UTC(y, mo - 1, da);
    if (t < today - 60 * 864e5) t = Date.UTC(y + 1, mo - 1, da);
    const n = new Date(t + 864e5);
    return n.getUTCDate() + '/' + (n.getUTCMonth() + 1);
  }

  const EXACT = {
    // menu
    'Sweep alerts': 'Påmindelser', 'None on yet': 'Ingen endnu', 'How CURB works': 'Sådan virker CURB',
    'Curb colors, sweeping & alerts': 'Farver, regler og påmindelser', 'Neighborhoods': 'Bydele',
    'About CURB': 'Om CURB', 'What it does & data sources': 'Hvad den gør, og hvor data kommer fra', 'Share': 'Del',
    'Support CURB': 'Støt CURB', 'Keep it free & ad-free': 'Hold den gratis og uden reklamer', 'Cities': 'Byer',
    'CURB in more cities, or ask for yours': 'CURB i flere byer, eller bed om din', 'Other cities': 'Andre byer',
    'Rules & holidays': 'Regler og helligdage', 'Street sweeping maps for': 'Kort over',
    'Feedback': 'Feedback', 'Rate': 'Bedøm', 'Open source': 'Åben kildekode', 'Privacy': 'Privatliv',
    'Get the iOS app': 'Hent iOS-appen', 'CURB on the App Store': 'CURB i App Store',
    'Android beta': 'Android-beta', 'Join on Google Play': 'Vær med på Google Play', 'Android beta: join on Google Play': 'Android-beta: vær med på Google Play',
    // top bar, chips, legend, layers
    'All': 'Alle', 'Layers': 'Lag', 'Map details': 'Kortdetaljer', 'Permit zones': 'Licenszoner', 'Loading zones': 'Læssezoner',
    'Meters': 'P-automater', 'Beta': 'Beta', 'Truck routes': 'Fejemaskinens ruter', 'Permit areas': 'Licensområder', 'Truck route': 'Fejemaskinens rute',
    'Clear': 'Fri', 'Soon': 'Snart', 'Now': 'Nu', 'Fine': 'Afgift', 'Soon · within 24h': 'Snart · inden for 24 t.', 'Now · under 3h': 'Nu · under 3 t.',
    '· within 24h': '· inden for 24 t.', '· under 3h': '· under 3 t.',
    'Find your spot': 'Find din plads', 'Tap locate, search a street, or tap the map where you parked.': 'Tryk på Find mig, søg efter en gade, eller tryk på kortet, hvor du parkerede.',
    'New here? What CURB does →': 'Ny her? Det gør CURB →',
    // welcome card
    'A preview': 'En forhåndsvisning', 'a preview': 'en forhåndsvisning', ', built on the City\'s open data.': ', bygget på kommunens åbne data.', 'clear': 'fri',
    'sweeps soon': 'forbud snart', 'no parking soon': 'forbud snart', 'move it now': 'flyt den nu', 'Show me the map': 'Vis mig kortet', 'How it works →': 'Sådan virker det →',
    'CURB also maps other cities.': 'CURB findes også i andre byer.', 'See them all →': 'Se dem alle →',
    'Street cleaning by neighborhood': 'Regler efter bydel', 'Free, no account. Built on': 'Gratis, ingen konto. Bygget på', 'Free, no account.': 'Gratis, ingen konto.',
    // a calendar event's words (CURB_DA.text: scripts/cities/city-page.mjs)
    'Street sweeping starts now. Move your car.': 'Forbuddet begynder nu. Flyt bilen.', 'Street sweeping starts. Move your car.': 'Forbuddet begynder. Flyt bilen.',
    'Block:': 'Strækning:', 'Move your car in 30 min': 'Flyt bilen om 30 min.',
    '. The posted sign always wins.': '. Skiltet på stedet gælder altid.',
    'CURB didn\'t load': 'CURB kunne ikke indlæses', 'Part of the map didn\'t download. Check your connection and try again.': 'En del af kortet blev ikke hentet. Tjek din forbindelse, og prøv igen.',
    'Try again': 'Prøv igen',
    // iPhone: Home Screen
    'Get sweep alerts': 'Få påmindelser', 'Get the free iPhone app': 'Hent den gratis iPhone-app',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Føj kortet til din hjemmeskærm for at få påmindelser på iPhone:',
    'Tap the': 'Tryk på', 'button': 'knappen', 'in Safari\'s toolbar': 'i Safaris værktøjslinje', 'Choose': 'Vælg', 'Add to Home Screen': 'Føj til hjemmeskærm',
    'Open CURB from its new icon, then tap': 'Åbn CURB fra det nye symbol, og tryk så på', '🔔 Sweep alerts': '🔔 Påmindelser',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': 'Er den allerede på hjemmeskærmen? Sørg for at åbne den fra symbolet (ikke Safari), og prøv igen.',
    'On this device': 'På denne enhed', 'Add CURB to your Home Screen': 'Føj CURB til din hjemmeskærm',
    'Safari on iPhone shows alerts only from a Home Screen web app: tap Share, then Add to Home Screen, and turn alerts on from there.':
      'Safari på iPhone viser kun påmindelser fra en webapp på hjemmeskærmen: tryk på Del, så Føj til hjemmeskærm, og slå påmindelser til derfra.',
    // sheet
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'Det er reglen for denne side. 🔔 Påmindelser giver dig besked ca. 30 min. før.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'Det er reglen for denne side. 🔔 Påmindelser giver dig besked ca. 30 min. før parkeringsforbuddet.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you around 9 PM the evening before it starts.': 'Det er reglen for denne side. 🔔 Påmindelser giver dig besked omkring kl. 21 aftenen før.',
    'Park until': 'Parkér til', 'Restricted': 'Parkering forbudt', 'Sweeping now': 'Forbud nu', 'Posted sign': 'Se skiltet',
    'Metered': 'Betalingsparkering', 'Calendar': 'Kalender', 'Google Calendar': 'Google Kalender', 'Apple / .ics': 'Apple / .ics', 'Calendar file (.ics)': 'Kalenderfil (.ics)',
    'Turn off alerts': 'Slå påmindelser fra', 'Keep them on': 'Behold dem', 'Alert style': 'Påmindelsernes stil', 'Customize ▸': 'Tilpas ▸', 'Intensity': 'Intensitet',
    'Light': 'Let', 'Normal': 'Normal', 'Intense': 'Intens', 'Voice': 'Tone', 'Cheeky': 'Fræk', 'Drill': 'Sergent', 'Deadpan': 'Tør', 'Send me a test': 'Send mig en test',
    'Just the heads-up 30 min before': 'Kun påmindelsen 30 min. før', 'Night before, morning of + 30 min before': 'Aftenen før, samme morgen + 30 min. før',
    'Loud. Urgent. MOVE THE CAR.': 'Højt. Haster. FLYT BILEN.', 'Dry. The receipts do the talking': 'Tørt. Fakta taler for sig selv',
    // the sheet's footer: "The posted sign wins. Temporary signs & holidays override."
    'The': '', 'posted sign': 'Skiltet på stedet', 'wins. Temporary signs & holidays override.': 'gælder altid. Midlertidige skilte og helligdage går forud.',
    'Data notes ▸': 'Om data ▸', 'Doesn\'t match the posted sign?': 'Passer det ikke med skiltet?', 'Report a fix →': 'Meld en fejl →',
    'Other side': 'Anden side', 'STREET CLEANING': 'GADEFEJNING', 'see posted sign': 'se skiltet', 'Odd side': 'Ulige side', 'Even side': 'Lige side',
    'Left side': 'Venstre side', 'Right side': 'Højre side',
    'Sweep alerts are on': 'Påmindelser er slået til', '✓ Alerts on': '✓ Påmindelser til', 'Curbside': 'Gadeside', 'This block': 'Denne strækning',
    // the card's facts (label over value), its schedule heading and its share button; the bottom bar's day button
    'Sweeps': 'Forbud', 'In': 'Om', 'When': 'Hvornår', 'Ends in': 'Slutter om', 'Other sides': 'Andre sider', 'Schedule': 'Tider',
    'No sweeping until': 'Intet forbud før',
    'Share this block': 'Del strækningen', 'Any day': 'Alle dage', 'Click for details & alerts': 'Klik for detaljer og påmindelser',
    // a holiday's card and a listed date's badge
    'City holiday': 'Helligdag', 'No street sweeping': 'Intet forbud', 'No parking rule off': 'Parkeringsforbuddet gælder ikke', 'NO MORE DATES': 'IKKE FLERE DATOER',
    'the last date posted': 'den sidste dato på skiltet', 'Holiday schedule': 'Helligdagstider', 'Regular sweeps off': 'De faste tider gælder ikke',
    // alerts panel
    'Your curbs': 'Dine gader', 'No alerts on yet.': 'Ingen påmindelser endnu.', 'Tap the curb where you parked, then': 'Tryk på siden af gaden, hvor du parkerede, og så på',
    '. You can have alerts on for up to 5 curbs.': '. Du kan have påmindelser på op til 5 gader.', 'Night before + 30 min before': 'Aftenen før + 30 min. før',
    'Warm, funny, on your side': 'Varm, sjov, på din side', 'Not getting alerts? ▸': 'Får du ingen påmindelser? ▸',
    'Allow notifications for curb.guide in this browser\'s site settings.': 'Tillad notifikationer fra curb.guide i browserens webstedsindstillinger.',
    'A Focus or Do Not Disturb mode holds alerts back.': 'Fokus eller Forstyr ikke holder påmindelserne tilbage.',
    'Send yourself a test above. It should arrive within a few seconds.': 'Send dig selv en test ovenfor. Den bør komme inden for få sekunder.',
    'Show on map': 'Vis på kortet', 'Turn off': 'Slå fra', 'Turn off all': 'Slå alle fra', 'No sweep coming up here.': 'Intet forbud på vej her.',
    'Loading the schedule…': 'Henter tiderne…',
    // "I moved my car" (a push's button, then the page's banner)
    'I moved my car': 'Jeg har flyttet bilen', 'Moved your car?': 'Har du flyttet bilen?', 'Saving…': 'Gemmer…', 'Undoing…': 'Fortryder…', 'Undo': 'Fortryd',
    'Parking spot cleared. CURB will alert you where you park next.': 'Parkeringen er fjernet. CURB minder dig om det, hvor du parkerer næste gang.',
    'That sweep is over. Alerts stay on for the next one.': 'Det forbud er slut. Påmindelserne bliver ved til det næste.',
    'Alerts aren\'t on for this curb anymore.': 'Påmindelserne for denne side er slået fra.',
    'Couldn\'t reach CURB. Try again.': 'Kunne ikke nå CURB. Prøv igen.', 'Turn notifications on for CURB in Settings, then try again.': 'Slå notifikationer til for CURB i Indstillinger, og prøv igen.',
    // the parking timer (lib/curb-timer.js, index.html timerHtml) and its row in the alerts panel
    'Parking timer': 'Parkeringsur', 'Start one ▸': 'Start et ▸', 'Start a timer': 'Start et ur', 'Timer': 'Ur',
    'We\'ll ping you about 10 minutes before it ends': 'Vi giver dig besked ca. 10 minutter, før det udløber',
    'We\'ll ping you about 10 minutes before it ends.': 'Vi giver dig besked ca. 10 minutter, før det udløber.',
    'Pings you about 10 minutes before it ends': 'Giver dig besked ca. 10 minutter, før det udløber',
    'We\'ll ping you about 10 minutes before it ends': 'Vi giver dig besked ca. 10 minutter, før det udløber',
    'Paid until': 'Betalt til', 'Start': 'Start', 'Stop': 'Stop', '+30 min': '+30 min.', 'Timer stopped.': 'Uret er stoppet.',
    'Couldn\'t save the timer, try again.': 'Kunne ikke gemme uret, prøv igen.', 'Couldn\'t stop the timer, try again.': 'Kunne ikke stoppe uret, prøv igen.',
    'Pick the time your meter runs out.': 'Vælg, hvornår din parkering udløber.', 'Allow notifications to get the timer\'s ping.': 'Tillad notifikationer for at få urets besked.',
    'Allow notifications for CURB in Settings to get the timer\'s ping.': 'Tillad notifikationer for CURB i Indstillinger for at få urets besked.',
    'All alerts off.': 'Alle påmindelser er slået fra.', 'All alerts and your timer are off.': 'Alle påmindelser og dit ur er slået fra.',
    // map and labels
    '© OpenStreetMap contributors, © Protomaps': '© OpenStreetMap-bidragydere, © Protomaps',
    // toasts
    'Alert style saved': 'Stilen er gemt', 'Back online. Refreshing.': 'Online igen. Opdaterer.', 'Found you.': 'Fundet.',
    'Link copied.': 'Linket er kopieret.', 'Link copied. Text it to a friend.': 'Linket er kopieret. Send det til en ven.', 'Link copied. Text it to whoever asked.': 'Linket er kopieret.',
    'Link copied. Send it to whoever needs the car.': 'Linket er kopieret. Send det til den, der skal bruge bilen.', 'Share where I parked': 'Del, hvor jeg parkerede',
    'Your car': 'Din bil', 'The car': 'Bilen', 'now': 'nu',
    // the Sweep alerts panel's line for a sweep with no ping left, or one the car was moved for (index.html pingLine)
    'No more pings before this sweep': 'Ikke flere påmindelser før dette forbud',
    'You moved your car: no more pings this sweep': 'Du har flyttet bilen: ikke flere påmindelser denne gang',
    'Bold red car': 'Knaldrød bil', 'Pickup': 'Pickup', 'Van': 'Varevogn', 'Taxi': 'Taxa', 'Convertible': 'Cabriolet',
    'Sports car': 'Sportsvogn', 'Surf wagon': 'Stationcar med surfbræt',
    'Search failed. Try again.': 'Søgningen mislykkedes. Prøv igen.', 'No upcoming sweep on this side to alert on.': 'Intet kommende forbud på denne side at minde dig om.',
    'Could not send a test. Try again.': 'Kunne ikke sende en test. Prøv igen.', 'Could not send a test.': 'Kunne ikke sende en test.',
    'Allow notifications to get move-your-car alerts.': 'Tillad notifikationer for at få besked om at flytte bilen.', 'Allow notifications to feel a test.': 'Tillad notifikationer for at få en test.',
    'Notifications are blocked. Re-enable them in your browser settings, then retry.': 'Notifikationer er blokeret. Slå dem til igen i browserens indstillinger, og prøv igen.',
    'Notifications are blocked. Re-enable them to test.': 'Notifikationer er blokeret. Slå dem til igen for at teste.',
    'Notifications are blocked': 'Notifikationer er blokeret',
    'This browser does not support push alerts. Use Calendar instead.': 'Denne browser understøtter ikke push-beskeder. Brug kalenderen i stedet.',
    'Test sent. Check your notifications. 🔔': 'Testen er sendt. Se dine notifikationer. 🔔', 'Sending a test. Check your lock screen. 🔔': 'Sender en test. Se din låseskærm. 🔔',
    'Reminder downloaded. Open it to add to your calendar.': 'Påmindelsen er hentet. Åbn den for at føje den til din kalender.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'Alle de valgte farver er skjult. Vis dem igen i signaturforklaringen (nederst til venstre).',
    'Couldn\'t load the curbs. Pan and try again.': 'Kunne ikke hente gaderne. Flyt kortet, og prøv igen.',
    'CURB isn\'t in your city yet.': 'CURB findes ikke i din by endnu.', 'Request it, and we\'ll look at building it': 'Bed om den, så ser vi på at bygge den',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Påmindelser er slået fra på denne enhed. Tryk på Påmindelser på en side af gaden for at slå dem til igen.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Påmindelser er slået fra på denne enhed. Tryk på Påmindelser for at slå dem til igen.',
    'No swept curb within 80 m. Tap your block on the map.': 'Ingen gade med regler inden for 80 m. Tryk på din strækning på kortet.',
    // a location, notifications or a save that failed, and the Sweep alerts panel's switches
    'Allow notifications for CURB in Settings to get sweep alerts.': 'Tillad notifikationer for CURB i Indstillinger for at få påmindelser.',
    'Allow notifications for curb.guide in this browser\'s site settings to get alerts.': 'Tillad notifikationer fra curb.guide i browserens webstedsindstillinger for at få påmindelser.',
    'Notifications are on': 'Notifikationer er slået til', 'Off in iPhone Settings': 'Slået fra i iPhones indstillinger',
    'Blocked in this browser': 'Blokeret i denne browser', 'Turn off all alerts': 'Slå alle påmindelser fra', 'Turning off…': 'Slår fra…',
    'Notifications are blocked. Allow them for curb.guide in your browser settings, then try again.': 'Notifikationer er blokeret. Tillad dem for curb.guide i browserens indstillinger, og prøv igen.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB first.': 'Notifikationer er slået fra for CURB. Slå dem først til i Indstillinger → Notifikationer → CURB.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB, then test again.': 'Notifikationer er slået fra for CURB. Slå dem til i Indstillinger → Notifikationer → CURB, og test igen.',
    'Turn notifications back on for CURB in Settings, then turn alerts off here.': 'Slå notifikationer til igen for CURB i Indstillinger, og slå så påmindelserne fra her.',
    'Update the app from the App Store to test on iPhone. Your alerts still work.': 'Opdater appen i App Store for at teste på iPhone. Dine påmindelser virker stadig.',
    'Couldn\'t reach Apple\'s push service. Check your connection, then test again.': 'Kunne ikke nå Apples push-tjeneste. Tjek din forbindelse, og test igen.',
    'This browser can\'t show alerts, so it can\'t ping you when time\'s almost up.': 'Denne browser kan ikke vise påmindelser, så den kan ikke give dig besked, når tiden næsten er gået.',
    'Saved. Each curb\'s alerts switch to it when you next open that curb.': 'Gemt. Hver sides påmindelser skifter, næste gang du åbner siden.',
    'Couldn\'t save, try again.': 'Kunne ikke gemme, prøv igen.',
    'Couldn\'t save your alert style, try again.': 'Kunne ikke gemme stilen, prøv igen.',
    'Couldn\'t turn alerts off, try again.': 'Kunne ikke slå påmindelserne fra, prøv igen.',
    'Couldn\'t clear the spot, try again.': 'Kunne ikke fjerne parkeringen, prøv igen.',
    'Couldn\'t load the schedule. Its alerts still work.': 'Kunne ikke hente tiderne. Påmindelserne virker stadig.',
    'Couldn\'t load this block\'s rules. Tap it, or pan and try again.': 'Kunne ikke hente strækningens regler. Tryk på den, eller flyt kortet, og prøv igen.',
    'Can\'t find your location right now. Try again, or tap where you parked.': 'Kan ikke finde din placering lige nu. Prøv igen, eller tryk, hvor du parkerede.',
    'Couldn\'t get a fix in time. Try again, or tap where you parked.': 'Fandt ikke din placering i tide. Prøv igen, eller tryk, hvor du parkerede.',
    'This browser can\'t share your location. Search a street, or tap where you parked.': 'Denne browser kan ikke dele din placering. Søg efter en gade, eller tryk, hvor du parkerede.',
    'Location is blocked for this site. Allow it in your browser\'s site settings, or tap where you parked.': 'Placering er blokeret for dette websted. Tillad den i browserens webstedsindstillinger, eller tryk, hvor du parkerede.',
    'Location is blocked. Allow Safari Websites in Settings › Privacy › Location Services, or tap where you parked.': 'Placering er blokeret. Tillad Safari-websteder i Indstillinger › Anonymitet og sikkerhed › Lokalitetstjenester, eller tryk, hvor du parkerede.',
    'Location is off for CURB. Turn it on in Settings › Apps › CURB › Permissions, or tap where you parked.': 'Placering er slået fra for CURB. Slå den til i Indstillinger › Apps › CURB › Tilladelser, eller tryk, hvor du parkerede.',
    'Location is off for CURB. Turn it on in Settings › CURB › Location, or tap where you parked.': 'Placering er slået fra for CURB. Slå den til i Indstillinger › CURB › Lokalitet, eller tryk, hvor du parkerede.',
    'Precise Location is off for CURB, so this is approximate': 'Præcis lokalitet er slået fra for CURB, så dette er omtrentligt',
    'CURB isn\'t in your area yet.': 'CURB findes ikke i dit område endnu.', 'See the cities, or request yours': 'Se byerne, eller bed om din',
    'Copy this link:': 'Kopiér linket:',
    'Your location is approximate': 'Din placering er omtrentlig', 'Zoom in on your block to see its rules.': 'Zoom ind på din strækning for at se reglerne.',
    'This browser can\'t do push. Use the Calendar button instead.': 'Denne browser kan ikke modtage push. Brug knappen Kalender i stedet.', 'Download file again?': 'Hent filen igen?',
    // ---- a city of kinds of curb (index.html KIND, paidCard, isBanRow): paid, free, never, no stopping, no parking hours ----
    'No parking': 'Parkering forbudt', 'No parking now': 'Parkering forbudt nu', 'OK to park': 'Parkering tilladt', 'NO PARKING': 'PARKERING FORBUDT',
    'Tonight': 'I aften', 'Right now': 'Lige nu', 'No parking tonight': 'Parkering forbudt i nat', 'OK tonight': 'Tilladt i nat', 'Not in effect tonight': 'Gælder ikke i nat',
    'Paid parking': 'Betalingsparkering', 'Paid': 'Betaling', 'PAID': 'BETALING', 'Mon to Sat': 'man.–lør.', 'Mon to Fri': 'man.–fre.', 'Daily': 'Alle dage',
    'Saturday': 'Lørdag', 'Sunday': 'Søndag', 'Monday': 'Mandag', 'Tuesday': 'Tirsdag', 'Wednesday': 'Onsdag', 'Thursday': 'Torsdag', 'Friday': 'Fredag',
    'Free until': 'Gratis til', 'Free all day': 'Gratis hele døgnet', 'Free parking': 'Gratis parkering', 'Parking': 'Parkering', 'Any time': 'Hele døgnet', 'All day': 'Hele døgnet',
    'all day': 'hele døgnet',
    'No parking, any time': 'Parkering altid forbudt', 'No parking or stopping': 'Standsning og parkering forbudt', 'No parking or stopping, any time': 'Standsning og parkering altid forbudt',
    'No stopping': 'Standsning forbudt', 'Never': 'Aldrig', 'Free': 'Gratis', 'FREE': 'GRATIS', 'NO STOPPING': 'STANDSNING FORBUDT', '24 H': '0–24',
    'Permit holders only': 'Kun med licens', 'Permit holders only, any time': 'Altid kun med licens', 'Permit only': 'Licens', 'permit holders only': 'kun med licens', 'PERMIT HOLDERS': 'LICENS',
    // a time limited side (rule flag 512, city.json limit.name "Time limit": the 3 hour zones, free with a P-skive)
    'Time limit': 'Tidsbegrænset', 'TIME LIMIT': 'TIDSBEGRÆNSET', 'Time limit, with a parking disc': 'Tidsbegrænset, med P-skive', 'Parking disc': 'P-skive',
    // the year's holidays (city.json, in English)
    ...HOLIDAY,
    // ---- the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs, city-hoods.mjs, site.js's nav and footer) ----
    'Map': 'Kort', 'About': 'Om', 'More': 'Mere', 'Holidays': 'Helligdage', 'Support': 'Støt', 'Press kit': 'Presse', 'Changelog': 'Nyheder',
    'Explore': 'Udforsk', 'Open': 'Åbn', 'Report a bug': 'Meld en fejl', 'Source on GitHub': 'Kildekoden på GitHub', 'Instagram': 'Instagram',
    'Open the map': 'Åbn kortet', 'Open the map →': 'Åbn kortet →', 'The rules': 'Reglerne', 'Every street': 'Alle gader', 'Menu': 'Menu',
    'blocks on the map': 'strækninger på kortet', 'curb sides on the map': 'gadesider på kortet', 'curb sides with a rule': 'gadesider med en regel',
    'a ticket, sometimes a tow': 'en P-afgift, nogle gange fjernelse', 'a ticket': 'en P-afgift', 'a ticket, and a tow': 'en P-afgift og fjernelse',
    'when the map\'s data was built': 'da kortets data blev bygget', 'The rules, in plain words.': 'Reglerne, sagt ligeud.',
    'Is a blank street free?': 'Er en tom gade gratis?', 'Is parking free on holidays?': 'Er parkering gratis på helligdage?',
    'What does a ticket cost?': 'Hvad koster en P-afgift?', 'Can CURB remind me?': 'Kan CURB minde mig om det?', 'Is CURB free?': 'Er CURB gratis?',
    'Find your street.': 'Find din gade.', 'Street by street': 'Gade for gade', 'Holiday': 'Helligdag', 'Date': 'Dato',
    'The receipts': 'Kilderne', 'Where the data comes from': 'Hvor data kommer fra', 'The posted sign always wins': 'Skiltet på stedet gælder altid',
    'Every city': 'Alle byer', 'Open the source ↗': 'Åbn kilden ↗', 'Maps © OpenStreetMap contributors, © Protomaps.': 'Kort © OpenStreetMap-bidragydere, © Protomaps.',
    'Breadcrumb': 'Brødkrumme', 'Pages': 'Sider', 'next': 'næste',
    'curb sides': 'gadesider', 'blocks with a rule': 'strækninger med en regel', 'streets': 'gader',
    'Official publication': 'Officiel udgivelse', 'City page': 'Kommunens side', 'Official page': 'Officiel side',
    'The City\'s holidays ↓': 'Helligdagene ↓', 'The City\'s page ↗': 'Kommunens side ↗', 'The City\'s holidays.': 'Helligdagene.',
    'Yes. Free, with no account and no ads, and open source on': 'Ja. Gratis, uden konto og uden reklamer, og med åben kildekode på',
    'other streets': 'andre gader', 'Other streets': 'Andre gader', 'From the City\'s list:': 'Fra kommunens liste:',
    ': temporary signs and holidays override everything here.': ': midlertidige skilte og helligdage går forud for alt her.', ': temporary signs override everything here.': ': midlertidige skilte går forud for alt her.',
    'The City\'s own page on it:': 'Kommunens egen side om det:', 'Every neighborhood': 'Alle bydele', 'Every source': 'Alle kilder',
    'The posted sign always wins.': 'Skiltet på stedet gælder altid.', 'Cross streets not named': 'Tværgader uden navn', 'Both sides': 'Begge sider', 'Both sides:': 'Begge sider:',
    'Every block, every side.': 'Hver strækning, hver side.', 'Nearby': 'I nærheden',
    'Open a street for its blocks: the cross streets and house numbers, then each side\'s days and hours, as the data gives them.':
      'Åbn en gade for dens strækninger: tværgaderne og husnumrene, så hver sides dage og tider, som data giver dem.',
    'How it works': 'Sådan virker det', 'Neighborhoods around': 'Bydele omkring', ', with its holidays and every source.': ', med helligdagene og alle kilder.',
    'At a paid curb, in the hours it posts: tap your curb on the map for them.': 'På en betalingsside, i de tider skiltet viser: tryk på din side af gaden på kortet for at se dem.',
    // site.js's nav and footer on a city's readable page
    'Data: every city\'s sources': 'Data: alle byers kilder', 'Get the app': 'Hent appen', 'iOS app': 'iOS-app',
  };
  for (const k of Object.keys(EXACT)) if (k.includes('\u00a0')) EXACT[k.replace(/\u00a0/g, ' ')] = EXACT[k];
  // A label of the card's facts, a narrow column: the short word
  const FACT = { 'No parking': 'Forbud' };
  // attributes (placeholder, aria-label, title, data-tip)
  const ATTR = {
    'Map': 'Kort', 'Zoom in': 'Zoom ind', 'Zoom out': 'Zoom ud',
    'About CURB: what the colors mean': 'Om CURB: hvad farverne betyder', 'Search a street…': 'Søg efter en gade…',
    'Use my location': 'Brug min placering', 'Search suggestions': 'Søgeforslag', 'Sweep alerts, info and other pages': 'Påmindelser, info og andre sider',
    'Alerts, guide & about': 'Påmindelser, vejledning og om', 'Info and pages': 'Info og sider', 'More actions': 'Flere handlinger',
    'Filter by sweep day': 'Filtrér efter dag', 'Show only today\'s sweeping': 'Vis kun i dag',
    'Map layers': 'Kortlag', 'Map layers & permit areas': 'Kortlag', 'Map layers and legend': 'Kortlag og signaturforklaring', 'Close': 'Luk',
    'Map legend': 'Signaturforklaring', 'Tap to show / hide': 'Tryk for at vise eller skjule', 'Welcome to CURB': 'Velkommen til CURB',
    'Street cleaning by neighborhood': 'Regler efter bydel', 'Parking details for this block': 'Parkering på strækningen',
    'Expand details': 'Vis mere', 'Share this block': 'Del strækningen', 'Center map on this block': 'Centrér kortet på strækningen',
    'Center on this block': 'Centrér på strækningen', 'Alert intensity': 'Påmindelsernes intensitet', 'Alert voice': 'Påmindelsernes tone',
    'A JavaScript library for interactive maps': 'Et JavaScript-bibliotek til interaktive kort',
    'Metered curb: pay at the meter; it shows the hours & rates': 'Betalingsparkering: betal i automaten, som viser tider og takster',
    'Show my car': 'Vis min bil', 'Show the curbs swept on one day': 'Vis gaderne med forbud på én dag', 'Change calendar type': 'Skift kalender', 'Timer': 'Parkeringsur',
    'Where this estimate comes from': 'Hvor dette skøn kommer fra', 'Menu': 'Menu', 'Pages': 'Sider', 'Breadcrumb': 'Brødkrumme',
    'CURB — open the map': 'CURB: åbn kortet', 'Explore': 'Udforsk', 'More': 'Mere', 'Open': 'Åbn', 'Other cities': 'Andre byer',
    'Jump to a letter': 'Gå til et bogstav', 'Nearby neighborhoods': 'Bydele i nærheden', 'Streets by first letter': 'Gader efter forbogstav',
  };
  // [english, danish] sentences found inside longer text; the page adds the city's words
  const PHRASES = [
    ['Free & open source.', 'Gratis og åben kildekode.'],
    [' Tap where you parked for the rules.', ' Tryk, hvor du parkerede, for at se reglerne.'],
    ['Leave your car where it is.', 'Din bil kan blive stående.'],
    ['No data for these streets. Blank doesn\'t mean free: the posted sign wins.', 'Ingen data for disse gader. Tomt betyder ikke gratis: skiltet på stedet gælder.'],
    ['No curb on the map within 80 m. Blank doesn\'t mean free: the posted sign wins.', 'Ingen side af gaden på kortet inden for 80 m. Tomt betyder ikke gratis: skiltet på stedet gælder.'],
  ];

  // Money in kroner as English writes it, the sign first ("DKK 510", "DKK 1,020": city.json `fine`, the paid card) → "510 kr.",
  // "1.020 kr.", as Danes write it
  const kr = (n, dec) => num(n) + (dec ? ',' + dec : '') + NB + 'kr.';
  const MONEY = [/\bDKK (\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?\b/g, (_, n, dec) => kr(n, dec)];
  const RULES = [
    // a long date on the readable pages, "Thursday, January 1, 2026" (no-break spaces between its words): "torsdag d. 1. januar 2026"
    [/^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December)[\s ](\d{1,2}),[\s ](\d{4})$/,
      (_, w, m, d, y) => `${DAY_LONG[w]} d. ${d}.${NB}${MONTH[m]}${NB}${y}`],
    // a paid side on the street pages (city-hoods.mjs), paid around the clock: "Paid every day all day, also on holidays"
    [/^Paid every day (?:12 AM to 12 AM|midnight to midnight|all day)(, also on holidays)?$/, (_, h) => 'Betaling hele døgnet, alle dage' + (h ? ', også på helligdage' : '')],
    // ---- the paid card (index.html paidCard): "DKK 6 to DKK 45 an hour · 2 hours max", "Daily, all day", "Mon to Fri, 8AM to 6PM" ----
    [/^DKK (\d+(?:,\d{3})*)(?:\.(\d{2}))? to DKK (\d+(?:,\d{3})*)(?:\.(\d{2}))? an hour\b/, (_, a, b, c, d) => `${num(a)}${b ? ',' + b : ''}–${kr(c, d)} i timen`],
    [/^DKK (\d+(?:,\d{3})*)(?:\.(\d{2}))? an hour\b/, (_, a, b) => `${kr(a, b)} i timen`],
    // a time limited side's card: "Parking disc · 3 hours max" → "P-skive · maks. 3 timer"
    [/^Parking disc(?= · )/, 'P-skive'],
    [/ · (\d+) hours? max$/, (_, h) => ` · maks. ${h} ${h === '1' ? 'time' : 'timer'}`], [/ · (\d+)½ hours max$/, ' · maks. $1½ time'], [/ · (\d+) min max$/, ' · maks. $1 min.'],
    [/^Daily, all day$/, 'Alle dage, hele døgnet'],
    [/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat)(?=, )/g, (_, a, b) => DOW[a] + '–' + DOW[b]],
    [/(^|· )(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)(?=, )/g, (_, pre, d) => pre + (pre ? DAY_LONG[d] : cap(DAY_LONG[d]))],
    [/(^|· )Daily(?=, )/g, (_, pre) => pre + (pre ? 'alle dage' : 'Alle dage')],
    // ---- whole sentences the page builds around a value ----
    // the alert toast: "Sweep alert set for Gothersgade, next sweep Tue 12/15. We'll ping you ~30 min before."
    [/^Sweep alert set for (.+?)(?=, next sweep |\. |$)/, 'Påmindelser er slået til for $1'],
    [/^, next sweep /, ', næste forbud '], [/, next sweep /, ', næste forbud '],
    [/\. Heads-up the night before, plus ~30 min before the truck\.$/, '. En påmindelse aftenen før, og ca. 30 min. før.'],
    [/\. We'll ping you ~30 min before\.$/, '. Vi giver dig besked ca. 30 min. før.'],
    [/\. We'll ping you shortly to move it\.$/, '. Vi giver dig snart besked om at flytte bilen.'],
    [/\. We'll ping you ~9 PM the night before to move it\.$/, '. Vi giver dig besked omkring kl. 21 aftenen før om at flytte bilen.'],
    [/\. We'll ping you ~9 PM that night to move it\.$/, '. Vi giver dig besked omkring kl. 21 den aften om at flytte bilen.'],
    [/\. We'll ping you ~9 PM tonight to move it\.$/, '. Vi giver dig besked omkring kl. 21 i aften om at flytte bilen.'],
    [/\. We'll ping you ~9 PM tomorrow night to move it\.$/, '. Vi giver dig besked omkring kl. 21 i morgen aften om at flytte bilen.'],
    [new RegExp(`\\. We'll ping you ~9 PM (${DOWS}) night (\\d{1,2})/(\\d{1,2}) to move it\\.$`), (_, d, mo, da) => `. Vi giver dig besked omkring kl. 21 ${DOW[d]} ${+da}/${+mo} om at flytte bilen.`],
    [/^Alerts off for /, 'Påmindelser slået fra for '], [/^Could not enable alerts: /, 'Kunne ikke slå påmindelser til: '],
    [/^No (?:swept )?street matched "(.+)"\.$/, 'Ingen gade passede med »$1«.'],
    [/^No matching (.+?) street\. Try an address like “(.+)”\.$/, 'Ingen sådan gade i $1. Prøv en adresse som »$2«.'],
    [/^No (?:street-sweeping schedule|parking rules rule) here\. This (preview|map) covers (.+)\.$/, (_, w, c) => `Ingen regler her. ${w === 'map' ? 'Dette kort' : 'Denne forhåndsvisning'} dækker ${c}.`],
    [/^You're outside (.+?), and this (preview|map) only covers (.+?)\.(?: Search a street or tap a curb\.)?$/,
      (_, a, w, c) => `Du er uden for ${a}, og ${w === 'map' ? 'dette kort' : 'denne forhåndsvisning'} dækker kun ${c}. Søg efter en gade, eller tryk på en side af gaden.`],
    [/^You're outside (.+?), in (.+)\.$/, 'Du er uden for $1, i $2.'], [/^Open the (.+) map$/, 'Åbn kortet over $1'],
    [/^In ([^.]+)\. Its next sweep shows on that map\.$/, 'I $1. Reglerne står på det kort.'],
    [/^You're on (.+?)'s map([.,])/, 'Du er på kortet over $1$2'],
    [/^Street cleaning by (.+) neighborhood$/, 'Regler efter bydel i $1'], [/^Parking rules by (.+) neighborhood$/, 'Parkeringsregler efter bydel i $1'],
    [/^(\d+) neighborhoods$/, '$1 bydele'], [/^(.+) neighborhoods$/, 'Bydele i $1'], [/, Denmark$/, ', Danmark'],
    [/^(.+?)'s rules & data sources$/, 'Reglerne i $1 og datakilderne'],
    [/^How (?:parking|street (?:cleaning|sweeping)) works in (.+)$/, 'Sådan virker parkering i $1'],
    [/^(.+?) parking rules map: (.+?) by block \(a CURB preview\)$/, 'Parkeringskort over $1: reglerne gade for gade (en forhåndsvisning af CURB)'],
    // a public city's heading: "København parking rules map: <its tagline, Danish by now> on every block, with alerts"
    [/^(.+?) parking rules map: (.+) on every block, with alerts$/, 'Parkeringskort over $1: $2, med påmindelser'],
    [/^(.+?) parking map$/, 'Parkeringskort over $1'],
    [/^(\d+) cities, or ask for yours$/, '$1 byer, eller bed om din'], [/^(\d+) cities$/, '$1 byer'],
    [/^\+(\d+) more, see all →$/, '+$1 til, se alle →'], [/^see all →$/, 'se alle →'], [/^(.+), street by street →$/, '$1, gade for gade →'],
    [/^Free & open source\. Built on (.+?) open data\. The posted sign is always the final word\.$/,
      (_, x) => `Gratis og åben kildekode. Bygget på ${x === 'the City\'s' ? 'kommunens' : x} åbne data. Skiltet på stedet har altid det sidste ord.`],
    [/^Free & open source\. (?!Built on)/, 'Gratis og åben kildekode. '],
    [/^(.+?)\. The posted sign is always the final word\.$/, '$1. Skiltet på stedet har altid det sidste ord.'],
    [/ The posted sign is always the final word\.$/, ' Skiltet på stedet har altid det sidste ord.'],
    // ---- the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs aboutPage, city-hoods.mjs) ----
    // titles and descriptions (read in Danish by startI18n's `read`)
    [/^(.+) Street Parking Rules and Hours$/, 'Parkeringsregler og tider i $1'], [/^(.+) Parking Rules by Neighborhood$/, 'Parkeringsregler efter bydel i $1'],
    [/^(.+) Parking Rules: Other streets$/, 'Parkeringsregler i $1: andre gader'], [/^(.+) Parking Rules, (.+)$/, 'Parkeringsregler i $1, $2'], [/^(.+) Parking Rules$/, 'Parkeringsregler i $1'],
    [/^(.+) parking rules by neighborhood$/, 'Parkeringsregler efter bydel i $1'], [/^(.+) parking rules: streets (.+) to (.+)$/, 'Parkeringsregler i $1: gader $2 til $3'],
    [/^(.+) parking rules street by street$/, 'Parkeringsregler i $1, gade for gade'], [/^(.+) parking rules: other streets$/, 'Parkeringsregler i $1: andre gader'],
    [/^(.+) parking rules, (.+)$/, 'Parkeringsregler i $1, $2'], [/^(.+) parking rules$/, 'Parkeringsregler i $1'],
    [/^Parking rules in (.+?), block by block: (.+?), and free alerts\.$/, (_, c, parts) => `Parkeringsregler i ${c}, strækning for strækning: ${parts
      .replace('free parking with a time limit', 'gratis parkering med tidsbegrænsning').replace('where and when you pay', 'hvor og hvornår du betaler').replace('no parking hours', 'tider med parkeringsforbud').replace('fines', 'afgifter')
      .replace(/the (\d{4}) and (\d{4}) holidays/, 'helligdagene i $1 og $2')}, og gratis påmindelser.`],
    [/^Parking rules in (.+?) by neighborhood: ([\d,]+) neighborhoods, ([\d,]+) blocks, each street block by block with each side's (?:rule|days) and hours\. Free map with alerts\.$/,
      (_, c, h, b) => `Parkeringsregler efter bydel i ${c}: ${h} bydele, ${num(b)} strækninger, hver gade strækning for strækning med hver sides regel og tider. Gratis kort med påmindelser.`],
    [/^Parking rules in (.+?): ([\d,]+) blocks? on ([\d,]+) streets?, block by block, with each side's (?:rule|days) and hours\.(?: A ticket is (.+?)\.)? Free map with alerts\.$/,
      (_, w, b, n, f) => `Parkeringsregler i ${w}: ${num(b)} strækninger på ${num(n)} gader, strækning for strækning, med hver sides regel og tider.${f ? ` En P-afgift er på ${f}.` : ''} Gratis kort med påmindelser.`],
    [/^Parking rules in (.+)$/, 'Parkeringsregler i $1'], [/^How it works in (.+)$/, 'Sådan virker det i $1'],
    [/^Do you pay to park in (.+) today\?$/, 'Skal du betale for at parkere i $1 i dag?'], [/^How does parking work in (.+)\?$/, 'Hvordan virker parkering i $1?'],
    [/^No\. The map draws only the curbs in (.+?)\. A street it leaves blank is one the data leaves out\. Read its signs: the posted sign always wins\.$/,
      (_, x) => `Nej. Kortet viser kun de gader, der er i ${x === 'the City\'s data' ? 'kommunens data' : x}. En gade, kortet lader stå tom, mangler i data. Læs skiltene: skiltet på stedet gælder altid.`],
    [/^Yes\. Tap your curb on the map, then turn on alerts\. (.+) On iPhone, add the map to your Home Screen first\.$/,
      'Ja. Tryk på din side af gaden på kortet, og slå påmindelser til. $1 På iPhone skal du først føje kortet til din hjemmeskærm.'],
    [/^Yes, for a side with no parking hours\. Tap your curb on the map, then turn on alerts: a push the evening before and 30 minutes before they start, on (.+?) time, or put them in your calendar\. Paid and free sides have none\. On iPhone, add the map to your Home Screen first\.$/,
      'Ja, for en side med parkeringsforbud. Tryk på din side af gaden på kortet, og slå påmindelser til: en besked aftenen før og 30 minutter før det begynder, efter dansk tid, eller læg dem i din kalender. Betalingssider og gratis sider får ingen. På iPhone skal du først føje kortet til din hjemmeskærm.'],
    [/^\. CURB started in San Francisco; the (.+?) map is built on (.+)\.$/, (_, c, x) => `. CURB begyndte i San Francisco; kortet over ${c} er bygget på ${x === 'the City\'s open data' ? 'kommunens åbne data' : x}.`],
    [/^The (City|Council|County)'s holidays([  ]↓|\.)$/, (_, o, e) => `Helligdagene${e}`],
    [/^The (City|Council|County)'s page([  ]↗)?$/, (_, o, e) => `Kommunens side${e || ''}`],
    [/^The (City|Council|County)'s own page on it:$/, 'Kommunens egen side om det:'], [/^From the (City|Council|County)'s list:$/, 'Fra kommunens liste:'],
    [/^(\d+) neighborhoods$/, '$1 bydele'], [/^All (\d+) neighborhoods, A to Z$/, 'Alle $1 bydele, A til Å'],
    [/^And ([\d,]+) blocks? outside these neighborhoods:$/, (_, n) => `Og ${num(n)} ${n === '1' ? 'strækning' : 'strækninger'} uden for disse bydele:`],
    [/^Each block on the map, by neighborhood, with its cross streets and each side's rule and hours:$/, 'Hver strækning på kortet, efter bydel, med tværgaderne og hver sides regel og tider:'],
    [/^Each block on the map, with its cross streets and each side's rule and hours:$/, 'Hver strækning på kortet, med tværgaderne og hver sides regel og tider:'],
    [/^([\d,]+) blocks?$/, (_, n) => `${num(n)} ${n === '1' ? 'strækning' : 'strækninger'}`], [/^(\d{1,3}(?:,\d{3})+)$/, (_, n) => num(n)],
    [/^Open the (.+) map →$/, 'Åbn kortet over $1 →'], [/^Open (.+) on the map →$/, 'Åbn $1 på kortet →'],
    [/^License: (.+?)(?: · fetched (\w{3}) (\d{1,2}), (\d{4}))?$/, (_, l, m, d, y) => `Licens: ${EXACT[l] || l}${m ? ` · hentet ${d}. ${MON[m] || m} ${y}` : ''}`],
    [/^(\w{3}) (\d{1,2}), (\d{4})$/, (_, m, d, y) => (MON[m] ? `${d}. ${MON[m]} ${y}` : `${m} ${d}, ${y}`)],
    [/^Data: (.+?) open data$/, (_, x) => `Data: ${x === 'the City\'s' ? 'kommunens' : /s$/.test(x) ? x : x.replace(/'s$/, '') + 's'} åbne data`],
    // the street pages: "Indre By parking rules", "699 blocks on 235 streets in Indre By are on the map. …", "699 blocks · 235 streets"
    [/^([\d,]+) blocks? on ([\d,]+) streets?(?: \(streets (.+?) to (.+?)\))? in (.+?) are on the map\. Every one is below, street by street: the cross streets, then each side's rule and hours\.(.*)$/,
      (_, b, n, a, z, h, rest) => `${num(b)} ${b === '1' ? 'strækning' : 'strækninger'} på ${num(n)} ${n === '1' ? 'gade' : 'gader'}${a ? ` (gader ${a} til ${z})` : ''} i ${h} er på kortet. Du finder dem alle herunder, gade for gade: tværgaderne, så hver sides regel og tider.${ticketWords(rest)}`],
    [/^([\d,]+) blocks in (.+?) are on the map\. Pick a neighborhood for every street in it, block by block, with each side's rule and hours\.(.*)$/,
      (_, b, c, rest) => `${num(b)} strækninger i ${c} er på kortet. Vælg en bydel for alle dens gader, strækning for strækning, med hver sides regel og tider.${ticketWords(rest)}`],
    [/^These blocks are on the map but in no neighborhood page(?:: (.+?))?\. Every one is below, street by street\.(.*)$/, (_, w, rest) => `Disse strækninger er på kortet, men har ingen bydelsside. Du finder dem alle herunder, gade for gade.${ticketWords(rest)}`],
    [/^([\d,]+) blocks? · ([\d,]+) streets?$/, (_, b, n) => `${num(b)} ${b === '1' ? 'strækning' : 'strækninger'} · ${num(n)} ${n === '1' ? 'gade' : 'gader'}`],
    [/^Schedules from (.+), as CURB's map has them \(built (\w{3}) (\d{1,2}), (\d{4})\)\.$/,
      (_, x, m, d, y) => `Reglerne fra ${x === 'the City\'s open data' ? 'kommunens åbne data' : x}, som CURBs kort har dem (bygget ${d}. ${MON[m] || m} ${y}).`],
    [/^The rule in (.+)\.$/, 'Reglen i $1.'], [/^Neighborhoods around (.+)\.$/, 'Bydele omkring $1.'], [/^Streets (.+) to (.+)$/, 'Gader $1 til $2'],
    [/^Nos\. (\d+) to (\d+)$/, 'Nr. $1–$2'], [/^No\. (\d+)$/, 'Nr. $1'],
    [new RegExp(`^(${SIDES}) side:$`), (_, s) => sideDa(s) + ':'], [/^(Odd|Even) side:$/, (_, x) => (x === 'Odd' ? 'Ulige side' : 'Lige side') + ':'],
    [/^Know where to park in (.+?), block by block, from public open data\. CURB started in San Francisco\.$/, 'Ved, hvor du må parkere i $1, strækning for strækning, fra åbne data. CURB begyndte i San Francisco.'],
    [/^Know where to park in (.+)$/, 'Ved, hvor du må parkere i $1'],
    [/^The posted street sign is always the source of truth: temporary signs (?:&|and) holidays override everything here\. Free (?:&|and) open source \(MIT\), no accounts, no ads, no cookies\. Built on public data from (.+)\.$/,
      'Skiltet på stedet er altid det, der gælder: midlertidige skilte og helligdage går forud for alt her. Gratis og åben kildekode (MIT), ingen konti, ingen reklamer, ingen cookies. Bygget på åbne data fra $1.'],
    // what a holiday does to a city's paid curbs and no parking hours (city-pages.mjs kindsHolidays), and today's line (its script)
    [/^At a paid curb, in the hours it posts: tap your curb on the map for them\.(.*)$/, (_, rest) => 'På en betalingsside, i de tider skiltet viser: tryk på din side af gaden på kortet for at se dem.' + holWords(rest)],
    [/^The (City|Council|County) names no holidays, so CURB's colors and alerts keep the rules on holidays too\. The posted sign has the final word\.$/,
      'Kommunen har ingen helligdage for parkering, så CURBs farver og påmindelser holder også reglerne på helligdage. Skiltet på stedet har det sidste ord.'],
    [/^Every rule here runs on holidays too, so a holiday changes nothing on the map\.$/, 'Alle regler her gælder også på helligdage, så en helligdag ændrer intet på kortet.'],
    [/^Today, (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), is not a holiday: paid curbs charge in their posted hours\. Tap your curb on the map for its hours\.$/,
      (_, w, m, d) => `I dag, ${DAY_LONG[w]} d. ${d}. ${MONTH[m]}, er ikke en helligdag: betalingssiderne koster penge i de tider, skiltet viser. Tryk på din side af gaden på kortet for at se tiderne.`],
    [/^Today is (.+?): (.+)$/, (_, h, x) => `I dag er det ${HOLIDAY[h] || h}: ${x.replace('most paid curbs are free.', 'de fleste betalingssider er gratis.').replace('paid curbs are free.', 'betalingssiderne er gratis.')
      .replace('paid curbs charge as usual.', 'betalingssiderne koster penge som altid.').replace('No parking hours are off too.', 'Parkeringsforbuddene gælder heller ikke.')
      .replace('No parking hours still apply.', 'Parkeringsforbuddene gælder stadig.').replace('Some no parking hours still apply.', 'Nogle parkeringsforbud gælder stadig.')}`],
    MONEY,
    // ---- a no parking rule and its hours (index.html isBanRow, relPhrase); before the general rules ----
    [/^around (.+)$/, (_, t) => 'omkring kl. ' + en24(t)],
    [/^No parking now · until (.+)$/, (_, t) => 'Parkering forbudt nu · til kl. ' + en24(t)],
    [/^Sweeping now · until (.+)$/, (_, t) => 'Forbud nu · til kl. ' + en24(t)],
    [/^No parking ((?:midnight|\d{1,2}(?::\d{2})?(?: ?[AP]M)?) to [^·]+)$/, 'Parkering forbudt $1'],
    [/^No parking until (.+)$/, (_, t) => 'Parkering forbudt til kl. ' + en24(t)],
    // the sheet's head while a rule is on: "Until 9AM" → "Til kl. 9"
    [/^Until (\d.*|midnight|noon)$/, (_, t) => 'Til kl. ' + en24(t)],
    // a time limited side while its limit holds: "Free for 3 hours" over "Until 2:40PM", or "Until Wed 8AM" when the stay outlasts its
    // hours; the parking timer's first chip, "3 hr limit"
    [/^Free for (\d+) (hours?|min)$/, (_, n, u) => `Gratis i ${n} ${u === 'min' ? 'min.' : n === '1' ? 'time' : 'timer'}`],
    [new RegExp(`^Until (${DOWS}) (\\d{1,2})(?::(\\d{2}))?(AM|PM)$`), (_, d, h, m, ap) => `Til ${DOW[d]} kl. ${h24(h, m, ap)}`],
    [/^(\d+) hr limit$/, 'tidsgrænse $1 t.'], [/^(\d+) min limit$/, 'tidsgrænse $1 min.'],
    // the car pill and its label: "Move by Tue 7AM", "Your car: move by Tue 7AM, in 3 days. Open its side"
    [/^Move by /, 'Flyt før '], [/^(Your car|The car): /, (_, w) => (w === 'Your car' ? 'Din bil' : 'Bilen') + ': '], [/\bmove by /, 'flyt før '], [/\. Open its side$/, '. Åbn den side'],
    // while the side's window is on: "Your car: no parking now. Open its side" ("Sweeping now" is "Forbud nu" on the pill)
    [/\bsweeping now\b/, 'forbud nu'], [/\bno parking now\b/, 'parkering forbudt nu'],
    [/ · no parking (.+), (tonight|now|today|tomorrow|tomorrow night)$/, (_, h, w) => ` · parkering forbudt ${h}, ${WHEN[w]}`],
    [/ · both sides$/, ' · begge sider'], [/ · where you are$/, ' · hvor du er'], [/ · across the street$/, ' · på den anden side'],
    [new RegExp(`(^|; )No parking (?=(?:${DOWS}) )`, 'g'), '$1Parkering forbudt '],
    [/\bno parking every night\b/g, 'parkering forbudt hver nat'], [/\bno parking every day\b/g, 'parkering forbudt hver dag'],
    [/\bpermit holders only\b/g, 'kun med licens'], [/\bno parking\b/g, 'parkering forbudt'],
    // the "I moved my car" banner (index.html movedBanner; the push's are lib/notify-core.js movedCopyDa)
    [/^Got it\. No more alerts for (.+?) this\ssweep\.(?= |$)/, 'Modtaget. Ikke flere påmindelser for $1 denne gang.'],
    [/^You're\sset\.(?= |$)/, 'Klart.'], [/ Next sweep: /, ' Næste forbud: '], [/^Undone\. Alerts stay on for (.+)\.$/, 'Fortrudt. Påmindelserne bliver ved for $1.'],
    [/\byour block\b/, 'din gade'], [/\bthis block\b/, 'denne strækning'],
    // the sheet's alert button and the lines under it: "5 of 5 alerts in use", "On · normal", "Also on for …"
    [/^(\d+) of (\d+) alerts in use$/, '$1 af $2 påmindelser i brug'], [/^On · (light|normal|intense)$/, (_, l) => 'Til · ' + { light: 'let', normal: 'normal', intense: 'intens' }[l]],
    [/^You can have alerts on for (\d+) curbs at a time\. To add this one, open one of them and turn its alerts off\.$/,
      'Du kan have påmindelser på $1 gader ad gangen. Åbn en af dem, og slå dens påmindelser fra for at tilføje denne.'],
    [/^Also on for /, 'Også slået til for '], [/\. Turn one of them off on its sheet to add this curb\.$/, '. Slå en af dem fra på dens kort for at tilføje denne side.'],
    // the parking timer's toasts: "Timer set: ends 3:40 PM. We'll ping you about 10 minutes before."
    [/^Timer set: ends /, 'Uret er sat: udløber '], [/^Timer extended: ends /, 'Uret er forlænget: udløber '], [/^Timer moved here: ends /, 'Uret er flyttet hertil: udløber '],
    [/\. We'll ping you about 10 minutes before\.$/, '. Vi giver dig besked ca. 10 minutter før.'],
    [/^<1 hr$/, 'under 1 t.'], [/^Timer · paid until$/, 'Ur · betalt til'], [/^Ends (.+)$/, (_, t) => 'Udløber kl. ' + en24(t)], [/\bin under a minute\b/g, 'om under et minut'],
    [/^Starting one here replaces your timer on (.+), which ends (.+)\.$/, 'Et nyt ur her erstatter dit ur på $1, som udløber $2.'],
    // the day filter's toasts: "No Wed sweeping on these blocks. Tap "All" to reset."
    [new RegExp(`^No (${DOWS}) sweeping on these blocks\\. Tap "All" to reset\\.$`), (_, d) => `Intet forbud ${DOW[d]} på disse strækninger. Tryk på »Alle« for at nulstille.`],
    [new RegExp(`^Nothing matches the (${DOWS}) filter with curb colors hidden\\. Reset the legend or tap "All"\\.$`),
      (_, d) => `Intet passer med filteret ${DOW[d]}, når farverne er skjult. Nulstil signaturforklaringen, eller tryk på »Alle«.`],
    // the bottom bar: "Wed Nov 11 · 7° · Tap a curb for its rules"
    [/ · Tap a curb for its rules$/, ' · Tryk på en side af gaden for at se reglerne'],
    // texts that leave the page (CURB_DA.text): a calendar event's title, the share texts ("Gothersgade (A to B): no parking Mon 7 to
    // 9 AM", "I parked on Gothersgade (A to B), Odd side. Next sweep Mon 12/21, 7 AM.")
    [/^🧹 Move car: street sweeping \((.+)\)$/, '🚗 Flyt bilen: parkeringsforbud ($1)'],
    [/\(([^()]+?) to ([^()]+)\)(?=[:,.]|$)/, '($1 – $2)'], [/^I parked on /, 'Jeg parkerede på '], [/ Next sweep /, ' Næste forbud '],
    [new RegExp(`, (${SIDES}) side(?: side)?\\.`), (_, s) => `, ${sideDa(s, true)}.`], [/, (Odd|Even) side\./, (_, s) => `, ${s === 'Odd' ? 'den ulige side' : 'den lige side'}.`],
    // the hover card's side line and the share text: "Odd side · no parking MON 7AM to 9AM"
    [new RegExp(`\\bsweeps (?=(?:${DOWS}|${DOWS.toUpperCase()})\\b)`, 'g'), 'forbud '],
    // ---- nights: a window from midnight is named by its night, "natten til ons." (the English "Tue night") ----
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2}) → (?:${DOWS}) (\\d{1,2})(?::(\\d{2}))?(AM|PM)? to (\\d{1,2})(?::(\\d{2}))? ?(AM|PM)\\b`, 'g'),
      (_, d, mo, da, a, b, x, c, e, y) => `natten til${NB}${nextDow(d)} ${nextDate(+mo, +da)}, kl. ${win(a, b, x || y, c, e, y)}`],
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, mo, da) => `natten til${NB}${nextDow(d)} ${nextDate(+mo, +da)}`],
    [new RegExp(`\\b(${DOWS}) night\\b`, 'g'), (_, d) => `natten til${NB}${nextDow(d)}`],
    // ---- the clock ----
    // a day and one time alone, the sheet's big head and the other side's fact: "Tue 9AM" → "tirs. kl. 9"
    [new RegExp(`^(${DOWS}) (\\d{1,2})(?::(\\d{2}))?(AM|PM)$`), (_, d, h, m, ap) => `${DOW[d]} kl. ${h24(h, m, ap)}`],
    // sign badges, uppercase: "8 TO 22" (a paid badge on a 24 h clock), "7 TO 9AM", "7AM TO 9AM"
    [/^(\d{1,2}(?::\d{2})?) TO (\d{1,2}(?::\d{2})?)$/, (_, a, b) => a.replace(':', '.') + '–' + b.replace(':', '.')],
    [/\b(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, x, c, d, y) => win(a, b, x, c, d, y)],
    [/\b(SUN|MON|TUE|WED|THU|FRI|SAT)\b/g, (_, d) => DOW_UP[d]],
    // windows: "8AM to 4PM", "12 to 6 AM", the card's "7 to 9AM" (one AM or PM for both hours), "midnight to 7 AM"
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM) to (\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, a, b, x, c, d, y) => win(a, b, x, c, d, y)],
    [/\b(\d{1,2})(?::(\d{2}))? to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\bmidnight to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, c, d, ap) => '0–' + h24(c, d, ap, true)],
    [/\buntil midnight\b/g, 'til midnat'], [/\bmidnight\b/g, 'midnat'], [/\bnoon\b/g, 'kl. 12'],
    // a time alone: "~9 PM" → "omkring kl. 21", "6AM" → "kl. 6"
    [/~(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, h, m, ap) => 'omkring kl. ' + h24(h, m, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, h, m, ap) => 'kl. ' + h24(h, m, ap)],
    // ---- a season and listed dates: "November 1 to May 15" → "1. november–15. maj", "on May 5 and 19, Jun 2" → "5. og 19. maj, 2. jun." ----
    [new RegExp(`^Swept (${MONTHS_RE})(?: (\\d{1,2}))? to (${MONTHS_RE})(?: (\\d{1,2}))?\\.`), (_, a, d1, b, d2) => `Gælder ${d1 ? d1 + '. ' : ''}${MONTH[a]}–${d2 ? d2 + '. ' : ''}${MONTH[b]}.`],
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2}) to (${MONTHS_RE}) (\\d{1,2})\\b`, 'g'), (_, a, d1, b, d2) => `${d1}. ${MONTH[a]}–${d2}. ${MONTH[b]}`],
    [new RegExp(`\\b(${MONTHS_RE}) to (${MONTHS_RE})\\b`, 'g'), (_, a, b) => `${MONTH[a]}–${MONTH[b]}`],
    [new RegExp(`\\b(${MONS}) ((?:\\d{1,2}, )*\\d{1,2} and \\d{1,2})\\b`, 'g'), (_, m, ds) => ds.split(/, | and /).map((d) => d + '.').join(', ').replace(/, (\d+\.)$/, ' og $1') + ' ' + MON[m]],
    [/(\d) on (?=\d)/g, '$1 d. '],
    [new RegExp(`\\bnext (?=(?:${DOWS})\\b)`, 'g'), 'næste: '],
    [new RegExp(`\\b([Nn])o sweeping until (${MONTHS_RE})\\b`, 'g'), (_, n, m) => (n === 'N' ? 'Intet' : 'intet') + ' forbud før ' + MONTH[m]],
    [new RegExp(`^(${MONTHS_RE})$`), (_, m) => MONTH[m]], [/^(Jan|Feb|Aug|Sept|Oct|Nov|Dec)$/, (_, m) => MON[m]],
    // ---- dates, day first: "Sun Oct 18" → "søn. 18. okt.", "Tue 10/20" → "tirs. 20/10", "NOV 2" → "2. NOV." ----
    [new RegExp(`\\b(${DOWS}) (${MONS}) (\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + '. ' + MON[m]],
    [new RegExp(`\\b(${DOWS}) (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + '/' + m],
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2}), (\\d{4})\\b`, 'g'), (_, m, d, y) => d + '. ' + MONTH[m] + ' ' + y],
    [new RegExp(`\\b(${MONS}) (\\d{1,2})\\b`, 'g'), (_, m, n) => n + '. ' + MON[m]],
    [new RegExp(`\\b(${MONS.toUpperCase()}) (\\d{1,2})\\b`, 'g'), (_, m, n) => n + '. ' + MON[m[0] + m.slice(1).toLowerCase()].toUpperCase()],
    [new RegExp(`\\b(${DOWS})\\b`, 'g'), (_, d) => DOW[d]],
    [/\b(man\.|tirs\.|ons\.|tors\.|fre\.|lør\.|søn\.) to (man\.|tirs\.|ons\.|tors\.|fre\.|lør\.|søn\.)/g, '$1–$2'],
    [/\bToday\b/g, 'I dag'],
    // the dates after a listed one: "then Jun 3 and Jun 17" (already "3. jun." by now)
    [/^then (.+) and (.+)$/, 'derefter $1 og $2'], [/^then /, 'derefter '],
    // ---- countdowns and frequency ----
    [/\bin <1 hr\b/g, 'om under en time'], [/\bin (\d+) hr\b/g, 'om $1 t.'], [/\bin (\d+) days\b/g, 'om $1 dage'], [/\bin (\d+) min\b/g, 'om $1 min.'],
    [/\btomorrow night\b/g, 'i morgen nat'], [/\btonight\b/g, 'i nat'], [/\btomorrow\b/g, 'i morgen'], [/\btoday\b/g, 'i dag'],
    [/ · now$/, ' · nu'],
    // the same countdowns alone, as the card's fact values under "In" and "Ends in": "6 days", "21 hr", "2 hr 5 min"
    [/^(\d+) hr (\d+) min$/, '$1 t. $2 min.'], [/^(\d+) hr\b/, '$1 t.'], [/^(\d+) days$/, '$1 dage'], [/^1 day$/, '1 dag'], [/\b(\d+) hr\b/g, '$1 t.'],
    [/\bevery week\b/g, 'hver uge'], [/\bevery night\b/g, 'hver nat'], [/\bevery day\b/g, 'hver dag'], [/ & /g, ' og '],
    // the street pages' side words (city-hoods.mjs): "Paid every day all day, also on holidays", "No parking Mon to Fri 7 to 9 AM"
    [/^Paid (?=\S)/, 'Betaling '], [/^Time limit (?=\S)/, 'Tidsbegrænset '], [/, also on holidays\b/g, ', også på helligdage'], [/^Every day /, 'Alle dage '], [/\bEvery day\b/g, 'Alle dage'], [/\ball day\b/g, 'hele døgnet'],
    // sides: "Odd side", "Switch to the North side", "North · every week"
    [/^Switch to the (.+?) side$/, (_, s) => { const b = s.replace(/ side$/, '');
      return b === 'other' ? 'Skift til den anden side' : 'Skift til ' + (SIDE[b] ? sideDa(b, true) : b === 'Odd' ? 'den ulige side' : b === 'Even' ? 'den lige side' : b.toLowerCase()); }],
    [/^(Odd|Even|Left|Right) side\b/, (_, s) => ({ Odd: 'Ulige side', Even: 'Lige side', Left: 'Venstre side', Right: 'Højre side' })[s]],
    [/\((Odd|Even)\sside\)/g, (_, s) => (s === 'Odd' ? '(ulige side)' : '(lige side)')], [new RegExp(`\\((${SIDES})\\sside\\)`, 'g'), (_, s) => `(${sideDa(s, true)})`],
    [new RegExp(`\\b(${SIDES})\\sside(?:\\sside)?\\b`, 'g'), (m, s, at, str) => sideDa(s, !(at === 0 || /[·:]\s*$/.test(str.slice(0, at))))],
    [new RegExp(`^(${SIDES})( ·|$)`), (_, s, rest) => sideDa(s) + rest],
    // house numbers and cross streets: "500 to 555", "· Gothersgade to Borgergade"
    [/^(\d+) to (\d+)$/, '$1–$2'], [/^· (.+) to (.+)$/, '· $1 – $2'],
    // the alerts panel: "1 of 5", "Next sweep …", "Where you parked: …", "Pings you …"
    [/^(\d+) of (\d+)$/, '$1 af $2'], [/^Next sweep /, 'Næste forbud '], [/^Where you parked: /, 'Hvor du parkerede: '], [/^Pings you /, 'Giver dig besked '],
    [/ and (?=\d|man\.|tirs\.|ons\.|tors\.|fre\.|lør\.|søn\.|i morgen|natten)/g, ' og '],
    // a block's cross streets on the street pages, "Gothersgade to Borgergade": two street names, capitalized
    [/^At ([A-ZÆØÅ'].*)$/, 'Ved $1'], [/^([A-ZÆØÅÉ0-9'][^()·,;\d]*?) to ([A-ZÆØÅÉ0-9'][^()·,;\d]*)$/, '$1 – $2'],
  ];
  // last, on every text: a number and its unit never part at the end of a line ("510 kr.", "3 t.", "45 min."), and a range of
  // hours stays whole ("8–22": the en dash is a break point)
  const TYPESET = [[/(\d) (kr\.|t\.|min\.|dage|dag|timer|time)(?=\s|$|[,.;:)])/g, `$1${NB}$2`], [/(\d)–(\d)/g, '$1⁠–⁠$2'], [/\b(kr|min|t)\.\./g, '$1.']];
  const WHEN = { tonight: 'i nat', now: 'nu', today: 'i dag', tomorrow: 'i morgen', 'tomorrow night': 'i morgen nat' };
  // what a holiday does to a city's paid curbs and no parking hours (city-pages.mjs kindsHolidays), sentence by sentence
  const holWords = (x) => x.replace(/ Paid curbs are free on the (?:City|Council|County)'s holidays\./, ' På kommunens helligdage er betalingsparkering gratis.')
    .replace(/ Most paid curbs are free on the (?:City|Council|County)'s holidays\./, ' På kommunens helligdage er de fleste betalingssider gratis.')
    .replace(' Paid curbs charge on holidays too.', ' Betalingssiderne koster også penge på helligdage.').replace(' No parking hours stop on them.', ' Parkeringsforbuddene gælder ikke på dem.')
    .replace(' No parking hours still apply on them.', ' Parkeringsforbuddene gælder også på dem.').replace(' Some no parking hours still apply on them.', ' Nogle parkeringsforbud gælder også på dem.');
  // a street page's last words on tickets (city-hoods.mjs): " A ticket is DKK 510, and on some streets the car can be towed."
  const ticketWords = (rest) => {
    const m = /^ A ticket is (DKK \d{1,3}(?:,\d{3})*)(,? and (?:on some streets )?the car can be towed)?\.$/.exec(rest || '');
    if (!m) return rest || '';
    return ` En P-afgift er på ${m[1].replace(MONEY[0], MONEY[1])}${m[2] ? (/some streets/.test(m[2]) ? ', og nogle steder kan bilen blive fjernet' : ', og bilen kan blive fjernet') : ''}.`;
  };

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // `next`: the text beside it (the card's fact "In" over a month is "I": "I maj"); `fact`: it is a fact's label (FACT first)
  function da(text, next, fact) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    const key = core.replace(/ /g, ' ');   // the page keeps a last word on its line with a no-break space ("leave the&nbsp;car.")
    let s;
    if (core === 'In' && new RegExp(`^(${MONTHS_RE}|${Object.values(MONTH).join('|')}|${Object.keys(MON).join('|')})$`, 'i').test(String(next || '').trim())) s = 'I';
    else if (fact && has(FACT, core)) s = FACT[core];
    else if (has(EXACT, core)) s = EXACT[core];
    else if (has(EXACT, key)) s = EXACT[key];
    else {
      s = core;
      for (const [en, w] of PHRASES) if (s.includes(en)) s = s.split(en).join(w);
      for (const [re, rep] of RULES) s = s.replace(re, rep);
    }
    for (const [re, rep] of TYPESET) s = s.replace(re, rep);
    return lead + s + tail;
  }
  const skip = (el) => !el || el.closest('script,style,noscript,.leaflet-tile-pane,[data-no-i18n]');
  const done = new WeakMap();   // node → the Danish it was given, so a re-render of the same text is translated again
  function translateText(n) {
    if (skip(n.parentElement)) return;
    if (done.get(n) === n.data) return;
    const fl = n.parentElement.classList.contains('fl') && n.parentElement.nextElementSibling;   // the card's fact label, and its value
    const t = da(n.data, fl ? fl.textContent : '', n.parentElement.classList.contains('fl'));
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      // (set only when it changes: setting an attribute to the value it has is a mutation too, which wakes the observer again)
      if (v && has(ATTR, v.trim())) { if (ATTR[v.trim()] !== v) el.setAttribute(a, ATTR[v.trim()]); }
      // labels built with a value ("Switch to the East side", "Your car: …") go through the rules; any other label is left as it is
      else if (v && /\b(side|block|curb|parked|car|Pickup|Van|Taxi|Convertible|wagon|map|Map)\b/.test(v)) { const t = da(v); if (t !== v) el.setAttribute(a, t); }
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
    if (fixed()) return 'da';
    let v = ''; try { v = localStorage.getItem('curbLang') || ''; } catch (_) {}
    if (v === 'da' || v === 'en') return v;
    // Danish by default, as the French pages are French (owner pick 2026-12-13): English only for a browser whose first
    // language is English. Never the IP: it says where someone is, not what they read.
    return /^en\b/i.test(navigator.language || '') ? 'en' : 'da';
  }
  function setLang(v) {
    try { localStorage.setItem('curbLang', v); } catch (_) {}
    if (fixed()) { const a = document.querySelector('link[rel="alternate"][hreflang="en"]'); location.href = a ? new URL(a.href).pathname : '/'; return; }   // its path: the page's own origin, never curb.guide from a preview
    location.reload();
  }
  let on = false;

  // the city's own sentences, [english, danish], longest first (so a sentence wins over a word inside it)
  function addPhrases(words) {
    for (const [en, w] of words || []) if (en && w && !PHRASES.some(([e]) => e === en)) PHRASES.push([en, w]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);
  }
  // `opts.read`: a readable page (/<id>/about, /<id>/n), whose language item is a link by its breadcrumb, and whose title and
  // description are read in Danish too
  function startI18n(words, opts = {}) {
    addPhrases(words);
    on = langOf() === 'da';
    if (on) document.documentElement.lang = 'da';
    const run = () => {
      // the ⓘ menu's language item names the other language, in that language
      const item = document.getElementById('imLang');
      if (item) {
        const b = item.querySelector('.im-tx b'), s = item.querySelector('.im-tx small');
        if (b) b.textContent = on ? 'English' : 'Dansk';
        if (s) s.textContent = on ? 'See the map in English' : 'Se kortet på dansk';
        item.onclick = () => setLang(on ? 'en' : 'da');
      }
      if (opts.read) {
        const crumbs = document.querySelector('.crumbs');
        if (crumbs && !document.getElementById('langLink')) {
          const a = document.createElement('a');
          a.id = 'langLink'; a.href = '#'; a.lang = on ? 'en' : 'da'; a.setAttribute('data-no-i18n', '');
          a.textContent = on ? 'In English' : 'På dansk'; a.style.marginLeft = 'auto';
          a.onclick = (e) => { e.preventDefault(); setLang(on ? 'en' : 'da'); };
          crumbs.appendChild(a);
        }
      }
      if (!on) return;
      if (opts.read) {
        document.title = da(document.title.replace(/ \| CURB$/, '')) + ' | CURB';
        const d = document.querySelector('meta[name="description"]'); if (d) d.setAttribute('content', da(d.getAttribute('content')));
      }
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

  // The page's texts that never reach the screen's DOM (the share sheet, a calendar event), in Danish while the page is
  const text = (t) => (on ? da(String(t)) : t);
  const api = { da, startI18n, addPhrases, text, on: () => on, now: () => new Date() };
  Object.assign(root, { CURB_DA: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
