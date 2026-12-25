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
    expect(pt('Add to Home Screen', { dialect: 'pt-BR' })).toBe('Adicionar à Tela de Início');   // the iPhone's own words in Brazil
    expect(pt('Link copied.', { dialect: 'pt-BR' })).toBe('Link copiado.');
    expect(pt('Share this block', { dialect: 'pt-BR' })).toBe('Compartilhar esta quadra');
    expect(pt('Saving…', { dialect: 'pt-BR' })).toBe('Salvando…');
    expect(pt('Share this block')).toBe('Partilhar este troço');
    expect(pt('Saving…')).toBe('A guardar…');
  });
});

// Brazil's Portuguese ('pt-BR': São Paulo): CET's and São Paulo's words (vaga, quadra, placa, multa, guinchado, "Tire o carro"),
// "você" where a pronoun is needed, a possessive without its article, reais as Brazil writes them; Portugal's words never change
describe('Brazil\'s Portuguese', () => {
  const br = (t, o = {}) => pt(t, { dialect: 'pt-BR', ...o });
  it('the words that differ, their articles with them', () => {
    expect(br('Find your spot')).toBe('Encontre sua vaga');
    expect(br('Your curbs')).toBe('Suas vagas');
    expect(br('Block:')).toBe('Quadra:');
    expect(br('No swept curb within 80 m. Tap your block on the map.')).toBe('Não há nenhum lado de rua no mapa a menos de 80 m. Toque na sua quadra no mapa.');
    expect(br('Fine')).toBe('Multa');
    // outside a Zona Azul side's paid hours, the plate's word (city.json followSign, owner pick 2026-12-19, "Follow the plate")
    expect(br('Posted sign')).toBe('Siga a placa');
    expect(br('Outside the paid hours')).toBe('Fora do horário pago');
    expect(br('see posted sign')).toBe('ver a placa');
    expect(raw('Paid Mon to Fri 7 AM to 4 PM; Sat 7 AM to 1 PM; No parking Mon to Fri 5 to 8 PM; other hours: follow the posted sign', { dialect: 'pt-BR' }).replace(/\u2060/g, ''))
      .toBe('Pago seg. a sex. 7h–16h; sáb. 7h–13h; proibido estacionar seg. a sex. 17h–20h; outras horas: siga a placa');
    expect([br('The'), br('posted sign'), br('wins. Temporary signs & holidays override.')].join(' ')).toBe('A placa na rua prevalece. As placas temporárias e os feriados têm prioridade.');
    expect(br('No data for these streets. Blank doesn\'t mean free: the posted sign wins.')).toBe('Não há dados para estas ruas. Em branco não quer dizer gratuito: a placa na rua prevalece.');
    expect(br('Free all day')).toBe('Grátis o dia todo');   // in Brazil "todo o dia" is every day, and a driver's word is "grátis"
    expect(br('Free until')).toBe('Grátis até');
    expect(pt('Free until')).toBe('Gratuito até');
    expect(br('Calendar file (.ics)')).toBe('Arquivo de calendário (.ics)');
    expect(br('Get the free iPhone app')).toBe('Baixar o app gratuito para iPhone');
    expect(br('Turn notifications on for CURB in Settings, then try again.')).toBe('Ative as notificações do CURB nos Ajustes e tente de novo.');
    expect(br('Loading the schedule…')).toBe('Carregando o horário…');
    expect(br('Sending a test. Check your lock screen. 🔔')).toBe('Enviando um teste. Veja a tela bloqueada. 🔔');
    expect(br('Wed Nov 11 · 7° · Tap a curb for its rules')).toBe('qua. 11 nov. · 7° · Toque na rua e veja as regras');   // one line at 390 px
    expect(br('Every neighborhood')).toBe('Todos os bairros');
    expect(br('All 46 neighborhoods, A to Z')).toBe('Os 46 bairros, de A a Z');
    // and Portugal's stay Portugal's
    expect(pt('Find your spot')).toBe('Encontre o seu lugar');
    expect(pt('Posted sign')).toBe('Ver o sinal');
    expect(pt('Every neighborhood', { hood: 'freguesia' })).toBe('Todas as freguesias');
  });
  it('moving the car: "Tire o carro", "Já tirei o carro"; "você" where Portugal\'s verb carries the pronoun', () => {
    expect(br('I moved my car')).toBe('Já tirei o carro');
    expect(br('Move your car in 30 min')).toBe('Tire o carro daqui a 30 min');
    expect(br('Move by Tue 7AM')).toBe('Tire o carro até ter. 7h');
    expect(br('Your car: move by Tue 7AM, in 3 days. Open its side')).toBe('Seu carro: tire até ter. 7h, daqui a 3 dias. Abrir seu lado');
    expect(br('Found you.')).toBe('Encontramos você.');
    expect(br('Timer set: ends 3:40 PM. We\'ll ping you about 10 minutes before.')).toBe('Temporizador ativado: acaba às 15h40. Avisamos você cerca de 10 minutos antes.');
    expect(br('You\'re set. Next sweep: Tue 12/22.')).toBe('Tudo certo. Próxima restrição: ter. 22/12.');
    expect(br('You\'re outside São Paulo, and this preview only covers São Paulo. Search a street or tap a curb.'))
      .toBe('Você está fora de São Paulo, e esta prévia só cobre São Paulo. Pesquise uma rua ou toque em um lado da rua.');
    expect(br('No matching São Paulo street. Try an address like “Rua Augusta 1000”.')).toBe('Nenhuma rua de São Paulo corresponde. Tente, por exemplo, “Rua Augusta 1000”.');
  });
  it('the paid card and the fine in reais, as Brazil writes them; the 24 hour clock and dates day first', () => {
    expect(br('R$6.95 an hour · 2 hours max')).toBe('R$ 6,95 por hora · máximo 2 horas');
    expect(raw('R$6.95 an hour', { dialect: 'pt-BR' })).toBe('R$\u00a06,95 por hora');   // the sign never parts from its amount
    expect(br('R$195.23')).toBe('R$ 195,23');
    expect(br('R$1,234.50')).toBe('R$ 1.234,50');
    expect(br('Mon to Fri, 7AM to 7PM · Saturday, 7AM to 1PM')).toBe('Seg. a sex., 7h–19h · sábado, 7h–13h');
    expect(br('Sunday, 8AM to 6PM')).toBe('Domingo, 8h–18h');
    expect(br('Until 7PM')).toBe('Até às 19h');
    expect(br('Tue Dec 15')).toBe('ter. 15 dez.');
    expect(br('1,234 blocks on 56 streets in Moema are on the map. Every one is below, street by street: the cross streets, then each side\'s rule and hours. A ticket is R$195.23, and the car can be towed.'))
      .toBe('1.234 quadras em 56 ruas em Moema estão no mapa. Estão todas aqui embaixo, rua a rua: os cruzamentos, depois a regra e o horário de cada lado. Uma multa custa R$ 195,23, e o carro pode ser guinchado.');
    expect(br('3,578')).toBe('3.578');   // thousands with a point in Brazil, a space in Portugal
    expect(pt('3,578')).toBe('3 578');
    // a park's card has its price on the zone's line: its first line is the longest stay alone
    expect(br('4 hours max')).toBe('Máximo 4 horas');
    expect(br('Sat to Sun, 8AM to 6PM')).toBe('Sáb. e dom., 8h–18h');
    expect(br('Mon to Fri, 7AM to 12AM · Sat to Sun, 9AM to 6PM')).toBe('Seg. a sex., 7h–24h · sáb. e dom., 9h–18h');   // Praça Charles Miller
    // midnight ends a day ("7h–24h" on the card), so the verdict fits its line; "até a 1h" without Portugal's crase
    expect(br('Until 12AM')).toBe('Até às 24h');
    expect(br('Until 1AM')).toBe('Até a 1h');
    expect(pt('Until 12AM')).toBe('Até à meia-noite');
    // paid hours that run on past midnight end on another day (city-page.mjs paidRunEnd; the night Zona Azul at 8:30 PM): the head says it
    expect([br('Until Tue 2AM'), br('Until Sat 12AM'), br('Until 2AM')]).toEqual(['Até ter. 2h', 'Até sáb. 0h', 'Até às 2h']);
    // a curb's no parking hours that end on another day, in the other side's row and the hover card (city-page.mjs mixUntil): the
    // day first, as above, never "até às ter. 18h"
    expect([br('No parking until Tue 6PM'), pt('No parking until Mon 1AM'), br('No parking until 6PM')])
      .toEqual(['Proibido estacionar até ter. 18h', 'Proibido estacionar até seg. 1h', 'Proibido estacionar até às 18h']);
    expect(br('Thursday, January 1, 2026')).toBe('quinta-feira, 1º de janeiro de 2026');
    expect(pt('Thursday, January 1, 2026')).toBe('quinta-feira, 1 de janeiro de 2026');
    expect(br('License: City page · fetched Dec 18, 2026')).toBe('Licença: página da Prefeitura · acesso em 18 dez. 2026');
    // the night Zona Azul by the Theatro Municipal: its card's hours and its street page's words ("6PM to 2AM" past midnight)
    expect(br('Mon to Sun, 6PM to 2AM')).toBe('Seg. a dom., 18h–2h');
    expect(br('Paid every day 6 PM to 2 AM, also on holidays; No parking every day 2 AM to 6 PM, also on holidays'))
      .toBe('Pago todos os dias 18h–2h, também nos feriados; proibido estacionar todos os dias 2h–18h, também nos feriados');
  });
  it('what a holiday leaves of the no parking hours, in Brazil\'s words: "continuam valendo"', () => {
    expect(br('At a paid curb, in the hours it posts: tap your curb on the map for them. Most paid curbs are free on the City\'s holidays. No parking hours still apply on them.'))
      .toMatch(/ As proibições continuam valendo\.$/);
    expect(pt('At a paid curb, in the hours it posts: tap your curb on the map for them. Most paid curbs are free on the City\'s holidays. No parking hours still apply on them.'))
      .toMatch(/ As proibições continuam a aplicar-se\.$/);   // Portugal's stay Portugal's
    // and the night before them, as Brazil's pushes say it ("Tire o carro hoje à noite")
    expect(br('No parking tonight')).toBe('Proibido estacionar hoje à noite');
    expect(br('Tonight')).toBe('Hoje à noite');
    expect(pt('No parking tonight')).toBe('Proibido estacionar esta noite');
  });
  it('the articles: a district\'s ("no Tatuapé", "na Sé", "em Moema"), and a possessive\'s where Brazil keeps it', () => {
    expect(br('Tatuapé Parking Rules, São Paulo')).toBe('Regras de estacionamento no Tatuapé, São Paulo');
    expect(br('Sé parking rules')).toBe('Regras de estacionamento na Sé');
    expect(br('Moema parking rules')).toBe('Regras de estacionamento em Moema');
    expect(br('Neighborhoods around Vila Mariana.')).toBe('Bairros perto da Vila Mariana.');
    expect(br('Open Jardim Paulista on the map →')).toBe('Abrir o Jardim Paulista no mapa →');
    expect(br('71 cities, or ask for yours')).toBe('71 cidades, ou peça a sua');
    expect(br('3,578 blocks in São Paulo are on the map. Pick a neighborhood for every street in it, block by block, with each side\'s rule and hours.'))
      .toBe('3.578 quadras em São Paulo estão no mapa. Escolha um bairro para ver todas as suas ruas, quadra a quadra, com a regra e o horário de cada lado.');
    expect(br('Your location is approximate')).toBe('Sua localização é aproximada');
  });
  it('names Brazil\'s, São Paulo State\'s and the City\'s holidays as the City\'s calendar does', () => {
    expect(br('New Year\'s Day')).toBe('Confraternização Universal');
    expect(br('São Paulo\'s Anniversary')).toBe('Aniversário de São Paulo');
    expect(br('Good Friday')).toBe('Paixão de Cristo');
    expect(br('Constitutionalist Revolution')).toBe('Revolução Constitucionalista');
    expect(br('All Souls\' Day')).toBe('Finados');
    expect(br('Black Consciousness Day')).toBe('Dia da Consciência Negra');
    expect(pt('Good Friday')).toBe('Sexta-feira Santa');   // Portugal's name stays
  });
});

