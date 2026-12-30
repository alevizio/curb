/* CURB · French on a city page that offers it (Montréal: city.json `languages`, scripts/cities/city-page.mjs).
   The page is built in English from index.html; this layer translates what it shows, text and labels, once the page
   has drawn and then as it changes (a MutationObserver). Fixed strings come from EXACT, sentences inside longer text
   from PHRASES (the city's own words are added by the page), and the phrases the page builds (times, dates,
   countdowns, sides, weeks) from RULES. The map's tiles and curb lines are left alone. Switching language reloads
   the page (the ⓘ menu's language item); the choice is kept in localStorage, else the page is in French unless the
   browser's first language is English.
   France's French is a dialect over the same tables (a city whose city.json `languages` lists 'fr-FR': Strasbourg, Rennes,
   Paris; startI18n(words, 'fr-FR')): "voiture", "garé", "stationnement payant", "aire de livraison", "jours fériés", vous as
   Montréal's; the 24 hour clock as French signs write it ("9 h–19 h", the dash held to its hours), dates day first, a no-break
   space before : ; ! ? and inside « ». EXACT_FR, ATTR_FR, PHRASES_FR and RULES_FR hold France's words (and those of a city of
   paid and no parking curbs, which Montréal never shows); a shared rule France words otherwise carries a key, its third
   element (KEYED_FR). Montréal's words are left exactly as they are: France's go only through franceOf.
   Switzerland's French is France's with Switzerland's way of writing it (a city whose city.json `languages` lists 'fr-CH':
   Geneva; startI18n(words, 'fr-CH')), as the Canton and the Ville de Genève write: hours "8h", "11h30", a window "8h–19h"; no
   space before : ; ! ?; francs as "CHF 2.80", the sign first, "CHF 2.80 l’heure"; the Blue Zone of the parking disc ("Zone
   bleue", "Disque de stationnement"). EXACT_CH, RULES_CH and TYPESET_CH go only through franceOf, after France's. */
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
    'A preview': 'Un aperçu', ', built on the City\'s open data.': ', fait avec les données ouvertes de la Ville.', 'clear': 'libre', 'sweeps soon': 'nettoyage bientôt', 'no parking soon': 'interdit bientôt',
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
    // a side being swept: the verdict ("Interdit" over "Nettoyage en cours"), the car pill ("La voiture", "maintenant"); the hover
    // card's last line
    'Restricted': 'Interdit', 'Sweeping now': 'Nettoyage en cours', 'The car': 'La voiture', 'now': 'maintenant',
    'Click for details & alerts': 'Cliquez pour les détails et les alertes',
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
    // "I moved my car" (index.html movedBanner) and the car, in the push's words where it has them (lib/notify-core.js
    // movedCopyFr); its other answers in RULES ("C’est beau", "C’est noté")
    'I moved my car': 'J’ai déplacé ma voiture', 'Moved your car?': 'Vous avez déplacé votre voiture?', 'Saving…': 'Enregistrement…', 'Undoing…': 'Annulation…', 'Undo': 'Annuler',
    'Parking spot cleared. CURB will alert you where you park next.': 'Stationnement effacé. CURB vous alertera là où vous vous stationnerez la prochaine fois.',
    'That sweep is over. Alerts stay on for the next one.': 'Ce nettoyage est passé. Les alertes restent activées pour le prochain.',
    'Alerts aren\'t on for this curb anymore.': 'Les alertes ne sont plus activées pour cette rue.', 'Couldn\'t reach CURB. Try again.': 'Impossible de joindre CURB. Réessayez.',
    'Turn notifications on for CURB in Settings, then try again.': 'Activez les notifications de CURB dans Réglages, puis réessayez.',
    'No more pings before this sweep': 'Plus d’alerte avant ce nettoyage', 'You moved your car: no more pings this sweep': 'Vous avez déplacé votre voiture : plus d’alerte pour ce nettoyage',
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
  // A value of the facts, as narrow: the other side's rule on now is "en cours", the winter cards' word for it ("maintenant"
  // ran 7 px past its column on a card of four facts at 390 px)
  const FACT_VALUE = { now: 'en cours' };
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
  // a side or a date inside the banner's answer, in Montréal's words (its last word may carry the banner's no-break space)
  const qc = (t) => fr(t.replace(/\u00a0/g, ' '));
  const RULES = [
    [MONEY[0], MONEY[1], 'money'],
    // the "I moved my car" banner (index.html movedWords), as the push says it (lib/notify-core.js movedCopyFr); France's own
    // rules (RULES_FR) run first there, so these are Montréal's alone
    [/^Got it\. No more alerts for (.+?) \((.+?)\) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, sd, nx) =>
      `C’est noté. Aucune autre alerte pour ce nettoyage : ${b} (${qc(sd).toLowerCase()}).${nx ? ' Prochain nettoyage : ' + qc(nx) + '.' : ''}`],
    [/^Got it\. No more alerts for (.+?) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, nx) => `C’est noté. Aucune autre alerte pour ce nettoyage : ${b}.${nx ? ' Prochain nettoyage : ' + qc(nx) + '.' : ''}`],
    [/^You're\sset\.(?: Next sweep: (.+)\.)?$/, (_, nx) => `C’est beau.${nx ? ' Prochain nettoyage : ' + qc(nx) + '.' : ''}`],
    [/^Undone\. Alerts stay on for (.+?) \((.+?)\)\.$/, (_, b, sd) => `Annulé. Les alertes restent activées : ${b} (${qc(sd).toLowerCase()}).`],
    [/^Undone\. Alerts stay on for (.+?)\.$/, 'Annulé. Les alertes restent activées : $1.'],
    // a public page's heading in a city whose map is about its night parking ban (city.json words.what: Sherbrooke's "overnight
    // parking", Trois-Rivières's "night parking"; its tagline is French by now, a phrase): "Carte du stationnement de nuit à Sherbrooke : …"
    [/^(.+?) (?:overnight|night) parking map: (.+) on every block, with alerts$/, 'Carte du stationnement de nuit à $1 : $2 sur chaque tronçon, avec alertes'],
    // the toast of turning alerts on (index.html armedToast), its hour still "9 PM": "Sweep alert set for rue X, next sweep Tue
    // 12/22. Heads-up the night before, plus ~30 min before the truck." (", next sweep …" while the side is being swept)
    [/, next sweep (?=\S)/, ', prochain nettoyage ', 'toastNext'],
    [/\. Heads-up the night before, plus ~30 min before the truck\.$/, '. Une alerte la veille, puis environ 30 min avant.'],
    [/\. We'll ping you ~30 min before\.$/, '. Une alerte environ 30 min avant.'],
    [new RegExp(`\\. We'll ping you (shortly|~9 PM the night before|~9 PM that night|~9 PM tonight|~9 PM tomorrow night|~9 PM (${DOWS}) night (\\d{1,2})/(\\d{1,2})) to move it\\.$`),
      (_, w, d, m, n) => '. Une alerte ' + (d ? `${DOW[d]} ${n}/${m} vers 21 h` : { shortly: 'sous peu', '~9 PM the night before': 'vers 21 h la veille',
        '~9 PM that night': 'vers 21 h ce soir-là', '~9 PM tonight': 'vers 21 h ce soir', '~9 PM tomorrow night': 'demain vers 21 h' }[w])
        + ' pour déplacer ' + (france ? 'la voiture' : 'l’auto') + '.'],
    // ---- a winter rule the City calls night by night (lib/winter-ui.js: Sherbrooke, Trois-Rivières); before the general rules,
    // whose times and dates then turn what is left ("1 to 7 AM", "Tue Dec 15") ----
    // the plate: "Tonight · Tue Dec 15 into Wed Dec 16", "Zones A and C", "around 4 PM", "No parking 1 to 7 AM", "Open: zone B"
    [/^(Tonight|Now) · (.+) into (.+)$/, (_, w, a, b) => (w === 'Now' ? 'Maintenant' : 'Cette nuit') + ' · ' + a + ' au ' + b],
    [new RegExp(`^(${ZONES})$`), (_, z) => zfr(z)],
    [/^around (.+)$/, 'vers $1'],
    [/^No parking ((?:midnight|\d{1,2}(?::\d{2})?(?: ?[AP]M)?) to [^·]+)$/, 'Stationnement interdit de $1', 'banWin'],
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
    [/ · no parking (.+), (tonight|now|today|tomorrow|tomorrow night)$/, (_, h, w) => ` · stationnement interdit de ${h}, ${WHEN[w]}`, 'banWhen'],
    [/ · open tonight$/, ' · ouverte cette nuit'], [/ · lifted tonight$/, ' · levée cette nuit'], [/ · no closure tonight$/, ' · aucune fermeture cette nuit'],
    [/ · both sides$/, ' · des deux côtés'], [/ · where you are$/, ' · là où vous êtes'], [/ · across the street$/, ' · de l’autre côté de la rue'],
    [/^The City: "(.+)"$/, 'La Ville : « $1 »', 'theCity'],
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
    [/^(?:Alert set for (.+?)\. You get one|(That's this curb's verdict\. 🔔) Sweep alerts: one|One) alert each night the City (closes (.+)|keeps the ban, after its (.+) notice)(\.?)$/,
      (_, street, tip, x, zones, t, dot) => (street ? `Alerte activée pour ${street}. Vous recevez une` : tip ? 'Voilà le verdict pour cette bordure. 🔔 Une' : 'Une') + ' alerte chaque nuit où la Ville '
        + (zones ? 'ferme la ' + zones.replace(/ or zone /g, ' ou la zone ') : `maintient l’interdiction, après son avis de ${t}`) + dot],
    [new RegExp(`^No parking (?=(?:${'Sun|Mon|Tue|Wed|Thu|Fri|Sat'}) )`), 'Stationnement interdit '],
    // the hours last, once the sentences around them are French: "midnight to 7 AM" → "0 h à 7 h"
    [/\bmidnight to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, h, m, ap) => '0 h à ' + clock(h, m, ap), 'midnightTo'],
    // sign badges, uppercase: "8 TO 9AM", "12:30 TO 1:30PM", across noon "8AM TO 12PM"
    [/\b(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, c, d, ap) => (clock(a, b, ap) + ' À ' + clock(c, d, ap)).toUpperCase(), 'badge1'],
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => (clock(a, b, ap) + ' À ' + clock(c, d, ap2)).toUpperCase(), 'badge2'],
    [/\b(SUN|MON|TUE|WED|THU|FRI|SAT)\b/g, (_, d) => DOW_UP[d]],
    // windows: "7AM to 8AM", night "12 to 2 AM", the card's "5 to 6PM" (one AM or PM for both hours)
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) to (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => clock(a, b, ap) + ' à ' + clock(c, d, ap2), 'win1'],
    [/\b(\d{1,2})(?::(\d{2}))? to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, a, b, c, d, ap) => clock(a, b, ap) + ' à ' + clock(c, d, ap), 'win2'],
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
    // a side being swept: the schedule line's "· now", the hover card's "Ouest · sweeps MAR 9 h à 11 h"
    [/ · now$/, ' · maintenant'], [/ · sweeps (?=\S)/, ' · nettoyage '],
    // the bottom bar's line: "Wed Nov 11 · 35° · Tap a curb for its rules"
    [/ · Tap a curb for its rules$/, ' · Touchez une bordure pour voir ses règles', 'tapCurb'],
    [/\bevery week\b/g, 'chaque semaine'], [/\b1st\b/g, '1re'], [/\b2nd\b/g, '2e'], [/\b3rd\b/g, '3e'], [/\b4th\b/g, '4e'], [/\b5th\b/g, '5e'], [/ & /g, ' et '],
    // season: "Swept April to November."
    [new RegExp(`^Swept (${MONTHS_RE}) to (${MONTHS_RE})\\.`), (_, a, b) => 'Nettoyage ' + de(MONTH[a]) + ' à ' + MONTH[b] + '.'],
    // sides: "East · every week", "Switch to the East side"
    [/^Switch to the (\w+) side$/, (_, s) => 'Passer au côté ' + (SIDE[s] || s.toLowerCase()), 'switchSide'],
    [/^(Northeast|Northwest|Southeast|Southwest|North|South|East|West)( ·|$)/, (_, s, rest) => cap(SIDE[s]) + rest],
    // house numbers and cross streets: "500 to 555", the hover card's "500 to 555 rue X", "· rue A to avenue B"
    [/^(\d+) to (\d+)(?= |$)/, '$1 à $2'], [/^· (.+) to (.+)$/, '· $1 à $2', 'cross'],
    // the car pill and its label: "Move by Tue 7AM", "Your car: move by Tue 7AM, in 3 days. Open its side", "The car: sweeping now. …"
    [/^Move by /, 'À déplacer avant '], [/^(Your|The) car: /, (_, w) => (w === 'Your' ? 'Votre voiture : ' : 'La voiture : ')],
    [/\bmove by /, 'à déplacer avant '], [/\bsweeping now\b/, 'nettoyage en cours'], [/\. Open its side$/, '. Ouvrir son côté'],
    // the alerts panel
    [/^(\d+) of (\d+)$/, '$1 sur $2'], [/^Next sweep /, 'Prochain nettoyage ', 'nextSweep'], [/^Where you parked: /, 'Votre voiture : '], [/^Pings you /, 'Alerte '], [/ and (?=\d|lun|mar|mer|jeu|ven|sam|dim|demain)/g, ' et '],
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

  // ---- France's French (city.json languages 'fr-FR'): France's words, and the words of a city of paid, free and no parking
  // curbs (city.json `kinds`), which no Québec page shows. What is the same in Québec and France comes from the tables above. ----
  const NBSP = ' ', NNBSP = ' ', WJ = '⁠';
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // an hour as French signs write it: "9 h", "12 h 30"; a window's end at midnight is "24 h"; a window "9 h–19 h", its dash held
  // to its hours by word joiners (an en dash is a break point)
  const clockFR = (h, m, ap, end) => { const H = (+h % 12) + (/p/i.test(ap) ? 12 : 0); return (end && !H && !m ? 24 : H) + NBSP + 'h' + (m ? NBSP + m : ''); };
  const dash = (a, b) => a + WJ + '–' + WJ + b;
  const dec = (v) => v.replace('.', ',');
  const PARITY_FR = { Odd: 'impair', Even: 'pair', Left: 'gauche', Right: 'droit' };
  const DAYS_FR = { Sunday: 'Dimanche', Monday: 'Lundi', Tuesday: 'Mardi', Wednesday: 'Mercredi', Thursday: 'Jeudi', Friday: 'Vendredi', Saturday: 'Samedi', Daily: 'Tous les jours' };
  const EXACT_FR = {
    // menu, top bar, legend
    'Curb colors, sweeping & alerts': 'Couleurs, règles et alertes', 'Neighborhoods': 'Quartiers', 'Keep it free & ad-free': 'Pour qu’il reste gratuit et sans pub',
    'Get the iOS app': 'Télécharger l’app iOS', 'Loading zones': 'Aires de livraison', 'Meters': 'Horodateurs', 'Truck routes': 'Trajets des balayeuses',
    'Truck route': 'Trajet de la balayeuse', 'Permit zones': 'Zones résidentielles', 'Permit areas': 'Zones résidentielles',
    '· within 24h': '· moins de 24 h', '· under 3h': '· moins de 3 h',
    'Tap locate, search a street, or tap the map where you parked.': 'Touchez Localiser, cherchez une rue ou touchez la carte là où vous êtes garé.',
    'New here? What CURB does →': 'Nouveau ? Ce que fait CURB →',
    // welcome card
    'a preview': 'un aperçu', 'sweeps soon': 'interdit bientôt', 'no parking soon': 'interdit bientôt', 'move it now': 'déplacez la voiture',
    'Free, no account.': 'Gratuit, sans compte.', 'Street cleaning by neighborhood': 'Par quartier',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': 'Déjà sur l’écran d’accueil ? Ouvrez-la depuis l’icône (pas depuis Safari), puis réessayez.',
    'Add CURB to your Home Screen': 'Ajoutez CURB à votre écran d’accueil',
    'Safari on iPhone shows alerts only from a Home Screen web app: tap Share, then Add to Home Screen, and turn alerts on from there.':
      'Sur iPhone, Safari n’affiche les alertes que pour une app web de l’écran d’accueil : touchez Partager, puis Sur l’écran d’accueil, et activez les alertes depuis la nouvelle icône.',
    // the sheet
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'Voilà la règle de ce côté de la rue. 🔔 Les alertes vous préviennent environ 30 min avant la balayeuse.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'Voilà la règle de ce côté de la rue. 🔔 Les alertes vous préviennent environ 30 min avant l’interdiction.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you around 9 PM the evening before it starts.': 'Voilà la règle de ce côté de la rue. 🔔 Les alertes vous préviennent vers 21 h la veille.',
    'Metered': 'Horodateur', 'wins. Temporary signs & holidays override.': 'a raison. Les panneaux temporaires et les jours fériés priment.',
    'Doesn\'t match the posted sign?': 'Ça ne correspond pas au panneau ?', 'Schedule': 'Horaires', 'Left side': 'Côté gauche', 'Right side': 'Côté droit',
    'OK to park': 'Stationnement autorisé', 'Loading the schedule…': 'Chargement des horaires…', 'Holiday': 'Jour férié', 'Restricted': 'Interdit',
    'Sweeping now': 'Nettoyage en cours', 'Block:': 'Tronçon :', 'Curbside': 'Côté rue', 'This block': 'Ce tronçon',
    'Click for details & alerts': 'Cliquez pour les détails et les alertes', 'NO MORE DATES': 'PLUS DE DATES', 'the last date posted': 'la dernière date affichée',
    // a side's kind (index.html KIND): paid, free, never, no stopping; a paid side's days and the card's
    'Paid parking': 'Stationnement payant', 'Paid': 'Payant', 'PAID': 'PAYANT', 'Free until': 'Gratuit jusqu’à', 'Free all day': 'Gratuit toute la journée',
    'Free parking': 'Stationnement gratuit', 'Parking': 'Stationnement', 'Any time': 'En permanence', 'All day': 'Toute la journée',
    'No parking, any time': 'Stationnement interdit en permanence', 'No parking or stopping': 'Arrêt et stationnement interdits',
    'No parking or stopping, any time': 'Arrêt et stationnement interdits en permanence', 'No stopping': 'Arrêt interdit', 'Never': 'Jamais',
    'Free': 'Gratuit', 'FREE': 'GRATUIT', 'NO PARKING': 'INTERDIT', 'NO STOPPING': 'ARRÊT INTERDIT', '24 H': '24 H',
    'Mon to Sat': 'Du lun. au sam.', 'Mon to Fri': 'Du lun. au ven.', 'Posted sign': 'Voir le panneau',
    'Sunday': 'Dimanche', 'Monday': 'Lundi', 'Tuesday': 'Mardi', 'Wednesday': 'Mercredi', 'Thursday': 'Jeudi', 'Friday': 'Vendredi', 'Saturday': 'Samedi', 'Daily': 'Tous les jours',
    'City holiday': 'Jour férié', 'No parking rule off': 'Pas d’interdiction', 'No street sweeping': 'Pas de nettoyage',
    'No data for these streets. Blank doesn\'t mean free: the posted sign wins.': 'Pas de données pour ces rues. Sans couleur ne veut pas dire gratuit : le panneau sur place a raison.',
    'No curb on the map within 80 m. Blank doesn\'t mean free: the posted sign wins.': 'Aucune rue de la carte à moins de 80 m. Sans couleur ne veut pas dire gratuit : le panneau sur place a raison.',
    // the alerts panel
    'Your curbs': 'Vos rues', 'Tap the curb where you parked, then': 'Touchez la rue où vous êtes garé, puis',
    '. You can have alerts on for up to 5 curbs.': '. Vous pouvez activer les alertes pour 5 rues au plus.', 'Not getting alerts? ▸': 'Pas d’alertes ? ▸',
    'No sweep coming up here.': 'Aucune restriction à venir ici.', 'Just the heads-up 30 min before': 'Seulement l’alerte 30 min avant',
    'Night before, morning of + 30 min before': 'La veille, le matin même + 30 min avant', 'Loud. Urgent. MOVE THE CAR.': 'Fort. Urgent. DÉPLACEZ LA VOITURE.',
    'Dry. The receipts do the talking': 'Sec. Les faits parlent d’eux-mêmes', 'Notifications are on': 'Notifications activées',
    'Off in iPhone Settings': 'Désactivées dans les Réglages de l’iPhone', 'Blocked in this browser': 'Bloquées dans ce navigateur',
    'Turn off all alerts': 'Désactiver toutes les alertes', 'Turning off…': 'Désactivation…',
    // "I moved my car" (index.html movedBanner) and the car
    'I moved my car': 'J’ai déplacé ma voiture', 'Moved your car?': 'Vous avez déplacé votre voiture ?', 'Saving…': 'Enregistrement…', 'Undoing…': 'Annulation…', 'Undo': 'Annuler',
    'Parking spot cleared. CURB will alert you where you park next.': 'Place effacée. CURB vous alertera là où vous vous garerez la prochaine fois.',
    'That sweep is over. Alerts stay on for the next one.': 'Cette restriction est passée. Les alertes restent activées pour la prochaine.',
    'Alerts aren\'t on for this curb anymore.': 'Les alertes ne sont plus activées pour cette rue.', 'Couldn\'t reach CURB. Try again.': 'Impossible de joindre CURB. Réessayez.',
    'Turn notifications on for CURB in Settings, then try again.': 'Activez les notifications de CURB dans Réglages, puis réessayez.',
    'No more pings before this sweep': 'Plus d’alerte avant cette restriction', 'You moved your car: no more pings this sweep': 'Vous avez déplacé votre voiture : plus d’alerte cette fois-ci',
    'The car': 'La voiture', 'now': 'maintenant', 'Share where I parked': 'Partager où je suis garé', 'Van': 'Utilitaire', 'Surf wagon': 'Break avec planche de surf',
    // the parking timer
    'Parking timer': 'Minuteur de stationnement', 'Start one ▸': 'En lancer un ▸', 'Start a timer': 'Lancer un minuteur', 'Timer': 'Minuteur',
    'We\'ll ping you about 10 minutes before it ends': 'Une alerte environ 10 minutes avant la fin', 'We\'ll ping you about 10 minutes before it ends.': 'Une alerte environ 10 minutes avant la fin.',
    'Pings you about 10 minutes before it ends': 'Vous prévient environ 10 minutes avant la fin', 'Paid until': 'Payé jusqu’à', 'Start': 'Lancer', 'Stop': 'Arrêter',
    'Timer stopped.': 'Minuteur arrêté.', 'Couldn\'t save the timer, try again.': 'Le minuteur n’a pas été enregistré, réessayez.',
    'Couldn\'t stop the timer, try again.': 'Le minuteur n’a pas été arrêté, réessayez.', 'Pick the time your meter runs out.': 'Choisissez l’heure où votre stationnement payé se termine.',
    'Allow notifications to get the timer\'s ping.': 'Autorisez les notifications pour recevoir l’alerte du minuteur.',
    'Allow notifications for CURB in Settings to get the timer\'s ping.': 'Autorisez les notifications de CURB dans Réglages pour recevoir l’alerte du minuteur.',
    'This browser can\'t show alerts, so it can\'t ping you when time\'s almost up.': 'Ce navigateur ne peut pas afficher d’alertes : il ne pourra pas vous prévenir avant la fin.',
    'All alerts off.': 'Toutes les alertes sont désactivées.', 'All alerts and your timer are off.': 'Toutes les alertes et votre minuteur sont désactivés.',
    // the calendar
    'Calendar file (.ics)': 'Fichier de calendrier (.ics)', 'Download file again?': 'Télécharger le fichier à nouveau ?',
    // toasts
    'Couldn\'t load the curbs. Pan and try again.': 'Les rues n’ont pas chargé. Déplacez la carte et réessayez.',
    'No upcoming sweep on this side to alert on.': 'Rien à venir de ce côté pour une alerte.',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Les alertes sont désactivées sur cet appareil. Touchez Alertes sur une rue pour les réactiver.',
    'No swept curb within 80 m. Tap your block on the map.': 'Aucune rue de la carte à moins de 80 m. Touchez votre rue sur la carte.',
    'Allow notifications for CURB in Settings to get sweep alerts.': 'Autorisez les notifications de CURB dans Réglages pour recevoir les alertes.',
    'Notifications are blocked. Allow them for curb.guide in your browser settings, then try again.': 'Les notifications sont bloquées. Autorisez-les pour curb.guide dans les réglages du navigateur, puis réessayez.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB first.': 'Les notifications de CURB sont désactivées. Activez-les d’abord dans Réglages → Notifications → CURB.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB, then test again.': 'Les notifications de CURB sont désactivées. Activez-les dans Réglages → Notifications → CURB, puis refaites le test.',
    'Turn notifications back on for CURB in Settings, then turn alerts off here.': 'Réactivez les notifications de CURB dans Réglages, puis désactivez les alertes ici.',
    'Update the app from the App Store to test on iPhone. Your alerts still work.': 'Mettez l’app à jour dans l’App Store pour tester sur iPhone. Vos alertes fonctionnent toujours.',
    'Couldn\'t reach Apple\'s push service. Check your connection, then test again.': 'Le service de notifications d’Apple ne répond pas. Vérifiez votre connexion, puis refaites le test.',
    'Saved. Each curb\'s alerts switch to it when you next open that curb.': 'Enregistré. Les alertes de chaque rue passent à ce style la prochaine fois que vous l’ouvrez.',
    'Couldn\'t save, try again.': 'Échec de l’enregistrement, réessayez.', 'Couldn\'t save your alert style, try again.': 'Le style des alertes n’a pas été enregistré, réessayez.',
    'Couldn\'t turn alerts off, try again.': 'Les alertes n’ont pas été désactivées, réessayez.', 'Couldn\'t clear the spot, try again.': 'La place n’a pas été effacée, réessayez.',
    'Couldn\'t load the schedule. Its alerts still work.': 'Les horaires n’ont pas chargé. Les alertes fonctionnent toujours.',
    'Couldn\'t load this block\'s rules. Tap it, or pan and try again.': 'Les règles de ce tronçon n’ont pas chargé. Touchez-le, ou déplacez la carte et réessayez.',
    'Can\'t find your location right now. Try again, or tap where you parked.': 'Votre position est introuvable pour l’instant. Réessayez, ou touchez l’endroit où vous êtes garé.',
    'Couldn\'t get a fix in time. Try again, or tap where you parked.': 'Votre position n’a pas été trouvée à temps. Réessayez, ou touchez l’endroit où vous êtes garé.',
    'This browser can\'t share your location. Search a street, or tap where you parked.': 'Ce navigateur ne peut pas partager votre position. Cherchez une rue, ou touchez l’endroit où vous êtes garé.',
    'Location is blocked for this site. Allow it in your browser\'s site settings, or tap where you parked.': 'La localisation est bloquée pour ce site. Autorisez-la dans les réglages du site du navigateur, ou touchez l’endroit où vous êtes garé.',
    'Location is blocked. Allow Safari Websites in Settings › Privacy › Location Services, or tap where you parked.': 'La localisation est bloquée. Autorisez Sites web Safari dans Réglages › Confidentialité et sécurité › Service de localisation, ou touchez l’endroit où vous êtes garé.',
    'Location is off for CURB. Turn it on in Settings › Apps › CURB › Permissions, or tap where you parked.': 'La localisation est désactivée pour CURB. Activez-la dans Paramètres › Applications › CURB › Autorisations, ou touchez l’endroit où vous êtes garé.',
    'Location is off for CURB. Turn it on in Settings › CURB › Location, or tap where you parked.': 'La localisation est désactivée pour CURB. Activez-la dans Réglages › CURB › Position, ou touchez l’endroit où vous êtes garé.',
    'Precise Location is off for CURB, so this is approximate': 'La position exacte est désactivée pour CURB : cette position est approximative',
    'CURB isn\'t in your area yet.': 'CURB n’est pas encore dans votre région.', 'See the cities, or request yours': 'Voir les villes, ou demander la vôtre',
    'Copy this link:': 'Copiez ce lien :', 'Your location is approximate': 'Votre position est approximative', 'Zoom in on your block to see its rules.': 'Zoomez sur votre rue pour voir ses règles.',
    'This browser can\'t do push. Use the Calendar button instead.': 'Ce navigateur ne reçoit pas de notifications. Utilisez plutôt le bouton Calendrier.',
    'Street sweeping starts now. Move your car.': 'L’interdiction commence. Déplacez votre voiture.', 'Street sweeping starts. Move your car.': 'L’interdiction commence. Déplacez votre voiture.',
    'Move your car in 30 min': 'Déplacez votre voiture dans 30 min',
  };
  const ATTR_FR = {
    'Metered curb: pay at the meter; it shows the hours & rates': 'Stationnement payant : payez à l’horodateur, qui indique les horaires et les tarifs',
    'Show the curbs swept on one day': 'Voir les rues d’un jour donné', 'Street cleaning by neighborhood': 'Par quartier', 'Other cities': 'Autres villes',
    'Dismiss': 'Fermer', 'I moved my car': 'J’ai déplacé ma voiture', 'Timer': 'Minuteur', 'Change calendar type': 'Changer de type de calendrier',
    'Where this estimate comes from': 'D’où vient cette estimation',
  };
  // sentences inside longer text, after the city's own (city-page.mjs adds those)
  const PHRASES_FR = [
    ['Leave your car where it is.', 'Vous pouvez laisser votre voiture où elle est.'],   // the holiday card
    ['Free & open source. ', 'Gratuit et ouvert. '], [' The posted sign is always the final word.', ' Le panneau sur place a toujours le dernier mot.'],   // the menu's footer around a credit
  ];
  // France's rules, before the shared ones: the paid card, the page's sentences with the city's name, the car pill, the banner
  const RULES_FR = [
    // the paid card (index.html paidCard): "€2.50 to €3.75 an hour · 2 hours max" → "De 2,50 à 3,75 €/h · 2 h maximum"
    [/^([€£])(\d+(?:\.\d{2})?) to [€£](\d+(?:\.\d{2})?) an hour\b/, (_, sign, a, b) => `De ${dec(a)} à ${dec(b)}${NBSP}${sign}/h`],
    [/ · (\d+) hours? max$/, (_, n) => ` · ${n}${NBSP}h maximum`], [/ · (\d+) min max$/, ` · $1${NBSP}min maximum`],
    // its next terms that day (city-page.mjs paidDay): "From 6PM" → "Dès 18 h"
    [/^From (?=\d{1,2}(?::\d{2})?[AP]M$)/, 'Dès '],
    // a paid side's badge on the 24 hour clock (index.html paidBadge): "9 TO 20" → "9 H–20 H"
    [/^(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?$/, (_, a, b, c, d) => dash(a + NBSP + 'H' + (b ? NBSP + b : ''), c + NBSP + 'H' + (d ? NBSP + d : ''))],
    // a paid side's days (paidDays) and the card's hours line (paidHours): "Mon to Sat" → "Du lun. au sam.",
    // "Mon to Fri, 8AM to 8PM · Saturday, 9AM to 2PM" → "Du lun. au ven., 8 h–20 h · Samedi, 9 h–14 h"
    [/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/, (_, a, b) => `Du ${DOW[a]} au ${DOW[b]}`],
    [/(^|· )(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat),/g, (_, at, a, b) => `${at}Du ${DOW[a]} au ${DOW[b]},`],
    [/(^|· )(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Daily),/g, (_, at, d) => at + DAYS_FR[d] + ','],
    // midnight as a word (a window's end stays "24 h")
    [/^Until (?:12AM|midnight)$/, 'Jusqu’à minuit'],
    // a no parking rule (index.html isBanRow, relPhrase): now, and the schedule line's words
    [/^No parking now · until (.+)$/, (_, t) => 'Stationnement interdit en ce moment · jusqu’à ' + (/^(?:12AM|midnight)$/.test(t) ? 'minuit' : t)],
    [/\bno parking every night\b/g, 'stationnement interdit toutes les nuits'], [/\bno parking every day\b/g, 'stationnement interdit tous les jours'],
    [/\bno parking now\b/, 'stationnement interdit en ce moment'], [/\bno parking\b/g, 'stationnement interdit'], [/ · now$/, ' · en ce moment'],
    // the car pill and its label: "Move by Tue 7AM", "Your car: move by Tue 7AM, in 3 days. Open its side"
    [/^Move by /, 'À déplacer avant '], [/^(Your|The) car: /, (_, w) => (w === 'Your' ? 'Votre voiture : ' : 'La voiture : ')],
    [/\bmove by /, 'à déplacer avant '], [/\. Open its side$/, '. Ouvrir son côté'],
    // the hover card's house numbers before the street: "2 to 300 Rue de Rivoli"
    [/^(\d+) to (\d+)(?= )/, '$1 à $2'],
    // the alerts panel and the sheet's alert lines: "5 of 5 alerts in use", "On · normal", "Also on for Rue X, Odd side side · …"
    [/^(\d+) of (\d+) alerts in use$/, '$1 alertes sur $2 utilisées'],
    [/^On · (light|normal|intense)$/, (_, l) => 'Activées · intensité ' + { light: 'légère', normal: 'normale', intense: 'intense' }[l]],
    [/^You can have alerts on for (\d+) curbs at a time\. To add this one, open one of them and turn its alerts off\.$/,
      'Vous pouvez activer les alertes pour $1 rues à la fois. Pour ajouter celle-ci, ouvrez l’une d’elles et désactivez ses alertes.'],
    [/^Also on for /, 'Aussi activées pour '],
    // a side: "Switch to the Odd side side" (a side's label carries "side", and the page adds one), a line that starts with one
    // ("Odd side · no parking …"), one inside a sentence (", Odd side side", " North side")
    [/^Switch to the (.+?) side$/, (_, s) => { const b = s.replace(/ side$/, ''); return 'Passer au côté ' + (PARITY_FR[b] || SIDE[b] || (b === 'other' ? 'opposé' : b.toLowerCase())); }],
    [/^(Odd|Even|Left|Right) side(?: side)?\b/, (_, s) => 'Côté ' + PARITY_FR[s]],
    [/( |\()(Northeast|Northwest|Southeast|Southwest|North|South|East|West|Odd|Even|Left|Right) side(?: side)?\b/g,
      (_, at, s) => at + 'côté ' + (PARITY_FR[s] || SIDE[s])],
    [/\bBuilt on (.+?) open data\./, 'Fait avec les données ouvertes de $1.'],
    // the parking timer (index.html timerHtml, setTimer): "Timer set: ends 3:40 PM. We'll ping you about 10 minutes before.",
    // "Timer · 2 hr", "Timer · paid until", "Ends 3:40 PM", "in 1 hr 12 min", "Starting one here replaces …"
    [/^Timer set: ends /, 'Minuteur lancé : fin à '], [/^Timer extended: ends /, 'Minuteur prolongé : fin à '], [/^Timer moved here: ends /, 'Minuteur déplacé ici : fin à '],
    [/\. We'll ping you about 10 minutes[\s ]before\.$/, '. Une alerte environ 10 minutes avant.'],
    [/^We'll ping you about 10 minutes before it[\s ]ends(\.?)$/, 'Une alerte environ 10 minutes avant la fin$1'],
    [/^Timer · paid until$/, 'Minuteur · payé jusqu’à'], [/^Timer · /, 'Minuteur · '], [/^Ends /, 'Fin à '],
    [/^Starting one here replaces your timer on (.+), which ends (.+)\.$/, 'En lancer un ici remplace votre minuteur sur $1, qui se termine à $2.'],
    [/\bin under a minute\b/g, 'dans moins d’une minute'], [/\bin (\d+) min\b/g, 'dans $1 min'], [/\bin (\d+) hr\b/g, 'dans $1 h'], [/\b(\d+) hr\b/g, '$1 h'],
    // what leaves the page (CURB_FR.text): the share texts and the calendar event. France's alerts are for no parking hours.
    [/^(.+?) \((.+?) to (.+?)\): sweeps (.+)$/, '$1 (entre $2 et $3) : $4'], [/^(.+?): sweeps (.+)$/, '$1 : $2'],
    [/^I parked on (.+?) \((.+?) to (.+?)\)/, 'Je suis garé ici : $1 (entre $2 et $3)'], [/^I parked on /, 'Je suis garé ici : '],
    [/ Next sweep (?=\S)/, ' Prochaine restriction : '], [/ \(holiday schedule\)\./, ' (horaires des jours fériés).'],
    [/^🧹 Move car: street sweeping \((.+)\)$/, '🚗 Déplacer la voiture : $1'],
    // the "I moved my car" banner (index.html movedBanner); the side and the date in the same words as everywhere else
    [/^Got it\. No more alerts for (.+?) \((.+?)\) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, sd, nx) =>
      `C’est noté. Plus d’alerte cette fois-ci pour ${b} (${franceOf(sd).toLowerCase()}).${nx ? ' Prochaine restriction : ' + franceOf(nx) + '.' : ''}`],
    [/^Got it\. No more alerts for (.+?) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, nx) => `C’est noté. Plus d’alerte cette fois-ci pour ${b}.${nx ? ' Prochaine restriction : ' + franceOf(nx) + '.' : ''}`],
    [/^You're\sset\.(?: Next sweep: (.+)\.)?$/, (_, nx) => `C’est fait.${nx ? ' Prochaine restriction : ' + franceOf(nx) + '.' : ''}`],
    [/^Undone\. Alerts stay on for (.+?) \((.+?)\)\.$/, (_, b, sd) => `Annulé. Les alertes restent activées pour ${b} (${franceOf(sd.replace(/\u00a0/g, ' ')).toLowerCase()}).`],
    [/^Undone\. Alerts stay on for (.+?)\.$/, 'Annulé. Les alertes restent activées pour $1.'],
    // the page's sentences with the city's name in them (scripts/cities/city-page.mjs)
    [/\b(?:Sweep alerts|Alerts) and calendar reminders run on (.+?) time: (an overnight sweep|a night your side closes) gets one alert around 9 PM the evening before\./,
      (_, c, w) => `Les alertes et les rappels du calendrier suivent l’heure de ${c} : ${w === 'an overnight sweep' ? 'un nettoyage de nuit' : 'une nuit où votre côté est fermé'} donne une seule alerte, vers 21 h la veille.`],
    [/^You're on (.+?)'s map([.,])/, 'Vous êtes sur la carte de $1$2'],
    [/^Free & open source\. Built on (.+?) open data\. The posted sign is always the final word\.$/,
      'Gratuit et ouvert. Fait avec les données ouvertes de $1. Le panneau sur place a toujours le dernier mot.'],
    [/^(.+?)'s open data$/, 'les données ouvertes de $1'], [/^(.+?) open data$/, 'Données ouvertes de $1'],
    [/^(.+?)'s rules & data sources$/, 'Les règles de $1 et ses données'],
    [/^Street cleaning by (.+) neighborhood$/, 'Le nettoyage à $1, par quartier'], [/^Parking rules by (.+) neighborhood$/, 'Le stationnement à $1, par quartier'],
    [/^(.+) neighborhoods$/, 'Les quartiers de $1'], [/^(.+), street by street →$/, '$1, rue par rue →'],
    [/^(.+?) street (?:cleaning|sweeping) map: sweeping schedules by block \(a CURB preview\)$/, 'Carte du nettoyage des rues de $1 : les horaires par tronçon (un aperçu de CURB)'],
    [/^(.+?) street (?:cleaning|sweeping) map: the next sweep on every block, with alerts$/, 'Carte du nettoyage des rues de $1 : le prochain nettoyage de chaque tronçon, avec alertes'],
    [/^(.+?) parking rules map: (.+) on every block, with alerts$/, 'Carte du stationnement à $1 : $2 sur chaque tronçon, avec alertes'],
    [/^(.+?) parking rules map: (.+) by block \(a CURB preview\)$/, 'Carte du stationnement à $1 : $2 par tronçon (un aperçu de CURB)'],
    [/^(.+) parking map$/, 'Carte du stationnement à $1'],
    // a tap or the locate button outside the city; the search
    [/^No street-sweeping schedule here\. This (preview|map) covers (.+)\.$/, (_, w, c) => `Pas de données de stationnement ici. ${w === 'map' ? 'Cette carte' : 'Cet aperçu'} couvre ${c}.`],
    [/^No (.+?) rule here\. This (preview|map) covers (.+)\.$/, (_, x, w, c) => `Pas de règle ici. ${w === 'map' ? 'Cette carte' : 'Cet aperçu'} couvre ${c}.`],
    [/^You're outside (.+?), and this (preview|map) only covers (.+?)\.(?: Search a street or tap a curb\.)?$/,
      (_, a, w, c) => `Vous êtes hors de ${a}, et ${w === 'map' ? 'cette carte' : 'cet aperçu'} ne couvre que ${c}. Cherchez une rue ou touchez-en une sur la carte.`],
    [/^How parking works in (.+)$/, 'Le stationnement à $1'],
    [/^No matching (.+?) street\. Try an address like “(.+)”\.$/, 'Aucune rue de $1 ne correspond. Essayez une adresse comme « $2 ».'],
    [/^No street matched "(.+)"\.$/, 'Aucune rue ne correspond à « $1 ».'],
  ];
  // the shared rules France words otherwise (their keys)
  const KEYED_FR = {
    // money with no-break spaces: "2,50 €/h", "1 100 €"
    money: (_, sign, n, d, per, slash) => { const unit = per || slash;
      return n.replace(/,/g, NNBSP) + (d ? ',' + d : '') + NBSP + sign + (!unit ? '' : unit === 'day' ? '/jour' : '/h'); },
    banWin: 'Stationnement interdit $1', banWhen: (_, h, w) => ` · stationnement interdit ${h}, ${WHEN[w]}`, theCity: 'La Ville : « $1 »',
    midnightTo: (_, h, m, ap) => dash('0' + NBSP + 'h', clockFR(h, m, ap, true)),
    badge1: (_, a, b, c, d, ap) => dash(clockFR(a, b, ap), clockFR(c, d, ap, true)).toUpperCase(),
    badge2: (_, a, b, ap, c, d, ap2) => dash(clockFR(a, b, ap), clockFR(c, d, ap2, true)).toUpperCase(),
    win1: (_, a, b, ap, c, d, ap2) => dash(clockFR(a, b, ap), clockFR(c, d, ap2, true)),
    win2: (_, a, b, c, d, ap) => dash(clockFR(a, b, ap), clockFR(c, d, ap, true)),
    cross: '· entre $1 et $2', switchSide: (_, s) => 'Passer au côté ' + (PARITY_FR[s] || SIDE[s] || s.toLowerCase()),
    nextSweep: 'Prochaine restriction : ', tapCurb: ' · Touchez une rue pour voir ses règles', toastNext: ', prochaine restriction ',
  };
  // after the shared rules: an hour still in words ("Ends midnight", the timer's clock)
  const RULES_FR_LAST = [[/\bmidnight\b/g, 'minuit'], [/\bnoon\b/g, '12' + NBSP + 'h']];
  // last, on every text: a no-break space before ":" and a narrow one before ";", "!" and "?", inside « », before "€" and in an
  // hour ("9 h", "12 h 30"); a window's dash held to its hours
  const TYPESET_FR = [
    [/(\S) :(?=\s|$)/g, `$1${NBSP}:`], [/(\S) ?([?!;])(?=\s|$|[»)])/g, `$1${NNBSP}$2`], [/« ?/g, `«${NBSP}`], [/ ?»/g, `${NBSP}»`],
    [/(\d) €/g, `$1${NBSP}€`], [/(\d) ([hH])\b/g, `$1${NBSP}$2`], [/\b([hH]) (\d{2})\b/g, `$1${NBSP}$2`],
    [/(\d(?: [hH](?: \d{2})?)?) ?– ?(\d)/g, `$1${WJ}–${WJ}$2`],
  ];
  // ---- Switzerland's French (city.json languages 'fr-CH': Geneva): France's words, then these. A Blue Zone side (rule flag 512,
  // city-page.mjs's KIND.disc) in the words of the Canton and the Fondation des Parkings; the paid card in francs and minutes as the
  // signs give them ("90 minutes"); the clock without spaces and no space before : ; ! ? ----
  const EXACT_CH = {
    'Blue Zone': 'Zone bleue', 'BLUE ZONE': 'ZONE BLEUE', 'Blue Zone, with a parking disc': 'Zone bleue, avec le disque', 'Parking disc': 'Disque de stationnement',
  };
  const RULES_CH = [
    // the paid card (index.html paidCard): "CHF 1.50 to CHF 2.80 an hour", "CHF 2.80 an hour · 1½ hours max", the disc's "1 hour max"
    [/^CHF (\d+\.\d{2}) to CHF (\d+\.\d{2}) an hour\b/, `De CHF${NBSP}$1 à CHF${NBSP}$2 l’heure`], [/^CHF (\d+\.\d{2}) an hour\b/, `CHF${NBSP}$1 l’heure`],
    [/(^|· )(\d+)½ hours max$/, (_, at, n) => `${at}${+n * 60 + 30}${NBSP}minutes maximum`],
    [/(^|· )(\d+) hours? max$/, (_, at, n) => `${at}${n}${NBSP}${n === '1' ? 'heure' : 'heures'} maximum`], [/(^|· )(\d+) min max$/, `$1$2${NBSP}minutes maximum`],
  ];
  // last, after France's: an hour as the Canton writes it ("8h", "11h30", "8h–19h"), no space before : ; ! ?, francs held to their
  // amount ("CHF 40")
  const TYPESET_CH = [
    [/(\d)[ \u00a0\u202f]([hH])\b/g, '$1$2'], [/(\d[hH])[ \u00a0\u202f](\d{2})\b/g, '$1$2'], [/[ \u00a0\u202f]+([:;!?])(?=\s|$|[»)])/g, '$1'],
    [/\bCHF (\d)/g, `CHF${NBSP}$1`],
  ];
  let france = false, swiss = false;
  const setDialect = (d) => { france = d === 'fr-FR' || d === 'fr-CH'; swiss = d === 'fr-CH'; };
  function franceOf(core, next, winter, fact, value) {
    let s;
    const key = core.replace(/\u00a0/g, ' ');   // the page keeps a last word on its line with a no-break space ("where you park&nbsp;next.")
    if (core === 'In' && MONTH_ANY.test(String(next || '').trim())) s = 'En';
    else if (swiss && has(EXACT_CH, key)) s = EXACT_CH[key];
    else if (fact && has(FACT, core)) s = FACT[core];
    else if (value && has(FACT_VALUE, core)) s = FACT_VALUE[core];
    else if (winter && has(WINTER, core)) s = WINTER[core];
    else if (has(EXACT_FR, key)) s = EXACT_FR[key];
    else if (has(EXACT, key)) s = EXACT[key];
    else {
      s = core;
      for (const [en, f] of [...PHRASES, ...PHRASES_FR]) if (s.includes(en)) s = s.split(en).join(f);
      if (swiss) for (const [re, rep] of RULES_CH) s = s.replace(re, rep);
      for (const [re, rep] of RULES_FR) s = s.replace(re, rep);
      for (const [re, rep, k] of RULES) s = s.replace(re, k && has(KEYED_FR, k) ? KEYED_FR[k] : rep);
      for (const [re, rep] of RULES_FR_LAST) s = s.replace(re, rep);
    }
    for (const [re, rep] of TYPESET_FR) s = s.replace(re, rep);
    if (swiss) for (const [re, rep] of TYPESET_CH) s = s.replace(re, rep);
    return s;
  }
  // What leaves the page (the share sheet, a calendar event): in France's French while the page shows it, else as written
  let shown = '';
  const text = (t) => (france && shown === 'fr' && t ? franceOf(String(t)) : t);

  // `next`: the text beside it, for a word that reads by what follows: the card's fact "In" over a month is "En" ("En avril")
  // `winter`: the text is in the winter plate or cards (WINTER first); `fact`: it is a fact's label (FACT first); `value`: a
  // fact's value (FACT_VALUE first)
  function fr(text, next, winter, fact, value) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    if (france) return lead + franceOf(core, next, winter, fact, value) + tail;
    if (core === 'In' && MONTH_ANY.test(String(next || '').trim())) return lead + 'En' + tail;
    if (fact && Object.prototype.hasOwnProperty.call(FACT, core)) return lead + FACT[core] + tail;
    if (value && Object.prototype.hasOwnProperty.call(FACT_VALUE, core)) return lead + FACT_VALUE[core] + tail;
    if (winter && Object.prototype.hasOwnProperty.call(WINTER, core)) return lead + WINTER[core] + tail;
    const key = core.replace(/\u00a0/g, ' ');   // (a last word held on its line with a no-break space)
    if (Object.prototype.hasOwnProperty.call(EXACT, key)) return lead + EXACT[key] + tail;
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
    const t = fr(n.data, fl ? fl.textContent : '', !!n.parentElement.closest(WINTER_EL), n.parentElement.classList.contains('fl'), n.parentElement.classList.contains('fv'));
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      if (v && france && has(ATTR_FR, v.trim())) el.setAttribute(a, ATTR_FR[v.trim()]);
      else if (v && Object.prototype.hasOwnProperty.call(ATTR, v.trim())) el.setAttribute(a, ATTR[v.trim()]);
      // labels built with a value ("Switch to the East side") go through the rules; any other label is left as it is
      // (in France the map's label too: "Strasbourg parking map")
      else if (v && (france ? /\b(side|block|curb|parked|car|map|Pickup|Van|Taxi|Convertible|wagon)\b/ : /\b(side|block|curb|parked|car|Pickup|Van|Taxi|Convertible|wagon)\b/).test(v)) { const t = fr(v); if (t !== v) el.setAttribute(a, t); }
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
    if (fixed()) return 'fr';
    let v = ''; try { v = localStorage.getItem('curbLang') || ''; } catch (_) {}
    if (v === 'fr' || v === 'en') return v;
    // French by default, as the Spanish pages are Spanish (owner pick 2026-12-13): English only for a browser whose first
    // language is English. Never the IP: it says where someone is, not what they read.
    return /^en\b/i.test(navigator.language || '') ? 'en' : 'fr';
  }
  function setLang(v) {
    try { localStorage.setItem('curbLang', v); } catch (_) {}
    if (fixed()) { const a = document.querySelector('link[rel="alternate"][hreflang="en"]'); location.href = a ? new URL(a.href).pathname : '/'; return; }   // its path: the page's own origin, never curb.guide from a preview
    location.reload();
  }

  // `dialect`: 'fr-FR' for a city in France (city.json languages), else Québec's French
  function startI18n(words, dialect) {
    setDialect(dialect);
    for (const [en, f] of words || []) if (en && f) PHRASES.push([en, f]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);
    const lang = langOf();
    shown = lang;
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

  Object.assign(root, { CURB_FR: { fr, startI18n, setDialect, text } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
