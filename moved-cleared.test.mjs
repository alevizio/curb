// "I moved my car" from the car's own watch (the iPhone app's Save Parking Spot, which the tap clears: `cleared`), in every language
// CURB speaks: the answer the push puts in its place (api/_moved.js movedAnswer, lib/notify-core.js movedCopy), in the language of
// the page the tap came from, and the page banner's (index.html movedWords) as the page's language layer reads it, written as the
// banner writes it, its last word held on its line by a no-break space ("where you park&nbsp;next."): until 2026-12-18 the French,
// Spanish, Swedish and Italian layers looked their words up only without one, so those pages showed it in English. British and
// Australian English keep the words. No city speaks Brazil's Portuguese or Czech yet; Switzerland's German is Basel's, a stand-in here
// (lib/fixtures/city-swiss-german.mjs) while Basel stays on its branch.
import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import './lib/fixtures/city-buenos-aires.mjs';   // Buenos Aires's config (Argentina's Spanish), while its data stays out of the repo
import './lib/fixtures/city-swiss-german.mjs';   // a Swiss German city (Basel's id, Geneva's facts) while Basel stays on its branch
import { movedAnswer } from './api/_moved.js';
import './lib/i18n-fr.js';
import './lib/i18n-es.js';
import './lib/i18n-sv.js';
import './lib/i18n-it.js';
import './lib/i18n-da.js';
import './lib/i18n-nl.js';
import './lib/i18n-pt.js';
import './lib/i18n-gb.js';
import './lib/i18n-de.js';

const { CURB_FR, CURB_ES, CURB_SV, CURB_IT, CURB_DA, CURB_NL, CURB_PT, CURB_GB, CURB_DE } = globalThis;
afterAll(() => { CURB_FR.setDialect(); CURB_ES.setDialect(); });

// the banner's answer (index.html movedWords), written as paintMoved writes it
const HTML = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const from = HTML.indexOf('function movedWords(');
const g = {}; vm.createContext(g); vm.runInContext(HTML.slice(from, HTML.indexOf('\n}', from) + 2), g);
const BANNER = g.movedWords('cleared', { corridor: 'Main St', blockside: 'North' }, 0, null).replace(/ (\S+)$/, '\u00a0$1');
const plain = (s) => s.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2060/g, '');

// [language, the watch's city, the page's language (what the tap sends), the push's words, how the page's layer reads the banner]
const LANGS = [
  ['English', 'sf', undefined, ['Parking spot cleared', 'CURB will alert you where you park next.'], (t) => t],
  ['British English (Camden)', 'camden', undefined, ['Parking spot cleared', 'CURB will alert you where you park next.'], (t) => CURB_GB.gb(t)],
  ['Australian English (Brisbane)', 'brisbane', undefined, ['Parking spot cleared', 'CURB will alert you where you park next.'], (t) => CURB_GB.au(t)],
  ['Québec\'s French (Montréal)', 'montreal', 'fr', ['Stationnement effacé', 'CURB vous alertera là où vous vous stationnerez la prochaine fois.'], (t) => (CURB_FR.setDialect(), CURB_FR.fr(t))],
  ['France\'s French (Paris)', 'paris', 'fr', ['Place effacée', 'CURB vous alertera là où vous vous garerez la prochaine fois.'], (t) => (CURB_FR.setDialect('fr-FR'), CURB_FR.fr(t))],
  ['Switzerland\'s French (Geneva)', 'geneva', 'fr', ['Place effacée', 'CURB vous alertera là où vous vous garerez la prochaine fois.'], (t) => (CURB_FR.setDialect('fr-CH'), CURB_FR.fr(t))],
  ['Argentina\'s Spanish (Buenos Aires)', 'buenos-aires', 'es', ['Lugar borrado', 'CURB te va a avisar donde estaciones la próxima vez.'], (t) => (CURB_ES.setDialect(), CURB_ES.es(t))],
  ['Spain\'s Spanish (Barcelona)', 'barcelona', 'es', ['Sitio borrado', 'CURB te avisará donde aparques la próxima vez.'], (t) => (CURB_ES.setDialect('es-ES'), CURB_ES.es(t))],
  ['Swedish (Stockholm)', 'stockholm', 'sv', ['Parkeringsplatsen borttagen', 'CURB aviserar dig där du parkerar nästa gång.'], (t) => CURB_SV.sv(t)],
  ['Italian (Florence)', 'florence', 'it', ['Posto cancellato', 'CURB ti avviserà dove parcheggi la prossima volta.'], (t) => CURB_IT.it(t)],
  ['Danish (Copenhagen)', 'copenhagen', 'da', ['Parkeringen er fjernet', 'CURB minder dig om det, hvor du parkerer næste gang.'], (t) => CURB_DA.da(t)],
  ['Dutch (Amsterdam)', 'amsterdam', 'nl', ['Parkeerplek gewist', 'CURB waarschuwt je waar je de volgende keer parkeert.'], (t) => CURB_NL.nl(t)],
  ['Belgium\'s Dutch (Gent)', 'gent', 'nl', ['Parkeerplek gewist', 'CURB waarschuwt je waar je de volgende keer parkeert.'], (t) => CURB_NL.nl(t, { be: true })],
  ['Portugal\'s Portuguese (Lisbon)', 'lisbon', 'pt', ['Lugar apagado', 'O CURB avisa-o onde estacionar da próxima vez.'], (t) => CURB_PT.pt(t)],
  ['Switzerland\'s German (Basel)', 'basel', 'de', ['Parkplatz gelöscht', 'CURB benachrichtigt dich dort, wo du als Nächstes parkierst.'], (t) => CURB_DE.de(t)],
  ['Austria\'s German (Vienna)', 'vienna', 'de', ['Parkplatz gelöscht', 'CURB benachrichtigt Sie dort, wo Sie als Nächstes parken.'], (t) => CURB_DE.de(t, { dialect: 'de-AT' })],
];
// the page banner's words, by language (the push's, in a sentence; Swedish says "är borttagen" there)
const PAGE = {
  'France\'s French (Paris)': 'Place effacée. CURB vous alertera là où vous vous garerez la prochaine fois.',
  'Switzerland\'s French (Geneva)': 'Place effacée. CURB vous alertera là où vous vous garerez la prochaine fois.',
  'Argentina\'s Spanish (Buenos Aires)': 'Lugar borrado. CURB te va a avisar donde estaciones la próxima vez.',
  'Spain\'s Spanish (Barcelona)': 'Sitio borrado. CURB te avisará donde aparques la próxima vez.',
  'Swedish (Stockholm)': 'Parkeringsplatsen är borttagen. CURB aviserar dig där du parkerar nästa gång.',
  'Italian (Florence)': 'Posto cancellato. CURB ti avviserà dove parcheggi la prossima volta.',
  'Danish (Copenhagen)': 'Parkeringen er fjernet. CURB minder dig om det, hvor du parkerer næste gang.',
  'Dutch (Amsterdam)': 'Parkeerplek gewist. CURB waarschuwt je waar je de volgende keer parkeert.',
  'Belgium\'s Dutch (Gent)': 'Parkeerplek gewist. CURB waarschuwt je waar je de volgende keer parkeert.',
  'Portugal\'s Portuguese (Lisbon)': 'Lugar apagado. O CURB avisa-o onde estacionar da próxima vez.',
};

