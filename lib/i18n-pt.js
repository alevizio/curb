/* CURB · Portuguese on a city page that offers it (Lisbon: city.json `languages`, scripts/cities/city-page.mjs), and on its
   readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs). The Portuguese twin of lib/i18n-nl.js, same API and
   behavior: the page is built in English from index.html; this layer translates what it shows, text and labels, once the page
   has drawn and then as it changes (a MutationObserver). Fixed strings come from EXACT, sentences inside longer text from
   PHRASES (the city's own words are added by the page), and the phrases the page builds (times, dates, countdowns, sides, the
   paid card, the city's name in the page's sentences) from RULES.
   European Portuguese ('pt-PT', Lisbon) is the base: the words EMEL and the City use (estacionamento, estacionar, lugar,
   tarifa, zona tarifada, residentes, dístico, coima, reboque, feriados, troço for a stretch of street, "o seu carro"), the 24
   hour clock as Portuguese signs write it ("9h", "9h–19h", "19h30"), dates day first ("ter. 15 dez.", "15/12"), euros with a
   decimal comma after the amount ("0,85 €/hora"). The reader is addressed in the third person, never by name: "Toque",
   "Mude o carro", "o seu lugar", as EMEL ("pode solicitar o seu dístico") and the phones' own Portuguese do;
   "tu" would be a young brand's register, and "você" spelled out reads curt in Portugal.
   Brazil's Portuguese ('pt-BR': São Paulo) is a dialect over the same tables: startI18n's `dialect` picks it, EXACT_BR and
   ATTR_BR hold the strings Brazil words otherwise and BR the words that differ (vaga, quadra, placa, multa, guinchado, "Tire o
   carro", tela, compartilhar, baixar, "você"), applied after the base rules, as lib/i18n-es.js keeps Spain's words over Buenos
   Aires's; reais as Brazil writes them ("R$ 6,95"). The map's tiles and curb lines are left alone.
   Switching language reloads the page (the ⓘ menu's language item, or the link on a readable page); the choice is kept in
   localStorage `curbLang`, else the page is in Portuguese unless the browser's first language is English (the French pages'
   rule, owner pick 2026-12-13). */
