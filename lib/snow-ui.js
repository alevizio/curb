// CURB · Montréal snow loading on the map: a PREVIEW (owner pick 2026-12-10, "Preview map + alerts"), loaded by montreal.html
// only after /montreal?neige=1 (remembered on the device, localStorage curbNeige; ?neige=0 forgets it). The public page is
// unchanged without it. The Ville de Montréal's Info-Neige data (CC BY 4.0, credited on the key and the card).
//
//   - the map: every street side the City planned, colored by its state over the curbs (red: loading now or inside its no
//     parking window, amber: a window ahead, green: cleared, gray dashed: not scheduled yet or a window passed), drawn on a
//     canvas that ignores taps, so a tap still opens the nearest block's card as before; the sweeping curbs dimmed under them
//   - the card: one line in the peek (where San Francisco's temporary no parking line goes) with the side's state and window,
//     its details behind the ⓘ (the City's word, the window, the street and numbers, the source)
//   - alerts: a watch turned on here carries its side's id (`snow`, api/_spot.js), and the sender pushes when a window is planned,
//     an hour before it, or when loading starts unannounced (lib/notify-core.js snowPlan)
// Geometry: data/montreal/snow.json (scripts/cities/montreal-snow.mjs, the City's static Géobase double for the season); states:
// /api/snow?city=montreal (the refresh's store, a minute at the edge), read again every 5 minutes.
(function () {
  const C = window.SNOW_CORE;
  if (window.CURB_CITY !== 'montreal' || !C) return;
  const TZ = 'America/Toronto', DATA = '/data/montreal/snow.json' + (window.SNOW_DATA_V ? '?v=' + window.SNOW_DATA_V : '');
  const SOURCE = 'https://donnees.montreal.ca/dataset/deneigement', EVERY = 5 * 60e3, NB = '\u00a0';
  const fr = () => document.documentElement.lang === 'fr';
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const nbspLast = (s) => esc(s).replace(/ (\S+)$/, '&nbsp;$1');

  // ---- words ----
  const W = {
    en: { key: 'Snow loading', preview: 'preview', now: 'Now', soon: 'Planned', done: 'Cleared', snow: 'Not yet', credit: 'Ville de Montréal',
      updated: (m) => (m < 1 ? 'updated just now' : `updated ${m} min ago`), down: 'Snow data unavailable right now', loading: 'Loading snow data',
      lNow: (w) => `Snow loading now · no parking${w.end ? ' until ' + w.end : ''}`, lIn: (w) => `No parking now for snow loading · until ${w.end}`,
      lSoon: (w) => `Snow loading ${w.day} · no parking ${w.span}`, lSoonNo: 'Snow loading planned · hours not set yet',
      lPast: (w) => `Snow loading window ended ${w.end} · not marked done yet`, lDone: 'Snow cleared on this side',
      lReplan: 'Snow loading to be rescheduled', lSnow: 'Snow loading not scheduled yet on this side', lNone: 'No snow loading planned for this side',
      dState: 'City says', dWhen: 'No parking', dStreet: 'Side', dUpd: 'Data', dAlerts: 'Turn on Sweep alerts on this side to get a push when the City plans its snow loading and an hour before it starts.',
      dSrc: 'Ville de Montréal, Info-Neige (CC BY 4.0).', dOpen: 'Open the data ↗', sign: 'The posted sign wins. Check it before you leave the car.',
      to: 'to', today: 'today', tonight: 'tonight', tomorrow: 'tomorrow' },
    fr: { key: 'Chargement de la neige', preview: 'aperçu', now: 'En cours', soon: 'Planifié', done: 'Déneigé', snow: 'Pas encore', credit: 'Ville de Montréal',
      updated: (m) => (m < 1 ? 'à jour' : `mis à jour il y a ${m} min`), down: 'Données de déneigement indisponibles', loading: 'Chargement des données',
      lNow: (w) => `Chargement de la neige en cours · stationnement interdit${w.end ? ' jusqu’à ' + w.end : ''}`, lIn: (w) => `Stationnement interdit pour le chargement · jusqu’à ${w.end}`,
      lSoon: (w) => `Chargement de la neige ${w.day} · stationnement interdit ${w.span}`, lSoonNo: 'Chargement planifié · heures à venir',
      lPast: (w) => `Fenêtre de chargement terminée ${w.end} · pas encore marquée déneigée`, lDone: 'Côté déneigé',
      lReplan: 'Chargement à replanifier', lSnow: 'Chargement pas encore planifié de ce côté', lNone: 'Aucun chargement planifié de ce côté',
      dState: 'Selon la Ville', dWhen: 'Stationnement interdit', dStreet: 'Côté', dUpd: 'Données', dAlerts: 'Activez les alertes de ce côté pour recevoir une notification quand la Ville planifie le chargement et une heure avant le début.',
      dSrc: 'Ville de Montréal, Info-Neige (CC BY 4.0).', dOpen: 'Voir les données ↗', sign: 'La signalisation sur place a toujours raison. Vérifiez-la avant de laisser l’auto.',
      to: 'à', today: 'aujourd’hui', tonight: 'ce soir', tomorrow: 'demain' },
  };
  const w = () => (fr() ? W.fr : W.en);
  const CITY_WORD = { 0: 'ENNEIGÉE', 1: 'DÉNEIGÉE', 2: 'PLANIFIÉE', 3: 'À RE-PLANIFIER', 4: 'RE-PLANIFIÉE', 5: 'CHARGEMENT EN COURS', 9: 'EN ATTENTE D’INFORMATION', 10: 'AUCUN' };

  // ---- times, in Montréal ----
  const parts = (ms) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric',
    weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const DOW_FR = { Sun: 'dim.', Mon: 'lun.', Tue: 'mar.', Wed: 'mer.', Thu: 'jeu.', Fri: 'ven.', Sat: 'sam.' };
  function clock(ms) {
    const p = parts(ms), h = +p.hour % 24, m = +p.minute;
    if (fr()) return !h && !m ? 'minuit' : `${h}${NB}h${m ? NB + String(m).padStart(2, '0') : ''}`;
    return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`;
  }
  const dayKey = (ms) => { const p = parts(ms); return `${p.year}-${p.month}-${p.day}`; };
  const dow = (ms) => (fr() ? DOW_FR[parts(ms).weekday] : parts(ms).weekday);
  // "tonight" / "today" / "tomorrow" / "Thu" for a window's start
  function dayWord(ms, now) {
    const t = w(), d = dayKey(ms), h = +parts(ms).hour;
    if (d === dayKey(now)) return h >= 17 ? t.tonight : t.today;
    if (d === dayKey(now + 864e5)) return t.tomorrow;
    return dow(ms);
  }
  // "7 PM to 7 AM", or "Thu 9 AM to Fri 7 AM" when the window starts another day than today or tomorrow
  function span(s, e, now) {
    const t = w(), far = dayKey(s) !== dayKey(now) && dayKey(s) !== dayKey(now + 864e5);
    return `${far ? dow(s) + ' ' : ''}${clock(s)} ${t.to} ${dayKey(e) !== dayKey(s) && far ? dow(e) + ' ' : ''}${clock(e)}`;
  }
  const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MON_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juill.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  // "Thu Dec 10, 7 PM" / "jeu. 10 déc., 19 h"
  const full = (ms) => { const p = parts(ms), m = +p.month - 1;
    return fr() ? `${dow(ms)} ${p.day} ${MON_FR[m]}, ${clock(ms)}` : `${dow(ms)} ${MON_EN[m]} ${p.day}, ${clock(ms)}`; };

  // ---- the data ----
  let sides = null, states = null, at = null, down = false, lastSheet = null;
  async function loadSides() {
    const r = await fetch(DATA);
    if (!r.ok) throw new Error('snow sides: HTTP ' + r.status);
    const d = await r.json(), m = new Map();
    for (const e of d.s) {
      const ll = [];
      let x = 0, y = 0, s = 90, wv = 180, n = -90, ea = -180;
      for (let i = 4; i + 1 < e.length; i += 2) {
        x += e[i]; y += e[i + 1];
        const lat = y / 1e5, lng = x / 1e5;
        ll.push([lat, lng]);
        if (lat < s) s = lat; if (lat > n) n = lat; if (lng < wv) wv = lng; if (lng > ea) ea = lng;
      }
      const line = { ll, bb: [s, wv, n, ea], name: d.n[e[1]], lo: e[2], hi: e[3] };
      if (!m.has(e[0])) m.set(e[0], []);
      m.get(e[0]).push(line);
    }
    sides = m;
  }
  async function loadStates() {
    try {
      const r = await fetch('/api/snow?city=montreal', { cache: 'no-store' });
      const d = r.ok ? await r.json() : null;
      if (!d || d.fallback) throw new Error('no snow states');
      states = C.decodeGroups(d.g); at = Date.parse(d.at) || null; down = false;
    } catch (e) { down = !states; }
    paint();
  }

  // ---- the map ----
  const css = (v, f) => (getComputedStyle(document.documentElement).getPropertyValue(v) || '').trim() || f;
  const STYLE = () => ({
    now: { color: css('--red', '#C1121F'), weight: 5, opacity: 0.95 },
    soon: { color: css('--amber', '#E08A1E'), weight: 5, opacity: 0.95 },
    replan: { color: css('--amber', '#E08A1E'), weight: 3, opacity: 0.9, dashArray: '6 6' },
    done: { color: css('--green', '#1F9E5A'), weight: 4, opacity: 0.85 },
    past: { color: css('--gray', '#8C8678'), weight: 3, opacity: 0.8, dashArray: '6 6' },
    snow: { color: css('--gray', '#8C8678'), weight: 2.5, opacity: 0.6, dashArray: '2 6' },
  });
  let layer = null, renderer = null;
  function draw() {
    if (!layer) return;
    layer.clearLayers();
    if (!sides || !states) return;
    const z = map.getZoom();
    if (z < 12) return;
    const b = map.getBounds().pad(0.25), S = b.getSouth(), Wv = b.getWest(), N = b.getNorth(), E = b.getEast(), st = STYLE(), now = Date.now();
    for (const [id, entry] of states) {
      const s = C.sideStatus(entry, now), style = s && st[s.phase];
      if (!style || (z < 14 && s.phase !== 'now' && s.phase !== 'soon')) continue;
      for (const l of sides.get(id) || []) {
        if (l.bb[0] > N || l.bb[2] < S || l.bb[1] > E || l.bb[3] < Wv) continue;
        L.polyline(l.ll, { ...style, renderer, interactive: false, lineCap: 'round' }).addTo(layer);
      }
    }
  }

  // ---- the key, above the bottom bar ----
  let keyEl = null;
  function drawKey() {
    if (!keyEl) {
      keyEl = document.createElement('div');
      keyEl.className = 'snowkey'; keyEl.setAttribute('data-no-i18n', '');
      keyEl.setAttribute('role', 'note');
      document.body.appendChild(keyEl);
    }
    const t = w(), st = STYLE(), mins = at ? Math.max(0, Math.round((Date.now() - at) / 60e3)) : null;
    const sw = (k, label) => `<span class="sk"><i style="background:${st[k].color}${st[k].dashArray ? ';opacity:.7' : ''}"></i>${esc(label)}</span>`;
    keyEl.innerHTML = `<b>❄️ ${esc(t.key)} <small>${esc(t.preview)}</small></b><span class="skrow">${sw('now', t.now)}${sw('soon', t.soon)}${sw('done', t.done)}${sw('snow', t.snow)}</span>`
      + `<span class="sksrc">${esc(t.credit)} · ${esc(down ? t.down : !states ? t.loading : t.updated(mins))}</span>`;
  }

  // ---- the card's line (index.html's towSlot, through city-page.mjs) ----
  function line(group, active) {
    const rows = (active && active.rows) || [], lr = rows[0] && rows[0].cnnrightleft, id = C.sideIdOf(group && group.cnn, lr);
    lastSheet = { group, active };
    if (!id || !states) return '';
    const t = w(), now = Date.now(), entry = states.get(id), s = C.sideStatus(entry, now);
    const wd = s && s.start != null && s.end != null ? { day: dayWord(s.start, now), span: span(s.start, s.end, now), end: clock(s.end) } : { end: s && s.end != null ? clock(s.end) : '' };
    let text, cls;
    if (!s) { text = t.lNone; cls = 'soft'; }
    else if (s.phase === 'now') { text = s.state === 5 ? t.lNow(wd) : t.lIn(wd); cls = 'hrs snownow'; }
    else if (s.phase === 'soon') { text = s.start != null ? t.lSoon(wd) : t.lSoonNo; cls = 'hrs'; }
    else if (s.phase === 'past') { text = t.lPast(wd); cls = 'soft'; }
    else if (s.phase === 'done') { text = t.lDone; cls = 'soft snowdone'; }
    else if (s.phase === 'replan') { text = t.lReplan; cls = 'hrs'; }
    else if (s.phase === 'snow') { text = t.lSnow; cls = 'soft'; }
    else return '';
    const l = sides && (sides.get(id) || [])[0];
    const rowsDl = [
      ...(s ? [[t.dState, CITY_WORD[s.state] || String(s.state)]] : []),
      ...(s && s.start != null && s.end != null ? [[t.dWhen, `${full(s.start)} ${t.to} ${full(s.end)}`]] : []),
      ...(l ? [[t.dStreet, `${l.name}${l.lo || l.hi ? ` ${l.lo}${l.hi !== l.lo ? ' ' + t.to + ' ' + l.hi : ''}` : ''}`]] : []),
      ...(at ? [[t.dUpd, t.updated(Math.max(0, Math.round((now - at) / 60e3)))]] : []),
    ];
    return `<div class="tow snowl ${cls}" data-no-i18n><button type="button" class="towline" id="towBtn" aria-expanded="false" aria-controls="towDet">`
      + `<span class="snowic" aria-hidden="true">❄️</span><span class="towx">${nbspLast(text)}</span><span class="towi" aria-hidden="true">ⓘ</span></button>`
      + `<div class="towdet" id="towDet" hidden><dl>${rowsDl.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
      + `<p class="tsrc">${esc(t.dAlerts)}</p>`
      + `<p class="tsrc">${esc(t.dSrc)} <a href="${SOURCE}" target="_blank" rel="noopener">${esc(t.dOpen)}</a></p>`
      + `<p class="tsign">${nbspLast(t.sign)}</p></div></div>`;
  }
  // a fresh read reaches an open card
  function repaintSheet() {
    const slot = document.getElementById('towSlot');
    if (!slot || !lastSheet || slot.dataset.cnn !== String(lastSheet.group.cnn)) return;
    const open = document.getElementById('towBtn') && document.getElementById('towBtn').getAttribute('aria-expanded') === 'true';
    slot.innerHTML = line(lastSheet.group, lastSheet.active);
    if (open && document.getElementById('towBtn')) { document.getElementById('towBtn').setAttribute('aria-expanded', 'true'); document.getElementById('towDet').hidden = false; }
  }
  function paint() { draw(); drawKey(); repaintSheet(); }

  /** The fields a watch turned on here adds (api/_spot.js keeps `snow` for a Montréal side). */
  function spotExtra(group, side) {
    const rows = (side && side.rows) || [], id = C.sideIdOf(group && group.cnn, rows[0] && rows[0].cnnrightleft);
    return id ? { snow: id } : {};
  }
  window.SNOW = { line, spotExtra, refresh: loadStates };

  // ---- start once the page's map exists ----
  const style = document.createElement('style');
  style.textContent = `.snowkey{position:fixed;left:12px;bottom:calc(var(--barH,62px) + 10px);z-index:590;max-width:calc(100vw - 84px);display:flex;flex-direction:column;gap:3px;
    padding:8px 10px;background:var(--sign-white);border:1.5px solid var(--ink);border-radius:12px;box-shadow:3px 3px 0 var(--ink);font-size:12px;line-height:1.3;color:var(--ink)}
  .snowkey b{font-size:13px;font-weight:800}.snowkey small{font-weight:700;color:var(--ink-soft);text-transform:uppercase;letter-spacing:.08em;font-size:10px}
  .snowkey .skrow{display:flex;flex-wrap:wrap;gap:2px 10px;font-weight:700}.snowkey .sk{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
  .snowkey .sk i{display:inline-block;width:16px;height:5px;border-radius:3px}.snowkey .sksrc{color:var(--ink-soft);font-weight:600}
  .tow.snowl .snowic{flex:none;font-size:15px}.tow.snowl.snownow .towline{background:color-mix(in srgb,var(--pop-red) 75%,var(--sign-white))}
  .tow.snowl.snowdone .towline{background:color-mix(in srgb,var(--pop-green) 55%,var(--sign-white));border-style:solid}
  .tow.snowl .towi{font-size:17px;font-weight:700}`;
  document.head.appendChild(style);
  function start() {
    let m;
    try { m = map; } catch (_) { m = null; }   // the page's map: a const of its main script, not yet defined
    if (!m || !window.L) { setTimeout(start, 200); return; }
    m.createPane('snowPane');
    const pane = m.getPane('snowPane');
    pane.style.zIndex = 410; pane.style.pointerEvents = 'none';  // over the curbs, never in the way of a tap
    // the sweeping curbs stay tappable but step back (Montréal's sweeping is off December to April): their green "clear" would
    // read as the snow's "cleared" right beside it
    m.getPane('overlayPane').style.opacity = '0.3';
    renderer = L.canvas({ pane: 'snowPane', padding: 0.3 });
    layer = L.layerGroup().addTo(m);
    m.on('moveend zoomend', draw);
    drawKey();
    loadSides().then(paint).catch((e) => { console.error(e); down = true; drawKey(); });
    loadStates();
    setInterval(loadStates, EVERY);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadStates(); });
    new MutationObserver(() => { drawKey(); repaintSheet(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
