// POST /api/test-notification — the user-facing "send me a test" path. Delivers ONE (or all three)
// real CURB push(es) to the CALLER'S OWN device, at a chosen level + voice, so you can feel the
// cadence and read the copy on your lock screen without waiting for a real sweep.
//
// Security model: you can only ever target your OWN web-push subscription or APNs token (which you
// already possess), so the worst anyone can do is spam themselves — no auth needed beyond a short
// per-identity rate cap. Copy is rendered by the SAME pure lib/notify-core.js the cron uses, against
// the caller's REAL next sweep, but each push is labelled "Test · <which alert> (<when it really
// fires>)" with the real title moved into the body — so a Saturday test never claims "Sweep day
// tomorrow" or "in ~30 min" about a Tuesday sweep.
//
// ?dryRun=1  -> returns the rendered payloads WITHOUT sending (QA: inspect copy end-to-end, no device).
// Body: { which?: 'eve'|'morn'|'lead'|'tonight'|'all', level?, voice?, spot?, subscription? | token? }
import webpush from 'web-push';
import { renderOne, normLevel, normVoice, touchpointsFor, localHour } from '../lib/notify-core.js';
import { cityOf } from '../lib/cities.js';
import { apnsConfigured, getProviderToken, openSession, sendOne, altHost } from './_apns.js';
import { claimSlot } from './_store.js';
import { sanitizeRules, langField } from './_spot.js';

