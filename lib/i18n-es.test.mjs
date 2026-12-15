// lib/i18n-es.js: the Spanish a city page shows (Buenos Aires), from the English the page builds.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';

let es, raw, startI18n;
// the words, read with plain spaces; `raw` keeps the no-break spaces that hold an hour and a window on one line (tested below)
beforeAll(async () => {
  await import('./i18n-es.js');
  ({ es: raw, startI18n } = globalThis.CURB_ES);
  es = (...a) => raw(...a).replace(/ /g, ' ');
});

describe('Spanish', () => {
  it('never leaves an hour alone at the end of a line: no-break spaces in "7 h", "19:30 h" and a whole window', () => {
    expect(raw('Tue 1 to 7AM')).toBe('mar. de 1 a 7 h');
    expect(raw('Thu 7:30PM')).toBe('jue. 19:30 h');
    expect(raw('8 TO 9AM')).toBe('8 A 9 H');
    expect(raw('desde las 17 h, todos los días')).toBe('desde las 17 h, todos los días');   // the City's own Spanish too
    expect(raw('2 hr 5 min')).toBe('2 h 5 min');
    expect(raw('Avenue: no parking on business days 7 to 21')).toBe('Avenida: prohibido estacionar en días hábiles de 7 a 21 h');
  });

  it('translates the fixed strings, keeping the spaces around them', () => {
    for (const [en, s] of [
      ['Park until', 'Estacioná hasta'], ['  Show me the map ', '  Mostrame el mapa '], ['Sweep alerts', 'Alertas'], ['🔔 Sweep alerts', '🔔 Alertas'],
      ['Odd side', 'Mano impar'], ['Even side', 'Mano par'], ['Left side', 'Mano izquierda'], ['Right side', 'Mano derecha'],
      ['Other side', 'Otra mano'], ['Other sides', 'Otras manos'], ['Fine', 'Multa'], ['Find your spot', 'Encontrá tu lugar'],
      ['Couldn\'t load the curbs. Pan and try again.', 'No se pudieron cargar las cuadras. Mové el mapa y probá de nuevo.'],
      // the legend
      ['Clear', 'Libre'], ['Soon', 'Pronto'], ['Now', 'Ahora'], ['Soon · within 24h', 'Pronto · menos de 24 h'], ['Now · under 3h', 'Ahora · menos de 3 h'],
    ]) expect(es(en)).toBe(s);
  });

  it('says Buenos Aires\'s sides: free all day, never, no stopping, and the avenue rule', () => {
    for (const [en, s] of [
      ['Free all day', 'Libre todo el día'], ['Parking', 'Estacionamiento'], ['Any time', 'Siempre'], ['All day', 'Todo el día'],
      ['No parking, any time', 'Prohibido estacionar, siempre'], ['No parking or stopping', 'Prohibido estacionar y detenerse'],
      ['No parking or stopping, any time', 'Prohibido estacionar y detenerse, siempre'], ['No stopping', 'Prohibido detenerse'],
      ['Never', 'Nunca'], ['Free', 'Libre'], ['FREE', 'LIBRE'], ['NO PARKING', 'PROHIBIDO'], ['NO STOPPING', 'NI DETENERSE'], ['24 H', '24 H'],
      ['No parking', 'Prohibido estacionar'], ['No parking now', 'Prohibido estacionar ahora'],
      ['Avenue: no parking on business days 7 to 21', 'Avenida: prohibido estacionar en días hábiles de 7 a 21 h'],
    ]) expect(es(en)).toBe(s);
    // a no parking rule on: the sheet's head, the side rows' line, the hover card's head
    expect(es('Until 9PM')).toBe('Hasta las 21 h');
    expect(es('Until 1AM')).toBe('Hasta la 1 h');
    expect(es('Until midnight')).toBe('Hasta las 24 h');
    expect(es('No parking now · until 9PM')).toBe('Prohibido estacionar ahora · hasta las 21 h');
    expect(es('No parking until 9PM')).toBe('Prohibido estacionar hasta las 21 h');
    // the facts' value, the schedule line, the other side's badge and the hover card's side line
    expect(es('Mon 7AM to 9PM')).toBe('lun. de 7 a 21 h');
    expect(es('7AM to 9PM · no parking · in 3 days')).toBe('de 7 a 21 h · prohibido estacionar · en 3 días');
    expect(es('7AM TO 9PM')).toBe('7 A 21 H');
    expect(es('MON')).toBe('LUN');
    expect(es('Odd side · no parking MON 7AM to 9PM')).toBe('Mano impar · prohibido estacionar LUN de 7 a 21 h');
  });

  it('writes times on a 24 hour clock, and windows as "de 9 a 11 h"', () => {
    expect(es('8AM')).toBe('8 h');
    expect(es('9PM')).toBe('21 h');
    expect(es('12:30PM')).toBe('12:30 h');
    expect(es('12AM')).toBe('0 h');
    expect(es('9AM to 11AM')).toBe('de 9 a 11 h');
    expect(es('Tue 7AM')).toBe('mar. 7 h');
    expect(es('Thu 7:30PM')).toBe('jue. 19:30 h');
    expect(es('12:30PM to 1:30PM · every week · in 4 days')).toBe('de 12:30 a 13:30 h · todas las semanas · en 4 días');
    expect(es('8 TO 9AM')).toBe('8 A 9 H');
    expect(es('Mon night 10/5 → Tue 12 to 2 AM · tonight')).toBe('lun. 5/10 a la noche → mar. de 0 a 2 h · esta noche');
    expect(es('around 9 PM')).toBe('cerca de las 21 h');
  });

  it('reads the card\'s facts: one AM or PM for both hours, and a countdown alone', () => {
    expect(es('Tue 7 to 8AM')).toBe('mar. de 7 a 8 h');
    expect(es('Mon 5 to 6PM')).toBe('lun. de 17 a 18 h');
    expect(es('Wed 7:30 to 8:30PM')).toBe('mié. de 19:30 a 20:30 h');
    expect(es('Thu 11:30AM to 12:30PM')).toBe('jue. de 11:30 a 12:30 h');
    expect(es('8AM TO 12PM')).toBe('8 A 12 H');
    expect(es('6 days')).toBe('6 días');
    expect(es('21 hr')).toBe('21 h');
    expect(es('<1 hr')).toBe('menos de una hora');
    expect(es('2 hr 5 min')).toBe('2 h 5 min');
    expect(es('12 min')).toBe('12 min');
    for (const [en, s] of [['Sweeps', 'Barrido'], ['In', 'En'], ['When', 'Cuándo'], ['Ends in', 'Termina en'], ['Other sides', 'Otras manos'],
      ['Schedule', 'Horario'], [' Share this block', ' Compartir esta cuadra']]) expect(es(en)).toBe(s);
  });

  it('reads the bottom bar, the car pill and the menu\'s Android item', () => {
    expect(es('Any day')).toBe('Todos los días');
    expect(es('Wed Nov 11 · 35° · Tap a curb for its rules')).toBe('mié. 11 nov. · 35° · Tocá una cuadra para ver sus reglas');
    expect(es('Your car')).toBe('Tu auto');
    expect(es('Move by Tue 7AM')).toBe('Movelo antes del mar. 7 h');
    expect(es('Android beta')).toBe('Android beta');
    expect(es('Join on Google Play')).toBe('Sumate en Google Play');
  });

  it('reads a window that ends at midnight, and the data notes\' line about alerts', () => {
    expect(es('Thu 7PM to 12AM')).toBe('jue. de 19 a 24 h');
    expect(es('7PM TO 12AM')).toBe('19 A 24 H');
    expect(es('The City\'s notes. Sweep alerts and calendar reminders run on Buenos Aires time: an overnight sweep gets one alert around 9 PM the evening before.'))
      .toBe('The City\'s notes. Las alertas y los recordatorios del calendario usan la hora de Buenos Aires: un barrido de madrugada tiene una sola alerta, cerca de las 21 h de la noche anterior.');
  });

  it('writes dates day first, the days and months in Spanish, and the countdowns', () => {
    expect(es('Tue Dec 15')).toBe('mar. 15 dic.');
    expect(es('Today · Sun Oct 18')).toBe('Hoy · dom. 18 oct.');
    expect(es('Tue 10/20 · in 2 days')).toBe('mar. 20/10 · en 2 días');
    expect(es('Sat 12/19')).toBe('sáb. 19/12');
    expect(es('WED')).toBe('MIÉ');
    expect(es('SAT')).toBe('SÁB');
    expect(es('Swept April to November. ')).toBe('Barrido de abril a noviembre. ');
    for (const [en, s] of [['in 3 days', 'en 3 días'], ['tonight', 'esta noche'], ['tomorrow', 'mañana'], ['today', 'hoy'], ['now', 'ahora'],
      ['tomorrow night', 'mañana a la noche'], ['in 5 hr', 'en 5 h'], ['in <1 hr', 'en menos de una hora'], ['Tonight', 'Esta noche']]) expect(es(en)).toBe(s);
  });

  it('says the season off season: the verdict, the fact "In April", the schedule line and the other side', () => {
    expect(es('No sweeping until')).toBe('Sin barrido hasta');
    expect(es('April')).toBe('abril');
    expect(es('next Mon 4/5')).toBe('próximo: lun. 5/4');
    expect(es('next Wed night 3/31')).toBe('próximo: mié. 31/3 a la noche');
    expect(es('In')).toBe('En');
    expect(es('Sept')).toBe('sept.');
    expect(es('Dec')).toBe('dic.');
    expect(es('Feb')).toBe('feb.');
    expect(es('8AM to 12PM · 1st & 3rd Mon · no sweeping until April')).toBe('de 8 a 12 h · 1.º y 3.º lun. · sin barrido hasta abril');
    expect(es('No sweeping until April · next Mon 4/5')).toBe('Sin barrido hasta abril · próximo: lun. 5/4');
    expect(es('Wed night 10/7, next sweep Thu')).toBe('mié. 7/10 a la noche, próxima restricción jue.');   // only "next" before a day (", next sweep": the alert toast's)
  });

  it('names the sides and the blocks', () => {
    expect(es('Odd side · every week')).toBe('Mano impar · todas las semanas');
    expect(es('Switch to the Odd side side')).toBe('Cambiar a la mano impar');   // Buenos Aires's side names end in "side"
    expect(es('Switch to the Right side side')).toBe('Cambiar a la mano derecha');
    expect(es('Switch to the other side')).toBe('Cambiar a la otra mano');
    // the compass sides other cities have
    expect(es('Switch to the Northwest side')).toBe('Cambiar al lado noroeste');
    expect(es('North side')).toBe('Lado norte');
    expect(es('East · every week')).toBe('Este · todas las semanas');
    expect(es('500 to 555')).toBe('500 a 555');
    expect(es('2 to 300 Av. Gral Paz')).toBe('2 a 300 Av. Gral Paz');
    expect(es('· La Cachila to Av. del Libertador')).toBe('· entre La Cachila y Av. del Libertador');
    expect(es('· Corrientes to Independencia')).toBe('· entre Corrientes e Independencia');
    expect(es('1st & 3rd')).toBe('1.º y 3.º');
  });

  it('reads the page\'s sentences that carry the city\'s name', () => {
    expect(es('You\'re on Buenos Aires\'s map, ')).toBe('Estás en el mapa de Buenos Aires, ');
    expect(es('Buenos Aires open data')).toBe('Datos abiertos de Buenos Aires');
    expect(es('Buenos Aires\'s open data')).toBe('los datos abiertos de Buenos Aires');
    expect(es('Buenos Aires neighborhoods')).toBe('Barrios de Buenos Aires');
    expect(es('Buenos Aires parking map')).toBe('Mapa de estacionamiento de Buenos Aires');
    expect(es('No street-sweeping schedule here. This preview covers Buenos Aires.')).toBe('Acá no hay datos de estacionamiento. Esta vista previa cubre Buenos Aires.');
    expect(es('You\'re outside Buenos Aires, and this preview only covers Buenos Aires. Search a street or tap a curb.'))
      .toBe('Estás fuera de Buenos Aires, y esta vista previa cubre solo Buenos Aires. Buscá una calle o tocá una cuadra.');
    expect(es('~5,532 Buenos Aires blocks are swept on Mondays. The colored ones are the blocks to move off.'))
      .toBe('~5.532 cuadras de Buenos Aires tienen restricción los lunes. Las de color son las que hay que dejar libres.');
    expect(es('~312 Buenos Aires blocks are swept on Saturdays. The colored ones are the blocks to move off.'))
      .toBe('~312 cuadras de Buenos Aires tienen restricción los sábados. Las de color son las que hay que dejar libres.');
  });

  it('writes euros and pounds the Spanish way: the amount first, a decimal comma, the sign after (a city in Spain)', () => {
    expect(raw('€100')).toBe('100 €');   // the card's fine, held on one line
    expect(es('€2.50 an hour')).toBe('2,50 €/h');
    expect(es('€1.50 per hour · €15 a day')).toBe('1,50 €/h · 15 €/día');
    expect(es('€1,500')).toBe('1.500 €');
    expect(es('£80')).toBe('80 £');
    expect(es('$100')).toBe('$100');   // a peso sign where Argentina writes it
  });
  it('leaves proper names, Spanish and text it does not know alone', () => {
    for (const t of ['Av. Corrientes', 'Palermo', 'Nuñez', 'Av. del Libertador', 'Estacioná hasta', 'Prohibido estacionar',
      'Avenidas: no se puede estacionar los días hábiles de 7 a 21.', 'Some sentence CURB has not taught it.', '   ', ''])
      expect(raw(t)).toBe(t);
  });
});