// São Paulo's about page and street pages, as city-pages.mjs and city-hoods.mjs will write them at launch, read in Brazil's
// Portuguese text by text: nothing English, and none of Portugal's words (troço, coima, lugar, sinal, ecrã, rebocado)
describe('São Paulo\'s readable pages in Brazil\'s Portuguese', () => {
  const ENGLISH = /(?<!\p{L})(the|and|you|your|to|of|for|with|street|streets|sweeps?|sweeping|curbs?|blocks?|alerts?|map|tap|park|parking|paid|until|next|night|every|weeks?|days?|AM|PM|open|free|not|holidays?|ticket|move|car|rules?|neighborhoods?|cities|built|other|this|that|here|when|where|what|how|is|are|it|from|by|license|fetched|only|permit|holders|any|time|tariff|zone|hours?|max)(?!\p{L})/iu;
  const PORTUGAL = /(?<!\p{L})(troços?|coimas?|lugar(es)?|sinal|sinais|ecrã|rebocad[ao]s?|freguesias?|Câmara|descarregar|partilhar|avisamo-lo|noutr[ao]s?)(?!\p{L})/iu;
  const ALLOWED = /^(CURB|OpenStreetMap|Protomaps|ODbL 1\.0|GitHub|In English|MIT|San Francisco|Instagram|GeoSampa|CET|Zona Azul|São Paulo|CC BY-SA 4\.0)$/;
  const texts = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').split(/<[^>]+>/)
    .map((t) => t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t\r\n]+/g, ' ').trim()).filter(Boolean);
  const read = (t) => (/ \| CURB$/.test(t) ? pt(t.replace(/ \| CURB$/, ''), { dialect: 'pt-BR' }) + ' | CURB' : pt(t, { dialect: 'pt-BR' }));
  const strip = (t) => t.replace(/\bCURB\b|\bCC BY(-SA)?( 4\.0)?\b/g, '').replace(/https?:\/\/\S+|curb\.guide\S*/g, '').replace(/data\/sao-paulo\/segments\.json/g, '');
  const leftovers = (html, re) => texts(html).map(read).filter((t) => re.test(strip(t)) && !ALLOWED.test(t));
  it('about, the street index and a street page: every text reads Brazilian', async () => {
    if (!fs.existsSync(new URL('../data/sao-paulo/city.json', import.meta.url))) return;   // the data isn't built here
    const { cityFacts, aboutPage, portugueseOf } = await import('../scripts/cities/city-pages.mjs');
    const { buildCity } = await import('../scripts/cities/city-hoods.mjs');
    const p = portugueseOf('sao-paulo');
    expect(p).toMatchObject({ dialect: 'pt-BR' });
    globalThis.CURB_PT.addPhrases(p.words);
    const about = aboutPage(cityFacts('sao-paulo'));
    expect(about).toContain('"dialect":"pt-BR"');
    expect(leftovers(about, ENGLISH)).toEqual([]);
    expect(leftovers(about, PORTUGAL)).toEqual([]);
    const pages = buildCity('sao-paulo').files;
    // (República: the night Zona Azul by the Theatro Municipal, paid past midnight and no parking by day)
    for (const f of ['index.html', 'jardim-paulista.html', 'republica.html', 'other-streets.html']) {
      expect(leftovers(pages.get(f), ENGLISH), f).toEqual([]);
      expect(leftovers(pages.get(f), PORTUGAL), f).toEqual([]);
    }
  }, 60000);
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