describe('"I moved my car" clears the car\'s own watch: its answer in every language CURB speaks', () => {
  it('the banner writes it with its last word held on its line', () => {
    expect(BANNER).toBe('Parking spot cleared. CURB will alert you where you park\u00a0next.');
  });
  for (const [lang, city, pageLang, [title, body], read] of LANGS) {
    it(`${lang}: the push's words, from a tap on a page in that language`, () => {
      const r = movedAnswer({ state: 'cleared', spot: { city, cnn: '1', sideKey: 'L', corridor: 'Main St', blockside: 'North' } }, Date.now(), pageLang);
      expect(r).toEqual({ code: 200, body: { ok: true, state: 'cleared', title, body } });
    });
    if (read) it(`${lang}: the page's banner, as its language layer reads it`, () => {
      expect(plain(read(BANNER))).toBe(PAGE[lang] || `${title}. ${body}`);
    });
  }
  it('the push follows the watch\'s language when the tap names none (the push\'s own button)', () => {
    const r = movedAnswer({ state: 'cleared', spot: { city: 'lisbon', cnn: '1', sideKey: 'L', lang: 'pt' } }, Date.now());
    expect(r.body).toMatchObject({ title: 'Lugar apagado', body: 'O CURB avisa-o onde estacionar da próxima vez.' });
  });
});

// "You're set." and "Got it. No more alerts for … this sweep." when no sweep follows, and an Undo's "Undone. Alerts stay on for
// Main St (North side).": the banner holds their last word on its line too ("You're&nbsp;set.", "this&nbsp;sweep.",
// "North&nbsp;side)."), and until 2026-12-20 every layer here matched them, or the Undo's side, only with a plain space there, so
// those pages showed them in English (with a next sweep, the date's last word takes the no-break space and they read). Québec's
// French had none of the banner's words until then; the push had them (lib/notify-core.js movedCopyFr).
describe('"I moved my car" when no sweep follows, and its Undo: the answers in the page\'s language', () => {
  const tie = (s) => s.replace(/ (\S+)$/, '\u00a0$1');   // as paintMoved writes it
  const block = { corridor: 'Main St', blockside: 'North side' };
  const answers = [g.movedWords('muted', block, 0, null), g.movedWords('muted', block, 1, null), g.movedWords('unmuted', block, 0, null)];
  it('the banner writes them with their last word held on its line', () => {
    expect(answers.map(tie)).toEqual(["You're\u00a0set.", 'Got it. No more alerts for Main St (North side) this\u00a0sweep.', 'Undone. Alerts stay on for Main St (North\u00a0side).']);
  });
  for (const [lang, , , , read] of LANGS) {
    if (!read || /English/.test(lang)) continue;
    it(`${lang}: the banner reads them as it reads them with a plain space, never in English`, () => {
      for (const a of answers) {
        const out = plain(read(tie(a)));
        expect(out).toBe(plain(read(a)));
        expect(out).not.toMatch(/You're|Got it|this sweep|Undone|Alerts stay|North side/);
      }
    });
  }
});
