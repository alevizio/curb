// A data source that is down (DataSF answering 500/503 or never answering, as on 1 Jan 2027, when its grouped
// citation queries failed for hours) shouldn't stop the whole monthly refresh: the build keeps its last snapshot
// with an Actions warning and exits 0, like build-white-zones.mjs, so the other files still refresh. A source
// that answers 4xx (a renamed field, a moved dataset) is not down: it still fails loudly.
import fs from 'node:fs';

/** An HTTP answer that is worth retrying (throttled or the server's fault), as an Error sourceDown recognizes. */
export class SourceDown extends Error {
  constructor(status, detail = '') { super(`HTTP ${status}${detail ? ` ${detail}` : ''}`); this.name = 'SourceDown'; this.status = status; }
}

/** True for a failure of the source itself: no answer (network, timeout) or a 429/5xx that outlasted the retries. */
export function sourceDown(e) {
  if (!e) return false;
  if (e instanceof SourceDown) return true;
  if (e.name === 'TimeoutError' || e.name === 'AbortError') return true;
  return e instanceof TypeError && /fetch failed/i.test(e.message || '');
}

/** When the source is down and a snapshot exists: warn, keep it and exit 0. Else rethrow. */
export function keepSnapshot(url, label, e, { exit = (c) => process.exit(c), warn = console.log } = {}) {
  if (!sourceDown(e) || !fs.existsSync(url)) throw e;
  let when = 'an earlier run';
  try { when = JSON.parse(fs.readFileSync(url, 'utf8'))._meta?.generated || when; } catch {}
  warn(`::warning::${label}: DataSF unavailable (${e.cause?.code || e.message}), kept the snapshot from ${when}`);
  return exit(0);
}
