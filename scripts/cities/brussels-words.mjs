// Brussels's words in French and in Belgium's Dutch (data/brussels/city.json words_fr and words_nl, written by
// scripts/cities/brussels.mjs): the city's own sentences, and the phrases its page needs beyond the shared layers.
//
// French: the page reads France's French (lib/i18n-fr.js 'fr-FR', city.json languages 'fr-BE'), with Brussels's words where its
// signs and parking.brussels's pages say it otherwise: "réservé aux riverains", "carte de riverain", "redevance forfaitaire", the
// zones by their colour, "commune". Dutch: Gent's Belgian Dutch (lib/i18n-nl.js `be`), with parking.brussels's Dutch words
// ("bewonerskaart", "forfaitaire retributie"). Each `phrases` pair is [english, words]: a sentence inside the page's text, swapped
// before the layer's own rules; a pair with the same English as one city-page.mjs writes wins over it (it comes first).
//
// What should move to the shared layers: see docs/multi-city/brussels.md ("What should move to the shared French layer").

// the city's name in each language, in the page's sentences that carry it (the layers' rules then word the rest)
const NAME = { en: 'Brussels', fr: 'Bruxelles', nl: 'Brussel' };
// a blue zone side (rule flag 512: scripts/cities/city-page.mjs's time limited kind, named by city.json limit.name "Blue zone"): its
// kind's words, its head while the disc holds ("Free for 2 hours" over "Until 11:40AM", or the next day's start when the stay
// outlasts the zone's hours: "Until Wed 9AM", whose "Until" these pairs word before the layer's rules word the day and hour), the
// card's "Parking disc · 2 hours max" and the parking timer's suggested stay ("2 hr limit")
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const blueZone = ({ zone, ZONE, disc, free, limit, until }) => [
  ['Blue zone, with a parking disc', `${zone}, ${disc.with}`], ['Blue zone', zone], ['BLUE ZONE', ZONE],
  ...[2, 3].flatMap((h) => [[`Free for ${h} hours`, free(h)], [`${h} hr limit`, limit(h)]]),
  ['Parking disc', disc.name], ...DAYS.map((d) => [`Until ${d} `, `${until} ${d} `]),
];
const nameSwaps = (to) => [
  [`You're on ${NAME.en}'s map,`, `You're on ${to}'s map,`],
  [`outside ${NAME.en},`, `outside ${to},`], [`only covers ${NAME.en}.`, `only covers ${to}.`],
  [`No matching ${NAME.en} street`, `No matching ${to} street`],
  [`${NAME.en} parking rules map`, `${to} parking rules map`], [`${NAME.en} parking map`, `${to} parking map`],
];

