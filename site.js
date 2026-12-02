/* CURB — shared site chrome. Injects a consistent top nav (with a "More" dropdown) + footer into
   every back-of-map page, and wires the dropdown / mobile menu / active-state. One source of truth. */
(function () {
  if (window.__curbChrome) return; window.__curbChrome = 1;
  // In the Android app (as on the map, index.html): the status bar is cream like the page, since Chrome colors it from
  // this tag, and the app store links are left out.
  var ANDROID_APP = false;
  try { ANDROID_APP = document.referrer.indexOf('android-app://guide.curb.android') === 0 || sessionStorage.getItem('curbAndroidApp') === '1'; } catch (e) {}
  if (ANDROID_APP) {
    var tc = document.querySelector('meta[name="theme-color"]');
    if (!tc) { tc = document.createElement('meta'); tc.name = 'theme-color'; document.head.appendChild(tc); }
    tc.content = '#F2ECDF';
  }
  // Vercel Speed Insights — anonymous real-user web vitals (no cookies); served by Vercel at the edge.
  // Injected here so every back-of-map page (incl. generated /n/ pages) gets it from one source.
  if (!window.si) {
    window.si = function () { (window.siq = window.siq || []).push(arguments); };
    var siEl = document.createElement('script');
    siEl.defer = true; siEl.src = '/_vercel/speed-insights/script.js';
    document.head.appendChild(siEl);
  }
  var path = location.pathname.replace(/index\.html$/, '').replace(/\.html$/, '').replace(/\/+$/, '') || '/';
  var GH = 'https://github.com/alevizio/curb';
  // CURB's Instagram, in every page's footer (owner, 2026-11-27: "Add link of instagram to landing page somewhere").
  var IG = 'https://www.instagram.com/curb.guide/';
  var APP = 'https://apps.apple.com/us/app/curb-sf-street-parking/id6780998238';
  // Under every App Store link, the Android beta (owner, 2026-10-20): /android says how to join it on Google Play.
  var ANDROID = '/android', BETA = 'Android beta: join on Google Play';
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // The Boston map's pages (/boston/…, scripts/cities/boston-pages.mjs) get Boston's links; the iOS app is SF only.
  var BOS = path === '/boston' || path.indexOf('/boston/') === 0;
  // A public city's page (/<id>/about, /<id>/n…: scripts/cities/city-pages.mjs, city-hoods.mjs) names its city on <body>:
  // that city's links, no apps. data-city-hoods="0": the city has no neighborhood pages, only its streets page.
  var CITY = !BOS && document.body.getAttribute('data-city') || '';
  var CITY_NAME = esc(document.body.getAttribute('data-city-name') || ''), CITY_DATA = document.body.getAttribute('data-city-data') || '';
  // San Francisco's own pages: its landing page, neighborhoods, holidays, tickets and blocks (they keep their addresses)
  var SF = !BOS && !CITY && (path === '/san-francisco' || path === '/n' || path.indexOf('/n/') === 0 || path === '/holidays'
    || path === '/tickets' || path.indexOf('/b/') === 0);
  var HOME = BOS ? '/boston' : CITY ? '/' + CITY : '/';
  var APPS = !BOS && !CITY && !ANDROID_APP;

  function on(href) {
    var h = href.replace(/\/+$/, '') || '/';
    if (h === '/' || h === HOME) return path === h;
    return path === h || path.indexOf(h + '/') === 0;
  }
  var ext = ' <span class="sn-ext">↗</span>';
  var mapLink = [[HOME, 'Map']];
  // Every page: Cities and About, then More (owner, 2026-11-30: "lets re-structure this so its not all san francisco only,
  // same structure for all cities"). On a city's pages its name opens that city's own: its landing page, Neighborhoods,
  // Holidays and the Map (San Francisco adds Tickets; Boston, its map fixes).
  var place = BOS ? ['Boston', [['/boston/about', 'Boston'], ['/boston/about#holidays', 'Holidays'], ['/boston/fixes', 'Map fixes'], [HOME, 'Map']]]
    : CITY ? [CITY_NAME, [[HOME + '/about', CITY_NAME], [HOME + '/n', document.body.getAttribute('data-city-hoods') === '0' ? 'Every street' : 'Neighborhoods'],
      [HOME + '/about#holidays', 'Holidays'], [HOME, 'Map']]]
    : SF ? ['San Francisco', [['/san-francisco', 'San Francisco'], ['/n/', 'Neighborhoods'], ['/holidays', 'Holidays'], ['/', 'Map'], ['/tickets', 'Tickets']]]
    : null;
  var primary = [['/cities', 'Cities'], ['/about', 'About']];
  var secondary = [['/support', 'Support'], ['/press', 'Press kit'], ['/changelog', 'Changelog'], ['/privacy', 'Privacy']];
  function svg(d, extra) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (extra || '') + '<path d="' + d + '"/></svg>'; }
  var IC = {
    '/': svg('M3 11.5 12 4l9 7.5M5 10v10h14V10'),
    '/san-francisco': svg('M12 22v-9M12 3v2M5 5h12l3 4-3 4H5V5Z'),   // a street sign on its post: the city's landing page
    '/boston/fixes': svg('m14.7 6.3 3 3M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z'),
    '/holidays': svg('M3.5 9.5h17M8 3v4M16 3v4', '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/>'),
    '/support': svg('M12 21.35 10.55 20C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54Z'),
    '/n/': svg('M12 21s-7-5.2-7-11a7 7 0 0 1 14 0c0 5.8-7 11-7 11Z', '<circle cx="12" cy="10" r="2.5"/>'),
    '/tickets': svg('M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V7Z'),
    '/about': svg('M6 3h9l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM14 3v5h5'),
    '/press': svg('M3 11v2a1 1 0 0 0 1 1h2l9 4V6L6 10H4a1 1 0 0 0-1 1Z'),
    '/changelog': svg('M12 7.5V12l3 2', '<circle cx="12" cy="12" r="9"/>'),
    '/privacy': svg('M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10ZM9 12l2 2 4-4'),
    '/cities': svg('M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4ZM9 4v14M15 6v14'),
    '/android': svg('M7 4.5v15l12-7.5-12-7.5Z')
  };
  IC['/boston'] = IC['/']; IC['/boston/about'] = IC['/san-francisco']; IC['/boston/about#holidays'] = IC['/holidays'];
  if (CITY) { IC[HOME] = IC['/']; IC[HOME + '/about'] = IC['/san-francisco']; IC[HOME + '/n'] = IC['/n/']; IC[HOME + '/about#holidays'] = IC['/holidays']; }
  function links(list, ic) {
    return list.map(function (x) {
      var a = on(x[0]);
      return '<a href="' + x[0] + '"' + (a ? ' class="sn-on" aria-current="page"' : '') + '>' + (ic && IC[x[0]] ? IC[x[0]] : '') + '<span>' + x[1] + '</span></a>';
    }).join('');
  }
  var chev = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  var burgerIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  var extLinks = '<hr><a href="' + GH + '" rel="noopener">' + svg('m9 18-6-6 6-6M15 6l6 6-6 6') + '<span>Open source</span>' + ext + '</a>'
    + (APPS ? '<a href="' + APP + '" rel="noopener">' + svg('M11 18.5h2', '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/>') + '<span>Get the app</span>' + ext + '</a>'
      + links([[ANDROID, BETA]], 1) : '');   // the same markup as the menus' other links (icon, active state)
  // the header buttons' icons (16 px, sized and stroked on the tag so a cached site.css can't blow them up): a folded map, the
  // Apple logo and the play triangle of the map's ⓘ menu (index.html #imGet, #imPlay)
  var BTN = ' width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"';
  var BTN_MAP = '<svg' + BTN + ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4ZM9 4v14M15 6v14"/></svg>';
  var BTN_IOS = '<svg' + BTN + ' fill="currentColor"><path d="M17.05 12.54c-.03-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.15-2.76.83-3.48.83-.72 0-1.83-.81-3.01-.79-1.55.02-2.98.9-3.78 2.29-1.61 2.79-.41 6.92 1.15 9.19.76 1.11 1.67 2.35 2.86 2.31 1.15-.05 1.58-.74 2.97-.74 1.39 0 1.78.74 3 .72 1.24-.02 2.02-1.12 2.78-2.24.88-1.29 1.24-2.54 1.26-2.6-.03-.01-2.41-.93-2.43-3.7ZM14.77 5.6c.64-.78 1.07-1.85.95-2.93-.92.04-2.04.61-2.7 1.38-.59.69-1.11 1.79-.97 2.85 1.03.08 2.08-.52 2.72-1.3Z"/></svg>';
  var BTN_PLAY = '<svg' + BTN + ' fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M7 4.5v15l12-7.5-12-7.5Z"/></svg>';
  // a button that opens a small menu: the city's (its name, underlined while one of its pages is open) and More
  function drop(cls, label, list, more) {
    var cur = list.some(function (x) { return on(x[0]); });
    return '<div class="sn-more' + cls + '">' +
      '<button class="sn-morebtn' + (cur ? ' sn-on' : '') + '" type="button" aria-haspopup="true" aria-expanded="false"><span>' + label + '</span>' + chev + '</button>' +
      '<div class="sn-pop" hidden>' + links(list, 1) + (more || '') + '</div>' +
    '</div>';
  }

  var nav =
    '<header class="sn-nav">' +
      '<div class="sn-mast">' +
        '<a class="sn-logo" href="' + HOME + '" aria-label="CURB — open the map"><img src="/icons/logo.svg" alt="" aria-hidden="true"></a>' +
        '<nav class="sn-links" aria-label="Pages">' + (place ? drop(' sn-city', place[0], place[1]) : '') + links(primary) +
          drop('', 'More', secondary, extLinks) +
        '</nav>' +
        // three buttons, three weights, left to right (owner, 2026-11-30: "primary, secondary and tertiary from left to right
        // and add icons to them"): Open the map filled, the iOS app outlined, the Android beta as text, each with its icon
        '<a class="sn-cta" href="' + HOME + '">' + BTN_MAP + 'Open the map</a>' +
        (APPS ? '<a class="sn-cta sn-ghost" href="' + APP + '" rel="noopener">' + BTN_IOS + 'iOS app</a>'
          + '<a class="sn-cta sn-tert" href="' + ANDROID + '">' + BTN_PLAY + 'Android beta</a>' : '') +
        '<button class="sn-burger" type="button" aria-label="Menu" aria-haspopup="true" aria-expanded="false">' + burgerIcon + '</button>' +
        '<div class="sn-menu" hidden>' + (place ? '<div class="sn-mlbl">' + place[0] + '</div>' + links(place[1], 1) + '<hr>' : links(mapLink, 1))
          + links(primary, 1) + '<hr>' + links(secondary, 1) + extLinks + '</div>' +
      '</div>' +
    '</header>';

  var F = CITY ? {
    tag: 'Know where to park in ' + CITY_NAME + ', block by block, from public open data. CURB started in San Francisco.',
    app: '',
    data: CITY_DATA ? '<a href="' + esc(CITY_DATA) + '" rel="noopener">Data: ' + CITY_NAME + ' open data</a>' : '',
    fine: 'The posted street sign is always the source of truth: temporary signs &amp; holidays override everything here. ' +
      'Free &amp; open source (MIT), no accounts, no ads, no cookies. Built on public data from ' + CITY_NAME + '.'
  } : BOS ? {
    tag: 'Know where to park in Boston, block by block. CURB, built on the City of Boston\'s open data.',
    app: '',
    data: '<a href="https://data.boston.gov" rel="noopener">Data: Analyze Boston</a>',
    fine: 'The posted street sign is always the source of truth: temporary signs &amp; holidays override everything here. ' +
      'Free &amp; open source (MIT), no accounts, no ads, no cookies. Built on public data from the City of Boston: ' +
      '<b>Public Works</b>\' sweeping schedules, the City\'s street centerlines and the <b>Curb Lab</b>\'s curb signs.'
  } : {
    // CURB's own pages (owner, 2026-11-30: frame CURB as many cities; SF's research is where it started)
    tag: 'Know where to park, block by block, in every city CURB maps. It started in San Francisco, with the part no sign tells you.',
    app: '<a class="sn-fapp" href="' + APP + '" rel="noopener">Download the iOS app' + ext + '</a>'
      + '<a class="sn-fplay" href="' + ANDROID + '">' + BETA + '</a>',
    // SF's own pages name DataSF; CURB's pages point at every city's sources, listed under each city on /cities
    // (owner, 2026-12-01: "should there be more data points not just SF")
    data: SF ? '<a href="https://datasf.org" rel="noopener">Data: DataSF</a>' : '<a href="/cities#list">Data: every city\'s sources</a>',
    fine: 'The posted street sign is always the source of truth: temporary signs &amp; holidays override everything here. ' +
      'Free &amp; open source (MIT), no accounts, no ads, no cookies. Made in San Francisco, on public data, ' +
      'with thanks to <b>SF Public Works</b> &amp; <b>SFMTA</b> for the records behind it.'
  };
  // the footer follows the nav: the city's own column on its pages, then CURB's (Cities, About), More and Open
  function fcol(h, list) { return '<nav class="sn-fcol" aria-label="' + h + '"><h4>' + h + '</h4>' + list.map(function (x) { return '<a href="' + x[0] + '">' + x[1] + '</a>'; }).join(''); }
  var foot =
    '<footer class="sn-foot">' +
      '<div class="sn-finner' + (place ? ' sn-f4' : '') + '">' +
        '<div class="sn-fbrand">' +
          '<img class="sn-flogo" src="/icons/logo.svg" alt="CURB" width="48" height="48">' +
          '<p class="sn-ftag">' + F.tag + '</p>' + F.app +
        '</div>' +
        (place ? fcol(place[0], place[1]) + '</nav>' : '') +
        fcol('Explore', (place ? [] : mapLink).concat(primary)) + '</nav>' +
        fcol('More', [['/support', 'Support CURB'], ['/press', 'Press kit'], ['/changelog', 'Changelog'], ['/privacy', 'Privacy']]) +
          '<a href="' + GH + '/issues" rel="noopener">Report a bug</a>' +
          '<a href="' + IG + '" rel="noopener">Instagram</a>' +
        '</nav>' +
        '<nav class="sn-fcol" aria-label="Open"><h4>Open</h4>' +
          '<a href="' + GH + '" rel="noopener">Source on GitHub</a>' + F.data +
        '</nav>' +
      '</div>' +
      '<div class="sn-fbar"><span class="sn-fine">' + F.fine + '</span></div>' +
    '</footer>';

  document.body.insertAdjacentHTML('afterbegin', nav);
  document.body.insertAdjacentHTML('beforeend', foot);

  // each button and its menu: the city's, More, and the phone menu (≡); one open at a time
  var pairs = [].map.call(document.querySelectorAll('.sn-nav .sn-more'), function (d) { return [d.querySelector('.sn-morebtn'), d.querySelector('.sn-pop')]; })
    .concat([[document.querySelector('.sn-burger'), document.querySelector('.sn-menu')]]);
  function set(btn, panel, open) { panel.hidden = !open; btn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
  function closeAll() { pairs.forEach(function (p) { set(p[0], p[1], false); }); }
  function anyOpen() { return pairs.some(function (p) { return !p[1].hidden; }); }
  pairs.forEach(function (p) {
    p[0].addEventListener('click', function (e) { e.stopPropagation(); var o = p[1].hidden; closeAll(); set(p[0], p[1], o); });
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.sn-more,.sn-burger,.sn-menu')) closeAll(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAll(); });

  // reveal on scroll-up, hide on scroll-down (always shown near the top / when a menu is open)
  var navEl = document.querySelector('.sn-nav');
  var lastY = window.pageYOffset, tick = false;
  window.addEventListener('scroll', function () {
    if (tick) return; tick = true;
    requestAnimationFrame(function () {
      var y = window.pageYOffset;
      if (!anyOpen() && y > 90 && y > lastY + 4) navEl.classList.add('sn-hide');
      else if (y < lastY - 4 || y < 90) navEl.classList.remove('sn-hide');
      lastY = y; tick = false;
    });
  }, { passive: true });
})();
