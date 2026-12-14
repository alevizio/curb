/* CURB · French on a city page that offers it (Montréal: city.json `languages`, scripts/cities/city-page.mjs).
   The page is built in English from index.html; this layer translates what it shows, text and labels, once the page
   has drawn and then as it changes (a MutationObserver). Fixed strings come from EXACT, sentences inside longer text
   from PHRASES (the city's own words are added by the page), and the phrases the page builds (times, dates,
   countdowns, sides, weeks) from RULES. The map's tiles and curb lines are left alone. Switching language reloads
   the page (the ⓘ menu's language item); the choice is kept in localStorage, else the page is in French unless the
   browser's first language is English. */
(function (root) {
  'use strict';
  const DOW = { Sun: 'dim.', Mon: 'lun.', Tue: 'mar.', Wed: 'mer.', Thu: 'jeu.', Fri: 'ven.', Sat: 'sam.' };
  const DOW_UP = { SUN: 'DIM', MON: 'LUN', TUE: 'MAR', WED: 'MER', THU: 'JEU', FRI: 'VEN', SAT: 'SAM' };
  const DAY_LONG = { Sunday: 'dimanche', Monday: 'lundi', Tuesday: 'mardi', Wednesday: 'mercredi', Thursday: 'jeudi', Friday: 'vendredi', Saturday: 'samedi' };
  const MON = { Jan: 'janv.', Feb: 'févr.', Mar: 'mars', Apr: 'avr.', May: 'mai', Jun: 'juin', Jul: 'juil.', Aug: 'août', Sep: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'déc.' };
  const MONTH = { January: 'janvier', February: 'février', March: 'mars', April: 'avril', May: 'mai', June: 'juin', July: 'juillet',
    August: 'août', September: 'septembre', October: 'octobre', November: 'novembre', December: 'décembre' };
  const SIDE = { Northeast: 'nord-est', Northwest: 'nord-ouest', Southeast: 'sud-est', Southwest: 'sud-ouest', North: 'nord', South: 'sud', East: 'est', West: 'ouest' };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const de = (w) => (/^[aeiouyéèêàâîôûh]/i.test(w) ? 'd’' : 'de ') + w;   // "d’avril", "de mars"
  // 8AM → 8 h, 12:30PM → 12 h 30, 12AM → 0 h
  const clock = (h, m, ap) => { const H = (+h % 12) + (/p/i.test(ap) ? 12 : 0); return H + ' h' + (m ? ' ' + m : ''); };

  const EXACT = {
    // menu
    'Sweep alerts': 'Alertes', 'Street cleaning by Montréal neighborhood': 'Le nettoyage par arrondissement', 'None on yet': 'Aucune pour l’instant', 'How CURB works': 'Comment fonctionne CURB',
    'Curb colors, sweeping & alerts': 'Couleurs, nettoyage et alertes', 'Neighborhoods': 'Arrondissements',
    'About CURB': 'À propos de CURB', 'What it does & data sources': 'Ce que fait CURB, et ses données', 'Share': 'Partager',
    'Support CURB': 'Soutenir CURB', 'Keep it free & ad-free': 'Pour qu\'il reste gratuit et sans pub',
    'Montréal\'s rules & data sources': 'Les règles de Montréal et ses données', 'Cities': 'Villes',
    'CURB in more cities, or ask for yours': 'CURB dans d’autres villes, ou demandez la vôtre',
    'Other cities': 'Autres villes', 'Rules & holidays': 'Règles et jours fériés', 'Street sweeping maps for': 'Cartes du nettoyage des rues pour',
    'Feedback': 'Commentaires', 'Rate': 'Évaluer', 'Open source': 'Code ouvert', 'Privacy': 'Confidentialité',
    'Get the iOS app': 'Obtenir l’app iOS', 'CURB on the App Store': 'CURB sur l’App Store',
    'Android beta': 'Android bêta', 'Join on Google Play': 'S’inscrire sur Google Play', 'Android beta: join on Google Play': 'Android bêta : s’inscrire sur Google Play',
    'Montréal open data': 'Données ouvertes de Montréal', 'Montréal\'s open data': 'les données ouvertes de Montréal',
    'Free & open source. Built on Montréal open data. The posted sign is always the final word.': 'Gratuit et ouvert. Fait avec les données ouvertes de Montréal. Le panneau sur place a toujours le dernier mot.',
    // top bar, chips, legend, layers
    'All': 'Tous', 'Layers': 'Couches', 'Map details': 'Détails de la carte', 'Permit zones': 'Zones de permis', 'Loading zones': 'Zones de livraison',
    'Meters': 'Parcomètres', 'Beta': 'Bêta', 'Truck routes': 'Trajets des balais', 'Permit areas': 'Secteurs de permis', 'Truck route': 'Trajet du balai',
    'Clear': 'Libre', 'Soon': 'Bientôt', 'Now': 'Maintenant', 'Fine': 'Amende', 'Soon · within 24h': 'Bientôt · moins de 24 h', 'Now · under 3h': 'Maintenant · moins de 3 h',
    'Find your spot': 'Trouvez votre place', 'Tap locate, search a street, or tap the map where you parked.': 'Touchez Localiser, cherchez une rue ou touchez la carte là où vous êtes stationné.',
    'New here? What CURB does →': 'Nouveau? Ce que fait CURB →',
    // welcome card
    'A preview': 'Un aperçu', ', built on the City\'s open data.': ', fait avec les données ouvertes de la Ville.', 'clear': 'libre', 'sweeps soon': 'nettoyage bientôt',
    'move it now': 'déplacez l’auto', 'Show me the map': 'Voir la carte', 'How it works →': 'Comment ça marche →',
    'CURB also maps other cities.': 'CURB couvre aussi d’autres villes.', 'See them all →': 'Les voir toutes →',
    'Street cleaning by neighborhood': 'Le nettoyage par arrondissement', 'Free, no account. Built on': 'Gratuit, sans compte. Fait avec',
    '. The posted sign always wins.': '. Le panneau sur place a toujours raison.',
    'CURB didn\'t load': 'CURB n’a pas chargé', 'Part of the map didn\'t download. Check your connection and try again.': 'Une partie de la carte n’a pas été téléchargée. Vérifiez votre connexion et réessayez.',
    'Try again': 'Réessayer',
    // iPhone: Home Screen
    'Get sweep alerts': 'Recevoir les alertes', 'Get the free iPhone app': 'Obtenir l’app iPhone gratuite',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Ajoutez cette carte à votre écran d’accueil pour recevoir les alertes sur iPhone :',
    'Tap the': 'Touchez', 'button': '', 'in Safari\'s toolbar': 'dans la barre d’outils de Safari', 'Choose': 'Choisissez', 'Add to Home Screen': 'Sur l’écran d’accueil',
    'Open CURB from its new icon, then tap': 'Ouvrez CURB depuis sa nouvelle icône, puis touchez', '🔔 Sweep alerts': '🔔 Alertes',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': 'Déjà sur l’écran d’accueil? Ouvrez-la depuis l’icône (pas Safari), puis réessayez.',
    'On this device': 'Sur cet appareil',
    // sheet
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'Voilà le verdict pour cette bordure. 🔔 Les alertes vous préviennent environ 30 min avant le balai.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'Voilà le verdict pour cette bordure. 🔔 Les alertes vous préviennent environ 30 min avant l’interdiction.',
    'Park until': 'Stationnez jusqu’à', 'Metered': 'Parcomètre', 'Calendar': 'Calendrier', 'Google Calendar': 'Google Agenda', 'Turn off alerts': 'Désactiver les alertes',
    'Keep them on': 'Les garder', 'Alert style': 'Style des alertes', 'Customize ▸': 'Personnaliser ▸', 'Intensity': 'Intensité', 'Light': 'Légère',
    'Normal': 'Normale', 'Intense': 'Intense', 'Voice': 'Ton', 'Cheeky': 'Taquin', 'Drill': 'Sergent', 'Deadpan': 'Pince-sans-rire', 'Send me a test': 'M’envoyer un test',
    'The': 'Le', 'posted sign': 'panneau sur place', 'wins. Temporary signs & holidays override.': 'a raison. Les panneaux temporaires et les fériés priment.',
    'Data notes ▸': 'Notes sur les données ▸', 'Doesn\'t match the posted sign?': 'Ça ne correspond pas au panneau?', 'Report a fix →': 'Signaler une correction →',
    'Other side': 'Autre côté', 'STREET CLEANING': 'NETTOYAGE', 'see posted sign': 'voir le panneau', 'Odd side': 'Côté impair', 'Even side': 'Côté pair',
    'Sweep alerts are on': 'Alertes activées', '✓ Alerts on': '✓ Alertes activées',
    // the card's facts (label over value), its schedule heading and its share button; the bottom bar's day button
    'Sweeps': 'Nettoyage', 'In': 'Dans', 'When': 'Quand', 'Ends in': 'Fin dans', 'Other sides': 'Autres côtés', 'Schedule': 'Horaire',
    // off season (a sweep past its season's break): "No sweeping until" over "April"
    'No sweeping until': 'Pas de nettoyage avant',
    'Share this block': 'Partager ce tronçon', 'Any day': 'Tous les jours',
    // alerts panel
    'Your curbs': 'Vos bordures', 'No alerts on yet.': 'Aucune alerte pour l’instant.', 'Tap the curb where you parked, then': 'Touchez la bordure où vous êtes stationné, puis',
    '. You can have alerts on for up to 5 curbs.': '. Vous pouvez activer les alertes pour 5 bordures au plus.', 'Night before + 30 min before': 'La veille + 30 min avant',
    'Warm, funny, on your side': 'Chaleureux, drôle, de votre côté', 'Not getting alerts? ▸': 'Pas d’alertes? ▸',
    'Allow notifications for curb.guide in this browser\'s site settings.': 'Autorisez les notifications de curb.guide dans les réglages du site de ce navigateur.',
    'A Focus or Do Not Disturb mode holds alerts back.': 'Un mode Concentration ou Ne pas déranger retient les alertes.',
    'Send yourself a test above. It should arrive within a few seconds.': 'Envoyez-vous un test ci-dessus. Il devrait arriver en quelques secondes.',
    'Show on map': 'Voir sur la carte', 'Turn off': 'Désactiver', 'Turn off all': 'Tout désactiver', 'No sweep coming up here.': 'Aucun nettoyage à venir ici.',
    'Loading the schedule…': 'Chargement de l’horaire…',
    // map and labels
    '© OpenStreetMap contributors, © Protomaps': '© les contributeurs d’OpenStreetMap, © Protomaps',
    'Montréal street cleaning map: sweeping schedules by block (a CURB preview)': 'Carte du nettoyage des rues de Montréal : les horaires par tronçon (un aperçu de CURB)',
    'Montréal street cleaning map: the next sweep on every block, with alerts': 'Carte du nettoyage des rues de Montréal : le prochain nettoyage de chaque tronçon, avec alertes',
    // toasts
    'Alert style saved': 'Style des alertes enregistré', 'Back online. Refreshing.': 'De retour en ligne. Actualisation.', 'Found you.': 'Vous voilà.',
    'Link copied.': 'Lien copié.', 'Link copied. Text it to a friend.': 'Lien copié. Envoyez-le à quelqu’un.', 'Link copied. Text it to whoever asked.': 'Lien copié.',
    'Link copied. Send it to whoever needs the car.': 'Lien copié. Envoyez-le à qui a besoin de la voiture.', 'Share where I parked': 'Partager où je suis stationné',
    'Your car': 'Votre voiture',
    'Bold red car': 'Voiture rouge vif', 'Pickup': 'Pick-up', 'Van': 'Fourgonnette', 'Taxi': 'Taxi', 'Convertible': 'Décapotable',
    'Sports car': 'Voiture de sport', 'Surf wagon': 'Familiale avec planche de surf',
    'Search failed. Try again.': 'La recherche a échoué. Réessayez.', 'No upcoming sweep on this side to alert on.': 'Aucun nettoyage à venir de ce côté.',
    'Could not send a test. Try again.': 'Le test n’a pas été envoyé. Réessayez.', 'Could not send a test.': 'Le test n’a pas été envoyé.',
    'Allow notifications to get move-your-car alerts.': 'Autorisez les notifications pour recevoir les alertes.', 'Allow notifications to feel a test.': 'Autorisez les notifications pour recevoir un test.',
    'Notifications are blocked. Re-enable them in your browser settings, then retry.': 'Les notifications sont bloquées. Réactivez-les dans les réglages du navigateur, puis réessayez.',
    'Notifications are blocked. Re-enable them to test.': 'Les notifications sont bloquées. Réactivez-les pour tester.',
    'This browser does not support push alerts. Use Calendar instead.': 'Ce navigateur ne reçoit pas d’alertes. Utilisez le calendrier.',
    'Test sent. Check your notifications. 🔔': 'Test envoyé. Regardez vos notifications. 🔔', 'Sending a test. Check your lock screen. 🔔': 'Envoi du test. Regardez votre écran verrouillé. 🔔',
    'Reminder downloaded. Open it to add to your calendar.': 'Rappel téléchargé. Ouvrez-le pour l’ajouter à votre calendrier.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'Les couleurs voulues sont masquées. Réaffichez-les dans la légende (en bas à gauche).',
    'Couldn\'t load the curbs. Pan and try again.': 'Les bordures n’ont pas chargé. Déplacez la carte et réessayez.',
    'No street-sweeping schedule here. This preview covers Montréal.': 'Pas d’horaire de nettoyage ici. Cet aperçu couvre Montréal.',
    'No street-sweeping schedule here. This map covers Montréal.': 'Pas d’horaire de nettoyage ici. Cette carte couvre Montréal.',
    'You\'re outside Montréal, and this map only covers Montréal. Search a street or tap a curb.': 'Vous êtes hors de Montréal, et cette carte ne couvre que Montréal. Cherchez une rue ou touchez une bordure.',
    'CURB isn\'t in your city yet.': 'CURB n’est pas encore dans votre ville.', 'Request it, and we\'ll look at building it': 'Demandez-la, et nous verrons pour la créer',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Les alertes sont désactivées sur cet appareil. Touchez Alertes sur une bordure pour les réactiver.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Les alertes sont désactivées sur cet appareil. Touchez Alertes pour les réactiver.',
    // a winter rule the City calls night by night (lib/winter-ui.js: Sherbrooke and Trois-Rivières), in the Cities' own terms
    // ("interdiction de stationner de nuit", "levée", "en vigueur", "mise à jour vers 16 h", "fermeture", "Aucune fermeture"):
    // the sheet's verdict, the hover card's head and the legend; the plate and the cards are in WINTER below
    'No parking': 'Stationnement interdit', 'OK to park': 'C’est permis', 'Tonight': 'Cette nuit', 'Right now': 'En ce moment',
    'No parking tonight': 'Stationnement interdit cette nuit', 'No parking now': 'Stationnement interdit en ce moment', 'OK tonight': 'Permis cette nuit',
    'Not in effect tonight': 'Pas en vigueur cette nuit',
  };
  // Inside the winter plate and cards only (short words the rest of the page may show in English: the legend's "Now")
  const WINTER = {
    'Ban': 'Interdiction', 'in effect': 'en vigueur', 'Decision': 'Mise à jour', 'is closed': 'est fermée', 'are closed': 'sont fermées',
    'Lifted tonight': 'Levée cette nuit', 'Lifted tonight.': 'Levée cette nuit.', 'No closure yet': 'Aucune fermeture pour l’instant',
    'None posted': 'Aucune fermeture affichée', 'Paused': 'En pause', 'Not in season': 'Hors saison',
    'Tonight': 'Cette nuit', 'Right now': 'En ce moment', 'Now': 'En cours', 'Tomorrow': 'Demain', 'Today': 'Aujourd’hui', 'tonight': 'cette nuit',
  };
  const WINTER_EL = '.wplate,.wcard,.sideslbl,.wleg,.wnote,.wnp';
  // A label of the card's facts, a narrow column: the short word ("Interdit" over "mer. 0 h à 7 h")
  const FACT = { 'No parking': 'Interdit' };
  // attributes (placeholder, aria-label, title, data-tip)
  const ATTR = {
    'Montréal parking map': 'Carte du stationnement à Montréal', 'Map': 'Carte', 'Zoom in': 'Zoom avant', 'Zoom out': 'Zoom arrière',
    'About CURB: what the colors mean': 'À propos de CURB : ce que veulent dire les couleurs', 'Search a street…': 'Chercher une rue…',
    'Use my location': 'Utiliser ma position', 'Search suggestions': 'Suggestions', 'Sweep alerts, info and other pages': 'Alertes, infos et autres pages',
    'Alerts, guide & about': 'Alertes, guide et à propos', 'Info and pages': 'Infos et pages', 'More actions': 'Plus d’actions',
    'Filter by sweep day': 'Filtrer par jour de nettoyage', 'Show only today\'s sweeping': 'Seulement le nettoyage d’aujourd’hui',
    'Map layers': 'Couches de la carte', 'Map layers & permit areas': 'Couches de la carte', 'Map layers and legend': 'Couches et légende', 'Close': 'Fermer',
    'Map legend': 'Légende', 'Tap to show / hide': 'Toucher pour afficher ou masquer', 'Welcome to CURB': 'Bienvenue sur CURB',
    'Street cleaning by neighborhood': 'Le nettoyage par arrondissement', 'Parking details for this block': 'Le stationnement sur ce tronçon',
    'Expand details': 'Plus de détails', 'Share this block': 'Partager ce tronçon', 'Center map on this block': 'Centrer la carte sur ce tronçon',
    'Center on this block': 'Centrer sur ce tronçon', 'Alert intensity': 'Intensité des alertes', 'Alert voice': 'Ton des alertes',
    'A JavaScript library for interactive maps': 'Une bibliothèque JavaScript de cartes interactives',
    'Metered curb: pay at the meter; it shows the hours & rates': 'Parcomètre : payez à la borne, qui indique les heures et les tarifs',
    'Show my car': 'Voir ma voiture', 'Show the curbs swept on one day': 'Voir les bordures nettoyées un jour donné',
  };
  const PHRASES = [   // [english, french] sentences found inside longer text; the page adds the city's words
    // the end of the data notes (scripts/cities/city-page.mjs writes it after the city's own words)
    ['Sweep alerts and calendar reminders run on Montréal time: an overnight sweep gets one alert around 9 PM the evening before.',
      'Les alertes et les rappels du calendrier suivent l’heure de Montréal : un nettoyage de nuit donne une seule alerte, vers 21 h la veille.'],
  ];

  const DOWS = 'Sun|Mon|Tue|Wed|Thu|Fri|Sat', MONS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';
  const MONTHS_RE = 'January|February|March|April|May|June|July|August|September|October|November|December';
  // the card's facts shorten the long months (index.html SEASON_SHORT, 2026-12-01): "Sept" → "sept.", "Dec" → "déc."
  const SHORT = { Jan: 'janv.', Feb: 'févr.', Aug: 'août', Sept: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'déc.' };
  const reEsc = (w) => w.replace(/[.]/g, '\\.');
  // a month alone, in either language, whole or short
  const MONTH_ANY = new RegExp(`^(${MONTHS_RE}|${Object.values(MONTH).join('|')}|${Object.keys(SHORT).join('|')}|${Object.values(SHORT).map(reEsc).join('|')})$`, 'i');
  const WSIDE = (s) => cap(SIDE[s] ? 'côté ' + SIDE[s] : s);
  const ZONES = '[ABC](?:(?:, | and )[ABC])*';
  const zfr = (z) => z.replace(/ and /g, ' et ');
  const plural = (z) => /,| and /.test(z);
  const WHEN = { tonight: 'cette nuit', now: 'maintenant', today: 'aujourd’hui', tomorrow: 'demain', 'tomorrow night': 'demain soir' };
  // Money in euros or pounds, the sign first as the page's English writes it (a European city's fine "€135", a rate "€2.50
  // an hour"): the amount first, a decimal comma, the sign after ("135 €", "2,50 €/h", "15 €/jour"). Dollars stay as the
  // Québec pages have always shown them ("$130").
  const MONEY = [/([€£])(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?(?: (?:an|a|per) (hour|day)|\/(hr|hour|h|day))?(?!\d)/g,
    (_, sign, n, dec, per, slash) => { const unit = per || slash;
      return n.replace(/,/g, ' ') + (dec ? ',' + dec : '') + ' ' + sign + (!unit ? '' : unit === 'day' ? '/jour' : '/h'); }];
  const RULES = [
    MONEY,
    // ---- a winter rule the City calls night by night (lib/winter-ui.js: Sherbrooke, Trois-Rivières); before the general rules,
    // whose times and dates then turn what is left ("1 to 7 AM", "Tue Dec 15") ----
    // the plate: "Tonight · Tue Dec 15 into Wed Dec 16", "Zones A and C", "around 4 PM", "No parking 1 to 7 AM", "Open: zone B"
    [/^(Tonight|Now) · (.+) into (.+)$/, (_, w, a, b) => (w === 'Now' ? 'Maintenant' : 'Cette nuit') + ' · ' + a + ' au ' + b],
    [new RegExp(`^(${ZONES})$`), (_, z) => zfr(z)],
    [/^around (.+)$/, 'vers $1'],
    [/^No parking ((?:midnight|\d{1,2}(?::\d{2})?(?: ?[AP]M)?) to [^·]+)$/, 'Stationnement interdit de $1'],
    [/^No parking until (.+)$/, 'Stationnement interdit jusqu’à $1'],
    [/^Until the City lifts it, no parking (.+)$/, 'Sauf levée par la Ville, stationnement interdit de $1'],
    [/^No notice lifting it yet: no parking (.+)$/, 'Aucun avis de levée pour l’instant : stationnement interdit de $1'],
    [/^Tomorrow night: (.+)$/, (_, x) => 'Demain soir : ' + ({ 'ban in effect': 'interdiction en vigueur', lifted: 'levée', 'no notice yet': 'aucun avis pour l’instant' }[x]
      || x.replace(/^decision around /, 'mise à jour vers '))],
    [new RegExp(`^Open: zones? (${ZONES})$`), (_, z) => (plural(z) ? 'Ouvertes : zones ' : 'Ouverte : zone ') + zfr(z)],
    [/^From (\w+) (\d{1,2}) to (\w+) (\d{1,2})\.$/, (_, a, d, b, e) => `Du ${d} ${MONTH[a] || a} au ${e} ${MONTH[b] || b}.`],
    [/^(.+) paused it\.$/, '$1 l’a suspendue.'],
    // the sheet: "Until 7 AM", "North side · Zone A · no parking 1 to 7 AM, tonight", "… · open tonight", the City's words
    [/^Until (\d.*|midnight|noon)$/, (_, t) => 'Jusqu’à ' + (t === 'midnight' ? '0 h' : t === 'noon' ? '12 h' : t)],
    [/^(Northeast|Northwest|Southeast|Southwest|North|South|East|West) side\b/, (_, s) => WSIDE(s)],
    [/ · no parking (.+), (tonight|now|today|tomorrow|tomorrow night)$/, (_, h, w) => ` · stationnement interdit de ${h}, ${WHEN[w]}`],
    [/ · open tonight$/, ' · ouverte cette nuit'], [/ · lifted tonight$/, ' · levée cette nuit'], [/ · no closure tonight$/, ' · aucune fermeture cette nuit'],
    [/ · both sides$/, ' · des deux côtés'], [/ · where you are$/, ' · là où vous êtes'], [/ · across the street$/, ' · de l’autre côté de la rue'],
    [/^The City: "(.+)"$/, 'La Ville : « $1 »'],
    [new RegExp(`^(.+?) closed zones? (${ZONES}) for the night\\.(?: This street is in zones? (${ZONES})\\.)?$`),
      (_, c, z, y) => `${c} a fermé ${plural(z) ? 'les zones' : 'la zone'} ${zfr(z)} pour la nuit.${y ? ` Cette rue est dans ${plural(y) ? 'les zones' : 'la zone'} ${zfr(y)}.` : ''}`],
    [/^No notice lifting the ban for tonight yet\./, 'Aucun avis de levée de l’interdiction pour cette nuit pour l’instant.'],
    // the cards: "Zone A: closed tonight, 1 to 7 AM.", "Ban in effect tonight, midnight to 7 AM.", "Decision around 4 PM: …"
    [new RegExp(`^Zones? (${ZONES}): closed (tonight|now|today|tomorrow), (.+)\\.$`),
      (_, z, w, h) => `${plural(z) ? 'Zones' : 'Zone'} ${zfr(z)} : ${plural(z) ? 'fermées' : 'fermée'} ${WHEN[w]}, de ${h}.`],
    [new RegExp(`^Zones? (${ZONES}): open tonight\\.$`), (_, z) => `${plural(z) ? 'Zones' : 'Zone'} ${zfr(z)} : ${plural(z) ? 'ouvertes' : 'ouverte'} cette nuit.`],
    [/^Ban in effect (tonight|now), (.+)\.$/, (_, w, h) => `Interdiction en vigueur ${WHEN[w]}, de ${h}.`],
    [/^Decision around (.+): until then, no parking (.+)\.$/, 'Mise à jour vers $1 : d’ici là, stationnement interdit de $2.'],
    // the alerts panel and the toast: "One alert each night the City closes zone A", "No parking Mon night 12/14 → …"
    [/^(?:Alert set for (.+?)\. You get one|One) alert each night the City (closes (.+)|keeps the ban, after its (.+) notice)(\.?)$/,
      (_, street, x, zones, t, dot) => (street ? `Alerte activée pour ${street}. Vous recevez une` : 'Une') + ' alerte chaque nuit où la Ville '
        + (zones ? 'ferme la ' + zones.replace(/ or zone /g, ' ou la zone ') : `maintient l’interdiction, après son avis de ${t}`) + dot],
    [new RegExp(`^No parking (?=(?:${'Sun|Mon|Tue|Wed|Thu|Fri|Sat'}) )`), 'Stationnement interdit '],
    // the hours last, once the sentences around them are French: "midnight to 7 AM" → "0 h à 7 h"
    [/\bmidnight to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, h, m, ap) => '0 h à ' + clock(h, m, ap)],
    // sign badges, uppercase: "8 TO 9AM", "12:30 TO 1:30PM", across noon "8AM TO 12PM"
    [/\b(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, c, d, ap) => (clock(a, b, ap) + ' À ' + clock(c, d, ap)).toUpperCase()],
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => (clock(a, b, ap) + ' À ' + clock(c, d, ap2)).toUpperCase()],
    [/\b(SUN|MON|TUE|WED|THU|FRI|SAT)\b/g, (_, d) => DOW_UP[d]],
    // windows: "7AM to 8AM", night "12 to 2 AM", the card's "5 to 6PM" (one AM or PM for both hours)
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) to (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => clock(a, b, ap) + ' à ' + clock(c, d, ap2)],
    [/\b(\d{1,2})(?::(\d{2}))? to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, a, b, c, d, ap) => clock(a, b, ap) + ' à ' + clock(c, d, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, a, b, ap) => clock(a, b, ap)],
    // off season: "No sweeping until April · next Mon 4/5", the schedule line's "· no sweeping until April", a month alone
    [new RegExp(`\\b([Nn])o sweeping until (${MONTHS_RE})\\b`, 'g'), (_, n, m) => (n === 'N' ? 'Pas' : 'pas') + ' de nettoyage avant ' + MONTH[m]],
    [new RegExp(`\\bnext (?=(?:${DOWS})\\b)`, 'g'), 'prochain : '],
    [new RegExp(`^(${MONTHS_RE})$`), (_, m) => MONTH[m]],
    [new RegExp(`^(${Object.keys(SHORT).join('|')})$`), (_, m) => SHORT[m]],
    // dates: "Sun Oct 18", "Tue 10/20" (month/day → day/month), "Mon night 10/5"
    [new RegExp(`\\b(${DOWS}) (${MONS}) (\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + ' ' + MON[m]],
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' soir ' + n + '/' + m],
    [new RegExp(`\\b(${DOWS}) (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + '/' + m],
    [new RegExp(`\\b(${DOWS}) night\\b`, 'g'), (_, d) => DOW[d] + ' soir'],
    [new RegExp(`\\b(${DOWS})\\b`, 'g'), (_, d) => DOW[d]],
    [/\bToday\b/g, 'Aujourd’hui'],
    // countdowns and frequency
    [/\bin <1 hr\b/g, 'dans moins d’une heure'], [/\bin (\d+) hr\b/g, 'dans $1 h'], [/\bin (\d+) days\b/g, 'dans $1 jours'],
    [/\btomorrow night\b/g, 'demain soir'], [/\btonight\b/g, 'ce soir'], [/\btomorrow\b/g, 'demain'], [/\btoday\b/g, 'aujourd’hui'],
    // the same countdowns alone, as the card's fact values under "In" and "Ends in": "6 days", "21 hr", "2 hr 5 min"
    [/^<1 hr$/, 'moins d’une heure'], [/^(\d+) hr\b/, '$1 h'], [/^(\d+) days$/, '$1 jours'],
    [/^Sweeping now · until /, 'Nettoyage en cours · jusqu’à '],
    // the bottom bar's line: "Wed Nov 11 · 35° · Tap a curb for its rules"
    [/ · Tap a curb for its rules$/, ' · Touchez une bordure pour voir ses règles'],
    [/\bevery week\b/g, 'chaque semaine'], [/\b1st\b/g, '1re'], [/\b2nd\b/g, '2e'], [/\b3rd\b/g, '3e'], [/\b4th\b/g, '4e'], [/\b5th\b/g, '5e'], [/ & /g, ' et '],
    // season: "Swept April to November."
    [new RegExp(`^Swept (${MONTHS_RE}) to (${MONTHS_RE})\\.`), (_, a, b) => 'Nettoyage ' + de(MONTH[a]) + ' à ' + MONTH[b] + '.'],
    // sides: "East · every week", "Switch to the East side"
    [/^Switch to the (\w+) side$/, (_, s) => 'Passer au côté ' + (SIDE[s] || s.toLowerCase())],
    [/^(Northeast|Northwest|Southeast|Southwest|North|South|East|West)( ·|$)/, (_, s, rest) => cap(SIDE[s]) + rest],
    // house numbers and cross streets: "500 to 555", "· rue A to avenue B"
    [/^(\d+) to (\d+)$/, '$1 à $2'], [/^· (.+) to (.+)$/, '· $1 à $2'],
    // the alerts panel
    [/^(\d+) of (\d+)$/, '$1 sur $2'], [/^Next sweep /, 'Prochain nettoyage '], [/^Where you parked: /, 'Votre voiture : '], [/^Pings you /, 'Alerte '], [/ and (?=\d|lun|mar|mer|jeu|ven|sam|dim|demain)/g, ' et '],
    [/^In ([^.]+)\. Its next sweep shows on that map\.$/, 'À $1. Son prochain nettoyage est sur cette carte-là.'], [/^Open the (.+) map$/, 'Ouvrir la carte de $1'],
    // the locate button in another city's bounds: "You're outside Montréal, in San Francisco." and its link (above)
    [/^You're outside (.+?), in (.+)\.$/, 'Vous êtes hors de $1, à $2.'],
    // the welcome card's cities and the menu's (owner, 2026-11-30, "Cities first")
    [/^(\d+) cities, or ask for yours$/, '$1 villes, ou demandez la vôtre'], [/^(\d+) cities$/, '$1 villes'],
    [/^\+(\d+) more, see all →$/, '+$1 autres, tout voir →'], [/^see all →$/, 'tout voir →'], [/^How street cleaning works in (.+)$/, 'Le nettoyage des rues à $1'],
    // toasts with values
    [/^Sweep alert set for /, 'Alerte activée pour '], [/^Alerts off for /, 'Alertes désactivées pour '], [/^Could not enable alerts: /, 'Les alertes n’ont pas été activées : '],
    [/^No swept street matched "(.+)"\.$/, 'Aucune rue nettoyée ne correspond à « $1 ».'],
    [new RegExp(`^~([\\d,]+) Montréal blocks are swept on (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)s\\. The colored ones are the blocks to move off\\.$`),
      (_, n, d) => '~' + n.replace(/,/g, ' ') + ' tronçons de Montréal sont nettoyés le ' + DAY_LONG[d] + '. Ceux en couleur sont ceux à libérer.'],
    // last, on every text: an hour never ends a line alone ("7 h", "17 h", "12 h 30") and a range stays whole ("1 h à 7 h"), as
    // French typesetting has it and the no widows rule asks; the City's own sentences get it too
    [/(\d) ([hH])\b/g, '$1\u00a0$2'], [/([hH]) (\d{2})\b/g, '$1\u00a0$2'],
    [/(\d\u00a0[hH](?:\u00a0\d{2})?) ([àÀ]) (\d)/g, '$1\u00a0$2\u00a0$3'],
  ];

  // `next`: the text beside it, for a word that reads by what follows: the card's fact "In" over a month is "En" ("En avril")
  // `winter`: the text is in the winter plate or cards (WINTER first); `fact`: it is a fact's label (FACT first)
  function fr(text, next, winter, fact) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    if (core === 'In' && MONTH_ANY.test(String(next || '').trim())) return lead + 'En' + tail;
    if (fact && Object.prototype.hasOwnProperty.call(FACT, core)) return lead + FACT[core] + tail;
    if (winter && Object.prototype.hasOwnProperty.call(WINTER, core)) return lead + WINTER[core] + tail;
    if (Object.prototype.hasOwnProperty.call(EXACT, core)) return lead + EXACT[core] + tail;
    let s = core;
    for (const [en, f] of PHRASES) if (s.includes(en)) s = s.split(en).join(f);
    for (const [re, rep] of RULES) s = s.replace(re, rep);
    return lead + s + tail;
  }
  const skip = (el) => !el || el.closest('script,style,noscript,.leaflet-tile-pane,[data-no-i18n]');
  const done = new WeakMap();   // node → the French it was given, so a re-render of the same text is translated again
  function translateText(n) {
    if (skip(n.parentElement)) return;
    if (done.get(n) === n.data) return;
    const fl = n.parentElement.classList.contains('fl') && n.parentElement.nextElementSibling;   // the card's fact label, and its value
    const t = fr(n.data, fl ? fl.textContent : '', !!n.parentElement.closest(WINTER_EL), n.parentElement.classList.contains('fl'));
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      if (v && Object.prototype.hasOwnProperty.call(ATTR, v.trim())) el.setAttribute(a, ATTR[v.trim()]);
      // labels built with a value ("Switch to the East side") go through the rules; any other label is left as it is
      else if (v && /\b(side|block|curb|parked|car|Pickup|Van|Taxi|Convertible|wagon)\b/.test(v)) { const t = fr(v); if (t !== v) el.setAttribute(a, t); }
    }
  }
  function translateTree(rootEl) {
    if (rootEl.nodeType === 3) { translateText(rootEl); return; }
    if (rootEl.nodeType !== 1) return;
    translateAttrs(rootEl);
    const w = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) translateText(n); else translateAttrs(n); }
  }

  function langOf() {
    let v = ''; try { v = localStorage.getItem('curbLang') || ''; } catch (_) {}
    if (v === 'fr' || v === 'en') return v;
    // French by default, as the Spanish pages are Spanish (owner pick 2026-12-13): English only for a browser whose first
    // language is English. Never the IP: it says where someone is, not what they read.
    return /^en\b/i.test(navigator.language || '') ? 'en' : 'fr';
  }
  function setLang(v) { try { localStorage.setItem('curbLang', v); } catch (_) {} location.reload(); }

  function startI18n(words) {
    for (const [en, f] of words || []) if (en && f) PHRASES.push([en, f]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);
    const lang = langOf();
    if (lang === 'fr') document.documentElement.lang = 'fr';
    const run = () => {
      // the ⓘ menu's language item names the other language, in that language
      const item = document.getElementById('imLang');
      if (item) {
        const b = item.querySelector('.im-tx b'), s = item.querySelector('.im-tx small');
        if (b) b.textContent = lang === 'fr' ? 'English' : 'Français';
        if (s) s.textContent = lang === 'fr' ? 'See the map in English' : 'Voir la carte en français';
        item.onclick = () => setLang(lang === 'fr' ? 'en' : 'fr');
      }
      if (lang !== 'fr') return;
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

  Object.assign(root, { CURB_FR: { fr, startI18n } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
