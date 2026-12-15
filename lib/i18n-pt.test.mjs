// lib/i18n-pt.js: the Portuguese a city page shows (Lisbon, Portugal's 'pt-PT'), from the English the page builds, its readable
// pages, and the dialect mechanism Brazil's Portuguese ('pt-BR') will use.
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';

let pt, raw;
// the words with plain spaces and no word joiners; `raw` keeps the no-break spaces and joiners that hold "0,85 €" and "9h–19h" together
beforeAll(async () => {
  await import('./i18n-pt.js');
  raw = globalThis.CURB_PT.pt;
  pt = (t, o) => raw(t, o).replace(/ /g, ' ').replace(/⁠/g, '');
});

describe('Portugal\'s Portuguese', () => {
  it('translates the fixed strings, keeping the spaces around them', () => {
    expect(pt('Park until')).toBe('Estacione até');
    expect(pt('  Show me the map ')).toBe('  Ver o mapa ');
    expect(pt('Other side')).toBe('Outro lado');
    expect(pt('Sweep alerts')).toBe('Alertas');
    expect(pt('Paid parking')).toBe('Estacionamento pago');
    expect(pt('Permit holders only')).toBe('Só residentes');
    expect(pt('PERMIT HOLDERS')).toBe('RESIDENTES');
    // a curb paid by day and residents' at night, outside its paid hours (city-page.mjs's mixed edits): the verdict over the next
    // paid hours, the other side's line and the hover card, and a street page's words for it
    expect(pt('Permit holders only until')).toBe('Só residentes até');
    expect(pt('Permit holders only until Mon 9AM')).toBe('Só residentes até seg. 9h');
    expect(pt('Park until Sat 7PM')).toBe('Estacione até sáb. 19h');   // a free hour, before the residents' night
    expect(pt('Paid Mon to Fri 9 AM to 7 PM; permit holders only the rest of the time')).toBe('Pago seg. a sex. 9h–19h; só residentes no resto do tempo');
    expect(pt('No parking', { fact: true })).toBe('Proibido');
    expect(pt('Fine')).toBe('Coima');
    expect(pt('I moved my car')).toBe('Já mudei o carro');
    expect(pt('Add to Home Screen')).toBe('Adicionar ao ecrã principal');
  });
  it('writes the paid card as Portugal writes money and hours: "0,85 €/hora", "9h–19h", the tariff and the zone', () => {
    expect(pt('€0.85 an hour · 4 hours max')).toBe('0,85 €/hora · máximo 4 horas');
    expect(pt('€1.25 to €1.70 an hour · 2 hours max')).toBe('De 1,25 a 1,70 €/hora · máximo 2 horas');
    expect(pt('Mon to Fri, 9AM to 7PM · Saturday, 9AM to 1PM')).toBe('Seg. a sex., 9h–19h · sábado, 9h–13h');
    expect(pt('Mon to Fri, 9AM to 1AM')).toBe('Seg. a sex., 9h–1h');
    expect(pt('Brown tariff · zone 015')).toBe('Tarifa castanha · zona 015');
    expect(pt('Green tariff, daily ticket: €2.15 a day · zone 07D')).toBe('Tarifa verde, bilhete diário: 2,15 €/dia · zona 07D');
    expect(pt('9 TO 19')).toBe('9H–19H');
    expect(raw('€0.85 an hour')).toBe('0,85 €/hora');   // the amount never parts from its sign
    expect(raw('Mon to Fri, 9AM to 7PM')).toBe('Seg. a sex., 9h⁠–⁠19h');   // nor a window from its dash
  });
  it('the verdict, countdowns and dates: "até às 19h", "até à 1h", day first', () => {
    expect(pt('Until 7PM')).toBe('Até às 19h');
    expect(pt('Until 1AM')).toBe('Até à 1h');
    expect(pt('Until midnight')).toBe('Até à meia-noite');
    expect(pt('Free until')).toBe('Gratuito até');
    expect(pt('Mon 9AM')).toBe('seg. 9h');
    expect(pt('Tue Dec 15')).toBe('ter. 15 dez.');
    expect(pt('Tue 12/15')).toBe('ter. 15/12');
    expect(pt('in 3 hr')).toBe('daqui a 3 h');
    expect(pt('in 6 days')).toBe('daqui a 6 dias');
    expect(pt('Wed Nov 11 · 7° · Tap a curb for its rules')).toBe('qua. 11 nov. · 7° · Toque num lado da rua para ver as regras');
  });
  it('sides, streets and the city\'s sentences', () => {
    expect(pt('North side')).toBe('Lado norte');
    expect(pt('Switch to the Southeast side side')).toBe('Mudar para o lado sudeste');
    expect(pt('· Rua Castilho to Rua Braamcamp')).toBe('· entre Rua Castilho e Rua Braamcamp');
    expect(pt('At Largo do Rato')).toBe('Junto ao Largo do Rato');
    expect(pt('Lisbon parking map')).toBe('Mapa de estacionamento de Lisbon');   // the page adds its name as a phrase (Lisboa)
    expect(pt('Neighborhoods', { hood: 'freguesia' })).toBe('Freguesias');
    expect(pt('Parking rules by Lisboa neighborhood', { hood: 'freguesia' })).toBe('Regras de estacionamento em Lisboa, por freguesia');
    expect(pt('No data for these streets. Blank doesn\'t mean free: the posted sign wins.')).toBe('Não há dados para estas ruas. Em branco não quer dizer gratuito: o sinal na rua prevalece.');
    expect(pt('Data: EMEL\'s open data')).toBe('Dados: os dados abertos da EMEL');
  });
  it('words the texts that leave the page: the share sheet, a calendar event, the timer', () => {
    expect(pt('🧹 Move car: street sweeping (Rua Castilho)')).toBe('🧹 Mudar o carro: restrição (Rua Castilho)');
    expect(pt('Move your car in 30 min')).toBe('Mude o carro daqui a 30 min');
    expect(pt('Timer set: ends 3:40 PM. We\'ll ping you about 10 minutes before.')).toBe('Temporizador ativado: acaba às 15h40. Avisamo-lo cerca de 10 minutos antes.');
    expect(globalThis.CURB_PT.text('Block:')).toBe('Block:');   // English while the page is English
  });
  it('names Portugal\'s holidays', () => {
    expect(pt('St Anthony\'s Day')).toBe('Santo António');
    expect(pt('Corpus Christi')).toBe('Corpo de Deus');
    expect(pt('Restoration of Independence')).toBe('Restauração da Independência');
  });
});