describe('the language', () => {
  // a page with only the ⓘ menu's language item: what startI18n reads and writes
  const page = (stored, browser) => {
    const store = new Map(stored ? [['curbLang', stored]] : []);
    const b = { textContent: 'Español' }, s = { textContent: 'Ver el mapa en español' };
    const item = { querySelector: (q) => (q === '.im-tx b' ? b : s), onclick: null };
    const reload = vi.fn();
    vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) });
    vi.stubGlobal('navigator', { language: browser });
    vi.stubGlobal('location', { reload });
    vi.stubGlobal('document', { readyState: 'complete', documentElement: {}, body: { nodeType: 9 }, getElementById: (id) => (id === 'imLang' ? item : null) });
    vi.stubGlobal('MutationObserver', class { observe() {} });
    return { b, s, item, store, reload };
  };
  afterEach(() => vi.unstubAllGlobals());

  it('Spanish by default when nothing is stored, English only for a browser whose first language is English', () => {
    let p = page(null, 'es-AR'); startI18n([]);
    expect(document.documentElement.lang).toBe('es');
    expect(p.b.textContent).toBe('English');
    expect(p.s.textContent).toBe('See the map in English');
    for (const browser of ['pt-BR', 'fr-FR', 'it', '']) {
      page(null, browser); startI18n([]);
      expect(document.documentElement.lang, browser).toBe('es');
    }
    for (const browser of ['en-US', 'en-GB', 'en']) {
      p = page(null, browser); startI18n([]);
      expect(document.documentElement.lang, browser).toBeUndefined();
      expect(p.b.textContent).toBe('Español');
      expect(p.s.textContent).toBe('Ver el mapa en español');
    }
  });

  it('keeps the choice in curbLang, over the browser, and the menu item switches it with a reload', () => {
    let p = page('en', 'es-AR'); startI18n([]);
    expect(document.documentElement.lang).toBeUndefined();
    p.item.onclick();
    expect(p.store.get('curbLang')).toBe('es');
    expect(p.reload).toHaveBeenCalledTimes(1);
    p = page('es', 'en-US'); startI18n([]);
    expect(document.documentElement.lang).toBe('es');
    p.item.onclick();
    expect(p.store.get('curbLang')).toBe('en');
  });

  it('takes the city\'s own sentences as phrases, inside longer text', () => {
    page('es', 'es-AR');
    startI18n([['Avenues: no parking on business days from 7 to 21, and you can be towed.', 'Avenidas: prohibido estacionar en días hábiles de 7 a 21 h, y te pueden llevar la grúa.']]);
    expect(es('You\'re on Buenos Aires\'s map. Avenues: no parking on business days from 7 to 21, and you can be towed. Tap where you parked for the rules.'))
      .toBe('Estás en el mapa de Buenos Aires. Avenidas: prohibido estacionar en días hábiles de 7 a 21 h, y te pueden llevar la grúa. Tocá donde estacionaste para ver las reglas.');
  });
});