const HEX_TOKEN = /^[0-9a-fA-F]{64,200}$/;
// Same push-service allowlist as save-subscription.js — without it the web-push branch is an SSRF
// (it would POST to any https URL the caller hands us). A real subscription is always one of these.
const PUSH_HOST = /(\.googleapis\.com|\.push\.services\.mozilla\.com|\.notify\.windows\.com|\.push\.apple\.com)$/i;
function validWebSub(s) {
  if (!s || typeof s.endpoint !== 'string' || s.endpoint.length > 1024) return false;
  let u; try { u = new URL(s.endpoint); } catch { return false; }
  if (u.protocol !== 'https:' || !PUSH_HOST.test(u.hostname)) return false;
  return Boolean(s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string');
}
const WHICH = ['eve', 'morn', 'lead', 'tonight', 'all'];
// Distinct tags so a test never collapses/replaces a genuinely-armed alert's pending notification.
const testTag = (key) => 'curb-test-' + key;
const LABEL = { eve: 'Night before', morn: 'Morning of', lead: '30 min before', tonight: 'Night before' };
const dayName = (t, tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(new Date(t));
// A French watch's test (spot.lang 'fr', lib/notify-core.js): the label in French, the day and hour as the page writes them
const LABEL_FR = { eve: 'La veille', morn: 'Le matin même', lead: '30 min avant', tonight: 'La veille' };
const DAY_FR = { Sun: 'dim.', Mon: 'lun.', Tue: 'mar.', Wed: 'mer.', Thu: 'jeu.', Fri: 'ven.', Sat: 'sam.' };
// a Spanish watch's (spot.lang 'es', Buenos Aires) the same way
const LABEL_ES = { eve: 'La noche anterior', morn: 'Esa mañana', lead: '30 min antes', tonight: 'La noche anterior' };
const DAY_ES = { Sun: 'dom.', Mon: 'lun.', Tue: 'mar.', Wed: 'mié.', Thu: 'jue.', Fri: 'vie.', Sat: 'sáb.' };
// a Swedish watch's (spot.lang 'sv', Stockholm) the same way
const LABEL_SV = { eve: 'Kvällen före', morn: 'Samma morgon', lead: '30 min före', tonight: 'Kvällen före' };
const DAY_SV = { Sun: 'sön', Mon: 'mån', Tue: 'tis', Wed: 'ons', Thu: 'tors', Fri: 'fre', Sat: 'lör' };
// a Dutch page's test (lib/i18n-nl.js)
const LABEL_NL = { eve: 'De avond ervoor', morn: 'Diezelfde ochtend', lead: '30 min ervoor', tonight: 'De avond ervoor' };
const DAY_NL = { Sun: 'zo', Mon: 'ma', Tue: 'di', Wed: 'wo', Thu: 'do', Fri: 'vr', Sat: 'za' };
// an Italian page's test (lib/i18n-it.js: Florence)
const LABEL_IT = { eve: 'La sera prima', morn: 'La mattina stessa', lead: '30 min prima', tonight: 'La sera prima' };
const DAY_IT = { Sun: 'dom', Mon: 'lun', Tue: 'mar', Wed: 'mer', Thu: 'gio', Fri: 'ven', Sat: 'sab' };
// a Portuguese page's test (lib/i18n-pt.js: Lisbon)
const LABEL_PT = { eve: 'Na véspera', morn: 'Na própria manhã', lead: '30 min antes', tonight: 'Na véspera' };
const DAY_PT = { Sun: 'dom.', Mon: 'seg.', Tue: 'ter.', Wed: 'qua.', Thu: 'qui.', Fri: 'sex.', Sat: 'sáb.' };
// a Danish page's test (lib/i18n-da.js: Copenhagen)
const LABEL_DA = { eve: 'Aftenen før', morn: 'Samme morgen', lead: '30 min. før', tonight: 'Aftenen før' };
const DAY_DA = { Sun: 'søn.', Mon: 'man.', Tue: 'tirs.', Wed: 'ons.', Thu: 'tors.', Fri: 'fre.', Sat: 'lør.' };
// a German page's test (lib/i18n-de.js: Basel, Vienna), the hour in its city's dialect ("18.30 Uhr" in Switzerland and Austria)
const LABEL_DE = { eve: 'Am Vorabend', morn: 'Am Morgen', lead: '30 Min. vorher', tonight: 'Am Vorabend' };
const DAY_DE = { Sun: 'So', Mon: 'Mo', Tue: 'Di', Wed: 'Mi', Thu: 'Do', Fri: 'Fr', Sat: 'Sa' };
// a Czech page's test (lib/i18n-cs.js: Prague)
const LABEL_CS = { eve: 'Večer předem', morn: 'Ráno v den čištění', lead: '30 min předem', tonight: 'Večer předem' };
const DAY_CS = { Sun: 'ne', Mon: 'po', Tue: 'út', Wed: 'st', Thu: 'čt', Fri: 'pá', Sat: 'so' };

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  try {
    const body = req.body || {};
    const dryRun = Boolean(req.query?.dryRun ?? body.dryRun);
    const level = normLevel(body.level);
    const voice = normVoice(body.voice);
    const which = WHICH.includes(body.which) ? body.which : 'lead';

    // The caller's real next sweep (so times are real, round hours) + block context, in the curb's city (lib/cities.js);
    // with no future sweep, a demo one tomorrow at 9 AM there.
    const real = (body.spot && typeof body.spot === 'object') ? body.spot : {};
    const city = cityOf(real);
    let sweep = Date.parse(real.nextSweepISO);
    if (!(sweep > Date.now())) {
      const p = city.core.parts(new Date()), t = new Date(Date.UTC(p.y, p.mo - 1, p.da) + 864e5);
      sweep = +city.core.wallToInstant(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), 9);
    }
    const spot = {
      corridor: String(real.corridor || '').slice(0, 120) || 'Your block',
      blockside: String(real.blockside || '').slice(0, 60),
      tip: String(real.tip || '').replace(/[^0-9apmAPM:.\s~-]/g, '').trim().slice(0, 14),
      nextSweepISO: new Date(sweep).toISOString(),
      level, voice,
      // the curb's city, so the times read on its clock (every city but San Francisco), and its rules, so a winter
      // night (Madison) gets the winter words
      ...(city.id !== 'sf' ? { city: city.id } : {}),
      ...(Array.isArray(real.rules) ? { rules: sanitizeRules(real.rules) } : {}),
      // the page's language, so a French or Spanish page's test reads in its language
      ...langField(real.lang),
    };
    const fr = spot.lang === 'fr', es = spot.lang === 'es', sv = spot.lang === 'sv', nl = spot.lang === 'nl', it = spot.lang === 'it', pt = spot.lang === 'pt', da = spot.lang === 'da', de = spot.lang === 'de', cs = spot.lang === 'cs';
    const a = city.core.alertAnchors(sweep);
    const fireAt = { eve: +a.eve, morn: sweep - 2 * 3600e3, lead: sweep - 30 * 60000, tonight: +a.tonight };
    // "all" replays the caller's ACTUAL cadence (Light=1, Normal=2, Intense=3; a night sweep = tonight).
    const plan = (which === 'all' ? touchpointsFor(level, spot.nextSweepISO, spot) : [which]).map((tp) => {
      const mins = tp === 'lead' ? 30 : tp === 'morn' ? 120 : undefined;
      const r = renderOne(spot, tp, { level, voice, mins });
      // a declared rule's push (Toronto's snow routes) comes when the City declares it, at no set time; a weekly rule's
      // (Duluth) on the Sunday the side closes, at its hour (r.at)
      const title = r.key === 'winter' && r.at ? `Test · Before your side closes (${dayName(Date.parse(r.at), city.tz)} ${localHour(r.at, city.tz)})`
        : r.key === 'winter' ? (fr ? 'Test · Quand la Ville l’annonce' : es ? 'Prueba · Cuando la Ciudad lo anuncie' : sv ? 'Test · När staden meddelar det' : nl ? 'Test · Wanneer de gemeente het afkondigt' : it ? 'Prova · Quando lo annuncia il Comune' : pt ? 'Teste · Quando a Câmara o anunciar' : da ? 'Test · Når kommunen melder det' : de ? 'Test · Wenn die Behörde es anordnet' : cs ? 'Test · Až to město vyhlásí' : 'Test · When the City declares it')
        : fr ? `Test · ${LABEL_FR[r.key]} (${DAY_FR[dayName(fireAt[r.key], city.tz)]} ${localHour(new Date(fireAt[r.key]).toISOString(), city.tz, 'fr')})`
        : es ? `Prueba · ${LABEL_ES[r.key]} (${DAY_ES[dayName(fireAt[r.key], city.tz)]} ${localHour(new Date(fireAt[r.key]).toISOString(), city.tz, 'es')})`
        : sv ? `Test · ${LABEL_SV[r.key]} (${DAY_SV[dayName(fireAt[r.key], city.tz)]} kl. ${localHour(new Date(fireAt[r.key]).toISOString(), city.tz, 'sv')})`
        : nl ? `Test · ${LABEL_NL[r.key]} (${DAY_NL[dayName(fireAt[r.key], city.tz)]} ${localHour(new Date(fireAt[r.key]).toISOString(), city.tz, 'nl')})`
        : it ? `Prova · ${LABEL_IT[r.key]} (${DAY_IT[dayName(fireAt[r.key], city.tz)]} ore ${localHour(new Date(fireAt[r.key]).toISOString(), city.tz, 'it')})`
        : pt ? `Teste · ${LABEL_PT[r.key]} (${DAY_PT[dayName(fireAt[r.key], city.tz)]} ${localHour(new Date(fireAt[r.key]).toISOString(), city.tz, 'pt')})`
        : da ? `Test · ${LABEL_DA[r.key]} (${DAY_DA[dayName(fireAt[r.key], city.tz)]} kl. ${localHour(new Date(fireAt[r.key]).toISOString(), city.tz, 'da')})`
        : de ? `Test · ${LABEL_DE[r.key]} (${DAY_DE[dayName(fireAt[r.key], city.tz)]} ${localHour(new Date(fireAt[r.key]).toISOString(), city.tz, city.dialect === 'de-CH' || city.dialect === 'de-AT' ? city.dialect : 'de')})`
        : cs ? `Test · ${LABEL_CS[r.key]} (${DAY_CS[dayName(fireAt[r.key], city.tz)]} ${localHour(new Date(fireAt[r.key]).toISOString(), city.tz, 'cs')})`
        : `Test · ${LABEL[r.key]} (${dayName(fireAt[r.key], city.tz)} ${localHour(new Date(fireAt[r.key]).toISOString(), city.tz, city.gb ? 'en-GB' : undefined)})`;
      // the push's title, then its body (a German title can end in "Min.": one period)
      return { key: r.key, tag: testTag(r.key), title, body: `${r.title}${/\.$/.test(r.title) ? '' : '.'} ${r.body}`, urgent: r.urgent };
    });

    if (dryRun) { res.status(200).json({ ok: true, dryRun: true, level, voice, which, plan }); return; }

    // ---- deliver to the caller's own device ----
    const token = typeof body.token === 'string' ? body.token.toLowerCase() : '';
    const sub = body.subscription;

    if (HEX_TOKEN.test(token)) {
      if (!(await claimSlot('testpush:' + token, 8000))) { res.status(429).json({ error: 'slow down' }); return; }
      if (!apnsConfigured()) { res.status(400).json({ error: 'APNs not configured' }); return; }
      const results = await sendApns(token, plan, city.home);
      res.status(200).json({ ok: results.every((r) => r.status === 200), transport: 'apns', results });
      return;
    }
    if (validWebSub(sub)) {
      if (!(await claimSlot('testpush:' + sub.endpoint, 8000))) { res.status(429).json({ error: 'slow down' }); return; }
      const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
      if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) { res.status(500).json({ error: 'VAPID keys not set' }); return; }
      webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:you@example.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
      const results = [];
      for (const p of plan) {
        try {
          // a test has no real deadline — let the push service drop it after 5 min (like the APNs test)
          await webpush.sendNotification(sub, JSON.stringify({ title: p.title, body: p.body, url: city.home, tag: p.tag }), { TTL: 300 });
          results.push({ key: p.key, ok: true });
        } catch (e) {
          results.push({ key: p.key, ok: false, status: e.statusCode || 0 });
        }
      }
      res.status(200).json({ ok: results.every((r) => r.ok), transport: 'webpush', results });
      return;
    }
    res.status(400).json({ error: 'provide a web-push subscription or an iOS token (or use ?dryRun=1)' });
  } catch (e) {
    console.error('test-notification failed:', e);
    res.status(500).json({ error: 'internal error' });
  }
}

