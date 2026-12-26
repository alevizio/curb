/* CURB · Italian on a city page that offers it (Florence: city.json `languages`, scripts/cities/city-page.mjs), and on its
   readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs). Built like lib/i18n-sv.js: the page is built in
   English from index.html, and this layer translates what it shows, text and labels, once the page has drawn and then as it
   changes (a MutationObserver). Fixed strings come from EXACT, sentences inside longer text from PHRASES (the city's own
   words are added by the page), and the phrases the page builds (times, dates, countdowns, sides, weeks) from RULES.
   The words are the ones Florence's signs, the Comune and Alia use: pulizia strada (street cleaning), divieto di sosta,
   rimozione forzata, multa, giorni festivi, lato pari / dispari, rioni; "tu", as Alia's own pages speak ("Puoi parcheggiare!");
   the 24 hour clock as the signs write it ("0–6", "13.30–18.30", "ore 21") and dates day first ("ven 25 dic", "25/12"). A
   window from midnight is named by its night, as the Comune names it ("nella notte tra il 1° ed il 2 maggio"): CURB's English
   "Thu night 12/24 → Fri 12 to 6 AM" is "notte tra gio e ven 25/12, ore 0–6", the date of the morning the sign names.
   The map's tiles and curb lines are left alone. Switching language reloads the page (the ⓘ menu's language item, or the
   link on a readable page); the choice is kept in localStorage (curbLang, shared with the other layers), else the page is in
   Italian unless the browser's first language is English (the French pages' rule, owner pick 2026-12-13). */