// Spain's Spanish (city.json languages 'es-ES': Barcelona; startI18n(words, 'es-ES')): the same tables in tú, "coche", "aparcar",
// "acera", "tramo", "festivo", "el Ayuntamiento", "por la noche", never Buenos Aires's voseo; the same 24 hour clock and dates.
describe('Spain\'s Spanish', () => {
  const VOSEO = /\b(auto|estacionar|estacioná|estacionaste|cuadra|cuadras|mano|manos|tocá|podés|mové|movelo|encontrá|buscá|usá|probá|mirá|abrí|abrila|elegí|agregá|mandame|mostrame|pedí|pedila|sumate|reportá|activalas|acá|feriado|feriados|rural|combi|a la noche)\b/i;
  beforeAll(() => globalThis.CURB_ES.setDialect('es-ES'));
  afterAll(() => globalThis.CURB_ES.setDialect('es'));

  it('says the page in tú, with Spain\'s words', () => {
    for (const [en, s] of [
      ['Park until', 'Aparca hasta'], ['Odd side', 'Acera impar'], ['Even side', 'Acera par'], ['Other side', 'Otra acera'], ['Other sides', 'Otras aceras'],
      ['Find your spot', 'Encuentra tu sitio'], ['Paid parking', 'Aparcamiento de pago'], ['Paid', 'De pago'], ['PAID', 'DE PAGO'], ['Free until', 'Gratis hasta'],
      ['No parking', 'Prohibido aparcar'], ['No parking, any time', 'Prohibido aparcar, siempre'], ['City holiday', 'Festivo'], ['Your car', 'Tu coche'],
      ['Share this block', 'Compartir este tramo'], ['Show me the map', 'Muéstrame el mapa'], ['Send me a test', 'Envíame una prueba'],
      ['Couldn\'t load the curbs. Pan and try again.', 'No se pudieron cargar las calles. Mueve el mapa y prueba de nuevo.'],
      ['Clear', 'Libre'], ['Soon', 'Pronto'], ['Now', 'Ahora'], ['Never', 'Nunca'], ['Any time', 'Siempre'],
      ['No data for these streets. Blank doesn\'t mean free: the posted sign wins.', 'No hay datos de estas calles. En blanco no quiere decir gratis: manda la señal.'],
    ]) { expect(es(en), en).toBe(s); expect(es(en), en).not.toMatch(VOSEO); }
  });

  it('says the sentences the page builds in Spain\'s words', () => {
    expect(es('Move by Tue 7AM')).toBe('Muévelo antes del mar. 7 h');
    expect(es('Your car: move by Tue 7AM, in 3 days. Open its side')).toBe('Tu coche: muévelo antes del mar. 7 h, en 3 días. Abre su acera');
    expect(es('Mon night 10/5 → Tue 12 to 2 AM · tomorrow night')).toBe('lun. 5/10 por la noche → mar. de 0 a 2 h · mañana por la noche');
    expect(es('No parking until 8PM')).toBe('Prohibido aparcar hasta las 20 h');
    expect(es('Odd side · no parking TUE 8AM to 8PM')).toBe('Acera impar · prohibido aparcar MAR de 8 a 20 h');
    expect(es('Switch to the Odd side side')).toBe('Cambiar a la acera impar');
    expect(es('You\'re outside Barcelona, and this map only covers Barcelona. Search a street or tap a curb.'))
      .toBe('Estás fuera de Barcelona, y este mapa solo cubre Barcelona. Busca una calle o toca un tramo.');
    expect(es('Wed Dec 16 · 7° · Tap a curb for its rules')).toBe('mié. 16 dic. · 7° · Toca un tramo para ver sus reglas');
    expect(es('47 cities, or ask for yours')).toBe('47 ciudades, o pide la tuya');
    expect(es('How parking works in Barcelona')).toBe('Cómo funciona el aparcamiento en Barcelona');
    expect(es('Barcelona parking map')).toBe('Mapa de aparcamiento de Barcelona');
    expect(es('No matching Barcelona street. Try an address like “Carrer de Mallorca, 401”.')).toBe('Ninguna calle de Barcelona coincide. Prueba con una dirección como «Carrer de Mallorca, 401».');
  });

  it('says the paid card in both dialects: the rate, the longest stay, the hours from the side\'s rules', () => {
    for (const d of ['es', 'es-ES']) {
      globalThis.CURB_ES.setDialect(d);
      expect(es('€2.50 to €3.75 an hour · 2 hours max')).toBe('De 2,50 a 3,75 €/h · máximo 2 horas');
      expect(es('€3.00 to €4.25 an hour · 1 hour max')).toBe('De 3,00 a 4,25 €/h · máximo 1 hora');
      expect(es('€2.50 an hour · 30 min max')).toBe('2,50 €/h · máximo 30 min');
      expect(es('Mon to Fri, 9AM to 8PM')).toBe('Lun. a vie., de 9 a 20 h');
      expect(es('Mon to Fri, 9AM to 8PM · Saturday, 9AM to 2PM')).toBe('Lun. a vie., de 9 a 20 h · Sábado, de 9 a 14 h');
      expect(es('Daily, 9AM to 8PM')).toBe('Todos los días, de 9 a 20 h');
    }
    globalThis.CURB_ES.setDialect('es-ES');
  });

  it('says the parking timer in both dialects (it showed in English on Spanish pages)', () => {
    for (const [en, s] of [['Parking timer', 'Temporizador'], ['Start one ▸', 'Activar ▸'], ['Start a timer', 'Activa un temporizador'],
      ['We\'ll ping you about 10 minutes before it ends', 'Te avisamos unos 10 minutos antes de que termine'], ['Paid until', 'Pagado hasta'],
      ['Timer · 2 hr 30 min', 'Temporizador · 2 h 30 min'], ['Timer · paid until', 'Temporizador · pagado hasta'], ['in 1 hr 12 min', 'en 1 h 12 min'],
      ['Pick the time your meter runs out.', 'Elige la hora a la que vence tu tique.'],
      ['Starting one here replaces your timer on Carrer de Mallorca, which ends 3:40 PM.', 'Uno nuevo aquí sustituye tu temporizador de Carrer de Mallorca, que termina 15:40 h.'],
      ['Timer moved here: ends 3:40 PM. We\'ll ping you about 10 minutes before.', 'Temporizador movido aquí: termina 15:40 h. Te avisamos unos 10 minutos antes.']]) {
      expect(es(en), en).toBe(s); expect(es(en), en).not.toMatch(VOSEO);
    }
    globalThis.CURB_ES.setDialect('es');
    expect(es('Start a timer')).toBe('Activá un temporizador');
    expect(es('Timer moved here: ends 3:40 PM. We\'ll ping you about 10 minutes before.')).toBe('Temporizador movido acá: termina 15:40 h. Te avisamos unos 10 minutos antes.');
    expect(es('Ends Wed 3:40 PM')).toBe('Termina mié. 15:40 h');
    globalThis.CURB_ES.setDialect('es-ES');
  });

  it('keeps an hour with its "las" on one line: the big head never ends on "20 h" alone', () => {
    expect(raw('Until 8PM')).toBe('Hasta las\u00a020\u00a0h');
    expect(raw('Until 1AM')).toBe('Hasta la\u00a01\u00a0h');
  });

  it('leaves Buenos Aires\'s page as it was', () => {
    globalThis.CURB_ES.setDialect('es');
    expect(es('Park until')).toBe('Estacioná hasta');
    expect(es('Odd side')).toBe('Mano impar');
    expect(es('Move by Tue 7AM')).toBe('Movelo antes del mar. 7 h');
    expect(es('Mon night 10/5')).toBe('lun. 5/10 a la noche');
    globalThis.CURB_ES.setDialect('es-ES');
  });
});
