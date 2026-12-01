// The parking timer's exact timing (owner pick 2026-12-01, Option B of curb-research-2026-11-30/meter-timer.md). OFF unless a
// QSTASH_TOKEN env var exists (today only the signing keys are set): then a timer save books ONE QStash delayed message to the
// sender itself (https://curb.guide/api/send-notifications, the URL its signature check expects, EMPTY body like the 15 minute
// schedule), with Upstash-Not-Before = the end minus TIMER_EXACT_LEAD. That message is just one more sender run, at the right
// second: lib/notify-core.js timerDue sends a timer carrying `exactISO` from that moment on, and any later tick is the fallback
// (so a lost message costs at most one tick). A stale message (the timer was stopped or extended since) is a run with nothing
// due. Nothing to delete, no new endpoint, no new secret on the receiving side. Without the token the cron's 13 minute lead
// is the whole story. One message per timer start or extend (QStash's free plan: 500 to 1,000 a day; ~145 a day used now).
// Files prefixed with "_" are helpers, not routed functions.
import { createHash } from 'node:crypto';
import { Client } from '@upstash/qstash';
import { TIMER_EXACT_LEAD } from '../lib/notify-core.js';
import { claimSlot } from './_store.js';

// the sender's own URL (api/send-notifications.js SELF_URL; api/_timer.test.mjs holds them equal)
export const SENDER_URL = 'https://curb.guide/api/send-notifications';
const PUBLISH_TIMEOUT_MS = 4000;
const BOOK_MS = 10000;   // one booking per device this often (each costs a message from the day's quota); the cron covers the rest

/** True when the exact path is on (a QSTASH_TOKEN env var). */
export const exactTimers = () => Boolean(process.env.QSTASH_TOKEN);

let _client = null;
const defaultPublish = (req) => {
  if (!_client) _client = new Client({ token: process.env.QSTASH_TOKEN, ...(process.env.QSTASH_URL ? { baseUrl: process.env.QSTASH_URL } : {}) });
  return _client.publish(req);
};

/** Book the timer's exact push, when the exact path is on and its moment is more than a minute away. `device` (the endpoint or
 *  token) feeds the per-device throttle and the deduplication id, both hashed. → the moment as an ISO string (store it as the
 *  timer's `exactISO`), or null (off, too close, throttled, or QStash didn't answer in time: the cron's lead covers it).
 *  Never throws. */
export async function bookTimer(timer, device, { now = Date.now(), publish = defaultPublish } = {}) {
  if (!exactTimers()) return null;
  const end = Date.parse(timer && timer.endsISO), at = end - TIMER_EXACT_LEAD * 60000;
  if (!Number.isFinite(end) || at <= now + 60000) return null;
  const id = createHash('sha256').update(`${device}|${timer.endsISO}`).digest('hex').slice(0, 32);
  let late;
  try {
    if (!(await claimSlot('timerq:' + device, BOOK_MS))) return null;
    await Promise.race([
      publish({ url: SENDER_URL, notBefore: Math.floor(at / 1000), deduplicationId: 'curb-timer-' + id }),
      new Promise((_, no) => { late = setTimeout(() => no(new Error('timeout')), PUBLISH_TIMEOUT_MS); }),
    ]);
    return new Date(at).toISOString();
  } catch (e) {
    console.error('timer booking failed, the cron covers it:', String((e && e.message) || e).slice(0, 160));
    return null;
  } finally { clearTimeout(late); }
}