export const WORDS_FR = {
  name: NAME.fr,
  rule: 'À Bruxelles, le stationnement est payant par zone, du lundi au samedi à partir de 9 h, jusqu’à 18 h à 21 h selon la commune : 2 heures maximum en zone rouge et orange, 4 h 30 en zone grise, sans limite en zone verte. La carte de riverain permet de se garer gratuitement en zone grise et verte. Les zones bleues sont gratuites 2 heures avec le disque de stationnement, aux heures de leur commune.',
  afterpass: 'Les emplacements réservés (livraisons, personnes handicapées, taxis, voitures partagées, recharge) leur sont réservés à toute heure : la redevance forfaitaire d’une zone de livraison est de 100 €. Les emplacements riverains demandent une carte de riverain : sans elle, 25 à 50 € par demi-journée.',
  dataNotes: 'Les emplacements viennent du relevé de parking.brussels, qui compte chaque place en voirie ; chacun a été placé du côté de la rue OpenStreetMap où se trouve son tronçon, et chaque côté montre la règle de la plupart de ses places, heure par heure. Les zones bleues sont dessinées avec leurs heures et leur durée maximale ; pas les jours d’événement autour des stades. Une rue que la carte laisse vide manque dans les données ; elle n’est pas gratuite pour autant.',
  alerts: 'Les alertes et les rappels du calendrier suivent l’heure de Bruxelles. Les côtés payants, gratuits et en zone bleue n’en ont pas ; le minuteur de stationnement peut vous prévenir avant la fin de votre temps.',
  holidays: 'Les zones payantes sont gratuites le dimanche et les dix jours fériés légaux de Belgique, sauf celles payantes tous les jours de la semaine, qui le restent les jours fériés. Les zones bleues n’ont pas de limite non plus ces jours-là. Les couleurs de CURB en tiennent déjà compte.',
  paidNote: 'Payez à l’horodateur ou avec une app, avec votre plaque · les 15 premières minutes sont gratuites avec un ticket dans la plupart des zones (20 à Bruxelles-Ville) · en zone grise et verte, la carte de riverain permet de se garer gratuitement',
  paidAfterpass: 'Sans paiement : une redevance forfaitaire de 37 à 47 €.',
  discAfterpass: 'Aux heures de la zone bleue, placez la flèche du disque de stationnement sur le trait qui suit votre heure d’arrivée (arrivé à 11 h 10, réglez-le sur 11 h 30) ; vous pouvez alors rester 2 heures, sans toucher au disque. La carte de riverain permet de s’y garer sans limite. Sans disque, ou au-delà : une redevance forfaitaire de 35 à 37 €.',
  credit: 'Données de stationnement : parking.brussels (CC BY 4.0). Rues : © les contributeurs d’OpenStreetMap (ODbL).',
  fineNote: 'Sans paiement, ou au-delà du temps payé : une redevance forfaitaire de 37 € en zone verte ou bleue et de 47 € en zone grise par période de 4 h 30, de 42 € en zone rouge ou orange par période de 2 heures ; un emplacement riverain sans carte de riverain : 25 à 50 €',
  tagline: 'les zones payantes, les zones bleues, les emplacements riverains et réservés de chaque rue',
  source: 'les données ouvertes de la Région bruxelloise',   // words.source, for the copy's description (city-page.mjs headPairs)
  zones: { 'Red zone': 'Zone rouge', 'Orange zone': 'Zone orange', 'Grey zone (free with a residents\' card)': 'Zone grise (gratuit avec une carte de riverain)',
    'Green zone (free with a residents\' card)': 'Zone verte (gratuit avec une carte de riverain)', 'Blue zone (no limit with a residents\' card)': 'Zone bleue (sans limite avec une carte de riverain)' },
  phrases: [
    // the sentences city-page.mjs writes with the city's name, the same English (they win: they come first)
    [`You're on ${NAME.en}'s map.`, `Vous êtes sur la carte de ${NAME.fr}.`], [`${NAME.en} neighborhoods`, `Les communes de ${NAME.fr}`],
    ...nameSwaps(NAME.fr),
    // the menu's link to the data (city.json words.source, its first letter capitalized)
    ['The Brussels Region\'s open data', 'Les données ouvertes de la Région bruxelloise'],
    // the city's communes (city.json words.hood), the menu's and the welcome card's
    [`${NAME.en} communes`, `Les communes de ${NAME.fr}`], [`Parking rules by ${NAME.en} commune`, `Le stationnement à ${NAME.fr}, par commune`],
    // a side for residents at every hour (rule flag 256: a « zone réservée riverains »), as its sign says it
    ['Permit holders only, any time', 'Réservé aux riverains, en permanence'], ['Permit holders only', 'Réservé aux riverains'],
    ['permit holders only', 'réservé aux riverains'], ['PERMIT HOLDERS', 'RIVERAINS'], ['Permit only', 'Riverains'],
    // the grey zone's longest stay (city-page.mjs: "4½ hours max")
    [' · 4½ hours max', ' · 4 h 30 maximum'],
    ...blueZone({ zone: 'Zone bleue', ZONE: 'ZONE BLEUE', disc: { name: 'Disque de stationnement', with: 'avec disque de stationnement' },
      free: (h) => `Gratuit pendant ${h} heures`, limit: (h) => `limite de ${h} h`, until: 'Jusqu’à' }),
    // the credit on the welcome card, without its period
    ['Parking data: parking.brussels (CC BY 4.0). Streets: © OpenStreetMap contributors (ODbL)', 'Données de stationnement : parking.brussels (CC BY 4.0). Rues : © les contributeurs d’OpenStreetMap (ODbL)'],
    // Belgium's ten legal holidays (city.json, in English)
    ['New Year\'s Day', 'Jour de l’An'], ['Easter Monday', 'Lundi de Pâques'], ['Labour Day', 'Fête du Travail'], ['Ascension Day', 'Ascension'],
    ['Whit Monday', 'Lundi de Pentecôte'], ['Belgian National Day', 'Fête nationale'], ['Assumption Day', 'Assomption'], ['All Saints\' Day', 'Toussaint'],
    ['Armistice Day', 'Armistice'], ['Christmas Day', 'Noël'],
  ],
};