// One APNs http2 session for the (1–3) test pushes; cross-host retry once on a token-environment
// mismatch (sandbox vs production), exactly like the cron. A test alert has no real deadline.
async function sendApns(token, plan, home) {
  const jwt = getProviderToken();
  const session = openSession();
  let alt = null;
  const results = [];
  const exp = Math.floor(Date.now() / 1000) + 300;
  try {
    for (const p of plan) {
      // like the real sender: the act-now pushes are Time Sensitive (app 1.0.5+), so a test shows what a Focus lets through
      const aps = { aps: { alert: { title: p.title, body: p.body }, sound: 'default', 'thread-id': p.tag, ...(p.urgent ? { 'interruption-level': 'time-sensitive' } : {}) }, url: home, tag: p.tag };
      let { status, reason } = await sendOne(session, jwt, token, aps, p.tag, exp);
      if (status === 410 || (status === 400 && /BadDeviceToken|Unregistered/i.test(reason))) {
        if (!alt) alt = openSession(altHost());
        ({ status, reason } = await sendOne(alt, jwt, token, aps, p.tag, exp));
      }
      results.push({ key: p.key, status, reason });
    }
  } finally {
    try { session.close(); } catch { /* already closed */ }
    try { if (alt) alt.close(); } catch { /* already closed */ }
  }
  return results;
}
