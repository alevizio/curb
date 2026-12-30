// lib/i18n-fr.js: the French a city page shows (Montréal), from the English the page builds.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';

let fr, raw;
// the words, read with plain spaces; `raw` keeps the no-break spaces that hold an hour and a range on one line (tested below)
beforeAll(async () => { await import('./i18n-fr.js'); raw = globalThis.CURB_FR.fr; fr = (...a) => raw(...a).replace(/\u00a0/g, ' '); });

describe('French', () => {
  it('never leaves an hour alone at the end of a line: no-break spaces in "7 h", "19 h 30" and a whole range', () => {
    expect(raw('Tue 1 to 7AM')).toBe('mar. 1\u00a0h\u00a0à\u00a07\u00a0h');
    expect(raw('Thu 7:30PM')).toBe('jeu. 19\u00a0h\u00a030');
    expect(raw('8 TO 9AM')).toBe('8\u00a0H\u00a0À\u00a09\u00a0H');
    expect(raw('dès 17 h, chaque jour')).toBe('dès 17\u00a0h, chaque jour');   // the City's own French sentences too
    expect(raw('2 hr 5 min')).toBe('2\u00a0h 5 min');
  });
  it('translates the fixed strings, keeping the spaces around them', () => {
    expect(fr('Park until')).toBe('Stationnez jusqu’à');
    expect(fr('  Show me the map ')).toBe('  Voir la carte ');
    expect(fr('Even side')).toBe('Côté pair');
  });
  it('the first sheet\'s tip of a city that calls its rule night by night, and its welcome key', () => {
    const tip = 'That\'s this curb\'s verdict. 🔔 Sweep alerts: one alert each night the City ', TIP = 'Voilà le verdict pour cette bordure. 🔔 Une alerte chaque nuit où la Ville ';
    expect(fr(`${tip}closes zone C or zone A.`)).toBe(`${TIP}ferme la zone C ou la zone A.`);
    expect(fr(`${tip}keeps the ban, after its 4 PM notice.`)).toBe(`${TIP}maintient l’interdiction, après son avis de 16 h.`);
    expect(fr('Alert set for rue des Forges. You get one alert each night the City closes zone A.')).toBe('Alerte activée pour rue des Forges. Vous recevez une alerte chaque nuit où la Ville ferme la zone A.');
    expect(fr('no parking soon')).toBe('interdit bientôt');
  });
  it('writes times on a 24 hour clock, and windows with "à"', () => {
    expect(fr('Tue 7AM')).toBe('mar. 7 h');
    expect(fr('Thu 7:30PM')).toBe('jeu. 19 h 30');
    expect(fr('12:30PM to 1:30PM · every week · in 4 days')).toBe('12 h 30 à 13 h 30 · chaque semaine · dans 4 jours');
    expect(fr('8 TO 9AM')).toBe('8 H À 9 H');
    expect(fr('Mon night 10/5 → Tue 12 to 2 AM · tonight')).toBe('lun. soir 5/10 → mar. 0 h à 2 h · ce soir');
  });
  it('reads the card\'s facts: one AM or PM for both hours, and a countdown alone', () => {
    expect(fr('Tue 7 to 8AM')).toBe('mar. 7 h à 8 h');
    expect(fr('Mon 5 to 6PM')).toBe('lun. 17 h à 18 h');
    expect(fr('Wed 7:30 to 8:30PM')).toBe('mer. 19 h 30 à 20 h 30');
    expect(fr('Thu 11:30AM to 12:30PM')).toBe('jeu. 11 h 30 à 12 h 30');
    expect(fr('8AM TO 12PM')).toBe('8 H À 12 H');
    expect(fr('6 days')).toBe('6 jours');
    expect(fr('21 hr')).toBe('21 h');
    expect(fr('<1 hr')).toBe('moins d’une heure');
    expect(fr('2 hr 5 min')).toBe('2 h 5 min');
    expect(fr('12 min')).toBe('12 min');
    for (const [en, f] of [['Sweeps', 'Nettoyage'], ['In', 'Dans'], ['When', 'Quand'], ['Ends in', 'Fin dans'], ['Other sides', 'Autres côtés'],
      ['Schedule', 'Horaire'], [' Share this block', ' Partager ce tronçon']]) expect(fr(en)).toBe(f);
  });
  it('reads the bottom bar and the menu\'s Android item', () => {
    expect(fr('Any day')).toBe('Tous les jours');
    expect(fr('Wed Nov 11 · 35° · Tap a curb for its rules')).toBe('mer. 11 nov. · 35° · Touchez une bordure pour voir ses règles');
    expect(fr('Android beta')).toBe('Android bêta');
    expect(fr('Join on Google Play')).toBe('S’inscrire sur Google Play');
  });
  it('reads a sweep that ends at midnight, and the data notes\' line about alerts', () => {
    expect(fr('Thu 7PM to 12AM')).toBe('jeu. 19 h à 0 h');
    expect(fr('7PM TO 12AM')).toBe('19 H À 0 H');
    expect(fr('The City\'s notes. Sweep alerts and calendar reminders run on Montréal time: an overnight sweep gets one alert around 9 PM the evening before.'))
      .toBe('The City\'s notes. Les alertes et les rappels du calendrier suivent l’heure de Montréal : un nettoyage de nuit donne une seule alerte, vers 21 h la veille.');
  });
  it('writes dates day first, and the days and months in French', () => {
    expect(fr('Today · Sun Oct 18')).toBe('Aujourd’hui · dim. 18 oct.');
    expect(fr('Tue 10/20 · in 2 days')).toBe('mar. 20/10 · dans 2 jours');
    expect(fr('WED')).toBe('MER');
    expect(fr('Swept April to November. ')).toBe('Nettoyage d’avril à novembre. ');
  });
  it('says the season off season: the verdict, the fact "In April", the schedule line and the other side', () => {
    expect(fr('No sweeping until')).toBe('Pas de nettoyage avant');
    expect(fr('April')).toBe('avril');
    expect(fr('next Mon 4/5')).toBe('prochain : lun. 5/4');
    expect(fr('next Wed night 3/31')).toBe('prochain : mer. soir 31/3');
    expect(fr('In', 'April')).toBe('En');
    expect(fr('In', 'avril')).toBe('En');
    expect(fr('In', '126 days')).toBe('Dans');
    // the facts' short months (2026-12-01): "IN Sept" over "OTHER SIDE Dec"
    expect(fr('Sept')).toBe('sept.');
    expect(fr('Dec')).toBe('déc.');
    expect(fr('Feb')).toBe('févr.');
    expect(fr('In', 'Sept')).toBe('En');
    expect(fr('In', 'déc.')).toBe('En');
    expect(fr('8AM to 12PM · 1st & 3rd Mon · no sweeping until April')).toBe('8 h à 12 h · 1re et 3e lun. · pas de nettoyage avant avril');
    expect(fr('No sweeping until April · next Mon 4/5')).toBe('Pas de nettoyage avant avril · prochain : lun. 5/4');
    expect(fr('Wed night 10/7, next sweep Thu')).toBe('mer. soir 7/10, prochain nettoyage jeu.');   // only "next" before a day (", next sweep": the alert toast's)
  });
  it('names the sides and the blocks', () => {
    expect(fr('East · every week')).toBe('Est · chaque semaine');
    expect(fr('Switch to the Northwest side')).toBe('Passer au côté nord-ouest');
    expect(fr('500 to 555')).toBe('500 à 555');
    expect(fr('· rue De Saint-Vallier to avenue De Chateaubriand')).toBe('· rue De Saint-Vallier à avenue De Chateaubriand');
    expect(fr('1st & 3rd')).toBe('1re et 3e');
  });
  it('writes euros and pounds the French way: the amount first, a decimal comma, the sign after (a city in France)', () => {
    expect(raw('€135')).toBe('135 €');   // the card's fine, held on one line
    expect(fr('€2.50 an hour')).toBe('2,50 €/h');
    expect(fr('€1.50 per hour · €15 a day')).toBe('1,50 €/h · 15 €/jour');
    expect(fr('£1,200')).toBe('1 200 £');
    expect(fr('Usually a €35 ticket.')).toBe('Usually a 35 € ticket.');   // inside a sentence the city hasn't put in French
    expect(fr('$130')).toBe('$130');   // the Québec pages' dollars, as before
  });
  it('leaves proper names and French alone', () => {
    expect(fr('rue Saint-Denis')).toBe('rue Saint-Denis');
    expect(fr('Rosemont–La Petite-Patrie')).toBe('Rosemont–La Petite-Patrie');
    expect(fr('Stationnez jusqu’à')).toBe('Stationnez jusqu’à');
  });
});

