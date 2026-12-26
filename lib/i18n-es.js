/* CURB · Spanish on a city page that offers it (Buenos Aires: city.json `languages`, scripts/cities/city-page.mjs).
   The Spanish twin of lib/i18n-fr.js, same API and behavior: the page is built in English from index.html; this layer
   translates what it shows, text and labels, once the page has drawn and then as it changes (a MutationObserver). Fixed
   strings come from EXACT, sentences inside longer text from PHRASES (the city's own words are added by the page), and the
   phrases the page builds (times, dates, countdowns, sides, weeks, the city's name in the page's sentences) from RULES.
   Buenos Aires Spanish: voseo ("Tocá", "Podés"), "auto", "estacionar"; hours on the 24 hour clock as the City's signs
   write them ("21 h", "de 7 a 21 h"); dates day first ("mar. 15 dic."). The map's tiles and curb lines are left alone.
   Switching language reloads the page (the ⓘ menu's language item); the choice is kept in localStorage `curbLang`, else
   the page is in Spanish unless the browser's first language is English.
   Left out of the French: its winter plate and cards (WINTER, the zones and the City's night calls, lib/winter-ui.js,
   Québec only) and its fact label FACT ("Interdit"): the Spanish fact label is the whole "Prohibido estacionar", and
   "In" is "En" before a month or a countdown alike. Montréal's own strings are rules here, with any city's name.
   Spain's Spanish is a dialect over the same tables (a city whose city.json `languages` lists 'es-ES': Barcelona;
   startI18n(words, 'es-ES')): tú (vosotros in the plural), "coche", "aparcar", "aparcamiento", "acera", "tramo",
   "festivo", "el Ayuntamiento", "por la noche"; the same 24 hour clock and day-first dates. EXACT_ES, ATTR_ES, PHRASES_ES
   and RULES_ES hold only what differs from Buenos Aires's words (a rule that differs carries a key, its third element). */