// Safari before 16.4 can't parse a lookbehind and refuses the whole file over one, so Lisbon's and São Paulo's pages stayed in
// English on those iPhones: the rules read the text before a match themselves now, with the lookbehinds' results
describe('older iPhones', () => {
  const br = (t) => pt(t, { dialect: 'pt-BR' });
  it('has no lookbehind', () => {
    expect(fs.readFileSync(new URL('./i18n-pt.js', import.meta.url), 'utf8')).not.toMatch(/\(\?<[!=]/);
  });
  it('still reads a word alone, the possessive after "todos" and the first of a month as before', () => {
    expect(br('destroços')).toBe('destroços');   // wb('troço') never inside a word
    expect(br('o seu troço')).toBe('sua quadra');
    expect(br('todas as suas ruas')).toBe('todas as suas ruas');   // after "todas" the article stays
    expect(br('1todas o seu troço')).toBe('1todas a sua quadra');   // a digit before it isn't a letter, as the lookbehind read it
    expect(br('o seu carro azul')).toBe('seu carro azul');
    expect(br('11 de janeiro e 1 de fevereiro')).toBe('11 de janeiro e 1º de fevereiro');
    expect(br('\u{1D400}ao ecrã principal')).toBe('\u{1D400}ao tela principal');   // an astral letter is a letter too
  });
  it('tries a match again from its next character, as the lookbehind did, never from its end', () => {
    // "os seus lugares" after the n of "nos" doesn't count, but "seus lugares" inside it does
    expect(br('nos seus lugares')).not.toContain('seus lugares');
  });
});