describe('the language', () => {
  // a page with only the ⓘ menu's language item: what startI18n reads and writes
  const page = (stored, browser) => {
    const store = new Map(stored ? [['curbLang', stored]] : []);
    const b = { textContent: 'Français' }, s = { textContent: 'Voir la carte en français' };
    const item = { querySelector: (q) => (q === '.im-tx b' ? b : s), onclick: null };
    const reload = vi.fn();
    vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) });
    vi.stubGlobal('navigator', { language: browser });
    vi.stubGlobal('location', { reload });
    vi.stubGlobal('document', { readyState: 'complete', documentElement: {}, body: { nodeType: 9 }, getElementById: (id) => (id === 'imLang' ? item : null) });
    vi.stubGlobal('MutationObserver', class { observe() {} });
    return { b, s, item, store, reload };
  };
  const start = () => globalThis.CURB_FR.startI18n([]);
  afterEach(() => vi.unstubAllGlobals());

  it('French by default when nothing is stored, English only for a browser whose first language is English', () => {
    let p = page(null, 'fr-CA'); start();
    expect(document.documentElement.lang).toBe('fr');
    expect(p.b.textContent).toBe('English');
    expect(p.s.textContent).toBe('See the map in English');
    for (const browser of ['es-MX', 'ar', 'pt-BR', '']) {
      page(null, browser); start();
      expect(document.documentElement.lang, browser).toBe('fr');
    }
    for (const browser of ['en-US', 'en-CA', 'en']) {
      p = page(null, browser); start();
      expect(document.documentElement.lang, browser).toBeUndefined();
      expect(p.b.textContent).toBe('Français');
      expect(p.s.textContent).toBe('Voir la carte en français');
    }
  });

  it('keeps the choice in curbLang, over the browser, and the menu item switches it with a reload', () => {
    let p = page('en', 'fr-CA'); start();
    expect(document.documentElement.lang).toBeUndefined();
    p.item.onclick();
    expect(p.store.get('curbLang')).toBe('fr');
    expect(p.reload).toHaveBeenCalledTimes(1);
    p = page('fr', 'en-US'); start();
    expect(document.documentElement.lang).toBe('fr');
    p.item.onclick();
    expect(p.store.get('curbLang')).toBe('en');
  });
});
