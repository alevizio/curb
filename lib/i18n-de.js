/* CURB · German on a city page that offers it (Basel: city.json `languages` ['de-CH', 'en'], scripts/cities/city-page.mjs), and on its
   readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs germanOf). Built like lib/i18n-nl.js and lib/i18n-sv.js: the
   page is built in English from index.html, and this layer translates what it shows, text and labels, once the page has drawn and
   then as it changes (a MutationObserver). Fixed strings come from EXACT, sentences inside longer text from PHRASES (the city's own
   words are added by the page), and the phrases the page builds (times, dates, countdowns, sides, prices) from RULES.
   Two dialects (owner, 2026-12-15: "with the dialect mechanism so Germany's German can be added later"):
   - Switzerland's ('de-CH', Basel), the default: the words of Basel's signs and the Canton ("parkieren", "Parkkarte", "Blaue Zone",
     "gebührenpflichtig", "Busse", "Signal", "Quartier", "innert"), ss for ß, francs as the Canton writes them ("CHF 3.00", "1'200"),
     and times with a dot ("18.30 Uhr").
   - Germany's ('de'): the same tables through DE below ("parken", "Schild", "Bußgeld", "Stadtteil", "18:30 Uhr", "1.200", "3,00 €").
     Written for a city in Germany to come; read by a native before one goes public.
   - Austria's ('de-AT', Vienna): the same tables through AT below, in the words of the City of Vienna's pages and signs ("Jänner",
     "Parkschein", "Kurzparkzone", "Parkpickerl", "Ladezone", "Halte- und Parkverbot", "abgeschleppt", "Feiertag", "Christtag",
     "Stefanitag", a fine a "Strafe", the ticket the "Organstrafverfügung" it is, "Bezirk" for a district, "Kehrmaschine"), ß, „…“,
     times with a dot as wien.gv.at writes them ("18.30 Uhr"), the euro sign first as the HANDYPARKEN app's tariff writes it
     ("€ 3,40"), and "Sie", as the City's pages, the HANDYPARKEN app and WienMobil address their readers (read 2026-12-18): AT_SIE
     turns the tables' "du" formal. Its own words live only in the AT tables, so Switzerland's and Germany's never change.
   Switzerland and Germany: "du". All: the 24 hour clock ("8–19 Uhr", an end at midnight "24 Uhr"), dates day first ("Di 15.12.",
   "15. Dez.").
   The map's tiles and curb lines are left alone. Switching language reloads the page (the ⓘ menu's language item, or the link on a
   readable page); the choice is kept in localStorage `curbLang` (shared with the other layers), else the page is in German unless
   the browser's first language is English (the French pages' rule, owner pick 2026-12-13). */
