// "I moved my car" on both save endpoints (save-subscription.js for browsers, save-ios-subscription.js for the iPhone app):
// POST with spot = { moved: true, sweep: <the sweep's ISO instant>, undo?: true, cnn, sideKey, corridor, limits, blockside,
// city? }. The push carries the sweep and the side (api/send-notifications.js), and the page's banner reads them from the
// link the push opened. The store mutes that sweep of the watch on that side (api/_store.js muteSweep).
// Files prefixed with "_" are helpers, not routed functions.
import { sanitizeSide, langField } from './_spot.js';
import { sweepAfter } from './_schedule.js';
import { alertsLeft, movedCopy } from '../lib/notify-core.js';

// One mute (or one Undo) per device this often: each costs a few store reads. Undo has its own slot, so a tap on
// "I moved my car" and then Undo both land.
export const MOVED_MS = 5000;
export const movedSlot = (device, undo) => `moved:${undo ? 'u' : 'm'}:${device}`;

/** The request in the spot → { sweep (canonical ISO), side (sanitizeSide), undo, lang? ('fr' or 'es': the page's banner
 *  showed French or Spanish) }, or null (400). */
export function movedRequest(spot) {
  if (!spot || typeof spot !== 'object' || spot.moved !== true) return null;
  if (typeof spot.sweep !== 'string' || spot.sweep.length > 40) return null;
  const t = Date.parse(spot.sweep);
  if (!Number.isFinite(t)) return null;
  if (spot.undo !== undefined && typeof spot.undo !== 'boolean') return null;
  const side = sanitizeSide(spot);
  return side ? { sweep: new Date(t).toISOString(), side, undo: spot.undo === true, ...langField(spot.lang) } : null;
}

/** The store's answer → { code, body }: 200 with the state and its words ({ title, body }, the quiet notification sw.js
 *  shows in the push's place), 404 when this device has no alerts on that side, 403 a browser that can't prove it owns
 *  the subscription. The words are French or Spanish when the request came from a page showing it (`lang`), else when the
 *  watch is (its spot's lang; muteSweep's `lang` for a sweep that is over, which returns no spot). */
export function movedAnswer(r, now = Date.now(), lang) {
  if (r.state === 'forbidden') return { code: 403, body: { error: 'not your subscription' } };
  if (r.state === 'not-found') return { code: 404, body: { error: 'no alerts on this side' } };
  const left = r.state === 'muted' ? alertsLeft(r.spot, r.notified, now) : 0;
  const next = r.state === 'muted' ? sweepAfter(r.spot) : null;
  const want = [lang, r.lang, r.spot && r.spot.lang].map((l) => langField(l).lang).find(Boolean);
  const words = movedCopy(r.state, want ? { ...(r.spot || {}), lang: want } : r.spot, { left, next });
  return { code: 200, body: { ok: true, state: r.state, ...(r.state === 'muted' ? { left } : {}), ...(next ? { next: next.toISOString() } : {}), ...words } };
}