(function (root) {
  'use strict';
  const DOW = { Sun: 'dom.', Mon: 'seg.', Tue: 'ter.', Wed: 'qua.', Thu: 'qui.', Fri: 'sex.', Sat: 'sáb.' };
  const DOW_UP = { SUN: 'DOM', MON: 'SEG', TUE: 'TER', WED: 'QUA', THU: 'QUI', FRI: 'SEX', SAT: 'SÁB' };
  const DAY_LONG = { Sunday: 'domingo', Monday: 'segunda-feira', Tuesday: 'terça-feira', Wednesday: 'quarta-feira', Thursday: 'quinta-feira',
    Friday: 'sexta-feira', Saturday: 'sábado' };
  // "on Mondays": "às segundas-feiras"
  const DAY_PL = { Sunday: 'aos domingos', Monday: 'às segundas-feiras', Tuesday: 'às terças-feiras', Wednesday: 'às quartas-feiras',
    Thursday: 'às quintas-feiras', Friday: 'às sextas-feiras', Saturday: 'aos sábados' };
  const MON = { Jan: 'jan.', Feb: 'fev.', Mar: 'mar.', Apr: 'abr.', May: 'mai.', Jun: 'jun.', Jul: 'jul.', Aug: 'ago.', Sep: 'set.', Sept: 'set.', Oct: 'out.', Nov: 'nov.', Dec: 'dez.' };
  const MONTH = { January: 'janeiro', February: 'fevereiro', March: 'março', April: 'abril', May: 'maio', June: 'junho', July: 'julho',
    August: 'agosto', September: 'setembro', October: 'outubro', November: 'novembro', December: 'dezembro' };
  const SIDE = { Northeast: 'nordeste', Northwest: 'noroeste', Southeast: 'sudeste', Southwest: 'sudoeste', North: 'norte', South: 'sul', East: 'este', West: 'oeste' };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const NB = ' ', WJ = '⁠';
  // 8AM → 8h, 9PM → 21h, 9:30AM → 9h30, 12AM → 0h
  const hr = (h, m, ap) => String((+h % 12) + (/p/i.test(ap) ? 12 : 0)) + 'h' + (m && +m ? m : '');
  const end = (h, m, ap) => { const e = hr(h, m, ap); return e === '0h' ? '24h' : e; };   // a window ending at midnight ends at 24h
  const win = (a, b, ap, c, d, ap2) => hr(a, b, ap) + '–' + end(c, d, ap2);
  // one English hour to the 24 hour clock: "9PM", "7 AM", "midnight", "noon" (the rest of the text is left to the rules)
  const en24 = (t) => (t === 'midnight' ? '0h' : t === 'noon' ? '12h' : t.replace(/\b(\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/, (_, h, m, ap) => hr(h, m, ap)));
  // "até às 19h", "até à 1h", "até à meia-noite"
  const ate = (t) => { const s = en24(t); return s === '0h' || s === '24h' ? 'até à meia-noite' : /^1h/.test(s) ? 'até à ' + s : 'até às ' + s; };
  // "EMEL's open data" → "os dados abertos da EMEL"; "the City's open data" → "os dados abertos da Câmara"
  const de = (x) => (/^(?:EMEL|Câmara)\b/.test(x) ? 'da ' : 'de ') + x;
  const owned = (x) => { const m = /^(?:the )?(.+?)'s open data$/.exec(x); return m ? 'os dados abertos ' + (m[1] === 'City' ? 'da Câmara' : de(m[1])) : x; };
  // "à Rua Castilho", "ao Largo do Rato", "a Benfica": the contraction a street's word takes after "a"
  const art = (x) => (/^(Rua|Avenida|Av\.|Travessa|Calçada|Praça|Praceta|Estrada|Alameda|Azinhaga|Rotunda|Vila|Quinta|Ladeira|Rampa|Costa)\b/.test(x) ? 'à '
    : /^(Largo|Beco|Caminho|Pátio|Campo|Parque|Cais|Terreiro|Bairro|Impasse|Jardim|Passeio|Sítio|Alto|Miradouro|Arco)\b/.test(x) ? 'ao ' : 'a ') + x;
  // what a holiday does to a city's paid curbs and no parking hours (city-pages.mjs kindsHolidays), sentence by sentence
  const holWords = (x) => x.replace(/ Paid curbs are free on the (?:City|Council|County)'s holidays\./, ' O estacionamento pago é gratuito nos feriados.')
    .replace(/ Most paid curbs are free on the (?:City|Council|County)'s holidays\./, ' Na maior parte dos lugares pagos, o estacionamento é gratuito nos feriados.')
    .replace(' Paid curbs charge on holidays too.', ' Também se paga nos feriados.').replace(' No parking hours stop on them.', ' As proibições também ficam suspensas.')
    .replace(' No parking hours still apply on them.', ' As proibições continuam a aplicar-se.').replace(' Some no parking hours still apply on them.', ' Algumas proibições continuam a aplicar-se.');
  // a count as Portuguese writes it, "1 088 troços", "1 rua" (thousands with a space); Brazil's with a point, "3.578 quadras"
  const num = (n) => n.replace(/,/g, DIALECT === 'pt-BR' ? '.' : NB);
  const count = (n, one, many) => `${num(n)} ${n === '1' ? one : many}`;
  // a street page's last words on tickets (city-hoods.mjs): " A ticket is €30, and on some streets the car can be towed."
  const ticketWords = (rest) => {
    // (euros, or reais as English writes them or as the rules above have already written them: "R$195.23", "R$ 195,23")
    const m = /^ A ticket is (€\d+(?:[.,]\d+)*|R\$(?:[\s\u00a0]\d{1,3}(?:\.\d{3})*(?:,\d{2})?|\d{1,3}(?:,\d{3})*(?:\.\d{2})?))(,? and (?:on some streets )?the car can be towed)?\.$/.exec(rest || '');
    if (!m) return rest || '';
    const amount = /^R\$/.test(m[1]) ? m[1].replace(REAIS[0], REAIS[1]) : m[1].replace(MONEY[0], MONEY[1]);
    return ` Uma coima custa ${amount}${m[2] ? (/some streets/.test(m[2]) ? ', e em algumas ruas o carro pode ser rebocado' : ', e o carro pode ser rebocado') : ''}.`;
  };

  const EXACT = {
    // menu
    'Sweep alerts': 'Alertas', 'None on yet': 'Nenhum ativo', 'How CURB works': 'Como funciona o CURB',
    'Curb colors, sweeping & alerts': 'Cores, regras e alertas', 'About CURB': 'Sobre o CURB', 'What it does & data sources': 'O que faz e de onde vêm os dados',
    'Share': 'Partilhar', 'Support CURB': 'Apoiar o CURB', 'Support': 'Apoiar', 'Keep it free & ad-free': 'Para continuar grátis e sem anúncios', 'Cities': 'Cidades',
    'CURB in more cities, or ask for yours': 'O CURB noutras cidades, ou peça a sua', 'Other cities': 'Outras cidades', 'Rules & holidays': 'Regras e feriados',
    'Street sweeping maps for': 'Mapas de', 'Feedback': 'Opinião', 'Rate': 'Avaliar', 'Open source': 'Código aberto', 'Privacy': 'Privacidade',
    'Get the iOS app': 'Descarregar a app para iOS', 'CURB on the App Store': 'CURB na App Store',
    'Android beta': 'Android beta', 'Join on Google Play': 'Junte-se no Google Play', 'Android beta: join on Google Play': 'Android beta: junte-se no Google Play',
    // top bar, chips, legend, layers
    'All': 'Todos', 'Layers': 'Camadas', 'Map details': 'Detalhes do mapa', 'Permit zones': 'Zonas de dístico', 'Loading zones': 'Cargas e descargas',
    'Meters': 'Parquímetros', 'Beta': 'Beta', 'Truck routes': 'Percursos da varredora', 'Permit areas': 'Zonas de dístico', 'Truck route': 'Percurso da varredora',
    'Clear': 'Livre', 'Soon': 'Em breve', 'Now': 'Agora', 'Fine': 'Coima', 'Soon · within 24h': 'Em breve · menos de 24 h', 'Now · under 3h': 'Agora · menos de 3 h',
    '· within 24h': '· menos de 24 h', '· under 3h': '· menos de 3 h',   // the legend's own words beside "Soon" and "Now"
    'Find your spot': 'Encontre o seu lugar', 'Tap locate, search a street, or tap the map where you parked.': 'Use a sua localização, pesquise uma rua ou toque no mapa onde estacionou.',
    'New here? What CURB does →': 'Primeira vez? O que faz o CURB →',
    // welcome card
    'A preview': 'Uma pré-visualização', 'a preview': 'uma pré-visualização', ', built on the City\'s open data.': ', feita com os dados abertos da Câmara.',
    'clear': 'livre', 'sweeps soon': 'limpeza em breve', 'no parking soon': 'proibido em breve', 'move it now': 'mude-o já', 'Show me the map': 'Ver o mapa',
    'How it works →': 'Como funciona →', 'CURB also maps other cities.': 'O CURB também tem mapas de outras cidades.', 'See them all →': 'Ver todas →',
    'Free, no account. Built on': 'Grátis, sem conta. Feito com', 'Free, no account.': 'Grátis, sem conta.',
    '. The posted sign always wins.': '. O sinal na rua prevalece sempre.',
    'CURB didn\'t load': 'O CURB não carregou', 'Part of the map didn\'t download. Check your connection and try again.': 'Uma parte do mapa não foi descarregada. Verifique a ligação e tente de novo.',
    'Try again': 'Tentar de novo',
    // a calendar event's words (CURB_PT.text: scripts/cities/city-page.mjs)
    'Street sweeping starts now. Move your car.': 'A limpeza começa agora. Mude o carro.', 'Street sweeping starts. Move your car.': 'A limpeza começa. Mude o carro.',
    'Block:': 'Troço:', 'Move your car in 30 min': 'Mude o carro daqui a 30 min', '. The posted sign always wins': '. O sinal na rua prevalece sempre',
    // iPhone: Home Screen
    'Get sweep alerts': 'Receber alertas', 'Get the free iPhone app': 'Descarregar a app gratuita para iPhone',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Adicione este mapa ao ecrã principal para receber alertas no iPhone:',
    'Tap the': 'Toque em', 'button': '', 'in Safari\'s toolbar': 'na barra do Safari', 'Choose': 'Escolha', 'Add to Home Screen': 'Adicionar ao ecrã principal',
    'Open CURB from its new icon, then tap': 'Abra o CURB a partir do novo ícone e toque em', '🔔 Sweep alerts': '🔔 Alertas',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': 'Já está no ecrã principal? Abra-o a partir do ícone (e não do Safari) e tente de novo.',
    'On this device': 'Neste dispositivo', 'Add CURB to your Home Screen': 'Adicione o CURB ao ecrã principal',
    'Safari on iPhone shows alerts only from a Home Screen web app: tap Share, then Add to Home Screen, and turn alerts on from there.':
      'No iPhone, o Safari só mostra alertas de uma app web no ecrã principal: toque em Partilhar, depois em Adicionar ao ecrã principal, e ative os alertas a partir daí.',
    // sheet
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'É o que se aplica a este lado da rua. 🔔 Os alertas avisam-no cerca de 30 min antes.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'É o que se aplica a este lado da rua. 🔔 Os alertas avisam-no cerca de 30 min antes de a proibição começar.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you around 9 PM the evening before it starts.': 'É o que se aplica a este lado da rua. 🔔 Os alertas avisam-no por volta das 21h da véspera.',
    'Park until': 'Estacione até', 'Restricted': 'Proibido', 'Sweeping now': 'Limpeza agora', 'Posted sign': 'Ver o sinal',
    'Metered': 'Com parquímetro', 'Calendar': 'Calendário', 'Google Calendar': 'Google Calendar', 'Apple / .ics': 'Apple / .ics', 'Calendar file (.ics)': 'Ficheiro de calendário (.ics)',
    'Turn off alerts': 'Desativar alertas', 'Keep them on': 'Manter ativos', 'Alert style': 'Estilo dos alertas', 'Customize ▸': 'Personalizar ▸', 'Intensity': 'Intensidade',
    'Light': 'Leve', 'Normal': 'Normal', 'Intense': 'Intenso', 'Voice': 'Tom', 'Cheeky': 'Atrevido', 'Drill': 'Sargento', 'Deadpan': 'Seco', 'Send me a test': 'Enviar um teste',
    'Just the heads-up 30 min before': 'Só o aviso 30 min antes', 'Night before, morning of + 30 min before': 'Na véspera, de manhã + 30 min antes',
    'Loud. Urgent. MOVE THE CAR.': 'Alto. Urgente. MUDE O CARRO.', 'Dry. The receipts do the talking': 'Seco. Os factos falam por si',
    'The': 'O', 'posted sign': 'sinal na rua', 'wins. Temporary signs & holidays override.': 'prevalece. Os sinais temporários e os feriados têm prioridade.',
    'Data notes ▸': 'Sobre os dados ▸', 'Doesn\'t match the posted sign?': 'Não corresponde ao sinal?', 'Report a fix →': 'Comunicar um erro →',
    'Other side': 'Outro lado', 'STREET CLEANING': 'LIMPEZA', 'see posted sign': 'ver o sinal',
    'Odd side': 'Lado ímpar', 'Even side': 'Lado par', 'Left side': 'Lado esquerdo', 'Right side': 'Lado direito',
    'Sweep alerts are on': 'Alertas ativos', '✓ Alerts on': '✓ Alertas ativos', 'Curbside': 'Lado da rua', 'This block': 'Este troço',
    // the card's facts (label over value), its schedule heading and its share button; the bottom bar's day button
    'Sweeps': 'Limpeza', 'In': 'Em', 'When': 'Quando', 'Ends in': 'Acaba em', 'Other sides': 'Outros lados', 'Schedule': 'Horário',
    'No sweeping until': 'Sem limpeza até',
    'Share this block': 'Partilhar este troço', 'Any day': 'Qualquer dia', 'Click for details & alerts': 'Clique para ver detalhes e alertas',
    // a holiday's card and a listed date's badge
    'City holiday': 'Feriado', 'No street sweeping': 'Sem limpeza', 'No parking rule off': 'Sem proibição', 'NO MORE DATES': 'SEM MAIS DATAS',
    'the last date posted': 'a última data indicada',
    // alerts panel
    'Your curbs': 'Os seus lugares', 'No alerts on yet.': 'Ainda não tem alertas ativos.', 'Tap the curb where you parked, then': 'Toque no lado da rua onde estacionou e depois em',
    '. You can have alerts on for up to 5 curbs.': '. Pode ter alertas ativos para até 5 lados de rua.', 'Night before + 30 min before': 'Na véspera + 30 min antes',
    'Warm, funny, on your side': 'Simpático, divertido, do seu lado', 'Not getting alerts? ▸': 'Não recebe os alertas? ▸',
    'Allow notifications for curb.guide in this browser\'s site settings.': 'Permita as notificações de curb.guide nas definições do site neste navegador.',
    'A Focus or Do Not Disturb mode holds alerts back.': 'Um modo de foco ou o modo Não incomodar retém os alertas.',
    'Send yourself a test above. It should arrive within a few seconds.': 'Envie um teste aqui em cima. Deve chegar em poucos segundos.',
    'Show on map': 'Ver no mapa', 'Turn off': 'Desativar', 'Turn off all': 'Desativar todos', 'No sweep coming up here.': 'Nada para avisar aqui por agora.',
    'Loading the schedule…': 'A carregar o horário…',
    // "I moved my car" (a push's button, then the page's banner)
    'I moved my car': 'Já mudei o carro', 'Moved your car?': 'Mudou o carro?', 'Saving…': 'A guardar…', 'Undoing…': 'A anular…', 'Undo': 'Anular',
    'Parking spot cleared. CURB will alert you where you park next.': 'Lugar apagado. O CURB avisa-o onde estacionar da próxima vez.',
    'That sweep is over. Alerts stay on for the next one.': 'Essa restrição já passou. Os alertas continuam ativos para a próxima.',
    'Alerts aren\'t on for this curb anymore.': 'Os alertas já não estão ativos para este lado da rua.',
    'Couldn\'t reach CURB. Try again.': 'Não foi possível contactar o CURB. Tente de novo.',
    'Turn notifications on for CURB in Settings, then try again.': 'Ative as notificações do CURB nas Definições e tente de novo.',
    // the parking timer (lib/curb-timer.js, index.html timerHtml) and its row in the alerts panel
    'Parking timer': 'Temporizador', 'Start one ▸': 'Iniciar ▸', 'Start a timer': 'Iniciar um temporizador', 'Timer': 'Temporizador',
    'We\'ll ping you about 10 minutes before it ends': 'Avisamo-lo cerca de 10 minutos antes de acabar',
    'We\'ll ping you about 10 minutes before it ends.': 'Avisamo-lo cerca de 10 minutos antes de acabar.',
    'Pings you about 10 minutes before it ends': 'Avisa-o cerca de 10 minutos antes de acabar',
    'Paid until': 'Pago até', 'Start': 'Iniciar', 'Stop': 'Parar', '+30 min': '+30 min', 'Timer stopped.': 'Temporizador parado.',
    'Couldn\'t save the timer, try again.': 'Não foi possível guardar o temporizador. Tente de novo.', 'Couldn\'t stop the timer, try again.': 'Não foi possível parar o temporizador. Tente de novo.',
    'Pick the time your meter runs out.': 'Escolha a hora a que acaba o tempo pago.', 'Allow notifications to get the timer\'s ping.': 'Permita as notificações para receber o aviso do temporizador.',
    'Allow notifications for CURB in Settings to get the timer\'s ping.': 'Permita as notificações do CURB nas Definições para receber o aviso do temporizador.',
    'All alerts off.': 'Todos os alertas desativados.', 'All alerts and your timer are off.': 'Os alertas e o temporizador estão desativados.',
    // map
    '© OpenStreetMap contributors, © Protomaps': '© contribuidores do OpenStreetMap, © Protomaps',
    // toasts
    'Alert style saved': 'Estilo dos alertas guardado', 'Back online. Refreshing.': 'De novo com ligação. A atualizar.', 'Found you.': 'Encontrámo-lo.',
    'Link copied.': 'Ligação copiada.', 'Link copied. Text it to a friend.': 'Ligação copiada. Envie-a a alguém.', 'Link copied. Text it to whoever asked.': 'Ligação copiada. Envie-a a quem a pediu.',
    'Link copied. Send it to whoever needs the car.': 'Ligação copiada. Envie-a a quem precisa do carro.', 'Share where I parked': 'Partilhar onde estacionei',
    'Your car': 'O seu carro', 'The car': 'O carro', 'now': 'agora',
    'No more pings before this sweep': 'Não há mais avisos antes desta restrição', 'You moved your car: no more pings this sweep': 'Mudou o carro: não há mais avisos desta vez',
    'Bold red car': 'Carro vermelho', 'Pickup': 'Pick-up', 'Van': 'Carrinha', 'Taxi': 'Táxi', 'Convertible': 'Descapotável', 'Sports car': 'Desportivo', 'Surf wagon': 'Carrinha com prancha de surf',
    'Search failed. Try again.': 'A pesquisa falhou. Tente de novo.', 'No upcoming sweep on this side to alert on.': 'Não há nada para avisar neste lado da rua.',
    'Could not send a test. Try again.': 'Não foi possível enviar o teste. Tente de novo.', 'Could not send a test.': 'Não foi possível enviar o teste.',
    'Allow notifications to get move-your-car alerts.': 'Permita as notificações para receber os alertas.', 'Allow notifications to feel a test.': 'Permita as notificações para receber um teste.',
    'Notifications are blocked. Re-enable them in your browser settings, then retry.': 'As notificações estão bloqueadas. Volte a ativá-las nas definições do navegador e tente de novo.',
    'Notifications are blocked. Re-enable them to test.': 'As notificações estão bloqueadas. Volte a ativá-las para testar.',
    'This browser does not support push alerts. Use Calendar instead.': 'Este navegador não recebe alertas. Use o calendário.',
    'Test sent. Check your notifications. 🔔': 'Teste enviado. Veja as suas notificações. 🔔', 'Sending a test. Check your lock screen. 🔔': 'A enviar um teste. Veja o ecrã bloqueado. 🔔',
    'Reminder downloaded. Open it to add to your calendar.': 'Lembrete descarregado. Abra-o para o adicionar ao calendário.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'As cores que procura estão ocultas. Volte a mostrá-las na legenda (em baixo, à esquerda).',
    'Couldn\'t load the curbs. Pan and try again.': 'Não foi possível carregar as ruas. Mova o mapa e tente de novo.',
    'CURB isn\'t in your city yet.': 'O CURB ainda não está na sua cidade.', 'Request it, and we\'ll look at building it': 'Peça-a e vamos ver como a acrescentar',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Os alertas estão desativados neste dispositivo. Toque em Alertas num lado da rua para os voltar a ativar.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Os alertas estão desativados neste dispositivo. Toque em Alertas para os voltar a ativar.',
    'No swept curb within 80 m. Tap your block on the map.': 'Não há nenhum lado de rua no mapa a menos de 80 m. Toque no seu troço no mapa.',
    // a location, notifications or a save that failed, and the alerts panel's switches
    'Allow notifications for CURB in Settings to get sweep alerts.': 'Permita as notificações do CURB nas Definições para receber os alertas.',
    'Notifications are on': 'Notificações ativas', 'Off in iPhone Settings': 'Desativadas nas Definições do iPhone', 'Notifications are blocked': 'As notificações estão bloqueadas',
    'Blocked in this browser': 'Bloqueadas neste navegador', 'Turn off all alerts': 'Desativar todos os alertas', 'Turning off…': 'A desativar…',
    'Notifications are blocked. Allow them for curb.guide in your browser settings, then try again.': 'As notificações estão bloqueadas. Permita-as para curb.guide nas definições do navegador e tente de novo.',
    'Allow notifications for curb.guide in this browser\'s site settings to get alerts.': 'Permita as notificações de curb.guide nas definições do site neste navegador para receber os alertas.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB first.': 'As notificações do CURB estão desativadas. Ative-as primeiro em Definições → Notificações → CURB.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB, then test again.': 'As notificações do CURB estão desativadas. Ative-as em Definições → Notificações → CURB e teste de novo.',
    'Turn notifications back on for CURB in Settings, then turn alerts off here.': 'Volte a ativar as notificações do CURB nas Definições e depois desative os alertas aqui.',
    'Update the app from the App Store to test on iPhone. Your alerts still work.': 'Atualize a app na App Store para testar no iPhone. Os seus alertas continuam a funcionar.',
    'Couldn\'t reach Apple\'s push service. Check your connection, then test again.': 'Não foi possível contactar o serviço de notificações da Apple. Verifique a ligação e teste de novo.',
    'This browser can\'t show alerts, so it can\'t ping you when time\'s almost up.': 'Este navegador não mostra alertas, por isso não o pode avisar quando o tempo estiver a acabar.',
    'Saved. Each curb\'s alerts switch to it when you next open that curb.': 'Guardado. Os alertas de cada lado de rua mudam quando o voltar a abrir.',
    'Couldn\'t save, try again.': 'Não foi possível guardar. Tente de novo.', 'Couldn\'t save your alert style, try again.': 'Não foi possível guardar o estilo dos alertas. Tente de novo.',
    'Couldn\'t turn alerts off, try again.': 'Não foi possível desativar os alertas. Tente de novo.', 'Couldn\'t clear the spot, try again.': 'Não foi possível apagar o lugar. Tente de novo.',
    'Couldn\'t load the schedule. Its alerts still work.': 'Não foi possível carregar o horário. Os alertas continuam a funcionar.',
    'Couldn\'t load this block\'s rules. Tap it, or pan and try again.': 'Não foi possível carregar as regras deste troço. Toque nele, ou mova o mapa e tente de novo.',
    'Can\'t find your location right now. Try again, or tap where you parked.': 'Não foi possível encontrar a sua localização. Tente de novo, ou toque onde estacionou.',
    'Couldn\'t get a fix in time. Try again, or tap where you parked.': 'A localização demorou demasiado. Tente de novo, ou toque onde estacionou.',
    'This browser can\'t share your location. Search a street, or tap where you parked.': 'Este navegador não partilha a sua localização. Pesquise uma rua, ou toque onde estacionou.',
    'Location is blocked for this site. Allow it in your browser\'s site settings, or tap where you parked.': 'A localização está bloqueada para este site. Permita-a nas definições do site no navegador, ou toque onde estacionou.',
    'Location is blocked. Allow Safari Websites in Settings › Privacy › Location Services, or tap where you parked.': 'A localização está bloqueada. Permita Sites do Safari em Definições › Privacidade › Serviços de localização, ou toque onde estacionou.',
    'Location is off for CURB. Turn it on in Settings › Apps › CURB › Permissions, or tap where you parked.': 'A localização está desativada para o CURB. Ative-a em Definições › Apps › CURB › Permissões, ou toque onde estacionou.',
    'Location is off for CURB. Turn it on in Settings › CURB › Location, or tap where you parked.': 'A localização está desativada para o CURB. Ative-a em Definições › CURB › Localização, ou toque onde estacionou.',
    'Precise Location is off for CURB, so this is approximate': 'A localização exata está desativada para o CURB, por isso isto é aproximado',
    'CURB isn\'t in your area yet.': 'O CURB ainda não está na sua zona.', 'See the cities, or request yours': 'Veja as cidades, ou peça a sua',
    'Copy this link:': 'Copie esta ligação:', 'Your location is approximate': 'A sua localização é aproximada', 'Zoom in on your block to see its rules.': 'Aproxime-se do seu troço para ver as regras.',
    'This browser can\'t do push. Use the Calendar button instead.': 'Este navegador não recebe notificações. Use o botão Calendário.', 'Download file again?': 'Descarregar o ficheiro de novo?',
    // a no parking rule (index.html isBanRow: the sheet's kicker, the facts' label, the hover card's head) and the generic words
    'No parking': 'Proibido estacionar', 'OK to park': 'Pode estacionar', 'Tonight': 'Esta noite', 'Right now': 'Agora mesmo',
    'No parking tonight': 'Proibido estacionar esta noite', 'No parking now': 'Proibido estacionar agora', 'OK tonight': 'Pode estacionar esta noite',
    'Not in effect tonight': 'Não se aplica esta noite', 'NO PARKING': 'PROIBIDO',
    // a side free all day, never allowed, no stopping, paid (index.html KIND)
    'Paid parking': 'Estacionamento pago', 'Paid': 'Pago', 'PAID': 'PAGO', 'Mon to Sat': 'Seg. a sáb.', 'Mon to Fri': 'Seg. a sex.', 'Daily': 'Todos os dias',
    'Saturday': 'Sábado', 'Sunday': 'Domingo', 'Monday': 'Segunda-feira', 'Tuesday': 'Terça-feira', 'Wednesday': 'Quarta-feira', 'Thursday': 'Quinta-feira', 'Friday': 'Sexta-feira',
    'Free until': 'Gratuito até', 'Free all day': 'Gratuito todo o dia', 'Free parking': 'Estacionamento gratuito', 'Parking': 'Estacionamento', 'Any time': 'Sempre', 'All day': 'Todo o dia',
    'No parking, any time': 'Proibido estacionar, sempre', 'No parking or stopping': 'Proibido parar e estacionar', 'No parking or stopping, any time': 'Proibido parar e estacionar, sempre',
    'No stopping': 'Proibido parar', 'Never': 'Nunca', 'Free': 'Gratuito', 'FREE': 'GRATUITO', 'NO STOPPING': 'PROIBIDO PARAR', '24 H': '24 H',
    // a residents' curb (flag 256, the city page's permit words): as EMEL names it, "exclusivo para residentes" with the zone's dístico
    'Permit holders only': 'Só residentes', 'Permit holders only, any time': 'Só residentes, sempre', 'Permit only': 'Residentes', 'permit holders only': 'só residentes', 'PERMIT HOLDERS': 'RESIDENTES',
    // a curb paid by day and residents' at night, outside its paid hours (city-page.mjs's mixed edits): "Só residentes até" over "seg. 9h"
    'Permit holders only until': 'Só residentes até',
    // a kinds city (scripts/cities/city-page.mjs): a blank street, and a tap far from a drawn curb
    'No data for these streets. Blank doesn\'t mean free: the posted sign wins.': 'Não há dados para estas ruas. Em branco não quer dizer gratuito: o sinal na rua prevalece.',
    'No curb on the map within 80 m. Blank doesn\'t mean free: the posted sign wins.': 'Não há nenhum lado de rua no mapa a menos de 80 m. Em branco não quer dizer gratuito: o sinal na rua prevalece.',
    // the holidays (city.json, in English: scripts/cities/lisbon.mjs holidaysOf)
    'New Year\'s Day': 'Ano Novo', 'Good Friday': 'Sexta-feira Santa', 'Easter Sunday': 'Domingo de Páscoa', 'Freedom Day': 'Dia da Liberdade',
    'Labour Day': 'Dia do Trabalhador', 'Corpus Christi': 'Corpo de Deus', 'Portugal Day': 'Dia de Portugal', 'St Anthony\'s Day': 'Santo António',
    'Assumption Day': 'Assunção de Nossa Senhora', 'Republic Day': 'Implantação da República', 'All Saints\' Day': 'Todos os Santos',
    'Restoration of Independence': 'Restauração da Independência', 'Immaculate Conception': 'Imaculada Conceição', 'Christmas Day': 'Natal',
    // ---- the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs, city-hoods.mjs, site.js's nav and footer) ----
    'Map': 'Mapa', 'About': 'Sobre', 'More': 'Mais', 'Holidays': 'Feriados', 'Press kit': 'Imprensa', 'Changelog': 'Novidades', 'Explore': 'Explorar', 'Open': 'Abrir',
    'Report a bug': 'Comunicar um erro', 'Source on GitHub': 'Código no GitHub', 'Instagram': 'Instagram', 'Open the map': 'Abrir o mapa', 'Open the map →': 'Abrir o mapa →',
    'The rules': 'As regras', 'Every street': 'Todas as ruas', 'Menu': 'Menu', 'Get the app': 'Descarregar a app', 'iOS app': 'App iOS',
    'blocks on the map': 'troços no mapa', 'curb sides on the map': 'lados de rua no mapa', 'curb sides with a rule': 'lados de rua com regras', 'curb sides': 'lados de rua',
    'streets': 'ruas', 'a ticket': 'uma coima', 'A ticket': 'Uma coima', 'a ticket, sometimes a tow': 'uma coima, por vezes reboque', 'a ticket, and a tow': 'uma coima e reboque',
    'a ticket, no tow': 'uma coima, sem reboque', 'amount not published': 'valor não publicado',
    'when the map\'s data was built': 'quando os dados do mapa foram gerados', 'The rules, in plain words.': 'As regras, em palavras simples.',
    'Is a blank street free?': 'Uma rua em branco é gratuita?', 'Is parking free on holidays?': 'O estacionamento é gratuito nos feriados?',
    'What does a ticket cost?': 'Quanto custa uma coima?', 'Can CURB remind me?': 'O CURB pode avisar-me?', 'Is CURB free?': 'O CURB é gratuito?',
    'Find your street.': 'Encontre a sua rua.', 'Holiday': 'Feriado', 'Date': 'Data', 'The receipts': 'As fontes', 'Where the data comes from': 'De onde vêm os dados',
    'The posted sign always wins': 'O sinal na rua prevalece sempre', 'The posted sign always wins.': 'O sinal na rua prevalece sempre.',
    ': temporary signs and holidays override everything here.': ': os sinais temporários e os feriados têm prioridade sobre tudo o que está aqui.',
    ': temporary signs override everything here.': ': os sinais temporários têm prioridade sobre tudo o que está aqui.', 'Open the source ↗': 'Abrir a fonte ↗', 'Every city': 'Todas as cidades',
    'Maps © OpenStreetMap contributors, © Protomaps.': 'Mapas © contribuidores do OpenStreetMap, © Protomaps.',
    'Yes. Free, with no account and no ads, and open source on': 'Sim. Grátis, sem conta e sem anúncios, e de código aberto no',
    'At a paid curb, in the hours it posts: tap your curb on the map for them.': 'Num lugar pago, no horário indicado: toque no seu lado da rua no mapa para o ver.',
    'Official publication': 'Publicação oficial', 'City page': 'Página da Câmara', 'Breadcrumb': 'Navegação', 'Pages': 'Páginas', 'next': 'seguinte',
    'How it works': 'Como funciona', 'Street by street': 'Rua a rua', 'Every block, every side.': 'Cada troço, cada lado.', 'Every source': 'Todas as fontes',
    ', with its holidays and every source.': ', com os feriados e todas as fontes.', 'Cross streets not named': 'Cruzamentos sem nome', 'Both sides:': 'Ambos os lados:', 'Both sides': 'Ambos os lados',
    'Nearby': 'Perto', 'other streets': 'outras ruas', 'Other streets': 'Outras ruas',
    'Open a street for its blocks: the cross streets and house numbers, then each side\'s days and hours, as the data gives them.':
      'Abra uma rua para ver os seus troços: os cruzamentos e os números de porta, depois os dias e o horário de cada lado, como os dados os dão.',
    'Data: every city\'s sources': 'Dados: as fontes de cada cidade',
  };
  // a fact's label (the card's .fl) is short: "No parking" there is "Proibido"
  const FACT = { 'No parking': 'Proibido' };
  // attributes (placeholder, aria-label, title, data-tip)
  const ATTR = {
    'Map': 'Mapa', 'Zoom in': 'Aproximar', 'Zoom out': 'Afastar',
    'About CURB: what the colors mean': 'Sobre o CURB: o que significam as cores', 'Search a street…': 'Pesquisar uma rua…',
    'Use my location': 'Usar a minha localização', 'Search suggestions': 'Sugestões', 'Sweep alerts, info and other pages': 'Alertas, informação e outras páginas',
    'Alerts, guide & about': 'Alertas, guia e informação', 'Info and pages': 'Informação e páginas', 'More actions': 'Mais ações',
    'Filter by sweep day': 'Filtrar por dia', 'Show only today\'s sweeping': 'Mostrar só o de hoje',
    'Map layers': 'Camadas do mapa', 'Map layers & permit areas': 'Camadas do mapa', 'Map layers and legend': 'Camadas e legenda', 'Close': 'Fechar',
    'Map legend': 'Legenda', 'Tap to show / hide': 'Toque para mostrar ou ocultar', 'Welcome to CURB': 'Bem-vindo ao CURB',
    'Parking details for this block': 'Estacionamento neste troço', 'Expand details': 'Ver mais detalhes', 'Share this block': 'Partilhar este troço',
    'Center map on this block': 'Centrar o mapa neste troço', 'Center on this block': 'Centrar neste troço', 'Alert intensity': 'Intensidade dos alertas', 'Alert voice': 'Tom dos alertas',
    'A JavaScript library for interactive maps': 'Uma biblioteca de JavaScript para mapas interativos',
    'Metered curb: pay at the meter; it shows the hours & rates': 'Com parquímetro: pague no parquímetro, que mostra o horário e as tarifas',
    'Show my car': 'Ver o meu carro', 'Show the curbs swept on one day': 'Ver as ruas de um dia', 'Change calendar type': 'Mudar o tipo de calendário',
    'Where this estimate comes from': 'De onde vem esta estimativa', 'Menu': 'Menu', 'Pages': 'Páginas', 'Breadcrumb': 'Navegação', 'Dismiss': 'Fechar',
    'CURB — open the map': 'CURB: abrir o mapa', 'Explore': 'Explorar', 'More': 'Mais', 'Open': 'Abrir', 'Other cities': 'Outras cidades', 'Timer': 'Temporizador',
    'Jump to a letter': 'Ir para uma letra', 'Nearby neighborhoods': 'Freguesias perto', 'Streets by first letter': 'Ruas pela primeira letra',
  };
  // [english, portuguese] sentences found inside longer text; the page adds the city's words (startI18n)
  const PHRASES = [
    [' Tap where you parked for the rules.', ' Toque onde estacionou para ver as regras.'],
    [' Built on the City\'s open data.', ' Feito com os dados abertos da Câmara.'],
    ['Leave your car where it is.', 'Pode deixar o carro onde está.'],
  ];

  const DOWS = 'Sun|Mon|Tue|Wed|Thu|Fri|Sat', MONS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';
  const MONTHS_RE = 'January|February|March|April|May|June|July|August|September|October|November|December';
  const SHORT = { Jan: 'jan.', Feb: 'fev.', Aug: 'ago.', Sept: 'set.', Oct: 'out.', Nov: 'nov.', Dec: 'dez.' };
  const COMPASS = 'Northeast|Northwest|Southeast|Southwest|North|South|East|West';
  const WHEN = { tonight: 'esta noite', now: 'agora', today: 'hoje', tomorrow: 'amanhã', 'tomorrow night': 'amanhã à noite' };
  const TARIFF = { Green: 'verde', Yellow: 'amarela', Red: 'vermelha', Brown: 'castanha' };
  // Money in euros, the sign first as the page's English writes it ("€30", "€0.85 an hour", "€2.15 a day"): the amount first,
  // a decimal comma, then the sign ("30 €", "0,85 €/hora", "2,15 €/dia"), as Portugal writes it; thousands with a space
  const MONEY = [/€(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?(?: (?:an|a|per) (hour|day)|\/(hr|hour|h|day))?(?!\d)/g,
    (_, n, dec, per, slash) => { const unit = per || slash;
      return n.replace(/,/g, NB) + (dec ? ',' + dec : '') + NB + '€' + (!unit ? '' : unit === 'day' ? '/dia' : '/hora'); }];
  // Reais (São Paulo, Brazil's dialect) as Brazil writes them, the sign first, a no-break space, a thousands point and a decimal
  // comma: "R$6.95 an hour" → "R$ 6,95 por hora", "R$195.23" → "R$ 195,23", "R$1,234.50" → "R$ 1.234,50" (city.json writes them
  // the way English does). No page of Portugal's has a real: its text never meets this rule.
  const REAIS = [/R\$(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?(?: (?:an|a|per) (hour|day))?(?!\d)/g,
    (_, n, dec, per) => 'R$' + NB + n.replace(/,/g, '.') + (dec ? ',' + dec : '') + (!per ? '' : per === 'day' ? ' por dia' : ' por hora')];
  const RULES = [
    REAIS,
    // the toast of turning alerts on (index.html armedToast), its hour still "9 PM": "Sweep alert set for Rua X, next sweep Tue
    // 12/22. Heads-up the night before, plus ~30 min before the truck." (", next sweep …" while the side's window is on)
    [/, next sweep (?=\S)/, ', próxima restrição: '],
    [/\. Heads-up the night before, plus ~30 min before the truck\.$/, '. Um aviso na véspera e outro cerca de 30 min antes.'],
    [/\. We'll ping you ~30 min before\.$/, '. Avisamo-lo cerca de 30 min antes.'],
    [new RegExp(`\\. We'll ping you (shortly|~9 PM the night before|~9 PM that night|~9 PM tonight|~9 PM tomorrow night|~9 PM (${DOWS}) night (\\d{1,2})/(\\d{1,2})) to move it\\.$`),
      (_, w, d, m, n) => '. Avisamo-lo ' + (d ? `${DOW[d]} ${n}/${m}, por volta das 21h,` : { shortly: 'em breve', '~9 PM the night before': 'na véspera, por volta das 21h,',
        '~9 PM that night': 'nessa noite, por volta das 21h,', '~9 PM tonight': 'esta noite, por volta das 21h,', '~9 PM tomorrow night': 'amanhã à noite, por volta das 21h,' }[w]) + ' para mudar o carro.'],
    // the paid card (index.html paidCard): "€0.85 an hour · 4 hours max", "€1.25 to €1.70 an hour · 2 hours max",
    // "Mon to Fri, 9AM to 7PM · Saturday, 9AM to 1PM", "Green tariff · zone 007", "Green tariff, daily ticket: €2.15 a day · zone 07D"
    [/^€(\d+)(?:\.(\d{2}))? to €(\d+)(?:\.(\d{2}))? an hour\b/, (_, a, b, c, d) => `De ${a}${b ? ',' + b : ''} a ${c}${d ? ',' + d : ''}${NB}€/hora`],
    [/ · (\d+) hours? max$/, (_, n) => ' · máximo ' + n + (n === '1' ? ' hora' : ' horas')], [/ · (\d+) min max$/, ' · máximo $1 min'],
    // (a card whose price is on its zone's line, São Paulo's parks and Praça Charles Miller: "4 hours max" alone)
    [/^(\d+) hours? max$/, (_, n) => 'Máximo ' + n + (n === '1' ? ' hora' : ' horas')], [/^(\d+) min max$/, 'Máximo $1 min'],
    [/^(Green|Yellow|Red|Brown) tariff\b/, (_, t) => 'Tarifa ' + TARIFF[t]], [/, daily ticket: /, ', bilhete diário: '], [/ · zone (\S+)$/, ' · zona $1'],
    [/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat)(?=, )/g, (_, a, b) => cap(DOW[a]) + ' a ' + DOW[b]],
    // (never a date, "Thursday, January 1, 2026": the about page's holidays, worded whole below)
    [new RegExp(`(^|· )(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)(?=, (?!(?:${MONTHS_RE})\\b))`, 'g'), (_, pre, d) => pre + (pre ? DAY_LONG[d] : cap(DAY_LONG[d]))],
    [/(^|· )Daily(?=, )/g, (_, pre) => pre + (pre ? 'todos os dias' : 'Todos os dias')],
    // ---- the readable pages (scripts/cities/city-pages.mjs aboutPage, city-hoods.mjs) ----
    // the street pages' titles and descriptions (city-hoods.mjs): "Avenidas Novas Parking Rules, Lisbon", "Parking rules in Avenidas
    // Novas, Lisbon: 484 blocks on 107 streets, block by block, with each side's days and hours. A ticket is €60. Free map with alerts."
    [/^(.+) Parking Rules by Neighborhood$/, (_, c) => `Regras de estacionamento em ${c}, por ${hood()}`],
    [/^(.+) Parking Rules: Neighborhoods$/, (_, c) => `Regras de estacionamento em ${c}: ${hoods()}`],
    [/^(.+) Parking Rules: Other streets$/, 'Regras de estacionamento em $1: outras ruas'],
    [/^(.+) Parking Rules([:,]) (.+)$/, 'Regras de estacionamento em $1$2 $3'],
    [/^Parking rules in (.+?) by neighborhood: (?:([\d,]+) neighborhoods?, )?([\d,]+) blocks, (?:each street block by block with each side's days and hours\. Free map with alerts|street by street, with each side's days and hours)\.$/,
      (_, c, h, b) => `Regras de estacionamento em ${c}, por ${hood()}: ${h ? `${num(h)} ${h === '1' ? hood() : hoods()}, ` : ''}${count(b, 'troço', 'troços')}, cada rua troço a troço, com os dias e o horário de cada lado.${/neighborhoods?, /.test(_) ? ' Mapa gratuito com alertas.' : ''}`],
    [/^(?:Parking rules in (.+?)|Every street in (.+?)|Streets in (.+?) outside its neighborhood pages)(?:, streets (.+?) to (.+?))?: ([\d,]+) blocks? on ([\d,]+) streets?(, block by block)?, with each side's days and hours\.(?: A ticket is (.+?)\.)?( Free map with alerts\.)?$/,
      (_, inn, every, other, a, z, b, n, bb, fine, free) => `${inn ? `Regras de estacionamento em ${inn}` : every ? `Todas as ruas de ${every}` : `Ruas de ${other} fora das páginas ${G('das', 'dos')} ${hoods()}`}${a ? `, ruas de ${a} a ${z}` : ''}: ${count(b, 'troço', 'troços')} em ${count(n, 'rua', 'ruas')}${bb ? ', troço a troço' : ''}, com os dias e o horário de cada lado.${fine ? ` Uma coima custa ${fine}.` : ''}${free ? ' Mapa gratuito com alertas.' : ''}`],
    // the about page's description: "Parking rules in Lisbon, block by block: where and when you pay, no parking hours, fines, the 2026
    // and 2027 holidays, and free alerts."
    [/^Parking rules in (.+?), block by block: (.+), and free alerts\.$/, (_, c, p) => `Regras de estacionamento em ${c}, troço a troço: ${p.replace('where and when you pay', 'onde e quando se paga')
      .replace('no parking hours', 'as proibições').replace('fines', 'as coimas').replace(/the (\d{4}) and (\d{4}) holidays/, 'os feriados de $1 e $2').replace(/the (\d{4}) holidays/, 'os feriados de $1')}, e alertas gratuitos.`],
    [/^Parking rules in (.+)$/, 'Regras de estacionamento em $1'], [/^How it works in (.+)$/, 'Como funciona em $1'],
    [/^Do you pay to park in (.+) today\?$/, 'Paga-se para estacionar em $1 hoje?'], [/^How does parking work in (.+)\?$/, 'Como funciona o estacionamento em $1?'],
    [/^No\. The map draws only the curbs in (.+?)\. A street it leaves blank is one the data leaves out\. Read its signs: the posted sign always wins\.$/,
      (_, x) => `Não. O mapa só desenha os lugares que estão n${/^os /.test(owned(x)) ? owned(x) : 'os dados ' + de(x)}. Uma rua que deixa em branco é uma que os dados não incluem. Leia os sinais: o sinal na rua prevalece sempre.`],
    [/^Yes\. Tap your curb on the map, then turn on alerts\. (.+) On iPhone, add the map to your Home Screen first\.$/, 'Sim. Toque no seu lado da rua no mapa e ative os alertas. $1 No iPhone, adicione primeiro o mapa ao ecrã principal.'],
    [/^\. CURB started in San Francisco; the (.+?) map is built on (.+)\.$/, (_, c, x) => `. O CURB começou em São Francisco; o mapa de ${c} é feito com ${owned(x)}.`],
    [/^The (City|Council|County)'s holidays([  ]↓|\.)$/, (_, o, e) => `Os feriados${e}`],
    [/^The (City|Council|County)'s page([  ]↗)?$/, (_, o, e) => `A página oficial${e || ''}`],
    [/^The (City|Council|County)'s own page on it:$/, 'A página oficial sobre o assunto:'], [/^From the (City|Council|County)'s list:$/, 'Da lista oficial:'],
    [/^(\d+) neighborhoods$/, (_, n) => n + ' ' + hoods()],
    [/^All (\d+) neighborhoods, A to Z$/, (_, n) => `${G('As', 'Os')} ${n} ${hoods()}, de A a Z`],
    [/^And ([\d,]+) blocks? outside these neighborhoods:$/, (_, n) => `E ${count(n, 'troço', 'troços')} fora ${G('destas', 'destes')} ${hoods()}:`],
    [/^Each block on the map, by neighborhood, with its cross streets and each side's rule and hours:$/, () => `Cada troço no mapa, por ${hood()}, com os cruzamentos e a regra e o horário de cada lado:`],
    [/^Each block on the map, with its cross streets and each side's rule and hours:$/, 'Cada troço no mapa, com os cruzamentos e a regra e o horário de cada lado:'],
    [/^(.+) parking rules by neighborhood$/, (_, c) => `Regras de estacionamento em ${c}, por ${hood()}`], [/^(.+) parking rules: streets (.+) to (.+)$/, 'Regras de estacionamento em $1: ruas de $2 a $3'],
    [/^(.+) parking rules: other streets$/, 'Regras de estacionamento em $1: outras ruas'],
    [/^(.+) parking rules street by street$/, 'Regras de estacionamento em $1, rua a rua'], [/^(.+) parking rules$/, 'Regras de estacionamento em $1'],
    [/^(.+) Street Parking Rules and Hours$/, 'Estacionamento em $1: regras e horários'], [/^(.+) Parking Rules$/, 'Regras de estacionamento em $1'],
    [/^([\d,]+) blocks?$/, (_, n) => count(n, 'troço', 'troços')], [/^(\d{1,3}(?:,\d{3})+)$/, (_, n) => num(n)],
    [/^Open the (.+) map →$/, 'Abrir o mapa de $1 →'], [/^Open (.+) on the map →$/, 'Abrir $1 no mapa →'],
    // (a licence the about page links, city.json `licenseUrl`: São Paulo's GeoSampa licence, in three texts: "License:", the link, the date)
    [/^License:$/, 'Licença:'], [/^· fetched (\w{3}) (\d{1,2}), (\d{4})$/, (_, m, d, y) => `· obtida a ${d} ${MON[m] || m} ${y}`],
    [/^License: (.+?)(?: · fetched (\w{3}) (\d{1,2}), (\d{4}))?$/, (_, l, m, d, y) => `Licença: ${({ 'Official publication': 'Publicação oficial', 'City page': 'página da Câmara', 'EMEL page': 'página da EMEL', Law: 'lei' })[l] || l}${m ? ` · obtida a ${d} ${MON[m] || m} ${y}` : ''}`],
    [/^(\w{3}) (\d{1,2}), (\d{4})$/, (_, m, d, y) => (MON[m] ? `${d} ${MON[m]} ${y}` : `${m} ${d}, ${y}`)],
    // (a holiday's date in the about page's table, "Thursday, January&nbsp;1,&nbsp;2026": its no-break spaces too)
    [/^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December)[ \u00a0](\d{1,2}),[ \u00a0](\d{4})$/,
      (_, w, m, d, y) => `${DAY_LONG[w]}, ${d} de ${MONTH[m]} de ${y}`],
    [/^Data: (.+?)(?:'s)? open data$/, (_, x) => 'Dados: ' + owned(x + '\'s open data')],
    // the street pages: "Avenidas Novas parking rules", "699 blocks on 235 streets in Avenidas Novas are on the map. …"
    [/^([\d,]+) blocks? on ([\d,]+) streets?(?: \(streets (.+?) to (.+?)\))? in (.+?) are on the map\. Every one is below, street by street: the cross streets, then each side's rule and hours\.(.*)$/,
      (_, b, n, a, z, h, rest) => `${count(b, 'troço', 'troços')} em ${count(n, 'rua', 'ruas')}${a ? ` (ruas de ${a} a ${z})` : ''} em ${h} estão no mapa. Estão todos aqui em baixo, rua a rua: os cruzamentos, depois a regra e o horário de cada lado.${ticketWords(rest)}`],
    [/^([\d,]+) blocks in (.+?) are on the map\. Pick a neighborhood for every street in it, block by block, with each side's rule and hours\.(.*)$/,
      (_, b, c, rest) => `${count(b, 'troço', 'troços')} em ${c} estão no mapa. Escolha ${G('uma', 'um')} ${hood()} para ver todas as suas ruas, troço a troço, com a regra e o horário de cada lado.${ticketWords(rest)}`],
    // (the street page of the blocks no neighborhood page has: "These blocks are on the map but have no neighborhood page: the data
    // places them in no neighborhood, or in one with fewer than 5 of them (Carrão). Every one is below, street by street. A ticket is …")
    [/^These blocks (?:are on the map but have|have an? .+? rule but) no neighborhood page(?:: the data places them in no neighborhood(?:, or in one with fewer than (\d+) of them \((.+?)\))?)?\. Every one is below, street by street\.(.*)$/,
      (_, n, few, rest) => (DIALECT === 'pt-BR'
        ? `Estas quadras estão no mapa, mas não têm página própria: os dados não as colocam em nenhum ${hood()}${n ? `, ou as colocam em um com menos de ${n} (${few.replace(/,? and /g, ' e ')})` : ''}. Estão todas aqui embaixo, rua a rua.`
        : `Estes troços estão no mapa, mas não têm página própria: os dados não os põem em ${G('nenhuma', 'nenhum')} ${hood()}${n ? `, ou põem-nos ${G('numa', 'num')} com menos de ${n} (${few.replace(/,? and /g, ' e ')})` : ''}. Estão todos aqui em baixo, rua a rua.`) + ticketWords(rest)],
    [/^([\d,]+) blocks? · ([\d,]+) streets?$/, (_, b, n) => `${count(b, 'troço', 'troços')} · ${count(n, 'rua', 'ruas')}`],
    // (a city whose neighborhoods come from a source of their own, São Paulo's districts, credits it after: "Neighborhoods: <a>…</a>, license: …")
    [/^Schedules from (.+), as CURB's map has them \(built (\w{3}) (\d{1,2}), (\d{4})\)\.( Neighborhoods:)?$/, (_, x, m, d, y, n) => `As regras d${/^os /.test(owned(x)) ? owned(x) : 'e ' + x}, como o mapa do CURB as tem (gerado a ${d} ${MON[m] || m} ${y}).${n ? ' ' + cap(hoods()) + ':' : ''}`],
    [/^, license: (.+)\.$/, ', licença: $1.'],
    [/^The rule in (.+)\.$/, 'A regra em $1.'], [/^Streets (.+) to (.+)$/, 'Ruas de $1 a $2'],
    [/^Nos\. (\d+) to (\d+)$/, 'N.os $1 a $2'], [/^No\. (\d+)$/, 'N.º $1'],
    [new RegExp(`^(${COMPASS}) side:$`), (_, x) => 'Lado ' + SIDE[x] + ':'], [/^(Odd|Even) side:$/, (_, x) => (x === 'Odd' ? 'Lado ímpar' : 'Lado par') + ':'],
    [/^Neighborhoods around (.+)\.$/, (_, x) => `${cap(hoods())} perto de ${x}.`],
    // the footer (site.js): its line under the logo, and the fine print
    [/^Know where to park in (.+?), block by block, from public open data\. CURB started in San Francisco\.$/,
      'Saiba onde estacionar em $1, troço a troço, com dados abertos públicos. O CURB começou em São Francisco.'],
    [/^Know where to park in (.+)$/, 'Saiba onde estacionar em $1'],
    [/^The posted street sign is always the source of truth: temporary signs (?:&|and) holidays override everything here\. Free (?:&|and) open source \(MIT\), no accounts, no ads, no cookies\. Built on public data from (.+)\.$/,
      'O sinal na rua é sempre a referência: os sinais temporários e os feriados têm prioridade sobre tudo o que está aqui. Grátis e de código aberto (MIT), sem contas, sem anúncios, sem cookies. Feito com dados públicos de $1.'],
    // a city of paid curbs: today's answer, and what its holidays do (city-pages.mjs kindsHolidays: by its rules' flags)
    [/^At a paid curb, in the hours it posts: tap your curb on the map for them\.(.*)$/, (_, rest) => 'Num lugar pago, no horário indicado: toque no seu lado da rua no mapa para o ver.' + holWords(rest)],
    [/^The (City|Council|County) names no holidays, so CURB's colors and alerts keep the rules on holidays too\. The posted sign has the final word\.$/,
      'Não há feriados indicados, por isso as cores e os alertas do CURB mantêm as regras também nos feriados. O sinal na rua tem a última palavra.'],
    [/^Every rule here runs on holidays too, so a holiday changes nothing on the map\.$/, 'Todas as regras se aplicam também nos feriados, por isso um feriado não muda nada no mapa.'],
    // the page's line for today (its script): "Today, Tuesday, December 15, is not a holiday: paid curbs charge in their posted hours. …"
    [/^Today, (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), is not a holiday: paid curbs charge in their posted hours\. Tap your curb on the map for its hours\.$/,
      (_, w, m, d) => `Hoje, ${DAY_LONG[w]}, ${d} de ${MONTH[m]}, não é feriado: paga-se no horário indicado. Toque no seu lado da rua no mapa para ver o horário.`],
    [/^Today is (.+?): (.+)$/, (_, h, x) => `Hoje é ${EXACT[h] || h}: ${x.replace('most paid curbs are free.', 'na maior parte dos lugares pagos, o estacionamento é gratuito.').replace('paid curbs are free.', 'o estacionamento pago é gratuito.')
      .replace('paid curbs charge as usual.', 'paga-se como de costume.').replace('No parking hours are off too.', 'As proibições também ficam suspensas.')
      .replace('No parking hours still apply.', 'As proibições continuam a aplicar-se.').replace('Some no parking hours still apply.', 'Algumas proibições continuam a aplicar-se.')}`],
    MONEY,
    [/^Temporary no parking · /, 'Proibição temporária · '],
    // a paid side's badge on a 24 h clock (index.html paidBadge): "9 TO 19" → "9H–19H"
    [/^(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?$/, (_, a, b, c, d) => `${a}H${b || ''}–${c}H${d || ''}`],
    // a paid side's days (index.html paidHours): "Mon to Fri" → "Seg. a sex."
    [/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) to (Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/, (_, a, b) => cap(DOW[a]) + ' a ' + DOW[b]],
    // the "I moved my car" banner (index.html movedBanner)
    [/^Got it\. No more alerts for (.+?) \((.+?)\) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, sd, nx) => `Entendido. Não há mais alertas para ${b} (${pt(sd)}) desta vez.${nx ? ' Próxima restrição: ' + pt(nx) + '.' : ''}`],
    [/^Got it\. No more alerts for (.+?) this\ssweep\.(?: Next sweep: (.+)\.)?$/, (_, b, nx) => `Entendido. Não há mais alertas para ${b} desta vez.${nx ? ' Próxima restrição: ' + pt(nx) + '.' : ''}`],
    [/^You're\sset\.(?: Next sweep: (.+)\.)?$/, (_, nx) => `Está tudo.${nx ? ' Próxima restrição: ' + pt(nx) + '.' : ''}`],
    [/^Undone\. Alerts stay on for (.+?) \((.+?)\)\.$/, (_, b, sd) => `Anulado. Os alertas continuam ativos para ${b} (${pt(sd.replace(/\u00a0/g, ' '))}).`],
    [/^Undone\. Alerts stay on for (.+?)\.$/, 'Anulado. Os alertas continuam ativos para $1.'],
    // ---- the page's sentences with the city's name in them (scripts/cities/city-page.mjs); first, before their hours turn ----
    [/\b(?:Sweep alerts|Alerts) and calendar reminders run on (.+?) time: (an overnight sweep|a night your side closes) gets one alert around 9 PM the evening before\./,
      'Os alertas e os lembretes do calendário seguem a hora de $1: uma proibição de madrugada tem um só alerta, por volta das 21h da véspera.'],
    [/^You're on (.+?)'s map([.,])/, 'Está no mapa de $1$2'],
    [/^Free & open source\. Built on (.+?) open data\. The posted sign is always the final word\.$/, (_, x) => `Grátis e de código aberto. Feito com ${owned(x + '\'s open data')}. O sinal na rua tem sempre a última palavra.`],
    [/^Free & open source\. (?!Built on)/, 'Grátis e de código aberto. '],   // then its credit, in the city's words (startI18n)
    [/^(.+?)\. The posted sign is always the final word\.$/, '$1. O sinal na rua tem sempre a última palavra.'],
    [/^(?!Data: )(.+?)'s open data$/, (_, x) => owned(x + '\'s open data')], [/^(?!Data: )(.+?) open data$/, (_, x) => 'Dados abertos ' + de(x)],
    [/^(.+?)'s rules & data sources$/, 'As regras de $1 e as fontes'],
    [/^Street cleaning by (.+) neighborhood$/, (_, c) => `O mapa de ${c}, por ${hood()}`],
    // (the ⓘ menu's line under its neighborhoods item, one line wide: Brazil's says it in fewer words, as the item's city is above it)
    [/^Parking rules by (.+) neighborhood$/, (_, c) => (DIALECT === 'pt-BR' ? `As regras de cada rua, por ${hood()}` : `Regras de estacionamento em ${c}, por ${hood()}`)],
    [/^(.+) neighborhoods$/, (_, c) => `${cap(hoods())} de ${c}`],
    [/^(.+), street by street →$/, '$1, rua a rua →'],
    // (Brazil's in fewer words, "Como funciona em São Paulo": the ⓘ menu's line under its rules item is one line wide)
    [/^How (?:parking|street (?:cleaning|sweeping)) works in (.+)$/, (_, c) => (DIALECT === 'pt-BR' ? 'Como funciona em ' : 'Como funciona o estacionamento em ') + c],
    [/^(.+?) parking rules map: (.+?) by block \(a CURB preview\)$/, 'Mapa de estacionamento de $1: as regras de cada rua (uma pré-visualização do CURB)'],
    [/^(.+?) parking rules map: (.+) on every block, with alerts$/, 'Mapa de estacionamento de $1: as regras de cada rua, com alertas'],
    [/^(.+) parking map$/, 'Mapa de estacionamento de $1'],
    [/^No (?:street-sweeping schedule|parking rules rule) here\. This (preview|map) covers (.+)\.$/,
      (_, w, c) => `Aqui não há dados. ${w === 'map' ? 'Este mapa' : 'Esta pré-visualização'} cobre ${c}.`],
    [/^You're outside (.+?), and this (preview|map) only covers (.+?)\.(?: Search a street or tap a curb\.)?$/,
      (_, a, w, c) => `Está fora de ${a}, e ${w === 'map' ? 'este mapa' : 'esta pré-visualização'} só cobre ${c}. Pesquise uma rua ou toque num lado da rua.`],
    // ---- a no parking or permit rule and its hours (index.html isBanRow, relPhrase); before the general rules ----
    [/^around (.+)$/, (_, t) => 'por volta das ' + en24(t)],
    [/^No parking now · until (.+)$/, (_, t) => 'Proibido estacionar agora · ' + ate(t)],
    [/^Permit holders only now · until (.+)$/, (_, t) => 'Só residentes agora · ' + ate(t)],
    [/^Sweeping now · until (.+)$/, (_, t) => 'Limpeza agora · ' + ate(t)],
    [/^No parking ((?:midnight|\d{1,2}(?::\d{2})?(?: ?[AP]M)?) to [^·]+)$/, 'Proibido estacionar $1'],
    // (a curb paid, then no parking, in its no parking hours: the other side's row and the hover card name the day they end on,
    // "Proibido estacionar até ter. 18h" as "Só residentes até seg. 9h" below, the day turned below; São Paulo's night Zona Azul)
    [/^No parking until ((?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) .+)$/, 'Proibido estacionar até $1'],
    [/^No parking until (.+)$/, (_, t) => 'Proibido estacionar ' + ate(t)],
    // (a curb paid by day and residents' at night, outside its paid hours: "Só residentes até seg. 9h" while theirs run, "Estacione
    // até sáb. 19h" before they begin, the day turned below)
    [/^Permit holders only until ((?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) .+)$/, 'Só residentes até $1'],
    [/^Park until ((?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) .+)$/, 'Estacione até $1'],
    [/^Permit holders only until (.+)$/, (_, t) => 'Só residentes ' + ate(t)],
    // the sheet's head while a rule is on: "Until 7PM" → "Até às 19h"; paid hours that run on past midnight end on another day
    // (scripts/cities/city-page.mjs paidRunEnd: São Paulo's night Zona Azul, 18h to 2h), "Until Tue 2AM" → "Até ter. 2h", the day
    // turned below as "Park until Sat 7PM" is
    [/^Until ((?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) .+)$/, 'Até $1'],
    [/^Until (\d.*|midnight|noon)$/, (_, t) => cap(ate(t))],
    // the car pill and its label: "Move by Tue 7AM", "Your car: move by Tue 7AM, in 3 days. Open its side"
    [/^Move by /, 'Mude-o até '], [/^(Your|The) car: /, (_, w) => (w === 'Your' ? 'O seu carro: ' : 'O carro: ')],
    [/\bmove by /, 'mude-o até '], [/\. Open its side$/, '. Abrir o seu lado'],
    // while the side's window is on: "Your car: sweeping now. Open its side", "… no parking now. …", "… permit holders only now. …"
    [/\bsweeping now\b/, 'limpeza agora'], [/\bno parking now\b/, 'proibido estacionar agora'], [/\bpermit holders only now\b/, 'só residentes agora'],
    // sides: "North side · every week", "Odd side"
    [/^(Odd|Even|Left|Right) side\b/, (_, s) => ({ Odd: 'Lado ímpar', Even: 'Lado par', Left: 'Lado esquerdo', Right: 'Lado direito' })[s]],
    [new RegExp(`^(${COMPASS}) side\\b`), (_, s) => 'Lado ' + SIDE[s]],
    [/ · no parking (.+), (tonight|now|today|tomorrow|tomorrow night)$/, (_, h, w) => ` · proibido estacionar ${h}, ${WHEN[w]}`],
    [/ · both sides$/, ' · ambos os lados'], [/ · where you are$/, ' · onde está'], [/ · across the street$/, ' · do outro lado'],
    [new RegExp(`^No parking (?=(?:${DOWS}) )`), 'Proibido estacionar '],
    // (a street page's side paid, then no parking, its no parking hours after the paid ones: "Pago todos os dias 18h–2h; proibido
    // estacionar todos os dias 2h–18h", São Paulo's night Zona Azul)
    [/; No parking\b/g, '; no parking'],
    // the schedule line and the hover card: "7AM to 9PM · no parking · in 3 days", "North side · permit holders only MON 7AM to 9PM"
    [/\bno parking every night\b/g, 'proibido estacionar todas as noites'], [/\bno parking every day\b/g, 'proibido estacionar todos os dias'],
    // (a street page's curb paid by day and residents' at night: "Pago seg. a sex. 9h–19h; só residentes no resto do tempo")
    [/\bpermit holders only the rest of the time\b/g, 'só residentes no resto do tempo'],
    [/\bpermit holders only\b/g, 'só residentes'], [/\bno parking\b/g, 'proibido estacionar'],
    // the hours last, once the sentences around them are Portuguese: "midnight to 7 AM" → "0h–7h"
    [/\bmidnight to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, h, m, ap) => '0h–' + end(h, m, ap)],
    // sign badges, uppercase: "8 TO 9AM", "12:30 TO 1:30PM", across noon "8AM TO 12PM", "7AM TO 9PM"
    [/\b(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap).toUpperCase()],
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => win(a, b, ap, c, d, ap2).toUpperCase()],
    [/\b(SUN|MON|TUE|WED|THU|FRI|SAT)\b/g, (_, d) => DOW_UP[d]],
    // windows: "7AM to 8AM", night "12 to 2 AM", the card's "5 to 6PM" (one AM or PM for both hours)
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM) to (\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, a, b, ap, c, d, ap2) => win(a, b, ap, c, d, ap2)],
    [/\b(\d{1,2})(?::(\d{2}))? to (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/~(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, h, m, ap) => 'por volta das ' + hr(h, m, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?\s?(AM|PM)\b/g, (_, a, b, ap) => hr(a, b, ap)],
    [/\buntil midnight\b/g, 'até à meia-noite'], [/\bnoon\b/g, '12h'], [/\bmidnight\b/g, 'meia-noite'],
    // off season (no city here has one), a month alone
    [new RegExp(`\\b([Nn])o sweeping until (${MONTHS_RE})\\b`, 'g'), (_, n, m) => (n === 'N' ? 'Sem' : 'sem') + ' limpeza até ' + MONTH[m]],
    [new RegExp(`\\bnext (?=(?:${DOWS})\\b)`, 'g'), 'próxima: '],
    [new RegExp(`^(${MONTHS_RE})$`), (_, m) => MONTH[m]],
    [new RegExp(`^(${Object.keys(SHORT).join('|')})$`), (_, m) => SHORT[m]],
    [new RegExp(`^Swept (${MONTHS_RE}) to (${MONTHS_RE})\\.`), (_, a, b) => `Limpeza de ${MONTH[a]} a ${MONTH[b]}.`],
    // dates: "Sun Oct 18", "Tue 10/20" (month/day → day/month), "Mon night 10/5"
    [new RegExp(`\\b(${DOWS}) (${MONS}) (\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + ' ' + MON[m]],
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + '/' + m + ' à noite'],
    [new RegExp(`\\b(${DOWS}) (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + n + '/' + m],
    [new RegExp(`\\b(${DOWS}) night\\b`, 'g'), (_, d) => DOW[d] + ' à noite'],
    [new RegExp(`\\b(${DOWS})\\b`, 'g'), (_, d) => DOW[d]],
    [/\bToday\b/g, 'Hoje'],
    // a range of dates: "qua. 16 dez. to sex. 18 dez." → "qua. 16 dez. a sex. 18 dez."
    [/(\d{1,2} (?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.) to (?=\w{3}\. \d)/g, '$1 a '],
    // countdowns and frequency
    [/\bin <1 hr\b/g, 'em menos de 1 h'], [/\bin (\d+) hr\b/g, 'daqui a $1 h'], [/\bin (\d+) days\b/g, 'daqui a $1 dias'], [/\bin (\d+) min\b/g, 'daqui a $1 min'],
    [/\btomorrow night\b/g, 'amanhã à noite'], [/\btonight\b/g, 'esta noite'], [/\btomorrow\b/g, 'amanhã'], [/\btoday\b/g, 'hoje'],
    [/ · now$/, ' · agora'],   // the schedule row while its window is on: "9h–19h · proibido estacionar · agora"
    [/ · sweeps (?=\S)/, ' · limpeza '],   // the hover card's "Lado oeste · sweeps TER 9h–11h"
    // the same countdowns alone, as the card's fact values under "In" and "Ends in": "6 days", "21 hr", "2 hr 5 min"
    [/^<1 hr$/, 'menos de 1 h'], [/^(\d+) hr\b/, '$1 h'], [/^(\d+) days$/, '$1 dias'], [/^1 day$/, '1 dia'],
    // the bottom bar's line: "Wed Nov 11 · 7° · Tap a curb for its rules"
    [/ · Tap a curb for its rules$/, ' · Toque num lado da rua para ver as regras'],
    [/\bevery week\b/g, 'todas as semanas'], [/\bevery night\b/g, 'todas as noites'], [/\bevery day\b/g, 'todos os dias'],
    [/\b1st\b/g, '1.ª'], [/\b2nd\b/g, '2.ª'], [/\b3rd\b/g, '3.ª'], [/\b4th\b/g, '4.ª'], [/\b5th\b/g, '5.ª'], [/ & /g, ' e '],
    // sides: "Switch to the North side side", "East · every week"
    [/^Switch to the (.+?) side$/, (_, s) => { const b = s.replace(/ side$/, '');
      return b === 'other' ? 'Mudar para o outro lado' : 'Mudar para o lado ' + (SIDE[b] || ({ Odd: 'ímpar', Even: 'par' })[b] || b.toLowerCase()); }],
    [new RegExp(`^(${COMPASS})( ·|$)`), (_, s, rest) => cap(SIDE[s]) + rest],
    // house numbers and cross streets: "500 to 555", "· Rua A to Rua B" → "· entre Rua A e Rua B"
    [/^(\d+) to (\d+)(?= |$)/, '$1 a $2'], [/^· (.+) to (.+)$/, '· entre $1 e $2'],
    // the alerts panel
    [/^(\d+) of (\d+)$/, '$1 de $2'], [/^Next sweep /, 'Próxima restrição: '], [/^Where you parked: /, 'O seu carro: '], [/^Pings you /, 'Avisa-o '],
    [/ and (?=\d|seg|ter|qua|qui|sex|sáb|dom|amanhã)/g, ' e '],
    [/^In ([^.]+)\. Its next sweep shows on that map\.$/, 'Em $1. O que lá se aplica está nesse mapa.'], [/^Open the (.+) map$/, 'Abrir o mapa de $1'],
    [/^You're outside (.+?), in (.+)\.$/, 'Está fora de $1, em $2.'],
    // the welcome card's cities and the menu's
    [/^(\d+) cities, or ask for yours$/, '$1 cidades, ou peça a sua'], [/^(\d+) cities$/, '$1 cidades'],
    [/^\+(\d+) more, see all →$/, '+$1, ver todas →'], [/^see all →$/, 'ver todas →'],
    // toasts with values
    [/^Sweep alert set for /, 'Alerta ativado para '], [/^Alerts off for /, 'Alertas desativados para '], [/^Could not enable alerts: /, 'Não foi possível ativar os alertas: '],
    [/^No (?:swept )?street matched "(.+)"\.$/, 'Nenhuma rua corresponde a «$1».'],
    [/^No matching (.+?) street\. Try an address like “(.+)”\.$/, 'Nenhuma rua de $1 corresponde. Experimente, por exemplo, «$2».'],
    [/^~([\d,]+) (.+?) blocks are swept on (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)s\. The colored ones are the blocks to move off\.$/,
      (_, n, c, d) => `~${num(n)} troços de ${c} têm restrições ${DAY_PL[d]}. Os coloridos são os que deve deixar livres.`],
    // the parking timer: "Ends 15:40", "in 1 hr 20 min", "Timer set: …", "Timer · 2 hr", "Timer · paid until"
    [/^Timer · paid until$/, 'Temporizador · pago até'], [/^Timer · /, 'Temporizador · '],
    [/^Ends (.+)$/, (_, t) => 'Acaba às ' + en24(t)], [/^Timer set: ends /, 'Temporizador ativado: acaba às '], [/^Timer extended: ends /, 'Temporizador prolongado: acaba às '],
    [/^Timer moved here: ends /, 'Temporizador mudado para aqui: acaba às '], [/\. We'll ping you about 10 minutes before\.$/, '. Avisamo-lo cerca de 10 minutos antes.'],
    [/^Starting one here replaces your timer on (.+), which ends (.+)\.$/, 'Um novo aqui substitui o temporizador em $1, que acaba às $2.'],
    [/\bin under a minute\b/g, 'daqui a menos de um minuto'], [/^(\d+) hr (\d+) min$/, '$1 h $2 min'], [/\b(\d+) hr\b/g, '$1 h'],
    [/^Also on for /, 'Também ativo para '], [/^(\d+) of (\d+) alerts in use$/, '$1 de $2 alertas em uso'],
    [/^On · (light|normal|intense)$/, (_, l) => 'Ativo · ' + { light: 'leve', normal: 'normal', intense: 'intenso' }[l]],
    [/^You can have alerts on for (\d+) curbs at a time\. To add this one, open one of them and turn its alerts off\.$/,
      'Pode ter alertas ativos para $1 lados de rua de cada vez. Para juntar este, abra um deles e desative os seus alertas.'],
    // texts that leave the page (CURB_PT.text): a calendar event's title, the share texts
    [/^🧹 Move car: street sweeping \((.+)\)$/, '🧹 Mudar o carro: restrição ($1)'], [/^I parked on /, 'Estacionei em '], [/ Next sweep /, ' Próxima restrição: '],
    [/\(([^()]+?) to ([^()]+)\)(?=[:,.]|$)/, '(entre $1 e $2)'],
    [/, (?:Northeast|Northwest|Southeast|Southwest|North|South|East|West) side(?: side)?\./, (m) => ', lado ' + SIDE[m.slice(2).split(' ')[0]] + '.'],
  ];
  RULES.push(
    [/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}(?:(?:, | and | e )\d{1,2}(?!\d))*)/g, (_, m, ds) => `${ds.replace(/ and /g, ' e ')} ${MON[m]}`],
    [/(\d{1,2} (?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.), (\d{4})\b/g, '$1 $2'], [/\b(\d{4}) and (?=\d)/g, '$1 e '],
    [/\ball day on /g, 'todo o dia em '], [/\ball day\b/g, 'todo o dia'], [/, also on holidays\b/g, ', também nos feriados'],
    [/; holidays (?=\d)/g, '; feriados '],   // a street page's holiday hours (city-hoods.mjs: São Paulo's), "…; feriados 8h–18h"
    [/\b(seg|ter|qua|qui|sex|sáb|dom)\. to (seg|ter|qua|qui|sex|sáb|dom)\./g, '$1. a $2.'],
    [/^Paid (?=\S)/, 'Pago '], [/^Permit holders only (?=\S)/, 'Só residentes '],
    [/^At ([A-Z'].*)$/, (_, x) => 'Junto ' + art(x)], [/^([A-Z0-9'][^·;:€]*?) to ([A-Z0-9'][^·;:€]*)$/, 'entre $1 e $2'],
  );
  // last, on every text, fixed ones too: an hour's window never breaks across lines ("9h–19h": word joiners hold the dash), an
  // amount stays with its sign ("0,85 €"), a number with its unit ("2 h", "30 min", São Paulo's fine's "5 pontos")
  const TYPESET = [[/(\dh(?:\d\d)?)–(\d)/g, `$1${WJ}–${WJ}$2`], [/(\d) (€|h|min|horas?|dias?|pontos?)(?=$|[\s.,;:/)])/g, `$1${NB}$2`]];

  // ---- Brazil's Portuguese ('pt-BR': São Paulo), a dialect over the same tables, in the words CET, the Zona Azul apps and São
  // Paulo's signs use: "vaga" for a parking space (Portugal's "lugar"), "quadra" for a block (CET's "face de quadra"; Portugal's
  // "troço"), "multa", "guinchado", "placa" for a sign ("sinal" is a traffic light in Brazil), "Tire o carro" (move it off the
  // street), "tela", "celular", "compartilhar", "baixar", "o app", "Ajustes" (the iPhone's Settings) and "configurações", "a
  // Prefeitura" (Portugal's "Câmara"; a Câmara is Brazil's city council). The register is CET's ("Use 1 CAD para 1 hora",
  // "Observe sempre a placa"): the same imperatives as Portugal's third person, with "você" where a pronoun is needed ("Avisamos
  // você", never Portugal's "Avisamo-lo", which reads stiff in Brazil) and a possessive without its article ("seu carro", "sua
  // vaga"). Money as Brazil writes it, the sign first: "R$ 6,95"; thousands with a point ("3.578 quadras"), the first of a month
  // an ordinal ("1º de janeiro"), "Grátis até", "até às 19h" but "até a 1h" and "até às 24h", and São Paulo's districts with their
  // articles ("no Tatuapé", "na Sé"; SP_ART). EXACT_BR and ATTR_BR replace whole strings; BR, applied after
  // the base rules on every text, swaps the words, their articles with them where the gender changes (o troço → a quadra, o lugar
  // → a vaga, o sinal → a placa, a app → o app). Portugal's words never change: none of this runs on a 'pt-PT' page. ----
  const EXACT_BR = {
    'CURB in more cities, or ask for yours': 'O CURB em outras cidades, ou peça a sua', 'Get the iOS app': 'Baixar o app para iOS', 'Report a bug': 'Informar um erro',
    'Join on Google Play': 'Participe pelo Google Play', 'Android beta: join on Google Play': 'Android beta: participe pelo Google Play',
    'Find your spot': 'Encontre sua vaga', 'Tap locate, search a street, or tap the map where you parked.': 'Use sua localização, pesquise uma rua ou toque no mapa onde você estacionou.',
    'New here? What CURB does →': 'Primeira vez? O que o CURB faz →',
    'Part of the map didn\'t download. Check your connection and try again.': 'Parte do mapa não foi baixada. Verifique a conexão e tente de novo.',
    'Loading zones': 'Carga e descarga', 'A preview': 'Uma prévia', 'a preview': 'uma prévia', 'move it now': 'tire o carro agora',
    // the verdict over a free hour and the badges: "Grátis até sáb. 7h", as a driver says it (Portugal's "Gratuito")
    'Free until': 'Grátis até', 'Free all day': 'Grátis o dia todo', 'Free': 'Grátis', 'FREE': 'GRÁTIS',
    // outside a Zona Azul side's paid hours, the plate's word (city.json followSign, owner pick 2026-12-19, "Follow the plate"): "Fora do
    // horário pago / Siga a placa", in the verdict, the other side's row and fact, the hover card and the legend
    'Posted sign': 'Siga a placa', 'Outside the paid hours': 'Fora do horário pago',
    'Get the free iPhone app': 'Baixar o app gratuito para iPhone', 'Add to Home Screen': 'Adicionar à Tela de Início',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Adicione este mapa à Tela de Início para receber alertas no iPhone:',
    'Open CURB from its new icon, then tap': 'Abra o CURB pelo novo ícone e toque em',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': 'Já está na Tela de Início? Abra pelo ícone (e não pelo Safari) e tente de novo.',
    'Add CURB to your Home Screen': 'Adicione o CURB à Tela de Início',
    'Safari on iPhone shows alerts only from a Home Screen web app: tap Share, then Add to Home Screen, and turn alerts on from there.':
      'No iPhone, o Safari só mostra alertas de um app web na Tela de Início: toque em Compartilhar, depois em Adicionar à Tela de Início, e ative os alertas por lá.',
    'Calendar file (.ics)': 'Arquivo de calendário (.ics)', 'Loud. Urgent. MOVE THE CAR.': 'Alto. Urgente. TIRE O CARRO.', 'Dry. The receipts do the talking': 'Seco. Os fatos falam por si',
    // the sheet's line under its card: "A placa na rua prevalece. As placas temporárias e os feriados têm prioridade."
    'The': 'A', 'posted sign': 'placa na rua', 'wins. Temporary signs & holidays override.': 'prevalece. As placas temporárias e os feriados têm prioridade.',
    'Doesn\'t match the posted sign?': 'Não corresponde à placa?', 'Report a fix →': 'Informar um erro →',
    'No alerts on yet.': 'Você ainda não tem alertas ativos.', 'Tap the curb where you parked, then': 'Toque no lado da rua onde você estacionou e depois em',
    '. You can have alerts on for up to 5 curbs.': '. Você pode ter alertas ativos para até 5 lados de rua.', 'Not getting alerts? ▸': 'Não está recebendo os alertas? ▸',
    'A Focus or Do Not Disturb mode holds alerts back.': 'O modo Foco ou o Não Perturbe pode silenciar os alertas.', 'No sweep coming up here.': 'Nada para avisar aqui por enquanto.',
    'I moved my car': 'Já tirei o carro', 'Moved your car?': 'Tirou o carro?', 'Undo': 'Desfazer',
    // (the car's spot, saved by the iPhone app, forgotten once it has left: "Vaga liberada", and alerts where it parks next)
    'Parking spot cleared. CURB will alert you where you park next.': 'Vaga liberada. O CURB avisa você na próxima vez que estacionar.',
    'Couldn\'t clear the spot, try again.': 'Não foi possível liberar a vaga. Tente de novo.',
    'Alerts aren\'t on for this curb anymore.': 'Os alertas não estão mais ativos para este lado da rua.', 'Couldn\'t reach CURB. Try again.': 'Não foi possível conectar ao CURB. Tente de novo.',
    'Pick the time your meter runs out.': 'Escolha a hora em que acaba o tempo pago.', 'Back online. Refreshing.': 'Conexão restabelecida. Atualizando.', 'Found you.': 'Encontramos você.',
    'Saved. Each curb\'s alerts switch to it when you next open that curb.': 'Salvo. Os alertas de cada lado de rua mudam quando você abri-lo de novo.',
    'Couldn\'t load this block\'s rules. Tap it, or pan and try again.': 'Não foi possível carregar as regras desta quadra. Toque nela ou mova o mapa e tente de novo.',
    'Couldn\'t get a fix in time. Try again, or tap where you parked.': 'A localização demorou demais. Tente de novo ou toque onde você estacionou.',
    'CURB isn\'t in your area yet.': 'O CURB ainda não está na sua região.', 'Zoom in on your block to see its rules.': 'Dê zoom na sua quadra para ver as regras.',
    'Link copied. Text it to a friend.': 'Link copiado. Mande para alguém.', 'Link copied. Text it to whoever asked.': 'Link copiado. Mande para quem pediu.',
    'Link copied. Send it to whoever needs the car.': 'Link copiado. Mande para quem precisa do carro.', 'Your car': 'Seu carro',
    'You moved your car: no more pings this sweep': 'Você tirou o carro: não há mais avisos desta vez',
    'Pickup': 'Picape', 'Van': 'Van', 'Convertible': 'Conversível', 'Sports car': 'Esportivo', 'Surf wagon': 'Perua com prancha de surfe',
    'Reminder downloaded. Open it to add to your calendar.': 'Lembrete baixado. Abra o arquivo para adicionar ao calendário.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'As cores que você procura estão ocultas. Mostre de novo na legenda (embaixo, à esquerda).',
    'Request it, and we\'ll look at building it': 'Peça a sua cidade, e vamos ver como incluí-la', 'Copy this link:': 'Copie este link:',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Os alertas estão desativados neste dispositivo. Toque em Alertas em um lado da rua para ativá-los de novo.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Os alertas estão desativados neste dispositivo. Toque em Alertas para ativá-los de novo.',
    'Update the app from the App Store to test on iPhone. Your alerts still work.': 'Atualize o app na App Store para testar no iPhone. Seus alertas continuam funcionando.',
    'This browser can\'t show alerts, so it can\'t ping you when time\'s almost up.': 'Este navegador não mostra alertas, por isso não pode avisar você quando o tempo estiver acabando.',
    'Couldn\'t load the schedule. Its alerts still work.': 'Não foi possível carregar o horário. Os alertas continuam funcionando.',
    'Precise Location is off for CURB, so this is approximate': 'A Localização Exata está desativada para o CURB: a posição é aproximada',
    'Location is blocked. Allow Safari Websites in Settings › Privacy › Location Services, or tap where you parked.':
      'A localização está bloqueada. Permita Sites do Safari em Ajustes › Privacidade › Serviços de Localização, ou toque onde você estacionou.',
    'Location is off for CURB. Turn it on in Settings › CURB › Location, or tap where you parked.': 'A localização está desativada para o CURB. Ative em Ajustes › CURB › Localização, ou toque onde você estacionou.',
    'Location is off for CURB. Turn it on in Settings › Apps › CURB › Permissions, or tap where you parked.': 'A localização está desativada para o CURB. Ative em Configurações › Apps › CURB › Permissões, ou toque onde você estacionou.',
    'Off in iPhone Settings': 'Desativadas nos Ajustes do iPhone',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB first.': 'As notificações do CURB estão desativadas. Ative primeiro em Ajustes → Notificações → CURB.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB, then test again.': 'As notificações do CURB estão desativadas. Ative em Ajustes → Notificações → CURB e teste de novo.',
    // the readable pages
    'Get the app': 'Baixar o app', 'Can CURB remind me?': 'O CURB pode me avisar?', 'The posted sign always wins': 'A placa na rua sempre prevalece',
    'The posted sign always wins.': 'A placa na rua sempre prevalece.', 'City page': 'Página da Prefeitura',
    ': temporary signs and holidays override everything here.': ': as placas temporárias e os feriados têm prioridade sobre tudo o que está aqui.',
    ': temporary signs override everything here.': ': as placas temporárias têm prioridade sobre tudo o que está aqui.',
    'a ticket, sometimes a tow': 'uma multa e, às vezes, o guincho', 'a ticket, and a tow': 'uma multa e o guincho', 'Nearby': 'Por perto',
    'Open a street for its blocks: the cross streets and house numbers, then each side\'s days and hours, as the data gives them.':
      'Abra uma rua para ver suas quadras: os cruzamentos e a numeração, depois os dias e o horário de cada lado, como estão nos dados.',
    // the holidays (city.json, in English: scripts/cities/sao-paulo.mjs holidaysOf), by the names of the City's calendar
    'New Year\'s Day': 'Confraternização Universal', 'São Paulo\'s Anniversary': 'Aniversário de São Paulo', 'Good Friday': 'Paixão de Cristo',
    'Tiradentes': 'Tiradentes', 'Labour Day': 'Dia do Trabalho', 'Corpus Christi': 'Corpus Christi', 'Constitutionalist Revolution': 'Revolução Constitucionalista',
    'Independence Day': 'Independência do Brasil', 'Our Lady of Aparecida': 'Nossa Senhora Aparecida', 'All Souls\' Day': 'Finados',
    'Republic Day': 'Proclamação da República', 'Black Consciousness Day': 'Dia da Consciência Negra', 'Christmas Day': 'Natal',
  };
  const ATTR_BR = { 'Center map on this block': 'Centralizar o mapa nesta quadra', 'Center on this block': 'Centralizar nesta quadra', 'Change calendar type': 'Mudar o tipo de calendário',
    'Zoom in': 'Aumentar o zoom', 'Zoom out': 'Diminuir o zoom' };
  // São Paulo's districts (city.json neighborhoods) said with an article, and which: "no Brás", "na Mooca"
  const SP_ART = { 'Água Rasa': 'a', 'Barra Funda': 'a', 'Bela Vista': 'a', 'Belém': 'o', 'Bom Retiro': 'o', 'Brás': 'o', 'Cambuci': 'o', 'Campo Belo': 'o',
    'Carrão': 'o', 'Casa Verde': 'a', 'Consolação': 'a', 'Ipiranga': 'o', 'Itaim Bibi': 'o', 'Itaim Paulista': 'o', 'Jabaquara': 'o', 'Jardim Paulista': 'o',
    'Lajeado': 'o', 'Lapa': 'a', 'Liberdade': 'a', 'Mooca': 'a', 'Pari': 'o', 'Penha': 'a', 'República': 'a', 'Sacomã': 'o', 'Saúde': 'a', 'Sé': 'a',
    'Socorro': 'o', 'Tatuapé': 'o', 'Vila Curuçá': 'a', 'Vila Formosa': 'a', 'Vila Leopoldina': 'a', 'Vila Maria': 'a', 'Vila Mariana': 'a', 'Vila Matilde': 'a',
    'Vila Medeiros': 'a', 'Vila Prudente': 'a' };
  const SP_NAMES = Object.keys(SP_ART).join('|');
  // what a lookbehind does, without one: Safari before 16.4 can't parse a lookbehind, and a single one made it refuse this whole
  // file, so Lisbon's and São Paulo's pages stayed in English on those iPhones. after(re, ok) replaces as re would behind one: a match
  // counts where ok(s, at) holds of the text before it, and one where it doesn't is tried again from its next character, as the
  // engine would, never from its end, which could skip a match that counts inside it ("seus lugares" in "nos seus lugares"). The
  // engine writes each replacement itself (one, the same pattern held at the match), so a $1 or a function's arguments are as before.
  const after = (re, ok) => {
    const find = new RegExp(re.source, re.flags.replace('g', '') + 'g'), one = new RegExp(re.source, re.flags.replace('g', '') + 'y');
    return { [Symbol.replace](s, rep) {
      let out = '', last = 0, m;
      find.lastIndex = 0;
      while ((m = find.exec(s))) {
        const at = m.index;
        if (ok(s, at)) {
          one.lastIndex = at;
          const r = s.replace(one, rep), end = at + m[0].length;
          out += s.slice(last, at) + r.slice(at, r.length - s.length + end);
          last = end;
          if (!re.global) break;
          if (end > at) continue;
        }
        find.lastIndex = at + (find.unicode && s.codePointAt(at) > 0xffff ? 2 : 1);
      }
      return out + s.slice(last);
    } };
  };
  // the code point before at, an astral letter's two halves together (taken out first: a class before an end anchor misses an
  // astral letter in V8), and no letter or digit there
  const before = (s, at) => [...s.slice(Math.max(0, at - 2), at)].pop() || '';
  const alone = (s, at) => !/[\p{L}\p{N}]/u.test(before(s, at));
  // a word alone, accents included (JavaScript's \b knows no "ã" or "ç"): wb('troço') never matches inside "destroços"
  const wb = (src, f = 'g') => after(new RegExp(`(?:${src})(?![\\p{L}\\p{N}])`, f + 'u'), alone);
  const BR = [
    // the words with an article or a pronoun that change with them, first
    [wb('(a|n)o ecrã principal'), (_, p) => (p === 'a' ? 'à' : 'na') + ' Tela de Início'], [wb('o ecrã bloqueado'), 'a tela bloqueada'], [wb('o ecrã'), 'a tela'], [wb('ecrã'), 'tela'],
    [wb('nas Definições'), 'nos Ajustes'], [wb('das Definições'), 'dos Ajustes'], [wb('Definições'), 'Ajustes'], [wb('definições'), 'configurações'],
    [wb('Partilhar'), 'Compartilhar'], [wb('partilhar'), 'compartilhar'], [wb('partilha'), 'compartilha'],
    [wb('Descarregar'), 'Baixar'], [wb('descarregad([ao])'), 'baixad$1'], [wb('ficheiro'), 'arquivo'],
    [wb('Coima'), 'Multa'], [wb('coimas'), 'multas'], [wb('coima'), 'multa'], [wb('rebocad([ao]s?)'), 'guinchad$1'], [wb('reboque'), 'guincho'], [wb('por vezes'), 'às vezes'],
    [wb('Verifique a ligação'), 'Verifique a conexão'], [wb('Ligação copiada'), 'Link copiado'], [wb('esta ligação'), 'este link'], [wb('ligação'), 'link'],
    // a block: "troço" (m.) → "quadra" (f.), its articles with it
    [wb('([Nn]|[Dd])?([Ee])ste troço'), (_, p, e) => (p || '') + e + 'sta quadra'], [wb('([Nn]|[Dd])?([Ee])stes troços'), (_, p, e) => (p || '') + e + 'stas quadras'],
    [wb('([nd]?)o seu troço'), (_, p) => (p ? p + 'a' : 'a') + ' sua quadra'], [wb('seu troço'), 'sua quadra'], [wb('seus troços'), 'suas quadras'],
    [wb('([Nn]?)[Uu]m troço'), (_, p) => (p ? 'em uma' : 'uma') + ' quadra'], [wb('([nd])o troço'), '$1a quadra'], [wb('([nd])os troços'), '$1as quadras'],
    [wb('o troço'), 'a quadra'], [wb('os troços'), 'as quadras'], [wb('Troço'), 'Quadra'], [wb('troço'), 'quadra'], [wb('troços'), 'quadras'],
    [wb('Os coloridos são os que deve deixar livres'), 'As coloridas são as que você deve deixar livres'], [wb('Estão todos aqui em baixo'), 'Estão todas aqui embaixo'],
    // a parking space: "lugar" (m.) → "vaga" (f.)
    [wb('([Oo]s )?[Ss]eus lugares'), (m) => (/^[OS]/.test(m) ? 'Suas' : 'suas') + ' vagas'], [wb('([Oo] )?[Ss]eu lugar'), (m) => (/^[OS]/.test(m) ? 'Sua' : 'sua') + ' vaga'], [wb('Num lugar pago'), 'Em uma vaga paga'],
    [wb('num lugar'), 'em uma vaga'], [wb('[Uu]m lugar'), (m) => (m[0] === 'U' ? 'Uma' : 'uma') + ' vaga'], [wb('dos lugares pagos'), 'das vagas pagas'], [wb('lugares pagos'), 'vagas pagas'],
    [wb('lugar pago'), 'vaga paga'], [wb('([nd])os lugares'), '$1as vagas'], [wb('([Oo])s lugares'), (_, o) => (o === 'O' ? 'As' : 'as') + ' vagas'], [wb('([nd])o lugar'), '$1a vaga'],
    [wb('o lugar'), 'a vaga'], [wb('Lugar'), 'Vaga'], [wb('lugares'), 'vagas'], [wb('lugar'), 'vaga'],
    // a sign: "sinal" (m.) → "placa" (f.); in Brazil a "sinal" is a traffic light
    [wb('O sinal na rua prevalece sempre'), 'A placa na rua sempre prevalece'], [wb('o sinal na rua prevalece sempre'), 'a placa na rua sempre prevalece'],
    [wb('O sinal na rua tem sempre a última palavra'), 'A placa na rua sempre tem a última palavra'], [wb('O sinal na rua'), 'A placa na rua'], [wb('o sinal na rua'), 'a placa na rua'],
    [wb('([Oo])s sinais temporários'), (_, o) => (o === 'O' ? 'As' : 'as') + ' placas temporárias'], [wb('Leia os sinais'), 'Leia as placas'], [wb('([Oo]s )?seus sinais'), 'suas placas'],
    [wb('([Vv])er o sinal'), '$1er a placa'], [wb('ao sinal'), 'à placa'], [wb('do sinal'), 'da placa'], [wb('o sinal'), 'a placa'], [wb('os sinais'), 'as placas'],
    // the app: feminine in Portugal, masculine in Brazil
    [wb('([nd]?)a app'), (_, p) => (p || '') + 'o app'], [wb('([nd]?)as apps'), (_, p) => (p || '') + 'os apps'], [wb('app gratuita'), 'app gratuito'],
    // the City: Portugal's Câmara is Brazil's Prefeitura
    [wb('da Câmara'), 'da Prefeitura'], [wb('Câmara'), 'Prefeitura'],
    // moving the car off the street: "Tire o carro"
    [wb('Mude-o até'), 'Tire o carro até'], [wb('mude-o até'), 'tire o carro até'], [wb('Mude-o'), 'Tire o carro'], [wb('mude-o'), 'tire o carro'],
    [wb('Mude o carro'), 'Tire o carro'], [wb('mude o carro'), 'tire o carro'], [wb('MUDE O CARRO'), 'TIRE O CARRO'], [wb('Mudar o carro'), 'Tirar o carro'], [wb('mudar o carro'), 'tirar o carro'],
    [wb('Mudou o carro'), 'Tirou o carro'], [wb('mudou o carro'), 'tirou o carro'], [wb('Já mudei o carro'), 'Já tirei o carro'],
    // the reader: "você" where Portugal's verb carries the pronoun
    [wb('Avisamo-lo'), 'Avisamos você'], [wb('avisamo-lo'), 'avisamos você'], [wb('Avisa-o'), 'Avisa você'], [wb('avisa-o'), 'avisa você'], [wb('avisam-no'), 'avisam você'],
    [wb('Encontrámo-lo'), 'Encontramos você'], [wb('pode avisar-me'), 'pode me avisar'],
    [/^Está (no mapa|fora) de /u, 'Você está $1 de '], [/^Pode ter alertas/u, 'Você pode ter alertas'], [wb('Para juntar este'), 'Para incluir este'],
    [/^Está tudo\./u, 'Tudo certo.'], [/^Anulado\./u, 'Desfeito.'], [wb('Anulado'), 'Desfeito'], [wb('Anular'), 'Desfazer'],
    // a possessive without its article ("seu carro", "sua localização"), as Brazil writes it; after a preposition it stays ("do seu
    // lado"), and so does the article of a possessive that stands for its noun ("ou peça a sua") or follows "todos" ("todas as suas ruas")
    [after(/(^|[\s(“])([OoAa]s?) (seus?|suas?|meus?|minhas?)(?=\s+[\p{L}\p{N}])/gu,
      (s, at) => { const w = /[Tt]od[oa]s?$/.exec(s.slice(Math.max(0, at - 5), at)); return !w || /\p{L}/u.test(before(s, at - w[0].length)); }),
      (_, pre, art, p) => pre + (/^[OA]/.test(art) ? p[0].toUpperCase() + p.slice(1) : p)],
    // contractions Portugal writes and Brazil spells out
    [wb('Num'), 'Em um'], [wb('Numa'), 'Em uma'], [wb('num'), 'em um'], [wb('numa'), 'em uma'], [wb('noutr([oa]s?)'), 'em outr$1'],
    // the progressive: Portugal's "a carregar", Brazil's "carregando"
    [wb('([Aa]) (guardar|carregar|anular|enviar|desativar|atualizar)'), (_, a, v) => { const g = { guardar: 'salvando', carregar: 'carregando', anular: 'desfazendo', enviar: 'enviando', desativar: 'desativando', atualizar: 'atualizando' }[v];
      return a === 'A' ? g[0].toUpperCase() + g.slice(1) : g; }],
    [wb('está a acabar'), 'está acabando'], [wb('estiver a acabar'), 'estiver acabando'],
    // (what a holiday leaves of a city's no parking hours, the about page: São Paulo's night Zona Azul's run on them)
    [wb('continuam a aplicar-se'), 'continuam valendo'],
    // a street page's paid side whose other hours are the plate's (city-hoods.mjs, city.json followSign): "…; outras horas: siga a placa"
    [/; other hours: follow the posted sign$/u, '; outras horas: siga a placa'],
    // tonight as Brazil says it, as its pushes do ("Tire o carro hoje à noite"): a no parking window from the small hours, "Quando hoje à noite"
    [wb('Esta noite'), 'Hoje à noite'], [wb('esta noite'), 'hoje à noite'],
    [wb('[Gg]uardado'), (m) => (m[0] === 'G' ? 'Salvo' : 'salvo')], [wb('[Gg]uardar'), (m) => (m[0] === 'G' ? 'Salvar' : 'salvar')],
    [wb('[Cc]ontactar'), (m) => (m[0] === 'C' ? 'Contatar' : 'contatar')], [wb('factos'), 'fatos'], [wb('facto'), 'fato'],
    [wb('todo o dia'), 'o dia todo'], [wb('Todo o dia'), 'O dia todo'], [wb('por agora'), 'por enquanto'], [wb('em baixo'), 'embaixo'],
    [wb('[Cc]ontribuidores do OpenStreetMap'), (m) => (m[0] === 'C' ? 'Colaboradores' : 'colaboradores') + ' do OpenStreetMap'], [wb('Centrar'), 'Centralizar'],
    [wb('Experimente, por exemplo,'), 'Tente, por exemplo,'], [/«([^»]*)»/gu, '“$1”'], [/N\.os /gu, 'Nºs '], [/N\.º /gu, 'Nº '], [/(\d)\.ª/gu, '$1ª'],
    [wb('[Pp]ré-visualização'), (m) => (m[0] === 'P' ? 'Prévia' : 'prévia')], [/(Seu carro|O carro): tire o carro até/u, '$1: tire até'],
    [wb('([Ll]ado) este'), '$1 leste'], [wb('Brazil'), 'Brasil'], [/^Paga-se para estacionar em (.+) hoje\?$/u, 'É preciso pagar para estacionar em $1 hoje?'],
    // a source's date as Brazil's references give it ("acesso em 18 dez. 2026"), and the first of a month an ordinal ("1º de janeiro")
    [wb('obtida a'), 'acesso em'], [wb('gerado a'), 'gerado em'], [after(/1 de (janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?![\p{L}])/gu, alone), '1º de $1'],
    [wb('O que lá se aplica'), 'O que vale lá'], [wb('para o ver'), 'para ver'], [wb('Uma rua que deixa em branco é uma que os dados não incluem'), 'Uma rua em branco no mapa não está nos dados'],
    [wb('como o mapa do CURB as tem'), 'como estão no mapa do CURB'], [wb('seguem a hora de'), 'seguem o horário de'], [wb('([Tt])oque onde estacionou'), '$1oque onde você estacionou'],
    // paying: "é preciso pagar" (Portugal's "paga-se"), "a maioria das vagas"
    [wb('paga-se no horário indicado'), 'é preciso pagar no horário indicado'], [wb('paga-se como de costume'), 'é preciso pagar normalmente'],
    [wb('Também se paga nos feriados'), 'Também é preciso pagar nos feriados'], [wb('([Nn])a maior parte das vagas pagas'), '$1a maioria das vagas pagas'],
    // the clock: "Sáb. e dom." for the weekend; midnight as the end of a day, "até às 24h" (the paid card's "7h–24h", and a verdict that
    // fits its line: "até à meia-noite" breaks in two at 390 px), and "até a 1h", not Portugal's "até à"
    [/(^|· |[^\p{L}])([Ss])áb\. a dom\./gu, (_, pre, s) => pre + (pre === '· ' ? 's' : s) + 'áb. e dom.'],   // (after "·" in small letters, as "· sábado")
    [wb('([Aa])té à meia-noite'), '$1té às 24h'], [wb('([Aa])té à (1h(?:\\d\\d)?)'), '$1té a $2'],
    // the bottom bar, one line at 390 px with any date: "qua. 23 dez. · 33° · Toque na rua e veja as regras"
    [/ · Toque em um lado da rua para ver as regras$/u, ' · Toque na rua e veja as regras'],
    // São Paulo's districts that take an article, as paulistanos say them: "no Tatuapé", "na Sé", "na Vila Mariana" (and "em Moema",
    // "em Pinheiros", "em Santana", which take none)
    [wb(`(em|de|Em|De) (${SP_NAMES})`), (_, p, x) => ({ em: 'n', Em: 'N', de: 'd', De: 'D' })[p] + SP_ART[x] + ' ' + x],
    [new RegExp(`^Abrir (${SP_NAMES}) no mapa`, 'u'), (_, x) => `Abrir ${SP_ART[x]} ${x} no mapa`],
  ];

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  let DIALECT = 'pt-PT';
  // the word for a city's neighborhoods: its own (startI18n's `hood`: Lisbon's parishes, "freguesia"), else "bairro"
  let OWN_HOOD = '';
  const hood = () => OWN_HOOD || 'bairro', hoods = () => ({ freguesia: 'freguesias', bairro: 'bairros' })[hood()] || hood() + 's';
  // its articles: a "freguesia" is feminine ("todas as freguesias"), a "bairro" masculine ("todos os bairros")
  const fem = () => /a$/.test(hood());
  const G = (f, m) => (fem() ? f : m);
  const HOODS = { Neighborhoods: () => cap(hoods()), 'Street cleaning by neighborhood': () => 'Por ' + hood(), 'Every neighborhood': () => G('Todas as ', 'Todos os ') + hoods(),
    'Nearby neighborhoods': () => cap(hoods()) + (DIALECT === 'pt-BR' ? G(' próximas', ' próximos') : ' perto') };
  function pt(text, fact) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    let s;
    const key = core.replace(/ /g, ' ');   // the page keeps a last word on its line with a no-break space ("leave the&nbsp;car.")
    if (fact && has(FACT, core)) s = FACT[core];
    else if (has(HOODS, key)) s = HOODS[key]();
    else if (DIALECT === 'pt-BR' && has(EXACT_BR, key)) s = EXACT_BR[key];
    else if (has(EXACT, key)) s = EXACT[key];
    else {
      s = core;
      for (const [en, t] of PHRASES) if (s.includes(en)) s = s.split(en).join(t);
      for (const [re, rep] of RULES) s = s.replace(re, rep);
    }
    return lead + finish(s) + tail;
  }
  // last on every text: Brazil's words on a pt-BR page, then the typesetting
  function finish(s) {
    if (DIALECT === 'pt-BR') for (const [re, rep] of BR) s = s.replace(re, rep);
    for (const [re, rep] of TYPESET) s = s.replace(re, rep);
    return s;
  }
  const skip = (el) => !el || el.closest('script,style,noscript,.leaflet-tile-pane,[data-no-i18n]');
  const done = new WeakMap();   // node → the Portuguese it was given, so a re-render of the same text is translated again
  function translateText(n) {
    if (skip(n.parentElement)) return;
    if (done.get(n) === n.data) return;
    const t = pt(n.data, !!(n.parentElement && n.parentElement.classList.contains('fl')));
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      // (set only when it changes: setting an attribute to the value it has is a mutation too, which wakes the observer again)
      if (v && has(HOODS, v.trim())) { const t = HOODS[v.trim()](); if (t !== v) el.setAttribute(a, t); }
      else if (v && DIALECT === 'pt-BR' && has(ATTR_BR, v.trim())) { const t = ATTR_BR[v.trim()]; if (t !== v) el.setAttribute(a, t); }
      else if (v && has(ATTR, v.trim())) { const t = finish(ATTR[v.trim()]); if (t !== v) el.setAttribute(a, t); }
      // labels built with a value ("Switch to the North side side", "Lisbon parking map") go through the rules
      else if (v && /\b(side|block|curb|parked|car|map|Map|Pickup|Van|Taxi|Convertible|wagon)\b/.test(v)) { const t = pt(v); if (t !== v) el.setAttribute(a, t); }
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
    if (fixed()) return 'pt';
    let v = ''; try { v = localStorage.getItem('curbLang') || ''; } catch (_) {}
    if (v === 'pt' || v === 'en') return v;
    // Portuguese by default, as the French and Spanish pages are in theirs (owner pick 2026-12-13): English only for a browser
    // whose first language is English. Never the IP: it says where someone is, not what they read.
    return /^en\b/i.test(navigator.language || '') ? 'en' : 'pt';
  }
  function setLang(v) {
    try { localStorage.setItem('curbLang', v); } catch (_) {}
    if (fixed()) { const a = document.querySelector('link[rel="alternate"][hreflang="en"]'); location.href = a ? new URL(a.href).pathname : '/'; return; }   // its path: the page's own origin, never curb.guide from a preview
    location.reload();
  }
  let on = false;

  function addPhrases(words) {
    for (const [en, t] of words || []) if (en && t && !PHRASES.some(([e]) => e === en)) PHRASES.push([en, t]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);   // longest first, so a sentence wins over a word inside it
  }
  // `words`: the city's own sentences, [english, portuguese]; `opts.dialect`: 'pt-PT' (Lisbon) or 'pt-BR'; `opts.hood`: its word
  // for a neighborhood (Lisbon's "freguesia"); `opts.read`: a readable page (/<id>/about, /<id>/n), whose language item is a link
  // by its breadcrumb, and whose title and description are read in Portuguese too
  function startI18n(words, opts = {}) {
    DIALECT = opts.dialect === 'pt-BR' ? 'pt-BR' : 'pt-PT';
    OWN_HOOD = opts.hood || '';
    addPhrases(words);
    on = langOf() === 'pt';
    if (on) document.documentElement.lang = DIALECT;
    const run = () => {
      // the ⓘ menu's language item names the other language, in that language
      const item = document.getElementById('imLang');
      if (item) {
        const b = item.querySelector('.im-tx b'), s = item.querySelector('.im-tx small');
        if (b) b.textContent = on ? 'English' : 'Português';
        if (s) s.textContent = on ? 'See the map in English' : 'Ver o mapa em português';
        item.onclick = () => setLang(on ? 'en' : 'pt');
      }
      if (opts.read) {
        const crumbs = document.querySelector('.crumbs');
        if (crumbs && !document.getElementById('langLink')) {
          const a = document.createElement('a');
          a.id = 'langLink'; a.href = '#'; a.lang = on ? 'en' : DIALECT; a.setAttribute('data-no-i18n', '');
          a.textContent = on ? 'In English' : 'Em português'; a.style.marginLeft = 'auto';
          a.onclick = (e) => { e.preventDefault(); setLang(on ? 'en' : 'pt'); };
          crumbs.appendChild(a);
        }
      }
      if (!on) return;
      if (opts.read) {
        document.title = pt(document.title.replace(/ \| CURB$/, '')) + ' | CURB';
        const d = document.querySelector('meta[name="description"]'); if (d) d.setAttribute('content', pt(d.getAttribute('content')));
        // the holiday table's mark on the next holiday is the stylesheet's word ("next", ::after), which no text node carries
        const st = document.createElement('style'); st.textContent = ".tbl tr.next td:first-child b::after{content:'próximo'}"; document.head.appendChild(st);
      }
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

  // The page's texts that never reach the screen's DOM (the share sheet, a calendar event), in Portuguese while the page is
  const text = (t) => (on ? pt(String(t)) : t);
  // for tests and the build: the translation alone, in a dialect, with a city's word for its neighborhoods
  const translate = (t, o = {}) => { const was = [DIALECT, OWN_HOOD]; DIALECT = o.dialect === 'pt-BR' ? 'pt-BR' : 'pt-PT'; OWN_HOOD = o.hood || '';
    try { return pt(t, o.fact); } finally { [DIALECT, OWN_HOOD] = was; } };
  Object.assign(root, { CURB_PT: { pt: translate, startI18n, addPhrases, text, on: () => on } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