(function (root) {
  'use strict';
  const DOWS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DOW = { Sun: 'dom', Mon: 'lun', Tue: 'mar', Wed: 'mer', Thu: 'gio', Fri: 'ven', Sat: 'sab' };
  // the sign badges, in capitals
  const DOW_UP = { SUN: 'DOM', MON: 'LUN', TUE: 'MAR', WED: 'MER', THU: 'GIO', FRI: 'VEN', SAT: 'SAB' };
  const DAY_SHORT_LONG = { Sun: 'domenica', Mon: 'lunedì', Tue: 'martedì', Wed: 'mercoledì', Thu: 'giovedì', Fri: 'venerdì', Sat: 'sabato' };
  const DAY_LONG = { Sunday: 'domenica', Monday: 'lunedì', Tuesday: 'martedì', Wednesday: 'mercoledì', Thursday: 'giovedì', Friday: 'venerdì', Saturday: 'sabato' };
  // "on Wednesdays": il mercoledì, la domenica (Italian names a weekday's every week with its article)
  const DAYS_PL = { Sunday: 'la domenica', Monday: 'il lunedì', Tuesday: 'il martedì', Wednesday: 'il mercoledì', Thursday: 'il giovedì', Friday: 'il venerdì', Saturday: 'il sabato' };
  const MON = { Jan: 'gen', Feb: 'feb', Mar: 'mar', Apr: 'apr', May: 'mag', Jun: 'giu', Jul: 'lug', Aug: 'ago', Sep: 'set', Sept: 'set', Oct: 'ott', Nov: 'nov', Dec: 'dic' };
  const MONTH = { January: 'gennaio', February: 'febbraio', March: 'marzo', April: 'aprile', May: 'maggio', June: 'giugno', July: 'luglio',
    August: 'agosto', September: 'settembre', October: 'ottobre', November: 'novembre', December: 'dicembre' };
  const SIDE = { Northeast: 'nord-est', Northwest: 'nord-ovest', Southeast: 'sud-est', Southwest: 'sud-ovest', North: 'nord', South: 'sud', East: 'est', West: 'ovest' };
  // the year's holidays (city.json, in English) as Italians name them
  const HOLIDAY = { 'New Year\'s Day': 'Capodanno', Epiphany: 'Epifania', 'Easter Sunday': 'Pasqua', 'Easter Monday': 'Lunedì dell\'Angelo',
    'Liberation Day': 'Festa della Liberazione', 'Labour Day': 'Festa del Lavoro', 'Republic Day': 'Festa della Repubblica',
    'San Giovanni, Florence\'s patron day': 'San Giovanni, patrono di Firenze', Ferragosto: 'Ferragosto', 'St Francis of Assisi': 'San Francesco d\'Assisi',
    'All Saints\' Day': 'Ognissanti', 'Immaculate Conception': 'Immacolata Concezione', 'Christmas Day': 'Natale', 'St Stephen\'s Day': 'Santo Stefano' };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const NB = '\u00a0';
  // 8AM → 8, 4PM → 16, 9:30AM → 9.30 (the signs and the Comune write "0.00-6.00", "13.30-18.30"); a window's end at midnight is
  // 24, as the signs write it, its start 0
  const h24 = (h, m, ap, end) => { let H = (+h % 12) + (/p/i.test(ap) ? 12 : 0); if (end && H === 0 && !+(m || 0)) H = 24; return H + (m && +m ? '.' + m : ''); };
  const win = (a, b, x, c, d, y) => h24(a, b, x) + '–' + h24(c, d, y, true);
  const SIDES = 'Northeast|Northwest|Southeast|Southwest|North|South|East|West';
  const DOWS = DOWS_EN.join('|'), MONS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';
  const MONTHS_RE = Object.keys(MONTH).join('|');

  // The night after `d` ("Thu" → "ven") and the date after month/day (the English writes it month first), in the year it falls:
  // this year, or the next when that date is over two months past (the page shows dates up to about a year ahead).
  const nextDow = (d) => DOW[DOWS_EN[(DOWS_EN.indexOf(d) + 1) % 7]];
  const night = (d) => `notte tra${NB}${DOW[d]} e${NB}${nextDow(d)}`;
  function nextDate(mo, da) {
    const now = api.now(), y = now.getFullYear(), today = Date.UTC(y, now.getMonth(), now.getDate());
    let t = Date.UTC(y, mo - 1, da);
    if (t < today - 60 * 864e5) t = Date.UTC(y + 1, mo - 1, da);
    const n = new Date(t + 864e5);
    return n.getUTCDate() + '/' + (n.getUTCMonth() + 1);
  }

  const EXACT = {
    // menu
    'Sweep alerts': 'Avvisi', 'None on yet': 'Nessuno attivo', 'How CURB works': 'Come funziona CURB',
    'Curb colors, sweeping & alerts': 'Colori, pulizia strade e avvisi', 'Neighborhoods': 'Rioni',
    'About CURB': 'Info su CURB', 'What it does & data sources': 'Cosa fa e da dove vengono i dati', 'Share': 'Condividi',
    'Support CURB': 'Sostieni CURB', 'Keep it free & ad-free': 'Gratis e senza pubblicità', 'Cities': 'Città',
    'CURB in more cities, or ask for yours': 'CURB in altre città, o chiedi la tua', 'Other cities': 'Altre città',
    'Rules & holidays': 'Regole e festivi', 'Street sweeping maps for': 'Mappe della pulizia strade per',
    'Feedback': 'Commenti', 'Rate': 'Valuta', 'Open source': 'Open source', 'Privacy': 'Privacy',
    'Get the iOS app': 'Scarica l\'app per iOS', 'CURB on the App Store': 'CURB sull\'App Store',
    'Android beta': 'Beta Android', 'Join on Google Play': 'Partecipa su Google Play', 'Android beta: join on Google Play': 'Beta Android: partecipa su Google Play',
    // top bar, chips, legend, layers
    'All': 'Tutti', 'Layers': 'Livelli', 'Map details': 'Dettagli della mappa', 'Permit zones': 'Zone con permesso', 'Loading zones': 'Zone di carico e scarico',
    'Meters': 'Parcometri', 'Beta': 'Beta', 'Truck routes': 'Percorsi delle spazzatrici', 'Permit areas': 'Aree con permesso', 'Truck route': 'Percorso della spazzatrice',
    'Clear': 'Libero', 'Soon': 'Presto', 'Now': 'Ora', 'Fine': 'Multa', 'Soon · within 24h': 'Presto · entro 24 ore', 'Now · under 3h': 'Ora · meno di 3 ore',
    '· within 24h': '· entro 24 ore', '· under 3h': '· meno di 3 ore',
    'Find your spot': 'Trova il tuo posto', 'Tap locate, search a street, or tap the map where you parked.': 'Tocca Trovami, cerca una strada o tocca la mappa dove hai parcheggiato.',
    'New here? What CURB does →': 'Nuovo qui? Ecco cosa fa CURB →',
    // welcome card
    'A preview': 'Un\'anteprima', 'a preview': 'un\'anteprima', ', built on the City\'s open data.': ', fatta con gli open data del Comune.', 'clear': 'libero',
    'sweeps soon': 'pulizia a breve', 'move it now': 'spostala ora', 'Show me the map': 'Mostrami la mappa', 'How it works →': 'Come funziona →',
    'CURB also maps other cities.': 'CURB c\'è anche in altre città.', 'See them all →': 'Vedile tutte →',
    'Street cleaning by neighborhood': 'Pulizia strade per rione', 'Free, no account. Built on': 'Gratis, senza account. Fatta con', 'Free, no account.': 'Gratis, senza account.',
    // a calendar event's words (CURB_IT.text: scripts/cities/city-page.mjs)
    'Street sweeping starts now. Move your car.': 'Inizia ora la pulizia della strada. Sposta l\'auto.', 'Street sweeping starts. Move your car.': 'Inizia la pulizia della strada. Sposta l\'auto.',
    'Block:': 'Tratto:', 'Move your car in 30 min': 'Sposta l\'auto tra 30 min',
    '. The posted sign always wins.': '. Vale sempre il cartello sul posto.',
    'CURB didn\'t load': 'CURB non si è caricato', 'Part of the map didn\'t download. Check your connection and try again.': 'Una parte della mappa non si è scaricata. Controlla la connessione e riprova.',
    'Try again': 'Riprova',
    // iPhone: Home Screen
    'Get sweep alerts': 'Ricevi gli avvisi', 'Get the free iPhone app': 'Scarica l\'app gratuita per iPhone',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Aggiungi questa mappa alla schermata Home per ricevere gli avvisi su iPhone:',
    'Tap the': 'Tocca il', 'button': 'pulsante', 'in Safari\'s toolbar': 'nella barra di Safari', 'Choose': 'Scegli', 'Add to Home Screen': 'Aggiungi alla schermata Home',
    'Open CURB from its new icon, then tap': 'Apri CURB dalla nuova icona, poi tocca', '🔔 Sweep alerts': '🔔 Avvisi',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': 'È già nella schermata Home? Assicurati di averla aperta dall\'icona (non da Safari) e riprova.',
    'On this device': 'Su questo dispositivo', 'Add CURB to your Home Screen': 'Aggiungi CURB alla schermata Home',
    'Safari on iPhone shows alerts only from a Home Screen web app: tap Share, then Add to Home Screen, and turn alerts on from there.':
      'Safari su iPhone mostra gli avvisi solo da un\'app web nella schermata Home: tocca Condividi, poi Aggiungi alla schermata Home, e attiva gli avvisi da lì.',
    // sheet
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'Ecco la regola di questo lato. 🔔 Avvisi ti avvisa circa 30 min prima della spazzatrice.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'Ecco la regola di questo lato. 🔔 Avvisi ti avvisa circa 30 min prima del divieto di sosta.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you around 9 PM the evening before it starts.': 'Ecco la regola di questo lato. 🔔 Avvisi ti avvisa verso le 21 della sera prima.',
    'Park until': 'Parcheggia fino a', 'Restricted': 'Divieto di sosta', 'Sweeping now': 'Pulizia in corso', 'Posted sign': 'Vedi il cartello',
    'Metered': 'A pagamento', 'Calendar': 'Calendario', 'Google Calendar': 'Google Calendar', 'Apple / .ics': 'Apple / .ics', 'Calendar file (.ics)': 'File calendario (.ics)',
    'Turn off alerts': 'Disattiva gli avvisi', 'Keep them on': 'Tienili attivi', 'Alert style': 'Stile degli avvisi', 'Customize ▸': 'Personalizza ▸', 'Intensity': 'Intensità',
    'Light': 'Leggera', 'Normal': 'Normale', 'Intense': 'Intensa', 'Voice': 'Tono', 'Cheeky': 'Spiritoso', 'Drill': 'Sergente', 'Deadpan': 'Impassibile', 'Send me a test': 'Mandami una prova',
    'Just the heads-up 30 min before': 'Solo l\'avviso 30 min prima', 'Night before, morning of + 30 min before': 'La sera prima, la mattina stessa + 30 min prima',
    'Loud. Urgent. MOVE THE CAR.': 'Forte. Urgente. SPOSTA L\'AUTO.', 'Dry. The receipts do the talking': 'Asciutto. Parlano i fatti',
    // the sheet's footer: "The posted sign wins. Temporary signs & holidays override."
    'The': '', 'posted sign': 'Il cartello sul posto', 'wins. Temporary signs & holidays override.': 'vale sempre. Cartelli temporanei e festivi hanno la precedenza.',
    'Data notes ▸': 'Note sui dati ▸', 'Doesn\'t match the posted sign?': 'Non corrisponde al cartello?', 'Report a fix →': 'Segnala una correzione →',
    'Other side': 'Altro lato', 'STREET CLEANING': 'PULIZIA STRADA', 'see posted sign': 'vedi il cartello', 'Odd side': 'Lato dispari', 'Even side': 'Lato pari',
    'Sweep alerts are on': 'Avvisi attivi', '✓ Alerts on': '✓ Avvisi attivi', 'Curbside': 'Lato strada', 'This block': 'Questo tratto',
    // the card's facts (label over value), its schedule heading and its share button; the bottom bar's day button
    'Sweeps': 'Pulizia', 'In': 'Tra', 'When': 'Quando', 'Ends in': 'Finisce tra', 'Other sides': 'Altri lati', 'Schedule': 'Orari',
    // off season (a sweep past its season's break): "No sweeping until" over "May"
    'No sweeping until': 'Niente pulizia fino a',
    'Share this block': 'Condividi questo tratto', 'Any day': 'Ogni giorno', 'Click for details & alerts': 'Clicca per dettagli e avvisi',
    // a holiday's card (a day cleaning stops on a holiday: its sign shows the working days symbol) and a listed date's badge
    'City holiday': 'Giorno festivo', 'No street sweeping': 'Niente pulizia', 'No parking rule off': 'Divieto di sosta sospeso', 'NO MORE DATES': 'NESSUNA ALTRA DATA',
    'the last date posted': 'l\'ultima data indicata', 'Holiday schedule': 'Orario festivo', 'Regular sweeps off': 'Pulizia regolare sospesa',
    // alerts panel
    'Your curbs': 'I tuoi lati', 'No alerts on yet.': 'Nessun avviso attivo.', 'Tap the curb where you parked, then': 'Tocca il lato dove hai parcheggiato, poi',
    '. You can have alerts on for up to 5 curbs.': '. Puoi tenere attivi gli avvisi per al massimo 5 lati.', 'Night before + 30 min before': 'La sera prima + 30 min prima',
    'Warm, funny, on your side': 'Simpatico, ironico, dalla tua parte', 'Not getting alerts? ▸': 'Non ricevi gli avvisi? ▸',
    'Allow notifications for curb.guide in this browser\'s site settings.': 'Consenti le notifiche per curb.guide nelle impostazioni del sito di questo browser.',
    'A Focus or Do Not Disturb mode holds alerts back.': 'Una modalità Full immersion o Non disturbare blocca gli avvisi.',
    'Send yourself a test above. It should arrive within a few seconds.': 'Mandati una prova qui sopra. Dovrebbe arrivare in pochi secondi.',
    'Show on map': 'Mostra sulla mappa', 'Turn off': 'Disattiva', 'Turn off all': 'Disattiva tutti', 'No sweep coming up here.': 'Nessuna pulizia in arrivo qui.',
    'Loading the schedule…': 'Carico gli orari…',
    // "I moved my car" (a push's button, then the page's banner)
    'I moved my car': 'Ho spostato l\'auto', 'Moved your car?': 'Hai spostato l\'auto?', 'Saving…': 'Salvo…', 'Undoing…': 'Annullo…', 'Undo': 'Annulla',
    'Parking spot cleared. CURB will alert you where you park next.': 'Posto cancellato. CURB ti avviserà dove parcheggi la prossima volta.',
    'That sweep is over. Alerts stay on for the next one.': 'Quella pulizia è finita. Gli avvisi restano attivi per la prossima.',
    'Alerts aren\'t on for this curb anymore.': 'Gli avvisi per questo lato non sono più attivi.',
    'Couldn\'t reach CURB. Try again.': 'Non riesco a raggiungere CURB. Riprova.', 'Turn notifications on for CURB in Settings, then try again.': 'Attiva le notifiche di CURB in Impostazioni, poi riprova.',
    // the parking timer (lib/curb-timer.js, index.html timerHtml) and its row in the alerts panel
    'Parking timer': 'Timer della sosta', 'Start one ▸': 'Avvialo ▸', 'Start a timer': 'Avvia un timer', 'Timer': 'Timer',
    'We\'ll ping you about 10 minutes before it\u00a0ends': 'Ti avvisiamo circa 10 minuti prima che\u00a0scada',
    'We\'ll ping you about 10 minutes before it\u00a0ends.': 'Ti avvisiamo circa 10 minuti prima che\u00a0scada.',
    'Pings you about 10 minutes before it\u00a0ends': 'Ti avvisa circa 10 minuti prima che\u00a0scada',
    'Paid until': 'Pagato fino a', 'Start': 'Avvia', 'Stop': 'Ferma', '+30 min': '+30 min', 'Timer stopped.': 'Timer fermato.',
    'Couldn\'t save the timer, try again.': 'Non riesco a salvare il timer, riprova.', 'Couldn\'t stop the timer, try again.': 'Non riesco a fermare il timer, riprova.',
    'Pick the time your meter runs out.': 'Scegli l\'ora in cui scade la sosta.', 'Allow notifications to get the timer\'s ping.': 'Consenti le notifiche per ricevere l\'avviso del timer.',
    'Allow notifications for CURB in Settings to get the timer\'s ping.': 'Consenti le notifiche di CURB in Impostazioni per ricevere l\'avviso del timer.',
    'All alerts off.': 'Tutti gli avvisi disattivati.', 'All alerts and your timer are off.': 'Tutti gli avvisi e il timer sono disattivati.',
    // map and labels
    '© OpenStreetMap contributors, © Protomaps': '© contributori di OpenStreetMap, © Protomaps',
    // toasts
    'Alert style saved': 'Stile degli avvisi salvato', 'Back online. Refreshing.': 'Di nuovo online. Aggiorno.', 'Found you.': 'Trovato.',
    'Link copied.': 'Link copiato.', 'Link copied. Text it to a friend.': 'Link copiato. Mandalo a un amico.', 'Link copied. Text it to whoever asked.': 'Link copiato.',
    'Link copied. Send it to whoever needs the car.': 'Link copiato. Mandalo a chi deve usare l\'auto.', 'Share where I parked': 'Condividi dove ho parcheggiato',
    'Your car': 'La tua auto', 'The car': 'L\'auto', 'now': 'ora',
    // the Sweep alerts panel's line for a sweep with no ping left, or one the car was moved for (index.html pingLine)
    'No more pings before this sweep': 'Nessun altro avviso prima di questa pulizia',
    'You moved your car: no more pings this sweep': 'Hai spostato l\'auto: nessun altro avviso per questa pulizia',
    'Bold red car': 'Auto rosso fuoco', 'Pickup': 'Pick-up', 'Van': 'Furgone', 'Taxi': 'Taxi', 'Convertible': 'Cabriolet',
    'Sports car': 'Auto sportiva', 'Surf wagon': 'Station wagon con tavola da surf',
    'Search failed. Try again.': 'Ricerca non riuscita. Riprova.', 'No upcoming sweep on this side to alert on.': 'Nessuna pulizia in arrivo su questo lato da segnalare.',
    'Could not send a test. Try again.': 'Non riesco a mandare una prova. Riprova.', 'Could not send a test.': 'Non riesco a mandare una prova.',
    'Allow notifications to get move-your-car alerts.': 'Consenti le notifiche per ricevere gli avvisi per spostare l\'auto.', 'Allow notifications to feel a test.': 'Consenti le notifiche per ricevere una prova.',
    'Notifications are blocked. Re-enable them in your browser settings, then retry.': 'Le notifiche sono bloccate. Riattivale nelle impostazioni del browser e riprova.',
    'Notifications are blocked. Re-enable them to test.': 'Le notifiche sono bloccate. Riattivale per provare.',
    'This browser does not support push alerts. Use Calendar instead.': 'Questo browser non supporta le notifiche push. Usa il Calendario.',
    'Test sent. Check your notifications. 🔔': 'Prova inviata. Controlla le notifiche. 🔔', 'Sending a test. Check your lock screen. 🔔': 'Invio una prova. Guarda la schermata di blocco. 🔔',
    'Reminder downloaded. Open it to add to your calendar.': 'Promemoria scaricato. Aprilo per aggiungerlo al calendario.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'Tutti i colori corrispondenti sono nascosti. Mostrali di nuovo nella legenda (in basso a sinistra).',
    'Couldn\'t load the curbs. Pan and try again.': 'Non riesco a caricare le strade. Sposta la mappa e riprova.',
    'CURB isn\'t in your city yet.': 'CURB non c\'è ancora nella tua città.', 'Request it, and we\'ll look at building it': 'Chiedila, e valuteremo di farla',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Gli avvisi sono disattivati su questo dispositivo. Tocca Avvisi su un lato per riattivarli.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Gli avvisi sono disattivati su questo dispositivo. Tocca Avvisi per riattivarli.',
    'No swept curb within 80 m. Tap your block on the map.': 'Nessuna strada con pulizia entro 80 m. Tocca il tuo tratto sulla mappa.',
    // a location, notifications or a save that failed, and the Sweep alerts panel's switches
    'Allow notifications for CURB in Settings to get sweep alerts.': 'Consenti le notifiche di CURB in Impostazioni per ricevere gli avvisi.',
    'Notifications are on': 'Notifiche attive', 'Off in iPhone Settings': 'Disattivate nelle Impostazioni di iPhone',
    'Blocked in this browser': 'Bloccate in questo browser', 'Turn off all alerts': 'Disattiva tutti gli avvisi', 'Turning off…': 'Disattivo…',
    'Notifications are blocked. Allow them for curb.guide in your browser settings, then try again.': 'Le notifiche sono bloccate. Consentile per curb.guide nelle impostazioni del browser e riprova.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB first.': 'Le notifiche di CURB sono disattivate. Prima attivale in Impostazioni → Notifiche → CURB.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB, then test again.': 'Le notifiche di CURB sono disattivate. Attivale in Impostazioni → Notifiche → CURB e riprova.',
    'Turn notifications back on for CURB in Settings, then turn alerts off here.': 'Riattiva le notifiche di CURB in Impostazioni, poi disattiva gli avvisi qui.',
    'Update the app from the App Store to test on iPhone. Your alerts still work.': 'Aggiorna l\'app dall\'App Store per provare su iPhone. I tuoi avvisi funzionano comunque.',
    'Couldn\'t reach Apple\'s push service. Check your connection, then test again.': 'Non riesco a raggiungere il servizio push di Apple. Controlla la connessione e riprova.',
    'This browser can\'t show alerts, so it can\'t ping you when time\'s almost up.': 'Questo browser non può mostrare avvisi, quindi non può avvisarti quando il tempo sta per scadere.',
    'Saved. Each curb\'s alerts switch to it when you next open that curb.': 'Salvato. Gli avvisi di ogni lato lo useranno la prossima volta che lo apri.',
    'Couldn\'t save, try again.': 'Non riesco a salvare, riprova.',
    'Couldn\'t save your alert style, try again.': 'Non riesco a salvare lo stile degli avvisi, riprova.',
    'Couldn\'t turn alerts off, try again.': 'Non riesco a disattivare gli avvisi, riprova.',
    'Couldn\'t clear the spot, try again.': 'Non riesco a cancellare il posto, riprova.',
    'Couldn\'t load the schedule. Its alerts still work.': 'Non riesco a caricare gli orari. Gli avvisi funzionano comunque.',
    'Couldn\'t load this block\'s rules. Tap it, or pan and try again.': 'Non riesco a caricare le regole di questo tratto. Toccalo, o sposta la mappa e riprova.',
    'Can\'t find your location right now. Try again, or tap where you parked.': 'Non trovo la tua posizione adesso. Riprova, o tocca dove hai parcheggiato.',
    'Couldn\'t get a fix in time. Try again, or tap where you parked.': 'Non ho trovato la posizione in tempo. Riprova, o tocca dove hai parcheggiato.',
    'This browser can\'t share your location. Search a street, or tap where you parked.': 'Questo browser non può condividere la tua posizione. Cerca una strada, o tocca dove hai parcheggiato.',
    'Location is blocked for this site. Allow it in your browser\'s site settings, or tap where you parked.': 'La posizione è bloccata per questo sito. Consentila nelle impostazioni del sito del browser, o tocca dove hai parcheggiato.',
    'Location is blocked. Allow Safari Websites in Settings › Privacy › Location Services, or tap where you parked.': 'La posizione è bloccata. Consenti Siti web di Safari in Impostazioni › Privacy e sicurezza › Localizzazione, o tocca dove hai parcheggiato.',
    'Location is off for CURB. Turn it on in Settings › Apps › CURB › Permissions, or tap where you parked.': 'La posizione è disattivata per CURB. Attivala in Impostazioni › App › CURB › Autorizzazioni, o tocca dove hai parcheggiato.',
    'Location is off for CURB. Turn it on in Settings › CURB › Location, or tap where you parked.': 'La posizione è disattivata per CURB. Attivala in Impostazioni › CURB › Posizione, o tocca dove hai parcheggiato.',
    'Precise Location is off for CURB, so this is approximate': 'La posizione esatta è disattivata per CURB, quindi questa è approssimativa',
    'CURB isn\'t in your area yet.': 'CURB non c\'è ancora nella tua zona.', 'See the cities, or request yours': 'Guarda le città, o chiedi la tua',
    'Copy this link:': 'Copia questo link:',
    'Your location is approximate': 'La tua posizione è approssimativa', 'Zoom in on your block to see its rules.': 'Ingrandisci sul tuo tratto per vederne le regole.',
    'This browser can\'t do push. Use the Calendar button instead.': 'Questo browser non riceve notifiche push. Usa il pulsante Calendario.', 'Download file again?': 'Scaricare di nuovo il file?',
    // a no parking rule (none in Florence's cleaning days; the generic page words)
    'No parking': 'Divieto di sosta', 'No parking now': 'Divieto di sosta ora', 'OK to park': 'Puoi parcheggiare', 'NO PARKING': 'DIVIETO DI SOSTA',
    // ---- the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs, site.js's nav and footer) ----
    'Map': 'Mappa', 'About': 'Info', 'More': 'Altro', 'Holidays': 'Festivi', 'Support': 'Sostieni', 'Press kit': 'Stampa', 'Changelog': 'Novità',
    'Explore': 'Esplora', 'Open': 'Apri', 'Report a bug': 'Segnala un errore', 'Source on GitHub': 'Codice su GitHub', 'Instagram': 'Instagram',
    'Open the map': 'Apri la mappa', 'Open the map →': 'Apri la mappa →', 'The rules': 'Le regole', 'Every street': 'Tutte le strade', 'Menu': 'Menu',
    'blocks on the map': 'tratti sulla mappa', 'curb sides with a rule': 'lati con pulizia', 'a ticket, sometimes a tow': 'una multa, a volte la rimozione',
    'when the map\'s data was built': 'quando sono stati aggiornati i dati della mappa', 'The rules, in plain words.': 'Le regole, in parole semplici.',
    'Is there street cleaning today?': 'Oggi c\'è la pulizia strade?', 'When does it apply?': 'Quando vale?', 'Is there street cleaning on holidays?': 'Nei giorni festivi c\'è la pulizia strade?',
    'What does a ticket cost?': 'Quanto costa la multa?', 'Can CURB remind me?': 'CURB può ricordarmelo?', 'Is CURB free?': 'CURB è gratis?',
    'Find your street.': 'Trova la tua strada.', 'Street by street': 'Strada per strada', 'Holiday': 'Festività', 'Date': 'Data',
    'The receipts': 'Le fonti', 'Where the data comes from': 'Da dove vengono i dati', 'The posted sign always wins': 'Vale sempre il cartello sul posto',
    'Every city': 'Tutte le città', 'Open the source\u00a0↗': 'Apri la fonte\u00a0↗', 'Maps © OpenStreetMap contributors, © Protomaps.': 'Mappe © contributori di OpenStreetMap, © Protomaps.',
    'Breadcrumb': 'Percorso', 'Pages': 'Pagine', 'next': 'prossima',
    // the about page (/<id>/about): its stats, questions and sections
    'curb sides': 'lati della strada', 'blocks with a rule': 'tratti con pulizia', 'streets': 'strade', 'a ticket': 'la multa',
    'a ticket, and a tow': 'la multa e la rimozione',
    'The City\'s holidays\u00a0↓': 'I giorni festivi\u00a0↓', 'The City\'s page\u00a0↗': 'La pagina del Comune\u00a0↗', 'The City\'s holidays.': 'I giorni festivi.',
    'Yes. Free, with no account and no ads, and open source on': 'Sì. Gratis, senza account e senza pubblicità, e open source su',
    'other streets': 'altre strade', 'Other streets': 'Altre strade', 'From the City\'s list:': 'Dall\'elenco del Comune:',
    ': temporary signs and holidays override everything here.': ': cartelli temporanei e festivi hanno la precedenza su tutto quello che c\'è qui.', ': temporary signs override everything here.': ': i cartelli temporanei hanno la precedenza su tutto quello che c\'è qui.',
    'The City\'s own page on it:': 'La pagina del Comune:', 'Every neighborhood': 'Tutti i rioni', 'Every source': 'Tutte le fonti',
    'The posted sign always wins.': 'Vale sempre il cartello sul posto.', 'Cross streets not named': 'Incroci senza nome', 'Both sides': 'Entrambi i lati',
    'Every block, every side.': 'Ogni tratto, ogni lato.', 'Nearby': 'Vicino',
    'Open a street for its blocks: the cross streets and house numbers, then each side\'s days and hours, as the data gives them.':
      'Apri una strada per vederne i tratti: gli incroci e i numeri civici, poi i giorni e gli orari di ogni lato, come li danno i dati.',
    'How it works': 'Come funziona', 'Neighborhoods around': 'Rioni vicino a',
    // site.js's nav and footer on a city's readable page
    'Data: every city\'s sources': 'Dati: le fonti di ogni città', 'Get the app': 'Scarica l\'app', 'iOS app': 'App per iOS',
  };
  // A label of the card's facts, a narrow column: the short word
  const FACT = { 'No parking': 'Divieto' };
  // attributes (placeholder, aria-label, title, data-tip)
  const ATTR = {
    'Map': 'Mappa', 'Zoom in': 'Ingrandisci', 'Zoom out': 'Riduci',
    'About CURB: what the colors mean': 'Info su CURB: cosa vogliono dire i colori', 'Search a street…': 'Cerca una strada…',
    'Use my location': 'Usa la mia posizione', 'Search suggestions': 'Suggerimenti di ricerca', 'Sweep alerts, info and other pages': 'Avvisi, info e altre pagine',
    'Alerts, guide & about': 'Avvisi, guida e info', 'Info and pages': 'Info e pagine', 'More actions': 'Altre azioni',
    'Filter by sweep day': 'Filtra per giorno di pulizia', 'Show only today\'s sweeping': 'Mostra solo la pulizia di oggi',
    'Map layers': 'Livelli della mappa', 'Map layers & permit areas': 'Livelli della mappa', 'Map layers and legend': 'Livelli e legenda', 'Close': 'Chiudi',
    'Map legend': 'Legenda', 'Tap to show / hide': 'Tocca per mostrare o nascondere', 'Welcome to CURB': 'Benvenuto su CURB',
    'Street cleaning by neighborhood': 'Pulizia strade per rione', 'Parking details for this block': 'La sosta in questo tratto',
    'Expand details': 'Mostra di più', 'Share this block': 'Condividi questo tratto', 'Center map on this block': 'Centra la mappa su questo tratto',
    'Center on this block': 'Centra su questo tratto', 'Alert intensity': 'Intensità degli avvisi', 'Alert voice': 'Tono degli avvisi',
    'A JavaScript library for interactive maps': 'Una libreria JavaScript per mappe interattive',
    'Metered curb: pay at the meter; it shows the hours & rates': 'Sosta a pagamento: paga al parcometro, che indica orari e tariffe',
    'Show my car': 'Mostra la mia auto', 'Show the curbs swept on one day': 'Mostra le strade pulite in un giorno', 'Change calendar type': 'Cambia tipo di calendario',
    'Where this estimate comes from': 'Da dove viene questa stima', 'Menu': 'Menu', 'Pages': 'Pagine', 'Breadcrumb': 'Percorso',
    'CURB — open the map': 'CURB: apri la mappa', 'Explore': 'Esplora', 'More': 'Altro', 'Open': 'Apri', 'Other cities': 'Altre città',
    'Jump to a letter': 'Vai a una lettera', 'Nearby neighborhoods': 'Rioni vicini', 'Streets by first letter': 'Strade per iniziale',
  };
  // [english, italian] sentences found inside longer text; the page adds the city's words
  const PHRASES = [['Free & open source.', 'Gratis e open source.']];

  // the weeks of the month, as the signs write them ("2° martedì del mese")
  const ORD = { '1st': '1°', '2nd': '2°', '3rd': '3°', '4th': '4°', '5th': '5°' };
  // Money in euros as English writes it ("€42", "€29.40": city.json `fine`) → "42 €", "29,40 €"
  const MONEY = [/€(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?\b/g, (_, n, c) => n.replace(/,/g, '.') + (c ? ',' + c : '') + NB + '€'];
  const RULES = [
    MONEY,
    // ---- whole sentences the page builds around a value ----
    // the alert toast: "Sweep alert set for Via del Perugino, next sweep Thu night 12/24. We'll ping you ~9 PM that night to move it."
    [/^Sweep alert set for (.+?)(?=, next sweep |\. )/, 'Avvisi attivi per $1'],
    [/^, next sweep /, ', prossima pulizia '], [/, next sweep /, ', prossima pulizia '],
    [/\. Heads-up the night before, plus ~30 min before the truck\.$/, '. Un avviso la sera prima, e circa 30 min prima della spazzatrice.'],
    [/\. We'll ping you ~30 min before\.$/, '. Ti avvisiamo circa 30 min prima.'],
    [/\. We'll ping you shortly to move it\.$/, '. Ti avvisiamo a breve di spostare l\'auto.'],
    [/\. We'll ping you ~9 PM the night before to move it\.$/, '. Ti avvisiamo verso le 21 della sera prima di spostare l\'auto.'],
    [/\. We'll ping you ~9 PM that night to move it\.$/, '. Ti avvisiamo verso le 21 di quella sera di spostare l\'auto.'],
    [/\. We'll ping you ~9 PM tonight to move it\.$/, '. Ti avvisiamo verso le 21 di stasera di spostare l\'auto.'],
    [/\. We'll ping you ~9 PM tomorrow night to move it\.$/, '. Ti avvisiamo verso le 21 di domani sera di spostare l\'auto.'],
    [new RegExp(`\\. We'll ping you ~9 PM (${DOWS}) night (\\d{1,2})/(\\d{1,2}) to move it\\.$`), (_, d, mo, da) => `. Ti avvisiamo verso le 21 di ${DOW[d]} ${+da}/${+mo} di spostare l'auto.`],
    [/^Alerts off for /, 'Avvisi disattivati per '], [/^Could not enable alerts: /, 'Non riesco ad attivare gli avvisi: '],
    [/^No swept street matched "(.+)"\.$/, 'Nessuna strada con pulizia corrisponde a «$1».'], [/^No street matched "(.+)"\.$/, 'Nessuna strada corrisponde a «$1».'],
    [/^No matching (.+?) street\. Try an address like “(.+)”\.$/, 'Nessuna strada così a $1. Prova un indirizzo come «$2».'],
    [/^~([\d,]+) (.+?) blocks are swept on (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)s\. The colored ones are the blocks to move off\.$/,
      (_, n, c, d) => `~${n.replace(/,/g, '.')} tratti a ${c} si puliscono ${DAYS_PL[d]}. Quelli colorati sono i tratti da lasciare liberi.`],
    [/^No street-sweeping schedule here\. This (preview|map) covers (.+)\.$/, (_, w, c) => `Qui non ci sono orari di pulizia. ${w === 'map' ? 'Questa mappa copre' : 'Questa anteprima copre'} ${c}.`],
    [/^You're outside (.+?), and this (preview|map) only covers \1\. Search a street or tap a curb\.$/, (_, c, w) => `Sei fuori da ${c}, e ${w === 'map' ? 'questa mappa' : 'questa anteprima'} copre solo ${c}. Cerca una strada o tocca un lato.`],
    [/^You're outside (.+?), in (.+)\.$/, 'Sei fuori da $1, a $2.'], [/^Open the (.+) map$/, 'Apri la mappa di $1'],
    [/^In ([^.]+)\. Its next sweep shows on that map\.$/, 'A $1. La prossima pulizia è su quella mappa.'],
    [/^Street cleaning by (.+) neighborhood$/, 'Pulizia strade per rione a $1'], [/^(.+) neighborhoods$/, 'Rioni di $1'],
    [/^(.+?)'s rules & data sources$/, 'Le regole di $1 e le fonti dei dati'], [/^How street cleaning works in (.+)$/, 'Come funziona la pulizia strade a $1'],
    [/^(.+?) street cleaning map: sweeping schedules by block \(a CURB preview\)$/, '$1: gli orari della pulizia strade tratto per tratto (un\'anteprima di CURB)'],
    [/^(.+?) street cleaning map: the next sweep on every block, with alerts$/, '$1: la prossima pulizia di ogni tratto, con gli avvisi'],
    [/^(.+?) parking map$/, 'Mappa della sosta di $1'],
    [/^(\d+) cities, or ask for yours$/, '$1 città, o chiedi la tua'], [/^(\d+) cities$/, '$1 città'],
    [/^\+(\d+) more, see all →$/, '+$1 altri, vedi tutti →'], [/^see all →$/, 'vedi tutti →'], [/^(.+), street by street →$/, '$1, strada per strada →'],
    // ---- the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs, city-hoods.mjs) ----
    // the about page's answer for today (its script): "Today, Tuesday, December 15, is not a holiday: street cleaning runs on the
    // posted schedule. Tap your curb on the map for your side.", "Today is Christmas Day: no street cleaning."
    [/^Today, (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), is not a holiday: street cleaning runs on the posted schedule\. Tap your curb on the map for your side\.$/,
      (_, d, m, n) => `Oggi, ${DAY_LONG[d]} ${n} ${MONTH[m]}, non è un giorno festivo: la pulizia strade segue i cartelli. Tocca il tuo lato sulla mappa.`],
    [/^Today is (.+), and street cleaning runs on holidays too\.$/, (_, h) => `Oggi è ${HOLIDAY[h] || h}, e la pulizia strade si fa anche nei festivi.`],
    [/^Today is (.+): no street cleaning\.$/, (_, h) => `Oggi è ${HOLIDAY[h] || h}: niente pulizia strade.`],
    [/^Today is (.+): most street cleaning stops, some overnight rules still run\.$/, (_, h) => `Oggi è ${HOLIDAY[h] || h}: la pulizia strade in parte si ferma, alcune pulizie notturne si fanno lo stesso.`],
    // "Is there street cleaning today?" for any day: "It runs all year. On a day it runs, … Most of it stops on the City's holidays; …"
    [/^It runs all year\. /, 'Si fa tutto l\'anno. '],
    [/\bOn a day it runs, each side of the street has its own posted day and hours: tap your curb on the map for its next sweep\./,
      'Nei giorni in cui si fa, ogni lato della strada ha il suo giorno e i suoi orari sul cartello: tocca il tuo lato sulla mappa per la prossima pulizia.'],
    [/ Most of it stops on the \w+'s holidays; some overnight rules still run\.$/, ' Nei festivi in parte si ferma; alcune pulizie notturne si fanno lo stesso.'],
    [/ It stops on the \w+'s holidays\.$/, ' Nei festivi si ferma.'], [/ It runs on holidays too\.$/, ' Si fa anche nei festivi.'],
    [/^Today is (.+)\. (.+)$/, (_, h, rest) => `Oggi è ${HOLIDAY[h] || h}. ${rest}`],
    [/^Today, (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}): street cleaning is scheduled on some blocks\. Tap your curb on the map\.$/,
      (_, d, m, n) => `Oggi, ${DAY_LONG[d]} ${n} ${MONTH[m]}: pulizia strade in alcuni tratti. Tocca il tuo lato sulla mappa.`],
    // the readable pages' titles and descriptions (read in Italian by startI18n's `read`)
    [/^(.+) Street Cleaning: Other streets$/, 'Pulizia strade a $1: altre strade'], [/^(.+) street cleaning: other streets$/, 'Pulizia strade a $1: altre strade'],
    [/^(.+) Street Cleaning Schedule and Rules$/, 'Pulizia strade a $1: orari e regole'], [/^(.+) Street Cleaning Schedule$/, 'Pulizia strade a $1: orari'],
    [/^(.+) Street Cleaning by Neighborhood$/, 'Pulizia strade per rione a $1'], [/^(.+) Street Cleaning, (.+)$/, 'Pulizia strade a $1, $2'], [/^(.+) Street Cleaning$/, 'Pulizia strade a $1'],
    [/^Street cleaning in (.+?), block by block: when your side is swept, the ticket \((.+?)\), the (\d{4}) and (\d{4}) holidays, and free alerts before it starts\.$/,
      'Pulizia strade a $1, tratto per tratto: quando si pulisce il tuo lato, la multa ($2), i festivi del $3 e del $4, e avvisi gratis prima che inizi.'],
    [/^Street cleaning in (.+?) by neighborhood: ([\d,]+) neighborhoods, ([\d,]+) blocks, each street block by block with each side's days and hours\. Free map with alerts\.$/,
      (_, c, h, b) => `Pulizia strade per rione a ${c}: ${h} rioni, ${b.replace(/,/g, '.')} tratti, ogni strada tratto per tratto con i giorni e gli orari di ogni lato. Mappa gratuita con avvisi.`],
    [/^Street cleaning in (.+?): ([\d,]+) blocks? on ([\d,]+) streets?, block by block, with each side's days and hours\.(?: A ticket is (.+?)\.)? Free map with alerts\.$/,
      (_, w, b, n, f) => `Pulizia strade a ${w}: ${b.replace(/,/g, '.')} tratti su ${n.replace(/,/g, '.')} strade, tratto per tratto, con i giorni e gli orari di ogni lato.${f ? ` La multa è di ${f}.` : ''} Mappa gratuita con avvisi.`],
    [/^Street cleaning in (.+)$/, 'Pulizia strade a $1'], [/^How it works in (.+)$/, 'Come funziona a $1'], [/^How does street cleaning work in (.+)\?$/, 'Come funziona la pulizia strade a $1?'],
    [/^Yes\. Tap your curb on the map, then turn on alerts\. /, 'Sì. Tocca il tuo lato sulla mappa, poi attiva gli avvisi. '],
    [/ On iPhone, add the map to your Home Screen first\.$/, ' Su iPhone, prima aggiungi la mappa alla schermata Home.'],
    [/^\. CURB started in San Francisco; the (.+?) map is built on (.+)\.$/, '. CURB è nato a San Francisco; la mappa di $1 è fatta con $2.'],
    [/\bA ticket is (.+?), and on some streets the car can be towed\./, 'La multa è di $1, e in alcune strade l\'auto può essere rimossa.'],
    [/\bA ticket is (.+?), and the car can be towed\./, 'La multa è di $1, e l\'auto viene rimossa.'],
    [/^Each block with a rule, by neighborhood, with its cross streets and each side's days and hours:$/, 'Ogni tratto con pulizia, per rione, con i suoi incroci e i giorni e gli orari di ogni lato:'],
    [/^(.+) street cleaning by neighborhood$/, 'Pulizia strade per rione a $1'], [/^And ([\d,]+) blocks? outside these neighborhoods:$/, (_, n) => `E ${n.replace(/,/g, '.')} tratti fuori da questi rioni:`],
    [/^License: (.+?)(?: · fetched (.+))?$/, (_, l, f) => `Licenza: ${l}${f ? ' · scaricato il ' + f : ''}`], [/\bOperator page\b/, 'Pagina del gestore'], [/\bCity page\b/, 'Pagina del Comune'],
    [/^Open the (.+) map →$/, 'Apri la mappa di $1 →'], [/^Open (.+) on the map →$/, 'Apri $1 sulla mappa →'],
    [/^Know where to park in (.+), block by block, from public open data\. CURB started in San Francisco\.$/, 'Sai dove parcheggiare a $1, tratto per tratto, dagli open data pubblici. CURB è nato a San Francisco.'],
    [/^Data: (.+) open data$/, 'Dati: open data di $1'],
    [/^The posted street sign is always the source of truth: temporary signs (?:&|and) holidays override everything here\. Free (?:&|and) open source \(MIT\), no accounts, no ads, no cookies\. Built on public data from (.+)\.$/,
      'Vale sempre il cartello sul posto: cartelli temporanei e festivi hanno la precedenza su tutto quello che c\'è qui. Gratis e open source (MIT), senza account, senza pubblicità, senza cookie. Fatta con i dati pubblici di $1.'],
    // the street pages: "San Frediano street cleaning", "99 blocks on 38 streets in San Frediano have a street cleaning rule. …"
    [/^(.+) street cleaning$/, 'Pulizia strade a $1'],
    [/^([\d,]+) blocks? on ([\d,]+) streets? in (.+) have a street cleaning rule\. Every one is below, street by street: the cross streets, then each side's days and hours\./,
      (_, b, s, h) => `${b.replace(/,/g, '.')} tratti su ${s.replace(/,/g, '.')} strade a ${h} hanno la pulizia. Sono tutti qui sotto, strada per strada: gli incroci, poi i giorni e gli orari di ogni lato.`],
    [/^([\d,]+) blocks in (.+) have a street cleaning rule\. Pick a neighborhood for every street in it, block by block, with each side's days and hours\./,
      (_, b, c) => `${b.replace(/,/g, '.')} tratti a ${c} hanno la pulizia. Scegli un rione per tutte le sue strade, tratto per tratto, con i giorni e gli orari di ogni lato.`],
    [/^These blocks have a street cleaning rule but no neighborhood page(?:: (.+?))?\. Every one is below, street by street\./, () => 'Questi tratti hanno la pulizia ma nessuna pagina di rione. Sono tutti qui sotto, strada per strada.'],
    [/^Schedules from (.+?), as CURB's map has them \(built (.+?)\)\.( Neighborhoods:)?$/, (_, src, b, n) => `Orari ${/^gli /.test(src) ? 'da' + src : 'da ' + src}, come li ha la mappa di CURB (aggiornata il ${b}).${n ? ' Rioni: ' : ''}`],
    [/^, license: (.+)\.$/, ', licenza: $1.'],
    [/^, with its holidays and every source\.$/, ', con i festivi e tutte le fonti.'],
    [/^The rule in (.+)\.$/, 'La regola a $1.'], [/^Neighborhoods around (.+)\.$/, 'Rioni vicino a $1.'], [/^Streets (.+) to (.+)$/, 'Strade da $1 a $2'],
    [/^At (.+)$/, 'A $1'], [/^([\d,]+) blocks? · ([\d,]+) streets?$/, (_, b, s) => `${b.replace(/,/g, '.')} tratti · ${s.replace(/,/g, '.')} strade`],
    [/^(Northeast|Northwest|Southeast|Southwest|North|South|East|West) side:$/, (_, s) => 'Lato ' + SIDE[s] + ':'], [/^Both sides:$/, 'Entrambi i lati:'],
    [/, also on holidays\b/g, ', anche nei festivi'], [/, tow-away\b/g, ', con rimozione forzata'], [/^Every day /, 'Ogni giorno '],
    // a side's rules on the street pages (city-hoods.mjs), as the signs say them: "2nd Tue 1:30 to 6:30 PM" → "2° martedì del mese
    // 13.30–18.30", "1st & 3rd Thu" → "1° e 3° giovedì del mese", a weekday on odd dates "Fri on odd dates" → "venerdì dispari"
    [new RegExp(`\\b((?:1st|2nd|3rd|4th|5th)(?: & (?:1st|2nd|3rd|4th|5th))*) (${DOWS})\\b`, 'g'), (_, o, d) => o.split(' & ').map((x) => ORD[x]).join(' e ') + ' ' + DAY_SHORT_LONG[d] + ' del mese'],
    [new RegExp(`\\b((?:${DOWS})(?:(?:, | and | to )(?:${DOWS}))*) on (odd|even) dates\\b`, 'g'),
      (_, ds, p) => ds.replace(new RegExp(`\\b(${DOWS})\\b`, 'g'), (d) => DAY_SHORT_LONG[d]).replace(/ and /g, ' e ').replace(/ to /g, '–') + (p === 'odd' ? ' dispari' : ' pari')],
    // a long date, "Thursday, January 1, 2026" (no-break spaces between its words) → "giovedì 1 gennaio 2026"; a number "5,574" → "5.574"
    [/\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December)[\s ](\d{1,2}),[\s ](\d{4})\b/g,
      (_, d, m, n, y) => `${DAY_LONG[d]} ${n}${NB}${MONTH[m]}${NB}${y}`],
    [new RegExp(`\\b(${MONS}) (\\d{1,2}), (\\d{4})\\b`, 'g'), (_, m, d, y) => `${d} ${MON[m]} ${y}`],
    [/^(\d{1,3}(?:,\d{3})+)$/, (_, n) => n.replace(/,/g, '.')],
    [/, Italy$/, ', Italia'],
    [/^All (\d+) neighborhoods, A to Z$/, 'Tutti i $1 rioni, dalla A alla Z'],
    // the menu's footer: "Built on <the City's open data>. The posted sign is always the final word."
    [/ The posted sign is always the final word\.$/, ' L\'ultima parola è sempre del cartello sul posto.'],
    // the alerts panel: "1 of 5", "Next sweep …", "Where you parked: …", "Pings you …"
    [/^(\d+) of (\d+)$/, '$1 di $2'], [/^Next sweep /, 'Prossima pulizia '], [/^Where you parked: /, 'Dove hai parcheggiato: '], [/^Pings you /, 'Ti avvisa '],
    // the car pill and its label: "Move by Thu night", "Your car: move by Thu night, tonight. Open its side"; a window under way on
    // the schedule line, "1:30PM to 6:30PM · 2nd · now"
    [/^(Your car|The car): /, (_, w) => (w === 'Your car' ? 'La tua auto' : 'L\'auto') + ': '], [/^Move by /, 'Spostala entro '], [/\bmove by /, 'spostala entro '],
    [/\bsweeping now\b/, 'pulizia in corso'], [/\. Open its side$/, '. Apri il suo lato'], [/ · now$/, ' · ora'],
    // the "I moved my car" banner's answers (index.html movedWords; the push's are lib/notify-core.js movedCopyIt): "Got it. No more
    // alerts for Via del Perugino (North side) this sweep. Next sweep: Tue 1/12, 1:30 PM.", "You're set. …", "Undone. …"
    [/^Got it\. No more alerts for (.+?) this\ssweep\.(?= |$)/, 'Ricevuto. Niente più avvisi per $1 per questa pulizia.'],
    [/^You're\sset\.(?= |$)/, 'Fatto.'], [/ Next sweep: /, ' Prossima pulizia: '], [/^Undone\. Alerts stay on for (.+)\.$/, 'Annullato. Gli avvisi restano attivi per $1.'],
    [/\byour block\b/, 'la tua strada'], [/\bthis block\b/, 'questo tratto'],
    // the sheet's alert button and the lines under it: "5 of 5 alerts in use", "On · normal", "Also on for Via X, North side side · …"
    [/^(\d+) of (\d+) alerts in use$/, '$1 di $2 avvisi in uso'], [/^On · (light|normal|intense)$/, (_, l) => 'Attivi · ' + { light: 'leggeri', normal: 'normali', intense: 'intensi' }[l]],
    [/^You can have alerts on for (\d+) curbs at a time\. To add this one, open one of them and turn its alerts off\.$/,
      'Puoi tenere attivi gli avvisi per $1 lati alla volta. Per aggiungere questo, aprine uno e disattiva i suoi avvisi.'],
    // the parking timer's toasts: "Timer set: ends 3:40 PM. We'll ping you about 10 minutes before."
    [/^Timer set: ends /, 'Timer impostato: scade '], [/^Timer extended: ends /, 'Timer prolungato: scade '], [/^Timer moved here: ends /, 'Timer spostato qui: scade '],
    [/\. We'll ping you about 10 minutes before\.$/, '. Ti avvisiamo circa 10 minuti prima.'],
    [/^Also on for /, 'Attivi anche per '],
    // the day filter's toasts: "No Wed sweeping on these blocks. Tap "All" to reset."
    [new RegExp(`^No (${DOWS}) sweeping on these blocks\\. Tap "All" to reset\\.$`), (_, d) => `Niente pulizia di ${DOW[d]} in questi tratti. Tocca «Tutti» per azzerare.`],
    [new RegExp(`^Nothing matches the (${DOWS}) filter with curb colors hidden\\. Reset the legend or tap "All"\\.$`),
      (_, d) => `Niente corrisponde al filtro ${DOW[d]} con i colori nascosti. Azzera la legenda o tocca «Tutti».`], [/\. Turn one of them off on its sheet to add this curb\.$/, '. Disattivane uno dalla sua scheda per aggiungere questo lato.'],
    // the sheet's verdict during a window and the hover card: "Sweeping now · until 6AM", "No parking now · until 6AM"
    [/^Sweeping now · until /, 'Pulizia in corso · fino alle '], [/^No parking now · until /, 'Divieto di sosta ora · fino alle '],
    [/^Until (?=\d|midnight|noon)/, 'Fino alle '],
    // texts that leave the page (CURB_IT.text): a calendar event's title, the share texts ("Via X (A to B): sweeps Fri 12AM to
    // 6AM", "I parked on Via X (A to B), North side side. Next sweep Thu night 12/24 → Fri 12 to 6 AM.")
    [/^🧹 Move car: street sweeping \((.+)\)$/, '🧹 Sposta l\'auto: pulizia strada ($1)'],
    [/\(([^()]+?) to ([^()]+)\)(?=[:,.]|$)/, '($1 – $2)'], [/^I parked on /, 'Ho parcheggiato in '], [/ Next sweep /, ' Prossima pulizia '],
    [new RegExp(`, (${SIDES}) side(?: side)?\\.`), (_, s) => `, lato ${SIDE[s]}.`],
    // the parking timer: "Timer · 2 hr", "Timer · paid until", "Ends 3:40 PM", "in 1 hr 12 min", "Starting one here replaces …"
    [/^<1 hr$/, 'meno di 1 ora'], [/^Timer · paid until$/, 'Timer · pagato fino a'], [/^Ends /, 'Scade '], [/\bin under a minute\b/g, 'tra meno di un minuto'], [/\bin (\d+) min\b/g, 'tra $1 min'],
    [/^Starting one here replaces your timer on (.+), which ends (.+)\.$/, 'Avviarne uno qui sostituisce il timer in $1, che scade $2.'],
    // the hover card's side line and the share text: "North side · sweeps FRI 12AM to 6AM", "…: sweeps Fri 12AM to 6AM". A weekday on
    // the side line reads as the facts write it, "pulizia ven 0–6": in capitals "MAR" is also March to the dates below, and every
    // Tuesday read "pulizia 9 MAR–11" (until 2026-12-15)
    [new RegExp(`\\b(sweeps|no parking) (${DOWS.toUpperCase()})\\b`, 'g'), (_, w, d) => (w === 'sweeps' ? 'pulizia ' : 'divieto di sosta ') + DOW[d[0] + d.slice(1).toLowerCase()]],
    [new RegExp(`\\bsweeps (?=(?:${DOWS}|${DOWS.toUpperCase()}|${MONS.toUpperCase()})\\b)`, 'g'), 'pulizia '], [/ · no parking (?=[A-Z]{3}\b)/g, ' · divieto di sosta '],
    // the bottom bar: "Wed Nov 11 · 12° · Tap a curb for its rules"
    [/ · Tap a curb for its rules$/, ' · Tocca una strada per le sue regole'],
    // off season: "No sweeping until May · next Mon 11/2", the schedule line's "· no sweeping until November"
    [new RegExp(`\\b([Nn])o sweeping until (${MONTHS_RE})\\b`, 'g'), (_, n, m) => (n === 'N' ? 'Niente' : 'niente') + ' pulizia fino a ' + MONTH[m]],
    [new RegExp(`\\bnext (?=(?:${DOWS})\\b)`, 'g'), 'prossima: '],
    // a month alone, the verdict's ("November") and the facts' short one ("Nov", index.html SEASON_SHORT)
    [new RegExp(`^(${MONTHS_RE})$`), (_, m) => MONTH[m]], [/^(Jan|Feb|Aug|Sept|Oct|Nov|Dec)$/, (_, m) => MON[m]],
    // a season: "Swept April to November." (lib/city.js seasonText)
    [new RegExp(`^Swept (${MONTHS_RE})(?: (\\d{1,2}))? to (${MONTHS_RE})(?: (\\d{1,2}))?\\.`), (_, a, d1, b, d2) => `Pulizia ${d1 ? 'dal ' + d1 + ' ' : 'da '}${MONTH[a]} ${d2 ? 'al ' + d2 + ' ' : 'a '}${MONTH[b]}.`],
    // ---- nights: a window from midnight is named by its night, "notte tra gio e ven" (the English "Thu night") ----
    // "Thu night 12/24 → Fri 12 to 6 AM", "Thu night 12/24 → Fri 12AM to 1PM": the night and its hours
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2}) → (?:${DOWS}) (\\d{1,2})(?::(\\d{2}))?(AM|PM)? to (\\d{1,2})(?::(\\d{2}))? ?(AM|PM)\\b`, 'g'),
      (_, d, mo, da, a, b, x, c, e, y) => `${night(d)} ${nextDate(+mo, +da)}, ore ${win(a, b, x || y, c, e, y)}`],
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, mo, da) => `${night(d)} ${nextDate(+mo, +da)}`],
    [new RegExp(`\\b(${DOWS}) night\\b`, 'g'), (_, d) => night(d)],
    // ---- the clock ----
    // a day and one time alone, the sheet's big head and the other side's fact: "Tue 9AM" → "mar ore 9"
    [new RegExp(`^(${DOWS}) (\\d{1,2})(?::(\\d{2}))?(AM|PM)$`), (_, d, h, m, ap) => `${DOW[d]} ore ${h24(h, m, ap)}`],
    // sign badges, uppercase: "12 TO 6AM", "1:30PM TO 6:30PM"
    [/\b(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, x, c, d, y) => win(a, b, x, c, d, y)],
    [/\b(SUN|MON|TUE|WED|THU|FRI|SAT)\b/g, (_, d) => DOW_UP[d]],
    // windows: "8AM to 4PM", "12 to 6 AM", the card's "12 to 6AM" (one AM or PM for both hours), "midnight to 7 AM"
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM) to (\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, a, b, x, c, d, y) => win(a, b, x, c, d, y)],
    [/\b(\d{1,2})(?::(\d{2}))? to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\bmidnight to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, c, d, ap) => '0–' + h24(c, d, ap, true)],
    [/\buntil midnight\b/g, 'fino a mezzanotte'], [/\bmidnight\b/g, 'mezzanotte'],
    // a time alone: "~9 PM" → "verso le 21", "6AM" → "ore 6"
    [/~(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, h, m, ap) => 'verso le ' + h24(h, m, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, h, m, ap) => 'ore ' + h24(h, m, ap)],
    // ---- a season and listed dates (the street pages): "April to November" → "aprile–novembre", "12 to 6 AM on Dec 25, 2026" ----
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2}) to (${MONTHS_RE}) (\\d{1,2})\\b`, 'g'), (_, a, d1, b, d2) => `${d1} ${MONTH[a]}–${d2} ${MONTH[b]}`],
    [new RegExp(`\\b(${MONTHS_RE}) to (${MONTHS_RE})\\b`, 'g'), (_, a, b) => `${MONTH[a]}–${MONTH[b]}`],
    [new RegExp(`\\b(${MONS}) ((?:\\d{1,2}, )*\\d{1,2} and \\d{1,2})\\b`, 'g'), (_, m, ds) => ds.replace(' and ', ' e ') + ' ' + MON[m]],
    [/(\d) on (?=\d)/g, '$1 il '],
    // ---- dates, day first: "Sun Oct 18" → "dom 18 ott", "Tue 10/20" → "mar 20/10", "NOV 2" → "2 NOV" ----
    [new RegExp(`\\b(${DOWS}) (${MONS}) (\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + ' ' + MON[m]],
    [new RegExp(`\\b(${DOWS}) (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + '/' + m],
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2}), (\\d{4})\\b`, 'g'), (_, m, d, y) => d + ' ' + MONTH[m] + ' ' + y],
    [new RegExp(`\\b(${MONS}) (\\d{1,2})\\b`, 'g'), (_, m, n) => n + ' ' + MON[m]],
    [new RegExp(`\\b(${MONS.toUpperCase()}) (\\d{1,2})\\b`, 'g'), (_, m, n) => n + ' ' + MON[m[0] + m.slice(1).toLowerCase()].toUpperCase()],
    [new RegExp(`\\b(${DOWS})\\b`, 'g'), (_, d) => DOW[d]],
    [/\b(lun|mar|mer|gio|ven|sab|dom) to (lun|mar|mer|gio|ven|sab|dom)\b/g, '$1–$2'],
    [/\bToday\b/g, 'Oggi'],
    // the dates after a listed one, on the schedule line: "ven 0–6 · then Jan 1 and Jan 15 · in 9 days" (already "1 gen" by now)
    [/\bthen (.+?) and (?=\d)/g, 'poi $1 e '], [/\bthen (?=\d)/g, 'poi '], [/\bthe last date posted\b/g, 'l\'ultima data indicata'],
    // ---- countdowns and frequency ----
    [/\bin <1 hr\b/g, 'tra meno di un\'ora'], [/\bin (\d+) hr\b/g, (_, n) => `tra ${n} ${n === '1' ? 'ora' : 'ore'}`], [/\bin (\d+) days\b/g, 'tra $1 giorni'],
    [/\btomorrow night\b/g, 'domani notte'], [/\btonight\b/g, 'stanotte'], [/\btomorrow\b/g, 'domani'], [/\btoday\b/g, 'oggi'],
    // the same countdowns alone, as the card's fact values under "In" and "Ends in": "6 days", "21 hr", "2 hr 5 min" ("<1 hr" is
    // the timer's, above)
    [/^(\d+) days$/, '$1 giorni'], [/^1 day$/, '1 giorno'], [/\b(\d+) hr\b/g, (_, n) => `${n} ${n === '1' ? 'ora' : 'ore'}`],
    // the weeks of the month: "2nd", "1st & 3rd" → "2° del mese", "1° e 3° del mese"; "every week" → "ogni settimana"
    [/\bevery week\b/g, 'ogni settimana'],
    [/\b(1st|2nd|3rd|4th|5th)((?: & (?:1st|2nd|3rd|4th|5th))*)\b/g, (_, a, more) => [a, ...more.split(' & ').filter(Boolean)].map((o) => ORD[o]).join(' e ') + ' del mese'],
    [/ & /g, ' e '],
    // sides: "North side", "Switch to the North side", "North · every week", house numbers and cross streets
    [new RegExp(`^Switch to the (${SIDES}) side$`), (_, s) => `Passa al lato ${SIDE[s]}`], [/^Switch to the (\w+) side$/, 'Passa al lato $1'],
    [new RegExp(`\\b(${SIDES})\\sside(?:\\sside)?\\b`, 'g'), (m, s, at, str) => (at === 0 || /[·:]\s*$/.test(str.slice(0, at)) ? 'Lato ' : 'lato ') + SIDE[s]],
    [new RegExp(`^(${SIDES})( ·|$)`), (_, s, rest) => 'Lato ' + SIDE[s] + rest],
    [/^(\d+) to (\d+)$/, '$1–$2'], [/^· (.+) to (.+)$/, '· $1 – $2'],
    [/ and (?=\d|lun|mar|mer|gio|ven|sab|dom|domani|notte)/g, ' e '],
    // a number of blocks, sides or neighborhoods on the readable pages ("1,234 blocks")
    [/^([\d,]+) blocks?$/, (_, n) => n.replace(/,/g, '.') + (n === '1' ? ' tratto' : ' tratti')],
    [/^([\d,]+) neighborhoods?$/, (_, n) => n.replace(/,/g, '.') + (n === '1' ? ' rione' : ' rioni')],
    // a block's cross streets on the street pages, "Via Guelfa to Via Chiara", "Via Ragazzi del '99 to Via Ugo Corsi": two names
    [/^([A-ZÀÈÉÌÒÙ][^·;]*?) to ([A-ZÀÈÉÌÒÙ][^·;]*)$/, '$1 – $2'],
    // last, on every text: a number and its unit never part at the end of a line ("42 €", "5 ore"), and a range of hours stays
    // whole ("0–6": the en dash is a break point)
    [/(\d) (€|ore|ora|min|giorni|giorno)(?=$|[\s.,;:)])/g, `$1${NB}$2`], [/(\d)–(\d)/g, '$1\u2060–\u2060$2'],
  ];

  // `next`: the text beside it (the card's fact "In" over a month is "A": "A maggio"); `fact`: it is a fact's label (FACT first)
  function it(text, next, fact) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    if (core === 'In' && new RegExp(`^(${MONTHS_RE}|${Object.values(MONTH).join('|')}|${Object.keys(MON).join('|')}|${Object.values(MON).join('|')})$`, 'i').test(String(next || '').trim())) return lead + 'A' + tail;
    if (fact && Object.prototype.hasOwnProperty.call(FACT, core)) return lead + FACT[core] + tail;
    // (the page keeps a last word on its line with a no-break space, "where you park&nbsp;next.": the entry is the text with a
    // space, unless one is written with it)
    const key = Object.prototype.hasOwnProperty.call(EXACT, core) ? core : core.replace(/\u00a0/g, ' ');
    if (Object.prototype.hasOwnProperty.call(EXACT, key)) return lead + EXACT[key] + tail;
    if (Object.prototype.hasOwnProperty.call(HOLIDAY, core)) return lead + HOLIDAY[core] + tail;
    let s = core;
    for (const [en, w] of PHRASES) if (s.includes(en)) s = s.split(en).join(w);
    for (const [re, rep] of RULES) s = s.replace(re, rep);
    return lead + s + tail;
  }
  const skip = (el) => !el || el.closest('script,style,noscript,.leaflet-tile-pane,[data-no-i18n]');
  const done = new WeakMap();   // node → the Italian it was given, so a re-render of the same text is translated again
  function translateText(n) {
    if (skip(n.parentElement)) return;
    if (done.get(n) === n.data) return;
    const fl = n.parentElement.classList.contains('fl') && n.parentElement.nextElementSibling;   // the card's fact label, and its value
    const t = it(n.data, fl ? fl.textContent : '', n.parentElement.classList.contains('fl'));
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      // (set only when it changes: setting an attribute to the value it has is a mutation too, which wakes the observer again)
      if (v && Object.prototype.hasOwnProperty.call(ATTR, v.trim())) { if (ATTR[v.trim()] !== v) el.setAttribute(a, ATTR[v.trim()]); }
      // labels built with a value ("Switch to the East side", "Your car: …") go through the rules; any other label is left as it is
      else if (v && /\b(side|block|curb|parked|car|Pickup|Van|Taxi|Convertible|wagon|map|Map)\b/.test(v)) { const t = it(v); if (t !== v) el.setAttribute(a, t); }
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
    if (fixed()) return 'it';
    let v = ''; try { v = localStorage.getItem('curbLang') || ''; } catch (_) {}
    if (v === 'it' || v === 'en') return v;
    // Italian by default, as the French pages are French (owner pick 2026-12-13): English only for a browser whose first
    // language is English. Never the IP: it says where someone is, not what they read.
    return /^en\b/i.test(navigator.language || '') ? 'en' : 'it';
  }
  function setLang(v) {
    try { localStorage.setItem('curbLang', v); } catch (_) {}
    if (fixed()) { const a = document.querySelector('link[rel="alternate"][hreflang="en"]'); location.href = a ? new URL(a.href).pathname : '/'; return; }   // its path: the page's own origin, never curb.guide from a preview
    location.reload();
  }
  let on = false;

  // the city's own sentences, [english, italian], longest first (so a sentence wins over a word inside it)
  function addPhrases(words) {
    for (const [en, w] of words || []) if (en && w && !PHRASES.some(([e]) => e === en)) PHRASES.push([en, w]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);
  }
  // `opts.read`: a readable page (/<id>/about, /<id>/n), whose language item is a link before its breadcrumb, and whose title
  // and description are read in Italian too
  function startI18n(words, opts = {}) {
    addPhrases(words);
    const lang = langOf();
    on = lang === 'it';
    if (on) document.documentElement.lang = 'it';
    const run = () => {
      // the ⓘ menu's language item names the other language, in that language
      const item = document.getElementById('imLang');
      if (item) {
        const b = item.querySelector('.im-tx b'), s = item.querySelector('.im-tx small');
        if (b) b.textContent = on ? 'English' : 'Italiano';
        if (s) s.textContent = on ? 'See the map in English' : 'Vedi la mappa in italiano';
        item.onclick = () => setLang(on ? 'en' : 'it');
      }
      if (opts.read) {
        const crumbs = document.querySelector('.crumbs');
        if (crumbs && !document.getElementById('langLink')) {
          const a = document.createElement('a');
          a.id = 'langLink'; a.href = '#'; a.lang = on ? 'en' : 'it'; a.setAttribute('data-no-i18n', '');
          a.textContent = on ? 'In English' : 'In italiano'; a.style.marginLeft = 'auto';
          a.onclick = (e) => { e.preventDefault(); setLang(on ? 'en' : 'it'); };
          crumbs.appendChild(a);
        }
      }
      if (!on) return;
      if (opts.read) {
        document.title = it(document.title.replace(/ \| CURB$/, '')) + ' | CURB';
        const d = document.querySelector('meta[name="description"]'); if (d) d.setAttribute('content', it(d.getAttribute('content')));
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

  // The page's texts that never reach the screen's DOM (the share sheet, a calendar event), in Italian while the page is
  const text = (t) => (on ? it(String(t)) : t);
  const api = { it, startI18n, addPhrases, text, on: () => on, now: () => new Date() };
  Object.assign(root, { CURB_IT: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
