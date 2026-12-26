/* CURB · Swedish on a city page that offers it (Stockholm: city.json `languages`, scripts/cities/city-page.mjs), and on its
   readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs). Built like lib/i18n-fr.js: the page is built in
   English from index.html, and this layer translates what it shows, text and labels, once the page has drawn and then as it
   changes (a MutationObserver). Fixed strings come from EXACT, sentences inside longer text from PHRASES (the city's own
   words are added by the page), and the phrases the page builds (times, dates, countdowns, sides, weeks) from RULES.
   The words are the ones Stockholm's signs and the City use: servicetid (the hours a street is cleaned, a parking ban),
   servicedag, felparkeringsavgift, flyttas; the 24 hour clock ("0–6", "8–16", "kl. 21") and dates day first ("ons 16 dec",
   "16/12"). A night window is named by the night it falls in, as CURB's English names it by the night before ("Tue night
   12/15 → Wed 12 to 6 AM"): "natten mot ons 16/12, kl. 0–6", which no Swede reads as Wednesday evening.
   The map's tiles and curb lines are left alone. Switching language reloads the page (the ⓘ menu's language item, or the
   link on a readable page); the choice is kept in localStorage (curbLang, shared with the French and Spanish pages), else
   the page is in Swedish unless the browser's first language is English (the French pages' rule, owner pick 2026-12-13).
   A city whose City calls its rule otherwise passes its words (city.json words_sv.terms, startI18n's `terms`): Malmö's
   miljöparkering, its ban once a month, where Stockholm says servicetid, put in after every rule in the case written there,
   and a short word for the card's fact label (words_sv.fact, `fact`: "Städning"). */