export const WORDS_NL = {
  name: NAME.nl,
  rule: 'In Brussel betaal je per zone, van maandag tot en met zaterdag vanaf 9 uur tot 18 à 21 uur, volgens de gemeente: maximaal 2 uur in de rode en oranje zone, 4,5 uur in de grijze zone, zonder limiet in de groene zone. Met een bewonerskaart parkeer je gratis in de grijze en groene zone. In een blauwe zone parkeer je 2 uur gratis met een parkeerschijf, op de uren van de gemeente.',
  afterpass: 'Voorbehouden plaatsen (laden en lossen, personen met een handicap, taxi’s, deelwagens, laadpalen) zijn altijd alleen voor hen: in een leveringszone is de forfaitaire retributie € 100. Voor bewonersplaatsen heb je een bewonerskaart nodig: zonder kaart € 25 tot € 50 per halve dag.',
  dataNotes: 'De plaatsen komen uit de telling van parking.brussels, die elke parkeerplaats op straat telt; elke plaats staat op de kant van de OpenStreetMap-straat waar haar straatkant ligt, en een kant toont de regel van de meeste plaatsen, uur na uur. Blauwe zones staan erop met hun uren en hun maximale parkeerduur; de evenementdagen rond de stadions niet. Een straat die de kaart leeg laat, ontbreekt in de data en is niet gratis.',
  alerts: 'Meldingen en agendaherinneringen volgen de Brusselse tijd. Betalende, gratis en blauwe-zonekanten krijgen er geen; de parkeertimer kan je verwittigen voor je tijd om is.',
  holidays: 'De betalende zones zijn gratis op zondag en op de tien wettelijke feestdagen van België, behalve de zones die elke dag van de week betalend zijn: daar betaal je ook op feestdagen. Blauwe zones hebben dan evenmin een limiet. De kleuren van CURB houden er al rekening mee.',
  paidNote: 'Betaal aan de parkeerautomaat of met een app, met je nummerplaat · de eerste 15 minuten zijn in de meeste zones gratis met een ticket (20 in Brussel-Stad) · in de grijze en groene zone parkeer je gratis met een bewonerskaart',
  paidAfterpass: 'Niet betaald: een forfaitaire retributie van € 37 tot € 47.',
  discAfterpass: 'Op de uren van de blauwe zone zet je de wijzer van de parkeerschijf op het streepje na je aankomstuur (aangekomen om 11:10, zet hem op 11:30); dan mag je 2 uur blijven, zonder de schijf te verzetten. Met een bewonerskaart parkeer je er zonder limiet. Geen schijf, of langer: een forfaitaire retributie van € 35 tot € 37.',
  credit: 'Parkeerdata: parking.brussels (CC BY 4.0). Straten: © OpenStreetMap-bijdragers (ODbL).',
  fineNote: 'Niet betaald, of langer dan betaald: een forfaitaire retributie van € 37 in de groene of blauwe zone en € 47 in de grijze zone per periode van 4 uur 30, € 42 in de rode of oranje zone per periode van 2 uur; een bewonersplaats zonder bewonerskaart: € 25 tot € 50',
  tagline: 'de betalende zones, blauwe zones, bewonersplaatsen en voorbehouden plaatsen van elke straat',
  source: 'de open data van het Brussels Gewest',
  zones: { 'Red zone': 'Rode zone', 'Orange zone': 'Oranje zone', 'Grey zone (free with a residents\' card)': 'Grijze zone (gratis met een bewonerskaart)',
    'Green zone (free with a residents\' card)': 'Groene zone (gratis met een bewonerskaart)', 'Blue zone (no limit with a residents\' card)': 'Blauwe zone (zonder limiet met een bewonerskaart)' },
  phrases: [
    [`You're on ${NAME.en}'s map.`, `Je bent op de kaart van ${NAME.nl}.`], [`You're on ${NAME.en}'s map,`, `Je bent op de kaart van ${NAME.nl},`],
    ...nameSwaps(NAME.nl),
    [`No matching ${NAME.en} street. Try an address like`, `Geen straat in ${NAME.nl} gevonden. Probeer een adres zoals`],
    ['The Brussels Region\'s open data', 'Open data van het Brussels Hoofdstedelijk Gewest'], ['Communes', 'Gemeenten'], [`${NAME.en} communes`, `De gemeenten van ${NAME.nl}`], [`Parking rules by ${NAME.en} commune`, `Parkeerregels per gemeente in ${NAME.nl}`],
    [' · 4½ hours max', ' · max. 4,5 uur'],
    ...blueZone({ zone: 'Blauwe zone', ZONE: 'BLAUWE ZONE', disc: { name: 'Parkeerschijf', with: 'met parkeerschijf' },
      free: (h) => `${h} uur gratis`, limit: (h) => `limiet van ${h} uur`, until: 'Tot' }),
    ['Parking data: parking.brussels (CC BY 4.0). Streets: © OpenStreetMap contributors (ODbL)', 'Parkeerdata: parking.brussels (CC BY 4.0). Straten: © OpenStreetMap-bijdragers (ODbL)'],
  ],
};