describe('the dialects', () => {
  it('Brazil\'s words over the same tables, Portugal\'s untouched', () => {
    expect(pt('Add to Home Screen', { dialect: 'pt-BR' })).toBe('Adicionar à tela de início');
    expect(pt('Link copied.', { dialect: 'pt-BR' })).toBe('Link copiado.');
    expect(pt('Share this block', { dialect: 'pt-BR' })).toBe('Compartilhar esta quadra');
    expect(pt('Saving…', { dialect: 'pt-BR' })).toBe('Salvando…');
    expect(pt('Share this block')).toBe('Partilhar este troço');
    expect(pt('Saving…')).toBe('A guardar…');
  });
});

// The about page and the street pages of Lisbon, as scripts/cities/city-pages.mjs and city-hoods.mjs will write them at launch, read in
// Portuguese text by text as the page's layer reads them: nothing English left that a person reads
describe('Lisbon\'s readable pages in Portuguese', () => {
  // (a word boundary that knows Portuguese letters: the "For" of "Forças Armadas" is no English word)
  const ENGLISH = /(?<!\p{L})(the|and|you|your|to|of|for|with|street|streets|sweeps?|sweeping|curbs?|blocks?|alerts?|map|tap|park|parking|paid|until|next|night|every|weeks?|days?|AM|PM|open|free|not|holidays?|ticket|move|car|rules?|neighborhoods?|cities|built|other|this|that|here|when|where|what|how|is|are|it|from|by|license|fetched|only|permit|holders|any|time|tariff|zone|hours?|max)(?!\p{L})/iu;
  const ALLOWED = /^(CURB|OpenStreetMap|Protomaps|ODbL 1\.0|GitHub|In English|MIT|San Francisco|Instagram|EMEL|Boletim Municipal)$/;
  const texts = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').split(/<[^>]+>/)
    .map((t) => t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t\r\n]+/g, ' ').trim()).filter(Boolean);
  const read = (t) => (/ \| CURB$/.test(t) ? pt(t.replace(/ \| CURB$/, ''), { hood: 'freguesia' }) + ' | CURB' : pt(t, { hood: 'freguesia' }));
  const leftovers = (html) => texts(html).map(read).filter((t) => ENGLISH.test(t.replace(/\bCURB\b|\bCC BY(-SA)?\b/g, '').replace(/https?:\/\/\S+|curb\.guide\S*/g, '')) && !ALLOWED.test(t));
  it('about, the street index and a street page: every text reads Portuguese', async () => {
    if (!fs.existsSync(new URL('../data/lisbon/city.json', import.meta.url))) return;   // the data isn't built here
    const { cityFacts, aboutPage, portugueseOf } = await import('../scripts/cities/city-pages.mjs');
    const { buildCity } = await import('../scripts/cities/city-hoods.mjs');
    const p = portugueseOf('lisbon');
    expect(p).toMatchObject({ dialect: 'pt-PT', hood: 'freguesia' });
    globalThis.CURB_PT.addPhrases(p.words);
    const about = aboutPage(cityFacts('lisbon'));
    expect(about).toContain('/lib/i18n-pt.js?v=');   // the page loads the layer, in Portugal's dialect
    expect(about).toContain('"dialect":"pt-PT"');
    expect(leftovers(about)).toEqual([]);
    const pages = buildCity('lisbon').files;
    expect(leftovers(pages.get('index.html'))).toEqual([]);
    expect(leftovers(pages.get('avenidas-novas.html'))).toEqual([]);
  }, 60000);
});