(function (root) {
  'use strict';
  const DOWS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DOW = { Sun: 'sön', Mon: 'mån', Tue: 'tis', Wed: 'ons', Thu: 'tors', Fri: 'fre', Sat: 'lör' };
  // the sign badges, in capitals, as Stockholm's signs abbreviate the day ("Onsd 0-6", "Torsd 0-6", "Månd 0-6": read in Street View)
  const DOW_UP = { SUN: 'SÖND', MON: 'MÅND', TUE: 'TISD', WED: 'ONSD', THU: 'TORSD', FRI: 'FRED', SAT: 'LÖRD' };
  const DAY_LONG = { Sunday: 'söndag', Monday: 'måndag', Tuesday: 'tisdag', Wednesday: 'onsdag', Thursday: 'torsdag', Friday: 'fredag', Saturday: 'lördag' };
  const DAYS_PL = { Sunday: 'söndagar', Monday: 'måndagar', Tuesday: 'tisdagar', Wednesday: 'onsdagar', Thursday: 'torsdagar', Friday: 'fredagar', Saturday: 'lördagar' };
  const MON = { Jan: 'jan', Feb: 'feb', Mar: 'mars', Apr: 'apr', May: 'maj', Jun: 'juni', Jul: 'juli', Aug: 'aug', Sep: 'sep', Sept: 'sep', Oct: 'okt', Nov: 'nov', Dec: 'dec' };
  const MONTH = { January: 'januari', February: 'februari', March: 'mars', April: 'april', May: 'maj', June: 'juni', July: 'juli',
    August: 'augusti', September: 'september', October: 'oktober', November: 'november', December: 'december' };
  const SIDE = { Northeast: 'nordöstra', Northwest: 'nordvästra', Southeast: 'sydöstra', Southwest: 'sydvästra', North: 'norra', South: 'södra', East: 'östra', West: 'västra' };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const NB = ' ';
  // 8AM → 8, 4PM → 16, 9:30AM → 9.30 (the Swedish clock: signs and the City's orders write "8-16", "09.00 - 14.00"); a window's
  // end at midnight is 24, as the signs write it ("19-24"), its start 0
  const h24 = (h, m, ap, end) => { let H = (+h % 12) + (/p/i.test(ap) ? 12 : 0); if (end && H === 0 && !+(m || 0)) H = 24; return H + (m && +m ? '.' + m : ''); };
  const win = (a, b, x, c, d, y) => h24(a, b, x) + '–' + h24(c, d, y, true);
  const SIDES = 'Northeast|Northwest|Southeast|Southwest|North|South|East|West';
  const DOWS = DOWS_EN.join('|'), MONS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';
  const MONTHS_RE = Object.keys(MONTH).join('|');

  // The night after `d` ("Mon" → "tis") and the date after month/day (the English writes it month first), in the year it falls:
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
    'Sweep alerts': 'Aviseringar', 'None on yet': 'Inga än', 'How CURB works': 'Så fungerar CURB',
    'Curb colors, sweeping & alerts': 'Färger, servicetider och aviseringar', 'Neighborhoods': 'Stadsdelar',
    'About CURB': 'Om CURB', 'What it does & data sources': 'Vad den gör och varifrån datan kommer', 'Share': 'Dela',
    'Support CURB': 'Stöd CURB', 'Keep it free & ad-free': 'Håll den gratis och reklamfri', 'Cities': 'Städer',
    'CURB in more cities, or ask for yours': 'CURB i fler städer, eller be om din', 'Other cities': 'Andra städer',
    'Rules & holidays': 'Regler och helgdagar', 'Street sweeping maps for': 'Kartor över servicetider i',
    'Feedback': 'Synpunkter', 'Rate': 'Betygsätt', 'Open source': 'Öppen källkod', 'Privacy': 'Integritet',
    'Get the iOS app': 'Hämta iOS-appen', 'CURB on the App Store': 'CURB i App Store',
    'Android beta': 'Android-beta', 'Join on Google Play': 'Gå med på Google Play', 'Android beta: join on Google Play': 'Android-beta: gå med på Google Play',
    // top bar, chips, legend, layers
    'All': 'Alla', 'Layers': 'Lager', 'Map details': 'Kartdetaljer', 'Permit zones': 'Tillståndszoner', 'Loading zones': 'Lastzoner',
    'Meters': 'Parkeringsautomater', 'Beta': 'Beta', 'Truck routes': 'Sopbilens rutter', 'Permit areas': 'Tillståndsområden', 'Truck route': 'Sopbilens rutt',
    'Clear': 'Fritt', 'Soon': 'Snart', 'Now': 'Nu', 'Fine': 'Avgift', 'Soon · within 24h': 'Snart · inom 24 tim', 'Now · under 3h': 'Nu · under 3 tim',
    '· within 24h': '· inom 24 tim', '· under 3h': '· under 3 tim',
    'Find your spot': 'Hitta din plats', 'Tap locate, search a street, or tap the map where you parked.': 'Tryck på Hitta mig, sök en gata eller tryck på kartan där du parkerade.',
    'New here? What CURB does →': 'Ny här? Det här gör CURB →',
    // welcome card
    'A preview': 'En förhandsversion', 'a preview': 'en förhandsversion', ', built on the City\'s open data.': ', byggd på stadens öppna data.', 'clear': 'fritt',
    'sweeps soon': 'servicetid snart', 'move it now': 'flytta bilen nu', 'Show me the map': 'Visa kartan', 'How it works →': 'Så fungerar det →',
    'CURB also maps other cities.': 'CURB finns även i andra städer.', 'See them all →': 'Se alla →',
    'Street cleaning by neighborhood': 'Servicetider per stadsdel', 'Free, no account. Built on': 'Gratis, inget konto. Byggd på', 'Free, no account.': 'Gratis, inget konto.',
    // a calendar event's words (CURB_SV.text: scripts/cities/city-page.mjs)
    'Street sweeping starts now. Move your car.': 'Servicetiden börjar nu. Flytta bilen.', 'Street sweeping starts. Move your car.': 'Servicetiden börjar. Flytta bilen.',
    'Block:': 'Sträcka:', 'Move your car in 30 min': 'Flytta bilen om 30 min',
    '. The posted sign always wins.': '. Skylten på plats gäller alltid.',
    'CURB didn\'t load': 'CURB laddades inte', 'Part of the map didn\'t download. Check your connection and try again.': 'En del av kartan laddades inte ner. Kontrollera anslutningen och försök igen.',
    'Try again': 'Försök igen',
    // iPhone: Home Screen
    'Get sweep alerts': 'Få aviseringar', 'Get the free iPhone app': 'Hämta den kostnadsfria iPhone-appen',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Lägg till kartan på hemskärmen för att få aviseringar på iPhone:',
    'Tap the': 'Tryck på', 'button': 'knappen', 'in Safari\'s toolbar': 'i Safaris verktygsfält', 'Choose': 'Välj', 'Add to Home Screen': 'Lägg till på hemskärmen',
    'Open CURB from its new icon, then tap': 'Öppna CURB från den nya symbolen och tryck sedan på', '🔔 Sweep alerts': '🔔 Aviseringar',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': 'Redan på hemskärmen? Se till att du öppnade den från symbolen (inte Safari) och försök igen.',
    'On this device': 'På den här enheten', 'Add CURB to your Home Screen': 'Lägg till CURB på hemskärmen',
    'Safari on iPhone shows alerts only from a Home Screen web app: tap Share, then Add to Home Screen, and turn alerts on from there.':
      'Safari på iPhone visar aviseringar bara från en webbapp på hemskärmen: tryck på Dela, sedan Lägg till på hemskärmen, och slå på aviseringarna därifrån.',
    // sheet
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'Det här är beskedet för gatukanten. 🔔 Aviseringar påminner dig ungefär 30 min innan servicetiden.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'Det här är beskedet för gatukanten. 🔔 Aviseringar påminner dig ungefär 30 min innan parkeringsförbudet börjar.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you around 9 PM the evening before it starts.': 'Det här är beskedet för gatukanten. 🔔 Aviseringar påminner dig runt kl. 21 kvällen före.',
    'Park until': 'Parkera till', 'Restricted': 'Parkeringsförbud', 'Sweeping now': 'Servicetid nu', 'Posted sign': 'Se skylten',
    'Metered': 'Avgiftsbelagt', 'Calendar': 'Kalender', 'Google Calendar': 'Google Kalender', 'Apple / .ics': 'Apple / .ics', 'Calendar file (.ics)': 'Kalenderfil (.ics)',
    'Turn off alerts': 'Stäng av aviseringar', 'Keep them on': 'Behåll dem', 'Alert style': 'Aviseringsstil', 'Customize ▸': 'Anpassa ▸', 'Intensity': 'Intensitet',
    'Light': 'Lätt', 'Normal': 'Normal', 'Intense': 'Intensiv', 'Voice': 'Ton', 'Cheeky': 'Skämtsam', 'Drill': 'Sergeant', 'Deadpan': 'Torr', 'Send me a test': 'Skicka ett test',
    'Just the heads-up 30 min before': 'Bara påminnelsen 30 min före', 'Night before, morning of + 30 min before': 'Kvällen före, samma morgon + 30 min före',
    'Loud. Urgent. MOVE THE CAR.': 'Högt. Brådskande. FLYTTA BILEN.', 'Dry. The receipts do the talking': 'Torrt. Fakta talar för sig själva',
    // the sheet's footer: "The posted sign wins." (holidays change nothing in Stockholm: the City's service time applies on them too)
    'The': '', 'posted sign': 'Skylten på plats', 'wins. Temporary signs & holidays override.': 'gäller alltid. Tillfälliga skyltar går före.',
    'Data notes ▸': 'Om datan ▸', 'Doesn\'t match the posted sign?': 'Stämmer det inte med skylten?', 'Report a fix →': 'Rapportera ett fel →',
    'Other side': 'Andra sidan', 'STREET CLEANING': 'SERVICETID', 'see posted sign': 'se skylten', 'Odd side': 'Udda sidan', 'Even side': 'Jämna sidan',
    'Sweep alerts are on': 'Aviseringar är på', '✓ Alerts on': '✓ Aviseringar på', 'Curbside': 'Gatukant', 'This block': 'Sträckan',
    // the card's facts (label over value), its schedule heading and its share button; the bottom bar's day button
    'Sweeps': 'Servicetid', 'In': 'Om', 'When': 'När', 'Ends in': 'Slutar om', 'Other sides': 'Andra sidor', 'Schedule': 'Schema',
    // off season (a sweep past its season's break): "No sweeping until" over "May"
    'No sweeping until': 'Ingen servicetid förrän',
    'Share this block': 'Dela sträckan', 'Any day': 'Alla dagar', 'Click for details & alerts': 'Klicka för detaljer och aviseringar',
    // a holiday's card (never in Stockholm, whose service time applies on holidays) and a listed date's badge
    'City holiday': 'Helgdag', 'No street sweeping': 'Ingen servicetid', 'No parking rule off': 'Parkeringsförbudet gäller inte', 'NO MORE DATES': 'INGA FLER DATUM',
    'the last date posted': 'det sista angivna datumet',
    // alerts panel
    'Your curbs': 'Dina gatukanter', 'No alerts on yet.': 'Inga aviseringar än.', 'Tap the curb where you parked, then': 'Tryck på gatukanten där du parkerade och sedan på',
    '. You can have alerts on for up to 5 curbs.': '. Du kan ha aviseringar för upp till 5 gatukanter.', 'Night before + 30 min before': 'Kvällen före + 30 min före',
    'Warm, funny, on your side': 'Varm, rolig, på din sida', 'Not getting alerts? ▸': 'Får du inga aviseringar? ▸',
    'Allow notifications for curb.guide in this browser\'s site settings.': 'Tillåt notiser för curb.guide i webbläsarens webbplatsinställningar.',
    'A Focus or Do Not Disturb mode holds alerts back.': 'Fokusläget eller Stör ej håller tillbaka aviseringarna.',
    'Send yourself a test above. It should arrive within a few seconds.': 'Skicka ett test ovan. Det bör komma inom några sekunder.',
    'Show on map': 'Visa på kartan', 'Turn off': 'Stäng av', 'Turn off all': 'Stäng av alla', 'No sweep coming up here.': 'Ingen servicetid på gång här.',
    'Loading the schedule…': 'Laddar schemat…',
    // "I moved my car" (a push's button, then the page's banner)
    'I moved my car': 'Jag har flyttat bilen', 'Moved your car?': 'Har du flyttat bilen?', 'Saving…': 'Sparar…', 'Undoing…': 'Ångrar…', 'Undo': 'Ångra',
    'Parking spot cleared. CURB will alert you where you park next.': 'Parkeringsplatsen är borttagen. CURB aviserar dig där du parkerar nästa gång.',
    'That sweep is over. Alerts stay on for the next one.': 'Den servicetiden är över. Aviseringarna är kvar till nästa.',
    'Alerts aren\'t on for this curb anymore.': 'Aviseringarna är inte längre på för den här gatukanten.',
    'Couldn\'t reach CURB. Try again.': 'Kunde inte nå CURB. Försök igen.', 'Turn notifications on for CURB in Settings, then try again.': 'Slå på notiser för CURB i Inställningar och försök igen.',
    // the parking timer (lib/curb-timer.js, index.html timerHtml) and its row in the alerts panel
    'Parking timer': 'Parkeringstimer', 'Start one ▸': 'Starta en ▸', 'Start a timer': 'Starta en timer', 'Timer': 'Timer',
    'We\'ll ping you about 10 minutes before it ends': 'Vi påminner dig ungefär 10 minuter innan den går ut',
    'We\'ll ping you about 10 minutes before it ends.': 'Vi påminner dig ungefär 10 minuter innan den går ut.',
    'Pings you about 10 minutes before it ends': 'Påminner dig ungefär 10 minuter innan den går ut',
    'Paid until': 'Betalt till', 'Start': 'Starta', 'Stop': 'Stoppa', '+30 min': '+30 min', 'Timer stopped.': 'Timern är stoppad.',
    'Couldn\'t save the timer, try again.': 'Kunde inte spara timern, försök igen.', 'Couldn\'t stop the timer, try again.': 'Kunde inte stoppa timern, försök igen.',
    'Pick the time your meter runs out.': 'Välj tiden när din parkering går ut.', 'Allow notifications to get the timer\'s ping.': 'Tillåt notiser för att få timerns påminnelse.',
    'Allow notifications for CURB in Settings to get the timer\'s ping.': 'Tillåt notiser för CURB i Inställningar för att få timerns påminnelse.',
    'All alerts off.': 'Alla aviseringar är avstängda.', 'All alerts and your timer are off.': 'Alla aviseringar och din timer är avstängda.',
    // map and labels
    '© OpenStreetMap contributors, © Protomaps': '© OpenStreetMaps bidragsgivare, © Protomaps',
    // toasts
    'Alert style saved': 'Aviseringsstilen är sparad', 'Back online. Refreshing.': 'Online igen. Uppdaterar.', 'Found you.': 'Där är du.',
    'Link copied.': 'Länken är kopierad.', 'Link copied. Text it to a friend.': 'Länken är kopierad. Skicka den till en vän.', 'Link copied. Text it to whoever asked.': 'Länken är kopierad.',
    'Link copied. Send it to whoever needs the car.': 'Länken är kopierad. Skicka den till den som behöver bilen.', 'Share where I parked': 'Dela var jag parkerade',
    'Your car': 'Din bil', 'The car': 'Bilen', 'now': 'nu',
    // the Sweep alerts panel's line for a sweep with no ping left, or one the car was moved for (index.html pingLine)
    'No more pings before this sweep': 'Inga fler påminnelser före den här servicetiden',
    'You moved your car: no more pings this sweep': 'Du har flyttat bilen: inga fler påminnelser den här gången',
    'Bold red car': 'Klarröd bil', 'Pickup': 'Pickup', 'Van': 'Skåpbil', 'Taxi': 'Taxi', 'Convertible': 'Cabriolet',
    'Sports car': 'Sportbil', 'Surf wagon': 'Kombi med surfbräda',
    'Search failed. Try again.': 'Sökningen misslyckades. Försök igen.', 'No upcoming sweep on this side to alert on.': 'Ingen kommande servicetid på den här sidan att avisera om.',
    'Could not send a test. Try again.': 'Kunde inte skicka ett test. Försök igen.', 'Could not send a test.': 'Kunde inte skicka ett test.',
    'Allow notifications to get move-your-car alerts.': 'Tillåt notiser för att få aviseringar om att flytta bilen.', 'Allow notifications to feel a test.': 'Tillåt notiser för att få ett test.',
    'Notifications are blocked. Re-enable them in your browser settings, then retry.': 'Notiser är blockerade. Slå på dem igen i webbläsarens inställningar och försök sedan igen.',
    'Notifications are blocked. Re-enable them to test.': 'Notiser är blockerade. Slå på dem igen för att testa.',
    'This browser does not support push alerts. Use Calendar instead.': 'Den här webbläsaren stöder inte pushaviseringar. Använd kalendern i stället.',
    'Test sent. Check your notifications. 🔔': 'Testet är skickat. Titta i dina notiser. 🔔', 'Sending a test. Check your lock screen. 🔔': 'Skickar ett test. Titta på låsskärmen. 🔔',
    'Reminder downloaded. Open it to add to your calendar.': 'Påminnelsen är nedladdad. Öppna den för att lägga till den i kalendern.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'Alla matchande färger är dolda. Visa dem igen i teckenförklaringen (nere till vänster).',
    'Couldn\'t load the curbs. Pan and try again.': 'Kunde inte ladda gatukanterna. Flytta kartan och försök igen.',
    'CURB isn\'t in your city yet.': 'CURB finns inte i din stad än.', 'Request it, and we\'ll look at building it': 'Be om den, så tittar vi på att bygga den',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Aviseringarna är avstängda på den här enheten. Tryck på Aviseringar på en gatukant för att slå på dem igen.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Aviseringarna är avstängda på den här enheten. Tryck på Aviseringar för att slå på dem igen.',
    'No swept curb within 80 m. Tap your block on the map.': 'Ingen gatukant med servicetid inom 80 m. Tryck på din sträcka på kartan.',
    // a location, notifications or a save that failed, and the Sweep alerts panel's switches
    'Allow notifications for CURB in Settings to get sweep alerts.': 'Tillåt notiser för CURB i Inställningar för att få aviseringar.',
    'Notifications are on': 'Notiser är på', 'Off in iPhone Settings': 'Av i iPhones inställningar',
    'Blocked in this browser': 'Blockerade i den här webbläsaren', 'Turn off all alerts': 'Stäng av alla aviseringar', 'Turning off…': 'Stänger av…',
    'Notifications are blocked. Allow them for curb.guide in your browser settings, then try again.': 'Notiser är blockerade. Tillåt dem för curb.guide i webbläsarens inställningar och försök igen.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB first.': 'Notiser är avstängda för CURB. Slå först på dem i Inställningar → Notiser → CURB.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB, then test again.': 'Notiser är avstängda för CURB. Slå på dem i Inställningar → Notiser → CURB och testa igen.',
    'Turn notifications back on for CURB in Settings, then turn alerts off here.': 'Slå på notiser för CURB igen i Inställningar och stäng sedan av aviseringarna här.',
    'Update the app from the App Store to test on iPhone. Your alerts still work.': 'Uppdatera appen i App Store för att testa på iPhone. Aviseringarna fungerar ändå.',
    'Couldn\'t reach Apple\'s push service. Check your connection, then test again.': 'Kunde inte nå Apples pushtjänst. Kontrollera anslutningen och testa igen.',
    'This browser can\'t show alerts, so it can\'t ping you when time\'s almost up.': 'Den här webbläsaren kan inte visa aviseringar, så den kan inte påminna dig när tiden snart är slut.',
    'Saved. Each curb\'s alerts switch to it when you next open that curb.': 'Sparat. Varje gatukants aviseringar byter till den nästa gång du öppnar gatukanten.',
    'Couldn\'t save, try again.': 'Kunde inte spara, försök igen.',
    'Couldn\'t save your alert style, try again.': 'Kunde inte spara aviseringsstilen, försök igen.',
    'Couldn\'t turn alerts off, try again.': 'Kunde inte stänga av aviseringarna, försök igen.',
    'Couldn\'t clear the spot, try again.': 'Kunde inte ta bort platsen, försök igen.',
    'Couldn\'t load the schedule. Its alerts still work.': 'Kunde inte ladda schemat. Aviseringarna fungerar ändå.',
    'Couldn\'t load this block\'s rules. Tap it, or pan and try again.': 'Kunde inte ladda sträckans regler. Tryck på den, eller flytta kartan och försök igen.',
    'Can\'t find your location right now. Try again, or tap where you parked.': 'Hittar inte din plats just nu. Försök igen, eller tryck där du parkerade.',
    'Couldn\'t get a fix in time. Try again, or tap where you parked.': 'Hittade inte din plats i tid. Försök igen, eller tryck där du parkerade.',
    'This browser can\'t share your location. Search a street, or tap where you parked.': 'Den här webbläsaren kan inte dela din plats. Sök en gata, eller tryck där du parkerade.',
    'Location is blocked for this site. Allow it in your browser\'s site settings, or tap where you parked.': 'Platsen är blockerad för den här webbplatsen. Tillåt den i webbläsarens webbplatsinställningar, eller tryck där du parkerade.',
    'Location is blocked. Allow Safari Websites in Settings › Privacy › Location Services, or tap where you parked.': 'Platsen är blockerad. Tillåt Safari-webbplatser i Inställningar › Integritet och säkerhet › Platstjänster, eller tryck där du parkerade.',
    'Location is off for CURB. Turn it on in Settings › Apps › CURB › Permissions, or tap where you parked.': 'Platsen är avstängd för CURB. Slå på den i Inställningar › Appar › CURB › Behörigheter, eller tryck där du parkerade.',
    'Location is off for CURB. Turn it on in Settings › CURB › Location, or tap where you parked.': 'Platsen är avstängd för CURB. Slå på den i Inställningar › CURB › Plats, eller tryck där du parkerade.',
    'Precise Location is off for CURB, so this is approximate': 'Exakt plats är avstängd för CURB, så det här är ungefärligt',
    'CURB isn\'t in your area yet.': 'CURB finns inte i ditt område än.', 'See the cities, or request yours': 'Se städerna, eller be om din',
    'Copy this link:': 'Kopiera länken:',
    'Your location is approximate': 'Din plats är ungefärlig', 'Zoom in on your block to see its rules.': 'Zooma in på din sträcka för att se dess regler.',
    'This browser can\'t do push. Use the Calendar button instead.': 'Den här webbläsaren kan inte ta emot push. Använd Kalender i stället.', 'Download file again?': 'Ladda ner filen igen?',
    // a no parking rule (none in Stockholm's service days; the generic page words)
    'No parking': 'Parkering förbjuden', 'No parking now': 'Parkering förbjuden nu', 'OK to park': 'Parkering tillåten', 'NO PARKING': 'PARKERING FÖRBJUDEN',
    // ---- the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs, site.js's nav and footer) ----
    'Map': 'Karta', 'About': 'Om', 'More': 'Mer', 'Holidays': 'Helgdagar', 'Support': 'Stöd', 'Press kit': 'Press', 'Changelog': 'Ändringslogg',
    'Explore': 'Utforska', 'Open': 'Öppet', 'Report a bug': 'Rapportera en bugg', 'Source on GitHub': 'Källkoden på GitHub', 'Instagram': 'Instagram',
    'Open the map': 'Öppna kartan', 'Open the map →': 'Öppna kartan →', 'The rules': 'Reglerna', 'Every street': 'Alla gator', 'Menu': 'Meny',
    'blocks on the map': 'sträckor på kartan', 'curb sides with a rule': 'gatukanter med servicetid', 'a ticket, sometimes a tow': 'felparkeringsavgift, ibland flyttas bilen',
    'a ticket, no tow': 'felparkeringsavgift, bilen flyttas inte',
    'when the map\'s data was built': 'när kartans data byggdes', 'The rules, in plain words.': 'Reglerna, enkelt förklarat.',
    'Is there street cleaning today?': 'Är det servicetid i dag?', 'When does it apply?': 'När gäller den?', 'Is there street cleaning on holidays?': 'Gäller servicetiden på helgdagar?',
    'What does a ticket cost?': 'Vad kostar en felparkering?', 'Can CURB remind me?': 'Kan CURB påminna mig?', 'Is CURB free?': 'Är CURB gratis?',
    'Find your street.': 'Hitta din gata.', 'Street by street': 'Gata för gata', 'Holiday': 'Helgdag', 'Date': 'Datum',
    'The receipts': 'Källorna', 'Where the data comes from': 'Varifrån datan kommer', 'The posted sign always wins': 'Skylten på plats gäller alltid',
    'Every city': 'Alla städer', 'Open the source ↗': 'Öppna källan ↗', 'Maps © OpenStreetMap contributors, © Protomaps.': 'Kartor © OpenStreetMaps bidragsgivare, © Protomaps.',
    'Breadcrumb': 'Brödsmulor', 'Pages': 'Sidor', 'next': 'nästa',
    // the about page (/<id>/about): its stats, questions and sections
    'curb sides': 'gatukanter', 'blocks with a rule': 'sträckor med servicetid', 'streets': 'gator', 'a ticket': 'felparkeringsavgift',
    'It runs all year. On a day it runs, each side of the street has its own posted day and hours: tap your curb on the map for its next sweep. It runs on holidays too.':
      'Den gäller året runt. Varje sida av gatan har sin egen skyltade dag och tid: tryck på din gatukant på kartan för nästa servicetid. Den gäller även på helgdagar.',
    'The City\'s holidays ↓': 'Helgdagarna ↓', 'The City\'s page ↗': 'Stadens sida ↗', 'The City\'s holidays.': 'Helgdagarna.',
    'Yes. Free, with no account and no ads, and open source on': 'Ja. Gratis, utan konto och utan reklam, och med öppen källkod på',
    'Find your street.': 'Hitta din gata.', 'other streets': 'andra gator', 'From the City\'s list:': 'Från stadens lista:',
    ': temporary signs and holidays override everything here.': ': tillfälliga skyltar går före allt här.', ': temporary signs override everything here.': ': tillfälliga skyltar går före allt här.',
    'The City\'s own page on it:': 'Stadens egen sida om det:', 'Every neighborhood': 'Alla stadsdelar', 'Every source': 'Alla källor',
    'The posted sign always wins.': 'Skylten på plats gäller alltid.', 'Cross streets not named': 'Korsande gator saknar namn', 'Both sides': 'Båda sidor',
    'Street by street': 'Gata för gata', 'Every block, every side.': 'Varje sträcka, varje sida.', 'Nearby': 'I närheten',
    'Open a street for its blocks: the cross streets and house numbers, then each side\'s days and hours, as the data gives them.':
      'Öppna en gata för dess sträckor: de korsande gatorna, sedan varje sidas dagar och tider, så som datan anger dem.',
    'How it works': 'Så fungerar det', 'Neighborhoods around': 'Stadsdelar runt',
    // site.js's nav and footer on a city's readable page
    'Data: every city\'s sources': 'Data: alla städers källor', 'Get the app': 'Hämta appen', 'iOS app': 'iOS-app',
  };
  // A label of the card's facts, a narrow column: the short word
  const FACT = { 'No parking': 'Förbud' };
  // attributes (placeholder, aria-label, title, data-tip)
  const ATTR = {
    'Map': 'Karta', 'Zoom in': 'Zooma in', 'Zoom out': 'Zooma ut',
    'About CURB: what the colors mean': 'Om CURB: vad färgerna betyder', 'Search a street…': 'Sök en gata…',
    'Use my location': 'Använd min plats', 'Search suggestions': 'Sökförslag', 'Sweep alerts, info and other pages': 'Aviseringar, info och andra sidor',
    'Alerts, guide & about': 'Aviseringar, guide och om', 'Info and pages': 'Info och sidor', 'More actions': 'Fler åtgärder',
    'Filter by sweep day': 'Filtrera på servicedag', 'Show only today\'s sweeping': 'Visa bara dagens servicetider',
    'Map layers': 'Kartlager', 'Map layers & permit areas': 'Kartlager', 'Map layers and legend': 'Kartlager och teckenförklaring', 'Close': 'Stäng',
    'Map legend': 'Teckenförklaring', 'Tap to show / hide': 'Tryck för att visa eller dölja', 'Welcome to CURB': 'Välkommen till CURB',
    'Street cleaning by neighborhood': 'Servicetider per stadsdel', 'Parking details for this block': 'Parkering på sträckan',
    'Expand details': 'Visa mer', 'Share this block': 'Dela sträckan', 'Center map on this block': 'Centrera kartan på sträckan',
    'Center on this block': 'Centrera på sträckan', 'Alert intensity': 'Aviseringarnas intensitet', 'Alert voice': 'Aviseringarnas ton',
    'A JavaScript library for interactive maps': 'Ett JavaScript-bibliotek för interaktiva kartor',
    'Metered curb: pay at the meter; it shows the hours & rates': 'Avgiftsbelagd gatukant: betala i automaten, som visar tider och taxa',
    'Show my car': 'Visa min bil', 'Show the curbs swept on one day': 'Visa gatukanterna med servicetid en viss dag', 'Change calendar type': 'Byt kalender',
    'Where this estimate comes from': 'Varifrån uppskattningen kommer', 'Menu': 'Meny', 'Pages': 'Sidor', 'Breadcrumb': 'Brödsmulor',
    'CURB — open the map': 'CURB: öppna kartan', 'Explore': 'Utforska', 'More': 'Mer', 'Open': 'Öppet', 'Other cities': 'Andra städer',
    'Jump to a letter': 'Hoppa till en bokstav', 'Nearby neighborhoods': 'Stadsdelar i närheten', 'Streets by first letter': 'Gator efter första bokstaven',
  };
  // [english, swedish] sentences found inside longer text; the page adds the city's words
  const PHRASES = [['Free & open source.', 'Gratis och öppen källkod.']];

  const ORD = { '1st': '1:a', '2nd': '2:a', '3rd': '3:e', '4th': '4:e', '5th': '5:e' };
  // Money in kronor as English writes it ("SEK 1,100": city.json `fine`) → "1 100 kr", as the City writes it
  const MONEY = [/\bSEK (\d{1,3}(?:,\d{3})+|\d+)\b/g, (_, n) => n.replace(/,/g, NB) + NB + 'kr'];
  const RULES = [
    MONEY,
    // ---- whole sentences the page builds around a value ----
    // the alert toast: "Sweep alert set for Götgatan, next sweep Wed night 12/16. We'll ping you ~9 PM that night to move it."
    [/^Sweep alert set for (.+?)(?=, next sweep |\. )/, 'Avisering på för $1'],
    [/^, next sweep /, ', nästa servicetid '], [/, next sweep /, ', nästa servicetid '],
    [/\. Heads-up the night before, plus ~30 min before the truck\.$/, '. En påminnelse kvällen före, och ~30 min innan servicetiden.'],
    [/\. We'll ping you ~30 min before\.$/, '. Vi påminner dig ~30 min innan.'],
    [/\. We'll ping you shortly to move it\.$/, '. Vi påminner dig strax om att flytta bilen.'],
    [/\. We'll ping you ~9 PM the night before to move it\.$/, '. Vi påminner dig runt kl. 21 kvällen före om att flytta bilen.'],
    [/\. We'll ping you ~9 PM that night to move it\.$/, '. Vi påminner dig runt kl. 21 den kvällen om att flytta bilen.'],
    [/\. We'll ping you ~9 PM tonight to move it\.$/, '. Vi påminner dig runt kl. 21 i kväll om att flytta bilen.'],
    [/\. We'll ping you ~9 PM tomorrow night to move it\.$/, '. Vi påminner dig runt kl. 21 i morgon kväll om att flytta bilen.'],
    [new RegExp(`\\. We'll ping you ~9 PM (${DOWS}) night (\\d{1,2})/(\\d{1,2}) to move it\\.$`), (_, d, mo, da) => `. Vi påminner dig runt kl. 21 ${DOW[d]} ${+da}/${+mo} om att flytta bilen.`],
    [/^Alerts off for /, 'Aviseringar av för '], [/^Could not enable alerts: /, 'Kunde inte slå på aviseringar: '],
    [/^No swept street matched "(.+)"\.$/, 'Ingen gata med servicetid matchade ”$1”.'], [/^No street matched "(.+)"\.$/, 'Ingen gata matchade ”$1”.'],
    [/^No matching (.+?) street\. Try an address like “(.+)”\.$/, 'Ingen sådan gata i $1. Prova en gata som ”$2”.'],
    [/^~([\d,]+) (.+?) blocks are swept on (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)s\. The colored ones are the blocks to move off\.$/,
      (_, n, c, d) => `~${n.replace(/,/g, NB)} sträckor i ${c} har servicetid på ${DAYS_PL[d]}. De färgade är de du ska flytta från.`],
    [/^No street-sweeping schedule here\. This (preview|map) covers (.+)\.$/, (_, w, c) => `Inga servicetider här. Den här ${w === 'map' ? 'kartan' : 'förhandsversionen'} täcker ${c}.`],
    [/^You're outside (.+?), and this (preview|map) only covers \1\. Search a street or tap a curb\.$/, (_, c, w) => `Du är utanför ${c}, och den här ${w === 'map' ? 'kartan' : 'förhandsversionen'} täcker bara ${c}. Sök en gata eller tryck på en gatukant.`],
    [/^You're outside (.+?), in (.+)\.$/, 'Du är utanför $1, i $2.'], [/^Open the (.+) map$/, 'Öppna kartan över $1'],
    [/^In ([^.]+)\. Its next sweep shows on that map\.$/, 'I $1. Nästa servicetid visas på den kartan.'],
    [/^Street cleaning by (.+) neighborhood$/, 'Servicetider per stadsdel i $1'], [/^(.+) neighborhoods$/, 'Stadsdelar i $1'],
    [/^(.+?)'s rules & data sources$/, 'Reglerna i $1 och datakällorna'], [/^How street cleaning works in (.+)$/, 'Så fungerar servicetiderna i $1'],
    [/^(.+?) street cleaning map: sweeping schedules by block \(a CURB preview\)$/, '$1: servicetider per sträcka (en förhandsversion av CURB)'],
    [/^(.+?) street cleaning map: the next sweep on every block, with alerts$/, '$1: nästa servicetid på varje sträcka, med aviseringar'],
    [/^(.+?) parking map$/, 'Parkeringskarta över $1'],
    [/^(\d+) cities, or ask for yours$/, '$1 städer, eller be om din'], [/^(\d+) cities$/, '$1 städer'],
    [/^\+(\d+) more, see all →$/, '+$1 till, se alla →'], [/^see all →$/, 'se alla →'], [/^(.+), street by street →$/, '$1, gata för gata →'],
    // ---- the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs, city-hoods.mjs) ----
    // the about page's answer for today (its script): "Today, Tuesday, December 15, is not a holiday: street cleaning runs on the
    // posted schedule. Tap your curb on the map for your side.", "Today is Juldagen, and street cleaning runs on holidays too."
    [/^Today, (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), is not a holiday: street cleaning runs on the posted schedule\. Tap your curb on the map for your side\.$/,
      (_, d, m, n) => `I dag, ${DAY_LONG[d]} ${n} ${MONTH[m]}, är ingen helgdag: servicetiden gäller enligt skyltarna. Tryck på din gatukant på kartan för din sida.`],
    [/^Today is (.+), and street cleaning runs on holidays too\.$/, 'I dag är det $1, och servicetiden gäller även på helgdagar.'],
    // a city whose rules are on listed dates (Malmö's day of the month): "It runs on the dates the City lists for each block: in
    // CURB's data, Tuesday, December 15, 2026 to Thursday, December 30, 2027. On a day it runs, …"
    [/^It runs on the dates the City lists for each block: in CURB's data, (.+?) to (.+?)\. On a day it runs, each side of the street has its own posted day and hours: tap your curb on the map for its next sweep\. It runs on holidays too\.$/,
      'Den gäller de datum staden anger för varje sträcka: i CURB:s data från $1 till $2. Varje sida av gatan har sin egen skyltade dag och tid: tryck på din gatukant på kartan för nästa servicetid. Den gäller även på helgdagar.'],
    [/^Today, (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}): street cleaning is scheduled on some blocks\. Tap your curb on the map\.$/,
      (_, d, m, n) => `I dag, ${DAY_LONG[d]} ${n} ${MONTH[m]}: servicetid på en del sträckor. Tryck på din gatukant på kartan.`],
    // the readable pages' titles and descriptions (read in Swedish by startI18n's `read`)
    [/^(.+) Street Cleaning Schedule and Rules$/, 'Servicetider i $1: schema och regler'], [/^(.+) Street Cleaning Schedule$/, 'Servicetider i $1: schema'],
    [/^(.+) Street Cleaning by Neighborhood$/, 'Servicetider per stadsdel i $1'], [/^(.+) Street Cleaning, (.+)$/, 'Servicetider i $1, $2'], [/^(.+) Street Cleaning$/, 'Servicetider i $1'],
    [/^Street cleaning in (.+?), block by block: when your side is swept, the ticket \((.+?)\), the (\d{4}) and (\d{4}) holidays, and free alerts before it starts\.$/,
      'Servicetider i $1, sträcka för sträcka: när din sida har servicetid, felparkeringsavgiften ($2), helgdagarna $3 och $4, och gratis aviseringar innan den börjar.'],
    [/^Street cleaning in (.+?) by neighborhood: ([\d,]+) neighborhoods, ([\d,]+) blocks, each street block by block with each side's days and hours\. Free map with alerts\.$/,
      (_, c, h, b) => `Servicetider per stadsdel i ${c}: ${h} stadsdelar, ${b.replace(/,/g, NB)} sträckor, varje gata sträcka för sträcka med varje sidas dagar och tider. Gratis karta med aviseringar.`],
    [/^Street cleaning in (.+?): ([\d,]+) blocks? on ([\d,]+) streets?, block by block, with each side's days and hours\.(?: A ticket is (.+?)\.)? Free map with alerts\.$/,
      (_, w, b, n, f) => `Servicetider i ${w}: ${b.replace(/,/g, NB)} sträckor på ${n.replace(/,/g, NB)} gator, sträcka för sträcka, med varje sidas dagar och tider.${f ? ` En felparkeringsavgift är ${f}.` : ''} Gratis karta med aviseringar.`],
    [/^Street cleaning in (.+)$/, 'Servicetider i $1'], [/^How it works in (.+)$/, 'Så fungerar det i $1'], [/^How does street cleaning work in (.+)\?$/, 'Hur fungerar servicetiderna i $1?'],
    [/^Yes\. Tap your curb on the map, then turn on alerts\. /, 'Ja. Tryck på din gatukant på kartan och slå sedan på aviseringar. '],
    [/ On iPhone, add the map to your Home Screen first\.$/, ' På iPhone: lägg först till kartan på hemskärmen.'],
    [/^\. CURB started in San Francisco; the (.+?) map is built on (.+)\.$/, '. CURB började i San Francisco; kartan över $1 bygger på $2.'],
    [/\bA ticket is (.+?), and on some streets the car can be towed\./, 'En felparkeringsavgift är $1, och på vissa gator kan bilen flyttas.'],
    [/\bA ticket is (.+?), with no tow\./, 'En felparkeringsavgift är $1, och bilen flyttas inte.'],
    [/^Each block with a rule, by neighborhood, with its cross streets and each side's days and hours:$/, 'Varje sträcka med servicetid, per stadsdel, med sina korsande gator och varje sidas dagar och tider:'],
    [/^(.+) street cleaning by neighborhood$/, 'Servicetider per stadsdel i $1'], [/^And ([\d,]+) blocks? outside these neighborhoods:$/, (_, n) => `Och ${n.replace(/,/g, NB)} sträckor utanför stadsdelarna:`],
    [/^License: (.+?)(?: · fetched (.+))?$/, (_, l, f) => `Licens: ${l}${f ? ' · hämtad ' + f : ''}`], [/\bFree to reuse, no licence\b/, 'Fri att återanvända, ingen licens'], [/\bCity page\b/, 'Stadens sida'],
    [/^Open the (.+) map →$/, 'Öppna kartan över $1 →'], [/^Open (.+) on the map →$/, 'Öppna $1 på kartan →'],
    [/^Know where to park in (.+), block by block, from public open data\. CURB started in San Francisco\.$/, 'Vet var du kan parkera i $1, sträcka för sträcka, från öppna data. CURB började i San Francisco.'],
    [/^Data: (.+) open data$/, 'Data: öppna data från $1'],
    [/^The posted street sign is always the source of truth: temporary signs (?:&|and) holidays override everything here\. Free (?:&|and) open source \(MIT\), no accounts, no ads, no cookies\. Built on public data from (.+)\.$/,
      'Vägmärket på plats gäller alltid: tillfälliga skyltar går före allt här. Gratis och öppen källkod (MIT), inga konton, ingen reklam, inga kakor. Byggd på öppna data från $1.'],
    // the street pages: "Södermalm street cleaning", "472 blocks on 152 streets in Södermalm have a street cleaning rule. …"
    [/^(.+) street cleaning$/, 'Servicetider i $1'],
    [/^([\d,]+) blocks? on ([\d,]+) streets? in (.+) have a street cleaning rule\. Every one is below, street by street: the cross streets, then each side's days and hours\./,
      (_, b, s, h) => `${b.replace(/,/g, NB)} sträckor på ${s.replace(/,/g, NB)} gator i ${h} har servicetid. Alla finns nedan, gata för gata: de korsande gatorna, sedan varje sidas dagar och tider.`],
    [/^([\d,]+) blocks in (.+) have a street cleaning rule\. Pick a neighborhood for every street in it, block by block, with each side's days and hours\./,
      (_, b, c) => `${b.replace(/,/g, NB)} sträckor i ${c} har servicetid. Välj en stadsdel för alla dess gator, sträcka för sträcka, med varje sidas dagar och tider.`],
    [/^These blocks have a street cleaning rule but no neighborhood page(?:: (.+?))?\. Every one is below, street by street\./, (_, w) => 'De här sträckorna har servicetid men ingen egen stadsdelssida. Alla finns nedan, gata för gata.'],
    [/^Schedules from (.+), as CURB's map has them \(built (.+)\)\.$/, 'Schemat från $1, så som CURB:s karta har det (byggd $2).'],
    [/^How street cleaning works in (.+)$/, 'Så fungerar servicetiderna i $1'], [/^, with its holidays and every source\.$/, ', med helgdagar och alla källor.'],
    [/^The rule in (.+)\.$/, 'Regeln i $1.'], [/^Neighborhoods around (.+)\.$/, 'Stadsdelar runt $1.'], [/^Streets (.+) to (.+)$/, 'Gator $1 till $2'],
    [/^At (.+)$/, 'Vid $1'], [/^([\d,]+) blocks? · ([\d,]+) streets?$/, (_, b, s) => `${b.replace(/,/g, NB)} sträckor · ${s.replace(/,/g, NB)} gator`],
    [/^(Northeast|Northwest|Southeast|Southwest|North|South|East|West) side:$/, (_, s) => cap(SIDE[s]) + ' sidan:'], [/^Both sides:$/, 'Båda sidor:'],
    [/, also on holidays\b/g, ', även på helgdagar'], [/^Every day /, 'Alla dagar '],
    // a long date, "Thursday, January 1, 2026" (no-break spaces between its words) → "torsdag 1 januari 2026"; a number "7,544" → "7 544"
    [/\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December)[\s ](\d{1,2}),[\s ](\d{4})\b/g,
      (_, d, m, n, y) => `${DAY_LONG[d]} ${n}${NB}${MONTH[m]}${NB}${y}`],
    [new RegExp(`\\b(${MONS}) (\\d{1,2}), (\\d{4})\\b`, 'g'), (_, m, d, y) => `${d} ${MON[m]} ${y}`],
    [/^(\d{1,3}(?:,\d{3})+)$/, (_, n) => n.replace(/,/g, NB)],
    [/, Sweden$/, ', Sverige'],
    [/^All (\d+) neighborhoods, A to Z$/, 'Alla $1 stadsdelar, A till Ö'],
    // the menu's footer: "Built on <the City's open data>. The posted sign is always the final word."
    [/ The posted sign is always the final word\.$/, ' Skylten på plats har alltid sista ordet.'],
    // the alerts panel: "1 of 5", "Next sweep …", "Where you parked: …", "Pings you …"
    [/^(\d+) of (\d+)$/, '$1 av $2'], [/^Next sweep /, 'Nästa servicetid '], [/^Where you parked: /, 'Där du parkerade: '], [/^Pings you /, 'Påminner dig '],
    // the car pill and its label: "Move by Tue night", "Your car: move by Tue night, tonight. Open its side"; a window under way on
    // the schedule line, "8AM to 4PM · every week · now"
    [/^(Your car|The car): /, (_, w) => (w === 'Your car' ? 'Din bil' : 'Bilen') + ': '], [/^Move by /, 'Flytta före '], [/\bmove by /, 'flytta före '],
    [/\bsweeping now\b/, 'servicetid nu'], [/\. Open its side$/, '. Öppna dess sida'], [/ · now$/, ' · nu'],
    // the "I moved my car" banner's answers (index.html movedWords; the push's are lib/notify-core.js movedCopySv): "Got it. No more
    // alerts for Götgatan (North side) this sweep. Next sweep: Tue 12/22, 8 AM.", "You're set. …", "Undone. Alerts stay on for …"
    [/^Got it\. No more alerts for (.+?) this\ssweep\.(?= |$)/, 'Uppfattat. Inga fler aviseringar för $1 den här gången.'],
    [/^You're\sset\.(?= |$)/, 'Klart.'], [/ Next sweep: /, ' Nästa servicetid: '], [/^Undone\. Alerts stay on for (.+)\.$/, 'Ångrat. Aviseringarna är kvar för $1.'],
    [/\byour block\b/, 'din gata'], [/\bthis block\b/, 'den här sträckan'],
    // the sheet's alert button and the lines under it: "5 of 5 alerts in use", "On · normal", "Also on for Götgatan, North side side · …"
    [/^(\d+) of (\d+) alerts in use$/, '$1 av $2 aviseringar används'], [/^On · (light|normal|intense)$/, (_, l) => 'På · ' + { light: 'lätt', normal: 'normal', intense: 'intensiv' }[l]],
    [/^You can have alerts on for (\d+) curbs at a time\. To add this one, open one of them and turn its alerts off\.$/,
      'Du kan ha aviseringar på för $1 gatukanter åt gången. Öppna en av dem och stäng av dess aviseringar för att lägga till den här.'],
    // the parking timer's toasts: "Timer set: ends 3:40 PM. We'll ping you about 10 minutes before."
    [/^Timer set: ends /, 'Timern är satt: slutar '], [/^Timer extended: ends /, 'Timern är förlängd: slutar '], [/^Timer moved here: ends /, 'Timern är flyttad hit: slutar '],
    [/\. We'll ping you about 10 minutes before\.$/, '. Vi påminner dig ungefär 10 minuter innan.'],
    [/^Also on for /, 'Även på för '],
    // the day filter's toasts: "No Wed sweeping on these blocks. Tap "All" to reset."
    [new RegExp(`^No (${DOWS}) sweeping on these blocks\\. Tap "All" to reset\\.$`), (_, d) => `Ingen servicetid på ${DOW[d]} på de här sträckorna. Tryck på ”Alla” för att återställa.`],
    [new RegExp(`^Nothing matches the (${DOWS}) filter with curb colors hidden\\. Reset the legend or tap "All"\\.$`),
      (_, d) => `Inget matchar filtret ${DOW[d]} när färgerna är dolda. Återställ teckenförklaringen eller tryck på ”Alla”.`], [/\. Turn one of them off on its sheet to add this curb\.$/, '. Stäng av en av dem på dess kort för att lägga till den här gatukanten.'],
    // the sheet's verdict during a window and the hover card: "Sweeping now · until 6AM", "No parking now · until 6AM"
    [/^Sweeping now · until /, 'Servicetid nu · till '], [/^No parking now · until /, 'Parkering förbjuden nu · till '],
    [/^Until (?=\d|midnight|noon)/, 'Till '],
    // texts that leave the page (CURB_SV.text): a calendar event's title, the share texts ("Götgatan (A to B): sweeps Wed 12AM to
    // 6AM", "I parked on Götgatan (A to B), North side side. Next sweep Tue night 12/15 → Wed 12 to 6 AM.")
    [/^🧹 Move car: street sweeping \((.+)\)$/, '🧹 Flytta bilen: servicetid ($1)'],
    [/\(([^()]+?) to ([^()]+)\)(?=[:,.]|$)/, '($1 – $2)'], [/^I parked on /, 'Jag parkerade på '], [/ Next sweep /, ' Nästa servicetid '],
    [new RegExp(`, (${SIDES}) side(?: side)?\\.`), (_, s) => `, ${SIDE[s]} sidan.`],
    // the parking timer: "Timer · 2 hr", "Timer · paid until", "Ends 3:40 PM", "in 1 hr 12 min", "Starting one here replaces …"
    [/^<1 hr$/, 'under 1 tim'], [/^Timer · paid until$/, 'Timer · betalt till'], [/^Ends /, 'Slutar '], [/\bin under a minute\b/g, 'om mindre än en minut'], [/\bin (\d+) min\b/g, 'om $1 min'],
    [/^Starting one here replaces your timer on (.+), which ends (.+)\.$/, 'En ny här ersätter din timer på $1, som slutar $2.'],
    [/\b(\d+) hr\b/g, '$1 tim'],
    // the hover card's side line and the share text: "North side · sweeps WED 12AM to 6AM", "…: sweeps Wed 12AM to 6AM"
    [new RegExp(`\\bsweeps (?=(?:${DOWS}|${DOWS.toUpperCase()}|${MONS.toUpperCase()})\\b)`, 'g'), 'servicetid '], [/ · no parking (?=[A-Z]{3}\b)/g, ' · parkering förbjuden '],
    // the bottom bar: "Wed Nov 11 · 35° · Tap a curb for its rules"
    [/ · Tap a curb for its rules$/, ' · Tryck på en gatukant för dess regler'],
    // off season: "No sweeping until May · next Mon 11/2", the schedule line's "· no sweeping until November"
    [new RegExp(`\\b([Nn])o sweeping until (${MONTHS_RE})\\b`, 'g'), (_, n, m) => (n === 'N' ? 'Ingen' : 'ingen') + ' servicetid förrän ' + MONTH[m]],
    [new RegExp(`\\bnext (?=(?:${DOWS})\\b)`, 'g'), 'nästa: '],
    // a month alone, the verdict's ("November") and the facts' short one ("Nov", index.html SEASON_SHORT)
    [new RegExp(`^(${MONTHS_RE})$`), (_, m) => MONTH[m]], [/^(Jan|Feb|Aug|Sept|Oct|Nov|Dec)$/, (_, m) => MON[m]],
    // a season: "Swept November 1 to May 15.", "Swept April to November." (lib/city.js seasonText)
    [new RegExp(`^Swept (${MONTHS_RE})(?: (\\d{1,2}))? to (${MONTHS_RE})(?: (\\d{1,2}))?\\.`), (_, a, d1, b, d2) => `Servicetid ${d1 ? d1 + ' ' : ''}${MONTH[a]}–${d2 ? d2 + ' ' : ''}${MONTH[b]}.`],
    // ---- nights: a window from midnight is named by its night, "natten mot ons" (the English "Tue night") ----
    // "Tue night 12/15 → Wed 12 to 6 AM", "Tue night 12/15 → Wed 12AM to 1PM": the night and its hours
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2}) → (?:${DOWS}) (\\d{1,2})(?::(\\d{2}))?(AM|PM)? to (\\d{1,2})(?::(\\d{2}))? ?(AM|PM)\\b`, 'g'),
      (_, d, mo, da, a, b, x, c, e, y) => `natten mot${NB}${nextDow(d)} ${nextDate(+mo, +da)}, kl. ${win(a, b, x || y, c, e, y)}`],
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, mo, da) => `natten mot${NB}${nextDow(d)} ${nextDate(+mo, +da)}`],
    [new RegExp(`\\b(${DOWS}) night\\b`, 'g'), (_, d) => `natten mot${NB}${nextDow(d)}`],
    // ---- the clock ----
    // a day and one time alone, the sheet's big head and the other side's fact: "Tue 9AM" → "tis kl. 9"
    [new RegExp(`^(${DOWS}) (\\d{1,2})(?::(\\d{2}))?(AM|PM)$`), (_, d, h, m, ap) => `${DOW[d]} kl. ${h24(h, m, ap)}`],
    // sign badges, uppercase: "12 TO 6AM", "8AM TO 4PM"
    [/\b(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, x, c, d, y) => win(a, b, x, c, d, y)],
    [/\b(SUN|MON|TUE|WED|THU|FRI|SAT)\b/g, (_, d) => DOW_UP[d]],
    // windows: "8AM to 4PM", "12 to 6 AM", the card's "12 to 6AM" (one AM or PM for both hours), "midnight to 7 AM"
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM) to (\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, a, b, x, c, d, y) => win(a, b, x, c, d, y)],
    [/\b(\d{1,2})(?::(\d{2}))? to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\bmidnight to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, c, d, ap) => '0–' + h24(c, d, ap, true)],
    [/\buntil midnight\b/g, 'till midnatt'], [/\bmidnight\b/g, 'midnatt'],
    // a time alone: "~9 PM" → "runt kl. 21", "6AM" → "kl. 6"
    [/~(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, h, m, ap) => 'runt kl. ' + h24(h, m, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, h, m, ap) => 'kl. ' + h24(h, m, ap)],
    // ---- a season and listed dates (the street pages): "November 1 to May 15" → "1 november–15 maj", "November to April" →
    // "november–april", "9 AM to 2 PM on May 5 and 19, Jun 2, 16 and 30, 2027" → "9–14 den 5 och 19 maj, 2, 16 och 30 juni, 2027" ----
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2}) to (${MONTHS_RE}) (\\d{1,2})\\b`, 'g'), (_, a, d1, b, d2) => `${d1} ${MONTH[a]}–${d2} ${MONTH[b]}`],
    [new RegExp(`\\b(${MONTHS_RE}) to (${MONTHS_RE})\\b`, 'g'), (_, a, b) => `${MONTH[a]}–${MONTH[b]}`],
    [new RegExp(`\\b(${MONS}) ((?:\\d{1,2}, )*\\d{1,2} and \\d{1,2})\\b`, 'g'), (_, m, ds) => ds.replace(' and ', ' och ') + ' ' + MON[m]],
    // a day of the month, as Malmö's signs write it ("8-12 Gäller den 24:e varje månad"): "8–12 on the 7th of every month" →
    // "8–12 den 7:e varje månad", "on the 7th and 21st of every month" → "den 7:e och 21:a varje månad"
    [/\bon the ((?:\d{1,2}(?:st|nd|rd|th)(?:, | and ))*\d{1,2}(?:st|nd|rd|th)) of every month\b/g, (_, ds) => 'den '
      + ds.replace(/(\d{1,2})(?:st|nd|rd|th)/g, (m, d) => `${d}:${/^(1|2|21|22|31)$/.test(d) ? 'a' : 'e'}`).replace(' and ', ' och ') + ' varje månad'],
    [/(\d) on (?=\d)/g, '$1 den '],
    // ---- dates, day first: "Sun Oct 18" → "sön 18 okt", "Tue 10/20" → "tis 20/10", "NOV 2" → "2 NOV" ----
    [new RegExp(`\\b(${DOWS}) (${MONS}) (\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + ' ' + MON[m]],
    [new RegExp(`\\b(${DOWS}) (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + '/' + m],
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2}), (\\d{4})\\b`, 'g'), (_, m, d, y) => d + ' ' + MONTH[m] + ' ' + y],
    [new RegExp(`\\b(${MONS}) (\\d{1,2})\\b`, 'g'), (_, m, n) => n + ' ' + MON[m]],
    [new RegExp(`\\b(${MONS.toUpperCase()}) (\\d{1,2})\\b`, 'g'), (_, m, n) => n + ' ' + MON[m[0] + m.slice(1).toLowerCase()].toUpperCase()],
    [new RegExp(`\\b(${DOWS})\\b`, 'g'), (_, d) => DOW[d]],
    [/\b(mån|tis|ons|tors|fre|lör|sön) to (mån|tis|ons|tors|fre|lör|sön)\b/g, '$1–$2'],
    [/\bToday\b/g, 'I dag'],
    // the dates after a listed one: "then Jun 3 and Jun 17" (already "3 juni" by now), alone or on the schedule line ("ons 0–6 ·
    // then 13 jan och 27 jan · nu")
    [/^then (.+) and (.+)$/, 'sedan $1 och $2'], [/^then /, 'sedan '], [/ · then (.+?) and (?=\d)/g, ' · sedan $1 och '], [/ · then (?=\d)/g, ' · sedan '],
    // ---- countdowns and frequency ----
    [/\bin <1 hr\b/g, 'om mindre än en timme'], [/\bin (\d+) hr\b/g, 'om $1 tim'], [/\bin (\d+) days\b/g, 'om $1 dagar'],
    [/\btomorrow night\b/g, 'i morgon natt'], [/\btonight\b/g, 'i natt'], [/\btomorrow\b/g, 'i morgon'], [/\btoday\b/g, 'i dag'],
    // the same countdowns alone, as the card's fact values under "In" and "Ends in": "6 days", "21 hr", "2 hr 5 min"
    [/^<1 hr$/, 'under 1 tim'], [/^(\d+) hr\b/, '$1 tim'], [/^(\d+) days$/, '$1 dagar'], [/^1 day$/, '1 dag'],
    [/\bevery week\b/g, 'varje vecka'], [/\b(1st|2nd|3rd|4th|5th)\b/g, (o) => ORD[o]], [/ & /g, ' och '],
    // sides: "North side", "Switch to the North side", "North · every week", house numbers and cross streets
    [new RegExp(`^Switch to the (${SIDES}) side$`), (_, s) => `Byt till ${SIDE[s]} sidan`], [/^Switch to the (\w+) side$/, 'Byt till $1 sidan'],
    [new RegExp(`\\b(${SIDES})\\sside(?:\\sside)?\\b`, 'g'), (m, s, at, str) => (at === 0 || /[·:]\s*$/.test(str.slice(0, at)) ? cap(SIDE[s]) : SIDE[s]) + ' sidan'],
    [new RegExp(`^(${SIDES})( ·|$)`), (_, s, rest) => cap(SIDE[s]) + ' sidan' + rest],
    [/^(\d+) to (\d+)$/, '$1–$2'], [/^· (.+) to (.+)$/, '· $1 – $2'],
    [/ and (?=\d|mån|tis|ons|tors|fre|lör|sön|i morgon|natten)/g, ' och '],
    // a number of blocks, sides or neighborhoods on the readable pages ("1,234 blocks")
    [/^([\d,]+) blocks?$/, (_, n) => n.replace(/,/g, NB) + (n === '1' ? ' sträcka' : ' sträckor')],
    [/^([\d,]+) neighborhoods?$/, (_, n) => n.replace(/,/g, NB) + (n === '1' ? ' stadsdel' : ' stadsdelar')],
    [/^All (\d+) neighborhoods, A to Z$/, 'Alla $1 stadsdelar, A till Ö'],
    // a block's cross streets on the street pages, "Helgagatan to Helgalunden": two street names, capitalized, no digits
    [/^([A-ZÅÄÖÉ][^()·,;\d]*?) to ([A-ZÅÄÖÉ][^()·,;\d]*)$/, '$1 – $2'],
    // last, on every text: a number and its unit never part at the end of a line ("1 100 kr", "5 tim"), and a range of
    // hours stays whole ("0–6": the en dash is a break point)
    [/(\d) (kr|tim|min|dagar|dag)\b/g, `$1${NB}$2`], [/(\d) (?=\d{3}(?!\d))/g, `$1${NB}`], [/(\d)–(\d)/g, '$1⁠–⁠$2'],
  ];

  // The city's own words for the rule ({ servicetid: 'miljöparkering', servicetiden: 'miljöparkeringen', … }), in the case
  // the layer wrote each: "Servicetid nu" → "Miljöparkering nu", "SERVICETID" → "MILJÖPARKERING"; and the card's fact label for
  // it where that word won't fit the narrow column (`fact`: Malmö's "Städning")
  let TERMS = null, FACT_TERM = null;
  function setTerms(map, fact) {
    const ks = Object.keys(map || {}).sort((a, b) => b.length - a.length);
    TERMS = ks.length ? { re: new RegExp(`\\b(${ks.join('|')})(?![a-zåäöé])`, 'gi'), map } : null;
    FACT_TERM = fact || null;
  }
  const termed = (s) => (!TERMS ? s : s.replace(TERMS.re, (w) => {
    const t = TERMS.map[w.toLowerCase()];
    return w === w.toUpperCase() ? t.toUpperCase() : w[0] === w[0].toUpperCase() ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  }));
  // `next`: the text beside it (the card's fact "In" over a month is "I": "I maj"); `fact`: it is a fact's label (FACT first)
  function sv(text, next, fact) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    if (core === 'In' && new RegExp(`^(${MONTHS_RE}|${Object.values(MONTH).join('|')}|${Object.keys(MON).join('|')}|${Object.values(MON).join('|')})$`, 'i').test(String(next || '').trim())) return lead + 'I' + tail;
    if (fact && FACT_TERM && core === 'Sweeps') return lead + FACT_TERM + tail;
    if (fact && Object.prototype.hasOwnProperty.call(FACT, core)) return lead + termed(FACT[core]) + tail;
    // (the page keeps a last word on its line with a no-break space, "where you park&nbsp;next.": the entry is the text with a
    // space, unless one is written with it)
    const key = Object.prototype.hasOwnProperty.call(EXACT, core) ? core : core.replace(/\u00a0/g, ' ');
    if (Object.prototype.hasOwnProperty.call(EXACT, key)) return lead + termed(EXACT[key]) + tail;
    let s = core;
    for (const [en, w] of PHRASES) if (s.includes(en)) s = s.split(en).join(w);
    for (const [re, rep] of RULES) s = s.replace(re, rep);
    return lead + termed(s) + tail;
  }
  const skip = (el) => !el || el.closest('script,style,noscript,.leaflet-tile-pane,[data-no-i18n]');
  const done = new WeakMap();   // node → the Swedish it was given, so a re-render of the same text is translated again
  function translateText(n) {
    if (skip(n.parentElement)) return;
    if (done.get(n) === n.data) return;
    const fl = n.parentElement.classList.contains('fl') && n.parentElement.nextElementSibling;   // the card's fact label, and its value
    const t = sv(n.data, fl ? fl.textContent : '', n.parentElement.classList.contains('fl'));
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      // (set only when it changes: setting an attribute to the value it has is a mutation too, which wakes the observer again)
      if (v && Object.prototype.hasOwnProperty.call(ATTR, v.trim())) { const t = termed(ATTR[v.trim()]); if (t !== v) el.setAttribute(a, t); }
      // labels built with a value ("Switch to the East side", "Your car: …") go through the rules; any other label is left as it is
      else if (v && /\b(side|block|curb|parked|car|Pickup|Van|Taxi|Convertible|wagon|map|Map)\b/.test(v)) { const t = sv(v); if (t !== v) el.setAttribute(a, t); }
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
    if (fixed()) return 'sv';
    let v = ''; try { v = localStorage.getItem('curbLang') || ''; } catch (_) {}
    if (v === 'sv' || v === 'en') return v;
    // Swedish by default, as the French pages are French (owner pick 2026-12-13): English only for a browser whose first
    // language is English. Never the IP: it says where someone is, not what they read.
    return /^en\b/i.test(navigator.language || '') ? 'en' : 'sv';
  }
  function setLang(v) {
    try { localStorage.setItem('curbLang', v); } catch (_) {}
    if (fixed()) { const a = document.querySelector('link[rel="alternate"][hreflang="en"]'); location.href = a ? new URL(a.href).pathname : '/'; return; }   // its path: the page's own origin, never curb.guide from a preview
    location.reload();
  }
  let on = false;

  // `opts.read`: a readable page (/<id>/about, /<id>/n), whose language item is a link before its breadcrumb, and whose title
  // and description are read in Swedish too
  // the city's own sentences, [english, swedish], longest first (so a sentence wins over a word inside it)
  function addPhrases(words) {
    for (const [en, w] of words || []) if (en && w && !PHRASES.some(([e]) => e === en)) PHRASES.push([en, w]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);
  }
  function startI18n(words, opts = {}) {
    addPhrases(words);
    if (opts.terms || opts.fact) setTerms(opts.terms, opts.fact);
    const lang = langOf();
    on = lang === 'sv';
    if (on) document.documentElement.lang = 'sv';
    const run = () => {
      // the ⓘ menu's language item names the other language, in that language
      const item = document.getElementById('imLang');
      if (item) {
        const b = item.querySelector('.im-tx b'), s = item.querySelector('.im-tx small');
        if (b) b.textContent = on ? 'English' : 'Svenska';
        if (s) s.textContent = on ? 'See the map in English' : 'Se kartan på svenska';
        item.onclick = () => setLang(on ? 'en' : 'sv');
      }
      if (opts.read) {
        const crumbs = document.querySelector('.crumbs');
        if (crumbs && !document.getElementById('langLink')) {
          const a = document.createElement('a');
          a.id = 'langLink'; a.href = '#'; a.lang = on ? 'en' : 'sv'; a.setAttribute('data-no-i18n', '');
          a.textContent = on ? 'In English' : 'På svenska'; a.style.marginLeft = 'auto';
          a.onclick = (e) => { e.preventDefault(); setLang(on ? 'en' : 'sv'); };
          crumbs.appendChild(a);
        }
      }
      if (!on) return;
      if (opts.read) {
        document.title = sv(document.title.replace(/ \| CURB$/, '')) + ' | CURB';
        const d = document.querySelector('meta[name="description"]'); if (d) d.setAttribute('content', sv(d.getAttribute('content')));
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

  // The page's texts that never reach the screen's DOM (the share sheet, a calendar event), in Swedish while the page is
  const text = (t) => (on ? sv(String(t)) : t);
  const api = { sv, startI18n, addPhrases, setTerms, text, on: () => on, now: () => new Date() };
  Object.assign(root, { CURB_SV: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