(function (root) {
  'use strict';
  const DOW = { Sun: 'dom.', Mon: 'lun.', Tue: 'mar.', Wed: 'mié.', Thu: 'jue.', Fri: 'vie.', Sat: 'sáb.' };
  const DOW_UP = { SUN: 'DOM', MON: 'LUN', TUE: 'MAR', WED: 'MIÉ', THU: 'JUE', FRI: 'VIE', SAT: 'SÁB' };
  // "on Mondays": "los lunes", "los sábados"
  const DAY_PL = { Sunday: 'los domingos', Monday: 'los lunes', Tuesday: 'los martes', Wednesday: 'los miércoles', Thursday: 'los jueves',
    Friday: 'los viernes', Saturday: 'los sábados' };
  const MON = { Jan: 'ene.', Feb: 'feb.', Mar: 'mar.', Apr: 'abr.', May: 'may.', Jun: 'jun.', Jul: 'jul.', Aug: 'ago.', Sep: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'dic.' };
  const MONTH = { January: 'enero', February: 'febrero', March: 'marzo', April: 'abril', May: 'mayo', June: 'junio', July: 'julio',
    August: 'agosto', September: 'septiembre', October: 'octubre', November: 'noviembre', December: 'diciembre' };
  const SIDE = { Northeast: 'noreste', Northwest: 'noroeste', Southeast: 'sudeste', Southwest: 'sudoeste', North: 'norte', South: 'sur', East: 'este', West: 'oeste' };
  // Buenos Aires names a side by its house numbers, or left and right on a block with none (scripts/cities/buenos-aires.mjs)
  const MANO = { Odd: 'impar', Even: 'par', Left: 'izquierda', Right: 'derecha' };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // "y" turns "e" before an "i" sound: "Corrientes e Independencia", "Uriburu e Hipólito Yrigoyen" (not "y Hielo")
  const y = (w) => (/^h?i(?![aeiouáéíóú])/i.test(w) ? 'e' : 'y');
  // 8AM → 8, 9PM → 21, 12:30PM → 12:30, 12AM → 0
  const hr = (h, m, ap) => String((+h % 12) + (/p/i.test(ap) ? 12 : 0)) + (m ? ':' + m : '');
  const end = (h, m, ap) => { const e = hr(h, m, ap); return e === '0' ? '24' : e; };   // a window ending at midnight ends at 24
  // a window: "9AM to 11AM" → "de 9 a 11 h"; a sign badge, uppercase and without "de": "9 A 11 H"
  const win = (a, b, ap, c, d, ap2) => 'de ' + hr(a, b, ap) + ' a ' + end(c, d, ap2) + ' h';
  const WIN = (a, b, ap, c, d, ap2) => hr(a, b, ap) + ' A ' + end(c, d, ap2) + ' H';
  // one English hour to the 24 hour clock: "9PM", "7 AM", "midnight", "noon" (the rest of the text is left to the rules)
  const en24 = (t) => (t === 'midnight' ? '0 h' : t === 'noon' ? '12 h'
    : t.replace(/\b(\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/, (_, h, m, ap) => hr(h, m, ap) + ' h'));
  const las = (s) => (/^1(?!\d)/.test(s) ? 'la ' : 'las ') + s;   // "la 1 h", "las 21 h"
  const hasta = (t) => { const s = en24(t); return 'hasta ' + las(s === '0 h' ? '24 h' : s); };   // "until midnight": "hasta las 24 h"

  const EXACT = {
    // menu
    'Sweep alerts': 'Alertas', 'None on yet': 'Ninguna activa todavía', 'How CURB works': 'Cómo funciona CURB',
    'Curb colors, sweeping & alerts': 'Colores, reglas y alertas', 'Neighborhoods': 'Barrios',
    'About CURB': 'Sobre CURB', 'What it does & data sources': 'Qué hace y de dónde salen los datos', 'Share': 'Compartir',
    'Support CURB': 'Apoyar a CURB', 'Keep it free & ad-free': 'Para que siga gratis y sin publicidad', 'Cities': 'Ciudades',
    'CURB in more cities, or ask for yours': 'CURB en más ciudades, o pedí la tuya',
    'Other cities': 'Otras ciudades', 'Rules & holidays': 'Reglas y feriados', 'Street sweeping maps for': 'Mapas de barrido de calles en',
    'Feedback': 'Comentarios', 'Rate': 'Calificar', 'Open source': 'Código abierto', 'Privacy': 'Privacidad',
    'Get the iOS app': 'Descargá la app para iOS', 'CURB on the App Store': 'CURB en el App Store',
    'Android beta': 'Android beta', 'Join on Google Play': 'Sumate en Google Play', 'Android beta: join on Google Play': 'Android beta: sumate en Google Play',
    // top bar, chips, legend, layers
    'All': 'Todos', 'Layers': 'Capas', 'Map details': 'Detalles del mapa', 'Permit zones': 'Zonas de permiso', 'Loading zones': 'Zonas de carga y descarga',
    'Meters': 'Parquímetros', 'Beta': 'Beta', 'Truck routes': 'Recorridos de las barredoras', 'Permit areas': 'Áreas de permiso', 'Truck route': 'Recorrido de la barredora',
    'Clear': 'Libre', 'Soon': 'Pronto', 'Now': 'Ahora', 'Fine': 'Multa', 'Soon · within 24h': 'Pronto · menos de 24 h', 'Now · under 3h': 'Ahora · menos de 3 h',
    '· within 24h': '· menos de 24 h', '· under 3h': '· menos de 3 h',   // the legend's own words beside "Soon" and "Now"
    'Find your spot': 'Encontrá tu lugar', 'Tap locate, search a street, or tap the map where you parked.': 'Usá tu ubicación, buscá una calle o tocá el mapa donde estacionaste.',
    'New here? What CURB does →': '¿Primera vez? Qué hace CURB →',
    // welcome card
    'A preview': 'Una vista previa', 'a preview': 'una vista previa', ', built on the City\'s open data.': ', hecha con los datos abiertos de la Ciudad.',
    'clear': 'libre', 'sweeps soon': 'prohibido pronto', 'no parking soon': 'prohibido pronto',
    'move it now': 'mové el auto ya', 'Show me the map': 'Mostrame el mapa', 'How it works →': 'Cómo funciona →',
    'CURB also maps other cities.': 'CURB también tiene mapas de otras ciudades.', 'See them all →': 'Ver todas →',
    'Street cleaning by neighborhood': 'Por barrio', 'Free, no account. Built on': 'Gratis, sin cuenta. Hecho con', 'Free, no account.': 'Gratis, sin cuenta.',
    '. The posted sign always wins.': '. El cartel en la calle siempre manda.',
    'CURB didn\'t load': 'CURB no cargó', 'Part of the map didn\'t download. Check your connection and try again.': 'Una parte del mapa no se descargó. Revisá tu conexión y probá de nuevo.',
    'Try again': 'Reintentar',
    // iPhone: Home Screen
    'Get sweep alerts': 'Recibí alertas', 'Get the free iPhone app': 'Descargá la app gratis para iPhone',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Agregá este mapa a tu pantalla de inicio para recibir alertas en el iPhone:',
    'Tap the': 'Tocá', 'button': '', 'in Safari\'s toolbar': 'en la barra de Safari', 'Choose': 'Elegí', 'Add to Home Screen': 'Agregar a inicio',
    'Open CURB from its new icon, then tap': 'Abrí CURB desde el ícono nuevo y tocá', '🔔 Sweep alerts': '🔔 Alertas',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': '¿Ya está en tu pantalla de inicio? Abrila desde el ícono (no desde Safari) y probá de nuevo.',
    'On this device': 'En este dispositivo',
    // sheet
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'Esto es lo que rige en esta cuadra. 🔔 Las alertas te avisan unos 30 min antes.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'Esto es lo que rige en esta cuadra. 🔔 Las alertas te avisan unos 30 min antes de que empiece la prohibición.',
    'Park until': 'Estacioná hasta', 'Metered': 'Con parquímetro', 'Calendar': 'Calendario', 'Google Calendar': 'Google Calendar', 'Turn off alerts': 'Desactivar alertas',
    'Keep them on': 'Dejarlas activadas', 'Alert style': 'Estilo de alertas', 'Customize ▸': 'Personalizar ▸', 'Intensity': 'Intensidad', 'Light': 'Suave',
    'Normal': 'Normal', 'Intense': 'Intensa', 'Voice': 'Tono', 'Cheeky': 'Pícaro', 'Drill': 'Sargento', 'Deadpan': 'Seco', 'Send me a test': 'Mandame una prueba',
    'The': 'El', 'posted sign': 'cartel en la calle', 'wins. Temporary signs & holidays override.': 'manda. Los carteles temporales y los feriados tienen prioridad.',
    'Data notes ▸': 'Notas sobre los datos ▸', 'Doesn\'t match the posted sign?': '¿No coincide con el cartel?', 'Report a fix →': 'Reportá un error →',
    'Other side': 'Otra mano', 'STREET CLEANING': 'BARRIDO', 'see posted sign': 'mirá el cartel',
    'Odd side': 'Mano impar', 'Even side': 'Mano par', 'Left side': 'Mano izquierda', 'Right side': 'Mano derecha',
    'Sweep alerts are on': 'Alertas activadas', '✓ Alerts on': '✓ Alertas activadas',
    // a side being swept: the verdict ("Prohibido estacionar" over "Barrido en curso") and the car pill; the hover card's last line
    'Restricted': 'Prohibido estacionar', 'Sweeping now': 'Barrido en curso', 'Click for details & alerts': 'Hacé clic para ver los detalles y las alertas',
    // the card's facts (label over value), its schedule heading and its share button; the bottom bar's day button
    'Sweeps': 'Barrido', 'In': 'En', 'When': 'Cuándo', 'Ends in': 'Termina en', 'Other sides': 'Otras manos', 'Schedule': 'Horario',
    // off season (a sweep past its season's break): "No sweeping until" over "April"
    'No sweeping until': 'Sin barrido hasta',
    'Share this block': 'Compartir esta cuadra', 'Any day': 'Todos los días',
    // alerts panel
    'Your curbs': 'Tus cuadras', 'No alerts on yet.': 'Todavía no hay alertas activadas.', 'Tap the curb where you parked, then': 'Tocá la cuadra donde estacionaste y después',
    '. You can have alerts on for up to 5 curbs.': '. Podés tener alertas en hasta 5 cuadras.', 'Night before + 30 min before': 'La noche anterior + 30 min antes',
    'Warm, funny, on your side': 'Cálido, gracioso, de tu lado', 'Not getting alerts? ▸': '¿No te llegan las alertas? ▸',
    'Allow notifications for curb.guide in this browser\'s site settings.': 'Permití las notificaciones de curb.guide en la configuración del sitio de este navegador.',
    'A Focus or Do Not Disturb mode holds alerts back.': 'Un modo Concentración o No molestar frena las alertas.',
    'Send yourself a test above. It should arrive within a few seconds.': 'Mandate una prueba desde arriba. Debería llegar en unos segundos.',
    'Show on map': 'Ver en el mapa', 'Turn off': 'Desactivar', 'Turn off all': 'Desactivar todas', 'No sweep coming up here.': 'No hay restricciones próximas acá.',
    'Loading the schedule…': 'Cargando el horario…',
    // map
    '© OpenStreetMap contributors, © Protomaps': '© colaboradores de OpenStreetMap, © Protomaps',
    // toasts
    'Alert style saved': 'Estilo de alertas guardado', 'Back online. Refreshing.': 'De nuevo en línea. Actualizando.', 'Found you.': 'Te encontramos.',
    'Link copied.': 'Enlace copiado.', 'Link copied. Text it to a friend.': 'Enlace copiado. Mandáselo a alguien.',
    'Link copied. Text it to whoever asked.': 'Enlace copiado. Mandáselo a quien te lo pidió.',
    'Link copied. Send it to whoever needs the car.': 'Enlace copiado. Mandáselo a quien necesite el auto.', 'Share where I parked': 'Compartir dónde estacioné',
    'Your car': 'Tu auto', 'The car': 'El auto', 'now': 'ahora',   // the car pill: "TU AUTO · Movelo antes del mar. 7 h · ahora"
    'Bold red car': 'Auto rojo', 'Pickup': 'Camioneta', 'Van': 'Combi', 'Taxi': 'Taxi', 'Convertible': 'Convertible',
    'Sports car': 'Auto deportivo', 'Surf wagon': 'Rural con tabla de surf',
    'Search failed. Try again.': 'La búsqueda falló. Probá de nuevo.', 'No upcoming sweep on this side to alert on.': 'No hay nada próximo en esta mano para avisarte.',
    'Could not send a test. Try again.': 'No se pudo mandar la prueba. Probá de nuevo.', 'Could not send a test.': 'No se pudo mandar la prueba.',
    'Allow notifications to get move-your-car alerts.': 'Permití las notificaciones para recibir las alertas.', 'Allow notifications to feel a test.': 'Permití las notificaciones para recibir una prueba.',
    'Notifications are blocked. Re-enable them in your browser settings, then retry.': 'Las notificaciones están bloqueadas. Activalas en la configuración del navegador y probá de nuevo.',
    'Notifications are blocked. Re-enable them to test.': 'Las notificaciones están bloqueadas. Activalas para probar.',
    'This browser does not support push alerts. Use Calendar instead.': 'Este navegador no recibe alertas. Usá el calendario.',
    'Test sent. Check your notifications. 🔔': 'Prueba enviada. Mirá tus notificaciones. 🔔', 'Sending a test. Check your lock screen. 🔔': 'Mandando una prueba. Mirá tu pantalla bloqueada. 🔔',
    'Reminder downloaded. Open it to add to your calendar.': 'Recordatorio descargado. Abrilo para sumarlo a tu calendario.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'Los colores que buscás están ocultos. Mostralos de nuevo en la leyenda (abajo a la izquierda).',
    'Couldn\'t load the curbs. Pan and try again.': 'No se pudieron cargar las cuadras. Mové el mapa y probá de nuevo.',
    'CURB isn\'t in your city yet.': 'CURB todavía no está en tu ciudad.', 'Request it, and we\'ll look at building it': 'Pedila y vemos cómo sumarla',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Las alertas están desactivadas en este dispositivo. Tocá Alertas en una cuadra para activarlas de nuevo.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Las alertas están desactivadas en este dispositivo. Tocá Alertas para activarlas de nuevo.',
    // a no parking rule (index.html isBanRow: the sheet's kicker, the facts' label, the hover card's head) and the night ban's
    // generic words (the sheet's verdict and the legend)
    'No parking': 'Prohibido estacionar', 'OK to park': 'Podés estacionar', 'Tonight': 'Esta noche', 'Right now': 'Ahora mismo',
    'No parking tonight': 'Prohibido estacionar esta noche', 'No parking now': 'Prohibido estacionar ahora', 'OK tonight': 'Podés estacionar esta noche',
    'Not in effect tonight': 'No rige esta noche', 'NO PARKING': 'PROHIBIDO',
    // Buenos Aires: a side free all day, never allowed, or no stopping either (index.html KIND), and the avenue rule
    'City holiday': 'Feriado', 'No parking rule off': 'Sin prohibición', 'No street sweeping': 'Sin barrido',
    'I moved my car': 'Ya moví el auto', 'Moved your car?': '¿Moviste el auto?', 'Saving…': 'Guardando…', 'Undoing…': 'Deshaciendo…',
    'Parking spot cleared. CURB will alert you where you park next.': 'Lugar borrado. CURB te va a avisar donde estaciones la próxima vez.',
    'That sweep is over. Alerts stay on for the next one.': 'Esa restricción ya pasó. Las alertas siguen para la próxima.',
    'Alerts aren\'t on for this curb anymore.': 'Las alertas ya no están activas para esta cuadra.',
    'Couldn\'t reach CURB. Try again.': 'No se pudo conectar con CURB. Probá de nuevo.',
    'Turn notifications on for CURB in Settings, then try again.': 'Activá las notificaciones de CURB en Ajustes y probá de nuevo.',
    // the parking timer (lib/curb-timer.js, index.html timerHtml) and its row in the alerts panel
    'Parking timer': 'Temporizador', 'Start one ▸': 'Activar ▸', 'Start a timer': 'Activá un temporizador', 'Timer': 'Temporizador',
    'We\'ll ping you about 10 minutes before it ends': 'Te avisamos unos 10 minutos antes de que termine',
    'We\'ll ping you about 10 minutes before it ends.': 'Te avisamos unos 10 minutos antes de que termine.',
    'Pings you about 10 minutes before it ends': 'Te avisa unos 10 minutos antes de que termine',
    'Paid until': 'Pagado hasta', 'Start': 'Activar', 'Stop': 'Detener', 'Timer stopped.': 'Temporizador detenido.',
    'Couldn\'t save the timer, try again.': 'No se pudo guardar el temporizador, probá de nuevo.', 'Couldn\'t stop the timer, try again.': 'No se pudo detener el temporizador, probá de nuevo.',
    'Pick the time your meter runs out.': 'Elegí la hora en que vence tu ticket.', 'Allow notifications to get the timer\'s ping.': 'Permití las notificaciones para recibir el aviso del temporizador.',
    'Allow notifications for CURB in Settings to get the timer\'s ping.': 'Permití las notificaciones de CURB en Ajustes para recibir el aviso del temporizador.',
    'All alerts off.': 'Todas las alertas desactivadas.', 'All alerts and your timer are off.': 'Las alertas y el temporizador están desactivados.',
    'Paid parking': 'Estacionamiento medido', 'Paid': 'Medido', 'PAID': 'MEDIDO', 'Mon to Sat': 'Lun. a sáb.', 'Mon to Fri': 'Lun. a vie.',
    'Saturday': 'Sábado', 'Sunday': 'Domingo', 'Monday': 'Lunes', 'Tuesday': 'Martes', 'Wednesday': 'Miércoles', 'Thursday': 'Jueves',
    'Friday': 'Viernes', 'Daily': 'Todos los días', 'Free until': 'Libre hasta', '8 TO 20': '8 A 20', '8 AM to 8 PM': '8 a 20 h', '8 AM to 1 PM': '8 a 13 h',
    'Free on Sundays and holidays · pay in the Blinkay app or at a shop': 'Gratis domingos y feriados · pagás con la app Blinkay o en comercios',
    'Free all day': 'Libre todo el día', 'Free parking': 'Estacionamiento libre', 'Parking': 'Estacionamiento', 'Any time': 'Siempre', 'All day': 'Todo el día',
    'No parking, any time': 'Prohibido estacionar, siempre', 'No parking or stopping': 'Prohibido estacionar y detenerse',
    'No parking or stopping, any time': 'Prohibido estacionar y detenerse, siempre', 'No stopping': 'Prohibido detenerse',
    'Never': 'Nunca', 'Free': 'Libre', 'FREE': 'LIBRE', 'NO STOPPING': 'NI DETENERSE', '24 H': '24 H',
    'Avenue: no parking on business days 7 to 21': 'Avenida: prohibido estacionar en días hábiles de 7 a 21 h',
    // a kinds city (scripts/cities/city-page.mjs): a blank street, and a tap far from a drawn curb
    'No data for these streets. Blank doesn\'t mean free: the posted sign wins.': 'No hay datos de estas calles. Que no tenga color no quiere decir que sea libre: manda el cartel.',
    'No curb on the map within 80 m. Blank doesn\'t mean free: the posted sign wins.': 'No hay ninguna cuadra en el mapa a menos de 80 m. Que no tenga color no quiere decir que sea libre: manda el cartel.',
  };
  // attributes (placeholder, aria-label, title, data-tip)
  const ATTR = {
    'Map': 'Mapa', 'Zoom in': 'Acercar', 'Zoom out': 'Alejar',
    'About CURB: what the colors mean': 'Sobre CURB: qué significan los colores', 'Search a street…': 'Buscá una calle…',
    'Use my location': 'Usar mi ubicación', 'Search suggestions': 'Sugerencias', 'Sweep alerts, info and other pages': 'Alertas, info y otras páginas',
    'Alerts, guide & about': 'Alertas, guía e info', 'Info and pages': 'Info y páginas', 'More actions': 'Más acciones',
    'Filter by sweep day': 'Filtrar por día', 'Show only today\'s sweeping': 'Mostrar solo lo de hoy',
    'Map layers': 'Capas del mapa', 'Map layers & permit areas': 'Capas del mapa', 'Map layers and legend': 'Capas y leyenda', 'Close': 'Cerrar',
    'Map legend': 'Leyenda', 'Tap to show / hide': 'Tocá para mostrar u ocultar', 'Welcome to CURB': 'Te damos la bienvenida a CURB',
    'Street cleaning by neighborhood': 'Por barrio', 'Parking details for this block': 'Estacionamiento en esta cuadra',
    'Expand details': 'Ver más detalles', 'Share this block': 'Compartir esta cuadra', 'Center map on this block': 'Centrar el mapa en esta cuadra',
    'Center on this block': 'Centrar en esta cuadra', 'Alert intensity': 'Intensidad de las alertas', 'Alert voice': 'Tono de las alertas',
    'A JavaScript library for interactive maps': 'Una biblioteca de JavaScript para mapas interactivos',
    'Metered curb: pay at the meter; it shows the hours & rates': 'Con parquímetro: pagá en el parquímetro, que muestra los horarios y las tarifas',
    'Show my car': 'Ver mi auto', 'Show the curbs swept on one day': 'Ver las cuadras de un día', 'Other cities': 'Otras ciudades', 'Dismiss': 'Descartar',
  };
  // [english, spanish] sentences found inside longer text; the page adds the city's words (startI18n)
  const PHRASES = [
    [' Tap where you parked for the rules.', ' Tocá donde estacionaste para ver las reglas.'],
    [' Built on the City\'s open data.', ' Hecho con los datos abiertos de la Ciudad.'],
    // the holiday card: "<b>Navidad</b> · vie. 25 dic.. Leave your car where it is."
    ['Leave your car where it is.', 'Podés dejar el auto donde está.'],
    // the menu's footer around a City's credit line (city.json credit: "Free & open source. <credit>. The posted sign is …")
    ['Free & open source. ', 'Gratis y de código abierto. '], [' The posted sign is always the final word.', ' El cartel en la calle siempre tiene la última palabra.'],
  ];

  const DOWS = 'Sun|Mon|Tue|Wed|Thu|Fri|Sat', MONS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';
  const MONTHS_RE = 'January|February|March|April|May|June|July|August|September|October|November|December';
  // the card's facts shorten the long months (index.html SEASON_SHORT): "Sept" → "sept.", "Dec" → "dic."
  const SHORT = { Jan: 'ene.', Feb: 'feb.', Aug: 'ago.', Sept: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'dic.' };
  const COMPASS = 'Northeast|Northwest|Southeast|Southwest|North|South|East|West';
  const WHEN = { tonight: 'esta noche', now: 'ahora', today: 'hoy', tomorrow: 'mañana', 'tomorrow night': 'mañana a la noche' };
  // Money in euros or pounds, the sign first as the page's English writes it (a city in Spain: its fine "€100", a rate "€2.50
  // an hour"): the amount first, a decimal comma, the sign after ("100 €", "2,50 €/h", "15 €/día"). A peso sign stays where it
  // is, as Argentina writes it.
  const MONEY = [/([€£])(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?(?: (?:an|a|per) (hour|day)|\/(hr|hour|h|day))?(?!\d)/g,
    (_, sign, n, dec, per, slash) => { const unit = per || slash;
      return n.replace(/,/g, '.') + (dec ? ',' + dec : '') + ' ' + sign + (!unit ? '' : unit === 'day' ? '/día' : '/h'); }];
  const RULES = [
    // the toast of turning alerts on (index.html armedToast), its hour still "9 PM": "Sweep alert set for Av. X, next sweep Tue
    // 12/22. Heads-up the night before, plus ~30 min before the truck." (", next sweep …" while the side is being swept)
    [/, next sweep (?=\S)/, ', próxima restricción '],
    [/\. Heads-up the night before, plus ~30 min before the truck\.$/, '. Te avisamos la noche anterior y unos 30 min antes.'],
    [/\. We'll ping you ~30 min before\.$/, '. Te avisamos unos 30 min antes.'],
    [new RegExp(`\\. We'll ping you (shortly|~9 PM the night before|~9 PM that night|~9 PM tonight|~9 PM tomorrow night|~9 PM (${DOWS}) night (\\d{1,2})/(\\d{1,2})) to move it\\.$`),
      (_, w, d, m, n) => '. Te avisamos ' + (d ? `el ${DOW[d]} ${n}/${m} cerca de las 21 h` : { shortly: 'en un rato', '~9 PM the night before': 'cerca de las 21 h de la noche anterior',
        '~9 PM that night': 'esa noche cerca de las 21 h', '~9 PM tonight': 'esta noche cerca de las 21 h', '~9 PM tomorrow night': 'mañana a la noche cerca de las 21 h' }[w]) + ' para mover el auto.', 'toastMove'],
    // the paid card's rate (index.html paidCard): "€2.50 to €3.75 an hour · 2 hours max" → "De 2,50 a 3,75 €/h · máximo 2 horas"
    [/^([€£])(\d+(?:\.\d{2})?) to [€£](\d+(?:\.\d{2})?) an hour\b/, (_, sign, a, b) => 'De ' + a.replace('.', ',') + ' a ' + b.replace('.', ',') + ' ' + sign + '/h'],
    [/ · (\d+) hours? max$/, (_, n) => ' · máximo ' + n + (n === '1' ? ' hora' : ' horas')], [/ · (\d+) min max$/, ' · máximo $1 min'],
    MONEY,
    // a paid side's badge on a 24 h clock (index.html paidBadge): "8 TO 24" → "8 A 24"
    [/^(\d{1,2}(?::\d{2})?) TO (\d{1,2}(?::\d{2})?)$/, (_, a, b) => a + ' A ' + b],
    // a paid side's days (index.html paidHours): "Tue to Sat" → "Mar. a sáb."; the paid card's hours line, the days before a
    // comma: "Mon to Fri, 8AM to 8PM · Saturday, 9AM to 2PM" → "Lun. a vie., de 8 a 20 h · Sábado, de 9 a 14 h"
    [/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/, (_, a, b) => { const D = { Sun: 'dom.', Mon: 'lun.', Tue: 'mar.', Wed: 'mié.', Thu: 'jue.', Fri: 'vie.', Sat: 'sáb.' };
      return D[a].charAt(0).toUpperCase() + D[a].slice(1) + ' a ' + D[b]; }],
    [/(^|· )(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat),/g, (_, at, a, b) => at + cap(DOW[a]) + ' a ' + DOW[b] + ','],
    [/(^|· )(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Daily),/g, (_, at, d) => at + EXACT[d] + ','],
    // the "I moved my car" banner (index.html movedBanner): "Got it. No more alerts for Av. Santa Fe (Even side) this sweep. Next
    // sweep: Tue 12/8, 9 AM.", "You're set. Next sweep: …", "Undone. Alerts stay on for …". The block's side and the date go
    // through the same words as everywhere else (es() below).
    [/^Got it\. No more alerts for (.+?) \((.+?)\) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, sd, nx) => `Listo. No más alertas para ${b} (${es(sd)}) esta vez.${nx ? ' Próxima restricción: ' + es(nx) + '.' : ''}`],
    [/^Got it\. No more alerts for (.+?) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, nx) => `Listo. No más alertas para ${b} esta vez.${nx ? ' Próxima restricción: ' + es(nx) + '.' : ''}`],
    [/^You're\sset\.(?: Next sweep: (.+)\.)?$/, (_, nx) => `Ya está.${nx ? ' Próxima restricción: ' + es(nx) + '.' : ''}`],
    [/^Undone\. Alerts stay on for (.+?) \((.+?)\)\.$/, (_, b, sd) => `Deshecho. Las alertas siguen activas para ${b} (${es(sd.replace(/\u00a0/g, ' '))}).`],
    [/^Undone\. Alerts stay on for (.+?)\.$/, 'Deshecho. Las alertas siguen activas para $1.'],
    // ---- the page's sentences with the city's name in them (scripts/cities/city-page.mjs); first, before their hours turn ----
    // the end of the data notes, after the city's own words
    [/\b(?:Sweep alerts|Alerts) and calendar reminders run on (.+?) time: (an overnight sweep|a night your side closes) gets one alert around 9 PM the evening before\./,
      (_, c, w) => `Las alertas y los recordatorios del calendario usan la hora de ${c}: ${w === 'an overnight sweep' ? 'un barrido de madrugada' : 'una noche en que cierra tu mano'} tiene una sola alerta, cerca de las 21 h de la noche anterior.`, 'nightAlert'],
    // the welcome card: "You're on Buenos Aires's map, a preview." and its footer's link; the menu's footer and its link
    [/^You're on (.+?)'s map([.,])/, 'Estás en el mapa de $1$2'],
    [/^Free & open source\. Built on (.+?) open data\. The posted sign is always the final word\.$/,
      'Gratis y de código abierto. Hecho con los datos abiertos de $1. El cartel en la calle siempre tiene la última palabra.', 'foot'],
    [/^(.+?)'s open data$/, 'los datos abiertos de $1'], [/^(.+?) open data$/, 'Datos abiertos de $1'],
    [/^(.+?)'s rules & data sources$/, 'Las reglas de $1 y sus datos'],
    // the menu's neighborhoods, the welcome card's list, a public city's street pages
    [/^Street cleaning by (.+) neighborhood$/, 'El mapa de $1, por barrio'], [/^Parking rules by (.+) neighborhood$/, 'El mapa de $1, por barrio'], [/^(.+) neighborhoods$/, 'Barrios de $1'],
    [/^(.+), street by street →$/, '$1, calle por calle →'],
    // the page's heading and the map's label
    [/^(.+?) street (?:cleaning|sweeping) map: sweeping schedules by block \(a CURB preview\)$/, 'Mapa del barrido de calles de $1: horarios por cuadra (una vista previa de CURB)'],
    [/^(.+?) street (?:cleaning|sweeping) map: the next sweep on every block, with alerts$/, 'Mapa del barrido de calles de $1: el próximo barrido de cada cuadra, con alertas'],
    [/^(.+) parking map$/, 'Mapa de estacionamiento de $1', 'maplabel'],
    // a public kinds city's heading (Austin, Barcelona): "Barcelona parking rules map: <its words> on every block, with alerts"
    [/^(.+?) parking rules map: (.+) on every block, with alerts$/, 'Mapa de estacionamiento de $1: $2 en cada cuadra, con alertas', 'rulesMap'],
    [/^(.+?) parking rules map: (.+) by block \(a CURB preview\)$/, 'Mapa de estacionamiento de $1: $2 por cuadra (una vista previa de CURB)', 'rulesPreview'],
    // a tap or the locate button outside the city
    [/^No street-sweeping schedule here\. This (preview|map) covers (.+)\.$/,
      (_, w, c) => `Acá no hay datos de estacionamiento. ${w === 'map' ? 'Este mapa' : 'Esta vista previa'} cubre ${c}.`, 'nodata'],
    [/^You're outside (.+?), and this (preview|map) only covers (.+?)\.(?: Search a street or tap a curb\.)?$/,
      (_, a, w, c) => `Estás fuera de ${a}, y ${w === 'map' ? 'este mapa' : 'esta vista previa'} cubre solo ${c}. Buscá una calle o tocá una cuadra.`, 'outside'],
    // ---- a no parking rule and its hours (index.html isBanRow, relPhrase; Buenos Aires's avenues); before the general
    // rules, whose times and dates then turn what is left ----
    [/^around (.+)$/, (_, t) => 'cerca de ' + las(en24(t))],
    [/^No parking now · until (.+)$/, (_, t) => 'Prohibido estacionar ahora · ' + hasta(t), 'banNow'],
    [/^Sweeping now · until (.+)$/, (_, t) => 'Barrido en curso · ' + hasta(t), 'sweepNow'],
    [/^No parking ((?:midnight|\d{1,2}(?::\d{2})?(?: ?[AP]M)?) to [^·]+)$/, 'Prohibido estacionar $1', 'banWin'],
    [/^No parking until (.+)$/, (_, t) => 'Prohibido estacionar ' + hasta(t), 'banUntil'],
    // the sheet's head while a no parking rule is on: "Until 9PM" → "Hasta las 21 h"
    [/^Until (\d.*|midnight|noon)$/, (_, t) => cap(hasta(t))],
    // the car pill and its label: "Move by Tue 7AM", "Your car: move by Tue 7AM, in 3 days. Open its side"
    [/^Move by /, 'Movelo antes del ', 'moveBy'], [/^(Your|The) car: /, (_, w) => (w === 'Your' ? 'Tu auto: ' : 'El auto: '), 'carLabel'],
    [/\bmove by /, 'movelo antes del ', 'moveBy2'], [/\. Open its side$/, '. Abrí su mano', 'openSide'],
    // while the side's window is on: "Your car: sweeping now. Open its side", "… no parking now. …"
    [/\bsweeping now\b/, 'barrido en curso', 'sweepingNow'], [/\bno parking now\b/, 'prohibido estacionar ahora', 'banNowLabel'],
    // sides: "Odd side · every week", "North side · …"
    [/^(Odd|Even|Left|Right) side\b/, (_, s) => 'Mano ' + MANO[s], 'mano'],
    [new RegExp(`^(${COMPASS}) side\\b`), (_, s) => 'Lado ' + SIDE[s], 'lado'],
    [/ · no parking (.+), (tonight|now|today|tomorrow|tomorrow night)$/, (_, h, w) => ` · prohibido estacionar ${h}, ${WHEN[w]}`, 'banWhen'],
    [/ · both sides$/, ' · ambas manos', 'both'], [/ · where you are$/, ' · donde estás'], [/ · across the street$/, ' · enfrente'],
    [/^The City: "(.+)"$/, 'La Ciudad: "$1"', 'theCity'],
    [new RegExp(`^No parking (?=(?:${DOWS}) )`), 'Prohibido estacionar ', 'banDay'],
    // the schedule line and the hover card: "7AM to 9PM · no parking · in 3 days", "Odd side · no parking MON 7AM to 9PM"
    [/\bno parking every night\b/g, 'prohibido estacionar todas las noches', 'banNights'], [/\bno parking every day\b/g, 'prohibido estacionar todos los días', 'banDays'],
    [/\bno parking\b/g, 'prohibido estacionar', 'ban'],
    // the hours last, once the sentences around them are Spanish: "midnight to 7 AM" → "de 0 a 7 h"
    [/\bmidnight to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, h, m, ap) => 'de 0 a ' + end(h, m, ap) + ' h'],
    // sign badges, uppercase: "8 TO 9AM", "12:30 TO 1:30PM", across noon "8AM TO 12PM", "7AM TO 9PM"
    [/\b(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, c, d, ap) => WIN(a, b, ap, c, d, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => WIN(a, b, ap, c, d, ap2)],
    [/\b(SUN|MON|TUE|WED|THU|FRI|SAT)\b/g, (_, d) => DOW_UP[d]],
    // windows: "7AM to 8AM", night "12 to 2 AM", the card's "5 to 6PM" (one AM or PM for both hours)
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) to (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => win(a, b, ap, c, d, ap2)],
    [/\b(\d{1,2})(?::(\d{2}))? to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, a, b, ap) => hr(a, b, ap) + ' h'],
    // off season: "No sweeping until April · next Mon 4/5", the schedule line's "· no sweeping until April", a month alone
    [new RegExp(`\\b([Nn])o sweeping until (${MONTHS_RE})\\b`, 'g'), (_, n, m) => (n === 'N' ? 'Sin' : 'sin') + ' barrido hasta ' + MONTH[m], 'offSeason'],
    [new RegExp(`\\bnext (?=(?:${DOWS})\\b)`, 'g'), 'próximo: '],
    [new RegExp(`^(${MONTHS_RE})$`), (_, m) => MONTH[m]],
    [new RegExp(`^(${Object.keys(SHORT).join('|')})$`), (_, m) => SHORT[m]],
    // dates: "Sun Oct 18", "Tue 10/20" (month/day → day/month), "Mon night 10/5"
    [new RegExp(`\\b(${DOWS}) (${MONS}) (\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + ' ' + MON[m]],
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + '/' + m + ' a la noche', 'nightDate'],
    [new RegExp(`\\b(${DOWS}) (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + '/' + m],
    [new RegExp(`\\b(${DOWS}) night\\b`, 'g'), (_, d) => DOW[d] + ' a la noche', 'night'],
    [new RegExp(`\\b(${DOWS})\\b`, 'g'), (_, d) => DOW[d]],
    [/\bToday\b/g, 'Hoy'],
    // countdowns and frequency
    [/\bin <1 hr\b/g, 'en menos de una hora'], [/\bin (\d+) hr\b/g, 'en $1 h'], [/\bin (\d+) days\b/g, 'en $1 días'],
    [/\btomorrow night\b/g, 'mañana a la noche', 'tmrNight'], [/\btonight\b/g, 'esta noche'], [/\btomorrow\b/g, 'mañana'], [/\btoday\b/g, 'hoy'],
    // the same countdowns alone, as the card's fact values under "In" and "Ends in": "6 days", "21 hr", "2 hr 5 min"
    [/^<1 hr$/, 'menos de una hora'], [/^(\d+) hr\b/, '$1 h'], [/^(\d+) days$/, '$1 días'],
    // a side being swept: the schedule line's "· now", the hover card's "Mano impar · sweeps MAR de 9 a 11 h"
    [/ · now$/, ' · ahora'], [/ · sweeps (?=\S)/, ' · barrido ', 'tipSweeps'],
    // the parking timer: "Timer · 2 hr", "Timer · paid until", "Ends 3:40 PM", "in 1 hr 12 min", "Starting one here replaces …", its toasts
    [/^Timer · paid until$/, 'Temporizador · pagado hasta'], [/^Timer · /, 'Temporizador · '], [/^Ends /, 'Termina '],
    [/\bin under a minute\b/g, 'en menos de un minuto'], [/\bin (\d+) min\b/g, 'en $1 min'], [/\b(\d+) hr\b/g, '$1 h'],
    [/^Starting one here replaces your timer on (.+), which ends (.+)\.$/, 'Uno nuevo acá reemplaza tu temporizador de $1, que termina $2.', 'tmrReplace'],
    [/^Timer set: ends /, 'Temporizador activado: termina '], [/^Timer extended: ends /, 'Temporizador extendido: termina '],
    [/^Timer moved here: ends /, 'Temporizador movido acá: termina ', 'tmrMoved'],
    [/\. We'll ping you about 10 minutes before\.$/, '. Te avisamos unos 10 minutos antes.'],
    // the bottom bar's line: "Wed Nov 11 · 35° · Tap a curb for its rules"
    [/ · Tap a curb for its rules$/, ' · Tocá una cuadra para ver sus reglas', 'tapCurb'],
    [/\bevery week\b/g, 'todas las semanas'], [/\bevery night\b/g, 'todas las noches'],
    [/\b1st\b/g, '1.º'], [/\b2nd\b/g, '2.º'], [/\b3rd\b/g, '3.º'], [/\b4th\b/g, '4.º'], [/\b5th\b/g, '5.º'], [/ & /g, ' y '],
    // season: "Swept April to November."
    [new RegExp(`^Swept (${MONTHS_RE}) to (${MONTHS_RE})\\.`), (_, a, b) => 'Barrido de ' + MONTH[a] + ' a ' + MONTH[b] + '.', 'swept'],
    // sides: "Switch to the Odd side side" (Buenos Aires's sides carry "side" in their name), "Switch to the East side", "East · every week"
    [/^Switch to the (.+?) side$/, (_, s) => { const b = s.replace(/ side$/, '');
      return MANO[b] ? 'Cambiar a la mano ' + MANO[b] : b === 'other' ? 'Cambiar a la otra mano' : 'Cambiar al lado ' + (SIDE[b] || b.toLowerCase()); }, 'switchSide'],
    [new RegExp(`^(${COMPASS})( ·|$)`), (_, s, rest) => cap(SIDE[s]) + rest],
    // house numbers and cross streets: "500 to 555" (the hover card's "2 to 300 Av. Gral Paz" too),
    // "· La Cachila to Av. del Libertador" → "· entre La Cachila y Av. del Libertador"
    [/^(\d+) to (\d+)(?= |$)/, '$1 a $2'], [/^· (.+) to (.+)$/, (_, a, b) => `· entre ${a} ${y(b)} ${b}`],
    // the alerts panel
    [/^(\d+) of (\d+)$/, '$1 de $2'], [/^Next sweep /, 'Próxima restricción: '], [/^Where you parked: /, 'Tu auto: ', 'whereParked'], [/^Pings you /, 'Te avisa '],
    [/ and (?=\d|lun|mar|mié|jue|vie|sáb|dom|mañana)/g, ' y '],
    [/^In ([^.]+)\. Its next sweep shows on that map\.$/, 'En $1. Su próxima restricción aparece en ese mapa.'], [/^Open the (.+) map$/, 'Abrir el mapa de $1'],
    // the locate button in another city's bounds: "You're outside Buenos Aires, in Boston." and its link (above)
    [/^You're outside (.+?), in (.+)\.$/, 'Estás fuera de $1, en $2.'],
    // the welcome card's cities and the menu's
    [/^(\d+) cities, or ask for yours$/, '$1 ciudades, o pedí la tuya', 'askYours'], [/^(\d+) cities$/, '$1 ciudades'],
    [/^\+(\d+) more, see all →$/, '+$1 más, ver todas →'], [/^see all →$/, 'ver todas →'], [/^How street (?:cleaning|sweeping) works in (.+)$/, 'Cómo funciona el barrido en $1', 'howSweep'],
    // toasts with values
    [/^Sweep alert set for /, 'Alerta activada para '], [/^Alerts off for /, 'Alertas desactivadas para '], [/^Could not enable alerts: /, 'No se pudieron activar las alertas: '],
    [/^No (?:swept )?street matched "(.+)"\.$/, 'Ninguna calle coincide con "$1".'],
    // the search's hint when nothing matches (scripts/cities/city-page.mjs: in Spain the number after the street)
    [/^No matching (.+?) street\. Try an address like “(.+)”\.$/, 'Ninguna calle de $1 coincide. Probá con una dirección como “$2”.', 'noMatch'],
    // a kinds city's menu (Austin, Barcelona): "How parking works in Barcelona"
    [/^How parking works in (.+)$/, 'Cómo funciona el estacionamiento en $1', 'howParking'],
    // the day chips: "~5,532 Buenos Aires blocks are swept on Mondays. …" (thousands with a dot, as Argentina writes them)
    [/^~([\d,]+) (.+?) blocks are swept on (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)s\. The colored ones are the blocks to move off\.$/,
      (_, n, c, d) => `~${n.replace(/,/g, '.')} cuadras de ${c} tienen restricción ${DAY_PL[d]}. Las de color son las que hay que dejar libres.`, 'dayChips'],
  ];
  // last, on every text, fixed ones too: an hour never ends a line alone ("7 h", "21 h", "12:30 h") and a window stays whole
  // ("de 7 a 21 h", the badge's "7 A 21 H"), as the no widows rule asks; the City's own sentences get it too
  const TYPESET = [
    [/(\d) ([hH])\b/g, '$1 $2'],
    [/\bde (\d{1,2}(?::\d{2})?) a (\d{1,2}(?::\d{2})?) h\b/g, 'de $1 a $2 h'],
    [/\b(\d{1,2}(?::\d{2})?) A (\d{1,2}(?::\d{2})?) H\b/g, '$1 A $2 H'],
    // the sheet's big head keeps its hour with "las": "Hasta las 20 h" never ends on "20 h" alone
    [/^(Hasta las?) (\d)/, '$1 $2'],
  ];

  // ---- Spain's Spanish (city.json languages 'es-ES': Barcelona): only what differs from Buenos Aires's words ----
  const EXACT_ES = {
    'CURB in more cities, or ask for yours': 'CURB en más ciudades, o pide la tuya', 'Street sweeping maps for': 'Mapas de limpieza de calles en',
    'Get the iOS app': 'Descarga la app para iOS', 'Join on Google Play': 'Únete en Google Play', 'Android beta: join on Google Play': 'Android beta: únete en Google Play',
    'Find your spot': 'Encuentra tu sitio', 'Tap locate, search a street, or tap the map where you parked.': 'Usa tu ubicación, busca una calle o toca el mapa donde aparcaste.',
    ', built on the City\'s open data.': ', hecha con los datos abiertos del Ayuntamiento.', 'move it now': 'mueve el coche ya', 'Show me the map': 'Muéstrame el mapa',
    '. The posted sign always wins.': '. La señal de la calle siempre manda.',
    'Part of the map didn\'t download. Check your connection and try again.': 'Una parte del mapa no se descargó. Revisa tu conexión y prueba de nuevo.',
    'Get sweep alerts': 'Recibe alertas', 'Get the free iPhone app': 'Descarga la app gratis para iPhone',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Añade este mapa a tu pantalla de inicio para recibir alertas en el iPhone:',
    'Tap the': 'Toca', 'Choose': 'Elige', 'Add to Home Screen': 'Añadir a pantalla de inicio', 'Open CURB from its new icon, then tap': 'Abre CURB desde el icono nuevo y toca',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': '¿Ya está en tu pantalla de inicio? Ábrela desde el icono (no desde Safari) y prueba de nuevo.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'Esto es lo que rige en este tramo. 🔔 Las alertas te avisan unos 30 min antes.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'Esto es lo que rige en este tramo. 🔔 Las alertas te avisan unos 30 min antes de que empiece la prohibición.',
    'Park until': 'Aparca hasta', 'Send me a test': 'Envíame una prueba',
    'The': 'La', 'posted sign': 'señal de la calle', 'wins. Temporary signs & holidays override.': 'manda. Las señales temporales y los festivos tienen prioridad.',
    'Doesn\'t match the posted sign?': '¿No coincide con la señal?', 'Report a fix →': 'Avísanos del error →',
    'Other side': 'Otra acera', 'STREET CLEANING': 'LIMPIEZA', 'see posted sign': 'mira la señal',
    'Odd side': 'Acera impar', 'Even side': 'Acera par', 'Left side': 'Acera izquierda', 'Right side': 'Acera derecha',
    'Sweeps': 'Limpieza', 'Other sides': 'Otras aceras', 'No sweeping until': 'Sin limpieza hasta', 'Share this block': 'Compartir este tramo',
    'Your curbs': 'Tus calles', 'Tap the curb where you parked, then': 'Toca el tramo donde aparcaste y después', '. You can have alerts on for up to 5 curbs.': '. Puedes tener alertas en hasta 5 tramos.',
    'Allow notifications for curb.guide in this browser\'s site settings.': 'Permite las notificaciones de curb.guide en los ajustes del sitio de este navegador.',
    'Send yourself a test above. It should arrive within a few seconds.': 'Envíate una prueba desde arriba. Debería llegar en unos segundos.',
    'No sweep coming up here.': 'No hay restricciones próximas aquí.',
    'Link copied. Text it to a friend.': 'Enlace copiado. Envíaselo a alguien.', 'Link copied. Text it to whoever asked.': 'Enlace copiado. Envíaselo a quien te lo pidió.',
    'Link copied. Send it to whoever needs the car.': 'Enlace copiado. Envíaselo a quien necesite el coche.', 'Share where I parked': 'Compartir dónde aparqué',
    'Your car': 'Tu coche', 'The car': 'El coche', 'Bold red car': 'Coche rojo', 'Pickup': 'Pick-up', 'Van': 'Furgoneta', 'Sports car': 'Deportivo', 'Surf wagon': 'Ranchera con tabla de surf',
    'Search failed. Try again.': 'La búsqueda falló. Prueba de nuevo.', 'No upcoming sweep on this side to alert on.': 'No hay nada próximo en esta acera para avisarte.',
    'Could not send a test. Try again.': 'No se pudo enviar la prueba. Prueba de nuevo.', 'Could not send a test.': 'No se pudo enviar la prueba.',
    'Allow notifications to get move-your-car alerts.': 'Permite las notificaciones para recibir las alertas.', 'Allow notifications to feel a test.': 'Permite las notificaciones para recibir una prueba.',
    'Notifications are blocked. Re-enable them in your browser settings, then retry.': 'Las notificaciones están bloqueadas. Actívalas en los ajustes del navegador y prueba de nuevo.',
    'Notifications are blocked. Re-enable them to test.': 'Las notificaciones están bloqueadas. Actívalas para probar.',
    'This browser does not support push alerts. Use Calendar instead.': 'Este navegador no recibe alertas. Usa el calendario.',
    'Test sent. Check your notifications. 🔔': 'Prueba enviada. Mira tus notificaciones. 🔔', 'Sending a test. Check your lock screen. 🔔': 'Enviando una prueba. Mira tu pantalla de bloqueo. 🔔',
    'Reminder downloaded. Open it to add to your calendar.': 'Recordatorio descargado. Ábrelo para añadirlo a tu calendario.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'Los colores que buscas están ocultos. Muéstralos de nuevo en la leyenda (abajo a la izquierda).',
    'Couldn\'t load the curbs. Pan and try again.': 'No se pudieron cargar las calles. Mueve el mapa y prueba de nuevo.',
    'Request it, and we\'ll look at building it': 'Pídela y veremos cómo añadirla',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Las alertas están desactivadas en este dispositivo. Toca Alertas en un tramo para activarlas de nuevo.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Las alertas están desactivadas en este dispositivo. Toca Alertas para activarlas de nuevo.',
    'Restricted': 'Prohibido aparcar', 'Sweeping now': 'Limpieza en curso', 'Click for details & alerts': 'Haz clic para ver los detalles y las alertas',
    'No parking': 'Prohibido aparcar', 'OK to park': 'Puedes aparcar', 'No parking tonight': 'Prohibido aparcar esta noche', 'No parking now': 'Prohibido aparcar ahora',
    'OK tonight': 'Puedes aparcar esta noche', 'City holiday': 'Festivo', 'No street sweeping': 'Sin limpieza',
    'I moved my car': 'Ya he movido el coche', 'Moved your car?': '¿Has movido el coche?',
    'Parking spot cleared. CURB will alert you where you park next.': 'Sitio borrado. CURB te avisará donde aparques la próxima vez.',
    'That sweep is over. Alerts stay on for the next one.': 'Esa restricción ya ha pasado. Las alertas siguen para la próxima.',
    'Alerts aren\'t on for this curb anymore.': 'Las alertas ya no están activas para este tramo.', 'Couldn\'t reach CURB. Try again.': 'No se pudo conectar con CURB. Prueba de nuevo.',
    'Turn notifications on for CURB in Settings, then try again.': 'Activa las notificaciones de CURB en Ajustes y prueba de nuevo.',
    'Start a timer': 'Activa un temporizador',
    'Couldn\'t save the timer, try again.': 'No se pudo guardar el temporizador, prueba de nuevo.', 'Couldn\'t stop the timer, try again.': 'No se pudo detener el temporizador, prueba de nuevo.',
    'Pick the time your meter runs out.': 'Elige la hora a la que vence tu tique.', 'Allow notifications to get the timer\'s ping.': 'Permite las notificaciones para recibir el aviso del temporizador.',
    'Allow notifications for CURB in Settings to get the timer\'s ping.': 'Permite las notificaciones de CURB en Ajustes para recibir el aviso del temporizador.',
    'Paid parking': 'Aparcamiento de pago', 'Paid': 'De pago', 'PAID': 'DE PAGO', 'Free until': 'Gratis hasta', 'Free parking': 'Aparcamiento libre', 'Parking': 'Aparcamiento',
    'No parking, any time': 'Prohibido aparcar, siempre', 'No parking or stopping': 'Prohibido parar y aparcar', 'No parking or stopping, any time': 'Prohibido parar y aparcar, siempre',
    'No stopping': 'Prohibido parar', 'NO STOPPING': 'NI PARAR',
    'No data for these streets. Blank doesn\'t mean free: the posted sign wins.': 'No hay datos de estas calles. En blanco no quiere decir gratis: manda la señal.',
    'No curb on the map within 80 m. Blank doesn\'t mean free: the posted sign wins.': 'No hay ningún tramo en el mapa a menos de 80 m. En blanco no quiere decir gratis: manda la señal.',
  };
  const ATTR_ES = {
    'Search a street…': 'Busca una calle…', 'Tap to show / hide': 'Toca para mostrar u ocultar', 'Parking details for this block': 'Aparcamiento en este tramo',
    'Share this block': 'Compartir este tramo', 'Center map on this block': 'Centrar el mapa en este tramo', 'Center on this block': 'Centrar en este tramo',
    'Metered curb: pay at the meter; it shows the hours & rates': 'Con parquímetro: paga en el parquímetro, que muestra los horarios y las tarifas',
    'Show my car': 'Ver mi coche', 'Show the curbs swept on one day': 'Ver las calles de un día',
  };
  const PHRASES_ES = {
    ' Tap where you parked for the rules.': ' Toca donde aparcaste para ver las reglas.',
    ' Built on the City\'s open data.': ' Hecho con los datos abiertos del Ayuntamiento.',
    'Leave your car where it is.': 'Puedes dejar el coche donde está.',
    ' The posted sign is always the final word.': ' La señal de la calle siempre tiene la última palabra.',
  };
  const WHEN_ES = { ...WHEN, 'tomorrow night': 'mañana por la noche' };
  // the keyed RULES (their third element) in Spain's words
  const RULES_ES = {
    foot: 'Gratis y de código abierto. Hecho con los datos abiertos de $1. La señal de la calle siempre tiene la última palabra.',
    maplabel: 'Mapa de aparcamiento de $1', rulesMap: 'Mapa de aparcamiento de $1: $2 en cada calle, con alertas',
    rulesPreview: 'Mapa de aparcamiento de $1: $2 por calle (una vista previa de CURB)',
    nodata: (_, w, c) => `Aquí no hay datos de aparcamiento. ${w === 'map' ? 'Este mapa' : 'Esta vista previa'} cubre ${c}.`,
    outside: (_, a, w, c) => `Estás fuera de ${a}, y ${w === 'map' ? 'este mapa' : 'esta vista previa'} solo cubre ${c}. Busca una calle o toca un tramo.`,
    nightAlert: (_, c, w) => `Las alertas y los recordatorios del calendario usan la hora de ${c}: ${w === 'an overnight sweep' ? 'una limpieza de madrugada' : 'una noche en que se cierra tu acera'} tiene una sola alerta, hacia las 21 h de la noche anterior.`,
    banNow: (_, t) => 'Prohibido aparcar ahora · ' + hasta(t), sweepNow: (_, t) => 'Limpieza en curso · ' + hasta(t),
    banWin: 'Prohibido aparcar $1', banUntil: (_, t) => 'Prohibido aparcar ' + hasta(t),
    moveBy: 'Muévelo antes del ', carLabel: (_, w) => (w === 'Your' ? 'Tu coche: ' : 'El coche: '), moveBy2: 'muévelo antes del ', openSide: '. Abre su acera',
    mano: (_, s) => 'Acera ' + MANO[s], lado: (_, s) => 'Acera ' + SIDE[s],
    banWhen: (_, h, w) => ` · prohibido aparcar ${h}, ${WHEN_ES[w]}`, both: ' · ambas aceras', theCity: 'El Ayuntamiento: "$1"', banDay: 'Prohibido aparcar ',
    banNights: 'prohibido aparcar todas las noches', banDays: 'prohibido aparcar todos los días', ban: 'prohibido aparcar',
    offSeason: (_, n, m) => (n === 'N' ? 'Sin' : 'sin') + ' limpieza hasta ' + MONTH[m],
    nightDate: (_, d, m, n) => DOW[d] + ' ' + n + '/' + m + ' por la noche', night: (_, d) => DOW[d] + ' por la noche', tmrNight: 'mañana por la noche',
    tapCurb: ' · Toca un tramo para ver sus reglas', swept: (_, a, b) => 'Limpieza de ' + MONTH[a] + ' a ' + MONTH[b] + '.',
    switchSide: (_, s) => { const b = s.replace(/ side$/, '');
      return MANO[b] ? 'Cambiar a la acera ' + MANO[b] : b === 'other' ? 'Cambiar a la otra acera' : 'Cambiar a la acera ' + (SIDE[b] || b.toLowerCase()); },
    whereParked: 'Tu coche: ', askYours: '$1 ciudades, o pide la tuya', howSweep: 'Cómo funciona la limpieza de calles en $1',
    howParking: 'Cómo funciona el aparcamiento en $1', noMatch: 'Ninguna calle de $1 coincide. Prueba con una dirección como «$2».',
    dayChips: (_, n, c, d) => `~${n.replace(/,/g, '.')} tramos de ${c} tienen restricción ${DAY_PL[d]}. Los de color son los que hay que dejar libres.`,
    tmrReplace: 'Uno nuevo aquí sustituye tu temporizador de $1, que termina $2.', tmrMoved: 'Temporizador movido aquí: termina ',
    sweepingNow: 'limpieza en curso', banNowLabel: 'prohibido aparcar ahora', tipSweeps: ' · limpieza ',
    toastMove: (_, w, d, m, n) => '. Te avisamos ' + (d ? `el ${DOW[d]} ${n}/${m} hacia las 21 h` : { shortly: 'en breve', '~9 PM the night before': 'hacia las 21 h de la noche anterior',
      '~9 PM that night': 'esa noche hacia las 21 h', '~9 PM tonight': 'esta noche hacia las 21 h', '~9 PM tomorrow night': 'mañana por la noche hacia las 21 h' }[w]) + ' para mover el coche.',
  };
  // the page's dialect: Buenos Aires's ('es', the default) or Spain's ('es-ES'), from startI18n
  let spain = false;
  const setDialect = (d) => { spain = d === 'es-ES'; };

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // a fact's label (the card's .fl) is short: "No parking" there is "Prohibido", like the French FACT
  const FACT = { 'No parking': 'Prohibido' };
  function es(text, fact) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    let s;
    const key = core.replace(/\u00a0/g, ' ');   // the page keeps a last word on its line with a no-break space ("where you park&nbsp;next.")
    if (fact && has(FACT, core)) s = FACT[core];
    else if (spain && has(EXACT_ES, key)) s = EXACT_ES[key];
    else if (has(EXACT, key)) s = EXACT[key];
    else {
      s = core;
      for (const [en, t] of PHRASES) if (s.includes(en)) s = s.split(en).join(spain && has(PHRASES_ES, en) ? PHRASES_ES[en] : t);
      for (const [re, rep, k] of RULES) s = s.replace(re, spain && k && has(RULES_ES, k) ? RULES_ES[k] : rep);
    }
    for (const [re, rep] of TYPESET) s = s.replace(re, rep);
    return lead + s + tail;
  }
  const skip = (el) => !el || el.closest('script,style,noscript,.leaflet-tile-pane,[data-no-i18n]');
  const done = new WeakMap();   // node → the Spanish it was given, so a re-render of the same text is translated again
  function translateText(n) {
    if (skip(n.parentElement)) return;
    if (done.get(n) === n.data) return;
    const t = es(n.data, !!(n.parentElement && n.parentElement.classList.contains('fl')));
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      if (v && spain && has(ATTR_ES, v.trim())) el.setAttribute(a, ATTR_ES[v.trim()]);
      else if (v && has(ATTR, v.trim())) el.setAttribute(a, ATTR[v.trim()]);
      // labels built with a value ("Switch to the Odd side side", "Buenos Aires parking map") go through the rules; any other label is left as it is
      else if (v && /\b(side|block|curb|parked|car|map|Pickup|Van|Taxi|Convertible|wagon)\b/.test(v)) { const t = es(v); if (t !== v) el.setAttribute(a, t); }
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
    if (fixed()) return 'es';
    let v = ''; try { v = localStorage.getItem('curbLang') || ''; } catch (_) {}
    if (v === 'es' || v === 'en') return v;
    // Spanish by default: the Argentine pages are for people who live there (owner pick 2026-12-13), English only for a
    // browser whose first language is English. Never the IP: it says where someone is, not what they read.
    return /^en\b/i.test(navigator.language || '') ? 'en' : 'es';
  }
  function setLang(v) {
    try { localStorage.setItem('curbLang', v); } catch (_) {}
    if (fixed()) { const a = document.querySelector('link[rel="alternate"][hreflang="en"]'); location.href = a ? new URL(a.href).pathname : '/'; return; }   // its path: the page's own origin, never curb.guide from a preview
    location.reload();
  }

  function startI18n(words, dialect) {
    setDialect(dialect);
    for (const [en, t] of words || []) if (en && t) PHRASES.push([en, t]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);
    const lang = langOf();
    if (lang === 'es') document.documentElement.lang = 'es';
    const run = () => {
      // the ⓘ menu's language item names the other language, in that language
      const item = document.getElementById('imLang');
      if (item) {
        const b = item.querySelector('.im-tx b'), s = item.querySelector('.im-tx small');
        if (b) b.textContent = lang === 'es' ? 'English' : 'Español';
        if (s) s.textContent = lang === 'es' ? 'See the map in English' : 'Ver el mapa en español';
        item.onclick = () => setLang(lang === 'es' ? 'en' : 'es');
      }
      if (lang !== 'es') return;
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

  Object.assign(root, { CURB_ES: { es, startI18n, setDialect } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
