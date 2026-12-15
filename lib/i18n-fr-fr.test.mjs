// lib/i18n-fr.js in France's dialect ('fr-FR': Strasbourg, Rennes, Paris): the French a city page in France shows, from the
// English the page builds. Québec's French (Montréal) is the default and stays exactly as it was.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

let raw, fr, setDialect;
const QUEBEC = /\b(auto|autos|stationné|stationnée|bordure|bordures|balai|balais|achève|C’est beau)\b/;
beforeAll(async () => {
  await import('./i18n-fr.js');
  ({ fr: raw, setDialect } = globalThis.CURB_FR);
  // read with plain spaces and no word joiners; `raw` keeps them (tested below)
  fr = (...a) => raw(...a).replace(/[  ]/g, ' ').replace(/⁠/g, '');
  setDialect('fr-FR');
});
afterAll(() => setDialect());

describe('France\'s French', () => {
  it('writes the 24 hour clock as French signs do, "9 h–19 h", its dash and hours held together', () => {
    expect(fr('Mon to Sat, 9AM to 7PM')).toBe('Du lun. au sam., 9 h–19 h');
    expect(fr('Mon to Sat, 9AM to 12PM, 2PM to 7PM')).toBe('Du lun. au sam., 9 h–12 h, 14 h–19 h');
    expect(fr('Tue 12/15, 7AM to 8PM')).toBe('mar. 15/12, 7 h–20 h');
    expect(fr('9 TO 19')).toBe('9 H–19 H');
    expect(fr('MON 7AM TO 8PM')).toBe('LUN 7 H–20 H');
    expect(fr('Until 7PM')).toBe('Jusqu’à 19 h');
    expect(fr('Until 12AM')).toBe('Jusqu’à minuit');
    expect(fr('Tue 12 to 2 AM')).toBe('mar. 0 h–2 h');
    expect(raw('9AM to 7PM')).toBe('9 h⁠–⁠19 h');
  });
  it('says the paid card\'s price, hours and zone the French way, money with the sign after', () => {
    expect(fr('€2.40 to €14.40 an hour · 4 hours max')).toBe('De 2,40 à 14,40 €/h · 4 h maximum');
    expect(fr('€3.50 an hour · 3 hours max')).toBe('3,50 €/h · 3 h maximum');
    expect(fr('€35')).toBe('35 €');
    expect(raw('€35')).toBe('35 €');
    expect(fr('Paid parking')).toBe('Stationnement payant');
    expect(fr('Free until')).toBe('Gratuit jusqu’à');
    expect(fr('PAID')).toBe('PAYANT');
    expect(fr('No parking, any time')).toBe('Stationnement interdit en permanence');
    expect(fr('Mon to Sat')).toBe('Du lun. au sam.');
  });
  it('says "voiture" and "garé", never Québec\'s words', () => {
    for (const en of ['Tap locate, search a street, or tap the map where you parked.', 'move it now', 'Share where I parked', 'I moved my car',
      'Tap the curb where you parked, then', 'Your curbs', 'Couldn\'t load the curbs. Pan and try again.', 'Your car: move by Tue 7AM, in 3 days. Open its side',
      'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.', 'Van', 'Surf wagon']) {
      expect(fr(en), en).not.toMatch(QUEBEC);
      expect(fr(en), en).not.toBe(en);
    }
    expect(fr('I moved my car')).toBe('J’ai déplacé ma voiture');
    expect(fr('Share where I parked')).toBe('Partager où je suis garé');
  });
  it('puts a no-break space before ":" and a narrow one before "?", and inside « »', () => {
    expect(raw('Doesn\'t match the posted sign?')).toBe('Ça ne correspond pas au panneau ?');
    expect(raw('New here? What CURB does →')).toBe('Nouveau ? Ce que fait CURB →');
    expect(raw('Your car: move by Tue 7AM, in 3 days. Open its side')).toMatch(/^Votre voiture : /);
    expect(fr('No matching Paris street. Try an address like “1 Rue de Rivoli”.')).toBe('Aucune rue de Paris ne correspond. Essayez une adresse comme « 1 Rue de Rivoli ».');
  });
  it('reads the page\'s sentences with the city\'s name', () => {
    expect(fr('You\'re on Strasbourg\'s map,')).toBe('Vous êtes sur la carte de Strasbourg,');
    expect(fr('Strasbourg parking map')).toBe('Carte du stationnement à Strasbourg');
    expect(fr('How parking works in Paris')).toBe('Le stationnement à Paris');
    expect(fr('Paris\'s open data')).toBe('les données ouvertes de Paris');
    expect(fr('No data for these streets. Blank doesn\'t mean free: the posted sign wins.')).toBe('Pas de données pour ces rues. Sans couleur ne veut pas dire gratuit : le panneau sur place a raison.');
  });
  it('words a side by its house numbers, and the moved banner, timer and share texts', () => {
    expect(fr('Odd side')).toBe('Côté impair');
    expect(fr('Switch to the Even side')).toBe('Passer au côté pair');
    expect(fr('Odd side · no parking MON 7AM TO 8PM')).toBe('Côté impair · stationnement interdit LUN 7 H–20 H');
    expect(fr('Got it. No more alerts for Rue de Rivoli (Odd side) this sweep. Next sweep: Tue 12/15, 7AM to 8PM.'))
      .toBe('C’est noté. Plus d’alerte cette fois-ci pour Rue de Rivoli (côté impair). Prochaine restriction : mar. 15/12, 7 h–20 h.');
    expect(fr('Timer set: ends 3:40 PM. We\'ll ping you about 10 minutes before.')).toBe('Minuteur lancé : fin à 15 h 40. Une alerte environ 10 minutes avant.');
    expect(fr('I parked on Rue de Rivoli (Rue A to Rue B), Odd side side. Next sweep Tue 12/15, 7AM to 8PM.'))
      .toBe('Je suis garé ici : Rue de Rivoli (entre Rue A et Rue B), côté impair. Prochaine restriction : mar. 15/12, 7 h–20 h.');
    expect(fr('🧹 Move car: street sweeping (Rue de Rivoli)')).toBe('🚗 Déplacer la voiture : Rue de Rivoli');
    expect(fr('7AM to 8PM · no parking · now')).toBe('7 h–20 h · stationnement interdit · en ce moment');
  });
});

describe('Québec\'s French stays as it was', () => {
  it('reads Montréal\'s words with the default dialect, byte for byte', () => {
    setDialect();
    try {
      expect(raw('Tue 1 to 7AM')).toBe('mar. 1 h à 7 h');
      expect(raw('8 TO 9AM')).toBe('8 H À 9 H');
      expect(raw('Park until')).toBe('Stationnez jusqu’à');
      expect(raw('move it now')).toBe('déplacez l’auto');
      expect(raw('New here? What CURB does →')).toBe('Nouveau? Ce que fait CURB →');
      expect(raw('Your curbs')).toBe('Vos bordures');
      expect(raw('€135')).toBe('135\u00a0€');
      expect(raw('Paid parking')).toBe('Paid parking');   // Montréal shows no paid side: its layer never had these words
    } finally { setDialect('fr-FR'); }
  });
});
