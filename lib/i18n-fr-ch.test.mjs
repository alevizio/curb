// lib/i18n-fr.js in Switzerland's dialect ('fr-CH': Geneva): France's words, written as the Canton and the Ville de Genève write
// them ("8h–19h", no space before ":" or "?", "CHF 2.80 l’heure"), and the Blue Zone of the parking disc. France's French and
// Québec's stay exactly as they were.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

let raw, fr, setDialect;
beforeAll(async () => {
  await import('./i18n-fr.js');
  ({ fr: raw, setDialect } = globalThis.CURB_FR);
  // read with plain spaces and no word joiners; `raw` keeps them (tested below)
  fr = (...a) => raw(...a).replace(/[\u00a0\u202f]/g, ' ').replace(/\u2060/g, '');
  setDialect('fr-CH');
});
afterAll(() => setDialect());

describe('Switzerland\'s French', () => {
  it('writes the clock as Geneva does, "8h–19h", "11h30", its dash held to its hours', () => {
    expect(fr('Mon to Sat, 8AM to 7PM')).toBe('Du lun. au sam., 8h–19h');
    expect(fr('Until 7PM')).toBe('Jusqu’à 19h');
    expect(fr('Until 12AM')).toBe('Jusqu’à minuit');
    expect(fr('Mon 8AM')).toBe('lun. 8h');
    expect(fr('8 TO 19')).toBe('8H–19H');
    expect(fr('Ends 3:40 PM')).toBe('Fin à 15h40');
    expect(raw('8AM to 7PM')).toBe('8h\u2060–\u206019h');
  });
  it('says the paid card in francs as the Canton writes them, and the stay as the signs give it', () => {
    expect(fr('CHF 2.80 an hour · 1½ hours max')).toBe('CHF 2.80 l’heure · 90 minutes maximum');
    expect(raw('CHF 2.80 an hour · 1½ hours max')).toBe('CHF\u00a02.80 l’heure · 90\u00a0minutes maximum');
    expect(fr('CHF 1.50 an hour · 30 min max')).toBe('CHF 1.50 l’heure · 30 minutes maximum');
    expect(fr('CHF 1.50 an hour · 15 hours max')).toBe('CHF 1.50 l’heure · 15 heures maximum');
    expect(fr('CHF 1.50 to CHF 2.80 an hour')).toBe('De CHF 1.50 à CHF 2.80 l’heure');
    expect(fr('CHF 1.50 an hour')).toBe('CHF 1.50 l’heure');
    expect(fr('1 hour max')).toBe('1 heure maximum');
    expect(raw('CHF 40')).toBe('CHF\u00a040');
  });
  it('names the Blue Zone and its disc', () => {
    expect(['Blue Zone', 'BLUE ZONE', 'Parking disc', 'Blue Zone, with a parking disc'].map((x) => fr(x)))
      .toEqual(['Zone bleue', 'ZONE BLEUE', 'Disque de stationnement', 'Zone bleue, avec le disque']);
    expect(fr('Blue Zone', 'Free', false, true)).toBe('Zone bleue');   // a fact's label, as the other side's value
  });
  it('puts no space before ":" ";" "!" "?", as the Canton writes', () => {
    expect(fr('New here? What CURB does →')).toBe('Nouveau? Ce que fait CURB →');
    expect(fr('Copy this link:')).toBe('Copiez ce lien:');
    expect(fr('Doesn\'t match the posted sign?')).toBe('Ça ne correspond pas au panneau?');
    expect(raw('Doesn\'t match the posted sign?')).toBe('Ça ne correspond pas au panneau?');
  });
  it('keeps France\'s words: "voiture", "garé", "stationnement payant"', () => {
    expect(fr('I moved my car')).toBe('J’ai déplacé ma voiture');
    expect(fr('Paid parking')).toBe('Stationnement payant');
    expect(fr('Free until')).toBe('Gratuit jusqu’à');
    expect(fr('No parking, any time')).toBe('Stationnement interdit en permanence');
  });
});

describe('France\'s French and Québec\'s, unchanged', () => {
  it('France still writes "9 h–19 h", a space before "?", euros after the amount, and no Blue Zone', () => {
    setDialect('fr-FR');
    try {
      expect(fr('Mon to Sat, 9AM to 7PM')).toBe('Du lun. au sam., 9 h–19 h');
      expect(fr('New here? What CURB does →')).toBe('Nouveau ? Ce que fait CURB →');
      expect(fr('€3.50 an hour · 3 hours max')).toBe('3,50 €/h · 3 h maximum');
      expect(fr('Blue Zone')).toBe('Blue Zone');
    } finally { setDialect('fr-CH'); }
  });
  it('Québec still writes "8 h à 19 h" and "auto"', () => {
    setDialect();
    try {
      expect(fr('8AM to 7PM')).toBe('8 h à 19 h');
      expect(fr('move it now')).toBe('déplacez l’auto');
      expect(fr('Blue Zone')).toBe('Blue Zone');
    } finally { setDialect('fr-CH'); }
  });
});