(function (root) {
  'use strict';
  const DOWS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DOW = { Sun: 'So', Mon: 'Mo', Tue: 'Di', Wed: 'Mi', Thu: 'Do', Fri: 'Fr', Sat: 'Sa' };
  const DAY_LONG = { Sunday: 'Sonntag', Monday: 'Montag', Tuesday: 'Dienstag', Wednesday: 'Mittwoch', Thursday: 'Donnerstag', Friday: 'Freitag', Saturday: 'Samstag' };
  const DAYS_PL = { Sunday: 'Sonntagen', Monday: 'Montagen', Tuesday: 'Dienstagen', Wednesday: 'Mittwochen', Thursday: 'Donnerstagen', Friday: 'Freitagen', Saturday: 'Samstagen' };
  const MON = { Jan: 'Jan.', Feb: 'Feb.', Mar: 'März', Apr: 'Apr.', May: 'Mai', Jun: 'Juni', Jul: 'Juli', Aug: 'Aug.', Sep: 'Sept.', Sept: 'Sept.', Oct: 'Okt.', Nov: 'Nov.', Dec: 'Dez.' };
  const MONTH = { January: 'Januar', February: 'Februar', March: 'März', April: 'April', May: 'Mai', June: 'Juni', July: 'Juli',
    August: 'August', September: 'September', October: 'Oktober', November: 'November', December: 'Dezember' };
  const SIDE = { Northeast: 'Nordost', Northwest: 'Nordwest', Southeast: 'Südost', Southwest: 'Südwest', North: 'Nord', South: 'Süd', East: 'Ost', West: 'West' };
  const SIDES = 'Northeast|Northwest|Southeast|Southwest|North|South|East|West';
  const DOWS = DOWS_EN.join('|'), MONS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';
  const MONTHS_RE = Object.keys(MONTH).join('|');
  const NB = '\u00a0';
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  let CH = true;   // the dialect: Switzerland's, unless the page starts the layer with 'de' (Germany) or 'de-AT' (Austria)
  let AT = false;   // Austria's: Germany's spelling, Vienna's words, a dot in the clock as Switzerland's

  // ---- the clock: "7PM" → "19", "6:30PM" → "18.30" (Switzerland, Austria) or "18:30" (Germany); a window's end at midnight is 24 ----
  const hr = (h, m, ap) => { const H = (+h % 12) + (/p/i.test(ap) ? 12 : 0); return H + (m && +m ? (CH || AT ? '.' : ':') + m : ''); };
  const end = (h, m, ap) => { const e = hr(h, m, ap); return e === '0' ? '24' : e; };
  const win = (a, b, ap, c, d, ap2) => hr(a, b, ap) + '–' + end(c, d, ap2) + NB + 'Uhr';
  // one English hour, "9PM", "7 AM", "midnight", "noon" → "21 Uhr"
  const en24 = (t) => (t === 'midnight' ? '24' + NB + 'Uhr' : t === 'noon' ? '12' + NB + 'Uhr'
    : t.replace(/\b(\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/, (_, h, m, ap) => hr(h, m, ap) + NB + 'Uhr'));
  // a count: "1,234" → "1'234" (Switzerland, as the Canton writes it) or "1.234"
  const num = (n) => String(n).replace(/,/g, CH ? "'" : '.');
  // the night after `d` ("Mon" → "Di") and the date after month/day, day first ("12/15" → "16.12."), in the year it falls
  const nextDow = (d) => DOW[DOWS_EN[(DOWS_EN.indexOf(d) + 1) % 7]];
  function nextDate(mo, da) {
    const now = api.now(), y = now.getFullYear(), today = Date.UTC(y, now.getMonth(), now.getDate());
    let t = Date.UTC(y, mo - 1, da);
    if (t < today - 60 * 864e5) t = Date.UTC(y + 1, mo - 1, da);
    const n = new Date(t + 864e5);
    return n.getUTCDate() + '.' + (n.getUTCMonth() + 1) + '.';
  }

  // ---- fixed strings (Switzerland's words; Germany's through DE) ----
  const EXACT = {
    // menu
    'Sweep alerts': 'Benachrichtigungen', 'None on yet': 'Noch keine aktiv', 'How CURB works': 'So funktioniert CURB',
    'Curb colors, sweeping & alerts': 'Farben, Regeln und Benachrichtigungen', 'About CURB': 'Über CURB',
    'What it does & data sources': 'Was es macht und woher die Daten kommen', 'Share': 'Teilen', 'Support CURB': 'CURB unterstützen', 'Support': 'Unterstützen',
    'Keep it free & ad-free': 'Damit es gratis und werbefrei bleibt', 'Cities': 'Städte', 'CURB in more cities, or ask for yours': 'CURB in weiteren Städten, oder wünsch dir deine',
    'Other cities': 'Andere Städte', 'Rules & holidays': 'Regeln und Feiertage', 'Street sweeping maps for': 'Karten für',
    'Feedback': 'Feedback', 'Rate': 'Bewerten', 'Open source': 'Open Source', 'Privacy': 'Datenschutz',
    'Get the iOS app': 'iOS-App laden', 'CURB on the App Store': 'CURB im App Store',
    'Android beta': 'Android-Beta', 'Join on Google Play': 'Bei Google Play mitmachen', 'Android beta: join on Google Play': 'Android-Beta: bei Google Play mitmachen',
    // top bar, chips, legend, layers
    'All': 'Alle', 'Layers': 'Ebenen', 'Map details': 'Kartendetails', 'Permit zones': 'Parkkarten-Zonen', 'Loading zones': 'Ladezonen',
    'Meters': 'Parkuhren', 'Beta': 'Beta', 'Truck routes': 'Routen der Wischmaschine', 'Permit areas': 'Parkkarten-Zonen', 'Truck route': 'Route der Wischmaschine',
    'Clear': 'Frei', 'Soon': 'Bald', 'Now': 'Jetzt', 'Fine': 'Busse', 'Soon · within 24h': 'Bald · innert 24 Std.', 'Now · under 3h': 'Jetzt · unter 3 Std.',
    '· within 24h': '· innert 24 Std.', '· under 3h': '· unter 3 Std.',
    'Find your spot': 'Finde deinen Platz', 'Tap locate, search a street, or tap the map where you parked.': 'Nutze deinen Standort, suche eine Strasse oder tippe auf der Karte, wo du parkiert hast.',
    'New here? What CURB does →': 'Neu hier? Das macht CURB →',
    // welcome card
    'A preview': 'Eine Vorschau', 'a preview': 'eine Vorschau', ', built on the City\'s open data.': ', mit den offenen Daten der Stadt.',
    'clear': 'frei', 'sweeps soon': 'bald Reinigung', 'no parking soon': 'bald Parkverbot', 'move it now': 'jetzt wegfahren', 'Show me the map': 'Karte zeigen',
    'How it works →': 'So funktioniert es →', 'CURB also maps other cities.': 'CURB gibt es auch in anderen Städten.', 'See them all →': 'Alle ansehen →',
    'Free, no account. Built on': 'Gratis, ohne Konto. Mit', 'Free, no account.': 'Gratis, ohne Konto.',
    // the alerts' and the timer's words when notifications are off (index.html)
    'Notifications are blocked': 'Mitteilungen sind blockiert',
    'Notifications are blocked. Allow them for curb.guide in your browser settings, then try again.': 'Mitteilungen sind blockiert. Erlaube sie für curb.guide in den Browser-Einstellungen und versuche es nochmals.',
    'Allow notifications for curb.guide in this browser\'s site settings to get alerts.': 'Erlaube Mitteilungen für curb.guide in den Website-Einstellungen dieses Browsers, um Benachrichtigungen zu erhalten.',
    'Allow notifications for CURB in Settings to get the timer\'s ping.': 'Erlaube Mitteilungen für CURB in den Einstellungen, um die Erinnerung des Timers zu erhalten.',
    'Allow notifications to get the timer\'s ping.': 'Erlaube Mitteilungen, um die Erinnerung des Timers zu erhalten.',
    '. The posted sign always wins.': '. Das Signal vor Ort gilt immer.',
    'CURB didn\'t load': 'CURB wurde nicht geladen', 'Part of the map didn\'t download. Check your connection and try again.': 'Ein Teil der Karte wurde nicht geladen. Prüfe deine Verbindung und versuche es nochmals.',
    'Try again': 'Nochmals versuchen',
    // a calendar event's words (CURB_DE.text: scripts/cities/city-page.mjs)
    'Street sweeping starts now. Move your car.': 'Die Reinigung beginnt jetzt. Fahr dein Auto weg.', 'Street sweeping starts. Move your car.': 'Die Reinigung beginnt. Fahr dein Auto weg.',
    'Block:': 'Abschnitt:', 'Move your car in 30 min': 'Fahr dein Auto in 30 Min. weg',
    // iPhone: Home Screen
    'Get sweep alerts': 'Benachrichtigungen erhalten', 'Get the free iPhone app': 'Die kostenlose iPhone-App laden',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Füge die Karte zum Home-Bildschirm hinzu, um auf dem iPhone Benachrichtigungen zu erhalten:',
    'Tap the': 'Tippe auf', 'button': '', 'in Safari\'s toolbar': 'in der Symbolleiste von Safari', 'Choose': 'Wähle', 'Add to Home Screen': 'Zum Home-Bildschirm',
    'Open CURB from its new icon, then tap': 'Öffne CURB über das neue Symbol und tippe auf', '🔔 Sweep alerts': '🔔 Benachrichtigungen',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': 'Schon auf dem Home-Bildschirm? Öffne CURB über das Symbol (nicht in Safari) und versuche es nochmals.',
    'On this device': 'Auf diesem Gerät', 'Add CURB to your Home Screen': 'CURB zum Home-Bildschirm hinzufügen',
    'Safari on iPhone shows alerts only from a Home Screen web app: tap Share, then Add to Home Screen, and turn alerts on from there.':
      'Safari auf dem iPhone zeigt Benachrichtigungen nur von einer Web-App auf dem Home-Bildschirm: Tippe auf «Teilen», dann auf «Zum Home-Bildschirm», und schalte die Benachrichtigungen dort ein.',
    // sheet
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'Das gilt hier. 🔔 Benachrichtigungen erinnern dich etwa 30 Min. vorher.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'Das gilt hier. 🔔 Benachrichtigungen erinnern dich etwa 30 Min., bevor das Parkverbot beginnt.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you around 9 PM the evening before it starts.': 'Das gilt hier. 🔔 Benachrichtigungen erinnern dich am Vorabend gegen 21 Uhr.',
    'Park until': 'Parkieren bis', 'Restricted': 'Eingeschränkt', 'Sweeping now': 'Jetzt Reinigung', 'Posted sign': 'Siehe Signal',
    'Metered': 'Parkuhr', 'Calendar': 'Kalender', 'Google Calendar': 'Google Kalender', 'Apple / .ics': 'Apple / .ics', 'Calendar file (.ics)': 'Kalenderdatei (.ics)',
    'Turn off alerts': 'Benachrichtigungen ausschalten', 'Keep them on': 'Eingeschaltet lassen', 'Alert style': 'Art der Benachrichtigungen', 'Customize ▸': 'Anpassen ▸',
    'Intensity': 'Häufigkeit', 'Light': 'Wenig', 'Normal': 'Normal', 'Intense': 'Viel', 'Voice': 'Ton', 'Cheeky': 'Frech', 'Drill': 'Drill', 'Deadpan': 'Trocken',
    'Send me a test': 'Test senden', 'Just the heads-up 30 min before': 'Nur die Erinnerung 30 Min. vorher',
    'Night before, morning of + 30 min before': 'Am Vorabend, am Morgen + 30 Min. vorher', 'Loud. Urgent. MOVE THE CAR.': 'Laut. Dringend. AUTO WEGFAHREN.',
    'Dry. The receipts do the talking': 'Trocken. Die Fakten sprechen',
    // the sheet's footer: "The posted sign wins. Temporary signs & holidays override."
    'The': 'Das', 'posted sign': 'Signal vor Ort', 'wins. Temporary signs & holidays override.': 'gilt. Temporäre Signale und Feiertage gehen vor.',
    'Data notes ▸': 'Zu den Daten ▸', 'Doesn\'t match the posted sign?': 'Stimmt nicht mit dem Signal überein?', 'Report a fix →': 'Fehler melden →',
    'Other side': 'Andere Seite', 'STREET CLEANING': 'STRASSENREINIGUNG', 'see posted sign': 'siehe Signal',
    'Odd side': 'Ungerade Seite', 'Even side': 'Gerade Seite', 'Left side': 'Linke Seite', 'Right side': 'Rechte Seite',
    'Sweep alerts are on': 'Benachrichtigungen sind an', '✓ Alerts on': '✓ Benachrichtigungen an', 'Curbside': 'Strassenseite', 'This block': 'Dieser Abschnitt',
    // the card's facts (label over value), its schedule heading and its share button; the bottom bar's day button
    'Sweeps': 'Reinigung', 'In': 'In', 'When': 'Wann', 'Ends in': 'Endet in', 'Other sides': 'Andere Seiten', 'Schedule': 'Zeiten',
    'No sweeping until': 'Keine Reinigung bis', 'Share this block': 'Abschnitt teilen', 'Any day': 'Jeder Tag', 'Click for details & alerts': 'Klicken für Details und Benachrichtigungen',
    // a holiday's card and a listed date's badge
    'City holiday': 'Feiertag', 'No street sweeping': 'Keine Strassenreinigung', 'No parking rule off': 'Kein Parkverbot', 'NO MORE DATES': 'KEINE WEITEREN DATEN',
    'the last date posted': 'das letzte angegebene Datum', 'Leave your car where it is.': 'Dein Auto kann stehen bleiben.',
    // alerts panel
    'Your curbs': 'Deine Strassenseiten', 'No alerts on yet.': 'Noch keine Benachrichtigungen an.', 'Tap the curb where you parked, then': 'Tippe auf die Strassenseite, wo du parkiert hast, dann auf',
    '. You can have alerts on for up to 5 curbs.': '. Du kannst Benachrichtigungen für bis zu 5 Strassenseiten einschalten.', 'Night before + 30 min before': 'Am Vorabend + 30 Min. vorher',
    'Warm, funny, on your side': 'Warm, witzig, auf deiner Seite', 'Not getting alerts? ▸': 'Keine Benachrichtigungen? ▸',
    'Allow notifications for curb.guide in this browser\'s site settings.': 'Erlaube Mitteilungen für curb.guide in den Website-Einstellungen dieses Browsers.',
    'A Focus or Do Not Disturb mode holds alerts back.': 'Ein Fokus- oder Nicht-stören-Modus hält Benachrichtigungen zurück.',
    'Send yourself a test above. It should arrive within a few seconds.': 'Schick dir oben einen Test. Er sollte innert Sekunden ankommen.',
    'Show on map': 'Auf der Karte zeigen', 'Turn off': 'Ausschalten', 'Turn off all': 'Alle ausschalten', 'No sweep coming up here.': 'Hier steht nichts an.',
    'Loading the schedule…': 'Zeiten werden geladen…',
    // "I moved my car" (a push's button, then the page's banner)
    'I moved my car': 'Auto weggefahren', 'Moved your car?': 'Auto weggefahren?', 'Saving…': 'Wird gespeichert…', 'Undoing…': 'Wird rückgängig gemacht…', 'Undo': 'Rückgängig',
    'Parking spot cleared. CURB will alert you where you park next.': 'Parkplatz gelöscht. CURB benachrichtigt dich dort, wo du als Nächstes parkierst.',
    'That sweep is over. Alerts stay on for the next one.': 'Das ist vorbei. Die Benachrichtigungen bleiben für das nächste Mal an.',
    'Alerts aren\'t on for this curb anymore.': 'Für diese Strassenseite sind keine Benachrichtigungen mehr an.',
    'Couldn\'t reach CURB. Try again.': 'CURB ist nicht erreichbar. Versuche es nochmals.',
    'Turn notifications on for CURB in Settings, then try again.': 'Schalte Mitteilungen für CURB in den Einstellungen ein und versuche es nochmals.',
    // the parking timer (lib/curb-timer.js, index.html timerHtml) and its row in the alerts panel
    'Parking timer': 'Park-Timer', 'Start one ▸': 'Starten ▸', 'Start a timer': 'Timer starten', 'Timer': 'Timer',
    'We\'ll ping you about 10 minutes before it ends': 'Wir erinnern dich etwa 10 Minuten vor Ablauf',
    'We\'ll ping you about 10 minutes before it ends.': 'Wir erinnern dich etwa 10 Minuten vor Ablauf.',
    'Pings you about 10 minutes before it ends': 'Erinnert dich etwa 10 Minuten vor Ablauf',
    'Paid until': 'Bezahlt bis', 'Start': 'Starten', 'Stop': 'Stoppen', '+30 min': '+30 Min.', 'Timer stopped.': 'Timer gestoppt.',
    'Couldn\'t save the timer, try again.': 'Der Timer konnte nicht gespeichert werden, versuche es nochmals.', 'Couldn\'t stop the timer, try again.': 'Der Timer konnte nicht gestoppt werden, versuche es nochmals.',
    'Pick the time your meter runs out.': 'Wähle die Zeit, zu der deine Parkzeit abläuft.',
    'All alerts off.': 'Alle Benachrichtigungen aus.', 'All alerts and your timer are off.': 'Alle Benachrichtigungen und dein Timer sind aus.',
    'This browser can\'t show alerts, so it can\'t ping you when time\'s almost up.': 'Dieser Browser kann keine Benachrichtigungen zeigen und dich darum nicht erinnern, wenn die Zeit fast um ist.',
    // map
    '© OpenStreetMap contributors, © Protomaps': '© OpenStreetMap-Mitwirkende, © Protomaps',
    // toasts
    'Alert style saved': 'Art der Benachrichtigungen gespeichert', 'Back online. Refreshing.': 'Wieder online. Wird aktualisiert.', 'Found you.': 'Gefunden.',
    'Link copied.': 'Link kopiert.', 'Link copied. Text it to a friend.': 'Link kopiert. Schick ihn jemandem.',
    'Link copied. Text it to whoever asked.': 'Link kopiert. Schick ihn an die Person, die gefragt hat.',
    'Link copied. Send it to whoever needs the car.': 'Link kopiert. Schick ihn an die Person, die das Auto braucht.', 'Share where I parked': 'Teilen, wo ich parkiert habe',
    'Your car': 'Dein Auto', 'The car': 'Das Auto', 'now': 'jetzt',
    'No more pings before this sweep': 'Keine Erinnerungen mehr vor diesem Termin', 'You moved your car: no more pings this sweep': 'Du hast das Auto weggefahren: keine Erinnerungen mehr für diesen Termin',
    'Bold red car': 'Knallrotes Auto', 'Pickup': 'Pick-up', 'Van': 'Lieferwagen', 'Taxi': 'Taxi', 'Convertible': 'Cabrio', 'Sports car': 'Sportwagen', 'Surf wagon': 'Kombi mit Surfbrett',
    'Search failed. Try again.': 'Die Suche ist fehlgeschlagen. Versuche es nochmals.', 'No upcoming sweep on this side to alert on.': 'Auf dieser Seite steht nichts an, wovor CURB dich warnen könnte.',
    'Could not send a test. Try again.': 'Der Test konnte nicht gesendet werden. Versuche es nochmals.', 'Could not send a test.': 'Der Test konnte nicht gesendet werden.',
    'Allow notifications to get move-your-car alerts.': 'Erlaube Mitteilungen, um Benachrichtigungen zum Wegfahren zu erhalten.', 'Allow notifications to feel a test.': 'Erlaube Mitteilungen, um einen Test zu erhalten.',
    'Notifications are blocked. Re-enable them in your browser settings, then retry.': 'Mitteilungen sind blockiert. Schalte sie in den Browser-Einstellungen wieder ein und versuche es nochmals.',
    'Notifications are blocked. Re-enable them to test.': 'Mitteilungen sind blockiert. Schalte sie wieder ein, um zu testen.',
    'This browser does not support push alerts. Use Calendar instead.': 'Dieser Browser kann keine Push-Benachrichtigungen. Nutze stattdessen den Kalender.',
    'Test sent. Check your notifications. 🔔': 'Test gesendet. Schau in deine Mitteilungen. 🔔', 'Sending a test. Check your lock screen. 🔔': 'Test unterwegs. Schau auf den Sperrbildschirm. 🔔',
    'Reminder downloaded. Open it to add to your calendar.': 'Erinnerung heruntergeladen. Öffne sie, um sie in deinen Kalender einzutragen.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'Alle passenden Farben sind ausgeblendet. Blende sie in der Legende (unten links) wieder ein.',
    'Couldn\'t load the curbs. Pan and try again.': 'Die Strassenseiten wurden nicht geladen. Verschiebe die Karte und versuche es nochmals.',
    'CURB isn\'t in your city yet.': 'CURB gibt es in deiner Stadt noch nicht.', 'Request it, and we\'ll look at building it': 'Wünsch sie dir, dann schauen wir sie uns an',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Benachrichtigungen sind auf diesem Gerät aus. Tippe bei einer Strassenseite auf «Benachrichtigungen», um sie wieder einzuschalten.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Benachrichtigungen sind auf diesem Gerät aus. Tippe auf «Benachrichtigungen», um sie wieder einzuschalten.',
    'No swept curb within 80 m. Tap your block on the map.': 'Keine Strassenseite innert 80 m. Tippe auf der Karte auf deinen Abschnitt.',
    // a location, notifications or a save that failed, and the alerts panel's switches
    'Allow notifications for CURB in Settings to get sweep alerts.': 'Erlaube Mitteilungen für CURB in den Einstellungen, um Benachrichtigungen zu erhalten.',
    'Notifications are on': 'Mitteilungen sind an', 'Off in iPhone Settings': 'In den iPhone-Einstellungen aus', 'Blocked in this browser': 'In diesem Browser blockiert',
    'Turn off all alerts': 'Alle Benachrichtigungen ausschalten', 'Turning off…': 'Wird ausgeschaltet…',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB first.': 'Mitteilungen für CURB sind aus. Schalte sie zuerst unter Einstellungen → Mitteilungen → CURB ein.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB, then test again.': 'Mitteilungen für CURB sind aus. Schalte sie unter Einstellungen → Mitteilungen → CURB ein und teste nochmals.',
    'Turn notifications back on for CURB in Settings, then turn alerts off here.': 'Schalte Mitteilungen für CURB in den Einstellungen wieder ein und schalte die Benachrichtigungen dann hier aus.',
    'Update the app from the App Store to test on iPhone. Your alerts still work.': 'Aktualisiere die App im App Store, um auf dem iPhone zu testen. Deine Benachrichtigungen funktionieren trotzdem.',
    'Couldn\'t reach Apple\'s push service. Check your connection, then test again.': 'Der Push-Dienst von Apple ist nicht erreichbar. Prüfe deine Verbindung und teste nochmals.',
    'Saved. Each curb\'s alerts switch to it when you next open that curb.': 'Gespeichert. Die Benachrichtigungen jeder Strassenseite wechseln dazu, wenn du sie das nächste Mal öffnest.',
    'Couldn\'t save, try again.': 'Konnte nicht speichern, versuche es nochmals.', 'Couldn\'t save your alert style, try again.': 'Die Art der Benachrichtigungen konnte nicht gespeichert werden, versuche es nochmals.',
    'Couldn\'t turn alerts off, try again.': 'Die Benachrichtigungen konnten nicht ausgeschaltet werden, versuche es nochmals.',
    'Couldn\'t clear the spot, try again.': 'Der Platz konnte nicht gelöscht werden, versuche es nochmals.',
    'Couldn\'t load the schedule. Its alerts still work.': 'Die Zeiten wurden nicht geladen. Die Benachrichtigungen funktionieren trotzdem.',
    'Couldn\'t load this block\'s rules. Tap it, or pan and try again.': 'Die Regeln dieses Abschnitts wurden nicht geladen. Tippe darauf, oder verschiebe die Karte und versuche es nochmals.',
    'Can\'t find your location right now. Try again, or tap where you parked.': 'Dein Standort ist gerade nicht auffindbar. Versuche es nochmals, oder tippe, wo du parkiert hast.',
    'Couldn\'t get a fix in time. Try again, or tap where you parked.': 'Der Standort kam nicht rechtzeitig. Versuche es nochmals, oder tippe, wo du parkiert hast.',
    'This browser can\'t share your location. Search a street, or tap where you parked.': 'Dieser Browser kann deinen Standort nicht teilen. Suche eine Strasse, oder tippe, wo du parkiert hast.',
    'Location is blocked for this site. Allow it in your browser\'s site settings, or tap where you parked.': 'Der Standort ist für diese Website blockiert. Erlaube ihn in den Website-Einstellungen des Browsers, oder tippe, wo du parkiert hast.',
    'Location is blocked. Allow Safari Websites in Settings › Privacy › Location Services, or tap where you parked.': 'Der Standort ist blockiert. Erlaube «Safari-Websites» unter Einstellungen › Datenschutz › Ortungsdienste, oder tippe, wo du parkiert hast.',
    'Location is off for CURB. Turn it on in Settings › Apps › CURB › Permissions, or tap where you parked.': 'Der Standort ist für CURB aus. Schalte ihn unter Einstellungen › Apps › CURB › Berechtigungen ein, oder tippe, wo du parkiert hast.',
    'Location is off for CURB. Turn it on in Settings › CURB › Location, or tap where you parked.': 'Der Standort ist für CURB aus. Schalte ihn unter Einstellungen › CURB › Standort ein, oder tippe, wo du parkiert hast.',
    'Precise Location is off for CURB, so this is approximate': '«Genauer Standort» ist für CURB aus, darum ist das ungefähr',
    'CURB isn\'t in your area yet.': 'CURB gibt es in deiner Gegend noch nicht.', 'See the cities, or request yours': 'Sieh dir die Städte an, oder wünsch dir deine',
    'Copy this link:': 'Kopiere diesen Link:', 'Your location is approximate': 'Dein Standort ist ungefähr', 'Zoom in on your block to see its rules.': 'Zoome auf deinen Abschnitt, um seine Regeln zu sehen.',
    'This browser can\'t do push. Use the Calendar button instead.': 'Dieser Browser kann keine Push-Benachrichtigungen. Nutze stattdessen «Kalender».', 'Download file again?': 'Datei nochmals laden?',
    // a no parking rule (index.html isBanRow) and a side's kind (index.html KIND; the Blue Zone's from scripts/cities/city-page.mjs)
    'No parking': 'Parkverbot', 'No parking now': 'Jetzt Parkverbot', 'OK to park': 'Parkieren erlaubt', 'NO PARKING': 'PARKVERBOT', 'Tonight': 'Heute Abend', 'Right now': 'Jetzt',
    'No parking tonight': 'Heute Abend Parkverbot', 'OK tonight': 'Heute Abend erlaubt', 'Not in effect tonight': 'Heute Abend nicht in Kraft',
    'Paid parking': 'Gebührenpflichtig', 'Paid': 'Gebühr', 'PAID': 'GEBÜHR', 'Mon to Sat': 'Mo–Sa', 'Mon to Fri': 'Mo–Fr', 'Daily': 'Täglich',
    'Saturday': 'Samstag', 'Sunday': 'Sonntag', 'Monday': 'Montag', 'Tuesday': 'Dienstag', 'Wednesday': 'Mittwoch', 'Thursday': 'Donnerstag', 'Friday': 'Freitag',
    'Free until': 'Gratis bis', 'Free all day': 'Den ganzen Tag gratis', 'Free parking': 'Gratis parkieren', 'Parking': 'Parkieren', 'Any time': 'Jederzeit', 'All day': 'Ganzer Tag',
    'No parking, any time': 'Parkverbot, jederzeit', 'No parking or stopping': 'Halteverbot', 'No parking or stopping, any time': 'Halteverbot, jederzeit',
    'No stopping': 'Halteverbot', 'Never': 'Nie', 'Free': 'Gratis', 'FREE': 'GRATIS', 'NO STOPPING': 'HALTEVERBOT', '24 H': '24 STD.',
    'Blue Zone': 'Blaue Zone', 'BLUE ZONE': 'BLAUE ZONE', 'Parking disc': 'Parkscheibe', 'Blue Zone, with a parking disc': 'Blaue Zone, mit Parkscheibe',
    'Permit holders only': 'Nur mit Parkkarte', 'Permit holders only, any time': 'Nur mit Parkkarte, jederzeit', 'Permit only': 'Parkkarte',
    'permit holders only': 'nur mit Parkkarte', 'PERMIT HOLDERS': 'PARKKARTE',
    // the holidays (city.json, in English: scripts/cities/basel.mjs baselHolidays)
    'New Year\'s Day': 'Neujahrstag', 'Good Friday': 'Karfreitag', 'Easter Monday': 'Ostermontag', 'Labour Day': 'Tag der Arbeit', 'Ascension Day': 'Auffahrt',
    'Whit Monday': 'Pfingstmontag', 'Swiss National Day': 'Nationalfeiertag', 'Christmas Day': 'Weihnachtstag', 'St. Stephen\'s Day': 'Stephanstag',
    // ---- the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs, city-hoods.mjs; site.js's nav and footer) ----
    'Map': 'Karte', 'About': 'Über', 'More': 'Mehr', 'Holidays': 'Feiertage', 'Press kit': 'Pressemappe', 'Changelog': 'Neuigkeiten',
    'Explore': 'Entdecken', 'Open': 'Öffnen', 'Report a bug': 'Fehler melden', 'Source on GitHub': 'Quellcode auf GitHub', 'Instagram': 'Instagram',
    'Open the map': 'Karte öffnen', 'Open the map →': 'Karte öffnen →', 'The rules': 'Die Regeln', 'Every street': 'Alle Strassen', 'Menu': 'Menü',
    'blocks on the map': 'Abschnitte auf der Karte', 'curb sides on the map': 'Strassenseiten auf der Karte', 'curb sides with a rule': 'Strassenseiten mit Regel',
    'a ticket, sometimes a tow': 'Busse, manchmal abgeschleppt', 'when the map\'s data was built': 'als die Daten der Karte erstellt wurden',
    'The rules, in plain words.': 'Die Regeln, einfach erklärt.', 'Is a blank street free?': 'Ist eine leere Strasse gratis?',
    'Is parking free on holidays?': 'Ist Parkieren an Feiertagen gratis?', 'What does a ticket cost?': 'Was kostet eine Busse?',
    'Can CURB remind me?': 'Kann CURB mich erinnern?', 'Is CURB free?': 'Ist CURB gratis?', 'Find your street.': 'Finde deine Strasse.', 'Holiday': 'Feiertag', 'Date': 'Datum',
    'The receipts': 'Die Quellen', 'Where the data comes from': 'Woher die Daten kommen', 'The posted sign always wins': 'Das Signal vor Ort gilt immer',
    ': temporary signs and holidays override everything here.': ': Temporäre Signale und Feiertage gehen allem hier vor.',
    ': temporary signs override everything here.': ': Temporäre Signale gehen allem hier vor.', 'Open the source ↗': 'Quelle öffnen ↗', 'Every city': 'Alle Städte',
    'Maps © OpenStreetMap contributors, © Protomaps.': 'Karten © OpenStreetMap-Mitwirkende, © Protomaps.',
    'Yes. Free, with no account and no ads, and open source on': 'Ja. Gratis, ohne Konto und ohne Werbung, und Open Source auf',
    'Official publication': 'Amtliche Publikation', 'City page': 'Seite der Behörde', 'Get the app': 'App laden', 'iOS app': 'iOS-App',
    'Data: every city\'s sources': 'Daten: die Quellen aller Städte', 'Breadcrumb': 'Brotkrümelnavigation', 'Pages': 'Seiten', 'next': 'nächster',
    'How it works': 'So funktioniert es', 'curb sides': 'Strassenseiten', 'streets': 'Strassen', 'Street by street': 'Strasse für Strasse',
    'Every block, every side.': 'Jeder Abschnitt, jede Seite.', 'Every source': 'Alle Quellen', 'The posted sign always wins.': 'Das Signal vor Ort gilt immer.',
    ', with its holidays and every source.': ', mit den Feiertagen und allen Quellen.', 'Cross streets not named': 'Querstrassen ohne Namen', 'Both sides:': 'Beide Seiten:',
    'Nearby': 'In der Nähe', 'other streets': 'andere Strassen', 'Other streets': 'Andere Strassen', 'Every neighborhood': 'Alle Quartiere',
    'Open a street for its blocks: the cross streets and house numbers, then each side\'s days and hours, as the data gives them.':
      'Öffne eine Strasse für ihre Abschnitte: die Querstrassen und Hausnummern, dann die Tage und Zeiten jeder Seite, wie die Daten sie angeben.',
    'At a paid curb, in the hours it posts: tap your curb on the map for them.': 'An einem gebührenpflichtigen Parkplatz, zu den angeschriebenen Zeiten: Tippe auf der Karte auf deine Strassenseite.',
    'Neighborhoods': 'Quartiere', 'Street cleaning by neighborhood': 'Nach Quartier',
  };
  // A label of the card's facts, a narrow column: the short word
  const FACT = { 'No parking': 'Verbot', 'Blue Zone': 'Blaue Zone' };
  // attributes (placeholder, aria-label, title, data-tip)
  const ATTR = {
    'Map': 'Karte', 'Zoom in': 'Vergrössern', 'Zoom out': 'Verkleinern', 'About CURB: what the colors mean': 'Über CURB: was die Farben bedeuten',
    'Search a street…': 'Strasse suchen…', 'Use my location': 'Meinen Standort verwenden', 'Search suggestions': 'Suchvorschläge',
    'Sweep alerts, info and other pages': 'Benachrichtigungen, Infos und andere Seiten', 'Alerts, guide & about': 'Benachrichtigungen, Anleitung und Infos',
    'Info and pages': 'Infos und Seiten', 'More actions': 'Weitere Aktionen', 'Filter by sweep day': 'Nach Tag filtern', 'Show only today\'s sweeping': 'Nur heute',
    'Map layers': 'Kartenebenen', 'Map layers & permit areas': 'Kartenebenen', 'Map layers and legend': 'Ebenen und Legende', 'Close': 'Schliessen',
    'Map legend': 'Legende', 'Tap to show / hide': 'Tippen zum Ein- oder Ausblenden', 'Welcome to CURB': 'Willkommen bei CURB',
    'Street cleaning by neighborhood': 'Nach Quartier', 'Parking details for this block': 'Parkieren in diesem Abschnitt',
    'Expand details': 'Mehr Details', 'Share this block': 'Abschnitt teilen', 'Center map on this block': 'Karte auf diesen Abschnitt zentrieren',
    'Center on this block': 'Auf diesen Abschnitt zentrieren', 'Alert intensity': 'Häufigkeit der Benachrichtigungen', 'Alert voice': 'Ton der Benachrichtigungen',
    'A JavaScript library for interactive maps': 'Eine JavaScript-Bibliothek für interaktive Karten',
    'Metered curb: pay at the meter; it shows the hours & rates': 'Parkuhr: an der Parkuhr bezahlen, sie zeigt die Zeiten und Tarife',
    'Show my car': 'Mein Auto zeigen', 'Show the curbs swept on one day': 'Die Strassenseiten eines Tages zeigen', 'Change calendar type': 'Kalender wechseln',
    'Where this estimate comes from': 'Woher diese Schätzung kommt', 'Menu': 'Menü', 'Pages': 'Seiten', 'Breadcrumb': 'Brotkrümelnavigation',
    'CURB — open the map': 'CURB: Karte öffnen', 'Explore': 'Entdecken', 'More': 'Mehr', 'Open': 'Öffnen', 'Other cities': 'Andere Städte',
    'Jump to a letter': 'Zu einem Buchstaben springen', 'Nearby neighborhoods': 'Quartiere in der Nähe', 'Streets by first letter': 'Strassen nach Anfangsbuchstabe',
    'Timer': 'Timer',
  };
  // [english, german] sentences found inside longer text; the page adds the city's words (startI18n)
  const PHRASES = [
    ['Free & open source.', 'Gratis und Open Source.'],
    [' Tap where you parked for the rules.', ' Tippe, wo du parkiert hast, für die Regeln.'],
    ['No data for these streets. Blank doesn\'t mean free: the posted sign wins.', 'Keine Daten für diese Strassen. Leer heisst nicht gratis: Das Signal vor Ort gilt.'],
    ['No curb on the map within 80 m. Blank doesn\'t mean free: the posted sign wins.', 'Keine Strassenseite auf der Karte innert 80 m. Leer heisst nicht gratis: Das Signal vor Ort gilt.'],
  ];
  const ORD = { '1st': '1.', '2nd': '2.', '3rd': '3.', '4th': '4.', '5th': '5.' };
  // what a holiday does to a city's paid curbs and no parking hours (city-pages.mjs kindsHolidays), sentence by sentence
  const holWords = (x) => x.replace(/ Paid curbs are free on the (?:City|Council|County|Canton)'s holidays\./, ' An Feiertagen ist das Parkieren an gebührenpflichtigen Plätzen gratis.')
    .replace(/ Most paid curbs are free on the (?:City|Council|County|Canton)'s holidays\./, ' An Feiertagen sind die meisten gebührenpflichtigen Plätze gratis.')
    .replace(' Paid curbs charge on holidays too.', ' Gebührenpflichtige Plätze kosten auch an Feiertagen.').replace(' No parking hours stop on them.', ' Parkverbote entfallen dann.')
    .replace(' No parking hours still apply on them.', ' Parkverbote gelten dann weiter.').replace(' Some no parking hours still apply on them.', ' Einige Parkverbote gelten dann weiter.');
  // a fine "CHF 40" stays as the Canton writes it; Germany writes euros after the amount, with a decimal comma: "€2.50" → "2,50 €"
  const MONEY = [/€(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?/g, (_, n, dec) => n.replace(/,/g, '.') + (dec ? ',' + dec : '') + NB + '€'];
  const unit = (n, one, many) => `${num(n)} ${n === '1' ? one : many}`;
  // whose rules (city-pages.mjs `owner`: the City's, the Canton's in Basel-Stadt, the Council's), in the genitive
  const OWNER = { City: 'der Stadt', Canton: 'des Kantons', Council: 'der Behörde', County: 'der Behörde', Borough: 'der Behörde' };
  const OWNERS = Object.keys(OWNER).join('|');
  // the about page's description (city-pages.mjs aboutPage): what it covers, part by part
  const PARTS = { 'where and when you pay': 'wo und wann du zahlst', 'no parking hours': 'Parkverbotszeiten', fines: 'Bussen' };
  const parts = (x) => x.split(', ').map((p) => PARTS[p] || p.replace(/^the (\d{4}) and (\d{4}) holidays$/, 'die Feiertage $1 und $2')).join(', ');

  const RULES = [
    // ---- the paid card (index.html paidCard): "CHF 3.00 an hour · 90 min max", "CHF 2.50 to CHF 3.75 an hour", "1 hour max" ----
    [/^((?:CHF|€|\$|£) ?[\d.,]+) to ((?:CHF|€|\$|£) ?[\d.,]+) an hour\b/, '$1 bis $2 pro Stunde'], [/^((?:CHF|€|\$|£) ?[\d.,]+) an hour\b/, '$1 pro Stunde'],
    [/(^|· )(\d+) hours? max$/, (_, pre, n) => `${pre}max. ${n}${NB}Std.`], [/(^|· )(\d+)½ hours max$/, (_, pre, n) => `${pre}max. ${n},5${NB}Std.`],
    [/(^|· )(\d+) min max$/, (_, pre, n) => `${pre}max. ${n}${NB}Min.`],
    [/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat)(?=, )/g, (_, a, b) => DOW[a] + '–' + DOW[b]],
    [/(^|· )(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)(?=, )/g, (_, pre, d) => pre + DAY_LONG[d]],
    [/(^|· )Daily(?=, )/g, (_, pre) => pre + 'Täglich'],
    MONEY,
    // ---- the readable pages (scripts/cities/city-pages.mjs aboutPage, city-hoods.mjs) ----
    [/^(.+) Street Parking Rules and Hours$/, 'Parkieren in $1: Regeln und Zeiten'], [/^(.+) Parking Rules$/, 'Parkierregeln in $1'],
    [/^Parking rules in (.+?), block by block: (.+), and free alerts\.$/, (_, c, x) => `Parkierregeln in ${c}, Abschnitt für Abschnitt: ${parts(x)}, und Benachrichtigungen gratis.`],
    [new RegExp(`\\bthe (${OWNERS})'s open data\\b`, 'g'), (_, o) => 'den offenen Daten ' + OWNER[o]], [new RegExp(`\\bthe (${OWNERS})'s data\\b`, 'g'), (_, o) => 'den Daten ' + OWNER[o]],
    [/^Parking rules in (.+)$/, 'Parkierregeln in $1'], [/^How it works in (.+)$/, 'So funktioniert es in $1'],
    [/^Do you pay to park in (.+) today\?$/, 'Kostet das Parkieren in $1 heute?'], [/^How does parking work in (.+)\?$/, 'Wie funktioniert das Parkieren in $1?'],
    [/^No\. The map draws only the curbs in (.+?)\. A street it leaves blank is one the data leaves out\. Read its signs: the posted sign always wins\.$/,
      'Nein. Die Karte zeichnet nur die Strassenseiten aus $1. Eine Strasse, die sie leer lässt, fehlt in den Daten. Lies die Signale: Das Signal vor Ort gilt immer.'],
    [/^Yes\. Tap your curb on the map, then turn on alerts\. (.+) On iPhone, add the map to your Home Screen first\.$/, 'Ja. Tippe auf der Karte auf deine Strassenseite und schalte die Benachrichtigungen ein. $1 Auf dem iPhone füge die Karte zuerst zum Home-Bildschirm hinzu.'],
    [/^Yes\. Tap your curb on the map, then turn on alerts\. /, 'Ja. Tippe auf der Karte auf deine Strassenseite und schalte die Benachrichtigungen ein. '],
    [/ On iPhone, add the map to your Home Screen first\.$/, ' Auf dem iPhone füge die Karte zuerst zum Home-Bildschirm hinzu.'],
    [/^\. CURB started in San Francisco; the (.+?) map is built on (.+)\.$/, '. CURB hat in San Francisco angefangen; die Karte von $1 entsteht aus $2.'],
    [/^The (City|Council|County|Canton)'s holidays([ \u00a0]↓|\.)$/, (_, o, e) => `Die Feiertage${e}`],
    [new RegExp(`^The (${OWNERS})'s page([ \\u00a0]↗)?$`), (_, o, e) => `Die Seite ${OWNER[o]}${e || ''}`],
    [new RegExp(`^The (${OWNERS})'s own page on it:$`), (_, o) => `Die eigene Seite ${OWNER[o]} dazu:`], [new RegExp(`^From the (${OWNERS})'s list:$`), (_, o) => `Aus der Liste ${OWNER[o]}:`],
    [/^(\d+) neighborhoods$/, (_, n) => n + ' Quartiere'], [/^All (\d+) neighborhoods, A to Z$/, 'Alle $1 Quartiere, von A bis Z'],
    [/^And ([\d,]+) blocks? outside these neighborhoods:$/, (_, n) => `Und ${unit(n, 'Abschnitt', 'Abschnitte')} ausserhalb dieser Quartiere:`],
    [/^Each block on the map, by neighborhood, with its cross streets and each side's rule and hours:$/, 'Jeder Abschnitt auf der Karte, nach Quartier, mit seinen Querstrassen und der Regel und den Zeiten jeder Seite:'],
    [/^Each block on the map, with its cross streets and each side's rule and hours:$/, 'Jeder Abschnitt auf der Karte, mit seinen Querstrassen und der Regel und den Zeiten jeder Seite:'],
    [/^(.+) parking rules by neighborhood$/, 'Parkierregeln in $1 nach Quartier'], [/^(.+) parking rules: streets (.+) to (.+)$/, 'Parkierregeln in $1: Strassen $2 bis $3'],
    [/^(.+) parking rules street by street$/, 'Parkierregeln in $1, Strasse für Strasse'], [/^(.+) parking rules$/, 'Parkierregeln in $1'],
    [/^([\d,]+) blocks?$/, (_, n) => unit(n, 'Abschnitt', 'Abschnitte')], [/^(\d{1,3}(?:,\d{3})+)$/, (_, n) => num(n)],
    [/^Open the (.+) map →$/, 'Karte von $1 öffnen →'], [/^Open (.+) on the map →$/, '$1 auf der Karte öffnen →'],
    [/^License: (.+?)(?: · fetched (\w{3}) (\d{1,2}), (\d{4}))?$/, (_, l, m, d, y) => `Lizenz: ${({ 'Official publication': 'Amtliche Publikation', 'City page': 'Seite der Behörde' })[l] || l}${m ? ` · abgerufen am ${d}. ${MON[m] || m} ${y}` : ''}`],
    [/^(\w{3}) (\d{1,2}), (\d{4})$/, (_, m, d, y) => (MON[m] ? `${d}. ${MON[m]} ${y}` : `${m} ${d}, ${y}`)],
    [/^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December)[\s\u00a0](\d{1,2}),[\s\u00a0](\d{4})$/,
      (_, w, m, d, y) => `${DAY_LONG[w]}, ${d}.${NB}${MONTH[m]}${NB}${y}`],
    [/^Data: (.+?) open data$/, 'Daten: offene Daten von $1'],
    [/^([\d,]+) blocks? on ([\d,]+) streets?(?: \(streets (.+?) to (.+?)\))? in (.+?) are on the map\. Every one is below, street by street: the cross streets, then each side's rule and hours\.(.*)$/,
      (_, b, n, a, z, h, rest) => `${unit(b, 'Abschnitt', 'Abschnitte')} in ${unit(n, 'Strasse', 'Strassen')}${a ? ` (Strassen ${a} bis ${z})` : ''} in ${h} sind auf der Karte. Alle stehen unten, Strasse für Strasse: die Querstrassen, dann die Regel und die Zeiten jeder Seite.${ticketWords(rest)}`],
    [/^([\d,]+) blocks in (.+?) are on the map\. Pick a neighborhood for every street in it, block by block, with each side's rule and hours\.(.*)$/,
      (_, b, c, rest) => `${unit(b, 'Abschnitt', 'Abschnitte')} in ${c} sind auf der Karte. Wähle ein Quartier für alle seine Strassen, Abschnitt für Abschnitt, mit der Regel und den Zeiten jeder Seite.${ticketWords(rest)}`],
    [/^([\d,]+) blocks? · ([\d,]+) streets?$/, (_, b, n) => `${unit(b, 'Abschnitt', 'Abschnitte')} · ${unit(n, 'Strasse', 'Strassen')}`],
    [/^Schedules from (.+), as CURB's map has them \(built (\w{3}) (\d{1,2}), (\d{4})\)\.$/, (_, x, m, d, y) => `Die Regeln aus ${x.replace(/^(.+?)'s open data$/, 'den offenen Daten von $1')}, wie die Karte von CURB sie hat (erstellt am ${d}. ${MON[m] || m} ${y}).`],
    [/^(.+) Parking Rules by Neighborhood$/, 'Parkierregeln in $1 nach Quartier'],
    [/^(.+) Parking Rules, (.+)$/, 'Parkierregeln in $1, $2'], [/^Neighborhoods around (.+)\.$/, 'Quartiere rund um $1.'],
    [/^(.+) Parking Rules: Other streets$/, 'Parkierregeln in $1: andere Strassen'], [/^(.+) parking rules: other streets$/, 'Parkierregeln in $1: andere Strassen'],
    [/^(.+) Parking Rules, every street$/i, 'Parkierregeln in $1: alle Strassen'],
    [/^These blocks are on the map but have no neighborhood page(?:: the data places them in no neighborhood(?:, or in one with fewer than (\d+) of them \((.+?)\))?)?\. Every one is below, street by street\.(.*)$/,
      (_, n, list, rest) => `Diese Abschnitte sind auf der Karte, aber ohne eigene Quartierseite: Die Daten ordnen sie keinem Quartier zu${n ? `, oder einem mit weniger als ${n} davon (${list.replace(/ and /g, ' und ')})` : ''}. Alle stehen unten, Strasse für Strasse.${ticketWords(rest)}`],
    [/^The rule in (.+)\.$/, 'Die Regel in $1.'], [/^Streets (.+) to (.+)$/, 'Strassen $1 bis $2'],
    [/^Nos\. (\d+) to (\d+)$/, 'Nr. $1 bis $2'], [/^No\. (\d+)$/, 'Nr. $1'],
    [new RegExp(`^(${SIDES}) side:$`), (_, x) => SIDE[x] + 'seite:'], [/^(Odd|Even) side:$/, (_, x) => (x === 'Odd' ? 'Ungerade' : 'Gerade') + ' Seite:'],
    [/^Know where to park in (.+?), block by block, from public open data\. CURB started in San Francisco\.$/,
      'Wissen, wo du in $1 parkieren kannst, Abschnitt für Abschnitt, mit offenen Daten. CURB hat in San Francisco angefangen.'],
    [/^Know where to park in (.+)$/, 'Wissen, wo du in $1 parkieren kannst'],
    [/^The posted street sign is always the source of truth: temporary signs (?:&|and) holidays override everything here\. Free (?:&|and) open source \(MIT\), no accounts, no ads, no cookies\. Built on public data from (.+)\.$/,
      'Das Signal vor Ort gilt immer: Temporäre Signale und Feiertage gehen allem hier vor. Gratis und Open Source (MIT), ohne Konto, ohne Werbung, ohne Cookies. Mit offenen Daten von $1.'],
    // a city of paid curbs: today's answer, and what its holidays do (city-pages.mjs kindsHolidays: by its rules' flags)
    [/^At a paid curb, in the hours it posts: tap your curb on the map for them\.(.*)$/, (_, rest) => 'An einem gebührenpflichtigen Parkplatz, zu den angeschriebenen Zeiten: Tippe auf der Karte auf deine Strassenseite.' + holWords(rest)],
    [/^(.+?) CURB's colors and alerts already know\.$/, (_, x) => holWords(' ' + x).trim() + ' Die Farben und Benachrichtigungen von CURB wissen das schon.'],
    [/^The (City|Council|County|Canton) names no holidays, so CURB's colors and alerts keep the rules on holidays too\. The posted sign has the final word\.$/,
      'Die Behörde nennt keine Feiertage, darum halten die Farben und Benachrichtigungen von CURB die Regeln auch an Feiertagen ein. Das Signal vor Ort hat das letzte Wort.'],
    [/^Every rule here runs on holidays too, so a holiday changes nothing on the map\.$/, 'Jede Regel hier gilt auch an Feiertagen, ein Feiertag ändert also nichts auf der Karte.'],
    [/^Today, (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), is not a holiday: paid curbs charge in their posted hours\. Tap your curb on the map for its hours\.$/,
      (_, w, m, d) => `Heute, ${DAY_LONG[w]}, ${d}. ${MONTH[m]}, ist kein Feiertag: Gebührenpflichtige Plätze kosten zu ihren angeschriebenen Zeiten. Tippe auf der Karte auf deine Strassenseite für ihre Zeiten.`],
    [/^Today is (.+?): (.+)$/, (_, h, x) => `Heute ist ${EXACT[h] || h}: ${x.replace('most paid curbs are free.', 'die meisten gebührenpflichtigen Plätze sind gratis.').replace('paid curbs are free.', 'gebührenpflichtige Plätze sind gratis.')
      .replace('paid curbs charge as usual.', 'gebührenpflichtige Plätze kosten wie immer.').replace('No parking hours are off too.', 'Auch Parkverbote entfallen.')
      .replace('No parking hours still apply.', 'Parkverbote gelten weiter.').replace('Some no parking hours still apply.', 'Einige Parkverbote gelten weiter.')}`],
    [/, Switzerland$/, ', Schweiz'], [/, Germany$/, ', Deutschland'],
    [/^Temporary no parking · /, 'Temporäres Parkverbot · '],
    // a paid side's badge on a 24 h clock (index.html paidBadge): "8 TO 19" → "8–19 UHR"
    [/^(\d{1,2}(?::\d{2})?) TO (\d{1,2}(?::\d{2})?)$/, (_, a, b) => a.replace(':', CH || AT ? '.' : ':') + '–' + b.replace(':', CH || AT ? '.' : ':') + NB + 'UHR'],
    // a paid side's days (index.html paidHours): "Tue to Sat" → "Di–Sa"
    [/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/, (_, a, b) => DOW[a] + '–' + DOW[b]],
    // the "I moved my car" banner (index.html movedWords; the push's own words are lib/notify-core.js movedCopyDe)
    [/^Got it\. No more alerts for (.+?) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, nx) => `Notiert. Keine Benachrichtigungen mehr für ${de(b)} für diesen Termin.${nx ? ' Nächster Termin: ' + de(nx) + '.' : ''}`],
    [/^You're\sset\.(?: Next sweep: (.+)\.)?$/, (_, nx) => `Erledigt.${nx ? ' Nächster Termin: ' + de(nx) + '.' : ''}`],
    [/^Undone\. Alerts stay on for (.+?)\.$/, (_, b) => `Rückgängig gemacht. Die Benachrichtigungen bleiben an für ${de(b.replace(/\u00a0/g, ' '))}.`],
    // ---- the page's sentences with the city's name in them (scripts/cities/city-page.mjs); first, before their hours turn ----
    [/\b(?:Sweep alerts|Alerts) and calendar reminders run on (.+?) time: (an overnight sweep|a night your side closes) gets one alert around 9 PM the evening before\./,
      'Benachrichtigungen und Kalendererinnerungen folgen der Zeit von $1: Ein nächtliches Verbot bekommt eine Benachrichtigung, gegen 21 Uhr am Vorabend.'],
    [/^You're on (.+?)'s map([.,])/, 'Du bist auf der Karte von $1$2'],
    [/^Free & open source\. Built on (.+?) open data\. The posted sign is always the final word\.$/, 'Gratis und Open Source. Mit den offenen Daten von $1. Das Signal vor Ort hat immer das letzte Wort.'],
    [/^Free & open source\. (?!Built on)/, 'Gratis und Open Source. '],   // then its credit, in the city's words (startI18n)
    [/^(.+?)\. The posted sign is always the final word\.$/, '$1. Das Signal vor Ort hat immer das letzte Wort.'],
    [/ The posted sign is always the final word\.$/, ' Das Signal vor Ort hat immer das letzte Wort.'],
    [/^(.+?)'s open data$/, 'den offenen Daten von $1'], [/^(?!Data: )(.+?) open data$/, 'Offene Daten von $1'],
    [/^(.+?)'s rules & data sources$/, 'Die Regeln von $1 und die Datenquellen'],
    [/^Street cleaning by (.+) neighborhood$/, 'Die Karte von $1 nach Quartier'], [/^Parking rules by (.+) neighborhood$/, 'Parkierregeln in $1 nach Quartier'],
    [/^(.+) neighborhoods$/, 'Quartiere von $1'], [/^(.+), street by street →$/, '$1, Strasse für Strasse →'],
    [/^How (?:parking|street (?:cleaning|sweeping)) works in (.+)$/, 'So funktioniert das Parkieren in $1'],
    [/^(.+?) parking rules map: (.+?) by block \(a CURB preview\)$/, 'Parkierkarte von $1: die Regeln nach Abschnitt (eine Vorschau von CURB)'],
    [/^(.+?) parking rules map: (.+?) on every block, with alerts$/, 'Parkierkarte von $1: die Regeln jedes Abschnitts, mit Benachrichtigungen'],
    [/^(.+) parking map$/, 'Parkierkarte von $1'],
    [/^No (?:street-sweeping schedule|parking rules rule) here\. This (preview|map) covers (.+)\.$/,
      (_, w, c) => `Hier gibt es keine Daten. ${w === 'map' ? 'Diese Karte' : 'Diese Vorschau'} zeigt ${c}.`],
    [/^You're outside (.+?), and this (preview|map) only covers (.+?)\.(?: Search a street or tap a curb\.)?$/,
      (_, a, w, c) => `Du bist ausserhalb von ${a}, und ${w === 'map' ? 'diese Karte' : 'diese Vorschau'} zeigt nur ${c}. Suche eine Strasse oder tippe auf eine Strassenseite.`],
    [/^You're outside (.+?), in (.+)\.$/, 'Du bist ausserhalb von $1, in $2.'], [/^Open the (.+) map$/, 'Karte von $1 öffnen'],
    [/^In ([^.]+)\. Its next sweep shows on that map\.$/, 'In $1. Was dort gilt, zeigt jene Karte.'],
    [/^(\d+) cities, or ask for yours$/, '$1 Städte, oder wünsch dir deine'], [/^(\d+) cities$/, '$1 Städte'],
    [/^\+(\d+) more, see all →$/, '+$1 weitere, alle ansehen →'], [/^see all →$/, 'alle ansehen →'],
    // ---- toasts with values ----
    [/^Sweep alert set for /, 'Benachrichtigung an für '], [/^Alerts off for /, 'Benachrichtigungen aus für '], [/^Could not enable alerts: /, 'Benachrichtigungen konnten nicht eingeschaltet werden: '],
    [/^No (?:swept )?street matched "(.+)"\.$/, 'Keine Strasse gefunden für «$1».'],
    [/^No matching (.+?) street\. Try an address like “(.+)”\.$/, 'Keine solche Strasse in $1. Versuche eine Adresse wie «$2».'],
    [/^~([\d,]+) (.+?) blocks are swept on (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)s\. The colored ones are the blocks to move off\.$/,
      (_, n, c, d) => `~${num(n)} Abschnitte in ${c} werden an ${DAYS_PL[d]} gereinigt. Von den farbigen musst du wegfahren.`],
    [/\. Heads-up the night before, plus ~30 min before the truck\.$/, '. Eine Erinnerung am Vorabend und ~30 Min. vorher.'],
    [/\. We'll ping you ~30 min before\.$/, '. Wir erinnern dich ~30 Min. vorher.'], [/\. We'll ping you shortly to move it\.$/, '. Wir erinnern dich gleich ans Wegfahren.'],
    [/, next sweep /, ', nächster Termin '],
    [/^(\d+) of (\d+) alerts in use$/, '$1 von $2 Benachrichtigungen belegt'], [/^On · (light|normal|intense)$/, (_, l) => 'An · ' + { light: 'wenig', normal: 'normal', intense: 'viel' }[l]],
    [/^You can have alerts on for (\d+) curbs at a time\. To add this one, open one of them and turn its alerts off\.$/,
      'Du kannst Benachrichtigungen für $1 Strassenseiten gleichzeitig einschalten. Für diese hier öffne eine davon und schalte dort die Benachrichtigungen aus.'],
    [/\. Turn one of them off on its sheet to add this curb\.$/, '. Schalte eine davon auf ihrer Karte aus, um diese Strassenseite hinzuzufügen.'],
    [/^Also on for /, 'Auch an für '],
    [new RegExp(`^No (${DOWS}) sweeping on these blocks\\. Tap "All" to reset\\.$`), (_, d) => `Keine Reinigung am ${DOW[d]} in diesen Abschnitten. Tippe auf «Alle», um zurückzusetzen.`],
    [new RegExp(`^Nothing matches the (${DOWS}) filter with curb colors hidden\\. Reset the legend or tap "All"\\.$`),
      (_, d) => `Nichts passt zum Filter ${DOW[d]}, solange Farben ausgeblendet sind. Setze die Legende zurück oder tippe auf «Alle».`],
    // the parking timer: "Timer · 2 hr", "Timer · paid until", "Ends 3:40 PM", "in 1 hr 12 min", "Starting one here replaces …", its toasts
    [/^Timer · paid until$/, 'Timer · bezahlt bis'], [/^Timer set: ends /, 'Timer gestellt: endet '], [/^Timer extended: ends /, 'Timer verlängert: endet '],
    [/^Timer moved here: ends /, 'Timer hierher verschoben: endet '], [/\. We'll ping you about 10 minutes before\.$/, '. Wir erinnern dich etwa 10 Minuten vorher.'],
    [/^Ends (.+)$/, (_, t) => 'Endet um ' + en24(t)],
    [/^Starting one here replaces your timer on (.+), which ends (.+)\.$/, 'Ein neuer Timer hier ersetzt deinen Timer ($1), der um $2 endet.'],
    [/^<1 hr$/, 'unter 1' + NB + 'Std.'], [/\bin under a minute\b/g, 'in weniger als einer Minute'],
    // ---- a no parking or permit rule and its hours (index.html isBanRow, relPhrase); before the general rules ----
    [/^around (.+)$/, (_, t) => 'gegen ' + en24(t)],
    [/^No parking now · until (.+)$/, (_, t) => 'Jetzt Parkverbot · bis ' + en24(t)],
    [/^Permit holders only now · until (.+)$/, (_, t) => 'Jetzt nur mit Parkkarte · bis ' + en24(t)],
    [/^Sweeping now · until (.+)$/, (_, t) => 'Jetzt Reinigung · bis ' + en24(t)],
    [/^No parking until (.+)$/, (_, t) => 'Parkverbot bis ' + en24(t)], [/^Permit holders only until (.+)$/, (_, t) => 'Nur mit Parkkarte bis ' + en24(t)],
    // the sheet's head while a rule is on: "Until 7PM" → "Bis 19 Uhr"
    [/^Until (\d.*|midnight|noon)$/, (_, t) => 'Bis ' + en24(t)],
    // the car pill and its label: "Move by Tue 7AM", "Your car: move by Tue 7AM, in 3 days. Open its side"
    [/^Move by /, 'Wegfahren bis '], [/^(Your|The) car: /, (_, w) => (w === 'Your' ? 'Dein Auto: ' : 'Das Auto: ')],
    [/\bmove by /, 'wegfahren bis '], [/\. Open its side$/, '. Seite öffnen'],
    // the texts that leave the page (CURB_DE.text: the share sheet, a calendar event)
    [/^🧹 Move car: street sweeping \((.+)\)$/, '🧹 Auto wegfahren: Strassenreinigung ($1)'], [/^I parked on /, 'Hier habe ich parkiert: '], [/ Next sweep /, ' Nächster Termin '],
    [/\(([^()]+?) to ([^()]+)\)(?=[:,.]|$)/, '($1 – $2)'],
    [new RegExp(`, (${SIDES}) side(?: side)?\\.`), (_, s) => `, ${SIDE[s]}seite.`],
    [/\bsweeps (?=(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat|SUN|MON|TUE|WED|THU|FRI|SAT)\b)/g, 'Reinigung '],
    // sides: "North side · every week", "Odd side", "Switch to the North side side"
    [/^Switch to the (.+?) side$/, (_, s) => { const b = s.replace(/ side$/, '');
      return b === 'other' ? 'Zur anderen Seite wechseln' : 'Zur ' + (SIDE[b] ? SIDE[b] + 'seite' : ({ Odd: 'ungeraden Seite', Even: 'geraden Seite' })[b] || b) + ' wechseln'; }],
    [/^(Odd|Even|Left|Right) side\b/, (_, s) => ({ Odd: 'Ungerade Seite', Even: 'Gerade Seite', Left: 'Linke Seite', Right: 'Rechte Seite' })[s]],
    [new RegExp(`\\b(${SIDES}) side(?: side)?\\b`, 'g'), (_, s) => SIDE[s] + 'seite'],
    [new RegExp(`^(${SIDES})( ·|$)`), (_, s, rest) => SIDE[s] + 'seite' + rest],
    [/ · no parking (.+), (tonight|now|today|tomorrow|tomorrow night)$/, (_, h, w) => ` · Parkverbot ${h}, ${({ tonight: 'heute Abend', now: 'jetzt', today: 'heute', tomorrow: 'morgen', 'tomorrow night': 'morgen Abend' })[w]}`],
    [/ · both sides$/, ' · beide Seiten'], [/ · where you are$/, ' · wo du bist'], [/ · across the street$/, ' · gegenüber'],
    [new RegExp(`^No parking (?=(?:${DOWS}) )`), 'Parkverbot '],
    [/\bno parking every night\b/g, 'Parkverbot jede Nacht'], [/\bno parking every day\b/g, 'Parkverbot jeden Tag'],
    [/\bpermit holders only\b/g, 'nur mit Parkkarte'], [/\bno parking\b/g, 'Parkverbot'],
    // ---- nights: a window from midnight is named by its night, "Nacht auf Mi 16.12." (the English "Tue night 12/15") ----
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2}) → (?:${DOWS}) (\\d{1,2})(?::(\\d{2}))?(AM|PM)? to (\\d{1,2})(?::(\\d{2}))? ?(AM|PM)\\b`, 'g'),
      (_, d, mo, da, a, b, x, c, e, y) => `Nacht auf ${nextDow(d)} ${nextDate(+mo, +da)}, ${win(a, b, x || y, c, e, y)}`],
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, mo, da) => `Nacht auf ${nextDow(d)} ${nextDate(+mo, +da)}`],
    [new RegExp(`\\b(${DOWS}) night\\b`, 'g'), (_, d) => `Nacht auf ${nextDow(d)}`],
    // ---- the clock (once the sentences around the hours are German) ----
    // a day and one time alone, the sheet's big head and the other side's fact: "Tue 9AM" → "Di 9 Uhr"
    [new RegExp(`^(${DOWS}) (\\d{1,2})(?::(\\d{2}))?(AM|PM)$`), (_, d, h, m, ap) => `${DOW[d]} ${hr(h, m, ap)}${NB}Uhr`],
    [/\bmidnight to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, h, m, ap) => '0–' + end(h, m, ap) + NB + 'Uhr'],
    // sign badges, uppercase: "8 TO 9AM", "12:30 TO 1:30PM", across noon "8AM TO 12PM"
    [/\b(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap).replace('Uhr', 'UHR')],
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => win(a, b, ap, c, d, ap2).replace('Uhr', 'UHR')],
    [/\b(SUN|MON|TUE|WED|THU|FRI|SAT)\b/g, (_, d) => DOW[d[0] + d.slice(1).toLowerCase()].toUpperCase()],
    // windows: "8AM to 7PM", night "12 to 2 AM", the card's "5 to 6PM" (one AM or PM for both hours)
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM) to (\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => win(a, b, ap, c, d, ap2)],
    [/\b(\d{1,2})(?::(\d{2}))? to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/~(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, h, m, ap) => 'gegen ' + hr(h, m, ap) + NB + 'Uhr'],
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, h, m, ap) => hr(h, m, ap) + NB + 'Uhr'],
    [/\buntil midnight\b/g, 'bis Mitternacht'], [/\bmidnight\b/g, 'Mitternacht'], [/\bnoon\b/g, '12' + NB + 'Uhr'],
    // off season and a season: "No sweeping until May · next Mon 11/2", "Swept April to November."
    [new RegExp(`\\b([Nn])o sweeping until (${MONTHS_RE})\\b`, 'g'), (_, n, m) => (n === 'N' ? 'Keine' : 'keine') + ' Reinigung bis ' + MONTH[m]],
    [new RegExp(`\\bnext (?=(?:${DOWS})\\b)`, 'g'), 'nächster: '],
    [new RegExp(`^(${MONTHS_RE})$`), (_, m) => MONTH[m]], [/^(Jan|Feb|Aug|Sept|Oct|Nov|Dec)$/, (_, m) => MON[m]],
    [new RegExp(`^Swept (${MONTHS_RE})(?: (\\d{1,2}))? to (${MONTHS_RE})(?: (\\d{1,2}))?\\.`), (_, a, d1, b, d2) => `Reinigung ${d1 ? d1 + '. ' : ''}${MONTH[a]} bis ${d2 ? d2 + '. ' : ''}${MONTH[b]}.`],
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2}) to (${MONTHS_RE}) (\\d{1,2})\\b`, 'g'), (_, a, d1, b, d2) => `${d1}. ${MONTH[a]} bis ${d2}. ${MONTH[b]}`],
    [new RegExp(`\\b(${MONTHS_RE}) to (${MONTHS_RE})\\b`, 'g'), (_, a, b) => `${MONTH[a]} bis ${MONTH[b]}`],
    // ---- dates, day first: "Sun Oct 18" → "So 18. Okt.", "Tue 10/20" → "Di 20.10.", "NOV 2" → "2. NOV." ----
    [new RegExp(`\\b(${DOWS}) (${MONS}) (\\d{1,2})\\b`, 'g'), (_, d, m, n) => `${DOW[d]} ${n}. ${MON[m]}`],
    [new RegExp(`\\b(${DOWS}) (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => `${DOW[d]} ${n}.${m}.`],
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2}), (\\d{4})\\b`, 'g'), (_, m, d, y) => `${d}. ${MONTH[m]} ${y}`],
    [new RegExp(`\\b(${MONS}) ((?:\\d{1,2}, )*\\d{1,2}) and (\\d{1,2})\\b`, 'g'), (_, m, ds, last) => `${ds.split(', ').map((x) => x + '.').join(', ')} und ${last}. ${MON[m]}`],
    [new RegExp(`\\b(${MONS}) (\\d{1,2})\\b`, 'g'), (_, m, n) => `${n}. ${MON[m]}`],
    [new RegExp(`\\b(${MONS.toUpperCase()}) (\\d{1,2})\\b`, 'g'), (_, m, n) => `${n}. ${MON[m[0] + m.slice(1).toLowerCase()].toUpperCase()}`],
    [new RegExp(`\\b(${DOWS})\\b`, 'g'), (_, d) => DOW[d]],
    [/\b(Mo|Di|Mi|Do|Fr|Sa|So) to (Mo|Di|Mi|Do|Fr|Sa|So)\b/g, '$1–$2'],
    [/\bToday\b/g, 'Heute'], [/^then (.+) and (.+)$/, 'dann $1 und $2'], [/^then /, 'dann '],
    // ---- countdowns and frequency ----
    [/\bin <1 hr\b/g, 'in unter 1' + NB + 'Std.'], [/\bin (\d+) hr (\d+) min\b/g, 'in $1' + NB + 'Std. $2' + NB + 'Min.'], [/\bin (\d+) hr\b/g, 'in $1' + NB + 'Std.'],
    [/\bin (\d+) days\b/g, 'in $1 Tagen'], [/\bin (\d+) min\b/g, 'in $1' + NB + 'Min.'],
    [/\btomorrow night\b/g, 'morgen Abend'], [/\btonight\b/g, 'heute Abend'], [/\btomorrow\b/g, 'morgen'], [/\btoday\b/g, 'heute'], [/ · now$/, ' · jetzt'],
    [/^(\d+) hr (\d+) min$/, '$1' + NB + 'Std. $2' + NB + 'Min.'], [/^(\d+) hr$/, '$1' + NB + 'Std.'], [/^(\d+) min$/, '$1' + NB + 'Min.'], [/^(\d+) days$/, '$1 Tage'], [/^1 day$/, '1 Tag'],
    [/^Timer · (\d+) hr(?: (\d+) min)?$/, (_, h, m) => `Timer · ${h}${NB}Std.${m ? ' ' + m + NB + 'Min.' : ''}`], [/^Timer · (\d+) min$/, 'Timer · $1' + NB + 'Min.'],
    [/\bevery week\b/g, 'jede Woche'], [/\bevery night\b/g, 'jede Nacht'], [/\bevery day\b/g, 'jeden Tag'], [/\b(1st|2nd|3rd|4th|5th)\b/g, (o) => ORD[o]], [/ & /g, ' und '],
    // the bottom bar's line: "Wed Nov 11 · 7° · Tap a curb for its rules"
    [/ · Tap a curb for its rules$/, ' · Tippe auf eine Strassenseite für ihre Regeln'],
    // house numbers and cross streets: "500 to 555", "· Steinenberg to Barfüsserplatz" → "· zwischen Steinenberg und Barfüsserplatz"
    [/^(\d+) to (\d+)(?= |$)/, '$1–$2'], [/^· (.+) to (.+)$/, '· zwischen $1 und $2'],
    // the alerts panel
    [/^(\d+) of (\d+)$/, '$1 von $2'], [/^Next sweep /, 'Nächster Termin: '], [/^Where you parked: /, 'Wo du parkiert hast: '], [/^Pings you /, 'Erinnert dich '],
    [/ and (?=\d|Mo|Di|Mi|Do|Fr|Sa|So|morgen)/g, ' und '],
    [/\ball day on /g, 'den ganzen Tag am '], [/\ball day\b/g, 'den ganzen Tag'], [/, also on holidays\b/g, ', auch an Feiertagen'], [/^Every day /, 'Jeden Tag '],
    [/^Paid (?=\S)/, 'Gebührenpflichtig '], [/^Blue Zone (?=\S)/, 'Blaue Zone '],
    [/^At ([A-Z'].*)$/, 'Bei $1'], [/^([A-ZÄÖÜ0-9'][^·;:€]*?) to ([A-ZÄÖÜ0-9'][^·;:€]*)$/, 'zwischen $1 und $2'],
    // a number of blocks on the readable pages ("1,234 blocks"), the readable pages' counts
    [/^([\d,]+) neighborhoods?$/, (_, n) => unit(n, 'Quartier', 'Quartiere')],
  ];
  // a street page's last words on tickets (city-hoods.mjs): " A ticket is CHF 40, and on some streets the car can be towed."
  function ticketWords(rest) {
    const m = /^ A ticket is (.+?)(,? and (?:on some streets )?the car can be towed)?\.$/.exec(rest || '');
    if (!m) return rest || '';
    // (in Austria the ticket left on the car is an Organstrafverfügung)
    return ` ${AT ? 'Eine Organstrafverfügung' : 'Eine Busse'} kostet ${m[1].replace(MONEY[0], MONEY[1])}${m[2] ? (/some streets/.test(m[2]) ? ', und an manchen Strassen kann das Auto abgeschleppt werden' : ', und das Auto kann abgeschleppt werden') : ''}.`;
  }
  // last, on every text: a number and its unit never part at a line's end ("30 Min.", "CHF 40"), a window stays whole ("8–19 Uhr")
  const TYPESET = [[/(\d) (Std\.|Min\.|Uhr|UHR|Tage|Tagen)/g, `$1${NB}$2`], [/(CHF|€) (\d)/g, `$1${NB}$2`], [/(\d)–(\d)/g, '$1\u2060–\u2060$2']];

  // ---- Germany's German ('de'): the words Switzerland says otherwise, and its numbers, money and clock (the tables above are
  // Switzerland's). Exact strings first, then words inside any text, then ß where German writes it ----
  const DE_EXACT = { 'Fine': 'Bußgeld', 'Neighborhoods': 'Stadtteile', 'Every neighborhood': 'Alle Stadtteile', 'Street cleaning by neighborhood': 'Nach Stadtteil',
    'Ascension Day': 'Christi Himmelfahrt' };
  const DE_WORDS = [[/\bparkieren\b/g, 'parken'], [/\bParkieren\b/g, 'Parken'], [/\bparkierst\b/g, 'parkst'], [/\bparkiert\b/g, 'geparkt'],
    [/\bParkierregeln\b/g, 'Parkregeln'], [/\bParkierkarte\b/g, 'Parkkarte'], [/\bSignale\b/g, 'Schilder'], [/\bSignal\b/g, 'Schild'],
    [/\beine Busse\b/g, 'ein Bußgeld'], [/\bBusse\b/g, 'Bußgeld'], [/\bQuartiere\b/g, 'Stadtteile'], [/\bQuartier\b/g, 'Stadtteil'], [/\binnert\b/g, 'innerhalb von'],
    [/\bausserhalb\b/g, 'außerhalb'], [/\bheisst\b/g, 'heißt'], [/\bSchliessen\b/g, 'Schließen'], [/\bVergrössern\b/g, 'Vergrößern'],
    [/Strasse/g, 'Straße'], [/strasse/g, 'straße'], [/(\d+)'(\d{3})/g, '$1.$2'], [/CHF\u00a0(\d+)\.(\d{2})/g, '$1,$2\u00a0CHF']];
  // ---- Austria's German ('de-AT', Vienna): the words the City of Vienna's pages and signs use (wien.gv.at, read 2026-12-18), over
  // the tables above, which are Switzerland's. Exact strings first, then its rules, then its words inside any text. ----
  const AT_EXACT = {
    // the kinds of kerb, as Vienna's signs say them: the paid zone is the Kurzparkzone, a loading zone the Ladezone
    'Paid parking': 'Kurzparkzone', 'Paid': 'Kurzparkzone', 'Loading zone': 'Ladezone', 'LOADING ZONE': 'LADEZONE', 'Loading zone, any time': 'Ladezone, jederzeit',
    'No parking or stopping': 'Halte- und Parkverbot', 'No parking or stopping, any time': 'Halte- und Parkverbot, jederzeit',
    'No stopping': 'Halte- und Parkverbot', 'NO STOPPING': 'HALTE- UND PARKVERBOT',
    'Fine': 'Strafe', 'a ticket, sometimes a tow': 'Organstrafverfügung, manchmal abgeschleppt', 'What does a ticket cost?': 'Was kostet ein Strafzettel?',
    'Neighborhoods': 'Bezirke', 'Every neighborhood': 'Alle Bezirke', 'Street cleaning by neighborhood': 'Nach Bezirk',
    // Austria's public holidays (Arbeitsruhegesetz § 7 Abs. 2), as city.json names them in English (scripts/cities/vienna.mjs)
    'New Year\'s Day': 'Neujahr', 'Epiphany': 'Heilige Drei Könige', 'Easter Monday': 'Ostermontag', 'Labour Day': 'Staatsfeiertag',
    'Ascension Day': 'Christi Himmelfahrt', 'Whit Monday': 'Pfingstmontag', 'Corpus Christi': 'Fronleichnam', 'Assumption Day': 'Mariä Himmelfahrt',
    'Austrian National Day': 'Nationalfeiertag', 'All Saints\' Day': 'Allerheiligen', 'Immaculate Conception': 'Mariä Empfängnis',
    'Christmas Day': 'Christtag', 'St. Stephen\'s Day': 'Stefanitag',
  };
  // a fact's label, a narrow column
  const FACT_AT = { 'Paid': 'Gebühr', 'Loading zone': 'Ladezone', 'Fine': 'Strafe' };
  const RULES_AT = [
    // the car pill's label while its side's window is on ("Your car: sweeping now. Open its side"), and the alerts toast's night
    [/\bsweeping now\b/g, 'jetzt Reinigung'], [/\b(no parking|loading zone|permit holders only) now\b/g, (_, w) => 'jetzt ' + ({ 'no parking': 'Parkverbot', 'loading zone': 'Ladezone', 'permit holders only': 'nur mit Parkpickerl' })[w]],
    [/\. We'll ping you ~(\d{1,2}(?::\d{2})? ?(?:AM|PM)) (tonight|that night) to move it\.$/, (_, t, w) => `. Wir erinnern dich ${w === 'tonight' ? 'heute Abend' : 'an diesem Abend'} gegen ${en24(t)} ans Wegfahren.`],
    // a loading zone's words (index.html's no parking words for a rule flagged 1024: scripts/cities/city-page.mjs banWord)
    [/^Loading zone now · until (.+)$/, (_, t) => 'Jetzt Ladezone · bis ' + en24(t)], [/^Loading zone until (.+)$/, (_, t) => 'Ladezone bis ' + en24(t)],
    [/(^|; )Loading zone (?=\S)/g, '$1Ladezone '], [/\bloading zone\b/g, 'Ladezone'], [/, for vehicles loading\b/g, ', ausgenommen Ladetätigkeit'],
    [/^Paid (?=\S)/, 'Kurzparkzone '], [/ · paid$/, ' · Kurzparkzone'],
    [/, Austria$/, ', Österreich'],
    // the about page's description, its list with no comma before "und"
    [/^Parking rules in (.+?), block by block: (.+), and free alerts\.$/, (_, c, x) => `Parkregeln in ${c}, Abschnitt für Abschnitt: ${parts(x)} und kostenlose Benachrichtigungen.`],
    // the map's name (the page's heading and its label): a "Parkkarte" reads as a parking card
    [/^(.+?) parking rules map: (.+?) on every block, with alerts$/, 'Karte der Parkregeln in $1: jeder Abschnitt, mit Benachrichtigungen'],
    [/^(.+) parking map$/, 'Karte der Parkregeln in $1'],
    // the street pages' note on their sources, with the districts' own (scripts/cities/city-hoods.mjs sourceNote)
    [/^Schedules from (.+), as CURB's map has them \(built (\w{3}) (\d{1,2}), (\d{4})\)\. Neighborhoods:$/, (_, x, m, d, y) => `Die Regeln aus ${x.replace(/^(.+?)'s open data$/, 'den offenen Daten von $1')}, wie die Karte von CURB sie hat (erstellt am ${d}. ${MON[m] || m} ${y}). Bezirke:`],
    [/^, license: (.+)\.$/, ', Lizenz: $1.'],
    [/ on public holidays\b/g, ' an Feiertagen'],
  ];
  // Austria's words for the Swiss ones inside any text (the tables above), then its spelling, months and money
  const AT_WORDS = [[/\bParkkarten-Zonen\b/g, 'Parkpickerl-Zonen'], [/\bmit einer Parkkarte\b/g, 'mit einem Parkpickerl'], [/\bParkkarte\b/g, 'Parkpickerl'], [/\bPARKKARTE\b/g, 'PARKPICKERL'],
    [/\bparkieren\b/g, 'parken'], [/\bParkieren\b/g, 'Parken'], [/\bparkierst\b/g, 'parkst'], [/\bparkiert\b/g, 'geparkt'],
    [/\bParkierregeln\b/g, 'Parkregeln'], [/\bParkierkarte\b/g, 'Parkkarte'], [/\bSignale\b/g, 'Schilder'], [/\bSignal\b/g, 'Schild'],
    [/\bEine Busse kostet\b/g, 'Eine Organstrafverfügung kostet'], [/\beine Busse\b/g, 'eine Strafe'], [/\beiner Busse\b/g, 'einer Strafe'], [/\bBussen\b/g, 'Strafen'], [/\bBusse\b/g, 'Strafe'],
    [/\bein Quartier\b/g, 'einen Bezirk'], [/\bQuartiere\b/g, 'Bezirke'], [/\bQuartier\b/g, 'Bezirk'], [/\binnert\b/g, 'innerhalb von'],
    [/\bausserhalb\b/g, 'außerhalb'], [/\bheisst\b/g, 'heißt'], [/\bSchliessen\b/g, 'Schließen'], [/\bVergrössern\b/g, 'Vergrößern'],
    [/Strasse/g, 'Straße'], [/strasse/g, 'straße'], [/(\d+)'(\d{3})/g, '$1.$2'], [/\bWischmaschine\b/g, 'Kehrmaschine'],
    // German quotation marks, not Switzerland's guillemets: „Teilen“
    [/«([^«»]*)»/g, '„$1“'],
    [/\bJanuar\b/g, 'Jänner'], [/\bJan\./g, 'Jän.'],
    // the euro sign first, as the HANDYPARKEN app's tariff writes it ("€ 1,70 / 30 Minuten"): "3,40 €" → "€ 3,40", before a whole
    // amount only (the character before is read from the string, not looked behind: Safari before 16.4 can't parse a lookbehind,
    // and the whole layer failed)
    [/(\d[\d.]*(?:,\d{2})?)\u00a0€/g, (m, n, at, s) => (/[\d.,]/.test(s[at - 1] || '') ? m : '€\u00a0' + n)],
    // a date that ends a sentence keeps one period ("nächster Termin Nacht auf Mi 30.12.")
    [/(\d{1,2}\.\d{1,2}\.)\./g, '$1']];
  // Austria says "Sie": the City of Vienna's pages, its HANDYPARKEN app and WienMobil address their readers so (read 2026-12-18).
  // The tables' "du" (Switzerland's and Germany's) turned formal after Austria's words: "du" with its verb, "dir", the
  // imperatives, then "dich" and "dein…" (lib/i18n-de.test.mjs reads every fixed string and the page's sentences for any "du" left)
  const AT_SIE = [
    [/\b([Ww])o du geparkt hast\b/g, '$1o Sie geparkt haben'], [/\bwo du als Nächstes parkst\b/g, 'wo Sie als Nächstes parken'],
    [/\bwo du in (.+?) parken kannst\b/g, 'wo Sie in $1 parken können'], [/\bwo und wann du zahlst\b/g, 'wo und wann Sie zahlen'],
    [/\bwenn du sie das nächste Mal öffnest\b/g, 'wenn Sie sie das nächste Mal öffnen'], [/\bmusst du\b/g, 'müssen Sie'],
    [/\bwo du bist\b/g, 'wo Sie sind'], [/\bDu bist\b/g, 'Sie sind'], [/\bDu kannst\b/g, 'Sie können'], [/\bDu hast\b/g, 'Sie haben'],
    [/\b([Ww])ünsch sie dir\b/g, '$1ünschen Sie sie sich'], [/\b([Ww])ünsch dir\b/g, '$1ünschen Sie sich'], [/\bSieh dir\b/g, 'Sehen Sie sich'],
    [/\bSchick dir\b/g, 'Schicken Sie sich'],
    [/\b(Tipp|tipp|Versuch|versuch|Erlaub|Prüf|Füg|füg|Wähl|Schalt|schalt|Nutz|Blend|Verschieb|verschieb|Kopier|Zoom|Aktualisier|Setz|Find)e\b/g, '$1en Sie'],
    [/(^|[^\p{L}])([Öö])ffne(?![\p{L}])/gu, '$1$2ffnen Sie'], [/\b([Ss])uche eine\b/g, '$1uchen Sie eine'], [/\b([Tt])este nochmals\b/g, '$1esten Sie nochmals'],
    [/\bFahr\b/g, 'Fahren Sie'], [/\bSchick\b/g, 'Schicken Sie'], [/\bSchau\b/g, 'Schauen Sie'], [/\bLies\b/g, 'Lesen Sie'],
    [/\bdich\b/g, 'Sie'], [/\b[Dd]ein(e[nmrs]?)?\b/g, (_, e) => 'Ihr' + (e || '')]];
  // a text's last step, its dialect's: Switzerland writes ss for ß (owner, 2026-12-15), Germany and Austria say their own words
  const finish = (s) => (CH ? s.replace(/ß/g, 'ss') : (AT ? [...AT_WORDS, ...AT_SIE] : DE_WORDS).reduce((x, [re, rep]) => x.replace(re, rep), s));

  // `fact`: it is a fact's label (FACT first)
  function de(text, fact) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    const key = core.replace(/\u00a0/g, ' ');   // the page keeps a last word on its line with a no-break space ("leave the&nbsp;car.")
    let s;
    if (fact && AT && has(FACT_AT, key)) s = FACT_AT[key];
    else if (fact && has(FACT, key)) s = FACT[key];
    else if (AT && has(AT_EXACT, key)) s = AT_EXACT[key];
    else if (!CH && !AT && has(DE_EXACT, key)) s = DE_EXACT[key];
    else if (has(EXACT, key)) s = EXACT[key];
    else {
      s = core;
      for (const [en, t] of PHRASES) if (s.includes(en)) s = s.split(en).join(t);
      if (AT) for (const [re, rep] of RULES_AT) s = s.replace(re, rep);
      for (const [re, rep] of RULES) s = s.replace(re, rep);
    }
    for (const [re, rep] of TYPESET) s = s.replace(re, rep);
    return lead + finish(s) + tail;
  }
  const skip = (el) => !el || el.closest('script,style,noscript,.leaflet-tile-pane,[data-no-i18n]');
  const done = new WeakMap();   // node → the German it was given, so a re-render of the same text is translated again
  function translateText(n) {
    if (skip(n.parentElement)) return;
    if (done.get(n) === n.data) return;
    const t = de(n.data, !!(n.parentElement && n.parentElement.classList.contains('fl')));
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      // (set only when it changes: setting an attribute to the value it has is a mutation too, which wakes the observer again)
      if (v && has(ATTR, v.trim())) { const t = finish(ATTR[v.trim()]); if (t !== v) el.setAttribute(a, t); }
      // labels built with a value ("Switch to the East side", "Your car: …", "Basel parking map") go through the rules
      else if (v && /\b(side|block|curb|parked|car|map|Map|Pickup|Van|Taxi|Convertible|wagon)\b/.test(v)) { const t = de(v); if (t !== v) el.setAttribute(a, t); }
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
    if (fixed()) return 'de';
    let v = ''; try { v = localStorage.getItem('curbLang') || ''; } catch (_) {}
    if (v === 'de' || v === 'en') return v;
    // German by default, as the French pages are French (owner pick 2026-12-13): English only for a browser whose first language
    // is English. Never the IP: it says where someone is, not what they read.
    return /^en\b/i.test(navigator.language || '') ? 'en' : 'de';
  }
  function setLang(v) {
    try { localStorage.setItem('curbLang', v); } catch (_) {}
    if (fixed()) { const a = document.querySelector('link[rel="alternate"][hreflang="en"]'); location.href = a ? new URL(a.href).pathname : '/'; return; }   // its path: the page's own origin, never curb.guide from a preview
    location.reload();
  }
  let on = false;

  // the city's own sentences, [english, german], longest first (so a sentence wins over a word inside it)
  function addPhrases(words) {
    for (const [en, w] of words || []) if (en && w && !PHRASES.some(([e]) => e === en)) PHRASES.push([en, w]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);
  }
  // `words`: the city's own sentences; `dialect`: 'de-CH' (Basel, the default), 'de' (Germany) or 'de-AT' (Austria: Vienna);
  // `opts.read`: a readable page (/<id>/about, /<id>/n), whose language item is a link by its breadcrumb and whose title and
  // description are read in German too
  const tag = () => (CH ? 'de-CH' : AT ? 'de-AT' : 'de');
  function startI18n(words, dialect, opts = {}) {
    AT = dialect === 'de-AT'; CH = dialect !== 'de' && !AT;
    addPhrases(words);
    on = langOf() === 'de';
    if (on) document.documentElement.lang = tag();
    const run = () => {
      // the ⓘ menu's language item names the other language, in that language
      const item = document.getElementById('imLang');
      if (item) {
        const b = item.querySelector('.im-tx b'), s = item.querySelector('.im-tx small');
        if (b) b.textContent = on ? 'English' : 'Deutsch';
        if (s) s.textContent = on ? 'See the map in English' : 'Karte auf Deutsch ansehen';
        item.onclick = () => setLang(on ? 'en' : 'de');
      }
      if (opts.read) {
        const crumbs = document.querySelector('.crumbs');
        if (crumbs && !document.getElementById('langLink')) {
          const a = document.createElement('a');
          a.id = 'langLink'; a.href = '#'; a.lang = on ? 'en' : tag(); a.setAttribute('data-no-i18n', '');
          a.textContent = on ? 'In English' : 'Auf Deutsch'; a.style.marginLeft = 'auto';
          a.onclick = (e) => { e.preventDefault(); setLang(on ? 'en' : 'de'); };
          crumbs.appendChild(a);
        }
      }
      if (!on) return;
      if (opts.read) {
        document.title = de(document.title.replace(/ \| CURB$/, '')) + ' | CURB';
        const d = document.querySelector('meta[name="description"]'); if (d) d.setAttribute('content', de(d.getAttribute('content')));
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
  // The page's texts that never reach the screen's DOM (the share sheet, a calendar event), in German while the page is
  const text = (t) => (on ? de(String(t)) : t);
  // for tests and the build: the translation alone, in a dialect ('de-CH' by default, 'de', 'de-AT')
  const translate = (t, o = {}) => { const was = [CH, AT]; AT = o.dialect === 'de-AT'; CH = o.dialect !== 'de' && !AT; try { return de(String(t), !!o.fact); } finally { [CH, AT] = was; } };
  const api = { de: translate, startI18n, addPhrases, text, on: () => on, now: () => new Date() };
  Object.assign(root, { CURB_DE: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
